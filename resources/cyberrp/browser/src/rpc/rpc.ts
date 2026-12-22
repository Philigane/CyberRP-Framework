import { RpcBrowser } from '@cybermp/rpc-browser';
import { IS_MP_MOCKED } from '../mp';

/**
 * The name prefixes every event (`cyberrp__rpc:invoke`): CEF events reach
 * every resource and every page, this is what keeps the cyberrp page apart.
 */
export const rpc = new RpcBrowser({
  name: 'cyberrp',
  ...(IS_MP_MOCKED ? { pendingTimeout: 500 } : {}),
});
