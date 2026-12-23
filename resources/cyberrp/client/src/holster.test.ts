import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MpClient } from '@cybermp/client-types';
import { gamedataItemType } from '@cybermp/client-types/enums';
import { HOLSTER_CHEST, HOLSTER_HIPS, HOLSTER_TRANSFORMS, HOLSTER_KIND_TRANSFORMS } from './holster-placement';
import { rotateLocal } from './holster-frame';
import type { HolsterTransform } from './holster-placement';
import { installHolster } from './holster';

const mirrorListeners = vi.hoisted(() => new Set<(mirror: { weapons: import('../../server/src/inventory/mirror').Mirror['weapons'] }) => void>());
vi.mock('./rpc/inventory', () => ({ inventoryMirror: {
  subscribe: (listener: Parameters<typeof mirrorListeners.add>[0]) => {
    mirrorListeners.add(listener);
    return () => mirrorListeners.delete(listener);
  },
} }));

vi.mock('../../shared/holster-meshes.json', () => ({ default: {
  'Items.Seeded': [{ hash: '789', appearance: 'seed', mask: '18446744073709551615' }],
  'Items.SeededUnused': [{ hash: '987', appearance: 'default', mask: '18446744073709551615' }],
  'Items.Bagged': [{ hash: '654', appearance: 'default', mask: '18446744073709551615' }],
} }));
vi.mock('../../shared/holster-types.json', () => ({ default: { 'Items.Bagged': 'Wea_Machete' } }));

function harness(options: { record?: string; cached?: boolean; drawn?: boolean; types?: number[]; itp?: boolean; tweak?: Record<string, number> } = {}) {
  vi.useFakeTimers();
  class Mesh {
    name = ''; mesh = 123n; meshAppearance = 'default'; chunkMask = 18446744073709551615n;
    parentTransform = { bindName: '', slotName: '' };
    position = { x: 0, y: 0, z: 0 }; orientation = { i: 0, j: 0, k: 0, r: 1 };
    visible = true; transforms = 0;
    IsA(name: string) { return name === 'entMeshComponent'; }
    SetLocalTransform(p: Mesh['position'], q: Mesh['orientation']) { this.position = { ...p }; this.orientation = { ...q }; this.transforms++; }
    GetLocalPosition() { return this.position; }
    GetLocalOrientation() { return this.orientation; }
    Toggle(on: boolean) { this.visible = on; }
  }
  const record = options.record ?? 'Items.Rifle';
  const ids = [0, 1, 2].map(rngSeed => ({ id: record, rngSeed, uniqueCounter: 0 }));
  let wheel = ids.slice(0, 2);
  let drawn: typeof ids[number] | undefined = options.drawn === false ? undefined : ids[0];
  let loaded = true;
  let meshes: Mesh[] = [];
  const reassemble = vi.fn(() => { meshes = meshes.map(c => Object.assign(new Mesh(), c, { visible: true })); });
  const frames: Record<string, HolsterTransform> = {
    'ItemAttachmentSlots/Chest': [10, 20, 30, 0, 0, 0, 1],
    'slots/hips': [10, 20, 28, 0, 0, 0, 1],
  };
  const slotRead = vi.fn((name: string, slot: string) => {
    const t = frames[name + '/' + slot];
    return t ? [true, { Position: { x: { Bits: t[0]*1000 }, y: { Bits: t[1]*1000 }, z: { Bits: t[2]*1000 } },
      Orientation: { i: t[3], j: t[4], k: t[5], r: t[6] } }] : [false, null];
  });
  const slotComponents = ['ItemAttachmentSlots', 'slots'].map(name => ({ name,
    IsA: (type: string) => type === 'entSlotComponent', GetSlotTransform: (slot: string) => slotRead(name, slot) }));
  const player = {
    GetEntityID: () => 'V', GetComponents: () => [...meshes, ...slotComponents],
    AddComponent: (c: Mesh) => { meshes.push(c); },
    ReassembleWithComponents: reassemble,
  };
  const commands = new Map<string, (id: number, args: string[]) => void>();
  const events = new Map<string, () => void>();
  const storage = new Map<string, string>();
  if (options.cached) storage.set('cyberrp:holsterMeshes', JSON.stringify({
    [record]: [{ hash: '123', appearance: 'default', mask: '18446744073709551615' }],
    'Items.Unused': [{ hash: '456', appearance: 'default', mask: '18446744073709551615' }],
  }));
  const log = vi.fn();
  const setGlobal = vi.fn();
  let itp = options.itp;
  const mp = {
    meta: { setGlobal, getGlobalMeta: (key: string) => key === 'cyberrp:itpEnabled' ? itp : undefined },
    game: {
      GetPlayerObject: () => player,
      WorldPosition: { ToVector4: (p: { x: { Bits: number }; y: { Bits: number }; z: { Bits: number } }) =>
        ({ x: p.x.Bits / 1000, y: p.y.Bits / 1000, z: p.z.Bits / 1000 }) },
      Vector4: class {}, Quaternion: class {}, entMeshComponent: Mesh, entHardTransformBinding: class {},
      redResourceReferenceScriptToken: { GetHash: (hash: bigint) => hash },
      gameItemID: { IsValid: (id: unknown) => !!id },
      ScriptedPuppet: { GetActiveWeapon: () => drawn ? { GetItemID: () => drawn } : undefined },
      ScriptGameInstance: {
        GetTransactionSystem: () => ({
          GetItemList: () => [true, Object.entries(options.tweak ?? {}).map(([id, type]) =>
            ({ GetID: () => ({ id, rngSeed: 9, uniqueCounter: 0 }), GetItemType: () => type }))],
          GetItemInSlot: () => drawn ? { GetItemID: () => drawn, GetComponents: () => [new Mesh()] } : undefined,
          GetItemData: (_p: unknown, item: typeof ids[number]) => ({ GetItemType: () => options.types?.[item.rngSeed] ?? gamedataItemType.Wea_Rifle }),
        }),
        GetScriptableSystemsContainer: () => ({ Get: () => ({ GetItemInEquipSlot: (_p: unknown, _a: unknown, i: number) => wheel[i] }) }),
      },
    },
    localStorage: {
      get: (key: string) => storage.get(key) ?? '', set: (key: string, value: string) => storage.set(key, value), save: () => {},
    },
    commands: { add: (name: string, callback: (id: number, args: string[]) => void) => commands.set(name, callback) },
    events: { on: (name: string, callback: () => void) => events.set(name, callback) },
  };
  const families = vi.fn();
  const reports = vi.fn();
  const installed = installHolster(mp as unknown as MpClient, log, () => loaded, families, reports);
  // Lifecycle tests use explicitly chosen opposite sides, never automatic allocation.
  for (const listener of mirrorListeners) listener({ weapons: [1, 2].map(slot => ({
    entryId: slot, item: record, quality: null, parts: [], slot: String(slot),
    holster: slot === 1 ? 'backLeftTilted' as const : 'backRightTilted' as const,
  })) });
  return {
    advance: (ms = 350) => vi.advanceTimersByTime(ms),
    frames, slotRead, meshes: () => meshes, reassemble, storage, log, families, setGlobal, reports, resend: installed.resend,
    mirror: (weapons: import('../../server/src/inventory/mirror').Mirror['weapons'], owned?: import('../../server/src/inventory/mirror').Mirror['owned']) => { for (const listener of mirrorListeners) listener({ weapons, owned } as never); },
    record: (index: number, record: string) => { ids[index]!.id = record; },
    draw: (index?: number) => { drawn = index === undefined ? undefined : ids[index]; },
    addStale: (hash = 123n) => {
      const c = new Mesh(); c.mesh = hash;
      c.parentTransform = { bindName: 'ItemAttachmentSlots', slotName: 'Chest' };
      meshes.push(c); return c;
    },
    dropCopies: () => { meshes = []; },
    unload: () => { loaded = false; },
    itp: (on: boolean | undefined) => { itp = on; },
    wheel: (count: number) => { wheel = ids.slice(0, count); },
    command: (cmd: string) => commands.get('rpholster')!(0, cmd.split(' ')),
    stop: () => events.get('resourceStop')!(),
  };
}
afterEach(() => { mirrorListeners.clear(); vi.clearAllTimers(); vi.useRealTimers(); });
describe('holster runtime', () => {
  it('never requests an ITP refresh and logs copies created in third person', () => {
    const h = harness({ itp: true });
    h.advance(2100);
    expect(h.meshes()).toHaveLength(2);
    expect(h.log).toHaveBeenCalledWith('HOLSTER created in third person, visible after next camera change: Items.Rifle');
    h.command('rebuild'); h.advance(700);
    expect(h.setGlobal).not.toHaveBeenCalled();
    h.stop();
  });
  it('prewarms every rifle slot in first person and reuses them on a later choice', () => {
    const h = harness({ itp: false });
    h.advance(1050);
    expect(h.meshes()).toHaveLength(4);
    expect(h.reassemble).toHaveBeenCalledTimes(2);
    expect(h.log).toHaveBeenCalledWith('HOLSTER prewarm 2 copies for Items.Rifle');
    expect(h.setGlobal).not.toHaveBeenCalled();
    expect(h.meshes().filter(c => c.visible)).toHaveLength(1);
    h.mirror([1, 2].map(slot => ({ entryId: slot, item: 'Items.Rifle', quality: null, parts: [], slot: String(slot),
      holster: slot === 1 ? 'backLeftStraight' as const : 'backRightStraight' as const })));
    h.itp(true); h.advance(1400);
    expect(h.meshes()).toHaveLength(4);
    expect(h.reassemble).toHaveBeenCalledTimes(2);
    expect(h.setGlobal).not.toHaveBeenCalled();
    h.stop();
  });
  it('never prewarms in third person or when the ITP state is unknown', () => {
    for (const itp of [true, undefined]) {
      const h = harness({ itp }); h.advance(2100);
      expect(h.meshes()).toHaveLength(2);
      expect(h.reassemble).toHaveBeenCalledTimes(1);
      h.stop(); mirrorListeners.clear(); vi.clearAllTimers();
    }
  });
  it('prewarms bag weapons from the generated type table, hidden, in first person only', () => {
    const h = harness({ itp: true });
    const rifles = [1, 2].map(slot => ({ entryId: slot, item: 'Items.Rifle', quality: null, parts: [], slot: String(slot),
      holster: slot === 1 ? 'backLeftTilted' as const : 'backRightTilted' as const }));
    h.mirror(rifles, [{ item: 'Items.Bagged', holster: null }, { item: 'Items.Rifle', holster: null }] as never);
    h.advance(1400);
    expect(h.meshes().filter(c => c.mesh === 654n)).toHaveLength(0);
    h.itp(false); h.advance(1400);
    const bagged = h.meshes().filter(c => c.mesh === 654n);
    expect(bagged).toHaveLength(1);
    expect(bagged.every(c => !c.visible)).toBe(true);
    h.stop();
  });
  it('prewarms owned weapons off the wheel in first person and reuses them once equipped in ITP', () => {
    const h = harness({ itp: false, tweak: { 'Items.Seeded': gamedataItemType.Wea_Katana, 'Items.Unknown': gamedataItemType.Wea_Fists }, types: [gamedataItemType.Wea_Rifle, gamedataItemType.Wea_Rifle, gamedataItemType.Wea_Katana] });
    const rifles = [1, 2].map(slot => ({ entryId: slot, item: 'Items.Rifle', quality: null, parts: [], slot: String(slot),
      holster: slot === 1 ? 'backLeftTilted' as const : 'backRightTilted' as const }));
    const katana = { entryId: 3, item: 'Items.Seeded', quality: null, parts: [], slot: null, holster: 'hipLeft' as const };
    const unknown = { entryId: 4, item: 'Items.Unknown', quality: null, parts: [], slot: null, holster: null };
    h.mirror([...rifles, katana, unknown] as never);
    h.advance(2100);
    const seeded = () => h.meshes().filter(c => c.mesh === 789n);
    expect(seeded()).toHaveLength(1);
    expect(seeded().every(c => !c.visible)).toBe(true);
    expect(h.log).toHaveBeenCalledWith('HOLSTER prewarm owned: 2 records ready, 1 skipped');
    expect(h.log).toHaveBeenCalledWith('HOLSTER prewarm skips Items.Unknown (not a holstered weapon type)');
    const count = h.meshes().length;
    h.itp(true);
    h.record(2, 'Items.Seeded');
    h.mirror([...rifles, { ...katana, slot: '3' }] as never);
    h.wheel(3); h.advance(1400);
    expect(h.meshes()).toHaveLength(count);
    expect(seeded().filter(c => c.visible)).toHaveLength(1);
    expect(h.log).not.toHaveBeenCalledWith('HOLSTER created in third person, visible after next camera change: Items.Seeded');
    expect(h.setGlobal).not.toHaveBeenCalled();
    h.stop();
  });
  it('builds the drawn weapon too, then only toggles identical crossed rifles', () => {
    const h = harness(); h.advance(650);
    expect(h.meshes()).toHaveLength(2);
    expect(h.meshes().map(c => c.visible)).toEqual([false, true]);
    expect(h.meshes().map(c => c.transforms)).toEqual([2, 2]);
    h.draw(1); h.advance();
    expect(h.meshes().map(c => c.visible)).toEqual([true, false]);
    h.draw(); h.advance(1400);
    expect(h.meshes().map(c => c.visible)).toEqual([true, true]);
    expect(h.reassemble).toHaveBeenCalledTimes(1);
    expect(h.meshes().map(c => c.transforms)).toEqual([2, 2]);
    expect(h.storage.has('cyberrp:holsterMeshes')).toBe(true);
    h.stop(); expect(h.meshes().every(c => !c.visible)).toBe(true);
  });
  it('recovers missing copies and cancels pending attachment work when disabled', () => {
    const h = harness(); h.advance(650); h.dropCopies(); h.advance(1750);
    expect(h.meshes()).toHaveLength(2);
    expect(h.reassemble).toHaveBeenCalledTimes(2);
    h.command('rebuild'); h.command('off'); h.advance(1000);
    expect(h.meshes()).toHaveLength(2);
    expect(h.meshes().every(c => !c.visible)).toBe(true);
    h.command('on'); h.advance(300); expect(h.meshes()).toHaveLength(2);
    h.unload(); h.advance(); expect(h.meshes()).toHaveLength(2);
    expect(h.meshes().every(c => !c.visible)).toBe(true);
  });
  it('cancels the settle pass and keeps the pool hidden while off', () => {
    const h = harness(); h.advance(350); h.command('off');
    for (const c of h.meshes()) c.Toggle(true);
    h.advance(1400);
    expect(h.meshes()).toHaveLength(2);
    expect(h.meshes().every(c => !c.visible)).toBe(true);
    expect(h.meshes().map(c => c.transforms)).toEqual([1, 1]);
  });
  it('omits a third rifle and logs the skipped weapon once', () => {
    const h = harness(); h.wheel(3);
    h.mirror([1, 2, 3].map(slot => ({ entryId: slot, item: 'Items.Rifle', quality: null, parts: [], slot: String(slot), holster: null })));
    h.advance(2000);
    expect(h.meshes()).toHaveLength(2);
    expect(h.log.mock.calls.filter(([m]) => String(m).includes('no free spot'))).toHaveLength(1);
  });
  it('reuses baked copies across rebuilds and off/on without reassembly or movement', () => {
    const h = harness(); h.advance(650);
    // Native reads may return the opposite quaternion sign with small rounding.
    for (const c of h.meshes()) {
      for (const key of ['i', 'j', 'k', 'r'] as const) c.orientation[key] *= -1;
      c.position.x += 0.00001;
    }
    h.command('rebuild'); h.command('rebuild'); h.command('off'); h.command('on'); h.advance(1400);
    expect(h.meshes()).toHaveLength(2);
    expect(h.reassemble).toHaveBeenCalledTimes(1);
    expect(h.meshes().map(c => c.transforms)).toEqual([2, 2]);
    expect(h.meshes().map(c => c.visible)).toEqual([false, true]);
    expect(h.log).toHaveBeenCalledWith('HOLSTER live copies 2/2; pool size 2');
  });
  it('hides unused cached meshes and wrong transforms after reassembly and periodic checks', () => {
    const h = harness({ cached: true, drawn: false });
    h.addStale(456n); h.addStale(); h.wheel(1); h.advance(650);
    expect(h.meshes().map(c => c.visible)).toEqual([false, false, true]);
    h.wheel(2); h.advance(700);
    expect(h.meshes().map(c => c.visible)).toEqual([false, false, true, true]);
    expect(h.meshes().map(c => c.transforms)).toEqual([0, 0, 2, 2]);
    h.wheel(1); h.advance();
    expect(h.meshes().map(c => c.visible)).toEqual([false, false, true, false]);
    for (const c of h.meshes()) c.Toggle(true);
    h.advance(1400);
    expect(h.meshes().map(c => c.visible)).toEqual([false, false, true, false]);
    h.wheel(2); h.advance();
    expect(h.reassemble).toHaveBeenCalledTimes(2);
    expect(h.meshes()).toHaveLength(4);
  });
  it('loads cached wheel weapons without drawing and places slot 1 SMGs on the right hip', () => {
    const h = harness({ cached: true, drawn: false, types: [gamedataItemType.Wea_Rifle, gamedataItemType.Wea_SubmachineGun] });
    h.advance(2000);
    const smg = h.meshes()[1];
    const transform = HOLSTER_TRANSFORMS.pistol.hipRight!;
    expect([smg.position.x, smg.position.y, smg.position.z, smg.orientation.i, smg.orientation.j, smg.orientation.k, smg.orientation.r]).toEqual(transform);
    expect(h.meshes().every(c => c.visible)).toBe(true);
    expect(h.log).toHaveBeenCalledWith('HOLSTER loaded 2 records from mp.localStorage');
    const raw = () => h.log.mock.calls.filter(([m]) => String(m).includes('raw wheel'));
    expect(raw()).toHaveLength(1);
    expect(raw()[0][0]).toContain('1: record=Items.Rifle type=' + gamedataItemType.Wea_SubmachineGun + ' family=pistol kind=smg cached=true');
    expect(raw()[0][0]).toContain('2: record=none type=none family=none kind=none cached=false');
    h.wheel(1); h.advance(); expect(raw()).toHaveLength(2);
  });

});

it('matches duplicate records by wheel slot and rebuilds when preferences change', () => {
  const h = harness({ cached: true, drawn: false });
  const weapon = (slot: string, holster: 'backLeftStraight' | 'backRightStraight' | null) =>
    ({ entryId: Number(slot), item: 'Items.Rifle', quality: null, parts: [], slot, holster });
  h.mirror([weapon('2', 'backRightStraight'), weapon('1', 'backLeftStraight')]);
  h.advance(650);
  expect(h.log).toHaveBeenCalledWith('HOLSTER placements Items.Rifle=backLeftStraight preferred=backLeftStraight, Items.Rifle=backRightStraight preferred=backRightStraight');
  h.mirror([weapon('1', null), weapon('2', null)]);
  h.advance(700);
  expect(h.reassemble).toHaveBeenCalledTimes(2);
  expect(h.log).toHaveBeenCalledWith('HOLSTER placements Items.Rifle=backLeftTilted preferred=default, Items.Rifle=backRightTilted preferred=default');
  h.stop();
  expect(mirrorListeners.size).toBe(0);
});

it('falls back to the first matching record and ignores other records', () => {
  const h = harness({ cached: true, drawn: false }); h.wheel(1);
  const weapon = { entryId: 2, item: 'Items.Other', quality: null, parts: [], slot: '1', holster: 'backRightStraight' as const };
  h.mirror([weapon, { ...weapon, item: 'Items.Rifle', slot: '3', holster: 'backLeftStraight' }]);
  h.advance(650);
  expect(h.log).toHaveBeenCalledWith('HOLSTER placements Items.Rifle=backLeftStraight preferred=backLeftStraight');
  h.stop();
});

it('publishes changed family maps and retains earlier wheel records', () => {
  const h = harness(); h.advance(1000);
  expect(h.families).toHaveBeenCalledTimes(1);
  expect(h.families).toHaveBeenLastCalledWith({ 'Items.Rifle': 'rifle' });
  h.mirror([{ entryId: 1, item: 'Items.NewRifle', quality: null, parts: [], slot: '1', holster: null }]);
  h.record(0, 'Items.NewRifle'); h.wheel(1); h.advance(1000);
  expect(h.families).toHaveBeenCalledTimes(2);
  expect(h.families).toHaveBeenLastCalledWith({ 'Items.Rifle': 'rifle', 'Items.NewRifle': 'rifle' });
  h.wheel(0); h.advance();
  expect(h.families).toHaveBeenCalledTimes(2);
  h.stop();
});

it('hides stale wheel weapons after an RP mirror removes their record and logs once', () => {
  const h = harness({ cached: true, drawn: false });
  h.advance(650);
  expect(h.meshes().filter(c => c.visible)).toHaveLength(2);
  h.mirror([{ entryId: 1, item: 'Items.Rifle', quality: null, parts: [], slot: '3', holster: null }]);
  h.advance(700);
  expect(h.meshes().filter(c => c.visible)).toHaveLength(1);
  h.mirror([]);
  h.advance(1400);
  expect(h.meshes().every(c => !c.visible)).toBe(true);
  expect(h.log.mock.calls.filter(([m]) => m === 'HOLSTER not in RP inventory: Items.Rifle')).toHaveLength(1);
  h.mirror([{ entryId: 1, item: 'Items.Rifle', quality: null, parts: [], slot: '3', holster: null }]);
  h.advance(700);
  expect(h.meshes().filter(c => c.visible)).toHaveLength(1);
  h.stop();
});

it('reports wheel order, draw changes and clears once, with forced resend', () => {
  const h = harness(); h.advance(650);
  expect(h.reports).toHaveBeenCalledTimes(1);
  expect(h.reports.mock.calls[0]![0]).toMatchObject({ drawn: 0, weapons: [
    { record: 'Items.Rifle', kind: 'assaultRifle', slot: 'backLeftTilted' }, { record: 'Items.Rifle', kind: 'assaultRifle', slot: 'backRightTilted' },
  ] });
  h.advance(1000); expect(h.reports).toHaveBeenCalledTimes(1);
  h.draw(1); h.advance(); expect(h.reports).toHaveBeenLastCalledWith(expect.objectContaining({ drawn: 1 }));
  h.resend(); expect(h.reports).toHaveBeenCalledTimes(3);
  h.unload(); h.advance(1000);
  expect(h.reports).toHaveBeenCalledTimes(4);
  expect(h.reports).toHaveBeenLastCalledWith({ weapons: [], drawn: null });
});
it('omits uncached placements and reindexes the drawn report', () => {
  const h = harness({ drawn: false }); h.advance(350);
  expect(h.reports).toHaveBeenLastCalledWith({ weapons: [], drawn: null });
  h.record(0, 'Items.Uncached');
  h.mirror([
    { entryId: 1, item: 'Items.Uncached', quality: null, parts: [], slot: '1', holster: 'backLeftTilted' },
    { entryId: 2, item: 'Items.Rifle', quality: null, parts: [], slot: '2', holster: 'backRightTilted' },
  ]);
  h.draw(1); h.advance();
  expect(h.reports).toHaveBeenLastCalledWith({ weapons: [expect.objectContaining({ record: 'Items.Rifle' })], drawn: 0 });
});

const meshTransform = (c: ReturnType<ReturnType<typeof harness>['meshes']>[number]) =>
  [c.position.x, c.position.y, c.position.z, c.orientation.i, c.orientation.j, c.orientation.k, c.orientation.r];

it('logs only Chest and hips world frames without rebuilding', () => {
  const h = harness(); h.command('frame');
  expect(h.slotRead.mock.calls).toEqual([['ItemAttachmentSlots', 'Chest'], ['slots', 'hips']]);
  expect(h.log).toHaveBeenCalledWith('HOLSTER frame ItemAttachmentSlots/Chest world=[10,20,30,0,0,0,1]');
  expect(h.log).toHaveBeenCalledWith('HOLSTER frame slots/hips world=[10,20,28,0,0,0,1]');
  expect(h.meshes()).toHaveLength(0);
  h.stop();
});

it('binds hip copies to hips and back copies to Chest, including prewarming', () => {
  const h = harness({ cached: true, drawn: false, itp: false, types: [gamedataItemType.Wea_Rifle, gamedataItemType.Wea_Handgun] });
  h.advance(1400);
  for (const c of h.meshes()) {
    const hip = Object.values(HOLSTER_TRANSFORMS.pistol).some(t => JSON.stringify(t) === JSON.stringify(meshTransform(c)));
    expect(c.parentTransform).toEqual(hip ? HOLSTER_HIPS : HOLSTER_CHEST);
  }
  expect(h.meshes().filter(c => c.parentTransform.slotName === 'hips')).toHaveLength(3);
  h.command('rebuild'); h.advance(700);
  expect(h.reassemble).toHaveBeenCalledTimes(2);
  h.stop();
});

it('accumulates local nudges, logs pasteable arrays, rebuilds and resets without moving retired copies', () => {
  const h = harness({ cached: true, drawn: false, types: [gamedataItemType.Wea_Rifle, gamedataItemType.Wea_Handgun] });
  h.advance(650);
  const base = [...HOLSTER_TRANSFORMS.pistol.hipRight!] as unknown as HolsterTransform;
  const storage = [...h.storage];
  h.command('nudge pistol hipRight 0.1 -0.2 0.3'); h.advance(300);
  expect(h.log).toHaveBeenCalledWith('HOLSTER tune pistol.hipRight = [0.1380, -0.2439, 0.4963, 0.3804, -0.6265, 0.3112, 0.6050]');
  expect(h.reassemble).toHaveBeenCalledTimes(2);
  expect(meshTransform(h.meshes()[1]!)).toEqual(base);
  expect(h.meshes()[1]!.transforms).toBe(2);
  expect(h.meshes()[1]!.visible).toBe(false);
  h.command('nudge pistol hipRight 0.2 0.1 -0.1 90 45 -30'); h.advance(300);
  const q = rotateLocal([base[3], base[4], base[5], base[6]], [90, 45, -30]);
  const tuned = h.meshes().find(c => c.visible && c.parentTransform.slotName === 'hips')!;
  const expected = [base[0] + 0.1 + 0.2, base[1] - 0.2 + 0.1, base[2] + 0.3 - 0.1, ...q];
  meshTransform(tuned).forEach((n, i) => { expect(n).toBeCloseTo(expected[i]!, 10); });
  const line = 'HOLSTER tune pistol.hipRight = [' + expected.map(n => n.toFixed(4)).join(', ') + ']';
  expect(h.log).toHaveBeenCalledWith(line);
  h.log.mockClear(); h.command('nudge show');
  expect(h.log).toHaveBeenCalledExactlyOnceWith(line);
  expect(h.reassemble).toHaveBeenCalledTimes(3);
  h.command('nudge reset'); h.advance(300);
  expect(h.reassemble).toHaveBeenCalledTimes(3);
  expect(meshTransform(h.meshes().find(c => c.visible && c.parentTransform.slotName === 'hips')!)).toEqual(base);
  expect(HOLSTER_TRANSFORMS.pistol.hipRight).toEqual(base);
  expect([...h.storage]).toEqual(storage);
  h.log.mockClear(); h.command('nudge show'); expect(h.log).not.toHaveBeenCalled();
  h.stop();
});

it('keeps overrides separate and accumulates successive local rotations', () => {
  const h = harness();
  h.command('nudge blade back 1 0 0 90 0 0');
  h.command('nudge blade back 0 2 0 0 90 0');
  h.command('nudge pistol hipLeft 0 0 1');
  h.log.mockClear(); h.command('nudge show');
  const base = HOLSTER_TRANSFORMS.blade.back!;
  const q = rotateLocal(rotateLocal([base[3], base[4], base[5], base[6]], [90, 0, 0]), [0, 90, 0]);
  expect(h.log).toHaveBeenCalledWith('HOLSTER tune blade.back = [' + [1, 2.13, 0, ...q].map(n => n.toFixed(4)).join(', ') + ']');
  const pistol = HOLSTER_TRANSFORMS.pistol.hipLeft!;
  expect(h.log).toHaveBeenCalledWith('HOLSTER tune pistol.hipLeft = [' + [pistol[0], pistol[1], pistol[2] + 1, ...pistol.slice(3)].map(n => n.toFixed(4)).join(', ') + ']');
  expect(h.log).toHaveBeenCalledTimes(2);
  h.stop();
});

it.each([
  'nudge', 'nudge unknown hipLeft 1 2 3', 'nudge toString hipLeft 1 2 3',
  'nudge pistol back 1 2 3', 'nudge hammer backLeftTilted 1 2 3', 'nudge smg back 1 2 3', 'nudge blade nowhere 1 2 3', 'nudge blade back 1 2',
  'nudge blade back NaN 0 0', 'nudge blade back 0 Infinity 0', 'nudge blade back 0 0 nope',
  'nudge blade back 0 0 0 90', 'nudge blade back 0 0 0 0 0 NaN',
  'nudge blade back 0 0 0 0 0 0 extra', 'nudge reset extra', 'nudge show extra',
])('rejects invalid input without tuning or rebuilding: %s', command => {
  const h = harness(); h.advance(650); h.log.mockClear();
  h.command(command);
  expect(h.log).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('HOLSTER usage: rpholster nudge'));
  expect(h.reassemble).toHaveBeenCalledTimes(1);
  h.log.mockClear(); h.command('nudge show'); expect(h.log).not.toHaveBeenCalled();
  h.stop();
});

it('does not reacquire a hip mesh on the wrong binding', () => {
  const h = harness({ cached: true, drawn: false, types: [gamedataItemType.Wea_Rifle, gamedataItemType.Wea_Handgun] });
  h.advance(650);
  h.meshes()[1]!.parentTransform = { ...HOLSTER_CHEST };
  h.command('rebuild'); h.advance(300);
  expect(h.reassemble).toHaveBeenCalledTimes(2);
  expect(h.meshes()[1]!.visible).toBe(false);
  expect(h.meshes()[2]!.parentTransform).toEqual(HOLSTER_HIPS);
  expect(h.meshes()[2]!.visible).toBe(true);
  h.stop();
});

it('keeps kind nudges independent of family nudges, including show, reset and prewarming', () => {
  const types = [gamedataItemType.Wea_SniperRifle, gamedataItemType.Wea_Rifle];
  const h = harness({ cached: true, drawn: false, itp: false, types });
  const base = HOLSTER_TRANSFORMS.rifle.backLeftTilted!;
  const left = () => h.meshes().filter(c => c.visible).map(meshTransform).find(t => t[2] === base[2] && t[3] === base[3])!;
  h.advance(1400);
  h.command('nudge rifle backLeftTilted 1 0 0'); h.advance(700);
  expect(left()[0]).toBe(base[0] + 1);
  // The first kind nudge starts from its baked transform, independent of family tuning.
  h.command('nudge sniper backLeftTilted 2 0 0'); h.advance(700);
  expect(left()[0]).toBe(base[0] + 2);
  h.command('nudge sniper backLeftTilted 0.5 0 0'); h.advance(700);
  h.command('nudge rifle backLeftTilted 3 0 0'); h.advance(700);
  expect(left()[0]).toBe(base[0] + 2.5);
  types[0] = gamedataItemType.Wea_Rifle; h.advance(700);
  expect(left()[0]).toBe(base[0] + 4);
  types[0] = gamedataItemType.Wea_SniperRifle; h.advance(700);
  expect(left()[0]).toBe(base[0] + 2.5);
  h.log.mockClear(); h.command('nudge show');
  expect(h.log).toHaveBeenCalledTimes(2);
  expect(h.log).toHaveBeenCalledWith(expect.stringContaining('HOLSTER tune sniper.backLeftTilted = [2.5000,'));
  expect(h.log).toHaveBeenCalledWith(expect.stringContaining('HOLSTER tune rifle.backLeftTilted = [4.0000,'));
  h.command('nudge reset'); h.advance(700);
  expect(left()).toEqual(base);
  h.log.mockClear(); h.command('nudge show'); expect(h.log).not.toHaveBeenCalled();
  h.stop();
});

it('uses baked kind corrections for copies and prewarming, and starts kind nudges from them', () => {
  const correction = [7, 8, 9, 0, 0, 0, 1] as const;
  HOLSTER_KIND_TRANSFORMS.hammer = { hipLeft: correction, back: correction };
  try {
    const h = harness({ cached: true, drawn: false, itp: false, types: [gamedataItemType.Wea_Hammer] });
    h.wheel(1); h.advance(1400);
    expect(meshTransform(h.meshes().find(c => c.visible)!)).toEqual(correction);
    expect(h.meshes().some(c => c.parentTransform.slotName === 'Chest' && JSON.stringify(meshTransform(c)) === JSON.stringify(correction))).toBe(true);
    expect(h.log).toHaveBeenCalledWith(expect.stringContaining('family=blade kind=hammer cached=true'));
    expect(h.reports).toHaveBeenLastCalledWith(expect.objectContaining({ weapons: [expect.objectContaining({ family: 'blade', kind: 'hammer' })] }));
    h.command('nudge blade hipLeft 1 0 0'); h.advance(700);
    expect(meshTransform(h.meshes().find(c => c.visible)!)).toEqual(correction);
    h.command('nudge hammer hipLeft 2 0 0'); h.advance(700);
    expect(meshTransform(h.meshes().find(c => c.visible)!)).toEqual([9, 8, 9, 0, 0, 0, 1]);
    h.command('nudge reset'); h.advance(700);
    expect(meshTransform(h.meshes().find(c => c.visible)!)).toEqual(correction);
    h.stop();
  } finally { delete HOLSTER_KIND_TRANSFORMS.hammer; }
});


it('uses table meshes without drawing, reports them, and recognizes unused table hashes', () => {
  const h = harness({ record: 'Items.Seeded', drawn: false });
  h.addStale(987n); h.advance(650);
  expect(h.meshes().filter(c => c.visible).map(c => String(c.mesh))).toEqual(['789', '789']);
  expect(h.meshes()[0]!.visible).toBe(false);
  expect(h.reports).toHaveBeenLastCalledWith({ drawn: null, weapons: [
    expect.objectContaining({ meshes: [{ hash: '789', appearance: 'seed', mask: '18446744073709551615' }] }),
    expect.objectContaining({ meshes: [{ hash: '789', appearance: 'seed', mask: '18446744073709551615' }] }),
  ] });
  expect(h.storage.has('cyberrp:holsterMeshes')).toBe(false);
  expect(h.log.mock.calls.filter(([m]) => m === 'HOLSTER loaded 3 records from generated table')).toHaveLength(1);
  h.draw(0); h.advance(700);
  expect(h.meshes().filter(c => c.visible).map(c => String(c.mesh))).toEqual(['123']);
  const saved = JSON.parse(h.storage.get('cyberrp:holsterMeshes')!);
  expect(Object.keys(saved)).toEqual(['Items.Seeded']);
  expect(saved['Items.Seeded'][0].hash).toBe('123');
  h.stop();
});

it('prefers persisted captures over the table and falls back again after forgetting', () => {
  const h = harness({ record: 'Items.Seeded', cached: true, drawn: false });
  h.advance(650);
  expect(h.meshes().filter(c => c.visible).map(c => String(c.mesh))).toEqual(['123', '123']);
  expect(h.reports.mock.lastCall![0].weapons[0].meshes[0].hash).toBe('123');
  h.command('forget'); h.advance(700);
  expect(h.meshes().filter(c => c.visible).map(c => String(c.mesh))).toEqual(['789', '789']);
  expect(JSON.parse(h.storage.get('cyberrp:holsterMeshes')!)).toEqual({});
  h.stop();
});

it('builds nothing when neither runtime cache nor table has a record', () => {
  const h = harness({ drawn: false }); h.advance(1000);
  expect(h.meshes()).toEqual([]);
  expect(h.reports).toHaveBeenLastCalledWith({ weapons: [], drawn: null });
  expect(h.storage.has('cyberrp:holsterMeshes')).toBe(false);
  h.stop();
});


it('publishes the family of a weapon prewarmed from the bag before it reaches the wheel', () => {
  const h = harness({ itp: false, drawn: false, types: [gamedataItemType.Wea_Katana], tweak: { 'Items.Seeded': gamedataItemType.Wea_Katana } });
  const katana = { entryId: 3, item: 'Items.Seeded', quality: null, parts: [], slot: null, holster: null };
  h.wheel(0); h.mirror([katana] as never); h.advance(2100);
  expect(h.log).toHaveBeenCalledWith('HOLSTER prewarm owned: 1 records ready, 0 skipped');
  h.record(0, 'Items.Seeded'); h.mirror([{ ...katana, slot: '1' }] as never); h.wheel(1); h.advance(1400);
  expect(h.families).toHaveBeenLastCalledWith(expect.objectContaining({ 'Items.Seeded': 'blade' }));
  h.stop();
});
