import { pageTexts } from './page-texts';
import type { CyberRPServerApi, RPPlayer } from '@cyberrp/sdk/types';
import type { AppearanceData } from './appearance-extension';
import type { AppearanceView } from './appearance-step';

/**
 * Puts the saved look back on the body of a character entering the game. The
 * client switches the body to the saved sex first when they differ.
 */
export function registerRestore(
  cyberrp: Pick<CyberRPServerApi, 'on' | 'players'>,
  view: AppearanceView,
  log: (message: string) => void,
  skipOnce?: (characterId: number) => boolean,
): () => void {
  function restore(p: RPPlayer, entering: boolean) {
    try {
      const data = p.ext['appearance'] as AppearanceData | undefined;
      if (!data) return;
      if (entering && skipOnce?.(p.character.id)) {
        log(`CyberRP appearance: spawn probe skips restore for character ${p.character.id}`);
        return;
      }
      view.restore(p.id, {
        // The cover is drawn before any editor or wardrobe gives the page its locale.
        locale: p.locale,
        ...pageTexts(p.locale),
        sex: data.sex,
        options: data.options,
        look: data.look,
      });
    } catch (err) {
      log(`CyberRP appearance: restore for player ${p.id} failed: ${String(err)}`);
    }
  }
  const offLoad = cyberrp.on('playerLoaded', p => restore(p, true));
  const offRespawn = cyberrp.on('playerRespawned', ({ playerId, characterId }) => {
    const player = cyberrp.players.get(playerId);
    if (player?.character.id === characterId) restore(player, false);
  });
  return () => {
    offLoad();
    offRespawn();
  };
}
