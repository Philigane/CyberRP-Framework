import type { RPPlayer } from '@cyberrp/sdk/types';
import {
  announcementMaxLength,
  type AdminOutcome,
  type Announcement,
  type AnnounceAction,
} from '../../../shared/admin-tools';

export interface AdminAnnounceDeps {
  /** permission `announce` */
  allowed(adminId: number): boolean;
  onlinePlayers(): number[];
  player(id: number): RPPlayer | undefined;
  send(playerId: number, a: Announcement): void;
  log(message: string): void;
}

/** Admin announcements: to every online player, or to one player. */
export function createAdminAnnounce(d: AdminAnnounceDeps) {
  return {
    announce(adminId: number, a: AnnounceAction): AdminOutcome {
      if (!d.allowed(adminId)) return { ok: false, reason: 'forbidden' };
      const text = a.text.trim();
      if (!text || text.length > announcementMaxLength) return { ok: false, reason: 'invalid' };
      const announcement: Announcement = { scope: a.scope, text, from: 'Serveur' };
      if (a.scope === 'player') {
        if (!d.player(a.playerId)) return { ok: false, reason: 'notFound' };
        d.send(a.playerId, a.warning === true ? { ...announcement, warning: true } : announcement);
      } else {
        for (const id of d.onlinePlayers()) d.send(id, announcement);
      }
      const author = d.player(adminId)?.name ?? `#${adminId}`;
      d.log(`CyberRP: annonce ${a.scope === 'player' ? `au joueur ${a.playerId}` : 'serveur'} par ${author}: ${text}`);
      return { ok: true };
    },
  };
}

export type AdminAnnounce = ReturnType<typeof createAdminAnnounce>;
