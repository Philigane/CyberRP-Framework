import { OUTFIT, outfitData } from '../outfit/model';
import { createOutfits, type OutfitHooks } from '../outfit';
import type { InvResult } from '@cyberrp/sdk/types';
import type { CyberRPConfig } from '../config/config';
import type { Ground } from './ground';
import type { InventoryService } from './service';
import { clothingArea, computeMirror, INVENTORY_WHEEL, type Mirror } from './mirror';
import { weightOf } from './model';
import { createReports, type Report } from './reports';
import { fitsQuickSlot, isHealItem } from './quick';
import { reportSchema, uiActionSchema, type InvView, type UiAction } from './schemas';

export function createInventoryRpc(service: InventoryService, cfg: CyberRPConfig['inventory'], push: {
  mirror(id: number, mirror: Mirror): void;
  changed(id: number, view: InvView): void;
  /** Asks the client to play the game's effect of a food, drink or other consumable the server just took. */
  use?(id: number, item: string): void;
}, world: {
  ground: Ground;
  restore?(item: string): { hunger?: number; thirst?: number } | undefined;
  dimension(id: number): number | undefined;
  position(id: number): { x: number; y: number; z: number } | undefined;
  nearbyPlayers(id: number): { id: number; name: string; position: { x: number; y: number; z: number } }[];
  notice(id: number, message: string): void;
  t(id: number, key: string, params?: Record<string, string | number>): string;
}, hooks: OutfitHooks = { token: () => '', blocked: () => true, send: () => {} }) {
  const outfits = createOutfits({ ...world, ...hooks, service });
  const distance = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) =>
    Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  function nearby(id: number) {
    const pos = world.position(id);
    return pos ? world.nearbyPlayers(id).filter(p => p.id !== id && distance(pos, p.position) <= cfg.giveDistance) : [];
  }
  const reports = createReports(service, cfg, world);
  const sessions = new Map<number, { off: () => void; open: boolean; ready: boolean; last: string }>();
  const reporting = new Set<number>();
  function view(id: number): InvView {
    const { entries, quick, catalog } = service.inventoryInternal.snapshot(id);
    const pos = world.position(id);
    const ground = pos ? world.ground.near(pos, cfg.groundPickupDistance, world.dimension(id) ?? 0) : [];
    const info: InvView['catalog'] = {};
    const garments = entries.flatMap(e => e.item === OUTFIT ? outfitData(e.metadata)?.garments.map(g => g.item) ?? [] : []);
    for (const name of [...garments, ...entries.map(e => e.item), ...ground.flatMap(p => p.items.map(e => e.item)), ...[quick.heal, quick.throw].filter((s): s is string => s !== null)]) {
      const def = catalog.get(name);
      const effect = world.restore?.(name) ?? (isHealItem(name) ? { health: true } : undefined);
      info[name] = { category: def.category, labels: def.labels, weight: def.weight, description: def.description, effect };
    }
    const viewEntries = entries.map(e => {
      const area = clothingArea(e, catalog);
      return area === undefined ? e : { ...e, area };
    });
    return { entries: viewEntries, quick, weight: weightOf(entries, catalog), max: cfg.maxWeight, ground, nearby: nearby(id).map(({ id, name }) => ({ id, name })), catalog: info };
  }
  function watch(id: number) {
    const existing = sessions.get(id);
    if (existing) return existing;
    const { player } = service.inventoryInternal.snapshot(id);
    const session = { off: () => {}, open: false, ready: false, last: '' };
    session.off = service.onChange(player.character.id, () => {
      if (session.ready && !reporting.has(id)) {
        const mirror = reports.mirror(id);
        const serialized = JSON.stringify(mirror);
        if (serialized !== session.last) {
          // Update before triggering: a synchronous callback cannot resend the same mirror.
          session.last = serialized;
          push.mirror(id, mirror);
          reports.sent(id, mirror);
        }
      }
      if (session.open) push.changed(id, view(id));
    });
    sessions.set(id, session);
    return session;
  }
  function action(id: number, input: UiAction): InvResult {
    const a = uiActionSchema.parse(input);
    const { player, entries, quick, catalog } = service.inventoryInternal.snapshot(id);
    const fail = (reason = 'inventory.invalidAction'): InvResult => ({ ok: false, reason });
    if (a.action === 'outfitCreate') return outfits.create(id, a.name);
    if (a.action === 'outfitRename') return outfits.rename(id, a.entryId, a.name);
    if (a.action === 'give') {
      if (!nearby(id).some(p => p.id === a.targetId)) return fail('inventory.tooFar');
      const result = service.inventoryInternal.transfer(id, a.targetId, a.entryId ?? a.item!, a.n);
      if (!result.ok) return fail(result.reason === 'weight' ? 'inventory.receiverFull'
        : result.reason === 'missing' ? 'inventory.invalidAction' : result.reason);
      world.notice(a.targetId, world.t(a.targetId, 'inventory.received', { name: player.name, n: a.n }));
      return result;
    }
    if (a.action === 'drop') {
      const pos = world.position(id);
      if (!pos) return fail();
      const result = world.ground.drop(id, a, a.n, pos, world.dimension(id) ?? 0);
      return !result.ok && result.reason === 'missing' ? fail() : result;
    }
    if (a.action === 'pickupGround') {
      const pos = world.position(id);
      const pile = world.ground.get(a.pileId);
      if (!pos || !pile || pile.dimension !== (world.dimension(id) ?? 0) || !(distance(pos, pile) <= cfg.groundPickupDistance)) return fail('inventory.tooFar');
      const result = world.ground.pickup(id, a.pileId);
      return !result.ok && result.reason === 'weight' ? fail('inventory.tooHeavy') : result;
    }
    if (a.action === 'quickSet') {
      if (a.item !== null && (!entries.some(e => e.item === a.item) || !fitsQuickSlot(a.slot, a.item))) return fail();
      return service.inventoryInternal.setQuick(id, { ...quick, [a.slot]: a.item });
    }
    const entry = entries.find(e => e.id === a.entryId);
    if (!entry) return fail();
    if (a.action === 'use') {
      // Without a registered usage the default one takes a copy: the client plays the game's effect.
      const byDefault = service.inventoryInternal.usesDefault(entry.item);
      const result = service.inventoryInternal.use(id, entry.id, 'ui');
      if (result.ok && byDefault) push.use?.(id, entry.item);
      return !result.ok && result.reason === 'unusable' ? fail('inventory.notUsable') : result;
    }
    if (a.action === 'wear' || a.action === 'unwear') {
      const area = clothingArea(entry, catalog);
      if (!area) return fail();
      if (a.action === 'wear' && entries.some(e => e.id !== entry.id && e.worn && clothingArea(e, catalog) === area)) return fail('inventory.areaTaken');
      return service.inventoryInternal.mutate(player.character.id, [{ kind: 'patch', id: entry.id, worn: a.action === 'wear' }], 'ui');
    }
    if (catalog.get(entry.item).category !== 'weapon') return fail();
    if (a.action === 'holster') {
      const ops = [{ kind: 'patch' as const, id: entry.id,
        metadata: { ...entry.metadata, holster: a.slot } }];
      if (a.swap) {
        const other = entries.find(e => e.id === a.swap!.entryId);
        if (!other || other.id === entry.id || !other.equipSlot || catalog.get(other.item).category !== 'weapon') return fail();
        ops.push({ kind: 'patch', id: other.id, metadata: { ...other.metadata, holster: a.swap.slot } });
      }
      return service.inventoryInternal.mutate(player.character.id, ops, 'ui');
    }
    const slot = a.action === 'equip' ? String(a.slot) : null;
    const ops = entries.filter(e => slot !== null && e.equipSlot === slot && e.id !== entry.id)
      .map(e => ({ kind: 'patch' as const, id: e.id, equipSlot: null as string | null }));
    ops.push({ kind: 'patch', id: entry.id, equipSlot: slot });
    return service.inventoryInternal.mutate(player.character.id, ops, 'ui');
  }
  return {
    outfits,
    acceptsHolster(id: number, records: string[]) {
      try {
        const { entries, quick, catalog } = service.inventoryInternal.snapshot(id);
        const available = computeMirror(entries, quick, { ...cfg.mirrorCaps, catalog }, INVENTORY_WHEEL).weapons.map(w => w.item);
        return records.every(record => {
          const index = available.indexOf(record);
          if (index < 0) return false;
          available.splice(index, 1);
          return true;
        });
      } catch { return false; }
    },
    ready(id: number) {
      const session = watch(id);
      reports.newSpawn(id);
      const mirror = reports.mirror(id);
      session.ready = true;
      session.last = JSON.stringify(mirror);
      reports.sent(id, mirror);
      return mirror;
    },
    report(id: number, input: Report) {
      const report = reportSchema.parse(input);
      if (reporting.has(id)) return { ok: false as const, reason: 'inventory.invalidReport' };
      reporting.add(id);
      let result: InvResult;
      try { result = reports.handle(id, report); }
      finally { reporting.delete(id); }
      const session = sessions.get(id);
      if (result.ok && session?.ready) {
        const mirror = reports.mirror(id);
        const serialized = JSON.stringify(mirror);
        // A spent capped stack needs replenishing even when the desired mirror is unchanged.
        if (serialized !== session.last || report.kind === 'consumed' || report.kind === 'ammoSpent') {
          push.mirror(id, mirror);
          session.last = serialized;
          reports.sent(id, mirror);
        }
      }
      return !result.ok && result.reason === 'duplicate' ? { ok: false as const, reason: 'inventory.duplicate' } : result;
    },
    refreshOpen() { for (const [id, session] of sessions) if (session.open) push.changed(id, view(id)); },
    view(id: number) { watch(id).open = true; return view(id); },
    action(id: number, input: UiAction) {
      const result = action(id, input);
      return { result: !result.ok && result.reason === 'duplicate'
        ? { ok: false as const, reason: 'inventory.duplicate' } : result, view: view(id) };
    },
    close(id: number) { const session = sessions.get(id); if (session) session.open = false; },
    forget(id: number) { outfits.dropped(id); sessions.get(id)?.off(); sessions.delete(id); reports.forget(id); },
  };
}
export type InventoryRpc = ReturnType<typeof createInventoryRpc>;
