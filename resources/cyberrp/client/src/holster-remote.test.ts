import { afterEach, expect, it, vi } from 'vitest';
import type { MpClient } from '@cybermp/client-types';
import type { HolsterReport } from '../../server/src/rpc/holster-schema';
import { installRemoteHolster } from './holster-remote';
import { HOLSTER_TRANSFORMS, HOLSTER_KIND_TRANSFORMS } from './holster-placement';

const report: HolsterReport = { weapons: ['backLeftTilted', 'backRightTilted'].map(slot => ({
  record: 'Items.Rifle', family: 'rifle', slot: slot as 'backLeftTilted' | 'backRightTilted',
  meshes: [{ hash: '123', appearance: 'default', mask: '7' }],
})), drawn: 0 };
function harness(slots: string[] = ['ItemAttachmentSlots', 'slots']) {
  vi.useFakeTimers();
  class Mesh {
    mesh = 0n; meshAppearance = ''; chunkMask = 0n; name = '';
    parentTransform = undefined;
    p = { x: 0, y: 0, z: 0 }; q = { i: 0, j: 0, k: 0, r: 1 }; visible = true; transforms = 0;
    IsA(name: string) { return name === 'entMeshComponent'; }
    SetLocalTransform(p: Mesh['p'], q: Mesh['q']) { this.p = { ...p }; this.q = { ...q }; this.transforms++; }
    GetLocalPosition() { return this.p; }
    GetLocalOrientation() { return this.q; }
    Toggle(on: boolean) { this.visible = on; }
  }
  let meshes: Mesh[] = [];
  let gameId = 100;
  let exists = true;
  const reassemble = vi.fn(() => { meshes = meshes.map(c => Object.assign(new Mesh(), c, { visible: true })); });
  const position = { x: 0, y: 0, z: 0 };
  const orientation = { i: 0, j: 0, k: 0, r: 1 };
  const read = vi.fn((_name: string, _slot: string) => [true, { Position: position, Orientation: orientation }]);
  const slotComponents = slots.map(name => ({ name, GetSlotTransform: (slot: string) => read(name, slot), IsA: (type: string) => type === 'entSlotComponent' }));
  const puppet = { GetWorldPosition: () => ({ x: 0, y: 0, z: 0 }), GetWorldOrientation: () => orientation, GetComponents: () => [...slotComponents, ...meshes], AddComponent: (c: Mesh) => {
    meshes.push(c);
  }, ReassembleWithComponents: reassemble };
  const events = new Map<string, (...args: number[]) => void>();
  const log = vi.fn();
  const mp = { network: { getLocalPlayerId: () => 1, getPlayerGameId: () => gameId },
    game: { WorldPosition: { ToVector4: (v: unknown) => v }, entEntityID: class {}, entMeshComponent: Mesh, entHardTransformBinding: class {}, Vector4: class {}, Quaternion: class {},
      redResourceReferenceScriptToken: { GetHash: (mesh: bigint) => mesh },
      ScriptGameInstance: { FindEntityByID: () => exists ? puppet : undefined } },
    events: { on: (event: string, handler: (...args: number[]) => void) => events.set(event, handler) } };
  const remote = installRemoteHolster(mp as unknown as MpClient, log);
  return { ...remote, read, position, log, reassemble, meshes: () => meshes, advance: (ms = 500) => vi.advanceTimersByTime(ms),
    vanish: () => { meshes = []; }, exists: (value: boolean) => { exists = value; },
    gameId: (value: number) => { gameId = value; meshes = []; },
    event: (name: string) => events.get(name)!(2, gameId) };
}
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });
it('tracks streamed copies, hides drawn weapons and reuses pooled copies', () => {
  const h = harness(); h.update({ playerId: 2, report }); h.advance(300);
  expect(h.meshes().map(c => c.parentTransform)).toEqual([undefined, undefined]);
  expect(h.meshes().map(c => c.visible)).toEqual([false, true]);
  expect(h.meshes().map(c => c.transforms)).toEqual([0, 18]);
  const c = h.meshes()[1]!;
  expect([c.p.x, c.p.y, c.p.z, c.q.i, c.q.j, c.q.k, c.q.r]).toEqual(HOLSTER_TRANSFORMS.rifle.backRightTilted);
  h.update({ playerId: 2, report: { ...report, drawn: 1 } }); h.advance();
  expect(h.meshes().map(c => c.visible)).toEqual([true, false]);
  h.update({ playerId: 2, report: null });
  expect(h.meshes().every(c => !c.visible)).toBe(true);
  h.update({ playerId: 2, report }); h.advance(1000);
  expect(h.reassemble).toHaveBeenCalledTimes(1);
  h.reset(); expect(h.meshes().every(c => !c.visible)).toBe(true);
});
it('reacquires replaced native wrappers by name', () => {
  const h = harness(); h.update({ playerId: 2, report }); h.advance(300);
  h.reassemble(); h.advance(1000);
  expect(h.meshes().map(c => c.visible)).toEqual([false, true]);
});
it('keeps its copies when the engine no longer reports their names', () => {
  // In game, the names of added components read back empty after reassembly.
  const h = harness(); h.update({ playerId: 2, report }); h.advance(300);
  h.vanish(); h.advance(5000);
  expect(h.reassemble).toHaveBeenCalledTimes(1);
  expect(h.log).not.toHaveBeenCalledWith('HOLSTER remote rebuilt after vanish player=2');
});
it('ignores missing and local puppets and retains reports for stream in', () => {
  const h = harness(); h.exists(false); h.update({ playerId: 2, report }); h.advance(1000);
  expect(h.reassemble).not.toHaveBeenCalled();
  h.exists(true); h.event('remotePlayerStreamIn'); h.advance(300);
  expect(h.meshes()).toHaveLength(2);
  h.update({ playerId: 1, report }); expect(h.reassemble).toHaveBeenCalledTimes(1);
  h.event('remotePlayerStreamOut'); h.gameId(101); h.advance(1000);
  expect(h.meshes()).toHaveLength(0);
  h.event('remotePlayerStreamIn'); h.advance(300);
  expect(h.meshes()).toHaveLength(2);
});
it('forgets changed game ids and stops tracking after stream out or clear', () => {
  const h = harness(); h.update({ playerId: 2, report });
  const old = h.meshes(); h.event('remotePlayerStreamOut'); h.exists(false); h.advance(1000);
  expect(old.map(c => c.transforms)).toEqual([0, 0]);
  h.exists(true); h.gameId(101); h.event('remotePlayerStreamIn'); h.advance(300);
  h.gameId(102); h.advance(800);
  expect(h.reassemble).toHaveBeenCalledTimes(3);
  h.update({ playerId: 2, report: null }); h.advance(1000);
  expect(h.meshes().every(c => !c.visible)).toBe(true);
});

it('follows a moving hip slot every 16ms and stops when hidden', () => {
  const h = harness();
  const hip: HolsterReport = { weapons: [{ ...report.weapons[0]!, family: 'pistol', slot: 'hipRight' }], drawn: null };
  h.update({ playerId: 2, report: hip }); h.advance(16);
  const c = h.meshes()[0]!;
  expect(h.read).toHaveBeenCalledWith('slots', 'hips');
  expect(c.parentTransform).toBeUndefined();
  expect(c.name).toMatch(/^cyberrp_holster_remote_\d+$/);
  const x = c.p.x;
  h.position.x = 2; h.advance(16);
  expect(c.p.x).toBeCloseTo(x + 2);
  h.update({ playerId: 2, report: null }); h.advance(1000);
  expect(c.transforms).toBe(2);
  expect(c.visible).toBe(false);
  h.event('resourceStop');
  expect(vi.getTimerCount()).toBe(0);
});

it('updates offsets for a kind correction and falls back for legacy reports and uncorrected slots', () => {
  const correction = [1, 2, 3, 0, 0, 0, 1] as const;
  HOLSTER_KIND_TRANSFORMS.sniper = { backLeftTilted: correction };
  try {
    const h = harness();
    h.update({ playerId: 2, report }); h.advance(300);
    h.update({ playerId: 2, report: { ...report, drawn: null, weapons: report.weapons.map(w => ({ ...w, kind: 'sniper' })) } });
    h.advance(300);
    const transforms = () => h.meshes().filter(c => c.visible).map(c => [c.p.x, c.p.y, c.p.z, c.q.i, c.q.j, c.q.k, c.q.r]);
    expect(transforms()).toEqual(expect.arrayContaining([correction, HOLSTER_TRANSFORMS.rifle.backRightTilted]));
    expect(transforms()).toHaveLength(2);
    h.update({ playerId: 2, report: { ...report, drawn: null } }); h.advance(300);
    expect(transforms()).toEqual([HOLSTER_TRANSFORMS.rifle.backLeftTilted, HOLSTER_TRANSFORMS.rifle.backRightTilted]);
    h.reset();
  } finally { delete HOLSTER_KIND_TRANSFORMS.sniper; }
});

it('tracks copies using the slots of an NPC puppet, which has no player slot components', () => {
  const hips: HolsterReport = { weapons: [
    { record: 'Items.Rifle', family: 'rifle', slot: 'backLeftTilted', meshes: [{ hash: '123', appearance: 'default', mask: '7' }] },
    { record: 'Items.Pistol', family: 'pistol', slot: 'hipRight', meshes: [{ hash: '456', appearance: 'default', mask: '7' }] },
  ], drawn: null };
  const h = harness(['Item_Attachment_Slot', 'UI_Slots']); h.update({ playerId: 2, report: hips }); h.advance(300);
  expect(h.read).toHaveBeenCalledWith('Item_Attachment_Slot', 'Chest');
  expect(h.read).toHaveBeenCalledWith('Item_Attachment_Slot', 'Hips');
  expect(h.meshes().map(c => c.visible)).toEqual([true, true]);
  h.advance(1000);
  expect(h.reassemble).toHaveBeenCalledTimes(1);
});
it('keeps the player slot components when the puppet has them', () => {
  const h = harness(['ItemAttachmentSlots', 'slots', 'Item_Attachment_Slot']); h.update({ playerId: 2, report }); h.advance(300);
  expect(h.read).toHaveBeenCalledWith('ItemAttachmentSlots', 'Chest');
});

it('shares the follower and stops writing immediately on a generation change', () => {
  const h = harness();
  h.update({ playerId: 2, report: { ...report, drawn: null } });
  h.advance(16);
  expect(vi.getTimerCount()).toBe(2); // reconciliation and one follower
  const old = h.meshes();
  expect(old.map(c => c.transforms)).toEqual([1, 1]);
  h.gameId(101);
  h.advance(32);
  expect(old.map(c => c.transforms)).toEqual([1, 1]);
  expect(vi.getTimerCount()).toBe(1);
});

it('does not track unresolved slots', () => {
  const h = harness([]);
  h.update({ playerId: 2, report });
  h.advance(1000);
  expect(h.meshes().every(c => !c.visible && !c.transforms)).toBe(true);
  expect(vi.getTimerCount()).toBe(1);
});
