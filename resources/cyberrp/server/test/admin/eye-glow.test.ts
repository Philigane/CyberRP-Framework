import { expect, it, vi } from 'vitest';
import { createEyeGlowCommand } from '../../src/admin/eye-glow';
import { EYE_GLOW_COLORS } from '../../../shared/eye-glow';
function setup(group: 'user' | 'admin' = 'admin') {
  const set = vi.fn(() => true);
  const eyeGlow = { set, isOn: vi.fn(), releaseOwner: vi.fn(), current: vi.fn(), stop: vi.fn(), list: vi.fn() };
  return { set, command: createEyeGlowCommand({ player: () => ({ group }), eyeGlow }).command };
}
it('refuses without permission', () => {
  const { command, set } = setup('user'); expect(command(1, ['gold'])).toContain('permission refusée'); expect(set).not.toHaveBeenCalled();
});
it('sets gold and intensity', () => {
  const { command, set } = setup(); command(1, ['gold', '0.8']);
  expect(set).toHaveBeenCalledWith(1, 'cyberrp:admin', true, { color: 'gold', intensity: 0.8 });
});
it('turns the admin owner off', () => {
  const { command, set } = setup(); command(1, ['off']); expect(set).toHaveBeenCalledWith(1, 'cyberrp:admin', false);
});
it.each([['teal'], ['red', '2'], ['red', 'NaN'], ['off', '1'], []])('invalid arguments %j show the palette', (...args) => {
  const { command, set } = setup(); const reply = command(1, args);
  for (const color of EYE_GLOW_COLORS) expect(reply).toContain(color);
  expect(set).not.toHaveBeenCalled();
});
