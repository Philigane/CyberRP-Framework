import { describe, expect, it, vi } from 'vitest';
import type { MpClient } from '@cybermp/client-types';
import { vehicleCameraPerspective } from '@cybermp/client-types/enums';
import { requestVehicleFirstPerson } from '../src/holo-map/vehicle-camera';

function setup(mounted: boolean) {
  const queued: unknown[] = [];
  const vehicleQueued: unknown[] = [];
  class Evt { cameraPerspective = -1; }
  const vehicle = { QueueEvent: (e: unknown) => { vehicleQueued.push(e); } };
  const player = { QueueEvent: (e: unknown) => { queued.push(e); } };
  const mp = {
    game: {
      GetPlayerObject: () => player,
      GetMountedVehicle: () => (mounted ? vehicle : undefined),
      vehicleRequestCameraPerspectiveEvent: Evt,
    },
  } as unknown as MpClient;
  return { mp, queued, vehicleQueued };
}

describe('requestVehicleFirstPerson', () => {
  it('queues the first person request on the player, not on the vehicle', () => {
    const { mp, queued, vehicleQueued } = setup(true);
    const log = vi.fn();
    requestVehicleFirstPerson(mp, log);
    expect(queued).toHaveLength(1);
    expect((queued[0] as { cameraPerspective: number }).cameraPerspective).toBe(vehicleCameraPerspective.FPP);
    expect(vehicleQueued).toHaveLength(0);
    expect(log).toHaveBeenCalledWith('CyberRP: [holo-map] vehicle camera: first person requested');
  });

  it('skips without a mounted vehicle', () => {
    const { mp, queued } = setup(false);
    const log = vi.fn();
    requestVehicleFirstPerson(mp, log);
    expect(queued).toHaveLength(0);
    expect(log).toHaveBeenCalledWith('CyberRP: [holo-map] vehicle first person skipped: no mounted vehicle');
  });
});
