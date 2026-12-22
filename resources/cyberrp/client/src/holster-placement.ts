import { gamedataItemType as ItemType } from '@cybermp/client-types/enums';
import { effectiveHolster, holsterSpot, HOLSTER_CHOICES, HOLSTER_DEFAULT, HOLSTER_KIND_FAMILIES, type HolsterKind, type HolsterFamily, type HolsterSlot } from '../../server/src/inventory/holster';
export { HOLSTER_KINDS, HOLSTER_KIND_FAMILIES, type HolsterKind } from '../../server/src/inventory/holster';
export type { HolsterFamily, HolsterSlot } from '../../server/src/inventory/holster';
export interface HolsterWeapon { key: string; family: HolsterFamily; kind?: HolsterKind; preferred?: HolsterSlot }
export type HolsterPlacement<T extends HolsterWeapon = HolsterWeapon> = T & { slot: HolsterSlot };

/** Reserve explicit choices first, then fill free spots, preserving wheel order. */
export function placeHolsterWeapons<T extends HolsterWeapon>(wheel: readonly T[]): HolsterPlacement<T>[] {
  const weapons = wheel.slice(0, 3);
  const used = new Set<ReturnType<typeof holsterSpot>>();
  const slots: (HolsterSlot | undefined)[] = [];
  const reserve = (index: number, slot: HolsterSlot): boolean => {
    const spot = holsterSpot(slot);
    if (used.has(spot)) return false;
    used.add(spot);
    slots[index] = slot;
    return true;
  };

  weapons.forEach((weapon, index) => {
    if (weapon.preferred !== undefined && HOLSTER_CHOICES[weapon.family].includes(weapon.preferred)) {
      reserve(index, weapon.preferred);
    }
  });
  weapons.forEach((weapon, index) => {
    if (slots[index] !== undefined) return;
    const defaultSlot = HOLSTER_DEFAULT[weapon.family];
    let choices = [defaultSlot, ...HOLSTER_CHOICES[weapon.family].filter(slot => slot !== defaultSlot)];
    if (weapon.family === 'rifle') {
      const style = effectiveHolster(weapon.family, weapon.preferred ?? null).endsWith('Straight') ? 'Straight' : 'Tilted';
      choices = [...choices.filter(slot => slot.endsWith(style)), ...choices.filter(slot => !slot.endsWith(style))];
    }
    choices.some(slot => reserve(index, slot));
  });
  return weapons.flatMap((weapon, index) => {
    const slot = slots[index];
    return slot === undefined ? [] : [{ ...weapon, slot }];
  });
}

export type HolsterBinding = { bindName: string; slotName: string };
export const HOLSTER_CHEST: HolsterBinding = { bindName: 'ItemAttachmentSlots', slotName: 'Chest' };
export const HOLSTER_HIPS: HolsterBinding = { bindName: 'slots', slotName: 'hips' };
/** A remote player is an NPC puppet: no `ItemAttachmentSlots` nor `slots`, one `Item_Attachment_Slot` with both points. */
export const NPC_HOLSTER_CHEST: HolsterBinding = { bindName: 'Item_Attachment_Slot', slotName: 'Chest' };
export const NPC_HOLSTER_HIPS: HolsterBinding = { bindName: 'Item_Attachment_Slot', slotName: 'Hips' };
export const HOLSTER_BINDINGS: readonly HolsterBinding[] = [HOLSTER_CHEST, HOLSTER_HIPS, NPC_HOLSTER_CHEST, NPC_HOLSTER_HIPS];
/** The binding the puppet can resolve: the player one when its slot component is there, else the NPC one. */
export function puppetBinding(binding: HolsterBinding, slotComponents: readonly string[]): HolsterBinding {
  if (slotComponents.includes(binding.bindName) || !slotComponents.includes(NPC_HOLSTER_CHEST.bindName)) return binding;
  return binding === HOLSTER_HIPS ? NPC_HOLSTER_HIPS : NPC_HOLSTER_CHEST;
}
export function holsterBinding(slot: HolsterSlot): HolsterBinding {
  return slot === 'hipLeft' || slot === 'hipRight' || slot === 'lowerBack' ? HOLSTER_HIPS : HOLSTER_CHEST;
}

export type HolsterTransform = readonly [number, number, number, number, number, number, number];
export const HOLSTER_TRANSFORMS: Record<HolsterFamily, Partial<Record<HolsterSlot, HolsterTransform>>> = {
  blade: {
    back: [0, 0.13, 0, 0.3536, -0.3536, -0.6124, 0.6124],
    hipLeft: [0.0295, 0.0462, -0.1916, -0.4859, -0.4627, -0.5246, 0.5240],
    hipRight: [0.0380, 0.0061, 0.1863, -0.4859, -0.4627, -0.5246, 0.5240],
  },
  pistol: {
    hipRight: [0.0380, -0.0439, 0.1963, 0.3804, -0.6265, 0.3112, 0.6050],
    hipLeft: [0.0295, -0.0738, -0.1916, 0.2658, -0.6830, 0.4115, 0.5417],
    // Tuned in game on 2026-12-04 (rpholster nudge pistol lowerBack): grip up, barrel to V's right.
    lowerBack: [0.1280, 0.1000, 0.1100, 0.5811, 0.3565, -0.3350, -0.6503],
  },
  rifle: {
    backLeftTilted: [0, 0.15, 0, 0.1830, 0.1830, 0.6830, 0.6830],
    backRightTilted: [0, 0.15, 0, -0.6830, 0.6830, -0.1830, 0.1830],
    backLeftStraight: [0, 0.15, -0.08, 0, 0, 0.7071, 0.7071],
    backRightStraight: [0, 0.15, 0.12, 0.7071, -0.7071, 0, 0],
  },
};

/** Each supported ItemType has one family and one correction kind. */
export const HOLSTER_ITEM_TYPES: ReadonlyMap<number, { family: HolsterFamily; kind: HolsterKind }> = new Map([
  [ItemType.Wea_Katana, { family: HOLSTER_KIND_FAMILIES.katana, kind: 'katana' }],
  [ItemType.Wea_LongBlade, { family: HOLSTER_KIND_FAMILIES.katana, kind: 'katana' }],
  [ItemType.Wea_Sword, { family: HOLSTER_KIND_FAMILIES.katana, kind: 'katana' }],
  [ItemType.Wea_ShortBlade, { family: HOLSTER_KIND_FAMILIES.shortBlade, kind: 'shortBlade' }],
  [ItemType.Wea_Knife, { family: HOLSTER_KIND_FAMILIES.shortBlade, kind: 'shortBlade' }],
  [ItemType.Wea_Machete, { family: HOLSTER_KIND_FAMILIES.machete, kind: 'machete' }],
  [ItemType.Wea_OneHandedClub, { family: HOLSTER_KIND_FAMILIES.club, kind: 'club' }],
  [ItemType.Wea_TwoHandedClub, { family: HOLSTER_KIND_FAMILIES.twoHandedClub, kind: 'twoHandedClub' }],
  [ItemType.Wea_Hammer, { family: HOLSTER_KIND_FAMILIES.hammer, kind: 'hammer' }],
  [ItemType.Wea_Axe, { family: HOLSTER_KIND_FAMILIES.axe, kind: 'axe' }],
  [ItemType.Wea_Chainsword, { family: HOLSTER_KIND_FAMILIES.chainsword, kind: 'chainsword' }],
  [ItemType.Wea_Handgun, { family: HOLSTER_KIND_FAMILIES.handgun, kind: 'handgun' }],
  [ItemType.Wea_Revolver, { family: HOLSTER_KIND_FAMILIES.revolver, kind: 'revolver' }],
  [ItemType.Wea_SubmachineGun, { family: HOLSTER_KIND_FAMILIES.smg, kind: 'smg' }],
  [ItemType.Wea_AssaultRifle, { family: HOLSTER_KIND_FAMILIES.assaultRifle, kind: 'assaultRifle' }],
  [ItemType.Wea_Rifle, { family: HOLSTER_KIND_FAMILIES.assaultRifle, kind: 'assaultRifle' }],
  [ItemType.Wea_Shotgun, { family: HOLSTER_KIND_FAMILIES.shotgun, kind: 'shotgun' }],
  [ItemType.Wea_ShotgunDual, { family: HOLSTER_KIND_FAMILIES.shotgun, kind: 'shotgun' }],
  [ItemType.Wea_SniperRifle, { family: HOLSTER_KIND_FAMILIES.sniper, kind: 'sniper' }],
  [ItemType.Wea_PrecisionRifle, { family: HOLSTER_KIND_FAMILIES.sniper, kind: 'sniper' }],
  [ItemType.Wea_LightMachineGun, { family: HOLSTER_KIND_FAMILIES.machineGun, kind: 'machineGun' }],
  [ItemType.Wea_HeavyMachineGun, { family: HOLSTER_KIND_FAMILIES.machineGun, kind: 'machineGun' }],
]);

export const HOLSTER_KIND_TRANSFORMS: Partial<Record<HolsterKind, Partial<Record<HolsterSlot, HolsterTransform>>>> = {};

export function holsterTransform(family: HolsterFamily, kind: HolsterKind | undefined, slot: HolsterSlot): HolsterTransform | undefined {
  return (kind === undefined ? undefined : HOLSTER_KIND_TRANSFORMS[kind]?.[slot]) ?? HOLSTER_TRANSFORMS[family][slot];
}
