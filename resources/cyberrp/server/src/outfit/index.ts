import type { InvResult } from '@cyberrp/sdk/types';
import { OUTFIT_MS, type OutfitStart } from '../../../shared/outfit';
import { clothingArea } from '../inventory/mirror';
import type { InventoryService } from '../inventory/service';
import { createOutfit, outfitData, OUTFIT, planUse } from './model';

export interface OutfitHooks {
  token(): string;
  now?(): number;
  blocked(id: number): boolean;
  stopRelay?(id: number, startedAt: number): void;
  send(id: number, event: OutfitStart): void;
}
type Pending = { token: string; entryId: number; characterId: number; start: number; relayedAt?: number; timer: ReturnType<typeof setTimeout> };
const failure = (reason = 'inventory.invalidAction'): InvResult => ({ ok: false, reason });
const ttl = 10000;

export function createOutfits(d: OutfitHooks & {
  service: InventoryService;
  notice(id: number, message: string): void;
  t(id: number, key: string): string;
}) {
  const inv = d.service.inventoryInternal;
  const now = d.now ?? Date.now;
  const pending = new Map<number, Pending>();
  function create(id: number, name: string) {
    const { entries, catalog } = inv.snapshot(id);
    const worn = entries.flatMap(e => {
      const area = e.worn && clothingArea(e, catalog);
      return area ? [{ area, item: e.item, quality: e.quality }] : [];
    });
    if (!worn.length) return failure('outfit.nothingWorn');
    const metadata = createOutfit(name, worn);
    if (!metadata) return failure();
    const result = inv.add(id, OUTFIT, 1, { metadata }, 'ui');
    return !result.ok && result.reason === 'weight' ? failure('inventory.tooHeavy') : result;
  }
  function lookup(id: number, entryId: number) {
    const { player, entries, catalog } = inv.snapshot(id);
    const entry = entries.find(e => e.id === entryId && e.item === OUTFIT);
    const data = outfitData(entry?.metadata);
    if (!data) return;
    return { characterId: player.character.id, data, plan: planUse(entries, data, e => clothingArea(e, catalog)) };
  }
  function rename(id: number, entryId: number, name: string) {
    const current = lookup(id, entryId);
    const metadata = current && outfitData({ ...current.data, name });
    if (!current || !metadata) return failure();
    return inv.mutate(current.characterId, [{ kind: 'patch', id: entryId, metadata }], 'ui');
  }
  function dropped(id: number) {
    const p = pending.get(id);
    if (p) clearTimeout(p.timer);
    pending.delete(id);
  }
  function claimRelay(id: number, startedAt = now()) {
    const p = pending.get(id);
    if (!p || p.relayedAt !== undefined || now() - p.start >= ttl || d.blocked(id)) return false;
    p.relayedAt = startedAt;
    return true;
  }
  function cancel(id: number, token: string) {
    const p = pending.get(id);
    if (p?.token !== token) return false;
    dropped(id);
    if (p.relayedAt !== undefined) d.stopRelay?.(id, p.relayedAt);
    return true;
  }
  function use(id: number, entryId: number) {
    const refuse = (key: string) => { d.notice(id, d.t(id, key)); return false; };
    const prior = pending.get(id);
    if (prior && now() - prior.start >= ttl) dropped(id);
    if (pending.has(id) || d.blocked(id)) return refuse('outfit.blocked');
    const current = lookup(id, entryId);
    if (!current || current.plan.mode === 'none') return refuse('outfit.nothingToWear');
    const token = d.token();
    pending.set(id, { token, entryId, characterId: current.characterId, start: now(),
      timer: setTimeout(() => cancel(id, token), ttl) });
    try { d.send(id, { token, ms: OUTFIT_MS }); }
    catch { dropped(id); return refuse('outfit.blocked'); }
    return true;
  }
  function finish(id: number, token: string): InvResult {
    const p = pending.get(id);
    if (!p || p.token !== token || now() - p.start < OUTFIT_MS) return failure();
    dropped(id);
    if (now() - p.start >= ttl || d.blocked(id)) return failure('outfit.blocked');
    // Re-resolve the outfit and its pieces after any intervening transfer or inventory changes.
    const entryId = inv.resolveEntryId(p.characterId, p.entryId);
    const current = lookup(id, entryId);
    if (!current || current.characterId !== p.characterId || current.plan.mode === 'none') return failure('outfit.nothingToWear');
    const { plan, data } = current;
    return inv.mutate(p.characterId, [
      ...plan.ops.map(op => ({ kind: 'patch' as const, ...op })),
      { kind: 'patch', id: entryId, metadata: { name: data.name, garments: data.garments } },
    ], 'ui');
  }
  const api = d.service.forOwner('cyberrp');
  api.defineItem({ id: OUTFIT, category: 'misc', weight: 0.01, stackable: false, maxStack: 1,
    labels: { fr: 'Tenue', en: 'Outfit' } });
  api.registerUsable(OUTFIT, (player, entry) => use(player.id, entry.id));
  return { create, rename, use, finish, cancel, dropped, claimRelay };
}
