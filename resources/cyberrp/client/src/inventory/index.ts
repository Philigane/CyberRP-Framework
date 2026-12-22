import type { MpClient } from '@cybermp/client-types';
import type { gameItemID } from '@cybermp/client-types/game';
import type { InvResult } from '@cyberrp/sdk/types';
import type { Mirror } from '../../../server/src/inventory/mirror';
import type { Report } from '../../../server/src/inventory/reports';
import { groundPiles, inventoryMirror, inventoryUse } from '../rpc/inventory';
import { createBags } from './bags';
import { createNativeBags } from './native-bag';
import { createAddFilter, createRemoveFilter, createThrowFilter } from './filter';
import { createGameInventory, toGame, toRp, type GameInventory } from './game';
import { installHooks } from './hooks';
import { GROUND_TAKE_WINDOW_MS, takeKind, type GroundTake } from './ground-take';
import { createQuickHud, type QuickHudItems } from './quick-hud';
import { createDefaultUse } from './use-default';
import { createChargeRefill } from './charges';
import { createReportQueue } from './report-queue';

export interface InventoryRpc {
  report(report: Report): Promise<InvResult>;
  /** Shows a translated notice (reason key). */
  notice(reason: string): void;
  /** The heal and throwable quick items for the HUD, `null` for none. */
  quickItems?(items: QuickHudItems | null): void;
}
type Log = (message: string, error?: unknown) => void;
/** Matches the server default `spawnGuardSeconds`; the client has no config channel yet. */
const GUARD_SECONDS = 20;

type Weapon = Mirror['weapons'][number];
const weaponSignature = (w: Weapon) => JSON.stringify([w.item, w.quality, w.parts, w.slot]);

/**
 * Keeps the native inventory equal to the server's mirror and reports what the game does.
 * Call `arrived()` once the spawned character stands in the world, `dropped()` when it leaves.
 */
export function installInventory(mp: MpClient, log: Log, rpc: InventoryRpc, animate: (item: string) => void = () => {}) {
  const quickHud = createQuickHud((items) => rpc.quickItems?.(items), log);
  const adds = createAddFilter({ guardSeconds: GUARD_SECONDS, pickupEnabled: true });
  const removes = createRemoveFilter();
  const propCopies = new Set<string>();
  const throws = createThrowFilter();
  const charges = createChargeRefill({ refill: (pool) => game.refillCharges(pool), later: (run, ms) => { setTimeout(run, ms); }, log });
  const game: GameInventory = createGameInventory(mp, {
    beforeAdd: (record, n) => adds.expect(toRp(record), n),
    beforeRemove: (record, n) => removes.expect(toRp(record), n),
  });
  const bags = createBags(createNativeBags(mp, log, () => bags.retry()), log);
  let nearby: Parameters<typeof bags.receive>[0] = [];
  let latest: Mirror | undefined;
  let applied: Mirror | undefined;
  let present = false;
  const groundTakes: GroundTake[] = [];
  let lastPileIds: string | undefined;
  groundPiles.subscribe(piles => {
    const ids = piles.map(p => p.id).join(',');
    if (ids !== lastPileIds) { lastPileIds = ids; try { log(`CyberRP: [bags] received ${piles.length} pile(s) (present=${present})`); } catch { /* diagnostics only */ } }
    nearby = piles; if (present) bags.receive(piles);
  });
  const settling = new Set<ReturnType<typeof setTimeout>>();
  function clearSettling() {
    for (const timer of settling) clearTimeout(timer);
    settling.clear();
    adds.spawn();
  }
  let queue: ReturnType<typeof createReportQueue<InvResult>> | undefined;
  /** Fire-and-forget reports: the queue already logs a failed request. */
  const send = (r: Parameters<NonNullable<typeof queue>['push']>[0]) => { void queue?.push(r).catch(() => {}); };
  /** Game copies of the mirror's weapons and clothes, by RP entry. */
  const weapons = new Map<number, { id: gameItemID; signature: string }>();
  const worn = new Map<number, { id: gameItemID; area: string }>();
  /** Last known quantity per game copy: the add event carries no difference. */
  const quantities = new Map<string, number>();
  const areaSent = new Set<string>();
  const attempt = <T>(what: string, run: () => T): T | undefined => {
    try { return run(); } catch (e) { log('CyberRP: inventory ' + what + ' failed', e); return undefined; }
  };

  function stackables(mirror: Mirror) {
    const stacks = new Map(mirror.ammo.map(a => [a.item, a.quantity]));
    for (const slot of [mirror.quick.heal, mirror.quick.throw]) if (slot) stacks.set(slot.item, slot.quantity);
    return stacks;
  }
  function apply(mirror: Mirror) {
    const fresh = !applied || applied.spawnId !== mirror.spawnId;
    if (fresh) {
      void queue?.dispose();
      queue = createReportQueue(report => rpc.report(report), { spawnId: mirror.spawnId });
    }
    const wantedWeapons = new Map(mirror.weapons.map(w => [w.entryId, w]));
    for (const [entryId, copy] of weapons) {
      const wanted = wantedWeapons.get(entryId);
      if (wanted && weaponSignature(wanted) === copy.signature) continue;
      attempt('weapon removal', () => game.remove(copy.id, 1));
      weapons.delete(entryId);
    }
    for (const w of mirror.weapons) if (!weapons.has(w.entryId)) {
      const id = attempt('weapon ' + w.item, () => game.addWeapon(w));
      if (id) weapons.set(w.entryId, { id, signature: weaponSignature(w) });
    }
    const wantedWorn = new Set(mirror.worn.map(g => g.entryId));
    for (const [entryId, copy] of worn) if (!wantedWorn.has(entryId)) {
      attempt('unwear', () => game.unwear(copy.id, copy.area));
      worn.delete(entryId);
    }
    for (const g of mirror.worn) if (!worn.has(g.entryId)) {
      const id = attempt('wear ' + g.item, () => game.wear(g.item));
      if (id) worn.set(g.entryId, { id, area: g.area });
    }
    // Stackables follow the game's real quantity, so spent ammunition gets topped up again.
    const wanted = stackables(mirror);
    for (const item of applied ? stackables(applied).keys() : []) if (!wanted.has(item)) wanted.set(item, 0);
    for (const [item, quantity] of wanted) attempt('stack ' + item, () => {
      const difference = quantity - game.quantityOf(toGame(item));
      if (difference) game.adjust(item, difference);
    });
    if (fresh) attempt('money', () => game.moneyToZero());
    applied = mirror;
  }

  async function arrived() {
    present = true;
    quickHud.setPresent(true);
    bags.receive(nearby);
    clearSettling();
    weapons.clear(); worn.clear(); quantities.clear(); applied = undefined;
    attempt('emptying', () => game.empty());
    await inventoryMirror.ready();
    if (present && latest) attempt('mirror', () => apply(latest!));
  }
  function dropped() {
    present = false;
    quickHud.setPresent(false);
    bags.clear(); nearby = []; groundTakes.length = 0;
    clearSettling();
    applied = undefined;
    weapons.clear(); worn.clear(); quantities.clear();
    void queue?.dispose().catch(() => {});
    queue = undefined;
  }
  inventoryMirror.subscribe(mirror => {
    latest = mirror;
    quickHud.update(mirror);
    // Before arrival the adapter only keeps it; `arrived` applies the post-emptying one.
    if (present && applied && mirror.spawnId >= applied.spawnId) attempt('mirror', () => apply(mirror));
  });

  async function report(kind: 'loot' | 'pickup' | 'groundTake', id: gameItemID, item: string, n: number, pileId?: number) {
    const q = queue;
    if (!q) return;
    const data = attempt('item data', () => game.data(id));
    const quality = data ? game.quality(data) : undefined;
    const parts = data ? game.parts(data) : [];
    const result = await q.push(kind === 'groundTake' && pileId !== undefined
      ? { kind, pileId, item, n }
      : { kind: kind === 'groundTake' ? 'pickup' : kind, item, n, ...(quality ? { quality } : {}), ...(parts.length ? { parts } : {}) })
      .catch(() => undefined);
    if (q !== queue) return;
    const stack = applied ? stackables(applied).has(item) : false;
    if (!result?.ok) {
      attempt('refused item removal', () => { if (!stack) game.remove(id, n); else game.adjust(item, -n); });
      rpc.notice(result?.reason ?? 'inventory.invalidReport');
      if (pileId !== undefined) bags.rebuild(pileId);
      return;
    }
    // The RP inventory holds it now; the game keeps only what the mirror shows.
    const area = attempt('area', () => game.areaOf(id));
    if (area && !areaSent.has(item)) { areaSent.add(item); send({ kind: 'area', item, area }); }
    if (!stack) attempt('looted item removal', () => game.remove(id, n));
  }

  installHooks(mp, {
    added(id, data) {
      if (!present) return;
      const key = game.key(id);
      const now = data?.GetQuantity() ?? attempt('quantity', () => game.data(id).GetQuantity()) ?? 0;
      const n = now - (quantities.get(key) ?? 0);
      quantities.set(key, now);
      if (n <= 0) return;
      const record = game.record(id);
      if (game.isKept(data ?? game.data(id))) return;
      const item = toRp(record);
      const kind = adds.classify(item, n);
      if (kind === 'mirror') return;
      const finish = (result: 'loot' | 'pickup' | 'drop') => {
        if (result === 'drop' || !queue) { attempt('unwanted item removal', () => game.remove(id, n)); return; }
        if (result === 'pickup') {
          const take = takeKind(item, Date.now(), groundTakes);
          if (take.kind === 'groundTake') { void report('groundTake', id, item, n, take.pileId); return; }
        }
        void report(result, id, item, n);
      };
      if (kind === 'pending') {
        const timer = setTimeout(() => {
          settling.delete(timer);
          if (!present) return;
          const result = adds.settle(item, n);
          finish(result === 'pending' ? 'drop' : result);
        }, 500);
        settling.add(timer);
      } else finish(kind);
    },
    removing(id, difference) {
      if (!present) return;
      const key = game.key(id);
      quantities.set(key, Math.max(0, (quantities.get(key) ?? 0) + difference));
      const item = toRp(game.record(id));
      const kind = removes.classify(item, difference);
      if (kind === 'consumed') send({ kind: 'consumed', item, n: 1 });
      else if (kind === 'ammo') attempt('ammo report', () => queue?.ammo(item, -difference));
    },
    equipped(id) {
      if (!present || !queue || propCopies.has(game.key(id))) return;
      const item = toRp(game.record(id));
      if (areaSent.has(item) || [...worn.values()].some(g => game.key(g.id) === game.key(id))) return;
      const area = attempt('area', () => game.areaOf(id));
      if (area) { areaSent.add(item); send({ kind: 'area', item, area }); }
    },
    looted(id, n) { if (present && n > 0) adds.lootSignal(toRp(game.record(id)), n); },
    pickedUp(id, source) {
      if (!present) return;
      const item = toRp(game.record(id));
      const pile = source === undefined ? undefined : bags.pileOf(source);
      if (pile) groundTakes.push({ item, pileId: pile.id, until: Date.now() + GROUND_TAKE_WINDOW_MS });
      adds.pickupSignal(item);
    },
    consuming() { if (present) removes.consumeSignal(); },
    healing() {
      const slot = applied?.quick.heal;
      if (!present || !slot) return;
      removes.healSignal(slot.item);
      send({ kind: 'consumed', item: slot.item, n: 1 });
      charges.schedule('heal');
    },
    thrown() {
      const slot = applied?.quick.throw;
      if (!present || !slot || !throws.accept()) return;
      removes.healSignal(slot.item); // a −1 removal of the same grenade must not count again
      send({ kind: 'consumed', item: slot.item, n: 1 });
      charges.schedule('throw');
    },
  }, log);

  // Default use of food, drinks and other consumables: the server already took one from the stack.
  const defaultUse = createDefaultUse({
    animate,
    quantityOf: (item) => game.quantityOf(toGame(item)),
    give: (item) => game.adjust(item, 1), // announced to the add filter by the adapter hook
    native: () => game.nativeConsume(),
    consume: (item) => game.consume(item),
    applyEffects: (item) => { game.applyEffects(item); },
    diagnose: () => log('CyberRP: [inventory] ItemActionsHelper exposes ' + game.describeHelper()),
    take: (item) => game.adjust(item, -1), // announced to the remove filter by the adapter hook
    forgive: (item) => removes.unexpect(toGame(item), 1),
    later: (run, ms) => { setTimeout(run, ms); },
    log,
  });
  inventoryUse.subscribe((item) => { if (present) defaultUse.use(item); });

  const props = {
    ready: () => present && !!applied,
    key: game.key, record: game.record,
    own(id: gameItemID, on: boolean) { if (on) propCopies.add(game.key(id)); else propCopies.delete(game.key(id)); },
    expectAdd: (record: string) => adds.expect(toRp(record), 1),
    cancelAdd: (record: string) => adds.unexpect(toRp(record), 1),
    expectRemove: (record: string) => removes.expect(toRp(record), 1),
    cancelRemove: (record: string) => removes.unexpect(toRp(record), 1),
  };
  return { arrived, dropped, refreshQuickHud: () => quickHud.refresh(), props };
}
