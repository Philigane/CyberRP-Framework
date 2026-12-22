import { EInputAction, EInputKey } from '@cybermp/client-types/enums';

// Keys that open a menu, the overlay or the console, or are not a real
// press (mouse axes, typed text), and the system keys used to switch windows. Any other press stops the local emote.
const menuKeys = new Set<EInputKey>([
  EInputKey.IK_None, EInputKey.IK_Escape, EInputKey.IK_Tab, EInputKey.IK_Enter, EInputKey.IK_Backspace,
  EInputKey.IK_I, EInputKey.IK_J, EInputKey.IK_K, EInputKey.IK_M, EInputKey.IK_P, EInputKey.IK_T,
  EInputKey.IK_Alt, EInputKey.IK_Pause, EInputKey.IK_CapsLock, EInputKey.IK_PrintScrn, EInputKey.IK_Tilde,
  EInputKey.IK_NumLock, EInputKey.IK_ScrollLock, EInputKey.IK_Unicode,
  // Left and right Windows keys and the context menu key: switching windows must not end the emote.
  EInputKey.IK_Unknown5B, EInputKey.IK_Unknown5C, EInputKey.IK_Unknown5D,
  EInputKey.IK_MouseHover, EInputKey.IK_MouseX, EInputKey.IK_MouseY, EInputKey.IK_MouseZ, EInputKey.IK_MouseW,
  EInputKey.IK_Pad_Start, EInputKey.IK_Pad_Back_Select,
  EInputKey.IK_Pad_LeftAxisX, EInputKey.IK_Pad_LeftAxisY, EInputKey.IK_Pad_RightAxisX, EInputKey.IK_Pad_RightAxisY,
]);
for (let key = EInputKey.IK_F1; key <= EInputKey.IK_F24; key++) menuKeys.add(key);

export function interruptsEmote(action: EInputAction, key: EInputKey) {
  if (action === EInputAction.IACT_Axis) return key === EInputKey.IK_MouseWheelUp || key === EInputKey.IK_MouseWheelDown;
  return action === EInputAction.IACT_Press && !menuKeys.has(key);
}

const placeKeys = new Set<EInputKey>([
  EInputKey.IK_W, EInputKey.IK_A, EInputKey.IK_S, EInputKey.IK_D, EInputKey.IK_Z, EInputKey.IK_Q,
  EInputKey.IK_Up, EInputKey.IK_Down, EInputKey.IK_Left, EInputKey.IK_Right,
  EInputKey.IK_Space, EInputKey.IK_C, EInputKey.IK_Ctrl,
  EInputKey.IK_Pad_A_CROSS, EInputKey.IK_Pad_B_CIRCLE,
]);
export function interruptsPlace(action: EInputAction, key: EInputKey): boolean {
  if (action === EInputAction.IACT_Axis)
    return key === EInputKey.IK_Pad_LeftAxisX || key === EInputKey.IK_Pad_LeftAxisY;
  return action === EInputAction.IACT_Press && placeKeys.has(key);
}
