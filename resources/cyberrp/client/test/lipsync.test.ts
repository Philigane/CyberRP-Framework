import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MpClient } from '@cybermp/client-types';
import type { gameObject } from '@cybermp/client-types/game';
import {
  LIPSYNC_TICK_MS, PROFILE_BLEND_MS, blendProfiles, createLipsync, mouthAtRest, mouthProfiles, restingMouth, stepMouth, type MouthState,
} from '../src/lipsync';

function run(profile: keyof typeof mouthProfiles, speaking: boolean, ms: number, from: MouthState = restingMouth()) {
  let state = from;
  const jaws: number[] = [];
  let seed = 1;
  const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let t = 0; t < ms; t += LIPSYNC_TICK_MS) {
    state = stepMouth(state, mouthProfiles[profile], speaking, LIPSYNC_TICK_MS, random);
    jaws.push(state.jaw);
  }
  return { state, jaws };
}

describe('mouth model', () => {
  it('blends profiles at the endpoints and halfway, clamping progress', () => {
    const { talk, shout } = mouthProfiles;
    expect(blendProfiles(talk, shout, 0)).toEqual(talk);
    expect(blendProfiles(talk, shout, 1)).toEqual(shout);
    expect(blendProfiles(talk, shout, -1)).toEqual(talk);
    expect(blendProfiles(talk, shout, 2)).toEqual(shout);
    const midpoint = blendProfiles(talk, shout, 0.5);
    expect(midpoint.floor).toBeCloseTo((talk.floor + shout.floor) / 2);
    expect(midpoint.maxPeak).toBeCloseTo((talk.maxPeak + shout.maxPeak) / 2);
    expect(midpoint.minSyllableMs).toBeCloseTo((talk.minSyllableMs + shout.minSyllableMs) / 2);
  });

  it('opens the envelope while speaking and keeps values in 0..1', () => {
    const { state, jaws } = run('talk', true, 2000);
    expect(state.envelope).toBe(1);
    expect(Math.min(...jaws)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...jaws)).toBeLessThanOrEqual(1);
  });

  it('keeps talking discreet and opens wide when shouting', () => {
    const talk = Math.max(...run('talk', true, 3000).jaws);
    const shout = Math.max(...run('shout', true, 3000).jaws);
    expect(talk).toBeLessThanOrEqual(mouthProfiles.talk.maxPeak);
    expect(talk).toBeGreaterThan(0.1);
    expect(shout).toBeGreaterThan(0.6);
  });

  it('moves smoothly: no jump bigger than a fraction of the range per tick', () => {
    const { jaws } = run('shout', true, 3000);
    const steps = jaws.slice(1).map((jaw, i) => Math.abs(jaw - jaws[i]!));
    expect(Math.max(...steps)).toBeLessThan(0.5);
  });

  it('closes the mouth and comes to rest after speaking stops', () => {
    const speaking = run('shout', true, 1000).state;
    const { state } = run('shout', false, 600, speaking);
    expect(mouthAtRest(state)).toBe(true);
  });
});

describe('lipsync driver', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function fakeMp() {
    const applied: { target: unknown; direction: number; source: number; intensity: number }[] = [];
    class AnimFeature_Bump { direction = 0; source = 0; intensity = 0; }
    const mp = {
      game: {
        AnimFeature_Bump,
        entAnimationControllerComponent: {
          ApplyFeature: (target: unknown, name: string, f: AnimFeature_Bump) => {
            expect(name).toBe('edgefab_lipsync');
            applied.push({ target, direction: f.direction, source: f.source, intensity: f.intensity });
          },
        },
      },
    } as unknown as MpClient;
    return { mp, applied };
  }

  it('drives the targets while speaking, then releases them to zero', () => {
    const { mp, applied } = fakeMp();
    const lipsync = createLipsync(mp, () => {}, () => 0.5);
    const target = {} as gameObject;
    lipsync.setSpeaking('self', () => [target], 'talk');
    vi.advanceTimersByTime(500);
    expect(applied.length).toBeGreaterThan(5);
    expect(applied.some((a) => a.direction > 0.1 && a.source === 1)).toBe(true);
    expect(applied.every((a) => a.intensity === 0)).toBe(true);
    lipsync.setSpeaking('self', () => [target], null);
    vi.advanceTimersByTime(1000);
    expect(lipsync.isActive('self')).toBe(false);
    expect(applied.at(-1)).toMatchObject({ target, direction: 0, source: 0 });
    const count = applied.length;
    vi.advanceTimersByTime(1000);
    expect(applied.length).toBe(count);
  });

  it('blends talk into shout without resetting the syllable or jumping between ticks', () => {
    const { mp, applied } = fakeMp();
    const lipsync = createLipsync(mp, () => {}, () => 0.9);
    const target = {} as gameObject;
    lipsync.setSpeaking('self', () => [target], 'talk');
    vi.advanceTimersByTime(3 * LIPSYNC_TICK_MS);
    let expected = restingMouth();
    for (let i = 0; i < 3; i++) {
      expected = stepMouth(expected, mouthProfiles.talk, true, LIPSYNC_TICK_MS, () => 0.9);
    }
    const before = applied.at(-1)!.direction;
    lipsync.setSpeaking('self', () => [target], 'shout');
    vi.advanceTimersByTime(LIPSYNC_TICK_MS);
    expected = stepMouth(expected,
      blendProfiles(mouthProfiles.talk, mouthProfiles.shout, LIPSYNC_TICK_MS / PROFILE_BLEND_MS),
      true, LIPSYNC_TICK_MS, () => 0.9);
    expect(applied.at(-1)!.direction).toBeCloseTo(expected.jaw);
    expect(Math.abs(applied.at(-1)!.direction - before)).toBeLessThan(0.5);
    vi.advanceTimersByTime(PROFILE_BLEND_MS);
    const blendedCount = applied.length;
    vi.advanceTimersByTime(1000);
    expect(Math.max(...applied.slice(blendedCount).map((a) => a.direction)))
      .toBeGreaterThan(mouthProfiles.talk.maxPeak);
    const steps = applied.slice(1).map((a, i) => Math.abs(a.direction - applied[i]!.direction));
    expect(Math.max(...steps)).toBeLessThan(0.5);
    lipsync.stopAll();
  });

  it.each(['talk', 'shout'] as const)('repeating %s preserves the syllable and any blend in progress', (profile) => {
    const control = fakeMp();
    const repeated = fakeMp();
    const baseline = createLipsync(control.mp, () => {}, () => 0.9);
    const lipsync = createLipsync(repeated.mp, () => {}, () => 0.9);
    const target = {} as gameObject;
    for (const driver of [baseline, lipsync]) driver.setSpeaking('self', () => [target], 'talk');
    vi.advanceTimersByTime(3 * LIPSYNC_TICK_MS);
    for (const driver of [baseline, lipsync]) driver.setSpeaking('self', () => [target], profile);
    for (let i = 0; i < 30; i++) {
      vi.advanceTimersByTime(LIPSYNC_TICK_MS);
      lipsync.setSpeaking('self', () => [target], profile);
    }
    expect(repeated.applied).toEqual(control.applied);
    baseline.stopAll();
    lipsync.stopAll();
  });

  it('stops one speaker whose native throws, and logs it', () => {
    const { mp } = fakeMp();
    const log = vi.fn();
    const lipsync = createLipsync(mp, log);
    lipsync.setSpeaking('npc', () => { throw new Error('gone'); }, 'shout');
    vi.advanceTimersByTime(100);
    expect(lipsync.isActive('npc')).toBe(false);
    expect(log).toHaveBeenCalledWith('CyberRP: lipsync npc stopped', expect.any(Error));
  });

  it('stopAll releases at once', () => {
    const { mp, applied } = fakeMp();
    const lipsync = createLipsync(mp, () => {});
    const target = {} as gameObject;
    lipsync.setSpeaking('self', () => [target], 'shout');
    vi.advanceTimersByTime(200);
    lipsync.stopAll();
    expect(applied.at(-1)).toMatchObject({ direction: 0, source: 0 });
    expect(lipsync.isActive('self')).toBe(false);
  });
});
