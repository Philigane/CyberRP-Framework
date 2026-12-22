import type { MpClient } from '@cybermp/client-types';
import { vehicleCameraPerspective } from '@cybermp/client-types/enums';

type Log = (message: string, error?: unknown) => void;

let readFailureLogged = false;

/** True while the vehicle V drives or rides shows its third person camera (UI_ActiveVehicleData.IsTPPCameraOn). */
export function readVehicleThirdPerson(mp: MpClient, log: Log): boolean {
  try {
    const player = mp.game.GetPlayerObject();
    if (!player || !mp.game.GetMountedVehicle(player)) return false;
    const def = mp.game.GetAllBlackboardDefs().UI_ActiveVehicleData;
    const board = mp.game.ScriptGameInstance.GetBlackboardSystem().Get(def);
    return board?.GetBool(def.IsTPPCameraOn) === true;
  } catch (error) {
    // polled every 250 ms while the map is open: log the failure once
    if (!readFailureLogged) log('CyberRP: [holo-map] reading the vehicle camera failed', error);
    readFailureLogged = true;
    return false;
  }
}

/** Asks for the first person vehicle camera: the event is queued on the player, as CyberMP's core does (the vehicle ignores it). */
export function requestVehicleFirstPerson(mp: MpClient, log: Log): void {
  try {
    const player = mp.game.GetPlayerObject();
    if (!player || !mp.game.GetMountedVehicle(player)) {
      log('CyberRP: [holo-map] vehicle first person skipped: no mounted vehicle');
      return;
    }
    const event = new mp.game.vehicleRequestCameraPerspectiveEvent();
    event.cameraPerspective = vehicleCameraPerspective.FPP;
    player.QueueEvent(event);
    log('CyberRP: [holo-map] vehicle camera: first person requested');
  } catch (error) {
    log('CyberRP: [holo-map] vehicle first person request failed', error);
  }
}
