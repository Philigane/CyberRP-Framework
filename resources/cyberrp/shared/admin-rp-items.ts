/** CyberRP items (not game records) offered in the admin give list next to the generated catalogue. */
export const adminRpItems = [
  { id: 'cyberrp:cigarette', name: 'Cigarette', nameFr: 'Cigarette', category: 'consumables' },
  // Ammunition: stored as `Items.<id>`, mirrored to the game's `Ammo.*` records (client/src/inventory/game.ts).
  { id: 'HandgunAmmo', name: 'Handgun ammo', nameFr: 'Munitions de pistolet', category: 'ammo' },
  { id: 'RifleAmmo', name: 'Rifle ammo', nameFr: 'Munitions de fusil', category: 'ammo' },
  { id: 'ShotgunAmmo', name: 'Shotgun shells', nameFr: 'Cartouches de fusil à pompe', category: 'ammo' },
  { id: 'SniperAmmo', name: 'Sniper rifle ammo', nameFr: 'Munitions de fusil de précision', category: 'ammo' },
] as const;

/** Game records are stored with the `Items.` prefix; CyberRP items keep their namespaced id. */
export const adminItemRecord = (item: string): string => (item.includes(':') ? item : 'Items.' + item);
