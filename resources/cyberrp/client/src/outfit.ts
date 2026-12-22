import type { createUpperBody } from './upper-body';
import { OUTFIT_MS, type OutfitProgress, type OutfitStart } from '../../shared/outfit';

type Session = {
  token: string;
  monitor?: ReturnType<typeof setInterval>;
  end?: ReturnType<typeof setTimeout>;
};

export function createOutfitGesture(d: {
  progress(value: OutfitProgress | null): void;
  blocked(): boolean;
  play(): Promise<boolean>;
  stop(): void;
  finish(token: string): void | Promise<void>;
  cancel(token: string): void;
  later: typeof setTimeout;
  every: typeof setInterval;
}) {
  let current: Session | undefined;
  function release(session: Session) {
    clearInterval(session.monitor);
    clearTimeout(session.end);
    current = undefined;
    d.progress(null);
  }
  function cancel() {
    if (!current) return;
    const session = current;
    release(session);
    d.stop();
    d.cancel(session.token);
  }
  async function start({ token, ms }: OutfitStart) {
    cancel();
    if (d.blocked()) { d.cancel(token); return; }
    const session: Session = { token };
    current = session;
    function check() {
      if (current !== session) return false;
      if (d.blocked()) {
        cancel();
        return false;
      }
      return true;
    }
    session.monitor = d.every(check, 250);
    try {
      const ok = await d.play();
      if (current !== session) return;
      if (!ok) { cancel(); return; }
      if (!check()) return;
      d.progress({ startedAt: Date.now(), ms });
      session.end = d.later(() => {
        if (!check()) return;
        release(session);
        d.stop();
        void d.finish(token);
      }, ms);
    } catch { if (current === session) cancel(); }
  }
  return { start, cancel, busy: () => !!current };
}

// Remote playback never opens the inventory, sends a relay or updates local progress.
export function createOutfitArms<A extends object>(d: {
  upper: ReturnType<typeof createUpperBody<A>>;
  localId(): number;
  actor(id: number): A | undefined;
  relay(): Promise<boolean>;
  log(message: string, error: unknown): void;
}) {
  type Playback = { actor: A; fade?: ReturnType<typeof setTimeout>; end?: ReturnType<typeof setTimeout> };
  const sessions = new Map<number, Playback>();
  const latest = new Map<number, number>();
  function stop(id: number) {
    const session = sessions.get(id);
    if (!session) return;
    sessions.delete(id);
    clearTimeout(session.fade);
    clearTimeout(session.end);
    d.upper.stop(session.actor, 'cyberrp_arms');
  }
  async function play(id: number) {
    stop(id);
    const actor = d.actor(id);
    if (!actor) return false;
    const session: Playback = { actor };
    sessions.set(id, session);
    const current = () => sessions.get(id) === session;
    try {
      if (!await d.upper.warm(actor) || !current()) return false;
      if (id === d.localId() && (!await d.relay() || !current())) return false;
      d.upper.play(actor, 'outfit', 200);
      session.fade = setTimeout(() => d.upper.fade(actor, 0, 300, 'cyberrp_arms'), OUTFIT_MS - 300);
      session.end = setTimeout(() => stop(id), OUTFIT_MS);
      return true;
    } catch (error) {
      d.log('CyberRP: outfit playback failed', error);
      return false;
    } finally {
      if (current() && session.end === undefined) stop(id);
    }
  }
  function update(id: number, time: number, stopped = false) {
    if (id === d.localId()) return;
    const last = latest.get(id);
    if (last !== undefined && (time < last || (time === last && !stopped))) return;
    latest.set(id, time);
    if (stopped) stop(id);
    else void play(id).catch(error => d.log('CyberRP: remote outfit unavailable', error));
  }
  return {
    play, stop, update,
    streamOut(id: number) { stop(id); latest.delete(id); },
    clear() { for (const id of sessions.keys()) stop(id); latest.clear(); },
  };
}
