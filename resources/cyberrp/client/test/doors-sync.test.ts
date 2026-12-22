import { expect, it, vi } from 'vitest';
import { createDoorSync } from '../src/doors/sync';
import { apply, type DoorHandle } from '../src/doors/game';
import type { DoorView } from '../../shared/doors';

const position = { x: 0, y: 0, z: 0 };
const view: DoorView = { hash: '18446744073709551615', state: 'closed', position, allowed: false };
it('handles streaming, drift, radius, dimension and removal', () => {
  let loaded = false;
  const state = { locked: false, on: true, authOn: false };
  const find = vi.fn(() => (loaded ? state : undefined));
  const apply = vi.fn(() => {
    Object.assign(state, { locked: true, on: false, authOn: true });
    return ['lock'];
  });
  const sync = createDoorSync({ find, read: (h) => h, apply, now: Date.now, log: vi.fn() });
  sync.set([view]);
  sync.tick({ ...position, x: 61 });
  sync.tick({ ...position, dimension: 1 });
  expect(find).not.toHaveBeenCalled();
  sync.tick(position);
  expect(apply).not.toHaveBeenCalled();
  loaded = true;
  sync.tick(position);
  sync.tick(position);
  expect(apply).toHaveBeenCalledTimes(1);
  state.locked = false;
  sync.tick(position);
  expect(apply).toHaveBeenCalledTimes(2);
  sync.set([]);
  state.locked = false;
  sync.tick(position);
  expect(apply).toHaveBeenCalledTimes(2);
});
it('queues only differences in order, never forces an opening', () => {
  const sent: string[] = [];
  const ps = {
    IsLocked: () => false,
    IsON: () => true,
    IsAuthorizationModuleOn: () => false,
    IsOpen: () => true,
    GetID: () => 1,
    GetClassName: () => 'DoorControllerPS',
    GetPersistencySystem: () => ({ QueuePSEvent: (_: unknown, __: unknown, a: string) => sent.push(a) }),
    ActionQuestForceClose: () => 'close',
    ActionQuestForceLock: () => 'lock',
    ActionQuestForceAuthorizationEnabled: () => 'auth',
    ActionQuestForceOFF: () => 'off',
  };
  const d = { GetDevicePS: () => ps, isVisuallyOpened: true } as unknown as DoorHandle;
  apply(d, 'open');
  expect(sent).toEqual([]);
  apply(d, 'closed');
  expect(sent).toEqual(['close', 'lock', 'auth', 'off']);
});

it('enables ordinary interaction via the queue and skips matching flags', () => {
  const send = vi.fn();
  const ps = {
    IsLocked: () => true,
    IsON: () => false,
    IsAuthorizationModuleOn: () => true,
    IsOpen: () => false,
    GetID: () => 1,
    GetClassName: () => 'DoorControllerPS',
    GetPersistencySystem: () => ({ QueuePSEvent: send }),
    ActionQuestForceAuthorizationDisabled: () => 'auth-off',
    ActionQuestForceON: () => 'on',
    ActionQuestForceUnlock: () => 'unlock',
  };
  const d = { GetDevicePS: () => ps } as unknown as DoorHandle;
  apply(d, 'closed');
  expect(send).not.toHaveBeenCalled();
  apply(d, 'open');
  expect(send.mock.calls.map((args) => args[2])).toEqual(['auth-off', 'on', 'unlock']);
  ps.IsON = () => true;
  send.mockClear();
  apply(d, 'open');
  expect(send.mock.calls.map((args) => args[2])).toEqual(['auth-off', 'unlock']);
});
