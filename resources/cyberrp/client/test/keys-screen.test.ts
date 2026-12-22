import { expect, it, vi } from 'vitest';
import { createKeyRegistry } from '../src/keys/registry';
import { createKeybindsScreen } from '../src/keys/screen';
import { createKeyStorage } from '../src/keys/storage';

function setup() {
  const registry = createKeyRegistry({
    prefs: createKeyStorage({ get: () => '', set: vi.fn(), save: vi.fn() }),
    configDefaults: () => ({}),
    log: vi.fn(),
  });
  let open = false,
    loaded = true,
    current: string | null = null;
  const view = vi.fn(),
    selectEmote = vi.fn(async () => true);
  const screen = createKeybindsScreen({
    registry,
    free: () => true,
    loaded: () => loaded,
    isOpen: () => open,
    show: () => {
      open = true;
    },
    close: () => {
      open = false;
    },
    maxQuickEmotes: () => 10,
    view,
    captured: vi.fn(),
    capturing: vi.fn(),
    currentEmote: () => current,
    selectEmote,
    log: vi.fn(),
  });
  return {
    registry,
    screen,
    view,
    selectEmote,
    playing: (id: string) => {
      current = id;
    },
    drop: () => {
      loaded = false;
      screen.close();
    },
  };
}
it('plays and stops quick emotes through the normal selection path', () => {
  const h = setup();
  h.screen.open();
  expect(h.screen.addEmote({ emote: 'dance', loop: true })).toBe(true);
  const id = 'cyberrp:emote.1';
  h.screen.bind({ id, key: 'IK_J' });
  h.screen.close();
  h.registry.press('IK_J', { allowed: () => true });
  expect(h.selectEmote).toHaveBeenLastCalledWith({
    emote: 'dance',
    loop: true,
  });
  h.registry.release('IK_J');
  h.playing('dance');
  h.registry.press('IK_J', { allowed: () => true });
  expect(h.selectEmote).toHaveBeenLastCalledWith(null);
});
it('caps quick emotes and removes actions as well as preferences', () => {
  const h = setup();
  h.screen.open();
  for (let i = 0; i < 10; i++)
    expect(h.screen.addEmote({ emote: 'dance', loop: false })).toBe(true);
  expect(h.screen.addEmote({ emote: 'dance', loop: false })).toBe(false);
  h.screen.removeEmote({ id: '1' });
  expect(h.registry.list().some((a) => a.id === 'cyberrp:emote.1')).toBe(false);
  expect(h.registry.quickEmotes()).toHaveLength(9);
});
it('shows missing emotes as unavailable and ignores their presses', () => {
  const h = setup();
  h.registry.addQuickEmote('removed-from-catalogue', false);
  h.screen.open();
  expect(h.view.mock.lastCall?.[0].actions[0].unavailable).toBe(true);
  h.screen.bind({ id: 'cyberrp:emote.1', key: 'IK_J' });
  h.screen.close();
  h.registry.press('IK_J', { allowed: () => true });
  expect(h.selectEmote).not.toHaveBeenCalled();
});
it('rejects page requests without an open screen or loaded character', () => {
  const h = setup();
  expect(h.screen.capture({ on: true })).toBe(false);
  h.screen.open();
  h.drop();
  expect(h.screen.addEmote({ emote: 'dance', loop: false })).toBe(false);
  expect(h.screen.reset({})).toBe(false);
});
