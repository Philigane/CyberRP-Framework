import type { gameObject } from '@cybermp/client-types/game';
import { interactions, type Place, type InteractionState } from '../../../shared/interactions';
import type { createWorkspotPlayback } from '../workspots';
import type { createWalkSmoking } from './walk-smoke';
import type { createPlacePrompt } from './prompt';

type Session = { place: Place; starting: boolean; exiting: boolean; approved?: boolean; reported?: boolean };
export function createPlaces(d: {
  playback: Pick<ReturnType<typeof createWorkspotPlayback>, 'start' | 'stop' | 'exit' | 'jump' | 'isPlaying'>;
  walking?(actor: gameObject): ReturnType<typeof createWalkSmoking>;
  localId(): number;
  actor(id: number): gameObject | undefined;
  enabled?(): boolean;
  interaction?(kind: Place['kind'], started: boolean): void;
  free(): boolean;
  unsafe(): boolean;
  probe(): Place | null;
  prompt: ReturnType<typeof createPlacePrompt>;
  emotePlaying(): boolean;
  stopEmote(): void;
  set(place: Place | null): Promise<boolean>;
  meta(active: boolean): void;
  log(message: string, error?: unknown): void;
}) {
  let local: Session | undefined;
  const remote = new Map<number, { state: InteractionState; starting: boolean; ready: boolean }>();
  const walking = new Map<number, ReturnType<typeof createWalkSmoking>>();
  function streamOut(id: number) {
    walking.get(id)?.clear();
    walking.delete(id);
    remote.delete(id);
    d.playback.stop(id);
  }
  // Preserve RPC order even when H is pressed before the entry request resolves.
  let pending = Promise.resolve();
  function reportStart(token: Session) {
    if (local !== token || token.exiting || token.starting || !token.approved || token.reported) return;
    token.reported = true;
    d.interaction?.(token.place.kind, true);
  }
  function publish(place: Place | null, token?: Session) {
    pending = pending.then(async () => {
      try {
        const accepted = await d.set(place);
        d.log('CyberRP: place ' + (place ? place.kind : 'cleared') + (accepted ? ' accepted' : ' refused') + ' by the server');
        if (accepted && token) { token.approved = true; reportStart(token); }
        if (!accepted && token && local === token && !token.exiting) finish();
      } catch (error) {
        d.log('CyberRP: interaction request failed', error);
        if (token && local === token && !token.exiting) finish();
      }
    });
  }
  function finish() {
    if (!local) return;
    const leaving = local;
    local = undefined;
    d.playback.stop(d.localId());
    d.meta(false);
    if (leaving.reported) d.interaction?.(leaving.place.kind, false);
    if (!leaving.exiting) publish(null);
  }
  function quickAction(exitTag?: string): boolean {
    if (d.emotePlaying()) { d.stopEmote(); return true; }
    if (local) {
      if (!local.exiting) {
        local.exiting = true;
        d.playback.exit(d.localId(), exitTag);
        publish(null);
      }
      return true;
    }
    if (d.enabled?.() === false || !d.free() || !d.prompt.current()) return false;
    // Revalidate at the press, rather than using the last 250 ms sample.
    d.prompt.update(d.probe());
    // The pose highlighted in the list (kind and yaw), not the raw surface.
    const place = d.prompt.current();
    if (!place) return false;
    const actor = d.actor(d.localId());
    if (!actor) return false;
    const token: Session = { place, starting: true, exiting: false };
    local = token;
    d.prompt.update(null);
    d.meta(true);
    publish(place, token);
    void d.playback.start(d.localId(), actor,
      { ...interactions.places[place.kind], category: 'activities', seconds: Infinity }, false, false, place)
      .then(ok => {
        if (local !== token) return;
        token.starting = false;
        if (!ok) finish();
        else reportStart(token);
      }).catch(error => {
        d.log('CyberRP: place playback failed', error);
        if (local === token) finish();
      });
    return true;
  }
  // Seated or standing, a remote smoker's right arm plays the Smoke And Walk layer.
  function remoteArm(id: number, on: boolean) {
    const walker = walking.get(id);
    if (!on) { walker?.stop(); return; }
    if (walker?.smoking()) return;
    const actor = d.actor(id);
    if (!actor || !d.walking) return;
    const cycle = d.walking(actor);
    walking.set(id, cycle);
    void cycle.start().then(ok => { if (!ok && walking.get(id) === cycle) walking.delete(id); });
  }
  function update(state: InteractionState) {
    if (state.playerId === d.localId()) {
      if (!state.place && !state.smoking && !local?.exiting) finish();
      return;
    }
    const id = state.playerId;
    const walker = walking.get(id);
    if (!state.place && state.smoking) {
      if (walker?.smoking()) return;
      const actor = d.actor(id);
      if (!actor || !d.walking) return;
      streamOut(id);
      const cycle = d.walking(actor);
      walking.set(id, cycle);
      void cycle.start().then(ok => {
        if (!ok && walking.get(id) === cycle) {
          walking.delete(id);
          d.log('CyberRP: remote smoking unavailable for ' + id);
        }
      });
      return;
    }
    walker?.stop();
    const previous = remote.get(id);
    if (!state.place) { remote.delete(id); d.playback.stop(id); return; }
    const place = state.place;
    const pose = interactions.places[place.kind];
    const same = previous?.state.place && JSON.stringify(previous.state.place) === JSON.stringify(place);
    if (same && (previous.starting || d.playback.isPlaying(id))) {
      const changed = state.smoking !== previous.state.smoking;
      previous.state = state;
      // Before the entry finishes, the entry callback starts the arm itself.
      if (changed && (previous.ready || !state.smoking)) remoteArm(id, !!state.smoking);
      return;
    }
    const token = { state, starting: true, ready: false };
    remote.set(id, token);
    const replacing = d.playback.isPlaying(id);
    d.playback.stop(id);
    const actor = d.actor(id);
    if (!actor) { token.starting = false; return; }
    void d.playback.start(id, actor, { ...pose, category: 'activities', seconds: Infinity }, false, replacing, place)
      .then(ok => {
        if (remote.get(id) !== token) return;
        token.starting = false;
        token.ready = ok;
        if (ok && token.state.smoking) remoteArm(id, true);
      }).catch(error => {
        if (remote.get(id) === token) token.starting = false;
        d.log('CyberRP: remote place playback failed', error);
      });
  }

  const monitor = setInterval(() => {
    try {
      if (local) {
        if (d.unsafe() || (!local.starting && !d.playback.isPlaying(d.localId()))) finish();
        d.prompt.update(null);
      } else d.prompt.update(d.enabled?.() !== false && d.free() ? d.probe() : null);
    } catch (error) { d.log('CyberRP: place monitor failed', error); finish(); d.prompt.update(null); }
  }, 250);
  function clear() {
    finish();
    for (const id of remote.keys()) d.playback.stop(id);
    remote.clear();
    for (const cycle of walking.values()) cycle.clear();
    walking.clear();
    d.prompt.update(null);
    d.meta(false);
  }
  function smokingArm(id: number) {
    return !!walking.get(id)?.busy();
  }
  return { quickAction, streamOut, smokingArm, seated: () => local?.place ?? null, ready: () => !!local && !local.starting && !local.exiting, update, clear,
    dispose() { clearInterval(monitor); clear(); },
  };
}
