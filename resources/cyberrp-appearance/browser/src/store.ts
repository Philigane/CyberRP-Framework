import { setServerTexts } from './i18n';
import { proxy } from 'valtio';
import type { EditorState, WardrobeState } from './rpc/ui-contract';

export type Screen = 'appearance' | 'outfit' | 'none';

export interface UiState {
  /** the screen of the last editorState / wardrobeState / hide */
  screen: Screen;
  editor: EditorState | undefined;
  wardrobe: WardrobeState | undefined;
  /** i18n key (`appearance` namespace) of the last failure, shown with Retry */
  error: string | undefined;
  /** the restoration loading screen, over anything */
  cover: boolean;
  /** an action is in flight: the server has not answered yet */
  busy: boolean;
  /** language of the page texts: the last one the server session sent, English before any message */
  locale: string;
}

export const ui = proxy<UiState>({
  screen: 'none',
  editor: undefined,
  wardrobe: undefined,
  error: undefined,
  cover: false,
  busy: false,
  locale: 'en',
});

/** One action per message of `appearance.ui.*`: the page shows what the last message says. */
export const uiActions = {
  editorState(state: EditorState) {
    console.log(`[appearance] editor state received: ${state.options.length} options`);
    ui.screen = 'appearance';
    ui.editor = state;
    setServerTexts(state.locale, state.texts, state.defaultLocale);
    ui.locale = state.locale;
    ui.wardrobe = undefined;
    ui.error = undefined;
    ui.busy = false;
    // the veil never stays up once the page has something to show
    ui.cover = false;
  },
  wardrobeState(state: WardrobeState) {
    console.log(
      `[appearance] wardrobe state received: ${state.garments.length} garments, selected [${state.selected.join(', ') || 'none'}], equipped [${state.equipped.join(', ') || 'none'}]`,
    );
    ui.screen = 'outfit';
    ui.wardrobe = state;
    setServerTexts(state.locale, state.texts, state.defaultLocale);
    ui.locale = state.locale;
    ui.editor = undefined;
    ui.error = undefined;
    ui.busy = false;
    ui.cover = false;
  },
  error(key: string) {
    console.log(`[appearance] error received: ${key}`);
    ui.error = key;
    ui.busy = false;
    // a failure never leaves the player behind the veil
    ui.cover = false;
  },
  /** an action was sent: the page shows a loading state until the server answers */
  busy(on: boolean) {
    ui.busy = on;
  },
  cover(input: { on: boolean; locale?: string | undefined }) {
    console.log(`[appearance] cover ${input.on ? 'on' : 'off'}`);
    ui.cover = input.on;
    // After a reconnect the cover comes before any editor or wardrobe state.
    if (input.locale) ui.locale = input.locale;
  },
  hide() {
    console.log('[appearance] hide received');
    ui.screen = 'none';
    ui.editor = undefined;
    ui.wardrobe = undefined;
    ui.error = undefined;
    ui.busy = false;
    ui.cover = false;
  },
};
