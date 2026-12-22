import { MpEnv } from '@cybermp/rpc-client';
import { createRouterClient } from '@cybermp/rpc-router/client';
import type { ServerRouter } from '../../../server/src/rpc/router';
import { rpc } from './rpc';

/** Calls from this client to the cyberrp-appearance server (types come from the server router). */
export const server = createRouterClient<ServerRouter, MpEnv.CLIENT, MpEnv.SERVER>({
  rpc,
  targetEnv: MpEnv.SERVER,
  targetName: 'cyberrp-appearance',
});
