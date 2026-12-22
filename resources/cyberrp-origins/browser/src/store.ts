import { proxy } from 'valtio';
import type { OriginShowPayload } from './lib/origin-list';

export interface UiState {
  /** payload of the last `origins.show`; undefined while the page is hidden */
  payload: OriginShowPayload | undefined;
  selectedId: string | undefined;
  /** i18n key of the last failure, shown under the list */
  error: string | undefined;
  busy: boolean;
}

export const ui = proxy<UiState>({
  payload: undefined,
  selectedId: undefined,
  error: undefined,
  busy: false,
});

export const uiActions = {
  show(payload: OriginShowPayload, selectedId: string | undefined) {
    ui.payload = payload;
    ui.selectedId = selectedId;
    ui.error = undefined;
    ui.busy = false;
  },
  hide() {
    ui.payload = undefined;
    ui.selectedId = undefined;
    ui.error = undefined;
    ui.busy = false;
  },
};
