import { RpcClient } from '@cybermp/rpc-client';

/** The rpc name prefixes every event, which keeps this resource apart from the other resources and pages. */
export const rpc = new RpcClient({ name: 'cyberrp-appearance' });
