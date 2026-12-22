/**
 * Lot 9: keys an action may never take. They keep their native role (Escape,
 * the F8 console, movement, the mouse) or the one of our screens (I, M, Tab).
 * Left Ctrl stays free: it shows the needs icons (lot 11g-2), and the inventory
 * and the holo map still get it while they are open.
 */
export const FORBIDDEN_KEYS: ReadonlySet<string> = new Set([
  'IK_Escape',
  'IK_F8',
  'IK_I',
  'IK_M',
  'IK_Tab',
  'IK_LeftMouse',
  'IK_RightMouse',
  'IK_MiddleMouse',
  'IK_MouseWheelUp',
  'IK_MouseWheelDown',
  'IK_Mouse4',
  'IK_Mouse5',
  'IK_Mouse6',
  'IK_Mouse7',
  'IK_Mouse8',
  'IK_MouseHover',
  'IK_MouseX',
  'IK_MouseY',
  'IK_MouseZ',
  'IK_MouseW',
  'IK_Z',
  'IK_Q',
  'IK_S',
  'IK_D',
  'IK_W',
  'IK_A',
  'IK_Space',
  'IK_Shift',
  'IK_LShift',
  'IK_RShift',
  'IK_Ctrl',
  'IK_RControl',
]);

const KEY_NAME = /^IK_[A-Za-z0-9_]{1,32}$/;

/**
 * A key name an action may take. Only the shape is checked here: the client
 * also checks the name against the game's `EInputKey` enum.
 */
export function isBindableKey(key: string): boolean {
  return (
    KEY_NAME.test(key) && !FORBIDDEN_KEYS.has(key) && !key.startsWith('IK_Pad_')
  );
}

/** Categories of the core; a resource may also give its own `{ fr, en }` label. */
export const CORE_CATEGORIES = [
  'general',
  'emotes',
  'vehicles',
  'jobs',
  'admin',
] as const;
export type CoreCategory = (typeof CORE_CATEGORIES)[number];

/** What a player sees of a key: `IK_F5` → `F5`, `IK_L` → `L`. */
export function keyLabel(key: string): string {
  return key.startsWith('IK_') ? key.slice(3) : key;
}
