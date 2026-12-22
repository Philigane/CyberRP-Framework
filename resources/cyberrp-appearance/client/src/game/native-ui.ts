import type { characterCreationBodyMorphMenu, inkWidget } from '@cybermp/client-types/game';
import { mp } from './mp';
import { createStickyHide } from './sticky-hide';

const PARENT_LEVELS = 3;

let bodyMorphMenu: characterCreationBodyMorphMenu | undefined;

// Tracks the live controller of the native editor. Registered while the
// script loads, like the observers of `AppearanceEditor`.
(globalThis as any).mp?.game?.onInit(() => {
  mp.game.observeAfter('characterCreationBodyMorphMenu', 'OnInitialize', (self) => {
    bodyMorphMenu = self;
    sticky.onMenuReady();
  });
  mp.game.observeAfter('characterCreationBodyMorphMenu', 'OnUninitialize', () => {
    bodyMorphMenu = undefined;
  });
});

function setVisible(widget: inkWidget | undefined, visible: boolean): boolean {
  try {
    widget?.SetVisible(visible);
    return widget !== undefined;
  } catch {
    return false;
  }
}

function isVisible(widget: inkWidget): boolean {
  try {
    return widget.IsVisible();
  } catch {
    return true;
  }
}

/** The root of the editor, then up to three parents. */
function editorChain(): inkWidget[] {
  const chain: inkWidget[] = [];
  try {
    let widget: inkWidget | undefined = bodyMorphMenu?.GetRootWidget();
    for (let level = 0; widget && level <= PARENT_LEVELS; level++) {
      chain.push(widget);
      widget = widget.GetParentWidget();
    }
  } catch {
    // The editor is going away: whatever was collected is used.
  }
  return chain;
}

const sticky = createStickyHide<inkWidget>({
  chain: editorChain,
  isVisible,
  setVisible,
  setTimer: (fn, ms) => setInterval(fn, ms),
  clearTimer: (handle) => clearInterval(handle as ReturnType<typeof setInterval>),
  log: (message) => console.log(message),
});

/**
 * Hides the native editor interface (`SetVisible(false)`, the opacity does
 * not come back) so our page shows alone over the 3D mirror. The hide holds
 * until restored: the editor menu that initializes later is hidden too (see
 * `createStickyHide`). Returns the function that shows it again:
 * `SetVisible(true)` only on what was visible and hidden here, and only while
 * the editor menu still exists (the game owns the layers once it is gone).
 */
export function hideNativeEditorUi(): () => void {
  return sticky.hide();
}
