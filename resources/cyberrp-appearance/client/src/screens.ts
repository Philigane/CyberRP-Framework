import type { MpClient } from '@cybermp/client-types';
import type { EditorState, WardrobeState } from './rpc/ui-contract';

/** What screens.ts needs from the browser page (see rpc/browser.ts). */
export interface PageLike {
  editorState(state: EditorState): void;
  wardrobeState(state: WardrobeState): void;
  error(input: { key: string }): void;
  cover(input: { on: boolean; locale?: string }): void;
  hide(): void;
}

type Current =
  | { kind: 'editor'; state: EditorState }
  | { kind: 'wardrobe'; state: WardrobeState };

/**
 * Shows the appearance page and owns its mouse and focus. The page only exists
 * once `domReady` fired for this resource, so the current state is kept and
 * pushed again then. The cover (restoration) shows without taking the focus.
 */
export function createScreens(
  mp: Pick<MpClient, 'cef'>,
  page: PageLike,
  log: (message: string, error?: unknown) => void = () => {},
) {
  let ready = false;
  let focused = false;
  let current: Current | undefined;
  let error: { key: string } | undefined;
  let covered = false;
  let coverLocale: string | undefined;

  const guard = (what: string, fn: () => void): void => {
    try {
      fn();
    } catch (err) {
      log(`CyberRP appearance: pushing ${what} to the page failed`, err);
    }
  };

  const setFocus = (focus: boolean): void => {
    if (focus === focused) return;
    focused = focus;
    guard('focus', () => mp.cef.setFocus(focus, focus));
  };

  const push = (): void => {
    if (!ready) return;
    if (current?.kind === 'editor') {
      const state = current.state;
      guard('editor', () => page.editorState(state));
    } else if (current?.kind === 'wardrobe') {
      const state = current.state;
      guard('wardrobe', () => page.wardrobeState(state));
    } else {
      guard('hide', () => page.hide());
    }
    const message = error;
    if (message) guard('error', () => page.error(message));
    const cover = coverLocale ? { on: covered, locale: coverLocale } : { on: covered };
    guard('cover', () => page.cover(cover));
  };

  return {
    checkCursor(): void {
      if (focused && current && !mp.cef.isInFocus()) {
        guard('check cursor', () => mp.cef.setFocus(true, true));
      }
    },
    restoreCursor(): void {
      if (focused && current) guard('restore cursor', () => mp.cef.setFocus(true, true));
    },
    /** the appearance page finished loading */
    onPageReady(): void {
      ready = true;
      push();
    },
    editorState(state: EditorState): void {
      current = { kind: 'editor', state };
      error = undefined;
      setFocus(true);
      push();
    },
    wardrobeState(state: WardrobeState): void {
      current = { kind: 'wardrobe', state };
      error = undefined;
      setFocus(true);
      push();
    },
    error(input: { key: string }): void {
      error = input;
      setFocus(true);
      push();
    },
    /** `locale`: the session one, so the cover is drawn in it (kept until another comes). */
    cover(on: boolean, locale?: string): void {
      covered = on;
      if (locale) coverLocale = locale;
      push();
    },
    hide(): void {
      current = undefined;
      error = undefined;
      setFocus(false);
      push();
    },
  };
}

export type Screens = ReturnType<typeof createScreens>;
