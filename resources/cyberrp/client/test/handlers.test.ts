import { describe, expect, it, vi } from 'vitest';
import { buildHandlers, type HandlerDeps } from '../src/handlers';

function fakeDeps() {
  const calls: string[] = [];
  const rec = (name: string) => vi.fn(() => void calls.push(name));
  const deps = {
    screens: {
      showLogin: rec('screens.showLogin'),
      showCharacters: rec('screens.showCharacters'),
      showCreation: rec('screens.showCreation'),
      creationError: rec('screens.creationError'),
      draftRestored: rec('screens.draftRestored'),
      setLocale: rec('screens.setLocale'),
      hide: rec('screens.hide'),
    },
    scene: { activate: rec('scene.activate'), deactivate: rec('scene.deactivate') },
    clientApi: { setPlayer: rec('setPlayer'), clearPlayer: rec('clearPlayer') },
    tokens: { save: rec('tokens.save'), clear: rec('tokens.clear') },
    locales: { save: rec('locales.save') },
    spawn: rec('spawn'),
    teleport: rec('teleport'),
    adminPosition: rec('adminPosition'),
    adminNoclip: rec('adminNoclip'),
    adminNoclipProtection: rec('adminNoclipProtection'),
    adminStealthVisibility: rec('adminStealthVisibility'),
    adminFlightState: rec('adminFlightState'),
    unstuck: rec('unstuck'),
    onCreationShown: rec('onCreationShown'),
  } satisfies HandlerDeps;
  return { deps, calls };
}

describe('client order handlers', () => {
  it('playerLoaded hides the screens, deactivates the scene and sets the player', () => {
    const { deps, calls } = fakeDeps();
    const info = { characterId: 3, name: 'John Doe', locale: 'en' as const };
    buildHandlers(deps).playerLoaded(info);
    expect(calls).toEqual(['screens.hide', 'scene.deactivate', 'setPlayer']);
    expect(deps.clientApi.setPlayer).toHaveBeenCalledWith(info);
  });

  it('spawn hides the screens, deactivates the scene and spawns', () => {
    const { deps, calls } = fakeDeps();
    const position = { x: 1, y: 2, z: 3 };
    buildHandlers(deps).spawn({ position, yaw: 90, bodySex: 'female' });
    expect(calls).toEqual(['screens.hide', 'scene.deactivate', 'spawn']);
    expect(deps.spawn).toHaveBeenCalledWith(position, 90, 'female');
  });

  it('showCreation tells which step was shown', () => {
    const { deps } = fakeDeps();
    buildHandlers(deps).showCreation({ stepId: 'identity', payload: {} });
    expect(deps.onCreationShown).toHaveBeenCalledWith('identity');
  });

  it('a screen order activates the scene first', () => {
    const { deps, calls } = fakeDeps();
    buildHandlers(deps).showLogin({});
    expect(calls).toEqual(['scene.activate', 'screens.showLogin']);
  });
});
