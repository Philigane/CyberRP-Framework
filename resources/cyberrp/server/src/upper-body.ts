import type { UpperBodyUpdate } from './rpc/interaction-schema';

export function createUpperBodyRelay(d: {
  enabled?(): boolean;
  dimension(id: number): number | undefined;
  viewers(): number[];
  now(): number;
  publish(viewer: number, event: UpperBodyUpdate): void;
}) {
  function broadcast(event: UpperBodyUpdate, dimension: number) {
    for (const id of d.viewers()) {
      if (id !== event.playerId && d.dimension(id) === dimension) d.publish(id, event);
    }
  }
  return {
    play(playerId: number, kind: UpperBodyUpdate['kind'], claimOutfit?: (id: number, time: number) => boolean) {
      const dimension = d.dimension(playerId);
      if (dimension === undefined) return false;
      const startedAt = d.now();
      if (kind === 'outfit' ? !claimOutfit?.(playerId, startedAt) : d.enabled?.() === false) return false;
      broadcast({ playerId, kind, startedAt }, dimension);
      return true;
    },
    stopOutfit(playerId: number, startedAt: number) {
      const dimension = d.dimension(playerId);
      if (dimension !== undefined) broadcast({ playerId, kind: 'outfit', startedAt, stopped: true }, dimension);
    },
  };
}
