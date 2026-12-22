import type { CyberRPServerApi } from '@cyberrp/sdk/types';
import type { DeathService } from './service';

export function createDeathSdk(s: DeathService): CyberRPServerApi['death'] {
  return { isDown: s.isDown, revive: s.revive, respawnAtHospital: s.respawnAtHospital };
}
