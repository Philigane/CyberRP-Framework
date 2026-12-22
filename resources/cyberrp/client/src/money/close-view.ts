type Pos = { x: number; y: number; z: number };

/** Camera closer than this to a terminal screen: the native close view (F held) is on. */
export const CLOSE_VIEW_M = 0.9;
/** Only terminals this close to the player are considered. */
const NEAR_M = 3;
/** Distances are logged when they move by this much, to tune CLOSE_VIEW_M from the logs. */
const LOG_STEP_M = 0.25;

const dist = (a: Pos, b: Pos) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/**
 * The game shows no hint to leave a world computer's close view over our
 * terminal screen: this tells when that view is on, from the camera distance to
 * the nearest terminal, so the page can draw « C Quitter » like a native prompt.
 */
export function createCloseViewWatch(d: {
  camera(): Pos | undefined; player(): Pos | undefined; terminals(): Pos[];
  show(on: boolean): void; log(message: string): void;
}) {
  let shown = false;
  let logged: number | undefined;
  const set = (on: boolean) => { if (on !== shown) { shown = on; d.show(on); } };
  return {
    tick(): void {
      const player = d.player(), camera = d.camera();
      const near = player ? d.terminals().filter(t => dist(t, player) <= NEAR_M) : [];
      if (!camera || !near.length) { logged = undefined; set(false); return; }
      const closest = Math.min(...near.map(t => dist(t, camera)));
      if (logged === undefined || Math.abs(closest - logged) >= LOG_STEP_M) {
        logged = closest;
        d.log(`CyberRP: [jobs] camera ${closest.toFixed(2)} m from the terminal screen`);
      }
      set(closest <= CLOSE_VIEW_M);
    },
    reset: () => set(false),
  };
}
