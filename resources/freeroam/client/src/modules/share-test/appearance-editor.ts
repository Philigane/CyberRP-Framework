import type {
  characterCreationBodyMorphMenu,
  gameuiInGameMenuGameController,
  MenuScenario_CharacterCustomizationMirror,
} from '@cybermp/client-types/game';
import { mp } from './mp';

type Listener = () => void;

function notify(listeners: Listener[]): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // A listener failure must never break the editor.
    }
  }
}

/**
 * Drives the native character editor (the mirror one, opened from the pause
 * menu): opens it, confirms it, and tells when it opens, is ready, is
 * confirmed and is closed.
 */
export class AppearanceEditor {
  private inGameMenu?: gameuiInGameMenuGameController;
  private bodyMorphMenu?: characterCreationBodyMorphMenu;
  private scenario?: MenuScenario_CharacterCustomizationMirror;
  private puppetReady = false;
  private open_ = false;
  private pendingOpens: Listener[] = [];
  /** When the pause menu was last entered, to not ask it twice. */
  private pauseMenuEnteredAt = 0;

  private readonly entered: Listener[] = [];
  private readonly ready: Listener[] = [];
  private readonly confirmed: Listener[] = [];
  private readonly closed: Listener[] = [];

  /** Call once, from `mp.game.onInit`. */
  install(): void {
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
    mp.game.observeAfter(
      'characterCreationBodyMorphMenu',
      'ConfirmCustomizedCharacter',
      () => notify(this.confirmed),
    );
    // Opening goes through the pause menu, which is switched to the editor.
    mp.game.observeAfter(
      'MenuScenario_PauseMenu',
      'OnEnterScenario',
      (self) => {
        this.pauseMenuEnteredAt = Date.now();
        if (this.pendingOpens.length > 0) {
          self.SwitchToScenario('MenuScenario_CharacterCustomizationMirror');
        }
      },
    );
    mp.game.observeAfter(
      'MenuScenario_CharacterCustomizationMirror',
      'OnEnterScenario',
      (self) => {
        const wasOpen = this.open_;
        this.scenario = self;
        this.puppetReady = false;
        this.open_ = true;
        if (!wasOpen) notify(this.entered);
      },
    );
    mp.game.observeAfter(
      'MenuScenario_CharacterCustomizationMirror',
      'OnCCOPuppetReady',
      () => {
        this.puppetReady = true;
        this.pendingOpens.shift()?.();
        notify(this.ready);
      },
    );
    mp.game.observeAfter(
      'MenuScenario_CharacterCustomizationMirror',
      'OnLeaveScenario',
      () => {
        const wasOpen = this.open_;
        this.scenario = undefined;
        this.puppetReady = false;
        this.open_ = false;
        if (wasOpen) notify(this.closed);
      },
    );
  }

  isOpen(): boolean {
    return this.open_;
  }

  /**
   * Opens the editor and resolves once its puppet is ready, with the number
   * of tries it took. The game refuses the pause menu for several seconds
   * after the world loads, so it is asked again every 1.5 s, 20 s at most.
   */
  open(): Promise<number> {
    if (this.scenario && this.puppetReady) return Promise.resolve(0);

    return new Promise<number>((resolve, reject) => {
      if (!this.scenario && !this.inGameMenu) {
        reject(new Error('The in-game menu controller is not available yet'));
        return;
      }
      let tries = 0;
      const ask = () => {
        if (this.scenario) return;
        // The pause menu is up and switching to the editor: let it finish.
        if (Date.now() - this.pauseMenuEnteredAt < 3000) return;
        tries++;
        this.inGameMenu?.SpawnMenuInstanceEvent('OnOpenPauseMenu');
      };
      const retry = setInterval(ask, 1500);
      const onReady = () => {
        clearInterval(retry);
        clearTimeout(timeout);
        resolve(tries);
      };
      const timeout = setTimeout(() => {
        clearInterval(retry);
        const index = this.pendingOpens.indexOf(onReady);
        if (index !== -1) this.pendingOpens.splice(index, 1);
        reject(
          new Error(`Timed out opening the character editor (${tries} tries)`),
        );
      }, 20_000);

      this.pendingOpens.push(onReady);
      ask();
    });
  }

  /** Confirms the editor like its Confirm button. False if it is gone. */
  confirm(): boolean {
    if (!this.bodyMorphMenu) return false;
    try {
      this.bodyMorphMenu.ConfirmCustomizedCharacter();
      return true;
    } catch {
      return false;
    }
  }

  /** Redraws the option list after options were changed by code. */
  refreshList(): boolean {
    if (!this.bodyMorphMenu) return false;
    try {
      this.bodyMorphMenu.RefreshList();
      return true;
    } catch {
      return false;
    }
  }

  /** Once per editor session, when the editor is entered. */
  onEntered(listener: Listener): void {
    this.entered.push(listener);
  }

  /** When the editor puppet is ready. */
  onReady(listener: Listener): void {
    this.ready.push(listener);
  }

  /** Right after a confirm, while the editor still holds the values. */
  onConfirmed(listener: Listener): void {
    this.confirmed.push(listener);
  }

  /** When the editor is left, confirmed or cancelled. */
  onClosed(listener: Listener): void {
    this.closed.push(listener);
  }
}
