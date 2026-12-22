import type { DeathResume } from '../../../server/src/death/schema';

export function createResume(log: (message: string) => void, apply: () => boolean) {
  let pending: (DeathResume & { deadline: number; retry: number }) | undefined;
  let restoredId: number | undefined;
  return {
    start(request: DeathResume, now: number) {
      pending = { ...request, deadline: now + 45_000, retry: 0 };
    },
    restored(characterId: number) {
      restoredId = characterId;
    },
    reset() {
      pending = undefined;
      restoredId = undefined;
    },
    // Keep polling until the native health write is visible to the normal death watcher.
    tick(characterId: number | undefined, loading: boolean, now: number, down = false) {
      if (!pending) return false;
      if (characterId !== pending.characterId) return true;
      if (pending.appearance && restoredId !== characterId) {
        if (now < pending.deadline) return true;
        log('CyberRP: death resume appearance timeout after 45s');
        pending.appearance = false;
      }
      if (loading) return true;
      if (down) {
        pending = undefined;
        return false;
      }
      if (now >= pending.retry && apply()) pending.retry = now + 2000;
      return true;
    },
  };
}
