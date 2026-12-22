import { MpEnv } from '@cybermp/rpc-browser';
import { createRouterClient, type RouterClient } from '@cybermp/rpc-router/client';
import type { ServerRouter } from '../../../server/src/rpc/router';
import { IS_MP_MOCKED } from '../mp';
import { rpc } from './rpc';

type BrowserToServer = RouterClient<ServerRouter, MpEnv.BROWSER, MpEnv.SERVER>;

/** Dev server: no game to answer, every call succeeds and triggers only log. */
function createMockServer(): BrowserToServer {
  const node = (): unknown =>
    new Proxy(() => {}, {
      get(_target, prop) {
        if (prop === 'call') {
          return (...args: unknown[]) => {
            console.log('[mock] server call', args);
            return Promise.resolve({ ok: true });
          };
        }
        if (prop === 'trigger') {
          return (...args: unknown[]) => console.log('[mock] server trigger', args);
        }
        return node();
      },
    });
  return node() as BrowserToServer;
}

/** Calls from the page to the cyberrp-origins server (types come from its router). */
export const server: BrowserToServer = IS_MP_MOCKED
  ? createMockServer()
  : createRouterClient<ServerRouter, MpEnv.BROWSER, MpEnv.SERVER>({
      rpc,
      targetEnv: MpEnv.SERVER,
    });
