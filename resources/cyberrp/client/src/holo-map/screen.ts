import type { HoloMapSettings } from '../../../shared/holo-map';
import { createScreenMode } from '../inventory/screen-mode';

export interface HoloScreenDeps {
  inGameplay(): boolean; inventoryOpen(): boolean; closeInventory(): void;
  itpActive(): boolean;                       // meta cyberrp:itpEnabled
  vehicleThirdPerson(): boolean;              // UI_ActiveVehicleData.IsTPPCameraOn
  vehicleToFirstPerson(): void;               // vehicleRequestCameraPerspectiveEvent FPP
  settings(): HoloMapSettings;
  show(): void; hide(): void; setInput(mode: 'screen' | 'game'): void;
  setOpenFlag(open: boolean): void;           // meta + client event
  sync: { start(): void; stop(): void };
  now(): number;
}

/**
 * Opens and closes the holo map and keeps it apart from the inventory and third person:
 * the map is a first person screen. CTRL hands the input to the game as in the inventory.
 */
export function createHoloScreen(deps: HoloScreenDeps) {
  let open = false;
  let flagged = false;

  const setFlag = (value: boolean): void => {
    if (flagged === value) return;
    flagged = value;
    deps.setOpenFlag(value);
  };

  const close = (): void => {
    if (!open) return;
    open = false;
    mode.closed();
    deps.sync.stop();
    deps.hide();
    setFlag(false);
  };

  const mode = createScreenMode({ now: deps.now, setInput: deps.setInput, close });

  return {
    open(): boolean {
      if (open || !deps.inGameplay() || !mode.canOpen()) return false;
      try {
        if (deps.inventoryOpen()) deps.closeInventory();
        // the flag first: the ITP lock sees it and brings V back to first person
        if (deps.itpActive()) setFlag(true);
        if (deps.vehicleThirdPerson() && !deps.settings().keepVehicleCamera) deps.vehicleToFirstPerson();
        open = true;
        mode.opened();
        deps.show();
        setFlag(true);
        deps.sync.start();
        return true;
      } catch (error) {
        // half open: nothing may stay behind, above all not the flag (it locks ITP in first person)
        open = false;
        mode.closed();
        setFlag(false);
        try {
          deps.sync.stop();
          deps.hide();
        } catch { /* the error that counts is the first one */ }
        throw error;
      }
    },
    /** Our destination stays: setting it is the point of the map. */
    close,
    isOpen: (): boolean => open,
    /** The page (re)loaded while the map is open: it gets the input mode, the pose, the pins and the destination again. */
    onPageReady(): void {
      if (!open) return;
      deps.setInput(mode.mode());
      deps.sync.stop();
      deps.sync.start();
    },
    ctrl(source: 'page' | 'game'): void {
      if (open) mode.ctrl(source);
    },
    /** Game-side key; true when swallowed (game mode only: in screen mode the page handles its keys). */
    key(key: 'escape' | 'm'): boolean {
      return open ? mode.key(key) : false;
    },
    onItpChanged(active: boolean): void {
      if (open && active) close();
    },
    onVehicleCameraChanged(thirdPerson: boolean): void {
      if (open && thirdPerson && !deps.settings().keepVehicleCamera) close();
    },
    /** ITP's key: the map closes, the lock keeps V in first person until the flag drops. */
    onF4(): void {
      if (open) close();
    },
    swallowsPause: (): boolean => mode.swallowsPause(),
    canOpen: (): boolean => mode.canOpen(),
    blocksCrouch: (): boolean => open && mode.blocksCrouch(),
  };
}

export type HoloScreen = ReturnType<typeof createHoloScreen>;

export const HOLO_WATCH_MS = 250;

export interface HoloWatchDeps {
  /** The page view is still the holo map (another screen may have replaced it). */
  mapShown(): boolean;
  itpActive(): boolean;
  vehicleThirdPerson(): boolean;
  every(ms: number, fn: () => void): () => void;
  log(message: string): void;
}

/**
 * Watches the open map: a view another screen put in its place (login, characters, gameplay
 * after a core restart) closes it, and so does a change to third person. Changes only, so the
 * camera the map opened from does not close it. Returns the stop.
 */
export function watchHoloScreen(
  screen: Pick<HoloScreen, 'close' | 'onItpChanged' | 'onVehicleCameraChanged'>,
  deps: HoloWatchDeps,
): () => void {
  let itp = deps.itpActive();
  let vehicle = deps.vehicleThirdPerson();
  return deps.every(HOLO_WATCH_MS, () => {
    if (!deps.mapShown()) {
      deps.log('CyberRP: [holo-map] view replaced, closing the map');
      screen.close();
      return;
    }
    const nowItp = deps.itpActive();
    const nowVehicle = deps.vehicleThirdPerson();
    if (nowVehicle !== vehicle) deps.log('CyberRP: [holo-map] vehicle third person=' + nowVehicle);
    const itpChanged = nowItp !== itp;
    const vehicleChanged = nowVehicle !== vehicle;
    itp = nowItp;
    vehicle = nowVehicle;
    if (itpChanged) screen.onItpChanged(nowItp);
    if (vehicleChanged) screen.onVehicleCameraChanged(nowVehicle);
  });
}

/** The character left: the map closes and the destination the map set is removed. */
export function holoMapDropped(screen: Pick<HoloScreen, 'close'>, gps: { dispose(): void }): void {
  screen.close();
  gps.dispose();
}
