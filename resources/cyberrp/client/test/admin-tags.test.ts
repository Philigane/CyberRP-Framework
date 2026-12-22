import { expect, it, vi } from 'vitest';
import { createAdminTags } from '../src/admin-tags';

const native = vi.hoisted(() => ({ project: vi.fn(() => ({ x: 0, y: 0.4 })) }));
vi.mock('../src/mp', () => ({
  mp: {
    game: {
      GetPlayer: () => ({ GetWorldPosition: () => ({ x: 1, y: 2, z: 3 }) }),
      ScriptGameInstance: { GetCameraSystem: () => ({
        GetActiveCameraForward: () => ({ x: 0, y: 1, z: 0 }),
        ProjectPoint: native.project,
      }) },
      Vector4: class {},
    },
    network: { getLocalPlayerId: () => 21, getStreamedPlayers: () => [] },
  },
}));

it('includes the local V even on an empty server and shows the ID when the head is offscreen', async () => {
  vi.useFakeTimers();
  const render = vi.fn();
  const tags = createAdminTags(async () => [], render, vi.fn());
  try {
    await tags.set({ enabled: true, distance: 500 });
    await vi.advanceTimersByTimeAsync(40);
    expect(render).toHaveBeenLastCalledWith([{ id: 21, x: 50, y: 30 }]);
    native.project.mockReturnValue({ x: 0, y: 1.5 });
    await vi.advanceTimersByTimeAsync(40);
    expect(render).toHaveBeenLastCalledWith([{ id: 21, x: 50, y: 10 }]);
    tags.stop();
    expect(render).toHaveBeenLastCalledWith([]);
  } finally {
    tags.stop();
    vi.useRealTimers();
  }
});
