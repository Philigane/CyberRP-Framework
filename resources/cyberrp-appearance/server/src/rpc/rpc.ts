import { RpcServer } from '@cybermp/rpc-server';

export const rpc = new RpcServer({ name: 'cyberrp-appearance', pendingTimeout: 20000 });
