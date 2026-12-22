import { afterEach, expect, it, vi } from 'vitest';
import type { MpClient } from '@cybermp/client-types';
import { installRemoteReveal } from './remote-reveal';

function setup() {
  vi.useFakeTimers();
  let gameId = 10;
  const handlers = new Map<string, (id: number, game: unknown) => void>();
  const on = handlers.set.bind(handlers);
  const components: unknown[] = [];
  const puppet = { GetComponents: () => components, AddComponent: vi.fn(), ReassembleWithComponents: vi.fn() };
  const log = vi.fn();
  installRemoteReveal({
    network: { getPlayerGameId: () => gameId }, events: { on, onServer: on },
    game: {
      hashes: { toCname: (name: string) => BigInt(name) },
      redResourceReferenceScriptToken: { GetHash: (ref: bigint) => ref },
      entMeshComponent: class {}, entEntityID: class {}, ScriptGameInstance: { FindEntityByID: () => puppet } },
  } as unknown as MpClient, log);
  return {
    puppet, log, components,
    receive: (rows: unknown[]) => handlers.get('cyberrp:remoteAppearanceChanged')!(2, rows),
    change: () => gameId++,
    fire: (name?: string) => name ? handlers.get(name)!(2, gameId) : handlers.get('cyberrp:remoteAppearanceChanged')!(2, []),
  };
}
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });
it('reveals after 3s and 1s and drops stale jobs', () => {
  const h = setup();
  h.fire('remotePlayerStreamIn');
  vi.advanceTimersByTime(2000);
  vi.advanceTimersByTime(999);
  expect(h.puppet.AddComponent).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(h.puppet.AddComponent).toHaveBeenCalledWith(expect.objectContaining({
    mesh: 8581810313483429337n, isEnabled: false, meshAppearance: 'default',
  }));
  expect(h.puppet.ReassembleWithComponents).toHaveBeenCalledWith([h.puppet.AddComponent.mock.calls[0]![0]]);
  h.fire();
  vi.advanceTimersByTime(999);
  expect(h.puppet.AddComponent).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(1);
  expect(h.puppet.AddComponent).toHaveBeenCalledTimes(2);
  h.fire(); h.change(); vi.advanceTimersByTime(1000);
  h.fire('remotePlayerStreamIn'); h.fire('remotePlayerStreamOut'); h.fire(); vi.advanceTimersByTime(3000);
  h.fire('remotePlayerStreamIn'); h.fire('resourceStop'); vi.advanceTimersByTime(3000);
  expect(h.puppet.AddComponent).toHaveBeenCalledTimes(2);
});
it('limits additions per game id and logs the limit once', () => {
  const h = setup();
  for (let i = 0; i < 32; i++) { h.fire(); vi.advanceTimersByTime(1000); }
  expect(h.puppet.AddComponent).toHaveBeenCalledTimes(30);
  expect(h.log.mock.calls.filter(([s]) => s.includes('limit'))).toHaveLength(1);
  h.change(); h.fire('remotePlayerStreamIn'); vi.advanceTimersByTime(3000);
  expect(h.puppet.AddComponent).toHaveBeenCalledTimes(31);
});

function part(cls = 'entSkinnedMeshComponent', app = '4', enabled = true) {
  return {
    GetClassName: () => cls, mesh: 16698743370284784001n, morphResource: 7n,
    meshAppearance: app, IsEnabled: () => enabled, Toggle: vi.fn(),
  };
}

it('uses the latest rounded variant, skips ambiguity and rigid meshes, and falls back on unanimous paths', () => {
  const h = setup();
  const exact = part(undefined, '9007199254740993');
  const unknown = part();
  const rigid = part('entMeshComponent', exact.meshAppearance);
  const morph = part('entMorphTargetSkinnedMeshComponent', '8', false);
  const garment = part('entGarmentSkinnedMeshComponent', exact.meshAppearance, false);
  const path = Number(exact.mesh);
  h.receive([[path, 1, true]]);
  vi.advanceTimersByTime(1000);
  h.components.push(exact, unknown, rigid, morph, garment);
  h.receive([[path, 1, true], [path, 9007199254740992, false], [7, 1, true], [7, 2, true]]);
  vi.advanceTimersByTime(499);
  expect(exact.Toggle).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(exact.Toggle).toHaveBeenCalledWith(false);
  expect(morph.Toggle).toHaveBeenCalledWith(true);
  for (const c of [unknown, rigid, garment]) expect(c.Toggle).not.toHaveBeenCalled();
  expect(h.log).toHaveBeenCalledWith('REVEAL states player=2 toggled=2');
});

it.each(['change', 'remotePlayerStreamOut', 'resourceStop'])('drops delayed toggles after %s', event => {
  const h = setup();
  const c = part();
  h.components.push(c);
  h.receive([[Number(c.mesh), 4, false]]);
  vi.advanceTimersByTime(1000);
  if (event === 'change') h.change();
  else h.fire(event);
  vi.advanceTimersByTime(500);
  expect(c.Toggle).not.toHaveBeenCalled();
});

it('continues applying removals after the reveal limit without adding more components', () => {
  const h = setup();
  for (let i = 0; i < 30; i++) { h.fire(); vi.advanceTimersByTime(1500); }
  const c = part('entGarmentSkinnedMeshComponent');
  h.components.push(c);
  h.receive([[Number(c.mesh), 5, false]]);
  vi.advanceTimersByTime(1500);
  expect(h.puppet.AddComponent).toHaveBeenCalledTimes(30);
  expect(c.Toggle).toHaveBeenCalledWith(false);
});
