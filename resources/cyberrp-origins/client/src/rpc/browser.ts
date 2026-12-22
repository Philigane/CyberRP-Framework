import { MpEnv } from '@cybermp/rpc-client';
import { createRouterClient } from '@cybermp/rpc-router/client';
import type { BrowserRouter } from '../../../browser/src/rpc/router';
import { rpc } from './rpc';

/** What the origins browser page implements; typed from the page's own router so drift fails to compile. */
export type { BrowserRouter };

export const browser = createRouterClient<BrowserRouter, MpEnv.CLIENT, MpEnv.BROWSER>({
  rpc,
  targetEnv: MpEnv.BROWSER,
  targetName: 'cyberrp-origins',
});
