import { RpcBrowser } from '@cybermp/rpc-browser';
import { IS_MP_MOCKED } from '../mp';

/** The name prefixes every event: it keeps this page apart from the other resources' pages. */
export const rpc = new RpcBrowser({
  name: 'cyberrp-origins',
  ...(IS_MP_MOCKED ? { pendingTimeout: 500 } : {}),
});
