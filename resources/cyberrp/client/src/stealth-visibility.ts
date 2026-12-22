import type { MpClient } from '@cybermp/client-types';
import type { entIVisualComponent, NPCPuppet } from '@cybermp/client-types/game';

const interactionComponents = ['gameinteractionsComponent', 'gameTargetingComponent', 'entColliderComponent'];

/** Hides streamed remote puppets only for the viewers selected by the server. */
export function createStealthVisibility(mp: MpClient, log: (message: string, error?: unknown) => void) {
  let hidden = new Set<number>();
  let pending: ReturnType<typeof setInterval> | undefined;
  const applied = new Map<number, { gameId: number; restore: Array<() => void> }>();

  function find(gameId: number) {
    const entityId = Object.assign(new mp.game.entEntityID(), { hash: gameId });
    return mp.game.ScriptGameInstance.FindEntityByID(entityId) as NPCPuppet | undefined;
  }

  /** Hides every visible part; called again on each sync, because a remote reassembly adds new parts. */
  function hideParts(puppet: NPCPuppet, hide: boolean): number {
    let count = 0;
    for (const component of puppet.GetComponents() as entIVisualComponent[]) {
      try {
        if (typeof component?.TemporaryHide !== 'function') continue;
        if (hide && !component.IsEnabled()) continue;
        component.TemporaryHide(hide);
        count++;
      } catch (error) {
        log(hide ? 'CyberRP: masquage d’un composant distant impossible' : 'CyberRP: restauration du joueur distant impossible', error);
      }
    }
    return count;
  }

  function undo(id: number) {
    const previous = applied.get(id);
    if (!previous) return;
    applied.delete(id);
    try {
      const puppet = find(previous.gameId);
      if (puppet) hideParts(puppet, false);
    } catch (error) {
      log('CyberRP: restauration du joueur distant impossible', error);
    }
    for (const restore of previous.restore.reverse()) {
      try {
        restore();
      } catch (error) {
        log('CyberRP: restauration du joueur distant impossible', error);
      }
    }
  }

  function apply(id: number, gameId: number) {
    if (!hidden.has(id) || !gameId) return;
    const puppet = find(gameId);
    if (!puppet) return;
    if (applied.get(id)?.gameId === gameId) {
      hideParts(puppet, true);
      return;
    }
    if (!hideParts(puppet, true)) return; // The puppet may still be receiving its appearance.
    undo(id);
    const restore: Array<() => void> = [];
    applied.set(id, { gameId, restore });
    for (const type of interactionComponents) {
      try {
        const component = puppet.FindComponentByType(type);
        if (!component?.IsEnabled()) continue;
        component.Toggle(false);
        restore.push(() => component.Toggle(true));
      } catch (error) {
        log(`CyberRP: désactivation du composant distant ${type} impossible`, error);
      }
    }
    if (typeof puppet.DisableCollision === 'function' && typeof puppet.EnableCollision === 'function') {
      try {
        puppet.DisableCollision();
        restore.push(() => puppet.EnableCollision());
      } catch (error) {
        log('CyberRP: désactivation de la collision distante impossible', error);
      }
    }
  }

  function sync() {
    for (const id of hidden) {
      try {
        apply(id, mp.network.getPlayerGameId(id));
      } catch (error) {
        log('CyberRP: lecture du joueur distant impossible', error);
      }
    }
  }

  function setHidden(ids: number[]) {
    const localId = ids.length ? mp.network.getLocalPlayerId() : undefined;
    hidden = new Set(ids.filter((id) => id !== localId));
    for (const id of applied.keys()) if (!hidden.has(id)) undo(id);
    if (hidden.size) {
      sync();
      pending ??= setInterval(sync, 500);
    } else if (pending !== undefined) {
      clearInterval(pending);
      pending = undefined;
    }
  }

  mp.events.on('remotePlayerStreamIn', (id, gameId) => {
    try {
      apply(id, gameId);
    } catch (error) {
      log('CyberRP: masquage du joueur à son chargement impossible', error);
    }
  });
  mp.events.on('remotePlayerStreamOut', (id, gameId) => {
    if (applied.get(id)?.gameId === gameId) undo(id);
  });
  mp.events.on('resourceStop', () => setHidden([]));
  return { setHidden };
}
