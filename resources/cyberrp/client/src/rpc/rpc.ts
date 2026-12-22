import { RpcClient } from '@cybermp/rpc-client';

/**
 * The rpc name prefixes every event (`cyberrp__rpc:invoke`), which is what
 * keeps this resource apart from the other resources and pages: CEF events
 * are broadcast to all of them.
 */
export const rpc = new RpcClient({ name: 'cyberrp' });
