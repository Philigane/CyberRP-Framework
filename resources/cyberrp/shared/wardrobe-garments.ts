import adminCatalog from './admin-catalog.json';

/**
 * Admin catalog clothing category → wardrobe area. The inventory catalog
 * (inventory-catalog.json) resolves every garment of these categories to the
 * same area; server/test/admin/admin-catalog.test.ts checks it.
 */
export const CLOTHING_CATEGORY_AREAS = {
  headwear: 'head',
  eyewear: 'face',
  jackets: 'outer_chest',
  shirts: 'inner_chest',
  legwear: 'legs',
  footwear: 'feet',
  outfits: 'outfit',
} as const;

export type WardrobeArea = (typeof CLOTHING_CATEGORY_AREAS)[keyof typeof CLOTHING_CATEGORY_AREAS];

/**
 * Every obtainable garment of the game, from the admin catalog (generated from
 * TweakDB by tools/item-icons), with its full record id and wardrobe area, in
 * catalog order. It is the one list of garment ids shared by the admin catalog,
 * the inventory and the character creation.
 */
export const wardrobeGarments: readonly { id: string; area: WardrobeArea }[] = adminCatalog.items.flatMap((item) =>
  Object.hasOwn(CLOTHING_CATEGORY_AREAS, item.category)
    ? [{ id: `Items.${item.id}`, area: CLOTHING_CATEGORY_AREAS[item.category as keyof typeof CLOTHING_CATEGORY_AREAS] }]
    : [],
);
