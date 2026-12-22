import { expect, it, vi } from 'vitest';
import { createDoorPrompt } from '../src/doors/prompt';

it('prioritizes only a nearby allowed target and otherwise preserves the vehicle binding', () => {
  const toggle = vi.fn(),
    vehicle = vi.fn(),
    show = vi.fn(),
    hide = vi.fn();
  const view = {
    hash: '123',
    position: { x: 1, y: 0, z: 0 },
    state: 'closed' as 'open' | 'closed',
    allowed: true,
  };
  let aim: string | undefined;
  const prompt = createDoorPrompt({
    target: () => (aim === view.hash ? view : undefined),
    position: () => ({ x: 0, y: 0, z: 0 }),
    range: () => 2.5,
    show,
    hide,
    toggle,
  });
  prompt.press(vehicle);
  expect(vehicle).toHaveBeenCalledOnce();
  aim = '123';
  prompt.poll();
  prompt.press(vehicle);
  expect(show).toHaveBeenCalledWith('open');
  expect(toggle).toHaveBeenCalledWith('123');
  expect(vehicle).toHaveBeenCalledOnce();
  view.state = 'open';
  prompt.poll();
  expect(show).toHaveBeenLastCalledWith('close');
  view.allowed = false;
  prompt.poll();
  prompt.press(vehicle);
  expect(hide).toHaveBeenCalledOnce();
  view.allowed = true;
  view.position.x = 3;
  prompt.poll();
  prompt.press(vehicle);
  expect(toggle).toHaveBeenCalledOnce();
  expect(vehicle).toHaveBeenCalledTimes(3);
  expect(show).toHaveBeenCalledTimes(2);
});
