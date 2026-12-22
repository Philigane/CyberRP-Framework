import { consumableKind } from '../../shared/consumables';
import { interactions } from '../../shared/interactions';
import type { UpperBodyUpdate } from '../../server/src/rpc/interaction-schema';
import { upperClips, type createUpperBody } from './upper-body';

type Kind = Exclude<UpperBodyUpdate['kind'], 'outfit'>;
export function mealBlocked(state: {
  vehicle: boolean; dead: boolean; emote: boolean; smoking: boolean;
}) {
  // Seated or leaning is fine: the upper-body layer plays over the place's pose.
  return state.vehicle || state.dead || state.emote || state.smoking;
}

export const mealKind = consumableKind;

type Props = { hold(record: string, slot: string): void; drop(): void };
type Meal<A> = { actor: A; props: Props; held: boolean; reported?: boolean; timers: ReturnType<typeof setTimeout>[] };

export function createMeals<A extends object>(d: {
  upper: ReturnType<typeof createUpperBody<A>>;
  enabled?(): boolean;
  interaction?(started: boolean): void;
  localId(): number;
  actor(id: number): A | undefined;
  props(id: number, actor: A): Props;
  blocked(id: number, actor: A): boolean;
  relay(kind: Kind): Promise<boolean>;
  log(message: string, error?: unknown): void;
}) {
  const active = new Map<number, Meal<A>>();
  const latest = new Map<number, number>();
  function stop(id: number) {
    const session = active.get(id);
    if (!session) return;
    active.delete(id);
    if (session.reported) d.interaction?.(false);
    for (const timer of session.timers) clearTimeout(timer);
    d.upper.stop(session.actor, 'cyberrp_body');
    try { if (session.held) session.props.drop(); }
    catch (error) { d.log('CyberRP: meal cleanup failed', error); }
  }
  async function play(id: number, kind: Kind) {
    if (d.enabled?.() === false) return;
    const actor = d.actor(id);
    if (!actor || d.blocked(id, actor)) return;
    stop(id);
    const session: Meal<A> = { actor, props: d.props(id, actor), held: false, timers: [] };
    active.set(id, session);
    const current = () => active.get(id) === session;
    function later(ms: number, action: () => void) {
      session.timers.push(setTimeout(() => {
        if (!current()) return;
        try { action(); }
        catch (error) { stop(id); d.log('CyberRP: meal playback failed', error); }
      }, ms));
    }
    try {
      const ready = await d.upper.warm(actor);
      if (!current()) return;
      if (!ready || d.enabled?.() === false || d.blocked(id, actor)) { stop(id); return; }
      const { prop, slot, propDelayMs } = interactions.consumables[kind];
      const hold = () => { session.props.hold(prop, slot); session.held = true; };
      const duration = upperClips[kind].ms;
      d.upper.play(actor, kind, 200);
      if (kind === 'eat') hold();
      else later(propDelayMs, hold);
      later(duration - 300, () => d.upper.fade(actor, 0, 300, 'cyberrp_body'));
      later(duration, () => stop(id));
      if (id === d.localId()) {
        session.reported = true;
        d.interaction?.(true);
        void d.relay(kind).catch(error => d.log('CyberRP: meal relay failed', error));
      }
    } catch (error) {
      if (current()) stop(id);
      d.log('CyberRP: meal start failed', error);
    }
  }
  function animate(item: string) {
    const kind = mealKind(item);
    if (kind) return play(d.localId(), kind).catch(error => d.log('CyberRP: local meal unavailable', error));
  }
  function update({ playerId, kind, startedAt }: UpperBodyUpdate) {
    if (kind === 'outfit' || playerId === d.localId() || startedAt < (latest.get(playerId) ?? 0)) return;
    latest.set(playerId, startedAt);
    return play(playerId, kind).catch(error => d.log('CyberRP: remote meal unavailable', error));
  }
  function streamOut(id: number) {
    const session = active.get(id);
    stop(id);
    if (session) d.upper.reset(session.actor);
    latest.delete(id);
  }
  function clear() {
    for (const id of active.keys()) streamOut(id);
    latest.clear();
  }
  return { animate, update, stop, streamOut, clear };
}
