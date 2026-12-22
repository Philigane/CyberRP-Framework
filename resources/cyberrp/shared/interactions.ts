import manifest from './interactions.json';

export type PlaceKind = 'bench' | 'couch' | 'rail' | 'wall';
export type Vec3 = { x: number; y: number; z: number };
export type Place = Vec3 & { kind: PlaceKind; yaw: number };
export type Pose = { workspot: string; smokeTag?: string; exitTag?: string };
export type Consumable = {
  workspot: string;
  prop: string;
  slot: 'AttachmentSlots.WeaponRight' | 'AttachmentSlots.WeaponLeft';
  propDelayMs: number;
  jump?: { tag: string; atMs: number };
};
// A null place with smoking=true represents a player smoking while standing or walking.
export type InteractionState = { playerId: number; place: Place | null; smoking?: boolean };

export const interactions: {
  places: Record<PlaceKind, Pose>;
  smokeStanding?: Pose;
  consumables: { eat: Consumable; drink: Consumable };
} = manifest as {
  places: Record<PlaceKind, Pose>;
  consumables: { eat: Consumable; drink: Consumable };
};
