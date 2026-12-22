import { MpEnv } from '@cybermp/rpc-browser';
import { createRouterClient, type RouterClient } from '@cybermp/rpc-router/client';
import type { ClientRouter } from '../../../client/src/rpc/router';
import { IS_MP_MOCKED } from '../mp';
import { rpc } from './rpc';

type BrowserToClient = RouterClient<ClientRouter, MpEnv.BROWSER, MpEnv.CLIENT>;

/** Dev server: no client script, so triggers only log. */
function createMockClient(): BrowserToClient {
  const node = (): unknown =>
    new Proxy(() => {}, {
      get(_target, prop) {
        if (prop === 'trigger' || prop === 'call') {
          return (...args: unknown[]) => console.log('[mock] client', prop, args);
        }
        return node();
      },
    });
  return node() as BrowserToClient;
}

/** Calls from the page to the cyberrp-appearance client script (`appearance.ui.*`), typed from its router. */
export const client: BrowserToClient = IS_MP_MOCKED
  ? createMockClient()
  : createRouterClient<ClientRouter, MpEnv.BROWSER, MpEnv.CLIENT>({
      rpc,
      targetEnv: MpEnv.CLIENT,
    });
