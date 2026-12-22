import { harness as jobsHarness } from '../jobs/harness';
import { makeConfig } from '../session/harness';
import { createVehicleService } from '../../src/vehicles/service';
export const pose = { x: 0, y: 0, z: 1, yaw: 0, dimension: 0 };
export async function harness() {
  const h = await jobsHarness();
  const config = makeConfig().vehicles;
  const vehicles = createVehicleService({ db: h.db, queue: h.money.writeQueue, jobs: h.jobs,
    inventory: h.service, players: h.players, config, now: () => 1000, log: h.log });
  await vehicles.load();
  const give = () => vehicles.give({ owner: { kind: 'character', id: 1 }, model: 'car', appearance: '', pose });
  return { ...h, vehicles, give, vehicleConfig: config };
}
