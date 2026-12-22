import type { OptionsPort, SlotOption } from './game/options-port';
import type { WorldReadyPort } from './game/world-ready';
import type { RestorePayload } from './rpc/router';

/** Overall cap: the loading screen never stays up longer than this (brief: 30 s). */
export const RESTORE_CAP_MS = 30_000;
/** After the cap fires, how long the stopped work may take to return (within the cap). */
export const RESTORE_GRACE_MS = 3000;
const SEX_READ_TIMEOUT_MS = 10_000;
const OPTIONS_READY_TIMEOUT_MS = 8000;
/** First apply of the options, then a re-read at 2 s (the game may re-initialize them). */
const SETTLE_MS = 800;
const RECHECK_MS = 1200;
const APPLY_PASSES = 4;
const APPLY_PASS_MS = 300;
/** How long a confirm may take to close the editor before it is left by force. */
const CONFIRM_CLOSE_MS = 6000;
/** How long a forced leave may take to close it before `CloseMenu` is tried. */
const LEAVE_CLOSE_MS = 3000;
/** After `CloseMenu`, how long the mirror may take to leave before it is logged as still open. */
const CLOSE_MENU_MS = 1000;

export interface RestoreDeps {
  readSex(): 'male' | 'female' | undefined;
  editor: {
    open(): Promise<number>;
    confirm(): boolean;
    isOpen(): boolean;
    /** Leaves the editor and any pause menu without confirming; gives up pending opens. */
    leave(): string;
    /** Calls `fn` once the editor is closed (now when it is not open). */
    whenClosed(fn: () => void): void;
    /** Second attempt after a leave that did not close the mirror: `CloseMenu` on it. */
    closeMenu(): string;
  };
  /** Waits for a loaded, settled world: the editor is never opened during a load. */
  world: WorldReadyPort;
  options: OptionsPort;
  muteSfx(): () => void;
  hideNativeUi(): () => void;
  /** `locale`: the session one, for the cover texts. */
  cover(on: boolean, locale?: string): void;
  wait(ms: number): Promise<void>;
  tracePosition?(stage: string): void;
  log(message: string, error?: unknown): void;
  /** Overall time cap, grace included (tests lower it). */
  capMs?: number;
  graceMs?: number;
}

const keyOf = (o: { category: string; slot: number }) => `${o.category}:${o.slot}`;

function once(fn: () => void): () => void {
  let done = false;
  return () => {
    if (done) return;
    done = true;
    fn();
  };
}

/**
 * Puts the saved look and outfit back on V when a character enters the game.
 * What the server saved always wins over what the client holds locally. The
 * look is never saved by the client (`look: null` at submit), so every login
 * runs the editor pass under the cover.
 */
export function createRestore(deps: RestoreDeps) {
  const { log } = deps;
  let running = false;

  async function waitSex(expected: RestorePayload['sex'], live: () => boolean) {
    let last: RestorePayload['sex'] | undefined;
    for (let waited = 0; waited <= SEX_READ_TIMEOUT_MS && live(); waited += 500) {
      last = deps.readSex() ?? last;
      if (last === expected) return last;
      await deps.wait(500);
    }
    return last;
  }

  const differs = (options: SlotOption[]): boolean => {
    const now = new Map(deps.options.read().map((o) => [keyOf(o), o.index]));
    return options.some((o) => now.get(keyOf(o)) !== o.index);
  };

  async function applyPasses(options: SlotOption[], live: () => boolean): Promise<void> {
    for (let pass = 1; pass <= APPLY_PASSES && live(); pass++) {
      const { applied } = deps.options.apply(options);
      if (applied === 0) break;
      await deps.wait(APPLY_PASS_MS);
    }
  }

  /** Undo the hidden native interface and the mute of the running editor pass. */
  let showUi: (() => void) | undefined;
  let unmute: (() => void) | undefined;

  /** Resolves true once the editor is closed (`whenClosed`), false after `ms`. */
  async function closedWithin(ms: number): Promise<boolean> {
    let closed = false;
    const onClose = new Promise<boolean>((resolve) => {
      deps.editor.whenClosed(() => {
        closed = true;
        resolve(true);
      });
    });
    return Promise.race([onClose, deps.wait(ms).then(() => closed)]);
  }

  async function waitClosed(ms: number): Promise<void> {
    for (let waited = 0; deps.editor.isOpen() && waited < ms; waited += 200) {
      await deps.wait(200);
    }
  }

  /** A confirm was accepted and the editor has not closed yet: it may still be committing. */
  let confirmPending = false;

  /**
   * Gives the control back whatever happened. Confirms when the editor can be
   * confirmed and waits for it to close; leaves it by force (mirror and pause
   * menu to idle, pending opens given up) only when the confirm could not be
   * sent or did not close it in time, never while a confirm may still be
   * committing. The native interface and the sound come back once the editor
   * is closed, never over an open one. `waits` false (at the cap) waits for
   * nothing: what is still open gives the interface back when it closes.
   */
  async function release(waits: boolean): Promise<void> {
    try {
      if (deps.editor.isOpen() && !confirmPending) {
        if (deps.editor.confirm()) confirmPending = true;
        else log('CyberRP appearance: the editor could not be confirmed (no editor menu), leaving it');
      }
      const confirmed = confirmPending;
      if (confirmed && waits) await waitClosed(CONFIRM_CLOSE_MS);
      const stillOpen = deps.editor.isOpen();
      if (!stillOpen) confirmPending = false;
      // A confirm that closed the editor needs no leave; one still committing
      // at the cap is let finish. Without a confirm, the leave also drops a
      // pending open and a pause menu left up.
      if (!confirmed || (waits && stillOpen)) {
        if (confirmed) log('CyberRP appearance: the confirm did not close the editor in time, leaving it');
        const left = deps.editor.leave();
        if (left !== 'nothing to leave') log(`CyberRP appearance: editor left by force: ${left}`);
        if (waits) {
          const started = Date.now();
          const left = await closedWithin(LEAVE_CLOSE_MS);
          log(`CyberRP appearance: after the forced leave, mirror left: ${left} (${Date.now() - started} ms)`);
          if (!left && deps.editor.isOpen()) {
            log(`CyberRP appearance: second attempt, CloseMenu on the mirror: ${deps.editor.closeMenu()}`);
            const closed = await closedWithin(CLOSE_MENU_MS);
            log(`CyberRP appearance: after CloseMenu, mirror left: ${closed} (${Date.now() - started} ms)`);
          }
          if (deps.editor.isOpen()) log('CyberRP appearance: the editor is still open after a forced leave');
        }
      }
    } catch (error) {
      log('CyberRP appearance: closing the editor after the restore failed', error);
    }
    const show = showUi;
    const sound = unmute;
    showUi = undefined;
    unmute = undefined;
    const giveBack = (): void => {
      try {
        show?.();
      } catch (error) {
        log('CyberRP appearance: showing the native editor interface failed', error);
      }
      try {
        sound?.();
      } catch (error) {
        log('CyberRP appearance: unmuting the sound effects failed', error);
      }
    };
    let open = true;
    try {
      open = deps.editor.isOpen();
    } catch {
      // Unknown: wait for the close rather than show the sliders over the mirror.
    }
    if (!open) {
      // The closing sounds stay muted a moment.
      if (waits) await deps.wait(SETTLE_MS);
      giveBack();
      return;
    }
    log('CyberRP appearance: the native editor interface stays hidden until the editor closes');
    try {
      deps.editor.whenClosed(giveBack);
    } catch (error) {
      log('CyberRP appearance: waiting for the editor to close failed', error);
    }
  }

  function showUiNow(): void {
    try {
      showUi?.();
    } catch (error) {
      log('CyberRP appearance: showing the native editor interface failed', error);
    }
  }

  async function editorPass(options: SlotOption[], live: () => boolean): Promise<void> {
    unmute = once(deps.muteSfx());
    showUi = once(deps.hideNativeUi());
    try {
      try {
        await deps.editor.open();
      } catch (error) {
        log(`CyberRP appearance: the editor open failed, loading screen state: ${worldState()}`);
        throw error;
      }
      for (
        let waited = 0;
        live() && !deps.options.isReady() && waited < OPTIONS_READY_TIMEOUT_MS;
        waited += 200
      ) {
        await deps.wait(200);
      }
      await deps.wait(SETTLE_MS);
      if (!live()) return;
      await applyPasses(options, live);
      await deps.wait(RECHECK_MS);
      if (!live()) return;
      if (differs(options)) {
        log('CyberRP appearance: the game reset the options after the first pass, applying again');
        await applyPasses(options, live);
      }
      if (live()) {
        // The editor still exists: the native widgets are set back to what
        // they were, then the game closes its menus itself.
        showUiNow();
        deps.editor.confirm();
      }
    } finally {
      // Cancelled or not, the editor never stays open behind the cover.
      await release(true);
    }
  }

  const worldState = (): string => {
    try {
      return deps.world.state();
    } catch {
      return 'unknown';
    }
  };

  /** Waits for the world, never failing: past its own cap the restore goes on. */
  async function waitWorld(): Promise<void> {
    try {
      const ready = await deps.world.wait();
      log(
        `CyberRP appearance: world wait over after ${ready.waitedMs} ms ` +
          `(loading screen: ${ready.state}, player: ${ready.player}` +
          `${ready.capped ? ', cap reached, going on' : ''})`,
      );
    } catch (error) {
      log('CyberRP appearance: waiting for the world failed, going on', error);
    }
  }

  async function body(payload: RestorePayload, live: () => boolean): Promise<void> {
    const sex = await waitSex(payload.sex, live);
    if (!live()) return;
    if (!sex) {
      log('CyberRP appearance: restore skipped, the body sex could not be read');
      return;
    }
    if (sex !== payload.sex)
      log(`CyberRP appearance: spawned body is ${sex}, expected ${payload.sex}, skipping the editor pass`);
    if (payload.options.length > 0 && sex === payload.sex) {
      deps.tracePosition?.('before mirror');
      try {
        await editorPass(payload.options, live);
      } catch (error) {
        log('CyberRP appearance: the editor pass failed, the restore goes on', error);
      }
      if (live()) deps.tracePosition?.('after mirror');
    }
    // Clothes are not restored here: the core RP inventory puts the worn ones on.
  }

  return {
    isRunning: () => running,
    async restore(payload: RestorePayload): Promise<void> {
      if (running) {
        log('CyberRP appearance: a restore is already running, the new one is ignored');
        return;
      }
      running = true;
      deps.cover(true, payload.locale);
      log(`CyberRP appearance: restore started, loading screen state: ${worldState()}`);
      // Before the time cap: the cap is for the restore itself, the world wait has its own.
      await waitWorld();
      deps.tracePosition?.('world ready for restore');
      let cancelled = false;
      const live = () => !cancelled;
      let cap: ReturnType<typeof setTimeout> | undefined;
      let graceTimer: ReturnType<typeof setTimeout> | undefined;
      let graceMs = 0;
      const work = body(payload, live);
      try {
        const capped = new Promise<'cap'>((resolve) => {
          // The cap includes the grace, so the cover is lifted by `capMs` at the latest.
          const total = deps.capMs ?? RESTORE_CAP_MS;
          const grace = deps.graceMs ?? RESTORE_GRACE_MS;
          cap = setTimeout(() => resolve('cap'), Math.max(0, total - grace));
          graceMs = grace;
        });
        const outcome = await Promise.race([work.then(() => 'done' as const), capped]);
        if (outcome === 'cap') {
          cancelled = true;
          log('CyberRP appearance: the restore hit its time cap and was stopped');
          // A hanging open rejects now, so the work reaches its release. A
          // confirm still committing is let finish.
          try {
            const left = confirmPending ? 'nothing to leave' : deps.editor.leave();
            if (left !== 'nothing to leave') log(`CyberRP appearance: editor left by force: ${left}`);
          } catch (error) {
            log('CyberRP appearance: leaving the editor at the cap failed', error);
          }
          // The work ends at its next check, but the editor open cannot be
          // cancelled: wait a short grace, then lift the cover whatever happens.
          // `cancelled` keeps the leftover work from equipping garments.
          await Promise.race([
            work.catch(() => {}),
            new Promise<void>((resolve) => {
              graceTimer = setTimeout(resolve, graceMs);
            }),
          ]);
        }
      } catch (error) {
        cancelled = true;
        log('CyberRP appearance: restore failed', error);
      } finally {
        if (cap !== undefined) clearTimeout(cap);
        if (graceTimer !== undefined) clearTimeout(graceTimer);
        // Whatever the work still does, the control is given back before the cover lifts.
        if (cancelled) await release(false);
        deps.cover(false);
        running = false;
      }
    },
  };
}

export type Restore = ReturnType<typeof createRestore>;
