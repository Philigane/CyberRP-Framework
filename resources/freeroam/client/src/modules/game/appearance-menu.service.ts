import type {
  characterCreationBodyMorphMenu,
  gameuiInGameMenuGameController,
  MenuScenario_CharacterCustomizationMirror,
} from '@cybermp/client-types/game';
import { eager } from '@freeroam/inversify';
import { injectable, postConstruct } from 'inversify';
import { mp } from '../../mp';

@eager()
@injectable()
export class GAppearanceMenuService {
  private inGameMenu?: gameuiInGameMenuGameController;
  private bodyMorphMenu?: characterCreationBodyMorphMenu;
  private pendingRequests: Array<() => void> = [];
  private mirrorScenario?: MenuScenario_CharacterCustomizationMirror;
  private mirrorPuppetReady = false;
  private customizationClosedListeners: Array<() => void> = [];
  private customizationAcceptedListeners: Array<() => void> = [];
  private editorPuppetReadyListeners: Array<() => void> = [];
  private editorEnteredListeners: Array<() => void> = [];
  private mirrorWasEntered = false;

  @postConstruct()
  private init() {
    mp.game.onInit(() => {
      mp.game.observeRaw(
        'gameuiInGameMenuGameController',
        'RegisterGlobalBlackboards',
        (self) => {
          this.inGameMenu = self;
        },
      );

      mp.game.observeAfter(
        'characterCreationBodyMorphMenu',
        'OnInitialize',
        (self) => {
          this.bodyMorphMenu = self;
        },
      );

      mp.game.observeAfter(
        'characterCreationBodyMorphMenu',
        'OnUninitialize',
        () => {
          this.bodyMorphMenu = undefined;
        },
      );

      // The native confirmation of the editor. Observing it catches every
      // way the player can confirm: the key bound by the game itself. The
      // confirmed values are held by the customization system of the game at
      // that moment, while the editor is still alive.
      mp.game.observeAfter(
        'characterCreationBodyMorphMenu',
        'ConfirmCustomizedCharacter',
        () => {
          for (const listener of this.customizationAcceptedListeners) {
            try {
              listener();
            } catch {
              // A listener failure must not keep the editor open.
            }
          }
        },
      );

      mp.game.observeAfter(
        'MenuScenario_PauseMenu',
        'OnEnterScenario',
        (self) => {
          if (this.pendingRequests.length > 0) {
            self.SwitchToScenario('MenuScenario_CharacterCustomizationMirror');
          }
        },
      );

      mp.game.observeAfter(
        'MenuScenario_CharacterCustomizationMirror',
        'OnEnterScenario',
        (self) => {
          const wasEntered = this.mirrorWasEntered;
          this.mirrorScenario = self;
          this.mirrorPuppetReady = false;
          this.mirrorWasEntered = true;
          if (!wasEntered) {
            // A new editor session: the listeners reset their per-session
            // state before the editor puppet is ready.
            for (const listener of this.editorEnteredListeners) {
              try {
                listener();
              } catch {
                // A listener failure must not break the editor.
              }
            }
          }
        },
      );

      mp.game.observeAfter(
        'MenuScenario_CharacterCustomizationMirror',
        'OnCCOPuppetReady',
        () => {
          this.mirrorPuppetReady = true;
          this.pendingRequests.shift()?.();
          for (const listener of this.editorPuppetReadyListeners) {
            try {
              listener();
            } catch {
              // A listener failure must not break the editor.
            }
          }
        },
      );

      mp.game.observeAfter(
        'MenuScenario_CharacterCustomizationMirror',
        'OnLeaveScenario',
        () => {
          const wasEntered = this.mirrorWasEntered;
          this.mirrorScenario = undefined;
          this.mirrorPuppetReady = false;
          this.mirrorWasEntered = false;
          if (wasEntered) {
            // The player closed the native editor. The confirmed appearance is
            // applied to the player puppet by the game itself, so the capture
            // can happen right after the scenario is left.
            for (const listener of this.customizationClosedListeners) {
              try {
                listener();
              } catch {
                // A listener failure must not keep the editor open.
              }
            }
          }
        },
      );
    });
  }

  /** True from the moment the native editor is entered until it is left. */
  isEditorOpen(): boolean {
    return this.mirrorWasEntered;
  }

  open(): Promise<void> {
    if (this.mirrorScenario && this.mirrorPuppetReady) {
      return Promise.resolve();
    }

    return new Promise<void>((resolve, reject) => {
      if (!this.mirrorScenario && !this.inGameMenu) {
        reject(new Error('Native appearance menu controller is not available'));
        return;
      }

      let timeout: ReturnType<typeof setTimeout>;
      const onEntered = () => {
        clearTimeout(timeout);
        resolve();
      };
      timeout = setTimeout(() => {
        const index = this.pendingRequests.indexOf(onEntered);
        if (index !== -1) this.pendingRequests.splice(index, 1);
        reject(new Error('Timed out opening the native appearance editor'));
      }, 10_000);

      this.pendingRequests.push(onEntered);
      if (this.mirrorScenario) {
        if (this.mirrorPuppetReady) this.pendingRequests.shift()?.();
      } else {
        this.inGameMenu?.SpawnMenuInstanceEvent('OnOpenPauseMenu');
      }
    });
  }

  /**
   * Registers a listener called every time the native customization editor
   * is left, whether the player confirmed or cancelled.
   */
  onCustomizationClosed(listener: () => void): void {
    this.customizationClosedListeners.push(listener);
  }

  /**
   * Registers a listener called right after the player confirmed an
   * appearance, while the native editor is still alive. The customization
   * system of the game holds the confirmed values at that moment.
   */
  onCustomizationAccepted(listener: () => void): void {
    this.customizationAcceptedListeners.push(listener);
  }

  /**
   * Registers a listener called once per editor session, when the native
   * editor is entered.
   */
  onEditorEntered(listener: () => void): void {
    this.editorEnteredListeners.push(listener);
  }

  /**
   * Registers a listener called when the puppet of the native editor is
   * ready.
   */
  onEditorPuppetReady(listener: () => void): void {
    this.editorPuppetReadyListeners.push(listener);
  }

  /**
   * SPIKE, throwaway, test K: confirms the open editor the way its Confirm
   * button does. False when the editor menu is gone or the call throws.
   */
  spikeConfirmEditor(): boolean {
    if (!this.bodyMorphMenu) return false;
    try {
      this.bodyMorphMenu.ConfirmCustomizedCharacter();
      return true;
    } catch {
      return false;
    }
  }

  refreshCustomizationList(): boolean {
    if (!this.bodyMorphMenu) return false;
    try {
      this.bodyMorphMenu.RefreshList();
      return true;
    } catch {
      // The menu is gone: there is nothing left to refresh.
      return false;
    }
  }
}
