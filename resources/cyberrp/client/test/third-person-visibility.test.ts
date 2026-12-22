import type { entIComponent } from '@cybermp/client-types/game';
import { expect, it, vi } from 'vitest';
import { captureHeadVisibility } from '../src/third-person-visibility';

function mesh(name = 'he_000_pma__basehead', initial = false, id = '') {
  let active = initial;
  return { id, GetName: () => name, GetClassName: () => 'entSkinnedMeshComponent',
    IsEnabled: vi.fn(() => active), Toggle: vi.fn((value: boolean) => { active = value; }),
    chunkMask: 0, visibilityAnimationParam: 'hide_head' };
}
const list = (...values: ReturnType<typeof mesh>[]) => values as unknown as entIComponent[];

it('logs both snapshots and added duplicate meshes, restores each state only once', () => {
  const disabled = mesh(), active = mesh('face_rig', true), added = mesh();
  const shadow = mesh('head_shadowmesh'), representation = mesh('TPPRepresentation');
  const log = vi.fn();
  const state = captureHeadVisibility(list(disabled, active, shadow, representation), log);
  state.afterAttach(list(disabled, active, shadow, representation, added));
  expect(disabled.IsEnabled()).toBe(true);
  expect(added.IsEnabled()).toBe(true);
  expect(shadow.Toggle).not.toHaveBeenCalled();
  expect(representation.Toggle).not.toHaveBeenCalled();
  expect(log).toHaveBeenCalledWith(expect.stringContaining('stage=before-attach'));
  expect(log).toHaveBeenCalledWith(expect.stringContaining('stage=after-attach'));
  expect(log).toHaveBeenCalledWith('CyberRP: TPP head component additions=1');
  expect(disabled.chunkMask).toBe(0);
  expect(state.restore()).toBe(true);
  state.restore();
  expect(disabled.IsEnabled()).toBe(false);
  expect(added.IsEnabled()).toBe(false);
  expect(active.IsEnabled()).toBe(true);
  expect(disabled.Toggle.mock.calls).toEqual([[true], [false]]);
});

it('preserves the pre-attach state across fresh native proxies', () => {
  const original = mesh(undefined, false, '123'), proxy = mesh(undefined, true, '123');
  const state = captureHeadVisibility(list(original), vi.fn());
  state.afterAttach(list(proxy));
  state.restore();
  expect(proxy.Toggle.mock.calls).toEqual([[true], [false]]);
});

it('skips unknown states and falls back to the exposed isEnabled property', () => {
  const unknown = mesh();
  unknown.IsEnabled.mockImplementation(() => { throw Error('unsupported'); });
  const fallback = Object.assign(mesh('heb_000_pwa__basehead_morph'), { isEnabled: false });
  fallback.IsEnabled.mockImplementation(() => { throw Error('unsupported'); });
  fallback.Toggle.mockImplementation(() => { throw Error('unsupported'); });
  const state = captureHeadVisibility(list(unknown, fallback), vi.fn());
  state.afterAttach(list(unknown, fallback));
  expect(unknown.Toggle).not.toHaveBeenCalled();
  expect(fallback.isEnabled).toBe(true);
  expect(state.restore()).toBe(true);
  expect(fallback.isEnabled).toBe(false);
});

it('restores other components after a failure and reports unconfirmed restoration', () => {
  const first = mesh(), second = mesh('face_rig');
  const state = captureHeadVisibility(list(first, second), vi.fn());
  state.afterAttach(list(first, second));
  first.Toggle.mockImplementation(() => { throw Error('lost component'); });
  expect(state.restore()).toBe(false);
  expect(second.IsEnabled()).toBe(false);
});
