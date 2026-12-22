import { expect, it, vi } from 'vitest';
import { createThirdPersonPolicy, thirdPersonConfig } from '../src/third-person';

it('defaults to allowed and only accepts a boolean override', () => {
  expect(thirdPersonConfig.parse({}).allowThirdPerson).toBe(true);
  expect(thirdPersonConfig.parse({ allowThirdPerson: false }).allowThirdPerson).toBe(false);
  expect(() => thirdPersonConfig.parse({ allowThirdPerson: 'true' })).toThrow();
});

it('publishes initial permission and live changes to loaded viewers', () => {
  let json: unknown = {};
  const publish = vi.fn();
  const policy = createThirdPersonPolicy({ read: () => json, viewers: () => [1, 2], publish, log: vi.fn() });
  expect(policy.get()).toBe(false);
  policy.refresh();
  expect(publish.mock.calls).toEqual([[1, true], [2, true]]);
  policy.publish(3);
  expect(publish).toHaveBeenLastCalledWith(3, true);
  publish.mockClear();
  policy.refresh();
  expect(publish).not.toHaveBeenCalled();
  json = { allowThirdPerson: false };
  policy.refresh();
  expect(policy.get()).toBe(false);
  expect(publish.mock.calls).toEqual([[1, false], [2, false]]);
});

it('revokes on invalid JSON/settings and recovers when corrected', () => {
  const read = vi.fn<() => unknown>(() => ({}));
  const publish = vi.fn();
  const log = vi.fn();
  const policy = createThirdPersonPolicy({ read, viewers: () => [1], publish, log });
  policy.refresh();
  read.mockImplementation(() => { throw new Error('incomplete JSON'); });
  policy.refresh();
  policy.refresh();
  expect(publish).toHaveBeenLastCalledWith(1, false);
  expect(log.mock.calls.filter(([message]) => message.includes('config invalid'))).toHaveLength(1);
  read.mockReturnValue({ allowThirdPerson: true });
  expect(policy.refresh()).toBe(true);
  expect(publish).toHaveBeenLastCalledWith(1, true);
});
