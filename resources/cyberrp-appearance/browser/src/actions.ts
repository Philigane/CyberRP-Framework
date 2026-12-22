import { client } from './rpc/client';
import type { InferRouterInputs } from '@cybermp/rpc-router/server';
import type { ClientRouter } from '../../client/src/rpc/router';
import { uiActions } from './store';

export type GarmentArea =
  InferRouterInputs<ClientRouter>['appearance']['ui']['choose']['area'];

const ui = client.appearance.ui;

/**
 * Sends are fire and forget: the client answers with a new state (or an error)
 * message. The page shows a loading state meanwhile and never stays stuck on
 * it: a new state, an error or a failed send clears it.
 */
const send = (what: string, fn: () => unknown): void => {
  uiActions.busy(true);
  const failed = (e: unknown) => {
    console.error(`[appearance] ${what} failed`, e);
    uiActions.busy(false);
    uiActions.error('appearance.error_generic');
  };
  try {
    void Promise.resolve(fn()).catch(failed);
  } catch (e) {
    failed(e);
  }
};

export const actions = {
  change: (category: 'head' | 'body' | 'arms', slot: number, delta: -1 | 1) =>
    send('change', () => ui.change.trigger({ category, slot, delta })),
  random: () => send('random', () => ui.random.trigger()),
  reset: () => send('reset', () => ui.reset.trigger()),
  validate: () => send('validate', () => ui.validate.trigger()),
  retry: () => send('retry', () => ui.retry.trigger()),
  /** Workstream D — the sex of the body, asked at the beginning of the step. */
  setBodySex: (sex: 'male' | 'female') =>
    send('setBodySex', () => ui.setBodySex.trigger({ sex })),
  /** `record: null` is the way back from a hover: V wears the selection again, nothing is chosen. */
  tryOn: (record: string | null) =>
    send('tryOn', () => ui.tryOn.trigger(record)),
  /** `record: null` is the None entry: the slot is emptied (only where the server allows it). */
  choose: (record: string | null, area: GarmentArea) =>
    send('choose', () => ui.choose.trigger({ record, area })),
  validateOutfit: () =>
    send('validateOutfit', () => ui.validateOutfit.trigger()),
  back: () => send('back', () => ui.back.trigger()),
  /** Turns and zooms the camera on V (the camera bar of the wardrobe). */
  camera: (
    action: 'rotate' | 'zoom' | 'pan' | 'focus' | 'reset',
    extra?: {
      delta?: number;
      area?: string;
      pointer?: { x: number; y: number };
    },
  ) =>
    void Promise.resolve(ui.camera.trigger({ action, ...extra })).catch(
      (error) => {
        console.error('[appearance] camera', error);
      },
    ),
};
