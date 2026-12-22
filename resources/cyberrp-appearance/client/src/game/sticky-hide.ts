/** How often the hidden interface is hidden again while it must stay hidden. */
export const REHIDE_EVERY_MS = 250;

export interface StickyHideDeps<W> {
  /** The widgets to hide now (empty while the editor menu does not exist). */
  chain(): W[];
  /** Whether the widget is visible now (true when it cannot be read). */
  isVisible(widget: W): boolean;
  /** False when the widget could not be set. */
  setVisible(widget: W, visible: boolean): boolean;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
  log(message: string): void;
}

/**
 * Keeps the native editor interface hidden for as long as a hide is wanted:
 * the editor menu may initialize after the hide was asked (the restore and
 * the editor session ask before the puppet is ready), and the game may show
 * it again on its own. So it is hidden at once, again when the menu
 * initializes (`onMenuReady`), and again every `REHIDE_EVERY_MS`. Each hide
 * returns its restorer; the interface comes back with the last one.
 */
export function createStickyHide<W>(deps: StickyHideDeps<W>) {
  let wanted = 0;
  let timer: unknown;
  const hidden = new Set<W>();
  let reportedMissing = false;

  const apply = (): void => {
    const chain = deps.chain();
    if (chain.length === 0) {
      if (!reportedMissing) {
        reportedMissing = true;
        deps.log('CyberRP appearance: the native editor interface is not there yet, it is hidden once it initializes');
      }
      return;
    }
    for (const widget of chain) {
      if (hidden.has(widget)) {
        deps.setVisible(widget, false); // the game may have shown it again
      } else if (deps.isVisible(widget) && deps.setVisible(widget, false)) {
        hidden.add(widget); // only what was visible is ours to give back
      }
    }
  };

  const showAll = (): void => {
    // Only while the editor menu still exists: once it is gone the game owns
    // the shared menu layers again and forcing them visible would leave a
    // blurred, input-catching layer over the gameplay.
    // The game hands out a new script object for the same widget on every
    // read, so the recorded widgets are never found in a new chain: whether
    // the editor menu still exists is what decides.
    const menuExists = deps.chain().length > 0;
    let setBack = 0;
    let left = 0;
    for (const widget of hidden) {
      if (menuExists && deps.setVisible(widget, true)) setBack++;
      else left++;
    }
    hidden.clear();
    deps.log(`CyberRP appearance: native editor interface given back, ${setBack} set back, ${left} left to the game`);
  };

  return {
    hide(): () => void {
      wanted++;
      if (wanted === 1) {
        reportedMissing = false;
        timer = deps.setTimer(() => {
          if (wanted > 0) apply();
        }, REHIDE_EVERY_MS);
      }
      apply();
      let restored = false;
      return () => {
        if (restored) return;
        restored = true;
        wanted--;
        if (wanted > 0) return;
        wanted = 0;
        deps.clearTimer(timer);
        timer = undefined;
        showAll();
      };
    },
    /** The editor menu has just initialized. */
    onMenuReady(): void {
      if (wanted > 0) apply();
    },
  };
}
