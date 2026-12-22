import type { CyberRPServerApi, CyberRPEvents } from '@cyberrp/sdk/types';
import type { Emitter } from '../core/emitter';
import type { NeedsService } from './service';
import type { NeedsSettings } from './schema';
export function createNeedsSdk({ get, set, add }: NeedsService): CyberRPServerApi['needs'] {
  return { get, set, add };
}
export function wireNeeds(
  bus: Emitter<CyberRPEvents>,
  service: Pick<NeedsService, 'loaded' | 'dropped' | 'itemUsed' | 'death'>,
  settings: NeedsSettings,
  send: (id: number, settings: NeedsSettings) => void,
) {
  bus.on('playerLoaded', (p) => service.loaded(p.id));
  bus.on('playerDropped', ({ playerId, characterId }) => service.dropped(playerId, characterId));
  bus.on('inventory:item:used', ({ player, item }) => service.itemUsed(player.id, item));
  bus.on('death', ({ characterId, reason }) => service.death(characterId, reason));
  return (id: number) => send(id, { ...settings });
}
