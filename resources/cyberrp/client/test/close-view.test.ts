import { describe, expect, it, vi } from 'vitest';
import { createCloseViewWatch } from '../src/money/close-view';

function setup() {
  const state = { camera: { x: 0, y: -1.5, z: 1.7 } as { x: number; y: number; z: number } | undefined, player: { x: 0, y: -1.2, z: 0 }, terminals: [{ x: 0, y: 0, z: 1 }] };
  const show = vi.fn();
  const w = createCloseViewWatch({ camera: () => state.camera, player: () => state.player, terminals: () => state.terminals, show, log: vi.fn() });
  return { state, show, w };
}

describe('close view watch', () => {
  it('shows the hint only while the camera is close to a nearby terminal', () => {
    const t = setup();
    t.w.tick();
    expect(t.show).not.toHaveBeenCalled();
    t.state.camera = { x: 0, y: -0.5, z: 1.1 };
    t.w.tick(); t.w.tick();
    expect(t.show.mock.calls).toEqual([[true]]);
    t.state.camera = { x: 0, y: -1.5, z: 1.7 };
    t.w.tick();
    expect(t.show).toHaveBeenLastCalledWith(false);
  });
  it('hides it when no terminal is near or the camera is unreadable', () => {
    const t = setup();
    t.state.camera = { x: 0, y: -0.5, z: 1.1 };
    t.w.tick();
    t.state.terminals = [{ x: 50, y: 0, z: 1 }];
    t.w.tick();
    expect(t.show).toHaveBeenLastCalledWith(false);
  });
});
