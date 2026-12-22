import { describe, expect, it } from 'vitest';
import { resolveText } from '../../../shared/ui';
import { isBindableKey, keyLabel } from '../../../shared/ui-keys';

describe('lot 9 shared helpers', () => {
  it('accepts free keys and refuses reserved, unknown-shaped and pad keys', () => {
    expect(isBindableKey('IK_G')).toBe(true);
    expect(isBindableKey('IK_F9')).toBe(true);
    expect(isBindableKey('IK_Escape')).toBe(false);
    expect(isBindableKey('IK_LeftMouse')).toBe(false);
    expect(isBindableKey('IK_Z')).toBe(false);
    expect(isBindableKey('IK_Pad_A_CROSS')).toBe(false);
    // left Ctrl is the needs reveal default; right Ctrl stays reserved
    expect(isBindableKey('IK_LControl')).toBe(true);
    expect(isBindableKey('IK_RControl')).toBe(false);
    expect(isBindableKey('G')).toBe(false);
  });
  it('labels keys without the IK_ prefix', () => {
    expect(keyLabel('IK_F5')).toBe('F5');
    expect(keyLabel('IK_L')).toBe('L');
  });
  it('resolves texts in the player language', () => {
    expect(resolveText({ fr: 'Bonjour', en: 'Hello' }, 'en')).toBe('Hello');
    expect(resolveText('Salut', 'en')).toBe('Salut');
  });
});
