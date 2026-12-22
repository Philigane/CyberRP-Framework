/** The families of the F7 menu, in the order of the top row. */
export const adminFamilies = ['players', 'movement', 'world', 'objects', 'economy', 'itp', 'announce'] as const;
export type AdminFamily = (typeof adminFamilies)[number];

/** The pages listed in the left column of each family; Players lists people instead. */
export const adminPages = {
  players: [],
  movement: ['me', 'coords', 'places', 'tags'],
  world: ['time', 'entities', 'doors'],
  objects: ['items', 'vehicles', 'owned'],
  economy: ['accounts', 'machines', 'terminals', 'garages'],
  itp: ['camera'],
  announce: ['server', 'player'],
} as const;

export type AdminPage = (typeof adminPages)[keyof typeof adminPages][number];

/** The pages of the left column for this family, the first one opening by default. */
export function familyPages(family: AdminFamily): readonly AdminPage[] {
  return adminPages[family];
}
