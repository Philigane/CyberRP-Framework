import { RpcServer } from '@cybermp/rpc-server';

export const rpc = new RpcServer({ name: 'cyberrp-origins', pendingTimeout: 20000 });
