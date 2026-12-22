import { expect, it, vi } from 'vitest';
import { registerRestore } from '../src/restore';
import { makeView } from './fixtures';

function setup() {
  const handlers = new Map<string, (arg: unknown) => void>();
  const player = {
    id: 3,
    character: { id: 42 },
    locale: 'fr',
    ext: { appearance: { sex: 'male', options: [], look: {} } },
  };
  const view = makeView();
  const stop = registerRestore(
    {
      on: (event: string, handler: (arg: unknown) => void) => {
        handlers.set(event, handler);
        return () => handlers.delete(event);
      },
      players: { get: (id: number) => (id === 3 ? player : undefined) },
    } as never,
    view,
    vi.fn(),
  );
  return { view, stop, handlers, player };
}
it('restores the same saved look on load and confirmed respawn', () => {
  const { view, handlers, player, stop } = setup();
  handlers.get('playerLoaded')!(player);
  handlers.get('playerRespawned')!({ playerId: 3, characterId: 42 });
  expect(view.restore).toHaveBeenCalledTimes(2);
  expect(vi.mocked(view.restore).mock.calls[1]).toEqual(vi.mocked(view.restore).mock.calls[0]);
  stop();
  expect(handlers.size).toBe(0);
});
it('ignores a disconnected player or changed character', () => {
  const { view, handlers } = setup();
  handlers.get('playerRespawned')!({ playerId: 3, characterId: 41 });
  handlers.get('playerRespawned')!({ playerId: 4, characterId: 42 });
  expect(view.restore).not.toHaveBeenCalled();
});
