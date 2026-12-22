import type { MpClient } from '@cybermp/client-types';
import type { gameObject } from '@cybermp/client-types/game';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createThirdPersonCamera, tppAnimVariant, tppAnimVariants } from '../src/third-person-camera';

const flags = vi.hoisted(() => ({ ENABLE_MANUAL_TPP_HEAD_SWAP: true }));
vi.mock('../src/third-person-visibility', async (original) => ({ ...await original<object>(), get ENABLE_MANUAL_TPP_HEAD_SWAP() { return flags.ENABLE_MANUAL_TPP_HEAD_SWAP; } }));
beforeEach(() => { flags.ENABLE_MANUAL_TPP_HEAD_SWAP = true; tppAnimVariant.index = tppAnimVariants.findIndex((v) => v.name === 'feature+poke'); });

type Item = { id: string; rngSeed?: number };
function setup(male = true, mode = 'name') {
  vi.useFakeTimers();
  const position = { x: 0.1, y: 0.2, z: 1.6, w: 1 };
  const original = { ...position };
  const old: Item = { id: 'Items.PlayerFppHead', rngSeed: 1234 };
  const state = { slot: old as Item | undefined, frame: 0, spawning: false };
  const inventory = new Set([old.id]);
  const pending: { frame: number; run(): void }[] = [];
  const later = (run: () => void) => pending.push({ frame: state.frame + 2, run });
  const orientation = { i: 0, j: 0, k: 0.2, r: 0.98 };
  const fpp = { Activate: vi.fn(), ResetPitch: vi.fn() };
  const camera = { GetName: () => 'tppCamera', GetClassName: () => 'gameTPPCameraComponent', Deactivate: vi.fn(), Activate: vi.fn(), GetLocalOrientation: () => ({ ...orientation }), SetLocalOrientation: vi.fn(), GetLocalPosition: () => position, SetLocalPosition: vi.fn((p) => Object.assign(position, p)) };
  const actor = { GetEntityID: () => ({ hash: 10 }), IsDead: vi.fn(() => false), QueueEvent: vi.fn(), GetWorldPosition: vi.fn(() => ({ x: 10, y: 20, z: 30, w: 1 })), GetWorldForward: () => ({ x: 0, y: 1 }), GetWorldYaw: () => 0, GetComponents: vi.fn(() => mode === 'scan' || mode === 'name' ? [camera] : [{ GetName: () => 'vehicleCamera', GetClassName: () => 'vehicleTPPCameraComponent' }]), FindComponentByType: vi.fn(() => mode === 'type' ? camera : undefined), GetFPPCameraComponent: vi.fn(() => fpp), FindComponentByName: vi.fn((name) => name === 'tppCamera' ? (mode === 'name' ? camera : undefined) : fpp) };
  const clothing = { id: 'Items.Jacket' };
  let appearance = 'jacket&FPP&warm';
  const transaction = {
    GetItemAppearance: vi.fn(() => appearance),
    ChangeItemAppearanceByName: vi.fn((_actor, _item, name) => { appearance = name; }),
    IsSlotEmpty: vi.fn((_actor, slot) => slot === 'AttachmentSlots.Chest' ? false : slot === 'AttachmentSlots.TppHead' ? !state.slot : true),
    IsSlotSpawningAnyItem: vi.fn(() => state.spawning),
    GetItemInSlot: vi.fn((_actor, slot) => slot === 'AttachmentSlots.Chest' ? { GetItemID: () => clothing } : state.slot ? { GetItemID: () => state.slot } : undefined),
    HasItem: vi.fn((_actor, item: Item) => inventory.has(item.id)),
    HasItemInSlot: vi.fn((_actor, _slot, item: Item) => state.slot === item || state.slot?.id === item.id),
    GiveItem: vi.fn((_actor, item: Item) => { later(() => inventory.add(item.id)); return true; }),
    AddItemToSlot: vi.fn((_actor, _slot, item: Item) => {
      // Emulate a request accepted before the attachment has actually changed.
      if (state.slot || state.spawning) return true;
      state.spawning = true;
      later(() => { state.slot = item; state.spawning = false; });
      return true;
    }),
    RemoveItemFromSlot: vi.fn(() => { state.slot = undefined; return true; }),
    RemoveItem: vi.fn((_actor, item: Item) => { inventory.delete(item.id); return true; }),
  };
  const getPlayer = vi.fn((): typeof actor | undefined => actor);
  const mounted = vi.fn((): object | undefined => undefined);
  const events = new Map<string, () => void>();
  const ticks = new Map<number, () => void>();
  let tickId = 0;
  const log = vi.fn();
  const fromTdbid = vi.fn((id: string) => ({ id }));
  const spawnObject = vi.fn(() => 42);
  const despawnObject = vi.fn();
  const findEntity = vi.fn(() => mode === 'spawn' ? { FindComponentByName: () => camera } : undefined);
  const applyFeature = vi.fn();
  const pushEvent = vi.fn();
  const psm = { Locomotion: 0, LocomotionDetailed: 1, HighLevel: 0, Vitals: 0 };
  const getInt = vi.fn((field: keyof typeof psm) => psm[field]);
  const velocity = { x: 0, y: 0, z: 0 };
  Object.assign(actor, { GetPlayerStateMachineBlackboard: () => ({ GetInt: getInt }), GetVelocity: () => velocity });
  const mp = {
    local: { spawnObject, despawnObject },
    events: { on: (name: string, fn: () => void) => events.set(name, fn) },
    setTick: (fn: () => void) => { ticks.set(++tickId, fn); return tickId; },
    clearTick: (id: number) => ticks.delete(id),
    game: {
      onInputKeyEvent: vi.fn(),
      GetAllBlackboardDefs: () => ({ PlayerStateMachine: Object.fromEntries(Object.keys(psm).map((key) => [key, key])) }),
      gameAnimFeature_TPPRepresentation: class {},
      entAnimationControllerComponent: { ApplyFeature: applyFeature, PushEvent: pushEvent },
      entEntityID: class {}, redResourceReferenceScriptToken: { GetHash: () => 123 },
      EulerAngles: class { static ToQuat = (angles: unknown) => angles; },
      GetPlayerObject: getPlayer, GetMountedVehicle: mounted,
      TweakDB: { createRecord: vi.fn(() => true), getFlat: vi.fn(() => 'flat'), setFlat: vi.fn(() => true) },
      DeactivateTPPRepresentationEvent: class {}, ActivateTPPRepresentationEvent: class {}, Quaternion: class {}, Vector4: class {}, ItemID: { FromTDBID: fromTdbid, GetTDBID: (item: Item) => item.id, IsValid: (item: Item) => !!item.id },
      hashes: { toTweakdbid: (name: string) => 'hash:' + name },
      ScriptGameInstance: {
        FindEntityByID: findEntity,
        GetWorkspotSystem: () => ({ IsActorInWorkspot: () => true }),
        GetTransactionSystem: () => transaction,
        GetCharacterCustomizationSystem: () => ({ GetState: () => ({ IsBodyGenderMale: () => male }) }),
      },
    },
  } as unknown as MpClient;
  async function frames(count = 1) {
    for (let i = 0; i < count; i++) {
      await vi.advanceTimersByTimeAsync(25);
      state.frame++;
      for (const job of pending.splice(0)) {
        if (job.frame <= state.frame) job.run(); else pending.push(job);
      }
      for (const fn of [...ticks.values()]) fn();
      await Promise.resolve();
    }
  }
  async function settle<T>(promise: Promise<T>): Promise<T> {
    let done = false;
    let value: T;
    let failure: unknown;
    promise.then((v) => { done = true; value = v; }, (e) => { done = true; failure = e; });
    for (let i = 0; i < 200 && !done; i++) await frames();
    expect(done).toBe(true);
    if (failure) throw failure;
    return value!;
  }
  return { preview: createThirdPersonCamera(mp, log), actor: actor as unknown as gameObject, transaction,
    psm, getInt, velocity, applyFeature, pushEvent, nativeActor: actor, spawnObject, despawnObject, findEntity, camera, fpp, clothing, orientation, position, original, old, state, inventory, getPlayer, mounted, events, ticks, log, fromTdbid, frames, settle };
}
afterEach(() => vi.useRealTimers());

it('logs PSM on activation and changes only, and stops polling on exit', async () => {
  const h = setup();
  flags.ENABLE_MANUAL_TPP_HEAD_SWAP = false;
  const lines = () => h.log.mock.calls.filter(([message]) => message.startsWith('CyberRP: TPP psm '));
  expect(await h.preview.start(h.actor)).toBe(true);
  expect(lines()).toEqual([['CyberRP: TPP psm Locomotion=0(Default) LocomotionDetailed=1(Stand) HighLevel=0(Default) Vitals=0(Alive) speed=0.0']]);
  await vi.advanceTimersByTimeAsync(300);
  expect(lines()).toHaveLength(1);
  Object.assign(h.velocity, { x: 1, y: 2, z: 99 });
  await vi.advanceTimersByTimeAsync(100);
  expect(lines()).toHaveLength(1);
  h.psm.Locomotion = 5;
  h.psm.LocomotionDetailed = 18;
  await vi.advanceTimersByTimeAsync(99);
  expect(lines()).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(lines()[1]).toEqual(['CyberRP: TPP psm Locomotion=5(Jump) LocomotionDetailed=18(Jump) HighLevel=0(Default) Vitals=0(Alive) speed=2.2']);
  await vi.advanceTimersByTimeAsync(300);
  expect(lines()).toHaveLength(2);
  await h.preview.stop();
  const reads = h.getInt.mock.calls.length;
  h.psm.Locomotion = 1;
  await vi.advanceTimersByTimeAsync(2000);
  expect(h.getInt).toHaveBeenCalledTimes(reads);
  expect(lines()).toHaveLength(2);
  expect(vi.getTimerCount()).toBe(0);
});

it('applies the animation feature before representation and clears it once before FPP restore', async () => {
  const h = setup();
  flags.ENABLE_MANUAL_TPP_HEAD_SWAP = false;
  await h.preview.start(h.actor);
  expect(h.applyFeature).toHaveBeenCalledWith(h.actor, 'TPPRepresentation', expect.objectContaining({ IsActive: true }));
  expect(h.applyFeature.mock.invocationCallOrder[0]).toBeLessThan(h.nativeActor.QueueEvent.mock.invocationCallOrder[0]!);
  await h.preview.stop();
  await h.preview.stop();
  expect(h.applyFeature.mock.calls.map((call) => call[2].IsActive)).toEqual([true, false]);
  expect(h.applyFeature.mock.invocationCallOrder[1]).toBeLessThan(h.nativeActor.QueueEvent.mock.invocationCallOrder[1]!);
  expect(h.nativeActor.QueueEvent.mock.invocationCallOrder[1]).toBeLessThan(h.fpp.Activate.mock.invocationCallOrder[0]!);
});

it('pokes StandEnter every 150 ms with a maximum of six attempts', async () => {
  const h = setup();
  flags.ENABLE_MANUAL_TPP_HEAD_SWAP = false;
  await h.preview.start(h.actor);
  for (let i = 0; i < 6; i++) {
    await vi.advanceTimersByTimeAsync(149);
    expect(h.pushEvent).toHaveBeenCalledTimes(i);
    await vi.advanceTimersByTimeAsync(1);
    expect(h.pushEvent).toHaveBeenCalledTimes(i + 1);
  }
  await vi.advanceTimersByTimeAsync(4000);
  expect(h.pushEvent).toHaveBeenCalledTimes(6);
  expect(h.pushEvent).toHaveBeenLastCalledWith(h.actor, 'StandEnter');
  await h.preview.stop();
});

it('cancels remaining pokes and the pending reassert on exit', async () => {
  const h = setup();
  flags.ENABLE_MANUAL_TPP_HEAD_SWAP = false;
  await h.preview.start(h.actor);
  await h.preview.stop();
  await h.preview.start(h.actor);
  await vi.advanceTimersByTimeAsync(150);
  expect(h.pushEvent).toHaveBeenCalledTimes(1);
  await h.preview.stop();
  await vi.advanceTimersByTimeAsync(4000);
  expect(h.pushEvent).toHaveBeenCalledTimes(1);
  expect(h.nativeActor.QueueEvent).toHaveBeenCalledTimes(4);
  expect(h.applyFeature.mock.calls.map((call) => call[2].IsActive)).toEqual([true, false, true, false]);
});

it.each([2999, 3000])('reasserts after 1500 ms only when re-entering within 3 seconds (delay=%s)', async (delay) => {
  const h = setup();
  flags.ENABLE_MANUAL_TPP_HEAD_SWAP = false;
  await h.preview.start(h.actor);
  await vi.advanceTimersByTimeAsync(2000);
  expect(h.nativeActor.QueueEvent).toHaveBeenCalledTimes(1);
  await h.preview.stop();
  await vi.advanceTimersByTimeAsync(delay);
  await h.preview.start(h.actor);
  await vi.advanceTimersByTimeAsync(1499);
  expect(h.nativeActor.QueueEvent).toHaveBeenCalledTimes(3);
  await vi.advanceTimersByTimeAsync(1);
  expect(h.nativeActor.QueueEvent).toHaveBeenCalledTimes(delay < 3000 ? 4 : 3);
  expect(h.applyFeature.mock.calls.map((call) => call[2].IsActive)).toEqual(delay < 3000 ? [true, false, true, true] : [true, false, true]);
  await h.preview.stop();
});

it.each([true, false])('confirms inventory then replaces the slot with the cloned TPP head (male=%s)', async (male) => {
  const h = setup(male);
  const started = h.preview.start(h.actor);
  await h.frames(2);
  expect(h.transaction.AddItemToSlot).not.toHaveBeenCalled();
  expect(h.camera.Activate).toHaveBeenCalledWith(0);
  expect(await h.settle(started)).toBe(true);
  const record = male ? 'CyberRP.MaTppHead' : 'CyberRP.WaTppHead';
  expect(h.fromTdbid).toHaveBeenCalledWith(record);
  expect(h.state.slot?.id).toBe(record);
  expect(h.log).toHaveBeenCalledWith(expect.stringContaining('previous=Items.PlayerFppHead'));
  expect(h.position.y).toBe(-3);
  expect(await h.settle(h.preview.stop())).toBe(true);
  expect(h.position).toEqual(h.original);
  expect(h.state.slot).toBe(h.old);
  expect(h.inventory.has(record)).toBe(false);
});

it.each(['stop', 'end', 'character exit', 'death', 'vehicle', 'new player', 'resourceStop'])('restores once after %s', async (reason) => {
  const h = setup();
  await h.settle(h.preview.start(h.actor));
  if (reason === 'death') h.getPlayer()!.IsDead.mockReturnValue(true);
  else if (reason === 'vehicle') h.mounted.mockReturnValue({});
  else if (reason === 'new player') h.getPlayer.mockReturnValue(undefined);
  else if (reason === 'resourceStop') h.events.get('resourceStop')!();
  else void h.preview.stop();
  await h.frames();
  await h.settle(h.preview.stop());
  await h.preview.stop();
  expect(h.camera.SetLocalPosition).toHaveBeenCalledTimes(2);
  expect(h.position).toEqual(h.original);
  expect(h.state.slot).toBe(h.old);
  expect(h.transaction.RemoveItem).toHaveBeenCalledOnce();
  expect(h.ticks.size).toBe(0);
  expect(h.applyFeature.mock.calls.map((call) => call[2].IsActive)).toEqual([true, false]);
});

it.each([1, 3, 4])('cancels during preparation at frame %s and restores the exact old item', async (frame) => {
  const h = setup();
  const started = h.preview.start(h.actor);
  await h.frames(frame);
  const stopped = h.preview.stop();
  expect(await h.settle(started)).toBe(false);
  await h.settle(stopped);
  expect(h.state.slot).toBe(h.old);
  expect(h.position).toEqual(h.original);
  expect(h.ticks.size).toBe(0);
  expect(h.inventory.has('CyberRP.MaTppHead')).toBe(false);
});

it('serializes replacement behind restoration, even with a pending attachment', async () => {
  const h = setup();
  const first = h.preview.start(h.actor);
  await h.frames(4);
  const second = h.preview.start(h.actor);
  expect(await h.settle(first)).toBe(false);
  expect(await h.settle(second)).toBe(true);
  await h.settle(h.preview.stop());
  expect(h.state.slot).toBe(h.old);
  expect(h.position).toEqual(h.original);
});

it('retries accepted but unconfirmed attachment requests', async () => {
  const h = setup();
  h.transaction.AddItemToSlot.mockImplementationOnce(() => true).mockImplementationOnce(() => true);
  expect(await h.settle(h.preview.start(h.actor))).toBe(true);
  expect(h.transaction.AddItemToSlot).toHaveBeenCalledTimes(3);
  await h.settle(h.preview.stop());
});

it('keeps TPP active when initial head confirmation times out and bounds repair attempts', async () => {
  const h = setup();
  const add = h.transaction.AddItemToSlot.getMockImplementation()!;
  h.transaction.AddItemToSlot.mockImplementation((actor, slot, item) => item === h.old ? add(actor, slot, item) : true);
  expect(await h.settle(h.preview.start(h.actor))).toBe(true);
  await h.frames(160);
  expect(h.preview.isActive()).toBe(true);
  expect(h.fpp.Activate).not.toHaveBeenCalled();
  const repairs = h.log.mock.calls.filter(([message]) => message.includes('head repair attempt='));
  expect(repairs).toHaveLength(3);
  expect(h.log).toHaveBeenCalledWith('CyberRP: TPP head repair exhausted; keeping TPP camera active');
  await h.settle(h.preview.stop());
  expect(h.state.slot).toBe(h.old);
});

it('does not remove the old head if GiveItem is accepted but inventory never confirms', async () => {
  const h = setup();
  h.transaction.GiveItem.mockImplementation(() => true);
  expect(await h.settle(h.preview.start(h.actor))).toBe(false);
  expect(h.transaction.RemoveItemFromSlot).not.toHaveBeenCalled();
  expect(h.state.slot).toBe(h.old);
});

it('preserves a preexisting inventory copy and an initially empty slot', async () => {
  const h = setup();
  h.state.slot = undefined;
  h.inventory.add('CyberRP.MaTppHead');
  await h.settle(h.preview.start(h.actor));
  await h.settle(h.preview.stop());
  expect(h.state.slot).toBeUndefined();
  expect(h.transaction.GiveItem).not.toHaveBeenCalled();
  expect(h.transaction.RemoveItem).not.toHaveBeenCalled();
});

it('still restores the original head if camera restoration throws', async () => {
  const h = setup();
  await h.settle(h.preview.start(h.actor));
  h.camera.SetLocalPosition.mockImplementationOnce(() => { throw new Error('camera lost'); });
  expect(await h.settle(h.preview.stop())).toBe(false);
  expect(h.state.slot).toBe(h.old);
  expect(h.transaction.RemoveItem).toHaveBeenCalledOnce();
});

it.each([1, 3, 4])('resourceStop during preparation at frame %s cancels and restores', async (frame) => {
  const h = setup();
  const started = h.preview.start(h.actor);
  await h.frames(frame);
  h.events.get('resourceStop')!();
  expect(await h.settle(started)).toBe(false);
  await h.settle(h.preview.stop());
  expect(h.state.slot).toBe(h.old);
  expect(h.position).toEqual(h.original);
  expect(h.inventory.has('CyberRP.MaTppHead')).toBe(false);
  expect(h.ticks.size).toBe(0);
});

it('does not start a queued preview cancelled before its first frame', async () => {
  const h = setup();
  const started = h.preview.start(h.actor);
  await h.preview.stop();
  expect(await started).toBe(false);
  expect(h.transaction.GiveItem).not.toHaveBeenCalled();
  expect(h.transaction.RemoveItemFromSlot).not.toHaveBeenCalled();
});

it('pairs representation with the real camera and restores orientation and clothing on exit', async () => {
  const h = setup();
  expect(await h.settle(h.preview.start(h.actor))).toBe(true);
  const actor = h.actor as unknown as { QueueEvent: ReturnType<typeof vi.fn> };
  expect(actor.QueueEvent).toHaveBeenCalledWith(expect.objectContaining({ playerController: h.actor }));
  expect(actor.QueueEvent.mock.invocationCallOrder[0]).toBeGreaterThan(h.camera.Activate.mock.invocationCallOrder[0]);
  expect(h.camera.Activate.mock.invocationCallOrder[0]).toBeLessThan(h.transaction.GiveItem.mock.invocationCallOrder[0]);
  expect(h.transaction.ChangeItemAppearanceByName).toHaveBeenCalledWith(h.actor, h.clothing, 'jacket&TPP&warm');
  await h.settle(h.preview.stop());
  expect(h.fpp.ResetPitch).toHaveBeenCalledOnce();
  expect(h.fpp.Activate).toHaveBeenCalledWith(0);
  expect(h.camera.SetLocalOrientation).toHaveBeenLastCalledWith(h.orientation);
  expect(h.transaction.ChangeItemAppearanceByName).toHaveBeenLastCalledWith(h.actor, h.clothing, 'jacket&FPP&warm');
});

it('reattaches a head removed by the game without returning to FPP', async () => {
  const h = setup();
  await h.settle(h.preview.start(h.actor));
  h.state.slot = undefined;
  await h.frames(4);
  expect(h.state.slot?.id).toBe('CyberRP.MaTppHead');
  expect(h.preview.isActive()).toBe(true);
  expect(h.fpp.Activate).not.toHaveBeenCalled();
  expect(h.log).toHaveBeenCalledWith('CyberRP: TPP head repair confirmed=true');
  await h.settle(h.preview.stop());
});

it('restores FPP and inventory when clothing conversion throws', async () => {
  const h = setup();
  h.transaction.ChangeItemAppearanceByName.mockImplementationOnce(() => { throw new Error('appearance failed'); });
  expect(await h.settle(h.preview.start(h.actor))).toBe(false);
  expect(h.fpp.Activate).toHaveBeenCalledOnce();
  expect(h.state.slot).toBe(h.old);
  expect(h.position).toEqual(h.original);
});


it.each(['name', 'type', 'scan'])('resolves TPP by %s and diagnoses components only once', async (mode) => {
  const h = setup(true, mode);
  expect(await h.settle(h.preview.start(h.actor))).toBe(true);
  expect(h.log).toHaveBeenCalledWith(expect.stringContaining('camera lookup succeeded method=' + mode + ':'));
  expect(h.log).toHaveBeenCalledWith(expect.stringContaining('TPP component name='));
  expect(h.log).toHaveBeenCalledWith('CyberRP: TPP lookup name=camera found=true');
  expect(h.log).toHaveBeenCalledWith('CyberRP: TPP FPP lookup method=GetFPPCameraComponent found=true');
  await h.settle(h.preview.stop());
  await h.settle(h.preview.start(h.actor));
  expect(h.log.mock.calls.filter(([m]) => m.includes('component diagnostic count='))).toHaveLength(1);
  if (mode === 'name') expect(h.nativeActor.FindComponentByType).not.toHaveBeenCalled();
  expect(h.spawnObject).not.toHaveBeenCalled();
  await h.settle(h.preview.stop());
});

it('spawns a following shoulder camera with representation and restores everything', async () => {
  const h = setup(true, 'spawn');
  expect(await h.settle(h.preview.start(h.actor))).toBe(true);
  expect(h.nativeActor.QueueEvent).toHaveBeenCalledOnce();
  expect(h.camera.Activate).toHaveBeenCalledWith(0, false);
  expect(h.position).toEqual({ x: 0.35, y: -3, z: 1.8, w: 1 });
  h.nativeActor.GetWorldPosition.mockReturnValue({ x: 12, y: 24, z: 31, w: 1 });
  await h.frames();
  expect(h.position).toEqual({ x: 2.35, y: 1, z: 2.8, w: 1 });
  expect(h.transaction.ChangeItemAppearanceByName).toHaveBeenCalledWith(h.actor, h.clothing, 'jacket&TPP&warm');
  await h.settle(h.preview.stop());
  expect(h.camera.Deactivate).toHaveBeenCalledWith(0, false);
  expect(h.despawnObject).toHaveBeenCalledExactlyOnceWith(42);
  expect(h.fpp.Activate).toHaveBeenCalledWith(0);
  expect(h.state.slot).toBe(h.old);
  expect(h.ticks.size).toBe(0);
});

it('cleans a failed spawn without touching representation, head or clothes', async () => {
  const h = setup(true, 'none');
  expect(await h.settle(h.preview.start(h.actor))).toBe(false);
  expect(h.log).toHaveBeenCalledWith('CyberRP: TPP view failed', expect.objectContaining({ message: 'TPP spawned camera unavailable or cancelled' }));
  expect(h.despawnObject).toHaveBeenCalledExactlyOnceWith(42);
  expect(h.transaction.GiveItem).not.toHaveBeenCalled();
  expect(h.transaction.ChangeItemAppearanceByName).not.toHaveBeenCalled();
  expect(h.nativeActor.QueueEvent).not.toHaveBeenCalled();
  expect(h.preview.isActive()).toBe(false);
  expect(h.ticks.size).toBe(0);
});

it('cancels a pending spawned camera immediately on resourceStop', async () => {
  const h = setup(true, 'none');
  const started = h.preview.start(h.actor);
  await h.frames(2);
  h.events.get('resourceStop')!();
  expect(h.despawnObject).toHaveBeenCalledExactlyOnceWith(42);
  expect(await h.settle(started)).toBe(false);
  expect(h.transaction.GiveItem).not.toHaveBeenCalled();
  expect(h.ticks.size).toBe(0);
});

it('refuses missing FPP before spawning or applying any changes', async () => {
  const h = setup(true, 'none');
  h.nativeActor.GetFPPCameraComponent.mockReturnValue(undefined!);
  h.nativeActor.FindComponentByName.mockReturnValue(undefined);
  expect(await h.settle(h.preview.start(h.actor))).toBe(false);
  expect(h.log).toHaveBeenCalledWith('CyberRP: TPP lookup name=camera found=false');
  expect(h.log).toHaveBeenCalledWith('CyberRP: TPP view failed', expect.objectContaining({ message: 'FPP camera unavailable; TPP refused before changes' }));
  expect(h.spawnObject).not.toHaveBeenCalled();
  expect(h.transaction.GiveItem).not.toHaveBeenCalled();
});


it('replaces a refilled slot in the manual fallback', async () => {
  const h = setup();
  await h.settle(h.preview.start(h.actor));
  h.transaction.HasItemInSlot.mockReturnValue(false);
  h.transaction.AddItemToSlot.mockClear();
  await h.frames(160);
  expect(h.transaction.AddItemToSlot).toHaveBeenCalledTimes(3);
  h.transaction.HasItemInSlot.mockRestore();
  await h.settle(h.preview.stop());
});

it('backs off empty-slot repairs and waits while an item is spawning', async () => {
  const h = setup();
  await h.settle(h.preview.start(h.actor));
  h.state.slot = undefined;
  h.state.spawning = true;
  h.transaction.AddItemToSlot.mockClear().mockReturnValue(true);
  await h.frames(24);
  expect(h.transaction.AddItemToSlot).not.toHaveBeenCalled();
  h.state.spawning = false;
  await h.frames();
  expect(h.transaction.AddItemToSlot).toHaveBeenCalledTimes(1);
  await h.frames(19);
  expect(h.transaction.AddItemToSlot).toHaveBeenCalledTimes(1);
  await h.frames();
  expect(h.transaction.AddItemToSlot).toHaveBeenCalledTimes(2);
  await h.frames(39);
  expect(h.transaction.AddItemToSlot).toHaveBeenCalledTimes(2);
  await h.frames();
  expect(h.transaction.AddItemToSlot).toHaveBeenCalledTimes(3);
  await h.frames(100);
  expect(h.transaction.AddItemToSlot).toHaveBeenCalledTimes(3);
  expect(h.preview.isActive()).toBe(true);
  await h.settle(h.preview.stop());
});


it.each([false, true])('restores head component state once on stop or failed preparation (failure=%s)', async (failure) => {
  const h = setup(true, 'spawn');
  let enabled = false;
  const head = { GetName: () => 'he_000_pma__basehead', GetClassName: () => 'entSkinnedMeshComponent',
    IsEnabled: () => enabled, Toggle: vi.fn((value: boolean) => { enabled = value; }) };
  h.nativeActor.GetComponents.mockReturnValue([head]);
  if (failure) h.transaction.ChangeItemAppearanceByName.mockImplementationOnce(() => { throw Error('clothing'); });
  expect(await h.settle(h.preview.start(h.actor))).toBe(!failure);
  if (!failure) expect(enabled).toBe(true);
  await h.settle(h.preview.stop());
  await h.preview.stop();
  expect(enabled).toBe(false);
  expect(head.Toggle.mock.calls).toEqual([[true], [false]]);
});

it.each(['name', 'spawn'])('lets representation own the head and clothing with %s camera', async (mode) => {
  flags.ENABLE_MANUAL_TPP_HEAD_SWAP = false;
  const h = setup(true, mode);
  expect(await h.settle(h.preview.start(h.actor))).toBe(true);
  expect(h.camera.Activate.mock.invocationCallOrder[0]).toBeLessThan(h.nativeActor.QueueEvent.mock.invocationCallOrder[0]);
  h.state.slot = { id: 'Items.PlayerMaTppHead' };
  await h.frames(100);
  expect(h.log.mock.calls.filter(([m]) => m.includes('owner=game-tpp'))).toHaveLength(1);
  expect(h.log).toHaveBeenCalledWith(expect.stringContaining('owner=game-fpp'));
  await h.settle(h.preview.stop());
  expect(h.transaction.GiveItem).not.toHaveBeenCalled();
  expect(h.transaction.AddItemToSlot).not.toHaveBeenCalled();
  expect(h.transaction.RemoveItemFromSlot).not.toHaveBeenCalled();
  expect(h.transaction.ChangeItemAppearanceByName).not.toHaveBeenCalled();
  expect(h.nativeActor.QueueEvent).toHaveBeenCalledTimes(2);
  expect(h.nativeActor.QueueEvent.mock.invocationCallOrder[1]).toBeLessThan(h.fpp.Activate.mock.invocationCallOrder[0]);
  expect(h.state.slot?.id).toBe('Items.PlayerMaTppHead');
  expect(h.ticks.size).toBe(0);
});

it('cycles the F8 animation variants and wraps around', async () => {
  const { cycleTppAnimVariant, tppAnimVariant, tppAnimVariants } = await import('../src/third-person-camera');
  const start = tppAnimVariant.index;
  const names = tppAnimVariants.map(() => cycleTppAnimVariant().name);
  expect(tppAnimVariant.index).toBe(start);
  expect(new Set(names).size).toBe(tppAnimVariants.length);
});
