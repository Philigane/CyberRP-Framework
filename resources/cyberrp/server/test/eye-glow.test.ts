import { expect, it, vi } from 'vitest';
import { createEyeGlow } from '../src/eye-glow';
function setup() {
  const dimensions = new Map([[1, 0], [2, 0], [3, 1]]);
  const publish = vi.fn();
  const glow = createEyeGlow({
    config: () => ({ intensity: 0.33, colors: { 'cyberrp:map': 'cyan', police: 'red' }, defaultColor: 'blue' }),
    dimension: id => dimensions.get(id), viewers: () => [...dimensions.keys()], publish,
  });
  return { glow, publish, dimensions };
}
it('map on publishes cyan to viewers in the same dimension, self flagged', () => {
  const { glow, publish } = setup();
  expect(glow.set(1, 'cyberrp:map', true)).toBe(true);
  expect(publish.mock.calls).toEqual([
    [1, { playerId: 1, self: true, color: 'cyan', intensity: 0.33 }],
    [2, { playerId: 1, self: false, color: 'cyan', intensity: 0.33 }],
  ]);
});
it('newest module wins, previous comes back', () => {
  const { glow, publish } = setup();
  glow.set(1, 'cyberrp:map', true); glow.set(1, 'police', true);
  expect(glow.current(1)?.color).toBe('red');
  glow.set(1, 'police', false); expect(glow.current(1)?.color).toBe('cyan');
  glow.set(1, 'cyberrp:map', false); expect(glow.isOn(1)).toBe(false);
  expect(publish.mock.lastCall?.[1].color).toBeNull();
});
it('on twice then off once turns the module off', () => {
  const { glow } = setup();
  glow.set(1, 'cyberrp:map', true); glow.set(1, 'police', true); glow.set(1, 'cyberrp:map', true);
  expect(glow.current(1)?.color).toBe('cyan');
  glow.set(1, 'cyberrp:map', false); expect(glow.current(1)?.color).toBe('red');
});
it('unchanged state publishes nothing', () => {
  const { glow, publish } = setup();
  glow.set(1, 'police', true); glow.set(1, 'police', true);
  expect(publish).toHaveBeenCalledTimes(2);
});
it('default colour for an unknown module', () => {
  const { glow } = setup(); glow.set(1, 'mobi', true);
  expect(glow.current(1)?.color).toBe('blue');
});
it('override colour and intensity', () => {
  const { glow } = setup(); glow.set(1, 'cyberrp:admin', true, { color: 'gold', intensity: 1 });
  expect(glow.current(1)).toEqual({ color: 'gold', intensity: 1 });
});
it('releaseOwner restores the previous module for every player', () => {
  const { glow } = setup(); glow.set(1, 'cyberrp:map', true);
  glow.set(1, 'police', true); glow.set(2, 'police', true); glow.releaseOwner('police');
  expect(glow.current(1)?.color).toBe('cyan'); expect(glow.isOn(2)).toBe(false);
});
it('stop publishes off and clears owners', () => {
  const { glow, publish } = setup(); glow.set(1, 'police', true); glow.stop(1);
  expect(glow.isOn(1)).toBe(false); expect(publish.mock.lastCall?.[1].color).toBeNull();
});
it('dimension change republishes', () => {
  const { glow, dimensions, publish } = setup(); glow.set(1, 'police', true); publish.mockClear();
  dimensions.set(1, 1);
  expect(glow.list(3)).toEqual([{ playerId: 1, self: false, color: 'red', intensity: 0.33 }]);
  expect(publish).toHaveBeenCalledWith(2, { playerId: 1, self: false, color: null, intensity: 0.33 });
  expect(publish).toHaveBeenCalledWith(3, { playerId: 1, self: false, color: 'red', intensity: 0.33 });
});
it('list includes self and only the same dimension', () => {
  const { glow } = setup(); glow.set(1, 'police', true); glow.set(3, 'police', true);
  expect(glow.list(1)).toEqual([{ playerId: 1, self: true, color: 'red', intensity: 0.33 }]);
});
it('refuses a player without a dimension and clears departed players', () => {
  const { glow, dimensions } = setup(); expect(glow.set(9, 'police', true)).toBe(false);
  glow.set(1, 'police', true); dimensions.delete(1); glow.list(2); expect(glow.isOn(1)).toBe(false);
});
