import { carried, OUTFIT, outfitData } from '../outfit/model';
import { CyberRPStaleHandle } from '@cyberrp/sdk/errors';
import type {
  CyberRPEvents, CyberRPServerApi, Db, ExtensionDef, InventoryItemEvent,
  InventorySource, InvResult, PlayerInventory, RPPlayer,
} from '@cyberrp/sdk/types';
import type { Emitter } from '../core/emitter';
import type { PlayerRegistry } from '../core/player-registry';
import type { I18n } from '../i18n/i18n';
import type { createCatalog } from './catalog';
import { applyOps, planAdd, planRemove, planRemoveEntry, type InvEntry, type Op } from './model';
import type { GroundItem } from './schemas';
import { fitsQuickSlot, isHealItem, isThrowItem } from './quick';
import { applyOpsTx, loadInventory } from './repo';
import { createWriteQueue, type ExtraSql, type Write } from './write-queue';

type InventoryData = Awaited<ReturnType<typeof loadInventory>>;
type Usable = Parameters<CyberRPServerApi['inventory']['registerUsable']>[1];
interface Deps {
  db: Db; players: PlayerRegistry; emitter: Emitter<CyberRPEvents>; i18n: I18n;
  catalog: ReturnType<typeof createCatalog>;
  config: { maxWeight: number; writeRetries: number };
  log(message: string, error: unknown): void;
}
interface Draft {
  player: RPPlayer; data: InventoryData; entries: InvEntry[]; quick: InventoryData['quick'];
  beforeEntries: InvEntry[]; beforeQuick: InventoryData['quick'];
}
interface Batch {
  drafts: Map<number, Draft>;
  writes: Write[];
  events: InventoryItemEvent[];
  used: Parameters<CyberRPEvents['inventory:item:used']>[0][];
  changes: Map<number, Set<InventorySource>>;
  onFailure: (() => void)[];
  failure?: string;
}
// The game runtime replaces Error, so a subclass loses instanceof: failures carry a tag instead.
const FAILURE = Symbol('inventoryFailure');
const failure = (reason: string) => Object.assign(new Error(reason), { [FAILURE]: true });
const isFailure = (error: unknown): error is Error => typeof error === 'object' && error !== null && FAILURE in error;
const count = (entries: readonly InvEntry[], item: string) =>
  entries.reduce((n, e) => n + (e.item === item ? e.quantity : 0), 0);

export function createInventoryService(d: Deps) {
  const loaded = new Map<number, InventoryData>();
  const listeners = new Map<number, Set<() => void>>();
  const usages = new Map<string, { owner: string; handler: Usable }>();
  const failed = new Set<number>();
  const rolledBack = new Set<number>();
  const inFlight = new Set<Batch>();
  let active: Batch | undefined;
  let nextId = -1;
  const queue = createWriteQueue({
    db: d.db, retries: d.config.writeRetries,
    onFatal(characterId, error) {
      failed.add(characterId);
      d.log('[inventory] save failed for character ' + characterId, error);
      const player = d.players.byCharacterId(characterId);
      if (player?.isValid()) player.kick(d.i18n.t(player.locale, 'inventory.saveFailed'));
    },
  });
  function resolve(p: RPPlayer | number): RPPlayer {
    const player = typeof p === 'number' ? d.players.get(p) : p;
    if (!player?.isValid() || d.players.get(player.id) !== player) {
      throw new CyberRPStaleHandle('inventory');
    }
    return player;
  }
  function dataOf(player: RPPlayer): InventoryData {
    resolve(player);
    const data = loaded.get(player.character.id);
    if (!data || player.ext.inventory !== data) throw new Error('Inventory is not loaded');
    return data;
  }
  function entriesOf(player: RPPlayer): InvEntry[] {
    const data = dataOf(player);
    return active?.drafts.get(player.character.id)?.entries ?? data.entries;
  }
  function draft(player: RPPlayer): Draft {
    const data = dataOf(player);
    if (failed.has(player.character.id)) fail('saveFailed');
    const batch = active!;
    let value = batch.drafts.get(player.character.id);
    if (!value) {
      value = { player, data, entries: structuredClone(data.entries), quick: structuredClone(data.quick),
        beforeEntries: structuredClone(data.entries), beforeQuick: structuredClone(data.quick) };
      batch.drafts.set(player.character.id, value);
    }
    return value;
  }
  function fail(reason: string): never {
    if (active) active.failure ??= reason;
    throw failure(reason);
  }
  function notify(characterId: number) {
    for (const cb of [...(listeners.get(characterId) ?? [])]) {
      try { cb(); } catch (error) { d.log('[inventory] change listener failed', error); }
    }
  }
  function changed(player: RPPlayer, source: InventorySource) {
    const sources = active!.changes.get(player.character.id) ?? new Set<InventorySource>();
    sources.add(source);
    active!.changes.set(player.character.id, sources);
  }
  function stage(player: RPPlayer, ops: readonly Op[], source: InventorySource) {
    const value = draft(player);
    const remapped = new Map<number, number>();
    const writes = ops.map(op => {
      if (op.kind === 'insert') {
        const id = nextId--;
        if (!Number.isSafeInteger(id)) fail('invalid');
        remapped.set(op.entry.id, id);
        return { ...op, entry: { ...structuredClone(op.entry), id } };
      }
      return { ...op, id: remapped.get(op.id) ?? op.id };
    });
    for (const op of writes) {
      const before = op.kind === 'insert' ? undefined : value.entries.find(e => e.id === op.id);
      value.entries = applyOps(value.entries, [op]);
      const item = op.kind === 'insert' ? op.entry.item : before?.item;
      const delta = op.kind === 'insert' ? op.entry.quantity : op.kind === 'update'
        ? op.quantity - (before?.quantity ?? 0) : op.kind === 'patch' ? 0 : -(before?.quantity ?? 0);
      if (item && delta) active!.events.push({ player, item, delta,
        total: count(value.entries, item), entryId: op.kind === 'insert' ? op.entry.id : op.id, source });
    }
    if (writes.length) {
      active!.writes.push({ characterId: player.character.id, ops: writes });
      changed(player, source);
    }
  }
  function batch(fn: () => void): InvResult {
    if (active) {
      try {
        const result: unknown = fn();
        if (result && typeof result === 'object' && 'then' in result) fail('asyncBatch');
        if (active.failure) fail(active.failure);
        return { ok: true };
      }
      catch (error) { active.failure ??= 'aborted'; throw error; }
    }
    const pending: Batch = { drafts: new Map(), writes: [], events: [], used: [], changes: new Map(), onFailure: [] };
    active = pending;
    try {
      const result: unknown = fn();
      if (result && typeof result === 'object' && 'then' in result) fail('asyncBatch');
      if (pending.failure) fail(pending.failure);
      // Revalidate everyone before touching the live state, including retained handles.
      for (const value of pending.drafts.values()) dataOf(value.player);
      for (const value of pending.drafts.values()) { value.data.entries = value.entries; value.data.quick = value.quick; }
    } catch (error) {
      if (isFailure(error)) return { ok: false, reason: error.message };
      throw error;
    } finally { active = undefined; }
    if (!pending.writes.length) {
      for (const event of pending.used) d.emitter.emit('inventory:item:used', event);
      return { ok: true };
    }
    // Enqueue before publishing: event handlers may synchronously enqueue more mutations.
    inFlight.add(pending);
    void queue.enqueue(pending.writes).then(ids => {
      inFlight.delete(pending);
      // A later rollback snapshot may still refer to an insert that just committed.
      for (const waiting of inFlight) for (const draft of waiting.drafts.values()) {
        for (const entry of draft.beforeEntries) entry.id = ids.get(entry.id) ?? entry.id;
      }
      for (const [characterId, data] of loaded) {
        let remapped = false;
        for (const entry of data.entries) {
          const id = ids.get(entry.id);
          if (id !== undefined) { entry.id = id; remapped = true; }
        }
        if (remapped) notify(characterId);
      }
    }, () => {
      inFlight.delete(pending);
      // Dependent writes also fail. Only the earliest failed snapshot is authoritative.
      for (const [characterId, draft] of pending.drafts) {
        if (rolledBack.has(characterId)) continue;
        rolledBack.add(characterId);
        if (loaded.get(characterId) === draft.data) {
          draft.data.entries = structuredClone(draft.beforeEntries);
          draft.data.quick = structuredClone(draft.beforeQuick);
          notify(characterId);
        }
      }
      for (const cb of pending.onFailure) {
        try { cb(); } catch (error) { d.log('[inventory] failure listener failed', error); }
      }
    });
    for (const event of pending.events) {
      d.emitter.emit(event.delta > 0 ? 'inventory:item:added' : 'inventory:item:removed', event);
    }
    for (const event of pending.used) d.emitter.emit('inventory:item:used', event);
    for (const [id, sources] of pending.changes) {
      const player = pending.drafts.get(id)!.player;
      for (const source of sources) d.emitter.emit('inventory:changed', { player, source });
      notify(id);
    }
    return { ok: true };
  }
  /** Game items of the consumable category that are neither heal nor throwable: food, drinks and the like. */
  function isDefaultUsable(item: string): boolean {
    return item.startsWith('Items.') && !isHealItem(item) && !isThrowItem(item) && d.catalog.get(item).category === 'consumable';
  }
  function planned(player: RPPlayer, result: { ok: true; ops: Op[] } | { ok: false; reason: string }, source: InventorySource) {
    if (!result.ok) fail(result.reason);
    stage(player, result.ops, source);
  }
  function of(p: RPPlayer | number, source: InventorySource): PlayerInventory {
    const player = resolve(p);
    dataOf(player);
    return {
      count: item => count(entriesOf(player), item),
      has: (item, n = 1) => {
        const entries = entriesOf(player);
        return Number.isSafeInteger(n) && n > 0 && count(entries, item) >= n;
      },
      list: () => structuredClone(entriesOf(player)),
      canCarry: (item, n) => planAdd(entriesOf(player), d.catalog.get(item), n, { catalog: d.catalog }, d.config.maxWeight).ok,
      add: (item, n, opts = {}) => batch(() => planned(player,
        planAdd(entriesOf(player), d.catalog.get(item), n, { ...opts, catalog: d.catalog }, d.config.maxWeight), source)),
      remove: (item, n) => batch(() => planned(player, planRemove(entriesOf(player), item, n), source)),
      removeEntry: (id, n) => batch(() => planned(player, planRemoveEntry(entriesOf(player), id, n), source)),
    };
  }
  // Expand before staging anything. Transfer and ground insertion share the same batch rollback.
  function includeGarments(entries: InvEntry[], ops: Op[]) {
    if (!entries.some(e => e.item === OUTFIT)) return;
    const available = entries.filter(e => e.item !== OUTFIT && (d.catalog.get(e.item).category === 'clothing' ||
      typeof e.metadata?.inventoryArea === 'string'));
    const taken = new Set<number>();
    for (const op of [...ops]) {
      if (op.kind !== 'delete') continue;
      const outfit = entries.find(e => e.id === op.id && e.item === OUTFIT);
      if (!outfit) continue;
      const data = outfitData(outfit.metadata);
      if (!data) fail('invalid');
      for (const id of carried(available.filter(e => !taken.has(e.id)), data)) {
        const removal = planRemoveEntry(entries, id, 1);
        if (!removal.ok) fail('missing');
        ops.push(...removal.ops);
        taken.add(id);
      }
    }
  }
  function transfer(from: RPPlayer | number, to: RPPlayer | number, itemOrEntry: string | number, n: number, source: InventorySource): InvResult {
    return batch(() => {
      // Resolve both sessions before even drafting a removal.
      const giver = resolve(from);
      const receiver = resolve(to);
      const sourceEntries = entriesOf(giver);
      entriesOf(receiver);
      if (giver === receiver) fail('samePlayer');
      const removal = typeof itemOrEntry === 'number'
        ? planRemoveEntry(sourceEntries, itemOrEntry, n) : planRemove(sourceEntries, itemOrEntry, n);
      if (!removal.ok) fail(removal.reason);
      includeGarments(sourceEntries, removal.ops);
      for (const op of removal.ops) {
        if (op.kind !== 'delete' && op.kind !== 'update') continue;
        const entry = sourceEntries.find(e => e.id === op.id)!;
        const quantity = op.kind === 'delete' ? entry.quantity : entry.quantity - op.quantity;
        const target = draft(receiver);
        const addition = planAdd(target.entries, d.catalog.get(entry.item), quantity,
          { ...entry, catalog: d.catalog }, d.config.maxWeight);
        if (!addition.ok) fail(addition.reason);
        // A unique row is moved in SQL, never deleted and reinserted.
        const unique = !d.catalog.get(entry.item).stackable || entry.quality !== null ||
          entry.parts.length > 0 || entry.metadata !== null || entry.worn || entry.equipSlot !== null;
        if (unique) {
          if (quantity !== entry.quantity) fail('invalid');
          stage(giver, [{ kind: 'move', id: entry.id, toCharacterId: receiver.character.id }], source);
          target.entries.push({ ...structuredClone(entry), worn: false, equipSlot: null });
          active!.events.push({ player: receiver, item: entry.item, delta: quantity,
            total: count(target.entries, entry.item), entryId: entry.id, source });
          changed(receiver, source);
        } else {
          stage(giver, [op], source);
          stage(receiver, addition.ops, source);
        }
      }
    });
  }
  const extension: ExtensionDef<InventoryData> = {
    name: 'inventory',
    async load(characterId, db) {
      await queue.drain(characterId);
      const data = await loadInventory(db, characterId);
      loaded.set(characterId, data);
      return data;
    },
    async save() { /* Every mutation is already queued. */ },
  };
  d.emitter.on('characterSaving', player => {
    void queue.drain(player.character.id).catch(() => {});
  }, 'cyberrp');
  d.emitter.on('playerDropped', ({ characterId }) => {
    loaded.delete(characterId);
    listeners.delete(characterId);
    queue.forget(characterId, () => { failed.delete(characterId); rolledBack.delete(characterId); });
  }, 'cyberrp');
  const inventoryInternal = {
    resolveEntryId: queue.resolveEntryId,
    transfer(from: RPPlayer | number, to: RPPlayer | number, itemOrEntry: string | number, n: number): InvResult {
      return transfer(from, to, itemOrEntry, n, 'ui');
    },
    toGround(p: RPPlayer | number, sel: { entryId?: number; item?: string }, n: number,
      place: { id: number; x: number; y: number; z: number; dimension: number; expiresAt: Date }, onFailure: () => void = () => {}):
      { ok: true; items: GroundItem[] } | { ok: false; reason: string } {
      const items: GroundItem[] = [];
      const result = batch(() => {
        const player = resolve(p);
        const entries = entriesOf(player);
        const removal = sel.entryId !== undefined ? planRemoveEntry(entries, sel.entryId, n)
          : planRemove(entries, sel.item ?? '', n);
        if (!removal.ok) fail(removal.reason);
        includeGarments(entries, removal.ops);
        for (const op of removal.ops) {
          if (op.kind !== 'delete' && op.kind !== 'update') continue;
          const entry = entries.find(e => e.id === op.id)!;
          items.push({ item: entry.item, quantity: op.kind === 'delete' ? entry.quantity : entry.quantity - op.quantity,
            quality: entry.quality, parts: structuredClone(entry.parts), metadata: structuredClone(entry.metadata) });
        }
        if (!items.length) fail('missing');
        active!.onFailure.push(onFailure);
        stage(player, removal.ops, 'ui');
        active!.writes.push({ characterId: player.character.id, ops: [], ground: { insert: { ...place, items } } });
      });
      return result.ok ? { ok: true, items } : result;
    },
    // Ground-only mutations share the queue without involving a character inventory.
    removeGround(pileId: number): void {
      void queue.enqueue([{ ops: [], ground: { delete: pileId } }])
        .catch(error => d.log('[inventory] ground removal failed for pile ' + pileId, error));
    },
    takeFromGround(p: RPPlayer | number, pile: { id: number; items: GroundItem[] }, item: string, n: number):
      { ok: true; items: GroundItem[] } | { ok: false; reason: string } {
      const items = structuredClone(pile.items);
      const result = batch(() => {
        const player = resolve(p);
        const index = items.findIndex(entry => entry.item === item);
        const selected = items[index];
        if (!selected || !Number.isSafeInteger(n) || n <= 0 || n > selected.quantity) fail('missing');
        planned(player, planAdd(draft(player).entries, d.catalog.get(item), n,
          { ...selected, catalog: d.catalog }, d.config.maxWeight), 'ui');
        selected.quantity -= n;
        if (selected.quantity === 0) items.splice(index, 1);
        active!.writes.push({ characterId: player.character.id, ops: [],
          ground: items.length ? { update: { id: pile.id, items } } : { delete: pile.id } });
      });
      return result.ok ? { ok: true, items } : result;
    },
    fromGround(p: RPPlayer | number, pile: { id: number; items: GroundItem[] }): InvResult {
      return batch(() => {
        const player = resolve(p);
        const value = draft(player);
        for (const item of pile.items) planned(player,
          planAdd(value.entries, d.catalog.get(item.item), item.quantity, { ...item, catalog: d.catalog }, d.config.maxWeight), 'ui');
        active!.writes.push({ characterId: player.character.id, ops: [], ground: { delete: pile.id } });
      });
    },
    setQuick(p: RPPlayer | number, quick: InventoryData['quick']): InvResult {
      return batch(() => {
        const player = resolve(p);
        if (!fitsQuickSlot('heal', quick.heal) || !fitsQuickSlot('throw', quick.throw)) fail('invalid');
        const value = draft(player);
        value.quick = structuredClone(quick);
        active!.writes.push({ characterId: player.character.id, ops: [], quick: value.quick });
        changed(player, 'ui');
      });
    },
    snapshot(p: RPPlayer | number) {
      const player = resolve(p);
      return { player, entries: structuredClone(entriesOf(player)), quick: structuredClone(active?.drafts.get(player.character.id)?.quick ?? dataOf(player).quick), catalog: d.catalog };
    },
    add(p: RPPlayer | number, item: string, n: number, opts: Parameters<PlayerInventory['add']>[2], source: InventorySource) {
      return of(p, source).add(item, n, opts);
    },
    spend(p: RPPlayer | number, item: string, n: number, consumed: boolean): InvResult {
      return batch(() => {
        const player = resolve(p);
        const entry = entriesOf(player).find(e => e.item === item);
        if (!entry) fail('missing');
        planned(player, planRemove(entriesOf(player), item, n), 'game:consume');
        if (consumed) active!.used.push({ player, item, entryId: entry.id, source: 'game:consume' });
      });
    },
    /**
     * `extra` statements are written in the same transaction as these ops. They
     * need a batch of their own: an enclosing batch could still be abandoned.
     * `onFailure` runs if that write is given up for good (rolled back).
     */
    mutate(characterId: number, ops: readonly Op[], source: InventorySource, extra?: readonly ExtraSql[],
      onFailure?: () => void): InvResult {
      if (extra?.length && active) throw new Error('inventory.mutate with extra statements cannot run inside a batch');
      return batch(() => {
        const player = d.players.byCharacterId(characterId);
        if (!player) throw new CyberRPStaleHandle('inventory.mutate');
        stage(player, ops, source);
        if (extra?.length) active!.writes.push({ characterId, ops: [], extra: structuredClone([...extra]) });
        if (onFailure) active!.onFailure.push(onFailure);
      });
    },
    use(p: RPPlayer | number, entryId: number, source: InventorySource): InvResult {
      return batch(() => {
        const player = resolve(p);
        const entry = draft(player).entries.find(e => e.id === entryId);
        const usage = entry && usages.get(entry.item);
        if (entry && !usage && isDefaultUsable(entry.item)) {
          // No resource registered a usage: eating or drinking takes one copy, the client plays the effect.
          planned(player, planRemoveEntry(draft(player).entries, entryId, 1), source);
          active!.used.push({ player, item: entry.item, entryId, source });
          return;
        }
        if (!entry || !usage) fail('unusable');
        if (usage.handler(player, structuredClone(entry)) === false) fail('unusable');
        // Handlers own consumption; using an item alone does not remove it.
        active!.used.push({ player, item: entry.item, entryId, source });
      });
    },
    /** True when using this item takes the default path: no registered usage, a plain consumable. */
    usesDefault(item: string): boolean {
      return !usages.has(item) && isDefaultUsable(item);
    },
  };
  return {
    extension, inventoryInternal, drain: queue.drain,
    onChange(characterId: number, cb: () => void) {
      const set = listeners.get(characterId) ?? new Set<() => void>();
      set.add(cb); listeners.set(characterId, set);
      return () => { set.delete(cb); if (!set.size) listeners.delete(characterId); };
    },
    forOwner(owner: string): CyberRPServerApi['inventory'] {
      const source: InventorySource = `api:${owner}`;
      return {
        of: p => of(p, source), batch,
        async seed(characterId, item, n, opts, tx) {
          const def = d.catalog.get(item);
          if (!Number.isSafeInteger(n) || n <= 0) return { ok: false, reason: 'invalid' };
          if (!def.stackable && n > def.maxStack) return { ok: false, reason: 'stack' };
          const { entries } = await loadInventory(tx, characterId);
          const result = planAdd(entries, def, n, { ...opts, catalog: d.catalog }, d.config.maxWeight);
          if (!result.ok) return result;
          await applyOpsTx(tx, characterId, result.ops);
          return { ok: true };
        },
        transfer: (from, to, item, n) => transfer(from, to, item, n, source),
        defineItem: def => d.catalog.define(def, owner),
        registerUsable(item, handler) {
          const registration = { owner, handler };
          usages.set(item, registration);
          return () => { if (usages.get(item) === registration) usages.delete(item); };
        },
      };
    },
    releaseOwner(owner: string) {
      d.catalog.unregisterOwner(owner);
      for (const [item, usage] of usages) if (usage.owner === owner) usages.delete(item);
    },
  };
}
export type InventoryService = ReturnType<typeof createInventoryService>;
