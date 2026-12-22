import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type ClockSource, readClock, startClockPush } from '../src/clock-push';

const source = (over: Partial<ClockSource> = {}): ClockSource => ({
  hours: () => 2,
  minutes: () => 17,
  weather: () => '24h_weather_sunny',
  ...over,
});

describe('clock push', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('reads the time and the weather', () => {
    expect(readClock(source())).toEqual({ hours: 2, minutes: 17, weather: '24h_weather_sunny' });
  });

  it('omits the weather when the game has none yet', () => {
    expect(readClock(source({ weather: () => undefined }))).toEqual({ hours: 2, minutes: 17 });
  });

  it('pushes at once, then every interval, until stopped', () => {
    const push = vi.fn();
    const stop = startClockPush(source(), push, () => {}, 10_000);
    expect(push).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(20_000);
    expect(push).toHaveBeenCalledTimes(3);
    stop();
    vi.advanceTimersByTime(20_000);
    expect(push).toHaveBeenCalledTimes(3);
  });

  it('survives a failing read and keeps pushing', () => {
    const push = vi.fn();
    const log = vi.fn();
    let broken = true;
    startClockPush(
      source({
        hours: () => {
          if (broken) throw new Error('not loaded');
          return 5;
        },
      }),
      push,
      log,
      10_000,
    );
    expect(log).toHaveBeenCalledTimes(1);
    broken = false;
    vi.advanceTimersByTime(10_000);
    expect(push).toHaveBeenCalledWith({ hours: 5, minutes: 17, weather: '24h_weather_sunny' });
  });
});
