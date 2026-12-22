import { MpEnv } from '@cybermp/rpc-browser';
import {
  createRouterClient,
  type RouterClient,
} from '@cybermp/rpc-router/client';
import type { ClientRouter } from '../../../client/src/rpc/router';
import {
  defaultTagDistance,
  type TagSettings,
} from '../../../shared/player-tags';
import { mockKeys } from '../mock-keys';
import { IS_MP_MOCKED } from '../mp';
import { ui, uiActions } from '../store/ui';
import { rpc } from './rpc';

type BrowserToClient = RouterClient<ClientRouter, MpEnv.BROWSER, MpEnv.CLIENT>;

/** Dev server: no client script, so triggers only log. */
function createMockClient(): BrowserToClient {
  let tags: TagSettings = { enabled: false, distance: defaultTagDistance };
  const node = (path = ''): unknown =>
    new Proxy(() => {}, {
      get(_target, prop) {
        if (prop === 'trigger' || prop === 'call') {
          return (...args: unknown[]) => {
            if (path.startsWith('keys.'))
              return mockKeys(path.slice(5), args[0]);
            if (path === 'inventoryScreen.names') return Promise.resolve({});
            if (path === 'inventoryScreen.vviewAllowed')
              return Promise.resolve(true);
            if (path === 'inventoryScreen.vview')
              return Promise.resolve(args[0] === true);
            if (
              path === 'emotes.select' ||
              path === 'emotes.close' ||
              path === 'inventoryScreen.close' ||
              path === 'trunkUi.close' ||
              path === 'uiMenu.close'
            ) {
              uiActions.setView({});
              return Promise.resolve(true);
            }
            if (path === 'holoMap.close') {
              uiActions.setView({});
              return Promise.resolve();
            }
            if (path === 'holoMap.ctrl') {
              ui.holoMap.inputMode =
                ui.holoMap.inputMode === 'game' ? 'screen' : 'game';
              return Promise.resolve();
            }
            if (path === 'holoMap.setDestination') {
              ui.holoMap.destination = {
                ...(args[0] as { x: number; y: number; z: number }),
                mine: true,
                state: 'active',
              };
              return Promise.resolve();
            }
            if (path === 'holoMap.clearDestination') {
              ui.holoMap.destination = null;
              return Promise.resolve();
            }
            if (path === 'adminMenu.tagsSettings') {
              if (args[0]) tags = args[0] as TagSettings;
              return Promise.resolve(tags);
            }
            console.log('[mock] client', prop, args);
          };
        }
        return node(path ? `${path}.${String(prop)}` : String(prop));
      },
    });
  return node() as BrowserToClient;
}

/**
 * Calls from the page to the cyberrp client script. The page does not use
 * them for now (the client pushes everything, the server takes the actions),
 * but it is the typed way to reach the client script when it needs to.
 */
export const client: BrowserToClient = IS_MP_MOCKED
  ? createMockClient()
  : createRouterClient<ClientRouter, MpEnv.BROWSER, MpEnv.CLIENT>({
      rpc,
      targetEnv: MpEnv.CLIENT,
    });
