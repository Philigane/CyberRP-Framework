import { MpEnv } from '@cybermp/rpc-client';
import { createRouterClient } from '@cybermp/rpc-router/client';
import { rpc } from './rpc';
import type { UiContract } from './ui-contract';

/** Calls from this client to the cyberrp-appearance page (`appearance.ui.*`). */
export const browser = createRouterClient<UiContract, MpEnv.CLIENT, MpEnv.BROWSER>({
  rpc,
  targetEnv: MpEnv.BROWSER,
  targetName: 'cyberrp-appearance',
});
