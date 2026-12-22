import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MpClient } from '@cybermp/client-types';
import { createVoiceRangeHalo, HALO_MS } from '../src/voice-range-halo';

describe('createVoiceRangeHalo', () => {
  afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });

  function harness(options: { fail?: 'start' | 'reach' | 'clear' | 'show'; player?: boolean } = {}) {
    vi.useFakeTimers();
    const calls: string[] = [];
    const step = (name: string, text: string) => {
      calls.push(text);
      if (options.fail === name) throw new Error(name);
    };
    const outline = {
      start: vi.fn((center: { x: number }, radius: number) => step('start', `start ${center.x} ${radius}`)),
      reach: vi.fn((distance: number) => step('reach', `reach ${distance}`)),
      clear: vi.fn(() => step('clear', 'clear')),
    };
    const decal = {
      show: vi.fn((center: { x: number; y: number; z: number }, radius: number) =>
        step('show', `decal ${center.x},${center.y},${center.z} ${radius}`)),
      clear: vi.fn(() => { calls.push('decal clear'); }),
    };
    const mp = {
      game: {
        GetPlayer: () => (options.player === false ? null : { GetWorldPosition: () => ({ x: 7, y: 1, z: 2, w: 1 }) }),
      },
    };
    const log = vi.fn();
    const halo = createVoiceRangeHalo(mp as unknown as MpClient, log, outline, decal);
    return { halo, outline, decal, calls, log };
  }

  it('shows the decal and lights every outline at full radius at once', () => {
    const h = harness();
    h.halo.show(10);
    expect(h.calls).toEqual(['clear', 'decal clear', 'start 7 10', 'reach 10', 'decal 7,1,2 10']);
  });

  it('clears everything after three seconds', () => {
    const h = harness();
    h.halo.show(10);
    h.calls.length = 0;
    expect(HALO_MS).toBe(3000);
    vi.advanceTimersByTime(HALO_MS - 1);
    expect(h.calls).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(h.calls).toEqual(['clear', 'decal clear']);
  });

  it('restarts on a new press and the old timer does not cut it short', () => {
    const h = harness();
    h.halo.show(10);
    vi.advanceTimersByTime(2000);
    h.calls.length = 0;
    h.halo.show(25);
    expect(h.calls).toEqual(['clear', 'decal clear', 'start 7 25', 'reach 25', 'decal 7,1,2 25']);
    h.calls.length = 0;
    vi.advanceTimersByTime(2000);
    expect(h.calls).toEqual([]);
    vi.advanceTimersByTime(1000);
    expect(h.calls).toEqual(['clear', 'decal clear']);
  });

  it('stop clears outlines and decal', () => {
    const h = harness();
    h.halo.show(10);
    h.calls.length = 0;
    h.halo.stop();
    expect(h.calls).toEqual(['clear', 'decal clear']);
    vi.advanceTimersByTime(HALO_MS);
    expect(h.calls).toEqual(['clear', 'decal clear']);
  });

  it('does nothing visible without a player', () => {
    const h = harness({ player: false });
    expect(() => h.halo.show(10)).not.toThrow();
    expect(h.decal.show).not.toHaveBeenCalled();
    expect(h.outline.start).not.toHaveBeenCalled();
  });

  it.each(['start', 'reach', 'clear'] as const)('still shows the decal when outline.%s throws', (fail) => {
    const h = harness({ fail });
    expect(() => h.halo.show(10)).not.toThrow();
    expect(h.decal.show).toHaveBeenCalledWith({ x: 7, y: 1, z: 2 }, 10);
    expect(h.log).toHaveBeenCalled();
    expect(() => vi.advanceTimersByTime(HALO_MS)).not.toThrow();
  });

  it('keeps the outlines when the decal throws', () => {
    const h = harness({ fail: 'show' });
    expect(() => h.halo.show(10)).not.toThrow();
    expect(h.outline.reach).toHaveBeenCalledWith(10);
    expect(h.log).toHaveBeenCalledWith('CyberRP: voice range decal not shown', expect.any(Error));
  });
});
