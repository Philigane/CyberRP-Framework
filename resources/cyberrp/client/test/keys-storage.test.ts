import { describe, expect, it, vi } from 'vitest';
import { createKeyStorage } from '../src/keys/storage';

describe('key storage', () => {
  it.each(['{bad', '{"version":2}', 'null'])('recovers from %s', (raw) => {
    expect(
      createKeyStorage({ get: () => raw, set: vi.fn(), save: vi.fn() }).load(),
    ).toEqual({ version: 1, bindings: {}, emotes: [] });
  });
  it('filters invalid bindings and emotes, preserves missing action choices', () => {
    const raw = JSON.stringify({
      version: 1,
      bindings: {
        gone: 'IK_J',
        bad: 'IK_Escape',
        unknown: 'IK_Bogus',
        none: null,
      },
      emotes: [{ id: 'one', emote: 'dance', loop: false }, {}],
    });
    expect(
      createKeyStorage({ get: () => raw, set: vi.fn(), save: vi.fn() }).load(),
    ).toEqual({
      version: 1,
      bindings: { gone: 'IK_J', none: null },
      emotes: [{ id: 'one', emote: 'dance', loop: false }],
    });
  });
  it('drops saved quick emotes whose id no longer exists', () => {
    const raw = JSON.stringify({
      version: 1,
      bindings: {},
      emotes: [
        { id: 'r', emote: 'reload', loop: false },
        { id: 's', emote: 'surprise', loop: false },
        { id: 'd', emote: 'dance', loop: true },
      ],
    });
    expect(
      createKeyStorage({ get: () => raw, set: vi.fn(), save: vi.fn() }).load().emotes,
    ).toEqual([{ id: 'd', emote: 'dance', loop: true }]);
  });
  it('saves JSON and flushes local storage', () => {
    const store = { get: () => '', set: vi.fn(), save: vi.fn() };
    const storage = createKeyStorage(store);
    storage.save(storage.load());
    expect(store.set).toHaveBeenCalledWith(
      'cyberrp:keys',
      JSON.stringify({ version: 1, bindings: {}, emotes: [] }),
    );
    expect(store.save).toHaveBeenCalledOnce();
  });
});
