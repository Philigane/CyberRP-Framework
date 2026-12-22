import type { InvResult, RPPlayer } from '@cyberrp/sdk/types';
import type { CyberRPConfig } from '../config/config';
import type { Ground } from './ground';
import type { InventoryService } from './service';
import { computeMirror, clothingArea, INVENTORY_WHEEL, type Mirror } from './mirror';

export type Report = { spawnId: number; seq: number } & (
  | { kind: 'loot' | 'pickup'; item: string; n: number; quality?: string; parts?: { slot: string; item: string }[] }
  | { kind: 'consumed'; item: string; n: 1 }
  | { kind: 'ammoSpent'; item: string; n: number }
  | { kind: 'equip'; entryId: number; slot: string | null }
  | { kind: 'area'; item: string; area: string }
  | { kind: 'groundTake'; pileId: number; item: string; n: number });
interface Spawn { player: RPPlayer; spawnId: number; seq: number; allowance: Map<string, number>; quick: Set<string> }
/** Slack added to the pickup distance: the client's position is a moment older than the server's. */
const GROUND_TAKE_TOLERANCE = 1.5;
interface World {
  ground: Ground;
  position(id: number): { x: number; y: number; z: number } | undefined;
  dimension(id: number): number | undefined;
}
const refused = (reason = 'inventory.invalidReport'): InvResult => ({ ok: false, reason });
export function createReports(service: InventoryService, cfg: CyberRPConfig['inventory'], world: World, now = Date.now) {
  const spawns = new Map<number, Spawn>();
  const loot = new Map<number, { at: number; item: string }[]>();
  let nextSpawn = Math.max(0, Math.floor(now()));
  const internal = service.inventoryInternal;
  function current(id: number) {
    const snapshot = internal.snapshot(id);
    const spawn = spawns.get(id);
    if (!spawn || snapshot.player !== spawn.player) throw new Error('Inventory spawn is not ready');
    return { ...snapshot, spawn };
  }
  return {
    newSpawn(id: number) {
      const { player } = internal.snapshot(id);
      const spawnId = ++nextSpawn;
      spawns.set(id, { player, spawnId, seq: 0, allowance: new Map(), quick: new Set() });
      return spawnId;
    },
    /** Call only when actually sending a mirror; computing a view must not refill allowances. */
    sent(id: number, mirror: Mirror) {
      const { spawn } = current(id);
      if (mirror.spawnId !== spawn.spawnId) throw new Error('Inventory mirror spawn mismatch');
      spawn.allowance = new Map(mirror.ammo.map(a => [a.item, a.quantity]));
      // Only the items of the two quick slots may be reported as consumed, each within its stack.
      spawn.quick = new Set();
      for (const stack of [mirror.quick.heal, mirror.quick.throw]) {
        if (!stack) continue;
        spawn.quick.add(stack.item);
        spawn.allowance.set(stack.item, stack.quantity);
      }
    },
    mirror(id: number): Mirror {
      const { entries, quick, catalog, spawn } = current(id);
      return { ...computeMirror(entries, quick, { ...cfg.mirrorCaps, catalog }, INVENTORY_WHEEL), spawnId: spawn.spawnId };
    },
    forget(id: number) { spawns.delete(id); },
    handle(id: number, r: Report): InvResult {
      const pendingSpawn = spawns.get(id);
      if (!pendingSpawn || r.spawnId !== pendingSpawn.spawnId || r.seq <= pendingSpawn.seq) return refused();
      const { player, entries, quick, catalog, spawn } = current(id);
      if (r.spawnId !== spawn.spawnId || !Number.isSafeInteger(r.seq) || r.seq <= spawn.seq) return refused();
      // Reserve the sequence before mutations publish synchronous change callbacks.
      const previousSeq = spawn.seq;
      spawn.seq = r.seq;
      let result: InvResult = refused();
      if (r.kind === 'groundTake') {
        const position = world.position(id);
        const pile = world.ground.get(r.pileId);
        if (!pile) result = refused('inventory.pileGone');
        else if (!position || pile.dimension !== (world.dimension(id) ?? 0) ||
            !(Math.hypot(pile.x - position.x, pile.y - position.y, pile.z - position.z) <= cfg.groundPickupDistance + GROUND_TAKE_TOLERANCE)) {
          result = refused('inventory.tooFar');
        } else {
          result = world.ground.take(id, r.pileId, r.item, r.n);
          if (!result.ok && result.reason === 'weight') result = refused('inventory.tooHeavy');
          else if (!result.ok && result.reason === 'missing') result = refused();
        }
      } else if (r.kind === 'loot' || r.kind === 'pickup') {
        if (r.item.startsWith('Items.') && Number.isSafeInteger(r.n) && r.n > 0 && (r.kind !== 'pickup' || cfg.worldPickup.enabled)) {
          const recent = (loot.get(player.character.id) ?? []).filter(e => now() - e.at < 60_000);
          loot.set(player.character.id, recent);
          if (recent.length + 1 <= cfg.lootLimits.perMinute &&
              recent.filter(e => e.item === r.item).length + 1 <= cfg.lootLimits.perItemPerMinute) {
            const weapon = catalog.get(r.item).category === 'weapon';
            const reservation = { at: now(), item: r.item };
            recent.push(reservation);
            result = internal.add(id, r.item === 'Items.money' ? 'cash' : r.item, r.n, {
              quality: weapon && cfg.worldPickup.weaponQuality === 'client' ? r.quality ?? null : null,
              parts: weapon && cfg.worldPickup.weaponParts === 'client' ? r.parts ?? [] : [],
            }, r.kind === 'loot' ? 'game:loot' : 'game:pickup');
            if (!result.ok) recent.splice(recent.indexOf(reservation), 1);
          }
        }
      } else if (r.kind === 'consumed' || r.kind === 'ammoSpent') {
        const available = spawn.allowance.get(r.item) ?? 0;
        const isQuick = spawn.quick.has(r.item);
        if (Number.isSafeInteger(r.n) && r.n > 0 && r.n <= available &&
            (r.kind === 'consumed' ? isQuick && r.n === 1 : !isQuick)) {
          spawn.allowance.set(r.item, available - r.n);
          result = internal.spend(id, r.item, r.n, r.kind === 'consumed');
          if (!result.ok) spawn.allowance.set(r.item, available);
        }
      } else if (r.kind === 'equip') {
        const entry = entries.find(e => e.id === r.entryId);
        if (entry && computeMirror(entries, quick, { ...cfg.mirrorCaps, catalog }, INVENTORY_WHEEL).weapons.some(w => w.entryId === entry.id) &&
            (r.slot === null || ['1', '2', '3'].includes(r.slot)) &&
            !entries.some(e => e.id !== entry.id && r.slot !== null && e.equipSlot === r.slot)) {
          result = internal.mutate(player.character.id, [{ kind: 'patch', id: entry.id, equipSlot: r.slot }], 'ui');
        }
      } else if (r.kind === 'area') {
        const matching = entries.filter(e => e.item === r.item);
        if (r.item !== 'cyberrp:outfit' && matching.length && !catalog.get(r.item).area && /^[a-zA-Z_]{1,64}$/.test(r.area) &&
            ['clothing', 'misc'].includes(catalog.get(r.item).category) &&
            !entries.some(e => e.item !== r.item && e.worn && clothingArea(e, catalog) === r.area)) {
          result = internal.mutate(player.character.id, matching.map(e => ({ kind: 'patch', id: e.id,
            metadata: { ...e.metadata, inventoryArea: r.area } })), 'ui');
        }
      }
      if (!result.ok && spawn.seq === r.seq) spawn.seq = previousSeq;
      return result;
    },
  };
}
