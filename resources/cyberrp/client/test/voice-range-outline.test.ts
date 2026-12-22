import { describe, expect, it, vi } from 'vitest';
import type { MpClient } from '@cybermp/client-types';
import { EFocusForcedHighlightType, EFocusOutlineType, EPriority } from '@cybermp/client-types/enums';
import { createVoiceRangeOutline, OUTLINE_SOURCE } from '../src/voice-range-outline';

type Event = { apply: boolean; forcedHighlight: Record<string, unknown> };

function entity(hash: number, classes: string[], x: number, extra: Record<string, unknown> = {}) {
  const events: Event[] = [];
  return {
    hash,
    events,
    IsA: (name: string) => classes.includes(name),
    GetEntityID: () => ({ hash: BigInt(hash) }),
    GetWorldPosition: () => ({ x, y: 0, z: 0, w: 1 }),
    QueueEvent: vi.fn((event: Event) => { events.push({ ...event }); }),
    ...extra,
  };
}

function harness(list: ReturnType<typeof entity>[], player = entity(1, ['gameObject', 'gamePuppet', 'PlayerPuppet'], 0)) {
  const log = vi.fn();
  const mp = {
    game: {
      GetPlayer: () => player,
      FocusForcedHighlightData: class {},
      ForceVisionApperanceEvent: class { apply = false; forcedHighlight: unknown = null; },
      ScriptGameInstance: { GetEntityList: vi.fn(() => [player, ...list]) },
    },
  };
  const outline = createVoiceRangeOutline(mp as unknown as MpClient, log);
  return { outline, log, mp, player };
}

const puppet = (hash: number, x: number) => entity(hash, ['gameObject', 'gamePuppet', 'ScriptedPuppet'], x);
const center = { x: 0, y: 0, z: 0 };

describe('createVoiceRangeOutline', () => {
  it('lights in red, once, the targets reached by the wave and never the local player', () => {
    const near = puppet(2, 3);
    const car = entity(3, ['gameObject', 'vehicleBaseObject', 'VehicleObject'], 5);
    const far = puppet(4, 8);
    const out = puppet(5, 20);
    const h = harness([far, near, car, out]);
    h.outline.start(center, 10);
    expect(h.mp.game.ScriptGameInstance.GetEntityList).toHaveBeenCalledTimes(1);
    h.outline.reach(5);
    h.outline.reach(5);
    expect(near.events).toHaveLength(1);
    expect(car.events).toHaveLength(1);
    expect(far.events).toHaveLength(0);
    expect(h.player.events).toHaveLength(0);
    const event = near.events[0]!;
    expect(event.apply).toBe(true);
    expect(event.forcedHighlight).toMatchObject({
      outlineType: EFocusOutlineType.HOSTILE,
      highlightType: EFocusForcedHighlightType.HOSTILE,
      priority: EPriority.High,
      isRevealed: true,
      sourceName: OUTLINE_SOURCE,
    });
    expect((event.forcedHighlight.sourceID as { hash: bigint }).hash).toBe(2n);
    h.outline.reach(10);
    expect(far.events).toHaveLength(1);
    h.outline.reach(100);
    expect(out.events).toHaveLength(0);
    expect(h.mp.game.ScriptGameInstance.GetEntityList).toHaveBeenCalledTimes(1);
  });

  it('turns off every lit target on clear, with the same highlight data', () => {
    const a = puppet(2, 1);
    const b = puppet(3, 2);
    const c = puppet(4, 9);
    const h = harness([a, b, c]);
    h.outline.start(center, 10);
    h.outline.reach(2);
    h.outline.clear();
    expect(a.events.map((e) => e.apply)).toEqual([true, false]);
    expect(b.events.map((e) => e.apply)).toEqual([true, false]);
    expect(a.events[1]!.forcedHighlight).toBe(a.events[0]!.forcedHighlight);
    expect(c.events).toHaveLength(0);
    h.outline.reach(10);
    h.outline.clear();
    expect(c.events).toHaveLength(0);
    expect(a.events).toHaveLength(2);
  });

  it('keeps only characters, vehicles and pickable items', () => {
    const drop = entity(2, ['gameObject', 'gameItemDropObject'], 1);
    const lying = entity(3, ['gameObject', 'gameItemObject', 'ItemObject'], 1, { IsConnectedWithDrop: () => true });
    const held = entity(4, ['gameObject', 'gameItemObject', 'ItemObject'], 1, { IsConnectedWithDrop: () => false });
    const device = entity(5, ['gameObject', 'Device'], 1);
    const h = harness([drop, lying, held, device]);
    h.outline.start(center, 10);
    h.outline.reach(10);
    expect([drop, lying, held, device].map((e) => e.events.length)).toEqual([1, 1, 0, 0]);
  });

  it('skips a target that vanished without stopping the others, and logs once', () => {
    const gone = puppet(2, 1);
    gone.QueueEvent.mockImplementation(() => { throw new Error('gone'); });
    const broken = puppet(3, 1);
    broken.GetWorldPosition = () => { throw new Error('no position'); };
    const ok = puppet(4, 2);
    const h = harness([gone, broken, ok]);
    h.outline.start(center, 10);
    h.outline.reach(10);
    expect(ok.events).toHaveLength(1);
    h.outline.clear();
    expect(ok.events.map((e) => e.apply)).toEqual([true, false]);
    h.outline.start(center, 10);
    h.outline.reach(10);
    const messages = h.log.mock.calls.map(([message]) => message);
    expect(new Set(messages).size).toBe(messages.length);
  });

  it('does not light the vehicle the local player is mounted in', () => {
    const mine = entity(6, ['gameObject', 'vehicleBaseObject', 'VehicleObject'], 0);
    const other = entity(7, ['gameObject', 'vehicleBaseObject', 'VehicleObject'], 2);
    const h = harness([mine, other]);
    (h.mp.game as Record<string, unknown>).GetMountedVehicle = vi.fn(() => mine);
    h.outline.start(center, 10);
    h.outline.reach(10);
    expect(mine.events).toHaveLength(0);
    expect(other.events).toHaveLength(1);
  });

  it('still works when the mounted vehicle cannot be read', () => {
    const car = entity(6, ['gameObject', 'vehicleBaseObject', 'VehicleObject'], 1);
    const h = harness([car]);
    (h.mp.game as Record<string, unknown>).GetMountedVehicle = () => { throw new Error('no api'); };
    h.outline.start(center, 10);
    h.outline.reach(10);
    expect(car.events).toHaveLength(1);
  });

  it('checks the distance before the class checks', () => {
    const far = puppet(8, 500);
    const isA = vi.spyOn(far, 'IsA');
    const h = harness([far]);
    h.outline.start(center, 10);
    expect(isA).not.toHaveBeenCalled();
  });

  it('survives an entity list that cannot be read', () => {
    const h = harness([]);
    h.mp.game.ScriptGameInstance.GetEntityList.mockImplementation(() => { throw new Error('nope'); });
    expect(() => { h.outline.start(center, 10); h.outline.reach(10); h.outline.clear(); }).not.toThrow();
    expect(h.log).toHaveBeenCalledTimes(1);
  });
});
