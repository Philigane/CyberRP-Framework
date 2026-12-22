import type { GroundPile } from '../inventory/schemas';

export const BAG_MODEL_PATH = 'base\\gameplay\\loot\\loot_bags\\base_player_drop_bag.ent';

/** One native bag object per ground pile, created through injected mp calls. */
export function createBagObjects(d: {
  create(pile: GroundPile): number;
  destroy(objectId: number): void;
  log(m: string, e?: unknown): void;
}) {
  const objects = new Map<number, number>();
  const api = {
    show(pile: GroundPile): void {
      if (objects.has(pile.id)) return;
      let objectId: number;
      try {
        objectId = d.create(pile);
        objects.set(pile.id, objectId);
      }
      catch (error) { d.log(`CyberRP: [inventory] bag object for pile ${pile.id} failed`, error); return; }
      try { d.log(`CyberRP: [bags] object ${objectId} for pile ${pile.id} at ${pile.x.toFixed(2)},${pile.y.toFixed(2)},${pile.z.toFixed(2)} dim ${pile.dimension}`); } catch { /* diagnostics only */ }
    },
    hide(pileId: number): void {
      const objectId = objects.get(pileId);
      if (objectId === undefined) return;
      objects.delete(pileId);
      try { d.destroy(objectId); }
      catch (error) { d.log(`CyberRP: [inventory] bag object ${objectId} destroy failed`, error); return; }
      try { d.log(`CyberRP: [bags] object ${objectId} destroyed (pile ${pileId})`); } catch { /* diagnostics only */ }
    },
    clear(): void {
      for (const pileId of [...objects.keys()]) api.hide(pileId);
    },
  };
  return api;
}
