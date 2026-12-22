import type { IdentityProvider } from '@cyberrp/sdk/types';

/** Non-interactive provider for development: identity is ip + nickname. */
export const devProvider: IdentityProvider = {
  name: 'dev',
  interactive: false,
  authenticate: async (player) => ({
    ok: true,
    externalId: `${player.ip}:${player.nickname}`,
  }),
};
