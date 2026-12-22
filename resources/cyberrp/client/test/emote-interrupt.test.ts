import { describe, expect, it } from 'vitest';
import { EInputAction, EInputKey } from '@cybermp/client-types/enums';
import { interruptsEmote, interruptsPlace } from '../src/emote-interrupt';

describe('interruptsEmote', () => {
  it('stops on movement, jump, crouch, weapon and mouse buttons', () => {
    for (const key of [EInputKey.IK_Z, EInputKey.IK_W, EInputKey.IK_Q, EInputKey.IK_S, EInputKey.IK_D, EInputKey.IK_Space,
      EInputKey.IK_C, EInputKey.IK_Ctrl, EInputKey.IK_Shift, EInputKey.IK_1, EInputKey.IK_2, EInputKey.IK_LeftMouse,
      EInputKey.IK_RightMouse, EInputKey.IK_MouseWheelUp, EInputKey.IK_R, EInputKey.IK_F]) {
      expect(interruptsEmote(EInputAction.IACT_Press, key)).toBe(true);
    }
  });
  it('ignores menu keys, mouse movement and releases', () => {
    for (const key of [EInputKey.IK_Escape, EInputKey.IK_Tab, EInputKey.IK_I, EInputKey.IK_M, EInputKey.IK_F4,
      EInputKey.IK_F6, EInputKey.IK_F7, EInputKey.IK_F10, EInputKey.IK_MouseX, EInputKey.IK_T]) {
      expect(interruptsEmote(EInputAction.IACT_Press, key)).toBe(false);
    }
    expect(interruptsEmote(EInputAction.IACT_Release, EInputKey.IK_Z)).toBe(false);
  });
  it('ignores the Windows and menu keys used to switch windows', () => {
    for (const key of [EInputKey.IK_Unknown5B, EInputKey.IK_Unknown5C, EInputKey.IK_Unknown5D, EInputKey.IK_Alt]) {
      expect(interruptsEmote(EInputAction.IACT_Press, key)).toBe(false);
    }
  });
});

it('only movement, jump and crouch interrupt places', () => {
  for (const key of [EInputKey.IK_W, EInputKey.IK_Z, EInputKey.IK_Space, EInputKey.IK_C]) {
    expect(interruptsPlace(EInputAction.IACT_Press, key)).toBe(true);
    expect(interruptsPlace(EInputAction.IACT_Release, key)).toBe(false);
  }
  for (const key of [EInputKey.IK_1, EInputKey.IK_F4, EInputKey.IK_H, EInputKey.IK_LeftMouse])
    expect(interruptsPlace(EInputAction.IACT_Press, key)).toBe(false);
});
