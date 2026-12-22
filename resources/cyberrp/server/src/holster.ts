import { holsterReport, type HolsterReport, type HolsterState } from './rpc/holster-schema';

interface HolsterPeers {
  dimension(id: number): number | undefined;
  viewers(): number[];
  publish(viewer: number, state: HolsterState): void;
}

export function createHolsterState(d: HolsterPeers) {
  const active = new Map<number, { report: HolsterReport; dimension: number; signature: string }>();
  function publish(state: HolsterState, dimension: number) {
    for (const viewer of d.viewers()) {
      if (viewer !== state.playerId && d.dimension(viewer) === dimension) d.publish(viewer, state);
    }
  }
  function stop(playerId: number) {
    const previous = active.get(playerId);
    if (!previous) return;
    active.delete(playerId);
    publish({ playerId, report: null }, previous.dimension);
  }
  return {
    stop,
    set(playerId: number, input: HolsterReport) {
      const dimension = d.dimension(playerId);
      const parsed = holsterReport.safeParse(input);
      if (dimension === undefined || !parsed.success) return false;
      const report = parsed.data;
      if (!report.weapons.length) { stop(playerId); return true; }
      const signature = JSON.stringify(report);
      const previous = active.get(playerId);
      if (previous?.dimension !== dimension) stop(playerId);
      if (previous?.dimension !== dimension || previous.signature !== signature) {
        active.set(playerId, { report, dimension, signature });
        publish({ playerId, report }, dimension);
      }
      return true;
    },
    list(viewer: number): HolsterState[] {
      const dimension = d.dimension(viewer);
      if (dimension === undefined) return [];
      const states: HolsterState[] = [];
      for (const [playerId, entry] of active) {
        if (d.dimension(playerId) !== entry.dimension) stop(playerId);
        else if (playerId !== viewer && entry.dimension === dimension) states.push({ playerId, report: entry.report });
      }
      return states;
    },
  };
}
