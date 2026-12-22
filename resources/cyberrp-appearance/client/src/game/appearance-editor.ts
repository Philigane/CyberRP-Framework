import type {
  characterCreationBodyMorphMenu,
  gameuiInGameMenuGameController,
  MenuScenario_CharacterCustomizationMirror,
  MenuScenario_PauseMenu,
} from '@cybermp/client-types/game';
import { mp } from './mp';

type Listener = () => void;

/**
 * How long a pause menu asked by `open` is taken as ours when it comes up. A
 * pause menu asked just before a leave can still come up after it; one coming
 * up later is the player's own (ESC) and is left alone.
 */
export const PAUSE_ASK_VALID_MS = 3000;

/**
 * After a confirm sent by code, how long a pause menu coming up is taken as
 * the one the mirror goes back to (it was opened from the pause menu). That
 * one is sent to idle so the gameplay comes back; a later one is the
 * player's own (ESC).
 */
export const CONFIRM_RETURN_MS = 10_000;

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
  private pendingOpens: Array<{ resolve: Listener; reject: (error: Error) => void }> = [];
  /** The pause menu while it is up, to close it when the editor is left by force. */
  private pauseScenario?: MenuScenario_PauseMenu;
  /** When `open` last asked for a pause menu that has not come up yet (0: none). */
  private pauseAskedAt = 0;
  /** When the pause menu was last entered, to not ask it twice. */
  private pauseMenuEnteredAt = 0;
  /** When `confirm` last sent a confirm (0: none since the last return to the gameplay). */
  private confirmedAt = 0;

  private readonly entered: Listener[] = [];
  private readonly ready: Listener[] = [];
  private readonly confirmed: Listener[] = [];
  private readonly closed: Listener[] = [];
  /** One-shot listeners of `whenClosed`. */
  private closedOnce: Listener[] = [];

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
        this.pauseScenario = self;
        const asked = this.pauseAskedAt > 0 && Date.now() - this.pauseAskedAt < PAUSE_ASK_VALID_MS;
        this.pauseAskedAt = 0;
        if (this.pendingOpens.length > 0) {
          self.SwitchToScenario('MenuScenario_CharacterCustomizationMirror');
        } else if (!this.open_ && this.returningAfterConfirm()) {
          this.leavePauseAfterConfirm(self, 'came up');
        } else if (asked) {
          // Asked by an open that was given up since: it must not stay up.
          AppearanceEditor.goIdle(self);
        }
      },
    );
    mp.game.observeAfter('MenuScenario_PauseMenu', 'OnLeaveScenario', () => {
      this.pauseScenario = undefined;
    });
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
        this.pendingOpens.shift()?.resolve();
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
        if (this.pauseScenario && this.returningAfterConfirm()) {
          this.leavePauseAfterConfirm(this.pauseScenario, 'was up');
        } else {
          console.log(
            `CyberRP appearance: editor closed (pause menu up: ${this.pauseScenario !== undefined}, ` +
              `after our confirm: ${this.confirmedAt > 0})`,
          );
        }
        notify(this.closedOnce.splice(0));
      },
    );
  }

  isOpen(): boolean {
    return this.open_;
  }

  /** Calls `fn` once the editor is closed: now when it is not open, else when it closes. */
  whenClosed(fn: Listener): void {
    if (!this.open_) notify([fn]);
    else this.closedOnce.push(fn);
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
        this.pauseAskedAt = Date.now();
        this.inGameMenu?.SpawnMenuInstanceEvent('OnOpenPauseMenu');
      };
      const retry = setInterval(ask, 1500);
      const pending = {
        resolve: () => {
          clearInterval(retry);
          clearTimeout(timeout);
          resolve(tries);
        },
        reject: (error: Error) => {
          clearInterval(retry);
          clearTimeout(timeout);
          reject(error);
        },
      };
      const timeout = setTimeout(() => {
        const index = this.pendingOpens.indexOf(pending);
        if (index !== -1) this.pendingOpens.splice(index, 1);
        // A pause menu coming up after this is the player's own.
        if (this.pendingOpens.length === 0) this.pauseAskedAt = 0;
        pending.reject(
          new Error(
            `Timed out opening the character editor (${tries} tries, ` +
              `mirror entered: ${this.scenario !== undefined}, ` +
              `puppet ready: ${this.puppetReady}, ` +
              `editor menu: ${this.bodyMorphMenu !== undefined}, ` +
              `pause menu up: ${this.pauseScenario !== undefined})`,
          ),
        );
      }, 20_000);

      this.pendingOpens.push(pending);
      ask();
    });
  }

  /** Confirms the editor like its Confirm button. False if it is gone. */
  confirm(): boolean {
    if (!this.bodyMorphMenu) return false;
    try {
      this.bodyMorphMenu.ConfirmCustomizedCharacter();
      this.confirmedAt = Date.now();
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Leaves the editor without its Confirm button: gives up the pending opens
   * (they reject), then sends the mirror and any pause menu back to the idle
   * scenario, which gives the control back and clears the blur. Used when
   * `confirm` cannot close it (no editor menu yet) or the restore is stopped.
   * Returns what it did, for the log.
   */
  leave(): string {
    const pending = this.pendingOpens.splice(0);
    // `pauseAskedAt` is kept: a pause menu asked just before still comes up
    // and is sent to idle. It expires `PAUSE_ASK_VALID_MS` after the ask, so
    // the player's next ESC menu is never closed.
    for (const p of pending) p.reject(new Error('The character editor open was given up'));
    const done: string[] = [];
    if (pending.length > 0) done.push(`${pending.length} pending open(s) given up`);
    if (this.scenario) {
      done.push(`mirror ${AppearanceEditor.goIdle(this.scenario) ? 'sent' : 'NOT sent'} to idle`);
    }
    if (this.pauseScenario) {
      done.push(`pause menu ${AppearanceEditor.goIdle(this.pauseScenario) ? 'sent' : 'NOT sent'} to idle`);
    }
    return done.length > 0 ? done.join(', ') : 'nothing to leave';
  }

  /**
   * Second attempt after a `leave` that did not close the mirror: `CloseMenu`
   * on the stored mirror scenario. Returns what it did, for the log.
   */
  closeMenu(): string {
    if (!this.scenario) return 'no mirror';
    try {
      this.scenario.CloseMenu();
      return 'mirror CloseMenu sent';
    } catch {
      return 'mirror CloseMenu failed';
    }
  }

  private returningAfterConfirm(): boolean {
    return this.confirmedAt > 0 && Date.now() - this.confirmedAt < CONFIRM_RETURN_MS;
  }

  /** The pause menu the mirror went back to after our confirm: back to the gameplay. */
  private leavePauseAfterConfirm(pause: MenuScenario_PauseMenu, how: string): void {
    this.confirmedAt = 0;
    const sent = AppearanceEditor.goIdle(pause);
    console.log(`CyberRP appearance: editor closed, the pause menu ${how} after our confirm: ${sent ? 'sent' : 'NOT sent'} to idle`);
  }

  private static goIdle(scenario: { GotoIdleState(): void; CloseMenu(): void }): boolean {
    try {
      scenario.GotoIdleState();
      return true;
    } catch {
      try {
        scenario.CloseMenu();
        return true;
      } catch {
        return false;
      }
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
