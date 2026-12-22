import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MpClient } from '@cybermp/client-types';
import {
  createVoiceRangeDecal, DECAL_BUCKETS, DECAL_MS, nearestDecalBucket, voiceRangeDecalEffect,
} from '../src/voice-range-decal';

describe('nearestDecalBucket', () => {
  it('lists the radii baked in the archive', () => {
    expect(DECAL_BUCKETS).toEqual([3, 5, 10, 15, 20, 25, 30, 40]);
  });

  it('returns exact buckets unchanged', () => {
    for (const bucket of DECAL_BUCKETS) expect(nearestDecalBucket(bucket)).toBe(bucket);
  });

  it('picks the nearest bucket', () => {
    expect(nearestDecalBucket(4.4)).toBe(5);
    expect(nearestDecalBucket(3.9)).toBe(3);
    expect(nearestDecalBucket(12)).toBe(10);
    expect(nearestDecalBucket(33)).toBe(30);
    expect(nearestDecalBucket(36)).toBe(40);
  });

  it('breaks ties toward the larger bucket', () => {
    expect(nearestDecalBucket(4)).toBe(5);
    expect(nearestDecalBucket(7.5)).toBe(10);
    expect(nearestDecalBucket(35)).toBe(40);
  });

  it('clamps out-of-range values to the ends', () => {
    expect(nearestDecalBucket(0)).toBe(3);
    expect(nearestDecalBucket(-5)).toBe(3);
    expect(nearestDecalBucket(500)).toBe(40);
  });
});

describe('createVoiceRangeDecal', () => {
  afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });

  function harness(spawn?: () => unknown) {
    vi.useFakeTimers();
    const effects: { Kill: ReturnType<typeof vi.fn> }[] = [];
    const SpawnEffect = vi.fn(spawn ?? (() => {
      const effect = { Kill: vi.fn() };
      effects.push(effect);
      return effect;
    }));
    const WorldTransform = Object.assign(class { position?: unknown }, {
      SetIdentity: vi.fn(),
      SetPosition: vi.fn((t: { position?: unknown }, p: unknown) => { t.position = p; }),
    });
    const mp = {
      game: {
        WorldTransform,
        Vector4: class {},
        gameFxResource: class {},
        ScriptGameInstance: { GetFxSystem: () => ({ SpawnEffect }) },
      },
    };
    const log = vi.fn();
    const decal = createVoiceRangeDecal(mp as unknown as MpClient, log);
    return { decal, SpawnEffect, effects, log };
  }

  it('spawns the bucket effect at the given centre', () => {
    const h = harness();
    h.decal.show({ x: 1, y: 2, z: 3 }, 12);
    expect(h.SpawnEffect).toHaveBeenCalledTimes(1);
    const [resource, transform] = h.SpawnEffect.mock.calls[0]!;
    expect(resource).toEqual(expect.objectContaining({ effect: 'cyberrp\\fx\\voice\\voice_range_10.effect' }));
    expect(transform.position).toEqual(expect.objectContaining({ x: 1, y: 2, z: 3, w: 1 }));
    expect(voiceRangeDecalEffect(25)).toBe('cyberrp\\fx\\voice\\voice_range_25.effect');
  });

  it('kills the previous effect on a new press', () => {
    const h = harness();
    h.decal.show({ x: 0, y: 0, z: 0 }, 10);
    vi.advanceTimersByTime(1000);
    h.decal.show({ x: 0, y: 0, z: 0 }, 25);
    expect(h.effects[0]!.Kill).toHaveBeenCalledTimes(1);
    expect(h.effects[1]!.Kill).not.toHaveBeenCalled();
    expect(h.SpawnEffect.mock.calls[1]![0]).toEqual(expect.objectContaining({ effect: voiceRangeDecalEffect(25) }));
  });

  it('kills the effect after three seconds, once', () => {
    const h = harness();
    h.decal.show({ x: 0, y: 0, z: 0 }, 10);
    expect(DECAL_MS).toBe(3000);
    vi.advanceTimersByTime(DECAL_MS - 1);
    expect(h.effects[0]!.Kill).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(h.effects[0]!.Kill).toHaveBeenCalledTimes(1);
    h.decal.clear();
    vi.advanceTimersByTime(DECAL_MS);
    expect(h.effects[0]!.Kill).toHaveBeenCalledTimes(1);
  });

  it('the timer of an earlier press does not kill a newer effect', () => {
    const h = harness();
    h.decal.show({ x: 0, y: 0, z: 0 }, 10);
    vi.advanceTimersByTime(2000);
    h.decal.show({ x: 0, y: 0, z: 0 }, 10);
    vi.advanceTimersByTime(1500);
    expect(h.effects[1]!.Kill).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1500);
    expect(h.effects[1]!.Kill).toHaveBeenCalledTimes(1);
  });

  it('logs instead of throwing when the spawn fails or returns nothing', () => {
    const h = harness(() => { throw new Error('spawn'); });
    expect(() => h.decal.show({ x: 0, y: 0, z: 0 }, 10)).not.toThrow();
    expect(h.log).toHaveBeenCalledWith('CyberRP: voice range decal failed', expect.any(Error));
    const empty = harness(() => null);
    expect(() => empty.decal.show({ x: 0, y: 0, z: 0 }, 10)).not.toThrow();
    expect(empty.log).toHaveBeenCalledWith('CyberRP: voice range decal failed', expect.any(Error));
    expect(() => empty.decal.clear()).not.toThrow();
  });

  it('logs instead of throwing when the kill fails', () => {
    const h = harness(() => ({ Kill: () => { throw new Error('kill'); } }));
    h.decal.show({ x: 0, y: 0, z: 0 }, 10);
    expect(() => h.decal.clear()).not.toThrow();
    expect(h.log).toHaveBeenCalledWith('CyberRP: voice range decal kill failed', expect.any(Error));
    h.log.mockClear();
    h.decal.show({ x: 0, y: 0, z: 0 }, 10);
    expect(() => vi.advanceTimersByTime(DECAL_MS)).not.toThrow();
    expect(h.log).toHaveBeenCalledTimes(1);
  });
});
