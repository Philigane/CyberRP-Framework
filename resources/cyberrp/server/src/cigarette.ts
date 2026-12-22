import type { CyberRPServerApi } from '@cyberrp/sdk/types';

type Session = { seated: boolean; timer?: ReturnType<typeof setTimeout> };

export function createCigarette(d: {
  leaning(id: number): boolean;
  published?(id: number): boolean;
  seated(id: number): boolean;
  blocked(id: number): boolean;
  enabled?(): boolean;
  seconds(): number;
  start(id: number): Promise<boolean>;
  stop(id: number): void;
  smoke(id: number, on: boolean): boolean;
  log?(message: string): void;
}) {
  const blocked = (id: number) => d.enabled?.() === false || d.blocked(id);
  const sessions = new Map<number, Session>();
  function stop(id: number) {
    const session = sessions.get(id);
    if (!session) return;
    sessions.delete(id);
    if (session.timer) clearTimeout(session.timer);
    d.smoke(id, false);
    d.stop(id);
  }
  async function use(id: number, remove: () => boolean) {
    if (sessions.has(id) || d.leaning(id) || blocked(id)) return false;
    const session: Session = { seated: d.seated(id) };
    sessions.set(id, session);
    try {
      if (await d.start(id) !== true || sessions.get(id) !== session || d.leaning(id) ||
        d.seated(id) !== session.seated || blocked(id) || !remove()) {
        if (sessions.get(id) === session) stop(id);
        return false;
      }
      d.smoke(id, true);
      session.timer = setTimeout(() => stop(id), d.seconds() * 1000);
      return true;
    } catch { if (sessions.get(id) === session) stop(id); return false; }
  }
  function reconcilePlayer(id: number) {
    const session = sessions.get(id);
    if (!session) return;
    if (d.leaning(id) || d.seated(id) !== session.seated || blocked(id) ||
      (session.timer && d.published?.(id) === false)) stop(id);
  }
  return { use, stop, reconcilePlayer,
    reconcile() { for (const id of sessions.keys()) reconcilePlayer(id); },
    dispose() { for (const id of sessions.keys()) stop(id); },
    register(api: Pick<CyberRPServerApi, 'inventory'>) {
      api.inventory.defineItem({ id: 'cyberrp:cigarette', category: 'consumable', weight: 0.01,
        stackable: true, maxStack: 100, labels: { fr: 'Cigarette', en: 'Cigarette' } });
      return api.inventory.registerUsable('cyberrp:cigarette', (player, entry) => {
        if (sessions.has(player.id) || d.leaning(player.id) || blocked(player.id)) {
          d.log?.('CyberRP: cigarette refused for player ' + player.id + ' (smoking=' + sessions.has(player.id) +
            ' seated=' + d.seated(player.id) + ' blocked=' + blocked(player.id) + ')');
          return false;
        }
        void use(player.id, () => api.inventory.of(player).removeEntry(entry.id, 1).ok);
      });
    },
  };
}
