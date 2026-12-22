import type { EyeGlowColor } from '../../shared/eye-glow';
import type { EyeGlowState } from '../../server/src/rpc/eye-glow-schema';
export function createEyeGlowModel<Puppet, Pair>(fx: {
  resolve(state: EyeGlowState): Puppet | undefined;
  spawn(puppet: Puppet, color: EyeGlowColor, intensity: number): Pair;
  setIntensity(pair: Pair, x: number): void;
  kill(pair: Pair): void;
  log?(error: unknown): void;
}) {
  const states = new Map<number, EyeGlowState>();
  const live = new Map<number, { puppet: Puppet; pair: Pair; color: EyeGlowColor; intensity: number }>();
  function kill(id: number) {
    const old = live.get(id); live.delete(id);
    if (old) { try { fx.kill(old.pair); } catch (error) { fx.log?.(error); } }
  }
  function apply(id: number) {
    try {
      const state = states.get(id);
      if (!state?.color) { kill(id); return; }
      const puppet = fx.resolve(state);
      let old = live.get(id);
      if (old && (old.puppet !== puppet || old.color !== state.color)) { kill(id); old = undefined; }
      if (puppet === undefined) return;
      if (!old) {
        const pair = fx.spawn(puppet, state.color, state.intensity);
        live.set(id, { puppet, pair, color: state.color, intensity: state.intensity });
      } else if (old.intensity !== state.intensity) {
        fx.setIntensity(old.pair, state.intensity); old.intensity = state.intensity;
      }
    } catch (error) { fx.log?.(error); }
  }
  return {
    update(state: EyeGlowState) {
      if (state.color) states.set(state.playerId, state); else states.delete(state.playerId);
      apply(state.playerId);
    },
    retry() { for (const id of states.keys()) apply(id); },
    streamOut: kill,
    reset() { states.clear(); for (const id of [...live.keys()]) kill(id); },
    localOn: () => [...states.values()].some(state => state.self && state.color !== null),
  };
}
