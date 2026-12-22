import { OUTFIT_MS } from '../../shared/outfit';

export const upperClips = {
  outfit: { layer: 'cyberrp_arms', name: 'player__stand__lh_necklace_rh_on_drawer__01', index: 0, ms: OUTFIT_MS },
  eat: { layer: 'cyberrp_body', name: 'stand__rh_pill__01__take_pill__01', index: 0, ms: 3867 },
  drink: { layer: 'cyberrp_body', name: 'player_johnny__stand__2h_on_sides__01__drink_bottle__01', index: 1, ms: 6967 },
  smoke_light: { layer: 'cyberrp_upper', name: 'saw_lighting', index: 0, ms: 4000 },
  smoke_hold: { layer: 'cyberrp_upper', name: 'saw_hold', index: 1, ms: 10000 },
  smoke_puff: { layer: 'cyberrp_upper', name: 'saw_puff', index: 2, ms: 3377 },
  smoke_throw: { layer: 'cyberrp_upper', name: 'saw_throw', index: 3, ms: 2359 },
} as const;
export type UpperClip = keyof typeof upperClips;
const clips = Object.values(upperClips);

type Feature = typeof upperClips[UpperClip]['layer'];
const bankSize = (feature: Feature) => clips.filter(clip => clip.layer === feature).length;
type Layer = {
  weight: number;
  source: number;
  bank: number;
  ramp: ReturnType<typeof setTimeout>[];
};
type Carrier = {
  ready?: Promise<boolean>;
  cancel?: () => void;
};

export function createUpperBody<A extends object>(d: {
  wrapper(actor: A, weight: number): void;
  duration(actor: A, name: string): number;
  feature(actor: A, weight: number, source: number, feature: Feature): void;
  log?(message: string, error: unknown): void;
}) {
  const carriers = new WeakMap<A, Carrier>();
  const layers = { cyberrp_arms: new WeakMap<A, Layer>(), cyberrp_upper: new WeakMap<A, Layer>(), cyberrp_body: new WeakMap<A, Layer>() };
  function layer(actor: A, feature: Feature): Layer {
    let value = layers[feature].get(actor);
    if (!value) {
      value = { weight: 0, source: 0, bank: 0, ramp: [] };
      layers[feature].set(actor, value);
    }
    return value;
  }
  function warm(actor: A): Promise<boolean> {
    const state: Carrier = carriers.get(actor) ?? {};
    carriers.set(actor, state);
    if (state.ready) return state.ready;
    const deadline = Date.now() + 4000;
    const task = new Promise<boolean>(resolve => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      function finish(ok: boolean) {
        clearTimeout(timer);
        delete state.cancel;
        try { d.wrapper(actor, 0); }
        catch (error) { d.log?.('CyberRP: wrapper release failed', error); ok = false; }
        resolve(ok);
      }
      state.cancel = () => finish(false);
      function poll() {
        try {
          if (clips.every(clip => d.duration(actor, clip.name) > 0)) return finish(true);
          const remaining = deadline - Date.now();
          if (remaining <= 0) return finish(false);
          timer = setTimeout(poll, Math.min(250, remaining));
        } catch (error) { d.log?.('CyberRP: carrier check failed', error); finish(false); }
      }
      try { d.wrapper(actor, 1); poll(); }
      catch (error) { d.log?.('CyberRP: carrier unavailable', error); finish(false); }
    });
    state.ready = task;
    void task.then(ok => { if (!ok && state.ready === task) delete state.ready; });
    return task;
  }
  function cancelRamp(state: Layer) {
    for (const timer of state.ramp) clearTimeout(timer);
    state.ramp.length = 0;
  }
  function fade(actor: A, to: number, ms: number, feature: Feature = 'cyberrp_upper') {
    const state = layer(actor, feature);
    cancelRamp(state);
    const from = state.weight;
    for (let i = 1; i <= 6; i++) {
      state.ramp.push(setTimeout(() => {
        state.weight = from + (to - from) * i / 6;
        try { d.feature(actor, state.weight, state.source, feature); }
        catch (error) { cancelRamp(state); d.log?.('CyberRP: layer fade failed', error); }
      }, ms * i / 6));
    }
  }
  function play(actor: A, clip: UpperClip, weightMs?: number) {
    const feature = upperClips[clip].layer;
    const state = layer(actor, feature);
    cancelRamp(state);
    state.bank ^= 1;
    state.source = upperClips[clip].index + state.bank * bankSize(feature);
    d.feature(actor, state.weight, state.source, feature);
    if (weightMs !== undefined) fade(actor, 1, weightMs, feature);
  }
  function stop(actor: A, feature: Feature = 'cyberrp_upper') {
    if (feature === 'cyberrp_upper') carriers.get(actor)?.cancel?.();
    const state = layers[feature].get(actor);
    if (!state) return;
    cancelRamp(state);
    state.weight = 0;
    try { d.feature(actor, 0, state.source, feature); }
    catch (error) { d.log?.('CyberRP: layer reset failed', error); }
  }
  function reset(actor: A) {
    stop(actor);
    stop(actor, 'cyberrp_body');
    stop(actor, 'cyberrp_arms');
    layers.cyberrp_arms.delete(actor);
    carriers.delete(actor);
    layers.cyberrp_upper.delete(actor);
    layers.cyberrp_body.delete(actor);
  }
  return { warm, play, fade, stop, reset };
}
