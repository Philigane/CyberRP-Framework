import { describe, expect, it, vi } from 'vitest';
import { createClientApi } from '../src/api';

function setup() {
  const api = createClientApi();
  const parts = {
    notifier: { notify: vi.fn() },
    help: { show: vi.fn(), hide: vi.fn(), releaseOwner: vi.fn() },
    menus: {
      open: vi.fn(() => ({ update: vi.fn(), close: vi.fn() })),
      input: vi.fn(async () => 'x'),
      confirm: vi.fn(async () => true),
      releaseOwner: vi.fn(),
    },
    keys: {
      register: vi.fn(() => () => {}),
      keyOf: vi.fn(() => 'IK_G'),
      releaseOwner: vi.fn(),
    },
  };
  api.provideUi(parts);
  return { api, parts, handle: api.handle };
}

const hello = {
  id: 'probe:hello',
  label: 'Hello',
  category: 'general',
  defaultKey: 'IK_G',
  onPress: () => {},
};

describe('client handle ui and keys', () => {
  it('is absent until the core provides it (an older core reads as such)', () => {
    const api = createClientApi();
    expect(api.handle.ui).toBeUndefined();
    expect(api.handle.keys).toBeUndefined();
  });

  it('registers an action of its owner in the key registry', () => {
    const { handle, parts } = setup();
    handle.keys?.register('probe', hello);
    expect(parts.keys.register).toHaveBeenCalledWith('probe', hello);
    expect(handle.keys?.keyOf('probe:hello')).toBe('IK_G');
  });

  it('refuses an action id of another owner', () => {
    const { handle, parts } = setup();
    expect(() =>
      handle.keys?.register('probe', { ...hello, id: 'cyberrp:hello' }),
    ).toThrow(/probe:/);
    expect(parts.keys.register).not.toHaveBeenCalled();
  });

  it('hands notifications, helps and menus over with their owner', async () => {
    const { handle, parts } = setup();
    handle.ui?.notify('probe', { text: 'Hi' });
    expect(parts.notifier.notify).toHaveBeenCalledWith('probe', { text: 'Hi' });
    handle.ui?.help.show('probe', 'greet', { key: 'IK_G', text: 'Greet' });
    expect(parts.help.show).toHaveBeenCalledWith('probe', 'greet', {
      key: 'IK_G',
      text: 'Greet',
    });
    handle.ui?.help.hide('probe', 'greet');
    expect(parts.help.hide).toHaveBeenCalledWith('probe', 'greet');
    const def = { title: 'T', items: [] };
    const handlers = { onSelect: vi.fn() };
    handle.ui?.menu.open('probe', def, handlers);
    expect(parts.menus.open).toHaveBeenCalledWith('probe', def, handlers);
    await expect(
      handle.ui?.input('probe', { title: 'T', label: 'L' }),
    ).resolves.toBe('x');
    await expect(
      handle.ui?.confirm('probe', { title: 'T', text: 'Sure' }),
    ).resolves.toBe(true);
  });

  it('releaseOwner removes the helps and the menu of that owner', () => {
    const { handle, parts } = setup();
    handle.ui?.releaseOwner('probe');
    expect(parts.help.releaseOwner).toHaveBeenCalledWith('probe');
    expect(parts.menus.releaseOwner).toHaveBeenCalledWith('probe');
    handle.keys?.releaseOwner('probe');
    expect(parts.keys.releaseOwner).toHaveBeenCalledWith('probe');
  });
});
