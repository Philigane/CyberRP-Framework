/**
 * Night City's clock for the creation screens: the game's time of day and
 * weather, pushed to the page on a timer. The game is only read through
 * `source`, so the loop is testable without it.
 */
export interface ClockSource {
  hours(): number;
  minutes(): number;
  /** name of the current weather state, e.g. `24h_weather_sunny` */
  weather(): string | undefined;
}

export interface ClockPayload {
  hours: number;
  minutes: number;
  weather?: string;
}

export const CLOCK_PUSH_INTERVAL_MS = 10_000;

export function readClock(source: ClockSource): ClockPayload {
  const weather = source.weather();
  return {
    hours: source.hours(),
    minutes: source.minutes(),
    ...(weather ? { weather } : {}),
  };
}

/** Pushes now, then every `intervalMs`. A failing read or push is logged, never thrown. */
export function startClockPush(
  source: ClockSource,
  push: (clock: ClockPayload) => void,
  log: (message: string, error?: unknown) => void = () => {},
  intervalMs = CLOCK_PUSH_INTERVAL_MS,
): () => void {
  const tick = (): void => {
    try {
      push(readClock(source));
    } catch (err) {
      log('CyberRP: pushing the clock to the page failed', err);
    }
  };
  tick();
  const timer = setInterval(tick, intervalMs);
  return () => clearInterval(timer);
}
