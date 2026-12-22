import { expect, it, vi } from 'vitest';
import { createEyeGlowModel } from './eye-glow-model';
import type { EyeGlowState } from '../../server/src/rpc/eye-glow-schema';
const state: EyeGlowState = { playerId: 1, self: true, color: 'cyan', intensity: 0.33 };
function setup() {
  const puppet = {};
  const events: string[] = [];
  const fx = { resolve: vi.fn<() => object | undefined>(() => puppet),
    spawn: vi.fn(() => { events.push('spawn'); return {}; }),
    kill: vi.fn(() => { events.push('kill'); }), setIntensity: vi.fn(), log: vi.fn() };
  return { fx, events, model: createEyeGlowModel(fx) };
}
it('spawns a pair for a coloured state', () => {
  const { model, fx } = setup(); model.update(state); expect(fx.spawn).toHaveBeenCalledWith({}, 'cyan', 0.33);
});
it('null colour kills the pair', () => {
  const { model, fx } = setup(); model.update(state); model.update({ ...state, color: null }); expect(fx.kill).toHaveBeenCalledTimes(1);
});
it('colour change kills then spawns', () => {
  const { model, events } = setup(); model.update(state); model.update({ ...state, color: 'gold' }); expect(events).toEqual(['spawn', 'kill', 'spawn']);
});
it('intensity change only sets intensity', () => {
  const { model, fx } = setup(); model.update(state); model.update({ ...state, intensity: 1 });
  expect(fx.spawn).toHaveBeenCalledTimes(1); expect(fx.setIntensity).toHaveBeenCalledWith({}, 1);
});
it('applies a pending state once the puppet resolves', () => {
  const { model, fx } = setup(); fx.resolve.mockReturnValueOnce(undefined); model.update(state);
  expect(fx.spawn).not.toHaveBeenCalled(); model.retry(); expect(fx.spawn).toHaveBeenCalledTimes(1);
});
it('stream out kills and retains pending state', () => {
  const { model, fx } = setup(); model.update(state); model.streamOut(1); expect(fx.kill).toHaveBeenCalledTimes(1);
  model.retry(); expect(fx.spawn).toHaveBeenCalledTimes(2);
});
it('reset kills all and localOn follows the self state', () => {
  const { model, fx } = setup(); model.update(state); model.update({ ...state, playerId: 2, self: false });
  expect(model.localOn()).toBe(true); model.reset(); expect(fx.kill).toHaveBeenCalledTimes(2); expect(model.localOn()).toBe(false);
  model.retry(); expect(fx.spawn).toHaveBeenCalledTimes(2);
});
it('throwing spawn is logged and stays pending', () => {
  const { model, fx } = setup(); fx.spawn.mockImplementationOnce(() => { throw new Error('not ready'); });
  model.update(state); expect(fx.log).toHaveBeenCalled(); model.retry(); expect(fx.spawn).toHaveBeenCalledTimes(2);
});
it('vanished or replaced puppets kill the old pair', () => {
  const { model, fx } = setup(); model.update(state); fx.resolve.mockReturnValueOnce(undefined); model.retry();
  expect(fx.kill).toHaveBeenCalledTimes(1); model.retry(); expect(fx.spawn).toHaveBeenCalledTimes(2);
  fx.resolve.mockReturnValue({}); model.retry(); expect(fx.kill).toHaveBeenCalledTimes(2);
});
