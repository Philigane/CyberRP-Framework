import { expect, it, vi } from 'vitest';
import { createPlacePrompt } from '../src/places/prompt';
import type { Place } from '../src/places/detect';

const place: Place = { kind: 'bench', x: 0, y: 1, z: 0, yaw: 180 };
it('shows once after 300 ms, tolerates small drift and clears immediately', () => {
  let time = 0;
  const show = vi.fn(), hide = vi.fn();
  const prompt = createPlacePrompt({ show, hide, now: () => time });
  prompt.update(place);
  expect(prompt.current()).toBeNull();
  time = 299; prompt.update(place); expect(show).not.toHaveBeenCalled();
  time = 300; prompt.update(place);
  expect(show).toHaveBeenCalledExactlyOnceWith({ fr: "S'asseoir", en: 'Sit down' });
  prompt.update({ ...place, x: 0.1 });
  expect(show).toHaveBeenCalledTimes(1);
  expect(prompt.current()?.x).toBe(0.1);
  prompt.update(null);
  expect(hide).toHaveBeenCalledTimes(1);
  expect(prompt.current()).toBeNull();
});
it('restarts stability on a new place or orientation and shows lean text', () => {
  let time = 0;
  const show = vi.fn(), hide = vi.fn();
  const prompt = createPlacePrompt({ show, hide, now: () => time });
  prompt.update(place);
  time = 300; prompt.update(place);
  prompt.update({ ...place, kind: 'rail' });
  expect(prompt.current()).toBeNull();
  expect(hide).toHaveBeenCalledTimes(1);
  time = 600; prompt.update({ ...place, kind: 'rail' });
  expect(show).toHaveBeenLastCalledWith({ fr: "S'appuyer", en: 'Lean' });
  prompt.update({ ...place, kind: 'rail', yaw: 0 });
  expect(prompt.current()).toBeNull();
});
