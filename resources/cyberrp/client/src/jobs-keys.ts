import type { InteractMenuView, ProposalView } from '../../shared/jobs-ui';

type Vec3 = { x: number; y: number; z: number };
export type JobsWindow =
  | { mode: 'interact'; menu: InteractMenuView }
  | { mode: 'prompt'; proposal: ProposalView }
  | { mode: 'panel' };

export interface JobsKeysDeps {
  /** A character is loaded, the page shows the game and no other menu is open. */
  free(): boolean;
  /** The lot 6 window shown, if any. */
  current(): JobsWindow['mode'] | undefined;
  /** Another player stands within reach (cheap local check before asking the server). */
  playerNearby(): boolean;
  look(): { origin: Vec3; forward: Vec3 } | undefined;
  menu(look: { origin: Vec3; forward: Vec3 }): Promise<InteractMenuView | null>;
  show(view: JobsWindow): void;
  close(): void;
  log(message: string, error?: unknown): void;
}

/**
 * F (the native interaction key) opens the face-to-face menu only when the
 * server finds a player in the look cone: otherwise F keeps its native role.
 * The panel key toggles the organisations panel. Proposals that arrive while
 * another menu is open wait until it closes.
 */
export function createJobsKeys(d: JobsKeysDeps) {
  let asking = false;
  let waiting: ProposalView | null = null;

  function interact(): void {
    if (asking || d.current() !== undefined || !d.free() || !d.playerNearby()) return;
    const look = d.look();
    if (!look) return;
    asking = true;
    d.menu(look)
      .then(menu => { if (menu && menu.actions.length && d.free() && d.current() === undefined) d.show({ mode: 'interact', menu }); })
      .catch(error => d.log('CyberRP: [jobs] face-to-face menu failed', error))
      .finally(() => { asking = false; });
  }

  return {
    interact,
    panel(): void {
      if (d.current() === 'panel') { d.close(); return; }
      if (d.current() === undefined && d.free()) d.show({ mode: 'panel' });
    },
    proposal(view: ProposalView | null): void {
      if (view === null) {
        waiting = null;
        if (d.current() === 'prompt') d.close();
        return;
      }
      if (d.current() === 'prompt' || (d.current() === undefined && d.free())) d.show({ mode: 'prompt', proposal: view });
      else waiting = view;
    },
    /** Called often: shows a waiting proposal once nothing else is open. */
    poll(now: number): void {
      if (!waiting) return;
      if (waiting.expiresAt <= now) { waiting = null; return; }
      if (d.current() === undefined && d.free()) { const view = waiting; waiting = null; d.show({ mode: 'prompt', proposal: view }); }
    },
    reset(): void { waiting = null; },
  };
}
export type JobsKeys = ReturnType<typeof createJobsKeys>;
