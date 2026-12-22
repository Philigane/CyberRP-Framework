import { expect, it, vi } from 'vitest';
import { travel } from '../src/travel';
const target = { x: 3, y: 4, z: 0 };
function setup() {
  let now = 0;
  const move = vi.fn(),
    log = vi.fn();
  const deps = {
    move,
    log,
    current: () => true,
    blocked: () => false,
    loading: () => now === 100,
    now: () => now,
    wait: async () => {
      now += 100;
    },
    position: () => (now ? target : { x: 0, y: 0, z: 0 }),
  };
  return deps;
}
it('moves synchronously and confirms off-path after native loading', async () => {
  const d = setup();
  const result = travel(d, target);
  expect(d.move).toHaveBeenCalledOnce();
  expect(await result).toEqual(target);
  expect(d.log).toHaveBeenLastCalledWith(
    expect.stringContaining('distance=5.0m call=0ms native=100ms total=300ms'),
  );
});
it('does not move blocked actors and cancels outdated polling', async () => {
  const d = setup();
  await travel({ ...d, blocked: () => true }, target);
  expect(d.move).not.toHaveBeenCalled();
  expect(await travel({ ...d, current: () => false }, target)).toBeUndefined();
  expect(d.move).not.toHaveBeenCalled();
});
it('times out when the player never reaches the destination', async () => {
  const d = setup();
  expect(
    await travel({ ...d, position: () => undefined }, target),
  ).toBeUndefined();
  expect(d.log).toHaveBeenLastCalledWith(expect.stringContaining('timeout'));
});
