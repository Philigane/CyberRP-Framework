export type VehicleLocation = 'world' | 'destroyed' | 'garage' | 'repair' | 'impound';
export type VehicleOwner = { kind: 'character' | 'organization'; id: number };
export type CoOwnerOrigin = 'admin' | 'sale' | 'hack' | 'sdk';
export type ChipOrigin = 'owner' | 'copy' | 'org' | 'admin' | 'sdk';
export interface Pose { x: number; y: number; z: number; yaw: number; dimension: number }
export interface OwnedVehicle {
  id: number; plate: string; model: string; appearance: string; owner: VehicleOwner;
  location: VehicleLocation; garageId: number | null; pose: Pose;
  locked: boolean; lockVersion: number; minRank: number; customization: unknown | null;
  lastDriver: { characterId: number; chip: string | null } | null; createdAt: number;
}
export interface CoOwner { characterId: number; registeredName: string; origin: CoOwnerOrigin; trace: unknown; addedAt: number }
export interface Chip { serial: string; vehicleId: number; lockVersion: number; issuedTo: number | null; origin: ChipOrigin; issuedAt: number; revokedAt: number | null }
export interface Garage { id: number; name: string; kind: 'public' | 'private'; owner: VehicleOwner | null; capacity: number; machineId: number | null; spawn: Pose }
export const CHIP_ITEM = 'vehicle_chip';
