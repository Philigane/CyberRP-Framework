import { describe, expect, it, vi } from 'vitest';
import type { HoloMapSettings } from '../../shared/holo-map';
import { createClientApi } from '../src/api';
import { createHoloScreen, holoMapDropped, watchHoloScreen, HOLO_WATCH_MS, type HoloScreenDeps } from '../src/holo-map/screen';
import { createScreens, type PageLike } from '../src/screens';

function setup(over: Partial<{ gameplay: boolean; inventory: boolean; itp: boolean; vehicleTpp: boolean; keep: boolean }> = {}) {
  const state = { gameplay: true, inventory: false, itp: false, vehicleTpp: false, keep: false, ...over };
  let t = 1000;
  const calls: string[] = [];
  const settings = (): HoloMapSettings => ({ minimap: true, keepVehicleCamera: state.keep });
  const deps: HoloScreenDeps = {
    inGameplay: () => state.gameplay,
    inventoryOpen: () => state.inventory,
    closeInventory: () => { calls.push('closeInventory'); state.inventory = false; },
    itpActive: () => state.itp,
    vehicleThirdPerson: () => state.vehicleTpp,
    vehicleToFirstPerson: () => { calls.push('vehicleToFirstPerson'); },
    settings,
    show: () => { calls.push('show'); },
    hide: () => { calls.push('hide'); },
    setInput: (mode) => { calls.push('input:' + mode); },
    setOpenFlag: (open) => { calls.push('flag:' + open); },
    sync: { start: () => { calls.push('sync.start'); }, stop: () => { calls.push('sync.stop'); } },
    now: () => t,
  };
  const screen = createHoloScreen(deps);
  return { screen, calls, state, deps, advance: (ms: number) => { t += ms; } };
}

describe('holo map open', () => {
  it('shows the map, raises the flag once and starts the sync', () => {
    const { screen, calls } = setup();
    expect(screen.open()).toBe(true);
    expect(screen.isOpen()).toBe(true);
    expect(calls).toEqual(['show', 'flag:true', 'sync.start']);
  });

  it('is refused out of gameplay', () => {
    const { screen, calls } = setup({ gameplay: false });
    expect(screen.open()).toBe(false);
    expect(screen.isOpen()).toBe(false);
    expect(calls).toEqual([]);
  });

  it('does not open twice', () => {
    const { screen, calls } = setup();
    screen.open();
    calls.length = 0;
    expect(screen.open()).toBe(false);
    expect(calls).toEqual([]);
  });

  it('closes the inventory first', () => {
    const { screen, calls } = setup({ inventory: true });
    screen.open();
    expect(calls[0]).toBe('closeInventory');
    expect(calls).toContain('show');
  });

  it('in third person (ITP) sets the flag before show, so the lock brings V to first person', () => {
    const { screen, calls } = setup({ itp: true });
    screen.open();
    expect(calls).toEqual(['flag:true', 'show', 'sync.start']);
  });

  it('in vehicle third person asks for the first person camera unless keepVehicleCamera', () => {
    const fpp = setup({ vehicleTpp: true });
    fpp.screen.open();
    expect(fpp.calls).toEqual(['vehicleToFirstPerson', 'show', 'flag:true', 'sync.start']);
    const keep = setup({ vehicleTpp: true, keep: true });
    keep.screen.open();
    expect(keep.calls).not.toContain('vehicleToFirstPerson');
    const onFoot = setup();
    onFoot.screen.open();
    expect(onFoot.calls).not.toContain('vehicleToFirstPerson');
  });
});

describe('holo map open failure', () => {
  for (const failing of ['closeInventory', 'vehicleToFirstPerson', 'show', 'sync.start'] as const) {
    it(`a throwing ${failing} leaves the map closed and the flag down`, () => {
      const { screen, calls, deps } = setup({ itp: true, inventory: true, vehicleTpp: true });
      const boom = () => { calls.push(failing); throw new Error(failing + ' failed'); };
      if (failing === 'sync.start') deps.sync.start = boom;
      else deps[failing] = boom;
      expect(() => screen.open()).toThrow(failing + ' failed');
      expect(screen.isOpen()).toBe(false);
      expect(calls.filter(c => c.startsWith('flag:')).at(-1) ?? 'flag:false').toBe('flag:false');
      expect(screen.blocksCrouch()).toBe(false);
      // nothing stuck: the next open works
      deps.closeInventory = () => {};
      deps.vehicleToFirstPerson = () => {};
      deps.show = () => {};
      deps.sync.start = () => {};
      expect(screen.open()).toBe(true);
    });
  }
});

describe('holo map close', () => {
  it('stops the sync, hides and drops the flag', () => {
    const { screen, calls } = setup();
    screen.open();
    calls.length = 0;
    screen.close();
    expect(calls).toEqual(['sync.stop', 'hide', 'flag:false']);
    expect(screen.isOpen()).toBe(false);
  });

  it('does nothing while closed', () => {
    const { screen, calls } = setup();
    screen.close();
    expect(calls).toEqual([]);
  });
});

describe('holo map exclusions while open', () => {
  it('third person entered (ITP) closes the map', () => {
    const { screen } = setup();
    screen.onItpChanged(false);
    screen.open();
    screen.onItpChanged(false);
    expect(screen.isOpen()).toBe(true);
    screen.onItpChanged(true);
    expect(screen.isOpen()).toBe(false);
  });

  it('F4 closes the map', () => {
    const { screen } = setup();
    screen.onF4();
    screen.open();
    screen.onF4();
    expect(screen.isOpen()).toBe(false);
  });

  it('the vehicle third person camera closes the map only when keepVehicleCamera is false', () => {
    const fpp = setup();
    fpp.screen.open();
    fpp.screen.onVehicleCameraChanged(false);
    expect(fpp.screen.isOpen()).toBe(true);
    fpp.screen.onVehicleCameraChanged(true);
    expect(fpp.screen.isOpen()).toBe(false);
    const keep = setup({ keep: true });
    keep.screen.open();
    keep.screen.onVehicleCameraChanged(true);
    expect(keep.screen.isOpen()).toBe(true);
  });

  it('playerDropped closes the map and clears our destination', () => {
    const { screen, calls } = setup();
    const gps = { dispose: vi.fn() };
    screen.open();
    holoMapDropped(screen, gps);
    expect(screen.isOpen()).toBe(false);
    expect(calls).toContain('flag:false');
    expect(gps.dispose).toHaveBeenCalledOnce();
  });
});

describe('holo map CTRL and game keys', () => {
  it('CTRL hands the input to the game and back, crouch blocked in game mode', () => {
    const { screen, calls, advance } = setup();
    screen.open();
    expect(screen.blocksCrouch()).toBe(false);
    screen.ctrl('page');
    expect(calls).toContain('input:game');
    expect(screen.blocksCrouch()).toBe(true);
    advance(300);
    screen.ctrl('game');
    expect(calls[calls.length - 1]).toBe('input:screen');
    expect(screen.blocksCrouch()).toBe(false);
  });

  it('ignores CTRL and keys while closed', () => {
    const { screen, calls } = setup();
    screen.ctrl('page');
    expect(screen.key('m')).toBe(false);
    expect(calls).toEqual([]);
    expect(screen.blocksCrouch()).toBe(false);
  });

  it('M and Escape close in game mode only; Escape swallows the pause menu; M does not reopen at once', () => {
    for (const key of ['escape', 'm'] as const) {
      const { screen, advance } = setup();
      screen.open();
      expect(screen.key(key)).toBe(false);
      expect(screen.isOpen()).toBe(true);
      screen.ctrl('page');
      advance(300);
      expect(screen.key(key)).toBe(true);
      expect(screen.isOpen()).toBe(false);
      expect(screen.blocksCrouch()).toBe(false);
      expect(screen.swallowsPause()).toBe(key === 'escape');
      expect(screen.canOpen()).toBe(false);
      expect(screen.open()).toBe(false);
      advance(600);
      expect(screen.canOpen()).toBe(true);
      expect(screen.open()).toBe(true);
    }
  });

  it('reopens on the screen after a close in game mode', () => {
    const { screen, calls, advance } = setup();
    screen.open();
    screen.ctrl('page');
    screen.close();
    advance(600);
    screen.open();
    expect(screen.blocksCrouch()).toBe(false);
    calls.length = 0;
    screen.ctrl('page');
    expect(calls).toEqual(['input:game']);
  });
});

describe('holo map page reload', () => {
  it('pushes the input mode again and restarts the sync while open', () => {
    const { screen, calls, advance } = setup();
    screen.onPageReady();
    expect(calls).toEqual([]);
    screen.open();
    screen.ctrl('page');
    advance(300);
    calls.length = 0;
    screen.onPageReady();
    expect(calls).toEqual(['input:game', 'sync.stop', 'sync.start']);
  });
});

describe('holo map watch', () => {
  function wired(over: { itp?: boolean; vehicleTpp?: boolean } = {}) {
    const world = { itp: false, vehicleTpp: false, ...over };
    const page: PageLike = {
      navigate: () => {}, setView: () => {}, setAdminFlight: () => {}, setAdminGodmode: () => {},
      setLocale: () => {}, creationError: () => {}, draftRestored: () => {},
    };
    const screens = createScreens({ cef: { setFocus: () => {} } } as never, page);
    const ticks = new Set<() => void>();
    const every = (ms: number, fn: () => void) => {
      expect(ms).toBe(HOLO_WATCH_MS);
      ticks.add(fn);
      return () => { ticks.delete(fn); };
    };
    const flags: boolean[] = [];
    const sync = { running: false, start() { this.running = true; }, stop() { this.running = false; } };
    let stopWatch: (() => void) | undefined;
    const screen = createHoloScreen({
      inGameplay: () => true, inventoryOpen: () => false, closeInventory: () => {},
      itpActive: () => world.itp, vehicleThirdPerson: () => world.vehicleTpp, vehicleToFirstPerson: () => {},
      settings: () => ({ minimap: true, keepVehicleCamera: false }),
      show: () => {
        screens.showHoloMap();
        stopWatch = watchHoloScreen(screen, {
          mapShown: () => screens.state.view.holoMap === true,
          itpActive: () => world.itp, vehicleThirdPerson: () => world.vehicleTpp, every, log: () => {},
        });
      },
      hide: () => { stopWatch?.(); stopWatch = undefined; screens.closeHoloMap(); },
      setInput: () => {}, setOpenFlag: (open) => { flags.push(open); }, sync, now: () => 0,
    });
    const tick = () => { for (const fn of [...ticks]) fn(); };
    return { screen, screens, world, flags, sync, ticks, tick };
  }

  it('closes the map when another screen replaced its view', () => {
    for (const replace of ['hide', 'showLogin', 'showCharacters'] as const) {
      const w = wired();
      w.screen.open();
      w.tick();
      expect(w.screen.isOpen()).toBe(true);
      if (replace === 'showLogin') w.screens.showLogin({});
      else if (replace === 'showCharacters') w.screens.showCharacters({});
      else w.screens.hide();
      w.tick();
      expect(w.screen.isOpen()).toBe(false);
      expect(w.flags).toEqual([true, false]);
      expect(w.sync.running).toBe(false);
      expect(w.ticks.size).toBe(0);
      expect(w.screens.state.route).toBe(replace === 'hide' ? '/' : replace === 'showLogin' ? '/login' : '/characters');
      // M opens it again
      expect(w.screen.open()).toBe(true);
    }
  });

  it('closes on a change to third person only', () => {
    const w = wired({ itp: false });
    w.screen.open();
    w.tick();
    expect(w.screen.isOpen()).toBe(true);
    w.world.itp = true;
    w.tick();
    expect(w.screen.isOpen()).toBe(false);
    const v = wired({ vehicleTpp: true });
    v.screen.open();
    v.tick();
    expect(v.screen.isOpen()).toBe(true);
    v.world.vehicleTpp = false;
    v.tick();
    v.world.vehicleTpp = true;
    v.tick();
    expect(v.screen.isOpen()).toBe(false);
  });
});

describe('holoMap client event', () => {
  it('reaches the listeners of other resources on every open and close', () => {
    const api = createClientApi();
    const seen: boolean[] = [];
    api.handle.on('holoMap', (open) => seen.push(open));
    api.holoMap(true);
    api.holoMap(false);
    expect(seen).toEqual([true, false]);
  });
});
