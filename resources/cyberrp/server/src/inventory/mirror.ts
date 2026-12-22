import { holsterChoice, type HolsterSlot } from './holster';
import type { InventoryEntry } from '@cyberrp/sdk/types';
import catalogData from '../../../shared/inventory-catalog.json';
import adminCatalog from '../../../shared/admin-catalog.json';
import { createCatalog, type Catalog } from './catalog';
import type { Quick } from './quick';

export type { Quick } from './quick';
type QuickStack = { item: string; quantity: number } | null;
export interface Mirror {
  spawnId: number;
  weapons: { entryId: number; item: string; quality: string | null; parts: { slot: string; item: string }[]; slot: string; holster: HolsterSlot | null }[];
  worn: { entryId: number; item: string; area: string }[];
  /** the stacks the game holds for the heal and throwable slots (capped); a slot with none left is null */
  quick: { heal: QuickStack; throw: QuickStack };
  /**
   * the two quick slots as the HUD shows them: the real stack, never capped; `item` is null for an
   * empty slot or one with none left (shown as an empty square), the quantity is then 0
   */
  hud: { heal: { item: string | null; quantity: number }; throw: { item: string | null; quantity: number } };
  ammo: { item: string; quantity: number }[];
  /** every weapon record the character holds, bag included (capped): the client prewarms their holster copies */
  owned: { item: string; holster: HolsterSlot | null }[];
  money: 0;
}
export const INVENTORY_WHEEL: 'wheel3' | 'inHand1' = 'wheel3';
const defaultCatalog = createCatalog(catalogData, { defaultItemWeight: 0.5, moneyWeightPerUnit: 0.0001 });

/** Explicit preset families: unknown weapons never authorize arbitrary ammunition. */
export function weaponAmmo(item: string): string | undefined {
  if (/^Items.(?:Preset|Legendary)_(Lexington|Unity|Liberty|Nue|Omaha|Kenshin|Yukimura|Tamayura|Chao|Slaughtomatic|Overture|Burya|Metel|Nova|Quasar|Ticon|Silverhand)(_|$)/.test(item)) return 'Items.HandgunAmmo';
  if (/^Items.Preset_(Ajax|Copperhead|Masamune|Sidewinder|Kyubi|Umbra|Psalm|Pulsar|Saratoga|Shingen|Dian|Fenrir|Guillotine|Warden|Defender|Senkoh|MA70)(_|$)/.test(item)) return 'Items.RifleAmmo';
  if (/^Items.Preset_(Carnage|Crusher|Igla|Zhuo|Satara|Testera|Pozhar|Tactician)(_|$)/.test(item)) return 'Items.ShotgunAmmo';
  if (/^Items.Preset_(Grad|Nekomata|Ashura|Overwatch|Rasetsu|Achilles|Sor22|Kolac)(_|$)/.test(item)) return 'Items.SniperAmmo';
  return AMMO_BY_RECORD.get(item);
}

// The other firearms the admin catalog knows: the game's ammunition per weapon class (SMGs and heavy weapons use rifle rounds).
const AMMO_BY_CATEGORY: Record<string, string> = {
  handguns: 'Items.HandgunAmmo', smgs: 'Items.RifleAmmo', rifles: 'Items.RifleAmmo', heavy: 'Items.RifleAmmo',
  shotguns: 'Items.ShotgunAmmo', snipers: 'Items.SniperAmmo',
};
const AMMO_BY_RECORD = new Map(adminCatalog.items.flatMap((e: { id: string; category?: string }) => {
  const ammo = e.category ? AMMO_BY_CATEGORY[e.category] : undefined;
  return ammo ? [['Items.' + e.id, ammo] as const] : [];
}));
export function clothingArea(entry: InventoryEntry, catalog: Catalog = defaultCatalog): string | undefined {
  return catalog.get(entry.item).area ?? (typeof entry.metadata?.inventoryArea === 'string' ? entry.metadata.inventoryArea : undefined);
}
/** Bounds the prewarm cost: each owned weapon adds a copy per holster spot and mesh. */
export const OWNED_WEAPONS_CAP = 24;
export function computeMirror(entries: readonly InventoryEntry[], quick: Quick,
  caps: { ammo: number; consumable: number; catalog?: Catalog }, wheel: 'wheel3' | 'inHand1'): Mirror {
  const catalog = caps.catalog ?? defaultCatalog;
  const weapons = entries.filter(e => e.item.startsWith('Items.') && e.equipSlot !== null && catalog.get(e.item).category === 'weapon')
    .sort((a, b) => a.equipSlot!.localeCompare(b.equipSlot!) || a.id - b.id).slice(0, wheel === 'inHand1' ? 1 : 3)
    .map(e => ({ entryId: e.id, item: e.item, quality: e.quality, parts: e.parts.map(p => ({ ...p })), slot: e.equipSlot!, holster: holsterChoice(e.metadata) }));
  const totals = (item: string) => entries.reduce((n, e) => n + (e.item === item ? e.quantity : 0), 0);
  const stack = (item: string | null): QuickStack => {
    const amount = item ? Math.min(totals(item), caps.consumable) : 0;
    return item?.startsWith('Items.') && catalog.get(item).category === 'consumable' && amount > 0 ? { item, quantity: amount } : null;
  };
  const shown = (item: string | null) => {
    const quantity = item ? totals(item) : 0;
    return { item: item && quantity > 0 ? item : null, quantity };
  };
  const owned = [...new Map(entries.filter(e => e.item.startsWith('Items.') && catalog.get(e.item).category === 'weapon')
    .map(e => [e.item, { item: e.item, holster: holsterChoice(e.metadata) }] as const).reverse()).values()]
    .sort((a, b) => a.item.localeCompare(b.item)).slice(0, OWNED_WEAPONS_CAP);
  return { spawnId: 0, weapons, owned,
    worn: entries.flatMap(e => {
      const area = clothingArea(e, catalog);
      return e.worn && e.item.startsWith('Items.') && area ? [{ entryId: e.id, item: e.item, area }] : [];
    }),
    quick: { heal: stack(quick.heal), throw: stack(quick.throw) },
    hud: { heal: shown(quick.heal), throw: shown(quick.throw) },
    ammo: [...new Set(weapons.flatMap(w => weaponAmmo(w.item) ?? []))].flatMap(item => {
      const quantity = Math.min(totals(item), caps.ammo);
      return quantity > 0 ? [{ item, quantity }] : [];
    }), money: 0 };
}
