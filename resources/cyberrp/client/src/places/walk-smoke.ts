import { upperClips, type createUpperBody } from '../upper-body';

export function walkSmokeBlocked(state: {
  enabled?: boolean; vehicle: boolean; combat: boolean; dead: boolean; emote: boolean; place: boolean;
}) {
  return state.enabled === false || state.vehicle || state.combat || state.dead || state.emote || state.place;
}

export function createWalkSmoking<A extends object>(d: {
  actor(): A | undefined;
  upper: Pick<ReturnType<typeof createUpperBody<A>>, 'warm' | 'play' | 'fade' | 'stop'>;
  props: { hold(record: string, slot: string): void; drop(): void };
  blocked(): boolean;
  random(): number;
  meta(value: 'prop' | false): void;
  interaction?(started: boolean): void;
  ended?(): void;
  log(message: string, error?: unknown): void;
}) {
  type Session = { actor: A; phase: 'warming' | 'active' | 'throwing'; held: boolean; reported?: boolean };
  let current: Session | undefined;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  function cancel() {
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
  }
  function drop(session: Session) {
    if (!session.held) return;
    try { d.props.drop(); session.held = false; }
    catch (error) { d.log('CyberRP: cigarette removal failed', error); }
  }
  function clear() {
    const session = current;
    if (!session) return;
    current = undefined;
    cancel();
    d.upper.stop(session.actor);
    drop(session);
    if (session.phase !== 'warming') d.meta(false);
    if (session.reported) d.interaction?.(false);
  }
  function later(ms: number, fn: () => void) {
    const session = current;
    const timer = setTimeout(() => {
      timers.delete(timer);
      if (!session || session !== current) return;
      try { fn(); }
      catch (error) {
        d.log('CyberRP: walking smoke step failed', error);
        clear();
        if (session.phase === 'active') d.ended?.();
      }
    }, ms);
    timers.add(timer);
  }
  function stop(notify = true) {
    const session = current;
    if (!session || session.phase === 'throwing') return;
    if (session.phase === 'warming') { clear(); return; }
    session.phase = 'throwing';
    cancel();
    try {
      d.upper.play(session.actor, 'smoke_throw');
      later(1100, () => drop(session));
      later(upperClips.smoke_throw.ms - 400, () => d.upper.fade(session.actor, 0, 400));
      later(upperClips.smoke_throw.ms + 100, clear);
    } catch (error) { d.log('CyberRP: throw failed', error); clear(); }
    if (notify) d.ended?.();
  }
  async function start() {
    if (current || d.blocked()) return false;
    const actor = d.actor();
    if (!actor) return false;
    const session: Session = { actor, phase: 'warming', held: false };
    current = session;
    function hold() {
      d.upper.play(session.actor, 'smoke_hold');
      later(8000 + Math.floor(d.random() * 6001), () => {
        d.upper.play(session.actor, 'smoke_puff');
        later(upperClips.smoke_puff.ms - 300, hold);
      });
    }
    function check() {
      if (d.blocked()) stop();
      else later(250, check);
    }
    try {
      const ok = await d.upper.warm(actor);
      if (current !== session) return false;
      if (!ok || d.blocked()) { clear(); return false; }
      session.phase = 'active';
      d.meta('prop');
      d.upper.play(actor, 'smoke_light', 400);
      session.reported = true;
      d.interaction?.(true);
      later(1500, () => {
        d.props.hold('Items.crowd_cigarette_i_stick', 'AttachmentSlots.WeaponRight');
        session.held = true;
      });
      later(upperClips.smoke_light.ms - 300, hold);
      later(250, check);
      return true;
    } catch (error) {
      d.log('CyberRP: walking smoke start failed', error);
      if (current === session) clear();
      return false;
    }
  }
  return { start, stop, clear, busy: () => !!current, smoking: () => !!current && current.phase !== 'throwing' };
}
