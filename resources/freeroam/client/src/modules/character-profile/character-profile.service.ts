import * as CyberEnums from '@cybermp/client-types/enums';
import type {
  ConfigVarInt,
  entEntity,
  entIComponent,
  gameuiCharacterCustomizationOption,
  gameuiICharacterCustomizationSystem,
} from '@cybermp/client-types/game';
import { eager } from '@freeroam/inversify';
import type {
  CharacterAppearanceOption,
  CharacterAppearanceSnapshot,
  CharacterProfile,
} from '@freeroam/shared/character-profile';
import { inject, injectable, postConstruct } from 'inversify';
import { mp } from '../../mp';
import { browser } from '../../rpc/browser';
import { server } from '../../rpc/server';
import { GAppearanceMenuService } from '../game/appearance-menu.service';
import { GKeyboardService } from '../game/keyboard.service';
import { LoggerService } from '../logger/logger.service';
import { SHARE_TEST } from '../share-test/flag';
import { applySavedOptions, readOptionLists } from './customization-options';
import { EditorPatchState } from './editor-patch-state';
import {
  applyHairMesh,
  findHairComponent,
  type HairMesh,
  isMainHairName,
  readHairMesh,
  savedHairMesh,
} from './hair-mesh';

type CapturedComponent = {
  component: entIComponent;
  componentName: string;
  componentId: string;
  componentClass: string;
  chunkMask: number;
  enabled: boolean;
};

export type ProfileLoadState = 'pending' | 'none' | 'loaded' | 'failed';

type CapturedOptions = {
  options: CharacterAppearanceOption[];
  diagnostic: string;
  bodyGenderMale?: boolean;
  brainGenderMale?: boolean;
};

/**
 * The ninth component handle of the local player crashes the native bridge
 * when it is queried. It is skipped so the remaining visual components stay
 * readable.
 */
const UNSAFE_COMPONENT_INDEXES = new Set([8]);

@eager()
@injectable()
export class CharacterProfileService {
  private savedProfile: CharacterProfile | null = null;
  /**
   * The outcome of the profile load: `pending` until the server answered,
   * `none` when it has no profile for this player, `loaded` when it returned
   * one, `failed` when the call or its parsing threw. Only `none` is a first
   * connection: a failed load must never be overwritten by a fresh capture.
   */
  private loadState: ProfileLoadState = 'pending';
  private markReady!: () => void;
  private readonly ready = new Promise<void>((resolve) => {
    this.markReady = resolve;
  });
  /**
   * The customization options read right after the player confirmed an
   * appearance, while the native editor was still alive.
   */
  private pendingOptions?: CapturedOptions;
  /**
   * The last customization options that could be read. The options only exist
   * while the native editor is alive: a capture that happens later (when the
   * editor is closed) reads none of them and must not drop the ones that were
   * read while it was alive.
   */
  private lastOptions?: CharacterAppearanceOption[];
  /** True once the player confirmed the editor, until it is closed. */
  private accepted = false;
  /**
   * True when the player confirmed an editor that was not yet on the saved
   * options: the confirm is handled like a cancel.
   */
  private confirmIgnored = false;

  constructor(
    @inject(LoggerService) private readonly logger: LoggerService,
    @inject(GKeyboardService) private readonly keyboard: GKeyboardService,
    @inject(GAppearanceMenuService)
    private readonly appearanceMenu: GAppearanceMenuService,
    @inject(EditorPatchState)
    private readonly editorPatch: EditorPatchState,
  ) {
    this.logger.setContext('CharacterProfileService');
  }

  @postConstruct()
  private init() {
    this.keyboard.bindKey(CyberEnums.EInputKey.IK_F9, this.onSaveKey);
    // A new editor session starts with no confirm.
    this.appearanceMenu.onEditorEntered(() => {
      if (SHARE_TEST) return; // SPIKE O
      this.accepted = false;
      this.confirmIgnored = false;
    });
    // The player customizes the character once in the native `/appearance`
    // editor. The editor is closed by the game itself, and the capture then
    // happens on the playable puppet only: no mirror, no hidden menu.
    this.appearanceMenu.onCustomizationClosed(() => {
      if (SHARE_TEST) return; // SPIKE O
      const wasAccepted = this.accepted;
      const wasIgnored = this.confirmIgnored;
      this.accepted = false;
      this.confirmIgnored = false;
      if (!wasAccepted) {
        // The editor was cancelled: nothing the player did not choose may be
        // saved, so no read and no capture happen. Only the world hair, which
        // the editor's preview may have touched, is put back. `pendingOptions`
        // is kept: it may belong to an earlier confirmation whose capture is
        // still scheduled.
        setTimeout(() => {
          void this.restoreWorldHair(
            wasIgnored ? 'confirm ignored' : 'editor cancelled',
          );
        }, 1000);
        return;
      }
      // Fallback: the editor is gone, but the game still holds the finalized
      // state of the character. It is the last chance to read the options.
      if (!this.pendingOptions || this.pendingOptions.options.length === 0) {
        const read = this.readCustomizationOptions();
        if (read.options.length > 0) {
          this.pendingOptions = read;
          this.logger.info(
            `Read ${read.options.length} customization options after the editor was closed (${read.diagnostic})`,
          );
        }
      }
      this.scheduleCapture('the native appearance editor was closed');
    });
    // The confirmed values are read as soon as the player confirms, while the
    // native editor still holds them. Reading them later returns empty lists:
    // the editor is the only place where the game fills them.
    this.appearanceMenu.onCustomizationAccepted(() => {
      if (SHARE_TEST) return; // SPIKE O
      // The editor opens on the state of the game, not on the saved options:
      // until the saved options are on it, a confirm would save values the
      // player did not choose. It is handled like a cancel.
      // SPIKE K: the automatic confirm at spawn saves nothing.
      if (this.spikeAutoConfirming) {
        this.accepted = false;
        this.confirmIgnored = false;
        void this.probe('[spike-K] confirm seen, nothing saved');
        return;
      }
      const status = this.editorPatch.status();
      if (status !== 'done' && status !== 'n/a') {
        this.accepted = false;
        this.confirmIgnored = true;
        void this.probe(
          '[appearance] editor: confirm ignored, editor not on saved options',
        );
        return;
      }
      this.accepted = true;
      const spikeF = this.spikeReadOptionsDetail();
      void this.sendChunks('[spike-F] confirm', spikeF);
      const read = this.readCustomizationOptions();
      this.pendingOptions = read;
      this.logger.info(
        `Captured ${read.options.length} customization options of the game (${read.diagnostic})`,
      );
    });
    mp.game.onceGameLoaded(() => {
      void this.loadSavedAppearance().finally(this.markReady);
    });
  }

  private onSaveKey = (action: CyberEnums.EInputAction) => {
    if (action !== CyberEnums.EInputAction.IACT_Press) return;
    void this.captureAndSave('manual capture (F9)').catch((error) => {
      this.logger.error('Could not save character appearance', error);
    });
  };

  waitForRestore(): Promise<void> {
    return this.ready;
  }

  /**
   * Captures the appearance of the playable character and stores it on the
   * server. The native customization UI is never opened.
   *
   * The capture runs in three phases, each one saved on the server as soon as
   * it is complete. A crash in a later phase therefore never loses what the
   * previous phases captured:
   *
   * - phase A: the identity of the components (id, class, name, chunk mask,
   *   enabled state) and the mesh path and variant of the main hair;
   * - phase B: the appearance name of each visual component.
   */
  async captureAndSave(reason: string): Promise<void> {
    this.logger.info(`Capturing the character appearance (${reason})`);

    // The customization options of the game come first: they are the
    // official description of the character, the one the game itself applies
    // to the puppet. They are read while the native editor is still alive.
    const read = this.pendingOptions ?? this.readCustomizationOptions();
    this.pendingOptions = undefined;
    if (read.options.length > 0) {
      this.lastOptions = read.options;
    }
    // A capture that happens when the editor is already closed reads no
    // option at all. The ones read while it was alive are kept: they are the
    // official description of the character, and the game itself drops them
    // as soon as its editor is gone.
    const options = this.lastOptions ?? [];
    await this.probe(
      `capture report: ${options.length} customization options (read ${read.options.length} now, ${read.diagnostic})`,
    );

    const captured = await this.captureComponents();
    if (captured.length === 0) {
      throw new Error(
        'The playable character exposes no visual mesh component',
      );
    }

    // The hair mesh is read in phase A already, with the proven safe read: a
    // phase-A snapshot without it would blank the saved hair until phase B
    // ends, and for good if phase B crashes.
    const hair = await this.readPlayerHairMesh();
    let hairPlaced = false;
    const phaseA: CharacterAppearanceSnapshot = {
      components: captured.map((entry) => {
        const isHair =
          !!hair && !hairPlaced && isMainHairName(entry.componentName);
        if (isHair) hairPlaced = true;
        return {
          componentName: entry.componentName,
          componentId: entry.componentId,
          componentClass: entry.componentClass,
          meshPath: isHair && hair ? hair.meshPath : '',
          appearanceName: isHair && hair ? hair.variant : '',
          chunkMask: entry.chunkMask,
          enabled: entry.enabled,
        };
      }),
      morphWeights: [],
      capturedAt: new Date().toISOString(),
    };
    await this.saveSnapshot(phaseA, options, read);
    this.logger.success(
      `Saved the character appearance (${phaseA.components.length} components, ${options.length} customization options, appearance names pending)`,
    );

    // Phase B: the appearance name. Reading it crashed the game on the
    // previous run, so every variant is announced separately and the safest
    // one is tried first.
    const phaseB = await this.captureAppearanceNames(phaseA, captured);
    if (phaseB) {
      await this.saveSnapshot(phaseB, options, read);
      const named = phaseB.components.filter(
        (component) => component.appearanceName,
      ).length;
      this.logger.success(
        `Saved the appearance names (${named}/${phaseB.components.length} components)`,
      );
      await this.probe(
        `capture report: ${named}/${phaseB.components.length} appearance names, ${phaseB.components.filter((component) => component.componentId).length} component ids`,
      );
    }

    // The morph weights are not captured: `entEntity.GetMorphWeights()` is
    // declared by the CyberMP types but the runtime does not expose it
    // (`player.GetMorphWeights is not a function` on the 18/11). The weights
    // are part of the `weights` group of the replicated payload, so the
    // server keeps them when the game publishes them.
  }

  /**
   * Reads the customization options of the game, synchronously: the values
   * are only meaningful while the native editor is alive.
   *
   * The diagnostic is returned with the options: the options are the official
   * description of the character, but nothing guarantees that they are
   * readable outside of the editor.
   *
   * `allowInitialize` enables the second strategy, the one that asks the game
   * to fill the option lists from the finalized state of the character. It is
   * only used while the editor is alive: outside of it, the call is useless
   * and the native bridge is not to be trusted.
   */
  private readCustomizationOptions(): CapturedOptions {
    const system = this.getCustomizationSystem();
    if (!system) {
      return {
        options: [],
        diagnostic: 'the customization system is not reachable',
      };
    }

    // The system is only read: its state methods are meant to be driven by
    // its own editor, and calling them elsewhere commits an empty state.
    const lists = readOptionLists(system);
    const details = [
      `as-is: head=${lists.head.length} body=${lists.body.length} arms=${lists.arms.length}`,
    ];
    const options = this.toSavedOptions(lists);

    // The state of the character holds the gender, which is part of the
    // appearance of the character.
    const state = this.safe(() => system.GetState());
    const bodyGenderMale = state
      ? this.safe(() => state.IsBodyGenderMale())
      : undefined;
    const brainGenderMale = state
      ? this.safe(() => state.IsBrainGenderMale())
      : undefined;
    if (state) {
      details.push(
        `state: body=${this.genderLabel(bodyGenderMale)} brain=${this.genderLabel(brainGenderMale)}`,
      );
    }

    return {
      // The schema caps the number of options.
      options: options.slice(0, 2048),
      diagnostic: details.join(' | '),
      bodyGenderMale:
        typeof bodyGenderMale === 'boolean' ? bodyGenderMale : undefined,
      brainGenderMale:
        typeof brainGenderMale === 'boolean' ? brainGenderMale : undefined,
    };
  }

  /**
   * Turns the option lists of the game into the entries of the profile.
   *
   * The name of an option is the name of the selected appearance, and the
   * index is its position in the list of the slot. The position of the slot
   * itself is kept too: the name changes as soon as the player picks another
   * variant, the position does not.
   */
  private toSavedOptions(lists: {
    head: gameuiCharacterCustomizationOption[];
    body: gameuiCharacterCustomizationOption[];
    arms: gameuiCharacterCustomizationOption[];
  }): CharacterAppearanceOption[] {
    const options: CharacterAppearanceOption[] = [];
    const categories: Array<
      [
        CharacterAppearanceOption['category'],
        gameuiCharacterCustomizationOption[],
      ]
    > = [
      ['head', lists.head],
      ['body', lists.body],
      ['arms', lists.arms],
    ];

    for (const [category, list] of categories) {
      list.forEach((option, slot) => {
        const info = this.safe(() => option.info);
        const name = this.safe(() => info?.name);
        const index = this.safe(() => option.currIndex);
        if (typeof name !== 'string' || !name) return;
        if (typeof index !== 'number' || !Number.isSafeInteger(index)) return;
        // The schema only accepts a positive index, and the game uses a
        // negative one for an option that has no selection.
        if (index < 0) return;
        options.push({ category, name, index, slot });
      });
    }

    return options;
  }

  private genderLabel(value: unknown): string {
    if (typeof value !== 'boolean') return '?';
    return value ? 'male' : 'female';
  }

  /**
   * The customization system of the game, reached through the game instance.
   */
  private getCustomizationSystem():
    | gameuiICharacterCustomizationSystem
    | undefined {
    return this.safe(() =>
      mp.game.ScriptGameInstance.GetCharacterCustomizationSystem(),
    );
  }

  private async saveSnapshot(
    snapshot: CharacterAppearanceSnapshot,
    options?: CharacterAppearanceOption[],
    read?: CapturedOptions,
  ): Promise<void> {
    const profile: CharacterProfile = {
      version: 2,
      appearance: snapshot,
      // An empty list of options must never replace the ones that were read
      // while the native editor was alive: they are the official description
      // of the character.
      options:
        options && options.length > 0
          ? options
          : (this.savedProfile?.options ?? this.lastOptions),
      bodyGenderMale: read?.bodyGenderMale ?? this.savedProfile?.bodyGenderMale,
      brainGenderMale:
        read?.brainGenderMale ?? this.savedProfile?.brainGenderMale,
      savedAt: new Date().toISOString(),
    };
    await server.characterProfile.save.call(profile);
    this.savedProfile = profile;
  }

  private async loadSavedAppearance(): Promise<void> {
    try {
      const profile = await server.characterProfile.get.call();
      if (!profile) {
        this.loadState = 'none';
        this.logger.info('No saved character profile found');
        return;
      }
      this.savedProfile = profile;
      this.loadState = 'loaded';
      if (profile.options && profile.options.length > 0) {
        this.lastOptions = profile.options;
      }
      if (!profile.appearance) {
        this.logger.warn(
          'The stored profile only contains legacy creator option indexes. It cannot be restored without the native editor, capture a new appearance with F9.',
        );
        return;
      }
      this.logger.info(
        `Loaded the saved character appearance (${profile.appearance.components.length} components, ${profile.appearance.morphWeights.length} morph weights)`,
      );
    } catch (error) {
      this.loadState = 'failed';
      this.logger.error('Could not load character appearance', error);
    }
  }

  /** Where the load of the saved profile stands. */
  getLoadState(): ProfileLoadState {
    return this.loadState;
  }

  /** The profile loaded or captured so far, `null` before any. */
  getSavedProfile(): CharacterProfile | null {
    return this.savedProfile;
  }

  /**
   * Restores the saved appearance on the spawned player puppet. The native
   * editor is never opened: only the hair mesh is put back, on its component.
   */
  async restoreAfterSpawn(): Promise<void> {
    if (!this.savedProfile) {
      if (this.loadState !== 'none') {
        // The server profile could not be read: capturing now would replace
        // it with an appearance the player did not choose.
        await this.probe(
          '[appearance] profile load failed, skipping first-connection capture',
        );
        return;
      }
      // First connection: the character was just created in the native
      // creator, so its current appearance is the one to remember.
      this.logger.info(
        'No saved appearance, capturing the current character as the reference appearance',
      );
      await this.captureAndSave('first connection').catch((error) => {
        this.logger.warn('Could not capture the reference appearance', error);
      });
      return;
    }

    // SPIKE M: the editor pass already ran before the welcome screen.
    await this.waitForPlayablePuppet(10_000);
    await this.probe(
      `[spike-M] after entry, pre-entry pass ${this.spikePreEntryResult}`,
    );
    void (async () => {
      await this.spikeProbeAppearanceDiff('M after entry');
      await this.spikeWatchVariants(20);
      await this.spikeProbeAppearanceDiff('M 20 s after entry');
      this.spikeLaunchDump = await this.spikeDump('launch');
    })();
  }

  private spikePreEntryResult = 'not run';

  /**
   * SPIKE O: the store of the shareable version. Keeps the saved snapshot and
   * replaces the options only.
   */
  async spikeSaveOptions(
    options: CharacterAppearanceOption[],
    look?: string[],
  ): Promise<void> {
    if (!this.savedProfile) {
      await this.probe('[share] no FreeRoam profile yet, options not saved');
      return;
    }
    // An undefined look reaches the server as null, which the schema refuses.
    const { look: _previous, ...rest } = this.savedProfile;
    const profile: CharacterProfile = {
      ...rest,
      options,
      ...(look ? { look } : {}),
      savedAt: new Date().toISOString(),
    };
    await server.characterProfile.save.call(profile);
    this.savedProfile = profile;
  }

  /** SPIKE O: lets the entry service record that the share pass ran. */
  spikeSetPreEntryResult(result: string): void {
    this.spikePreEntryResult = result;
  }

  /**
   * SPIKE, throwaway, test M: runs the editor pass of test K during the first
   * load, under the FreeRoam screen held by the entry service, with the game
   * sound muted, so the player never sees nor hears the editor.
   */
  async spikePreEntryPass(): Promise<void> {
    const tag = '[spike-M]';
    const ready = await Promise.race([
      this.ready.then(() => true),
      new Promise<boolean>((resolve) =>
        setTimeout(() => resolve(false), 15_000),
      ),
    ]);
    if (!ready || !this.savedProfile) {
      this.spikePreEntryResult = `skipped (ready=${ready}, profile=${!!this.savedProfile})`;
      await this.probe(`${tag} ${this.spikePreEntryResult}`);
      return;
    }
    const puppet = await this.waitForPlayablePuppet(10_000);
    await this.probe(`${tag} puppet=${!!puppet}, muting`);
    await this.spikeProbeAppearanceDiff('M before pass');
    const unmute = this.spikeMute();
    try {
      await this.spikeAutoEditor(false);
      // The close sound plays a little after the editor is gone.
      await new Promise<void>((resolve) => setTimeout(resolve, 1500));
      this.spikePreEntryResult = 'done';
    } finally {
      unmute();
    }
  }

  /**
   * SPIKE N: sets only `SfxVolume` of `/audio/volume` to 0 and returns what puts
   * them back. They come back by themselves after 40 s, whatever happens.
   */
  private spikeMute(): () => void {
    const saved: { v: ConfigVarInt; value: number }[] = [];
    let restored = false;
    const restore = () => {
      if (restored) return;
      restored = true;
      clearTimeout(timer);
      for (const { v, value } of saved) {
        try {
          v.SetValue(value);
        } catch {}
      }
      void this.probe(`[spike-M] sound back (${saved.length} volumes)`);
    };
    const timer = setTimeout(restore, 40_000);
    try {
      const group =
        mp.game.ScriptGameInstance.GetSettingsSystem().GetGroup(
          '/audio/volume',
        );
      const names: string[] = [];
      for (const settingVar of group.GetVars(false)) {
        const type = +String(settingVar.GetType());
        names.push(`${settingVar.GetName()}:${type}`);
        if (
          type !== CyberEnums.InGameConfigVarType.Int ||
          settingVar.GetName() !== 'SfxVolume'
        )
          continue;
        const v = settingVar as ConfigVarInt;
        saved.push({ v, value: Number(v.GetValue()) });
        v.SetValue(0);
      }
      void this.probe(`[spike-M] muted ${saved.length}: ${names.join(' ')}`);
    } catch (error) {
      void this.probe(`[spike-M] mute failed ${this.describeError(error)}`);
    }
    return restore;
  }

  /** SPIKE K: true while the spawn spike confirms the editor itself. */
  private spikeAutoConfirming = false;

  /**
   * SPIKE, throwaway, test K: at spawn, opens the `/appearance` editor, lets
   * the existing patch put the saved options on it, then confirms it the way
   * the Confirm button does, so the game rebuilds the world puppet.
   */
  private async spikeAutoEditor(cover = true): Promise<void> {
    const tag = '[spike-K]';
    const wait = (ms: number) =>
      new Promise<void>((resolve) => setTimeout(resolve, ms));
    try {
      if (cover) this.spikeCoverShow();
      await this.probe(`${tag} 1 opening the editor`);
      await this.appearanceMenu.open();
      await this.probe(
        `${tag} 1 editor open=${this.appearanceMenu.isEditorOpen()}, waiting for the patch`,
      );
      let status = this.editorPatch.status();
      for (let i = 0; i < 40 && status === 'pending'; i++) {
        await wait(500);
        status = this.editorPatch.status();
      }
      await this.probe(`${tag} 2 patch status ${status}`);
      if (status !== 'done') {
        await this.probe(
          `${tag} stop: the patch is not done, editor left open`,
        );
        return;
      }
      await wait(1000);
      await this.spikeProbeAppearanceDiff('K editor patched');
      this.spikeAutoConfirming = true;
      await this.probe(`${tag} 3 confirming`);
      const confirmed = this.appearanceMenu.spikeConfirmEditor();
      await this.probe(`${tag} 3 confirm called=${confirmed}`);
      for (let i = 0; i < 20 && this.appearanceMenu.isEditorOpen(); i++) {
        await wait(500);
      }
      await this.probe(
        `${tag} 4 editor open=${this.appearanceMenu.isEditorOpen()} after confirm`,
      );
      await wait(3000);
      this.spikeAutoConfirming = false;
      await this.spikeProbeAppearanceDiff('K after confirm');
      await this.probe(`${tag} done`);
    } catch (error) {
      this.spikeAutoConfirming = false;
      await this.probe(`${tag} failed ${this.describeError(error)}`);
    } finally {
      if (cover) this.spikeCoverHide('editor pass over');
    }
  }

  private spikeCoverTimer?: ReturnType<typeof setTimeout>;

  /**
   * SPIKE, throwaway, test L: shows the FreeRoam loading screen of the
   * browser. It hides by itself after 40 s, whatever happens.
   */
  private spikeCoverShow(): void {
    try {
      browser.loadingOverlay.show.trigger();
      void this.probe('[spike-L] cover shown');
    } catch (error) {
      void this.probe(`[spike-L] show failed ${this.describeError(error)}`);
    }
    clearTimeout(this.spikeCoverTimer);
    this.spikeCoverTimer = setTimeout(
      () => this.spikeCoverHide('40 s safety'),
      40_000,
    );
  }

  private spikeCoverHide(reason: string): void {
    clearTimeout(this.spikeCoverTimer);
    this.spikeCoverTimer = undefined;
    try {
      browser.loadingOverlay.hide.trigger();
      void this.probe(`[spike-L] cover hidden (${reason})`);
    } catch (error) {
      void this.probe(`[spike-L] hide failed ${this.describeError(error)}`);
    }
  }

  /**
   * SPIKE, throwaway, test G: asks the customization system to apply the
   * saved options to the world puppet, the way the mirror's Confirm does,
   * outside the editor. Step by step, a probe before each native call, and
   * nothing is applied while the option lists are empty.
   */
  private async spikeApplyOptionsOutsideEditor(): Promise<void> {
    const tag = '[spike-G]';
    const wait = (ms: number) =>
      new Promise<void>((resolve) => setTimeout(resolve, ms));
    const count = (system: gameuiICharacterCustomizationSystem) => {
      const lists = readOptionLists(system);
      return {
        total: lists.head.length + lists.body.length + lists.arms.length,
        text: `head=${lists.head.length} body=${lists.body.length} arms=${lists.arms.length}`,
      };
    };
    try {
      const saved = this.savedProfile?.options ?? [];
      await this.probe(`${tag} saved options: ${saved.length}`);
      if (saved.length === 0) return;
      const system = this.getCustomizationSystem();
      if (!system) {
        await this.probe(`${tag} no customization system`);
        return;
      }
      const native = system as unknown as {
        InitializeOptionsFromFinalizedState(): void;
        ReFinalizeState(): boolean;
        SetCustomizationOptionsResource(puppet: unknown, isMale: boolean): void;
        HasCharacterCustomizationComponent(puppet: unknown): boolean;
      };
      await this.probe(`${tag} 1 lists as-is: ${count(system).text}`);

      // Spike H: bind the options to the world puppet first.
      const player = mp.game.GetPlayer();
      const state = this.safe(() => system.GetState());
      const isMale = state
        ? this.safe(() => state.IsBodyGenderMale())
        : undefined;
      await this.probe(
        `[spike-H] player ${player ? 'found' : 'missing'}, body male ${String(isMale)}`,
      );
      if (!player) return;
      const hasComponent = this.safe(() =>
        native.HasCharacterCustomizationComponent(player),
      );
      await this.probe(
        `[spike-H] HasCharacterCustomizationComponent ${String(hasComponent)}`,
      );
      await this.probe('[spike-H] calling SetCustomizationOptionsResource');
      native.SetCustomizationOptionsResource(player, isMale !== false);
      await wait(1000);
      await this.probe(`[spike-H] lists after bind: ${count(system).text}`);

      // Spike I: does the head list fill later, or after a second bind?
      const headCount = () => readOptionLists(system).head.length;
      const headNames = () =>
        readOptionLists(system)
          .head.slice(0, 5)
          .map((option) => String(this.safe(() => option.info.name) ?? '?'))
          .join(', ');
      await this.probe(`[spike-I] head options now: ${headNames()}`);
      const poll = async (label: string, seconds: number) => {
        const seen: string[] = [];
        let last = -1;
        for (let second = 1; second <= seconds; second++) {
          await wait(1000);
          const now = headCount();
          if (now !== last) seen.push(`${second}s head=${now}`);
          last = now;
          if (now > 1) break;
        }
        await this.probe(`[spike-I] ${label}: ${seen.join(' | ')}`);
        return last;
      };
      let head = await poll('poll after bind', 10);
      if (head <= 1) {
        await this.probe('[spike-I] second SetCustomizationOptionsResource');
        native.SetCustomizationOptionsResource(player, isMale !== false);
        head = await poll('poll after the second bind', 5);
      }
      if (head <= 1) {
        await this.probe('[spike-I] init, then a third bind');
        native.InitializeOptionsFromFinalizedState();
        await wait(500);
        native.SetCustomizationOptionsResource(player, isMale !== false);
        head = await poll('poll after init and bind', 5);
      }
      await this.probe(
        `[spike-I] head=${head}: ${headNames()} | lists ${count(system).text}`,
      );

      await this.probe(`${tag} 2 calling InitializeOptionsFromFinalizedState`);
      native.InitializeOptionsFromFinalizedState();
      await wait(500);
      const filled = count(system);
      await this.probe(`${tag} 2 lists after init: ${filled.text}`);
      if (filled.total === 0) {
        await this.probe(
          `${tag} stop: the lists stay empty outside the editor`,
        );
        return;
      }

      await this.probe(`${tag} 3 calling ApplyChangeToOption on saved options`);
      const report = applySavedOptions(system, saved);
      await this.probe(
        `${tag} 3 applied ${report.applied}, unchanged ${report.unchanged}, failed ${report.failed}: ${report.sample.join(', ')}`,
      );
      await wait(2000);
      await this.spikeProbeAppearanceDiff('G after ApplyChangeToOption');

      await this.probe(`${tag} 4 calling ReFinalizeState`);
      const result = native.ReFinalizeState();
      await this.probe(`${tag} 4 ReFinalizeState returned ${String(result)}`);
      await wait(3000);
      await this.spikeProbeAppearanceDiff('G after ReFinalizeState');
      await this.probe(`${tag} done`);

      // Spike J: wait for the third-person head (the bike), then apply all.
      await this.probe('[spike-J] waiting up to 3 min for the head options');
      let found = 0;
      for (let tick = 1; tick <= 90; tick++) {
        await wait(2000);
        native.SetCustomizationOptionsResource(player, isMale !== false);
        await wait(300);
        found = headCount();
        if (found > 1) {
          await this.probe(
            `[spike-J] ${tick * 2}s head=${found}: ${headNames()} | lists ${count(system).text}`,
          );
          break;
        }
        if (tick % 15 === 0) {
          await this.probe(`[spike-J] ${tick * 2}s still head=${found}`);
        }
      }
      if (found <= 1) {
        await this.probe('[spike-J] stop: no head options in 3 min');
        return;
      }
      native.InitializeOptionsFromFinalizedState();
      await wait(500);
      await this.probe(`[spike-J] lists after init: ${count(system).text}`);
      const reportJ = applySavedOptions(system, saved);
      await this.probe(
        `[spike-J] applied ${reportJ.applied}, unchanged ${reportJ.unchanged}, failed ${reportJ.failed}: ${reportJ.sample.join(', ')}`,
      );
      await wait(2000);
      await this.spikeProbeAppearanceDiff('J after ApplyChangeToOption');
      const resultJ = native.ReFinalizeState();
      await this.probe(`[spike-J] ReFinalizeState returned ${String(resultJ)}`);
      await wait(3000);
      await this.spikeProbeAppearanceDiff('J after ReFinalizeState');
      await this.spikeWatchVariants(20);
      await this.spikeProbeAppearanceDiff('J 20s later');
      await this.probe('[spike-J] done');
    } catch (error) {
      await this.probe(`${tag} failed ${this.describeError(error)}`);
    }
  }

  /**
   * SPIKE, throwaway, test D: reads every variant once a second and reports
   * the first change of each component, with the elapsed seconds. It shows
   * when something puts the old colors back.
   */
  private async spikeWatchVariants(seconds: number): Promise<void> {
    const tag = '[spike-D watch]';
    const read = () => {
      const state = new Map<string, string>();
      const seen = new Map<string, number>();
      for (const { name, component } of this.spikeMeshComponents()) {
        const occurrence = seen.get(name) ?? 0;
        seen.set(name, occurrence + 1);
        state.set(
          `${name}#${occurrence}`,
          `${this.readMeshAppearance(component) || this.readAppearanceNameMethod(component)} ${this.readEnabled(component) ? 'on' : 'off'}`,
        );
      }
      return state;
    };
    const start = read();
    const changes: string[] = [];
    const reported = new Set<string>();
    for (let second = 1; second <= seconds; second++) {
      await new Promise<void>((resolve) => setTimeout(resolve, 1000));
      const now = read();
      for (const [key, value] of now) {
        const old = start.get(key);
        if (old !== undefined && old !== value && !reported.has(key)) {
          reported.add(key);
          changes.push(`${second}s ${key}: ${old} => ${value}`);
        }
      }
      if (now.size !== start.size && !reported.has('#size')) {
        reported.add('#size');
        changes.push(`${second}s count ${start.size} => ${now.size}`);
      }
    }
    await this.probe(`${tag} ${changes.length} changes in ${seconds}s`);
    await this.sendChunks(tag, changes);
  }

  /** SPIKE, throwaway: the bindings of a component, each read announced. */
  private async spikeReadBindings(
    component: entIComponent,
    label: string,
  ): Promise<{
    skin: string;
    parentClass: string;
    parentBind: string;
    parentSlot: string;
  }> {
    const result = {
      skin: '',
      parentClass: '',
      parentBind: '',
      parentSlot: '',
    };
    const raw = component as unknown as Record<string, unknown>;
    await this.probe(`[spike-D] ${label}: reading skinning`);
    const skinning = this.safe(() => raw.skinning) as
      | Record<string, unknown>
      | undefined;
    if (skinning) {
      await this.probe(`[spike-D] ${label}: reading skinning.bindName`);
      result.skin = String(this.safe(() => skinning.bindName) ?? '');
    }
    await this.probe(`[spike-D] ${label}: reading parentTransform`);
    const parent = this.safe(() => raw.parentTransform) as
      | (Record<string, unknown> & { GetClassName?: () => string })
      | undefined;
    if (parent) {
      result.parentClass = String(
        this.safe(() => parent.GetClassName?.()) ?? '?',
      );
      result.parentBind = String(this.safe(() => parent.bindName) ?? '');
      result.parentSlot = String(this.safe(() => parent.slotName) ?? '');
    }
    await this.probe(
      `[spike-D] ${label}: skin=${result.skin} parent=${result.parentClass} ${result.parentBind} ${result.parentSlot}`,
    );
    return result;
  }

  /** SPIKE, throwaway: the visual mesh components of the player, by index. */
  private spikeMeshComponents(): {
    index: number;
    name: string;
    component: entIComponent;
  }[] {
    const player = this.getPlayablePuppet();
    if (!player) return [];
    const result: { index: number; name: string; component: entIComponent }[] =
      [];
    const components = player.GetComponents();
    for (let index = 0; index < components.length; index++) {
      if (UNSAFE_COMPONENT_INDEXES.has(index)) continue;
      const component = components[index];
      if (!component) continue;
      const className = this.safe(() => component.GetClassName());
      if (typeof className !== 'string' || !className.includes('MeshComponent'))
        continue;
      result.push({
        index,
        name: this.readComponentName(component, index),
        component,
      });
    }
    return result;
  }

  /**
   * SPIKE, throwaway, test A: puts the saved variant back on every component
   * present on both sides, matched by name and by occurrence of that name.
   * The hair is left to `restoreWorldHair`.
   */
  private async spikeApplyVariants(): Promise<void> {
    const tag = '[spike-A]';
    try {
      const saved = this.savedProfile?.appearance?.components ?? [];
      const seen = new Map<string, number>();
      const attempted: {
        component: entIComponent;
        name: string;
        target: string;
      }[] = [];
      const failed: string[] = [];
      for (const { name, component } of this.spikeMeshComponents()) {
        const occurrence = seen.get(name) ?? 0;
        seen.set(name, occurrence + 1);
        if (name.startsWith('hh_')) continue;
        const target = saved.filter((entry) => entry.componentName === name)[
          occurrence
        ];
        if (!target?.appearanceName) continue;
        const current =
          this.readMeshAppearance(component) ||
          this.readAppearanceNameMethod(component);
        if (current === target.appearanceName) continue;
        await this.probe(
          `${tag} ${name}: ${current} -> ${target.appearanceName}`,
        );
        try {
          component.ChangeAppearance(target.appearanceName, true);
          attempted.push({ component, name, target: target.appearanceName });
        } catch (error) {
          failed.push(`${name} threw ${this.describeError(error)}`);
        }
      }
      await new Promise<void>((resolve) => setTimeout(resolve, 1000));
      const notMatching = attempted
        .filter(({ component, target }) => {
          const now =
            this.readMeshAppearance(component) ||
            this.readAppearanceNameMethod(component);
          return now !== target;
        })
        .map(({ name }) => name);
      await this.probe(
        `${tag} done: attempted ${attempted.length}, threw ${failed.length}, not matching after 1s ${notMatching.length} ${notMatching.join(', ')} ${failed.join(', ')}`,
      );
    } catch (error) {
      await this.probe(`${tag} failed ${this.describeError(error)}`);
    }
  }

  /** SPIKE, throwaway: mesh path, else morph resource path, else ''. */
  private spikeReadResourcePath(component: entIComponent): string {
    const mesh = readHairMesh(component)?.meshPath;
    if (mesh) return mesh;
    return (
      this.safe(() => {
        const ref = (component as unknown as { morphResource?: unknown })
          .morphResource;
        return ref
          ? mp.game.redResourceReferenceScriptToken.ToString(ref as never)
          : '';
      }) ?? ''
    );
  }

  /**
   * SPIKE, throwaway, test E: replays the editor recipe on the world puppet
   * without adding any component (an added one is not bound to the skeleton).
   *
   * Matching, in passes: name + path + chunk mask, name + path, path + class,
   * then name by order. A saved piece with no live match takes a live piece
   * of the same class that is left over, or whose target is disabled: the
   * piece gets the saved resource, variant and state. Left-over live pieces
   * are toggled off.
   */
  private async spikeReplayRecipe(stage: string): Promise<void> {
    const tag = `[spike-E] ${stage}`;
    try {
      const saved = this.savedProfile?.appearance?.components ?? [];
      const withPath = saved.filter(
        (entry) => entry.meshPath && !isMainHairName(entry.componentName),
      ).length;
      if (withPath === 0) {
        await this.probe(`${tag} skipped: the profile has no resource paths`);
        return;
      }
      type Saved = (typeof saved)[number];
      type Live = {
        name: string;
        component: entIComponent;
        className: string;
        path: string;
        chunkMask: number;
      };
      const live: Live[] = this.spikeMeshComponents().map(
        ({ name, component }) => ({
          name,
          component,
          className: String(this.safe(() => component.GetClassName()) ?? ''),
          path: this.spikeReadResourcePath(component),
          chunkMask: this.readChunkMask(component),
        }),
      );

      const pairs = new Map<Live, Saved>();
      const freeSaved = new Set<Saved>(saved);
      const pass = (test: (l: Live, s: Saved) => boolean) => {
        for (const l of live) {
          if (pairs.has(l)) continue;
          for (const s of freeSaved) {
            if (!test(l, s)) continue;
            pairs.set(l, s);
            freeSaved.delete(s);
            break;
          }
        }
      };
      pass(
        (l, s) =>
          l.name === s.componentName &&
          !!s.meshPath &&
          l.path === s.meshPath &&
          l.chunkMask === s.chunkMask,
      );
      pass(
        (l, s) =>
          l.name === s.componentName && !!s.meshPath && l.path === s.meshPath,
      );
      pass(
        (l, s) =>
          !!s.meshPath &&
          l.path === s.meshPath &&
          l.className === s.componentClass,
      );
      pass((l, s) => l.name === s.componentName);

      // Pool: left-over live pieces first, then pieces whose target is off.
      const pool: Live[] = [
        ...live.filter((l) => !pairs.has(l)),
        ...live.filter((l) => pairs.get(l)?.enabled === false),
      ];
      const report: string[] = [];
      const missing = [...freeSaved].filter((s) => s.enabled);
      for (const s of missing) {
        if (!s.meshPath) {
          report.push(`miss ${s.componentName}: no path`);
          continue;
        }
        const index = pool.findIndex((l) => l.className === s.componentClass);
        if (index < 0) {
          report.push(`miss ${s.componentName}: no ${s.componentClass} left`);
          continue;
        }
        const [l] = pool.splice(index, 1);
        if (!l) continue;
        const old = pairs.get(l);
        if (old) report.push(`reuse drops ${old.componentName} (off)`);
        pairs.set(l, s);
        report.push(`reuse ${l.name} -> ${s.componentName}`);
      }
      const leftOver = new Set(pool.filter((l) => !pairs.has(l)));

      const changed: { l: Live; s: Saved }[] = [];
      for (const l of live) {
        const s = pairs.get(l);
        if (!s) continue;
        if (s.meshPath && l.path && s.meshPath !== l.path) {
          await this.probe(`${tag} ChangeResource ${l.name} -> ${s.meshPath}`);
          try {
            const ref = mp.game.redResourceReferenceScriptToken.FromString(
              s.meshPath,
            );
            l.component.ChangeResource(ref as never, true);
            changed.push({ l, s });
          } catch (error) {
            report.push(`res ${l.name} threw ${this.describeError(error)}`);
          }
        }
      }
      await new Promise<void>((resolve) => setTimeout(resolve, 500));

      let variants = 0;
      let toggles = 0;
      for (const l of live) {
        const s = pairs.get(l);
        const enabled = this.readEnabled(l.component);
        try {
          if (!s || leftOver.has(l)) {
            if (enabled) {
              l.component.Toggle(false);
              report.push(`off ${l.name}`);
            }
            continue;
          }
          const current =
            this.readMeshAppearance(l.component) ||
            this.readAppearanceNameMethod(l.component);
          if (s.appearanceName && current !== s.appearanceName) {
            l.component.ChangeAppearance(s.appearanceName, true);
            variants++;
          }
          if (s.enabled !== enabled) {
            l.component.Toggle(s.enabled);
            toggles++;
          }
        } catch (error) {
          report.push(`apply ${l.name} threw ${this.describeError(error)}`);
        }
      }
      for (const { l, s } of changed) {
        const now = this.spikeReadResourcePath(l.component);
        if (now !== s.meshPath) report.push(`res ${l.name} not applied`);
      }
      report.push(
        `pairs ${pairs.size}/${saved.length}, resources ${changed.length}, variants ${variants}, toggles ${toggles}, unmatched saved off ${[...freeSaved].filter((s) => !s.enabled).length}`,
      );
      await this.sendChunks(tag, report);
      await this.probe(`${tag} done`);
    } catch (error) {
      await this.probe(`${tag} failed ${this.describeError(error)}`);
    }
  }
  /** SPIKE, throwaway: the launch state kept for the comparison after confirm. */
  private spikeLaunchDump: Map<string, string> | null = null;

  /**
   * SPIKE, throwaway, test B+: reads every visual component (variant,
   * enabled, mesh or morph resource path). Each resource read is announced
   * first: if the game crashes, the last announcement names the component.
   */
  private async spikeDump(stage: string): Promise<Map<string, string>> {
    const tag = `[spike-dump] ${stage}`;
    const dump = new Map<string, string>();
    const seen = new Map<string, number>();
    for (const { index, name, component } of this.spikeMeshComponents()) {
      const occurrence = seen.get(name) ?? 0;
      seen.set(name, occurrence + 1);
      const appearance =
        this.readMeshAppearance(component) ||
        this.readAppearanceNameMethod(component);
      let path = readHairMesh(component)?.meshPath ?? '';
      if (!path) {
        await this.probe(`${tag} reading morphResource ${index} ${name}`);
        path =
          this.safe(() => {
            const ref = (component as unknown as { morphResource?: unknown })
              .morphResource;
            return ref
              ? mp.game.redResourceReferenceScriptToken.ToString(ref as never)
              : '';
          }) ?? '';
      }
      const short = (path || '(none)').replace(/^base\\characters\\/, '');
      dump.set(
        `${name}#${occurrence}`,
        `${appearance} ${this.readEnabled(component) ? 'on' : 'off'} ${short}`,
      );
    }
    await this.sendChunks(
      `${tag}`,
      [...dump.entries()].map(([key, value]) => `${key}=${value}`),
    );
    await this.probe(`${tag} done: ${dump.size} read`);
    return dump;
  }

  /**
   * SPIKE, throwaway, test F: every option of the editor with its fields,
   * read synchronously while the editor is alive. Read-only.
   */
  private spikeReadOptionsDetail(): string[] {
    const system = this.getCustomizationSystem();
    if (!system) return ['no customization system'];
    const lists = readOptionLists(system);
    const lines = [
      `head=${lists.head.length} body=${lists.body.length} arms=${lists.arms.length}`,
    ];
    const flag = (value: unknown) =>
      value === true ? '1' : value === false ? '0' : '?';
    for (const [category, list] of Object.entries(lists)) {
      list.forEach((option, slot) => {
        const raw = option as unknown as Record<string, unknown>;
        const info = this.safe(() => raw.info) as
          | Record<string, unknown>
          | undefined;
        const name = String(this.safe(() => info?.name) ?? '?');
        const part = String(this.safe(() => raw.bodyPart) ?? '?');
        const curr = String(this.safe(() => raw.currIndex) ?? '?');
        const prev = String(this.safe(() => raw.prevIndex) ?? '?');
        lines.push(
          `${category}#${slot} ${name} part=${part} idx=${prev}>${curr} act=${flag(this.safe(() => raw.isActive))} edit=${flag(this.safe(() => raw.isEditable))} cens=${flag(this.safe(() => raw.isCensored))}`,
        );
      });
    }
    return lines;
  }

  /** SPIKE, throwaway: the launch state against the state after a confirm. */
  private async spikeCompareAfterConfirm(): Promise<void> {
    const after = await this.spikeDump('after confirm');
    const before = this.spikeLaunchDump;
    if (!before) {
      await this.probe('[spike-compare] no launch dump');
      return;
    }
    const lines: string[] = [];
    for (const [key, value] of after) {
      const old = before.get(key);
      if (old === undefined) lines.push(`+ ${key}=${value}`);
      else if (old !== value) lines.push(`~ ${key}: ${old} => ${value}`);
    }
    for (const [key, value] of before) {
      if (!after.has(key)) lines.push(`- ${key}=${value}`);
    }
    await this.probe(`[spike-compare] ${lines.length} differences`);
    await this.sendChunks('[spike-compare]', lines);
  }

  private async sendChunks(tag: string, items: string[]): Promise<void> {
    let line = '';
    for (const item of items) {
      if (line && line.length + item.length > 440) {
        await this.probe(`${tag} ${line}`);
        line = '';
      }
      line = line ? `${line} | ${item}` : item;
    }
    if (line) await this.probe(`${tag} ${line}`);
  }

  /**
   * SPIKE, throwaway: compares the mesh components of the world puppet to the
   * saved profile and writes the differences on the diagnostic channel. Only
   * the reads already used by the capture are made.
   */
  private async spikeProbeAppearanceDiff(stage: string): Promise<void> {
    const tag = `[appearance-diff] ${stage}`;
    try {
      const saved = this.savedProfile?.appearance?.components ?? [];
      const player = this.getPlayablePuppet();
      if (!player) {
        await this.probe(`${tag}: no puppet`);
        return;
      }
      type Live = { appearance: string; enabled: boolean; mesh?: string };
      const live = new Map<string, Live>();
      const components = player.GetComponents();
      for (let index = 0; index < components.length; index++) {
        if (UNSAFE_COMPONENT_INDEXES.has(index)) continue;
        const component = components[index];
        if (!component) continue;
        const className = this.safe(() => component.GetClassName());
        if (
          typeof className !== 'string' ||
          !className.includes('MeshComponent')
        )
          continue;
        const name = this.readComponentName(component, index);
        const appearance =
          this.readMeshAppearance(component) ||
          this.readAppearanceNameMethod(component);
        const mesh = isMainHairName(name)
          ? readHairMesh(component)?.meshPath
          : undefined;
        live.set(name, {
          appearance,
          enabled: this.readEnabled(component),
          mesh,
        });
      }

      const savedNames = new Set(saved.map((entry) => entry.componentName));
      const missing = saved
        .filter((entry) => !live.has(entry.componentName))
        .map((entry) => `${entry.componentName}=${entry.appearanceName}`);
      const extra = [...live.entries()]
        .filter(([name]) => !savedNames.has(name))
        .map(([name, entry]) => `${name}=${entry.appearance}`);
      const changed: string[] = [];
      for (const entry of saved) {
        const current = live.get(entry.componentName);
        if (!current) continue;
        if (current.appearance !== entry.appearanceName)
          changed.push(
            `${entry.componentName}:${entry.appearanceName}->${current.appearance}`,
          );
        if (current.enabled !== entry.enabled)
          changed.push(
            `${entry.componentName}:enabled ${entry.enabled}->${current.enabled}`,
          );
        if (
          current.mesh !== undefined &&
          entry.meshPath &&
          current.mesh !== entry.meshPath
        )
          changed.push(
            `${entry.componentName}:mesh ${entry.meshPath}->${current.mesh}`,
          );
      }

      await this.probe(
        `${tag}: live ${live.size}, saved ${saved.length}, missing ${missing.length}, extra ${extra.length}, changed ${changed.length}`,
      );
      for (const [label, items] of [
        ['missing', missing],
        ['extra', extra],
        ['changed', changed],
      ] as const) {
        let line = '';
        for (const item of items) {
          if (line && line.length + item.length > 440) {
            await this.probe(`${tag} ${label}: ${line}`);
            line = '';
          }
          line = line ? `${line}, ${item}` : item;
        }
        if (line) await this.probe(`${tag} ${label}: ${line}`);
      }
    } catch (error) {
      await this.probe(`${tag}: failed ${this.describeError(error)}`);
    }
  }

  /**
   * Puts the saved hair mesh back on the playable character. One diagnostic
   * line tells the outcome. Never throws.
   */
  async restoreWorldHair(reason: string): Promise<void> {
    try {
      const target = savedHairMesh(this.savedProfile);
      if (!target) {
        await this.probe(
          `[appearance] hair (${reason}): skipped: no saved hair mesh`,
        );
        return;
      }
      const player = this.getPlayablePuppet();
      const component = player ? findHairComponent(player) : undefined;
      if (!component) {
        await this.probe(
          `[appearance] hair (${reason}): skipped: no hair component`,
        );
        return;
      }
      const result = await applyHairMesh(component, target);
      await this.probe(
        `[appearance] hair (${reason}): ${result} ${target.meshPath}`,
      );
    } catch (error) {
      await this.probe(
        `[appearance] hair (${reason}): failed ${this.describeError(error)}`,
      );
    }
  }

  /** The hair mesh of the playable character, read the proven safe way. */
  private async readPlayerHairMesh(): Promise<HairMesh | undefined> {
    const player = this.getPlayablePuppet();
    const component = player ? findHairComponent(player) : undefined;
    if (!component) return undefined;
    await this.probe('phase A: reading the hair mesh path');
    return readHairMesh(component);
  }

  /**
   * Phase A: the identity of the visual components of the player puppet.
   */
  private async captureComponents(): Promise<CapturedComponent[]> {
    const player = this.getPlayablePuppet();
    if (!player) {
      this.logger.warn('The player puppet is not available yet');
      return [];
    }

    await this.probe('reading the components of the player puppet');
    const components = player.GetComponents();
    const captured: CapturedComponent[] = [];

    for (let index = 0; index < components.length; index++) {
      if (UNSAFE_COMPONENT_INDEXES.has(index)) {
        this.logger.info(
          `Appearance probe ${index + 1}/${components.length}: skipped, the handle is known to crash the native bridge`,
        );
        continue;
      }

      const component = components[index];
      if (!component) continue;

      const className = this.safe(() => component.GetClassName());
      if (typeof className !== 'string' || !className) continue;
      // Only the visual mesh components carry the appearance of the character.
      if (!className.includes('MeshComponent')) continue;

      const componentName = this.readComponentName(component, index);
      const componentId = await this.readComponentId(component, index);
      const chunkMask = this.readChunkMask(component);
      const enabled = this.readEnabled(component);

      captured.push({
        component,
        componentName,
        componentId,
        componentClass: className,
        chunkMask,
        enabled,
      });
    }

    return captured;
  }

  /**
   * Phase B: the appearance name of every visual component.
   *
   * Three ways of reading it are tried, from the safest to the riskiest:
   * the `meshAppearance` field of the concrete mesh class, the
   * `GetAppearanceName()` method, then the `appearanceName` field of the
   * base class. Each one is announced separately: the last announcement in
   * the server log is the call that crashed the game.
   */
  private async captureAppearanceNames(
    snapshot: CharacterAppearanceSnapshot,
    captured: CapturedComponent[],
  ): Promise<CharacterAppearanceSnapshot | null> {
    const components = snapshot.components;

    for (let index = 0; index < captured.length; index++) {
      const entry = captured[index];
      if (!entry) continue;
      const saved = components[index];
      if (!saved) continue;

      const label = `component ${index} (${entry.componentClass})`;
      let appearanceName = '';

      await this.probe(`${label}: reading the meshAppearance field`);
      appearanceName = this.readMeshAppearance(entry.component);

      if (!appearanceName) {
        await this.probe(`${label}: calling GetAppearanceName`);
        appearanceName = this.readAppearanceNameMethod(entry.component);
      }

      if (!appearanceName) {
        await this.probe(`${label}: reading the appearanceName field`);
        appearanceName = this.readAppearanceNameField(entry.component);
      }

      // A name read in phase A (the hair variant) is kept when this read fails.
      saved.appearanceName = appearanceName || saved.appearanceName;
      if (!saved.appearanceName) {
        this.logger.warn(`${label}: no appearance name could be read`);
      }

      // SPIKE C: the resource path is read on every component (mesh, else
      // morph resource), both reads proven safe on all of them.
      await this.probe(`component ${index}: reading the resource path`);
      saved.meshPath =
        this.spikeReadResourcePath(entry.component) || saved.meshPath;
    }

    return { ...snapshot, capturedAt: new Date().toISOString() };
  }

  /**
   * The morph weights are not captured.
   *
   * Two ways of reading them were considered and both were dropped:
   *
   * - `entEntity.GetMorphWeights()` does not exist in the generated game
   *   types. Calling it on the bridge was the last operation of the previous
   *   run, right before the client died.
   * - `component.appearancePath` goes through the resource layer of the game
   *   and crashes the client (the component named `legs` was enough to kill
   *   the process on the 18/11). The mesh path of the hair is read safely
   *   with `redResourceReferenceScriptToken.ToString(component.mesh)`, see
   *   `hair-mesh.ts`.
   *
   * The morphs are not lost by that: a morph target component carries the
   * name of the active morph in its `meshAppearance` field, and that name is
   * captured with the other appearance names. It is what CyberMP replicates
   * in the `morphs` group of the `playerAppearanceChange` payload, and the
   * server matched the 21 morph components of the snapshot with the 21
   * replicated entries on the last run.
   */

  /**
   * `entIComponent.id` is the identifier of a component. It is the only
   * stable key: several components share the same name (three of them are
   * named `he_000_pma__basehead`), and matching them by name alone applies the
   * appearance of one of them to another.
   */
  private async readComponentId(
    component: entIComponent,
    index: number,
  ): Promise<string> {
    await this.probe(`component ${index}: reading the id field`);
    const id = this.safe(() => component.id);
    return typeof id === 'string' ? id : '';
  }

  /**
   * Returns the puppet of the player, and only the player: the mannequin used
   * by the customization mirror is a different entity and is never touched.
   */
  private getPlayablePuppet(): entEntity | null {
    const player = mp.game.GetPlayer();
    if (!player) return null;

    try {
      if (!player.IsA('PlayerPuppet')) {
        this.logger.warn(
          'The local entity is not a PlayerPuppet, the appearance restore is skipped',
        );
        return null;
      }
      if (!player.IsControlledByLocalPeer()) {
        this.logger.warn(
          'The local entity is not controlled by the local peer, the appearance restore is skipped',
        );
        return null;
      }
    } catch (error) {
      this.logger.warn('Could not verify the local player entity', error);
      return null;
    }

    return player;
  }

  /**
   * Waits for CyberMP to expose the spawned local player puppet.
   */
  private async waitForPlayablePuppet(
    timeoutMs: number,
  ): Promise<entEntity | null> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const player = this.getPlayablePuppet();
      if (player) return player;
      await new Promise<void>((resolve) => setTimeout(resolve, 100));
    }
    return this.getPlayablePuppet();
  }

  private scheduleCapture(reason: string): void {
    // The game applies the confirmed appearance after the editor is closed,
    // and rebuilds the head of the character: reading the components while
    // that transition is still running captures a mix of the old and the
    // new hairstyle (the shadows of the previous hairstyle were captured
    // with the new one on the 18/11). The capture waits for the puppet to
    // settle.
    setTimeout(() => {
      void this.captureAndSave(reason)
        .catch((error) => {
          this.logger.warn('Could not capture the character appearance', error);
        })
        .then(() => this.spikeCompareAfterConfirm());
    }, 5000);
  }

  /**
   * Announces a native call before it runs. The message is sent to the
   * server, so the trail of the last call survives a crash of the game.
   */
  async probe(step: string): Promise<void> {
    this.logger.info(`Appearance probe: ${step}`);
    try {
      await server.characterProfile.report.call(step.slice(0, 512));
    } catch {
      // The diagnostic channel is optional: never let it break a capture.
    }
  }

  private readComponentName(component: entIComponent, index: number): string {
    // The `name` field is read first: a plain field read is safer than a
    // native method call on the bridge.
    const field = this.safe(() => component.name);
    if (typeof field === 'string' && field) return field;
    const name = this.safe(() => component.GetName());
    if (typeof name === 'string' && name) return name;
    return index >= 0 ? `component_${index}` : '';
  }

  /** `meshAppearance` is the field of the concrete mesh classes. */
  private readMeshAppearance(component: entIComponent): string {
    const value = this.safe(
      () =>
        (component as unknown as { meshAppearance?: string }).meshAppearance,
    );
    return typeof value === 'string' ? value : '';
  }

  /** `GetAppearanceName()` is the method of the base component class. */
  private readAppearanceNameMethod(component: entIComponent): string {
    const value = this.safe(() => component.GetAppearanceName());
    return typeof value === 'string' ? value : '';
  }

  /** `appearanceName` is the field of the base component class. */
  private readAppearanceNameField(component: entIComponent): string {
    const value = this.safe(
      () =>
        (component as unknown as { appearanceName?: string }).appearanceName,
    );
    return typeof value === 'string' ? value : '';
  }

  private readChunkMask(component: entIComponent): number {
    const chunkMask = this.safe(
      () => (component as unknown as { chunkMask?: number }).chunkMask,
    );
    return typeof chunkMask === 'number' && Number.isSafeInteger(chunkMask)
      ? chunkMask
      : 0;
  }

  private readEnabled(component: entIComponent): boolean {
    const enabled = this.safe(() => component.IsEnabled());
    return typeof enabled === 'boolean' ? enabled : true;
  }

  private safe<T>(read: () => T): T | undefined {
    try {
      return read();
    } catch (error) {
      this.logger.warn(`Native call failed: ${this.describeError(error)}`);
      return undefined;
    }
  }

  private describeError(error: unknown): string {
    if (error instanceof Error) return `${error.name}: ${error.message}`;
    try {
      return String(error);
    } catch {
      return 'unprintable error';
    }
  }
}
