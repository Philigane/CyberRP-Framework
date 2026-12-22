import { describe, expect, it, vi } from 'vitest';
import { createScreens } from '../src/screens';

function setup() {
  const setFocus = vi.fn();
  const page = {
    navigate: vi.fn(),
    setView: vi.fn(),
    setAdminFlight: vi.fn(),
    setAdminGodmode: vi.fn(),
    setLocale: vi.fn(),
    creationError: vi.fn(),
    draftRestored: vi.fn(),
  };
  const screens = createScreens({ cef: { setFocus } } as never, page);
  return { screens, setFocus, page };
}

describe('creation focus', () => {
  it('takes the focus on a core step', () => {
    const { screens, setFocus } = setup();
    screens.showCreation({ stepId: 'identity', payload: {} });
    expect(setFocus).toHaveBeenLastCalledWith(true, true);
  });

  it('releases the focus on a third-party step, and takes it back after', () => {
    const { screens, setFocus } = setup();
    screens.showCreation({ stepId: 'identity', payload: {} });
    screens.showCreation({ stepId: 'appearance', payload: {} });
    expect(setFocus).toHaveBeenLastCalledWith(false, false);
    screens.showCreation({ stepId: 'description', payload: {} });
    expect(setFocus).toHaveBeenLastCalledWith(true, true);
  });
});

it('the admin overlay takes and releases focus without clearing a different screen', () => {
  const { screens, setFocus, page } = setup();
  screens.onPageReady();
  screens.showAdmin({ noclip: true, invisible: false });
  expect(screens.state.view).toEqual({ adminMenu: true, noclip: true, invisible: false, godmode: false });
  expect(setFocus).toHaveBeenLastCalledWith(true, true);
  screens.setAdminFlight({ noclip: true, invisible: true });
  expect(page.setAdminFlight).toHaveBeenLastCalledWith({ noclip: true, invisible: true });
  screens.setAdminGodmode(true);
  expect(page.setAdminGodmode).toHaveBeenLastCalledWith(true);
  screens.closeAdmin();
  expect(setFocus).toHaveBeenLastCalledWith(false, false);
  screens.showLogin({});
  screens.setAdminFlight({ noclip: false, invisible: false });
  screens.closeAdmin();
  expect(screens.state.route).toBe('/login');
  expect(screens.state.view).toEqual({});
});

describe('inventory input', () => {
  it('hands the input to the game while the inventory stays shown, then takes it back', () => {
    const { screens, setFocus } = setup();
    screens.showInventory();
    setFocus.mockClear();
    screens.setInventoryInput('game');
    expect(setFocus).toHaveBeenCalledTimes(1);
    expect(setFocus).toHaveBeenLastCalledWith(false, false);
    expect(screens.state.view.inventoryMenu).toBe(true);
    screens.setInventoryInput('screen');
    expect(setFocus).toHaveBeenCalledTimes(2);
    expect(setFocus).toHaveBeenLastCalledWith(true, true);
  });

  it('does nothing while the inventory is closed', () => {
    const { screens, setFocus } = setup();
    screens.setInventoryInput('game');
    screens.setInventoryInput('screen');
    expect(setFocus).not.toHaveBeenCalled();
    screens.showInventory();
    screens.closeInventory();
    setFocus.mockClear();
    screens.setInventoryInput('screen');
    expect(setFocus).not.toHaveBeenCalled();
  });

  it('does not repeat the same mode', () => {
    const { screens, setFocus } = setup();
    screens.showInventory();
    setFocus.mockClear();
    screens.setInventoryInput('game');
    screens.setInventoryInput('game');
    expect(setFocus).toHaveBeenCalledTimes(1);
  });

  it('closing from game mode leaves the focus with the game', () => {
    const { screens, setFocus } = setup();
    screens.showInventory();
    screens.setInventoryInput('game');
    setFocus.mockClear();
    screens.closeInventory();
    expect(setFocus).not.toHaveBeenCalled();
    expect(screens.state.view).toEqual({});
  });
});

describe('holo map screen', () => {
  it('pushes the holo map view with the focus, and closes it', () => {
    const { screens, setFocus, page } = setup();
    screens.onPageReady();
    screens.showHoloMap();
    expect(screens.state.route).toBe('/');
    expect(screens.state.view).toEqual({ holoMap: true });
    expect(page.setView).toHaveBeenLastCalledWith({ holoMap: true });
    expect(setFocus).toHaveBeenLastCalledWith(true, true);
    screens.closeHoloMap();
    expect(screens.state.view).toEqual({});
    expect(setFocus).toHaveBeenLastCalledWith(false, false);
  });

  it('hands the input to the game only while the map shows', () => {
    const { screens, setFocus } = setup();
    screens.setHoloMapInput('game');
    expect(setFocus).not.toHaveBeenCalled();
    screens.showHoloMap();
    setFocus.mockClear();
    screens.setHoloMapInput('game');
    expect(setFocus).toHaveBeenLastCalledWith(false, false);
    expect(screens.state.view.holoMap).toBe(true);
    screens.setHoloMapInput('screen');
    expect(setFocus).toHaveBeenLastCalledWith(true, true);
  });

  it('closeHoloMap leaves another screen alone', () => {
    const { screens } = setup();
    screens.showInventory();
    screens.closeHoloMap();
    expect(screens.state.view).toEqual({ inventoryMenu: true });
  });
});

describe('generic menu screen', () => {
  it('shows the menu with the focus and closes only itself', () => {
    const { screens, setFocus } = setup();
    screens.showUiMenu({ token: 1, def: { title: 'x', items: [] } });
    expect(screens.state.view.uiMenu).toEqual({ token: 1, def: { title: 'x', items: [] } });
    expect(setFocus).toHaveBeenLastCalledWith(true, true);
    screens.showTrunk('NC-0000-AA');
    screens.closeUiMenu();
    expect(screens.state.view.trunk).toBe('NC-0000-AA');
    screens.showUiMenu({ token: 2, def: { title: 'x', items: [] } });
    screens.closeUiMenu();
    expect(screens.state.view).toEqual({});
    expect(setFocus).toHaveBeenLastCalledWith(false, false);
  });
});
