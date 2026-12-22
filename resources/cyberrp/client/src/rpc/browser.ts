import { MpEnv } from '@cybermp/rpc-client';
import { createRouterClient } from '@cybermp/rpc-router/client';
import type { BrowserRouter } from '../../../browser/src/rpc/router';
import { rpc } from './rpc';

/**
 * What the cyberrp browser page implements. The type comes straight from the
 * page's own router (resources/cyberrp/browser/src/rpc/router.ts), so a
 * change on one side that the other does not follow fails to compile.
 */
export type { BrowserRouter };

export const browser = createRouterClient<BrowserRouter, MpEnv.CLIENT, MpEnv.BROWSER>({
  rpc,
  targetEnv: MpEnv.BROWSER,
  targetName: 'cyberrp',
});
