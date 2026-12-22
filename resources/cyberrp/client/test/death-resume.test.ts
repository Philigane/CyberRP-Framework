import { expect, it, vi } from 'vitest';
import { createResume } from '../src/death/resume';

function setup(appearance = true) {
  const log = vi.fn(),
    apply = vi.fn(() => true);
  const r = createResume(log, apply);
  r.start({ characterId: 9, appearance }, 0);
  return { r, apply, log };
}
it('waits for world and appearance and applies once', () => {
  const { r, apply } = setup();
  r.tick(9, false, 1000);
  r.restored(8);
  r.tick(9, false, 2000);
  r.restored(9);
  r.tick(9, true, 3000);
  expect(apply).not.toHaveBeenCalled();
  r.tick(9, false, 4000);
  r.tick(9, false, 5000);
  expect(apply).toHaveBeenCalledOnce();
});
it('skips missing appearances, retries a missing puppet and cancels on reset', () => {
  const { r, apply } = setup(false);
  apply.mockReturnValueOnce(false);
  r.tick(9, false, 100);
  r.tick(9, false, 350);
  expect(apply).toHaveBeenCalledTimes(2);
  r.start({ characterId: 9, appearance: false }, 400);
  r.reset();
  r.tick(9, false, 500);
  expect(apply).toHaveBeenCalledTimes(2);
});
it('logs the cap at 45 seconds and ignores a different character', () => {
  const { r, apply, log } = setup();
  r.tick(9, false, 44999);
  r.tick(8, false, 45000);
  expect(apply).not.toHaveBeenCalled();
  r.tick(9, false, 45000);
  expect(log).toHaveBeenCalledOnce();
  expect(apply).toHaveBeenCalledOnce();
});
