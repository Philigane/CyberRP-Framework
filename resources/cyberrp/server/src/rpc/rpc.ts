import { RpcServer } from '@cybermp/rpc-server';

export const rpc = new RpcServer({ name: 'cyberrp', pendingTimeout: 20000 });
