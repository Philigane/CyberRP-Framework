import { expect, it } from 'vitest';
import { createGuard } from '../src/keys/guard';
import type { ActionView } from '../src/keys/registry';
import { createKeyRegistry } from '../src/keys/registry';
import { createKeyStorage } from '../src/keys/storage';

const action: ActionView = {
  id: 'cyberrp:admin.menu',
  owner: 'cyberrp',
  label: 'Admin',
  category: 'admin',
  key: 'IK_F9',
  defaultKey: 'IK_F7',
  toggles: 'adminMenu',
};
it('opens and closes with the rebound key while ignoring the old key and text entry', () => {
  const { state, guard } = setup();
  const registry = createKeyRegistry({
    prefs: createKeyStorage({ get: () => '', set: () => {}, save: () => {} }),
    configDefaults: () => ({}),
    log: () => {},
  });
  registry.register('cyberrp', {
    ...action,
    onPress: () => {
      state.view.adminMenu = !state.view.adminMenu;
    },
  });
  registry.bind(action.id, 'IK_F9');
  registry.press('IK_F7', guard);
  expect(state.view.adminMenu).toBeUndefined();
  registry.press('IK_F9', guard);
  expect(state.view.adminMenu).toBe(true);
  registry.release('IK_F9');
  registry.press('IK_F9', guard);
  expect(state.view.adminMenu).toBe(false);
  registry.release('IK_F9');
  state.focus = true;
  registry.press('IK_F9', guard);
  expect(state.view.adminMenu).toBe(false);
});
function setup() {
  const state = {
    character: true,
    loading: false,
    route: '/',
    view: {} as Record<string, unknown>,
    menu: false,
    capture: false,
    focus: false,
  };
  const guard = createGuard({
    characterLoaded: () => state.character,
    loading: () => state.loading,
    route: () => state.route,
    view: () => state.view,
    gameMenuOpen: () => state.menu,
    capturing: () => state.capture,
    textFocus: () => state.focus,
  });
  return { state, guard };
}
it('allows gameplay and only the matching sole screen toggle', () => {
  const { state, guard } = setup();
  expect(guard.allowed(action)).toBe(true);
  state.view = { adminMenu: true };
  expect(guard.allowed(action)).toBe(true);
  state.view.inventoryMenu = true;
  expect(guard.allowed(action)).toBe(false);
});
it.each([
  'inventoryMenu',
  'holoMap',
  'emoteMenu',
  'jobs',
  'trunk',
  'uiMenu',
  'keybinds',
])('blocks %s', (screen) => {
  const { state, guard } = setup();
  state.view[screen] = true;
  expect(guard.allowed(action)).toBe(false);
});
it.each([
  'loading',
  'menu',
  'capture',
  'focus',
] as const)('blocks %s even for a toggle', (flag) => {
  const { state, guard } = setup();
  state[flag] = true;
  state.view.adminMenu = true;
  expect(guard.allowed(action)).toBe(false);
});
it('blocks lost characters and other routes', () => {
  const { state, guard } = setup();
  state.character = false;
  expect(guard.allowed(action)).toBe(false);
  state.character = true;
  state.route = '/characters';
  expect(guard.allowed(action)).toBe(false);
});
