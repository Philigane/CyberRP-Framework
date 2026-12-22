import type { gameuiICharacterCustomizationSystem } from '@cybermp/client-types/game';
import { AppearanceEditor } from './appearance-editor';
import {
  applyOptions,
  headOptionCount,
  readOptions,
  type SavedOption,
} from './customization-options';
import { lookDifferences, readLook } from './look';
import { mp } from './mp';
import { muteSfx } from './mute-sfx';

/** What is stored for a player. */
export interface SavedAppearance {
  options: SavedOption[];
  /**
   * What V wore once the editor closed (see `readLook`). When V already
   * wears it, the editor pass is skipped.
   */
  look?: string[];
}

/** Where the appearance lives, usually your server. */
export interface AppearanceStore {
  /** The saved appearance, or `null` when the player has none yet. */
  load(): Promise<SavedAppearance | null>;
  save(appearance: SavedAppearance): Promise<void>;
}

/** Your loading screen, kept up while the editor pass runs. */
export interface LoadingCover {
  show(): void;
  hide(): void;
}

type PatchStatus = 'pending' | 'done' | 'nothing-saved';

/** A switch (the hairstyle, say) can turn other options live or dead. */
const MAX_PASSES = 4;
/** The game rebuilds V a little after the editor is gone. */
const SETTLE_MS = 1500;

const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

async function until(
  check: () => boolean,
  timeoutMs: number,
  stepMs = 250,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (check()) return true;
    await wait(stepMs);
  }
  return check();
}

/**
 * Restores the saved appearance of V through the native editor:
 *
 * - every time the editor opens, the saved options are put on it, so the
 *   player starts from their own appearance and a confirm saves it;
 * - `restoreBeforeEntry()` opens the editor under your loading screen with
 *   the sound effects muted, puts the options on it and confirms it, so the
 *   game itself rebuilds V (head, hair, body, arms). It is skipped when V
 *   already wears the saved look.
 */
export class AppearanceRestore {
  private readonly editor = new AppearanceEditor();
  private saved?: Promise<SavedAppearance>;
  private status: PatchStatus = 'pending';
  private session = 0;
  private autoConfirming = false;
  /** Options the player just confirmed, saved again with the look on close. */
  private confirmedOptions?: SavedOption[];

  constructor(
    private readonly store: AppearanceStore,
    private readonly cover?: LoadingCover,
    private readonly log: (message: string) => void = () => {},
  ) {}

  /** Call once, from `mp.game.onInit`. */
  install(): void {
    this.editor.install();
    this.editor.onEntered(() => {
      this.session++;
      this.status = 'pending';
    });
    this.editor.onReady(() => {
      void this.patchEditor(this.session);
    });
    this.editor.onConfirmed(() => this.onPlayerConfirmed());
    this.editor.onClosed(() => {
      const options = this.confirmedOptions;
      this.confirmedOptions = undefined;
      if (options) void this.saveLook(options);
    });
  }

  /** The saved appearance, loaded once from the store. */
  private savedAppearance(): Promise<SavedAppearance> {
    this.saved ??= this.store
      .load()
      .then((appearance) => appearance ?? { options: [] })
      .catch((error) => {
        this.saved = undefined;
        throw error;
      });
    return this.saved;
  }

  /**
   * Call after the game loaded, while your loading screen is still up and
   * before your welcome screen. Resolves once V wears the saved appearance,
   * or right away when there is nothing saved or V already wears it.
   */
  async restoreBeforeEntry(): Promise<void> {
    const saved = await this.savedAppearance().catch(() => null);
    if (!saved || saved.options.length === 0) {
      this.log('nothing saved, nothing to restore');
      return;
    }
    if (!(await until(() => !!mp.game.GetPlayer(), 10_000, 100))) {
      this.log('no player puppet after 10 s');
      return;
    }

    const current = readLook();
    if (saved.look && current) {
      const differences = lookDifferences(saved.look, current);
      if (differences === 0) {
        this.log('V already wears the saved look, editor not opened');
        return;
      }
      this.log(`look differs on ${differences} entries, opening the editor`);
    } else {
      this.log('no saved look yet, opening the editor');
    }

    this.cover?.show();
    const unmute = muteSfx();
    try {
      const tries = await this.editor.open();
      this.log(`editor open after ${tries} tries`);
      const patched = await until(() => this.status !== 'pending', 20_000);
      this.log(`editor patch ${patched ? this.status : 'timed out'}`);
      // Confirming is also how the editor gets closed when the patch failed:
      // it then only keeps the appearance V already had.
      this.autoConfirming = true;
      this.editor.confirm();
      await until(() => !this.editor.isOpen(), 10_000);
      // The close sound plays a little after the editor is gone.
      await wait(SETTLE_MS);
      if (patched && this.status === 'done')
        await this.saveLook(saved.options, 0);
    } catch (error) {
      this.log(`restore failed: ${String(error)}`);
    } finally {
      this.autoConfirming = false;
      unmute();
      this.cover?.hide();
    }
  }

  /** Puts the saved options on the editor that just opened. */
  private async patchEditor(session: number): Promise<void> {
    if (this.status !== 'pending') return;
    try {
      const { options } = await this.savedAppearance();
      if (session !== this.session) return;
      if (options.length === 0) {
        this.status = 'nothing-saved';
        return;
      }

      // Outside the editor the head only exposes `neck`: wait for the full list.
      let system: gameuiICharacterCustomizationSystem | undefined;
      await until(() => {
        try {
          const candidate =
            mp.game.ScriptGameInstance.GetCharacterCustomizationSystem();
          if (candidate && headOptionCount(candidate) > 1) system = candidate;
        } catch {}
        return !!system;
      }, 5000);
      if (!system || session !== this.session || !this.editor.isOpen()) return;

      await wait(500);
      let applied = 0;
      let last = { unchanged: 0, skipped: 0, failed: 0 };
      for (let pass = 1; pass <= MAX_PASSES; pass++) {
        const report = applyOptions(system, options);
        this.log(
          `editor pass ${pass}: ${report.applied} applied, ${report.unchanged} unchanged, ${report.skipped} skipped, ${report.failed} failed`,
        );
        applied += report.applied;
        last = report;
        if (report.applied === 0) break;
        // Let the game turn the options that switch made live or dead.
        await wait(400);
        if (session !== this.session || !this.editor.isOpen()) return;
      }
      if (applied > 0 && !this.editor.refreshList()) return;
      if (session === this.session && applied + last.unchanged > 0) {
        this.status = 'done';
      }
    } catch (error) {
      this.log(`editor patch failed: ${String(error)}`);
    }
  }

  /** Saves what the player confirmed, once the editor showed their options. */
  private onPlayerConfirmed(): void {
    // The automatic confirm only re-applies what is already saved.
    if (this.autoConfirming) return;
    // Before the patch, the editor shows the game state, not the player's.
    if (this.status === 'pending') {
      this.log('confirm ignored: the editor was not on the saved options yet');
      return;
    }
    try {
      const system =
        mp.game.ScriptGameInstance.GetCharacterCustomizationSystem();
      const options = readOptions(system);
      // Saved at once without a look, then with it once V is rebuilt.
      this.confirmedOptions = options;
      this.saved = Promise.resolve({ options });
      void this.store
        .save({ options })
        .then(() => this.log(`saved ${options.length} options`))
        .catch((error) => this.log(`save failed: ${String(error)}`));
    } catch (error) {
      this.log(`could not read the options: ${String(error)}`);
    }
  }

  /** Saves what V wears once the game rebuilt it, with its options. */
  private async saveLook(
    options: SavedOption[],
    settleMs = SETTLE_MS,
  ): Promise<void> {
    await wait(settleMs);
    const look = readLook();
    if (!look) return;
    const saved = await this.savedAppearance().catch(() => null);
    if (saved?.look && lookDifferences(saved.look, look) === 0) return;
    try {
      this.saved = Promise.resolve({ options, look });
      await this.store.save({ options, look });
      this.log(`saved the look (${look.length} meshes)`);
    } catch (error) {
      this.log(`look save failed: ${String(error)}`);
    }
  }
}
