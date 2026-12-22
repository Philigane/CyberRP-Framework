export { doorHash } from '../server/src/doors/hash';
export type DoorState = 'open' | 'closed';
export type DoorOwner = { kind: 'organization' | 'character'; id: number };
export interface Door {
  hash: string;
  label: string;
  owner: DoorOwner;
  minRank: number;
  state: DoorState;
  position: { x: number; y: number; z: number };
}
export type DoorView = Pick<Door, 'hash' | 'state' | 'position'> & { allowed: boolean };
