import { type InferRouterInputs, type } from '@cybermp/rpc-router/server';
import { uiActions } from '../store';
import { r } from './rpc-router';
import type { UiContract } from './ui-contract';

type Inputs = InferRouterInputs<UiContract>['appearance']['ui'];

/**
 * What the cyberrp-appearance client script triggers on this page. Every input
 * type comes from `UiContract`, and `BrowserRouter` is checked against it below.
 */
export const rpcRouter = {
  appearance: {
    ui: {
      editorState: r.procedure.input(type<Inputs['editorState']>()).handler((c) => {
        uiActions.editorState(c.data);
      }),
      wardrobeState: r.procedure.input(type<Inputs['wardrobeState']>()).handler((c) => {
        uiActions.wardrobeState(c.data);
      }),
      error: r.procedure.input(type<Inputs['error']>()).handler((c) => {
        uiActions.error(c.data.key);
      }),
      cover: r.procedure.input(type<Inputs['cover']>()).handler((c) => {
        uiActions.cover(c.data);
      }),
      hide: r.procedure.handler(() => {
        uiActions.hide();
      }),
    },
  },
};

export type BrowserRouter = typeof rpcRouter;

type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
  ? true
  : false;
/** Compile-time check: the page accepts exactly the inputs of the contract (no message missing or extra). */
export const routerMatchesContract: Same<
  InferRouterInputs<BrowserRouter>['appearance']['ui'],
  Inputs
> = true;
