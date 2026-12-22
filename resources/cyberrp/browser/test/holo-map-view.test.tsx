// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HoloMapData } from '../src/components/holo-map/data';

// three.js cannot render in jsdom: the scene is replaced as a whole
const scene = vi.hoisted(() => ({
  attach: vi.fn(),
  detach: vi.fn(),
  focus: vi.fn(),
  setPose: vi.fn(),
  setPins: vi.fn(),
  setDestination: vi.fn(),
  setLocale: vi.fn(),
  pick: vi.fn(() => ({ x: 10, y: 20, z: 30 })),
  destinationDistance: vi.fn(() => Number.POSITIVE_INFINITY),
  pinAt: vi.fn((): unknown => null),
}));
vi.mock('../src/components/holo-map/scene', () => ({ createHoloScene: vi.fn(() => scene) }));

const load = vi.hoisted(() => vi.fn<() => Promise<HoloMapData>>());
vi.mock('../src/components/holo-map/data', () => ({ loadHoloMapData: load }));

const calls = vi.hoisted(() => ({
  close: vi.fn(),
  ctrl: vi.fn(),
  setDestination: vi.fn(),
  clearDestination: vi.fn(),
}));
vi.mock('../src/rpc/client', () => ({
  client: {
    holoMap: Object.fromEntries(Object.entries(calls).map(([name, trigger]) => [name, { trigger }])),
  },
}));

const { HoloMap } = await import('../src/components/holo-map/holo-map');
const { ui } = await import('../src/store/ui');

const square = (x0: number, y0: number, x1: number, y1: number): [number, number][] =>
  [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

const data = {
  manifest: {},
  cubes: new Float32Array(0),
  meshes: {},
  districts: [
    { id: 'watson', parent: null, name: { fr: 'Watson', en: 'Watson' }, points: square(0, 0, 1000, 1000) },
    { id: 'kabuki', parent: 'watson', name: { fr: 'Kabuki', en: 'Kabuki' }, points: square(0, 0, 100, 100) },
  ],
} as unknown as HoloMapData;

async function open() {
  load.mockResolvedValue(data);
  const view = render(<HoloMap />);
  await act(async () => {});
  return view.container.querySelector('[data-holo-map-surface]') as HTMLElement;
}

function click(surface: HTMLElement, button: 0 | 2, moveBy = 0) {
  fireEvent.mouseDown(surface, { button, clientX: 100, clientY: 100 });
  fireEvent.mouseUp(surface, { button, clientX: 100 + moveBy, clientY: 100 });
}

beforeEach(() => {
  ui.locale = 'fr';
  ui.holoMap = { pose: null, pins: [], destination: null, inputMode: 'screen' };
  for (const fn of Object.values(calls)) fn.mockClear();
  scene.focus.mockClear();
  scene.destinationDistance.mockReturnValue(Number.POSITIVE_INFINITY);
  scene.pinAt.mockReturnValue(null);
  scene.pick.mockClear();
});
afterEach(cleanup);

describe('holo map view', () => {
  it('shows the loading text until the map data is loaded', async () => {
    let resolve!: (value: HoloMapData) => void;
    load.mockReturnValue(new Promise((r) => { resolve = r; }));
    render(<HoloMap />);
    expect(screen.getByText('Chargement de la carte…')).toBeTruthy();
    await act(async () => resolve(data));
    expect(screen.queryByText('Chargement de la carte…')).toBeNull();
    expect(scene.attach).toHaveBeenCalled();
  });

  it('holo map shows the error state when a file fails', async () => {
    load.mockRejectedValue(new Error('404'));
    render(<HoloMap />);
    expect(await screen.findByText('La carte n’a pas pu être chargée.')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(calls.close).toHaveBeenCalledTimes(1);
  });

  it('closes on Escape and M, hands the input to the game on Control', async () => {
    await open();
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.keyDown(window, { key: 'm' });
    fireEvent.keyDown(window, { key: 'Control' });
    expect(calls.close).toHaveBeenCalledTimes(2);
    expect(calls.ctrl).toHaveBeenCalledTimes(1);
  });

  it('sends the picked point at once with no destination or our own', async () => {
    const surface = await open();
    click(surface, 0);
    expect(calls.setDestination).toHaveBeenCalledExactlyOnceWith({ x: 10, y: 20, z: 30 });
    await act(async () => { ui.holoMap.destination = { x: 1, y: 2, z: 3, mine: true, state: 'active' }; });
    click(surface, 0);
    expect(calls.setDestination).toHaveBeenCalledTimes(2);
  });

  it('a drag is not a destination click', async () => {
    const surface = await open();
    click(surface, 0, 12);
    expect(calls.setDestination).not.toHaveBeenCalled();
  });

  it('asks before replacing a foreign destination', async () => {
    ui.holoMap.destination = { x: 1, y: 2, z: 3, mine: false, state: 'active' };
    const surface = await open();
    click(surface, 0);
    expect(screen.getByText('Remplacer la destination actuelle ?')).toBeTruthy();
    expect(calls.setDestination).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Non'));
    expect(screen.queryByText('Remplacer la destination actuelle ?')).toBeNull();
    expect(calls.setDestination).not.toHaveBeenCalled();
    click(surface, 0);
    fireEvent.click(screen.getByText('Oui'));
    expect(calls.setDestination).toHaveBeenCalledExactlyOnceWith({ x: 10, y: 20, z: 30 });
    expect(screen.queryByText('Remplacer la destination actuelle ?')).toBeNull();
  });

  it('right click clears our destination near the cursor, never a foreign one', async () => {
    ui.holoMap.destination = { x: 1, y: 2, z: 3, mine: true, state: 'active' };
    const surface = await open();
    scene.destinationDistance.mockReturnValue(30);
    click(surface, 2);
    expect(calls.clearDestination).not.toHaveBeenCalled();
    scene.destinationDistance.mockReturnValue(10);
    click(surface, 2);
    expect(calls.clearDestination).toHaveBeenCalledTimes(1);
    await act(async () => { ui.holoMap.destination = { x: 1, y: 2, z: 3, mine: false, state: 'active' }; });
    click(surface, 2);
    expect(calls.clearDestination).toHaveBeenCalledTimes(1);
  });

  it('the bottom bar shows the sub-district name for a pose inside it', async () => {
    ui.holoMap.pose = { x: 50, y: 50, z: 0, yaw: 0 };
    await open();
    expect(screen.getByText('Kabuki')).toBeTruthy();
    await act(async () => { ui.holoMap.pose = { x: 500, y: 500, z: 0, yaw: 0 }; });
    expect(screen.getByText('Watson')).toBeTruthy();
    await act(async () => { ui.holoMap.pose = { x: 5000, y: 5000, z: 0, yaw: 0 }; });
    expect(screen.getByText('Zone inconnue')).toBeTruthy();
  });

  it('a reopened map focuses on the fresh pose, with the mouse back on the map', async () => {
    ui.holoMap.pose = { x: 1, y: 2, z: 3, yaw: 0 };
    ui.holoMap.inputMode = 'game';
    const first = await open();
    expect(scene.focus).toHaveBeenLastCalledWith({ x: 1, y: 2, z: 3, yaw: 0 });
    cleanup();
    expect(first.isConnected).toBe(false);
    scene.focus.mockClear();
    const surface = await open();
    expect(scene.focus).not.toHaveBeenCalled();
    expect(surface.style.pointerEvents).toBe('auto');
    await act(async () => { ui.holoMap.pose = { x: 40, y: 50, z: 60, yaw: 90 }; });
    expect(scene.focus).toHaveBeenCalledExactlyOnceWith({ x: 40, y: 50, z: 60, yaw: 90 });
  });

  it('ignores repeated close keys', async () => {
    await open();
    fireEvent.keyDown(window, { key: 'm', repeat: true });
    fireEvent.keyDown(window, { key: 'Escape', repeat: true });
    expect(calls.close).not.toHaveBeenCalled();
  });

  it('Escape dismisses the replace confirmation before closing the map', async () => {
    ui.holoMap.destination = { x: 1, y: 2, z: 3, mine: false, state: 'active' };
    const surface = await open();
    click(surface, 0);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByText('Remplacer la destination actuelle ?')).toBeNull();
    expect(calls.close).not.toHaveBeenCalled();
    expect(calls.setDestination).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(calls.close).toHaveBeenCalledTimes(1);
  });

  it('lets the mouse through to the game in game input mode', async () => {
    ui.holoMap.inputMode = 'game';
    const surface = await open();
    expect(surface.style.pointerEvents).toBe('none');
  });

  it('sets the destination exactly at the pin under the click', async () => {
    scene.pinAt.mockReturnValue({ id: 'b', x: 7, y: 8, z: 9, kind: 'bar' });
    const surface = await open();
    click(surface, 0);
    expect(calls.setDestination).toHaveBeenCalledExactlyOnceWith({ x: 7, y: 8, z: 9 });
    expect(scene.pick).not.toHaveBeenCalled();
  });

  it('still confirms before replacing a foreign destination when a pin is clicked', async () => {
    ui.holoMap.destination = { x: 1, y: 2, z: 3, mine: false, state: 'active' };
    scene.pinAt.mockReturnValue({ id: 'b', x: 7, y: 8, z: 9, kind: 'bar' });
    const surface = await open();
    click(surface, 0);
    expect(calls.setDestination).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Oui'));
    expect(calls.setDestination).toHaveBeenCalledExactlyOnceWith({ x: 7, y: 8, z: 9 });
  });

  describe('hover tooltip', () => {
    const hover = (surface: HTMLElement) => fireEvent.mouseMove(surface, { clientX: 50, clientY: 60 });

    it('names the pin by its place name with the distance from V', async () => {
      ui.holoMap.pose = { x: 0, y: 0, z: 0, yaw: 0 };
      scene.pinAt.mockReturnValue({ id: 'b', x: 300, y: 400, z: 0, kind: 'bar', label: { fr: 'Le Comptoir', en: 'The Counter' } });
      const surface = await open();
      hover(surface);
      expect(screen.getByRole('tooltip').textContent).toBe('Le Comptoir500 m');
    });

    it('falls back to the kind name, in kilometres from 1000 m, and drops the distance without a pose', async () => {
      scene.pinAt.mockReturnValue({ id: 'a', x: 3000, y: 0, z: 0, kind: 'atm' });
      const surface = await open();
      hover(surface);
      expect(screen.getByRole('tooltip').textContent).toBe('Distributeur');
      await act(async () => { ui.holoMap.pose = { x: 0, y: 0, z: 0, yaw: 0 }; });
      hover(surface);
      expect(screen.getByRole('tooltip').textContent).toBe('Distributeur3.0 km');
    });

    it('shows the destination and hides the tooltip off any target', async () => {
      ui.holoMap.pose = { x: 0, y: 0, z: 0, yaw: 0 };
      ui.holoMap.destination = { x: 0, y: 120, z: 0, mine: true, state: 'active' };
      scene.destinationDistance.mockReturnValue(5);
      const surface = await open();
      hover(surface);
      expect(screen.getByRole('tooltip').textContent).toBe('Votre destination120 m');
      scene.destinationDistance.mockReturnValue(Number.POSITIVE_INFINITY);
      hover(surface);
      expect(screen.queryByRole('tooltip')).toBeNull();
    });
  });
});
