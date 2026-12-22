import type {
  entEntity,
  gameuiICharacterCustomizationSystem,
} from '@cybermp/client-types/game';
import { eager } from '@freeroam/inversify';
import { inject, injectable, postConstruct } from 'inversify';
import { mp } from '../../mp';
import { GAppearanceMenuService } from '../game/appearance-menu.service';
import { LoggerService } from '../logger/logger.service';
import { SHARE_TEST } from '../share-test/flag';
import { CharacterProfileService } from './character-profile.service';
import { applySavedOptions } from './customization-options';
import { EditorPatchState } from './editor-patch-state';
import { applyHairMesh, findHairComponent, savedHairMesh } from './hair-mesh';

/** Delay between two looks for the copy, proven by the spike. */
const COPY_POLL_MS = 250;
/** At most 20 looks: 5 s. */
const COPY_POLL_ATTEMPTS = 20;
/** The copy may still be assembling once its hair exists. */
const COPY_SETTLE_MS = 1000;
/** The editor needs a moment after its lists exist, and after the changes. */
const EDITOR_SETTLE_MS = 500;
/** At most 20 looks for the editor lists: 5 s. */
const EDITOR_POLL_ATTEMPTS = 20;
/** How long the editor patch waits for the profile load to finish. */
const PROFILE_LOAD_WAIT_MS = 5000;

/**
 * Puts the saved hair on the copies of the character the game builds for its
 * menus (the inventory preview). The real character is restored by
 * `CharacterProfileService`.
 */
@eager()
@injectable()
export class AppearanceCopiesService {
  /** The editor session whose patch is running, if any. */
  private patchingSession?: number;

  constructor(
    @inject(LoggerService) private readonly logger: LoggerService,
    @inject(CharacterProfileService)
    private readonly profile: CharacterProfileService,
    @inject(GAppearanceMenuService)
    private readonly appearanceMenu: GAppearanceMenuService,
    @inject(EditorPatchState)
    private readonly editorPatch: EditorPatchState,
  ) {
    this.logger.setContext('AppearanceCopies');
  }

  @postConstruct()
  private init() {
    // SPIKE O: the shareable version handles the editor on its own.
    if (SHARE_TEST) return;
    this.installInventoryHook();
    this.appearanceMenu.onEditorEntered(() => {
      const session = this.editorPatch.startSession();
      // Known at once when the profile is loaded and holds no option.
      if (this.hasNoSavedOptions()) this.editorPatch.set(session, 'n/a');
    });
    this.appearanceMenu.onEditorPuppetReady(() => {
      void this.patchEditor();
    });
  }

  /**
   * True when the profile load finished and there is genuinely nothing to put
   * on the editor. A failed or unfinished load is never "nothing".
   */
  private hasNoSavedOptions(): boolean {
    const state = this.profile.getLoadState();
    if (state !== 'none' && state !== 'loaded') return false;
    const options = this.profile.getSavedProfile()?.options;
    return !options || options.length === 0;
  }

  /**
   * Opens the editor on the saved options: waits for its option lists, then
   * applies the saved ones and refreshes the list shown to the player.
   */
  private async patchEditor(): Promise<void> {
    const session = this.editorPatch.sessionId();
    // Once per editor session: a later puppet-ready event of the same session
    // does not apply the options again, nor does a second run in flight.
    if (this.editorPatch.status() !== 'pending') return;
    if (this.patchingSession === session) return;
    this.patchingSession = session;
    try {
      // `/appearance` may open before the profile load resolved.
      if (this.profile.getLoadState() === 'pending') {
        await Promise.race([
          this.profile.waitForRestore(),
          this.wait(PROFILE_LOAD_WAIT_MS),
        ]);
      }
      const loadState = this.profile.getLoadState();
      if (loadState === 'failed' || loadState === 'pending') {
        await this.profile.probe(
          `[appearance] editor: profile ${loadState === 'failed' ? 'load failed' : 'not loaded'}, not patched`,
        );
        return;
      }
      const options = this.profile.getSavedProfile()?.options;
      if (!options || options.length === 0) {
        this.editorPatch.set(session, 'n/a');
        return;
      }

      let system: gameuiICharacterCustomizationSystem | undefined;
      for (let attempt = 1; attempt <= EDITOR_POLL_ATTEMPTS; attempt++) {
        await this.wait(COPY_POLL_MS);
        try {
          const candidate =
            mp.game.ScriptGameInstance.GetCharacterCustomizationSystem();
          if (candidate && candidate.GetHeadOptions().length > 0) {
            system = candidate;
            break;
          }
        } catch {
          // The editor is not ready yet.
        }
      }
      if (!this.appearanceMenu.isEditorOpen()) {
        await this.profile.probe('[appearance] editor: closed before patch');
        return;
      }
      if (!system) {
        await this.profile.probe(
          '[appearance] editor: no option lists after 5 s',
        );
        return;
      }

      await this.wait(EDITOR_SETTLE_MS);
      if (!this.appearanceMenu.isEditorOpen()) {
        await this.profile.probe('[appearance] editor: closed before patch');
        return;
      }
      const { applied, unchanged, failed, sample } = applySavedOptions(
        system,
        options,
      );
      let refreshed = true;
      if (applied > 0) {
        await this.wait(EDITOR_SETTLE_MS);
        if (!this.appearanceMenu.isEditorOpen()) {
          await this.profile.probe('[appearance] editor: closed before patch');
          return;
        }
        refreshed = this.appearanceMenu.refreshCustomizationList();
      }
      // The editor is on the saved options once at least one of them is held
      // and the list shown to the player follows.
      if (refreshed && applied + unchanged > 0) {
        this.editorPatch.set(session, 'done');
      }
      await this.profile.probe(
        `[appearance] editor: ${applied} applied, ${unchanged} unchanged, ${failed} failed${refreshed ? '' : ', refresh failed'}, status ${this.editorPatch.status()} (${sample.join(', ')})`,
      );
    } catch (error) {
      await this.profile.probe(
        `[appearance] editor: failed ${this.describeError(error)}`,
      );
    } finally {
      if (this.patchingSession === session) this.patchingSession = undefined;
    }
  }

  private installInventoryHook() {
    try {
      mp.game.override(
        'gameuiInventoryPuppetPreviewGameController',
        'OnInitialize',
        (self, origin) => {
          const result = origin();
          void this.patchPreview(self as never);
          return result;
        },
      );
    } catch (error) {
      void this.profile.probe(
        `[appearance] inventory hook failed: ${this.describeError(error)}`,
      );
    }
  }

  /** Waits for the copy and its hair, then puts the saved hair on it. */
  private async patchPreview(controller: {
    GetGamePuppet(): unknown;
  }): Promise<void> {
    try {
      const target = savedHairMesh(this.profile.getSavedProfile());
      if (!target) return;

      for (let attempt = 1; attempt <= COPY_POLL_ATTEMPTS; attempt++) {
        await this.wait(COPY_POLL_MS);
        let puppet: entEntity | null | undefined;
        try {
          puppet = controller.GetGamePuppet() as entEntity | null | undefined;
        } catch {
          continue;
        }
        if (!puppet) continue;
        const component = findHairComponent(puppet);
        if (!component) continue;

        await this.wait(COPY_SETTLE_MS);
        const result = await applyHairMesh(component, target);
        await this.profile.probe(`[appearance] inventory: ${result}`);
        return;
      }
      await this.profile.probe('[appearance] inventory: no copy after 5 s');
    } catch (error) {
      await this.profile.probe(
        `[appearance] inventory: failed ${this.describeError(error)}`,
      );
    }
  }

  private wait(ms: number): Promise<void> {
    return new Promise<void>((resolve) => setTimeout(resolve, ms));
  }

  private describeError(error: unknown): string {
    if (error instanceof Error) return `${error.name}: ${error.message}`;
    return String(error);
  }
}
