import type { CyberRPServerApi } from '@cyberrp/sdk/types';
import type { DoorService } from './service';

export function createDoorsSdk(service: DoorService): CyberRPServerApi['doors'] {
  return {
    list: () => service.list().map((d) => ({ ...d, owner: { ...d.owner }, position: { ...d.position } })),
    state: (hash) => service.get(hash)?.state,
    setState: (hash, state) => service.setState(hash, state, null),
  };
}
