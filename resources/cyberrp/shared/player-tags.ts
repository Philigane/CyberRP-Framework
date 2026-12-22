export const minTagDistance = 25;
export const maxTagDistance = 5000;
export const defaultTagDistance = 500;

export type TagSettings = { enabled: boolean; distance: number };

export type TagPosition = {
  id: number;
  position: { x: number; y: number; z: number } | null;
};

export type ScreenTag = { id: number; x: number; y: number };
