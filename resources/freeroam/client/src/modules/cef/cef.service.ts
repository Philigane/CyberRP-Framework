import {
  EInputAction,
  EInputKey,
  ELoadingScreenState,
} from '@cybermp/client-types/enums';
import { eager } from '@freeroam/inversify';
import { inject, injectable, postConstruct } from 'inversify';
import { mp } from '../../mp';
import { browser } from '../../rpc/browser';
import { GKeyboardService } from '../game/keyboard.service';
import { GLoadingScreenService } from '../game/loading-screen.service';

@eager()
@injectable()
export class CefService {
  private forceFocus = false;
  /** SPIKE M: while above 0, the FreeRoam screen stays up after a load. */
  private overlayHolds = 0;

  constructor(
    @inject(GLoadingScreenService)
    private loadingService: GLoadingScreenService,
    @inject(GKeyboardService)
    private keyboardService: GKeyboardService,
  ) {}

  isInFocus() {
    return this.forceFocus || mp.cef.isInFocus();
  }

  setForceFocus(focus: boolean) {
    mp.cef.setFocus(focus, focus);
    this.forceFocus = focus;
  }

  setFocus(focus: boolean, cursor?: boolean) {
    if (!this.forceFocus) {
      mp.cef.setFocus(focus, cursor);
    }
  }

  /** SPIKE M: keeps the FreeRoam screen up until `releaseOverlay`. */
  holdOverlay() {
    this.overlayHolds++;
    browser.loadingOverlay.show.trigger();
  }

  /** SPIKE M: lets the FreeRoam screen go once no one holds it. */
  releaseOverlay() {
    this.overlayHolds = Math.max(0, this.overlayHolds - 1);
    if (this.overlayHolds === 0) {
      browser.loadingOverlay.hide.trigger();
    }
  }

  private loadingHandler = async (state: ELoadingScreenState) => {
    if (state !== ELoadingScreenState.Started) {
      return;
    }

    this.setFocus(false, false);

    browser.loadingOverlay.show.trigger();

    await this.loadingService.waitForLoadingScreenToHide();

    if (this.overlayHolds === 0) {
      browser.loadingOverlay.hide.trigger();
    }
  };

  private toggleHudVisibility(action: EInputAction) {
    if (action === EInputAction.IACT_Release) {
      browser.toggleVisibility.trigger();
    }
  }

  @postConstruct()
  private init() {
    mp.game.onInit(() => {
      if (import.meta.env.DEV) {
        mp.cef.setUrl('http://localhost:5173');
      }

      browser.loadingOverlay.hide.trigger();

      this.loadingService.subscribeOnStateChange(this.loadingHandler);

      this.keyboardService.bindKey(
        EInputKey.IK_F6,
        this.toggleHudVisibility.bind(this),
      );

      this.keyboardService.subscribe((key, action) => {
        if (mp.cef.isInFocus()) {
          return;
        }

        browser.keys.incomingKeyPressed.trigger({ action, key });
      });
    });
  }
}
