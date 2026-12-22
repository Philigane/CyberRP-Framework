import { MpEnv } from '@cybermp/rpc-client';
import { createRouterClient } from '@cybermp/rpc-router/client';
import type { ServerRouter } from '../../../server/src/rpc/router';
import { rpc } from './rpc';

/** Calls from the cyberrp client to the cyberrp server (types come from the server router). */
export const server = createRouterClient<ServerRouter, MpEnv.CLIENT, MpEnv.SERVER>({
  rpc,
  targetEnv: MpEnv.SERVER,
  targetName: 'cyberrp',
});
