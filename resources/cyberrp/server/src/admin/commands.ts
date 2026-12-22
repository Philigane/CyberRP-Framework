import type { RPPlayer, Vector3 } from '@cyberrp/sdk/types';
import type { AdminOutcome, AdminRefusal } from '../../../shared/admin-tools';
import { isPlayablePosition } from '../mp-position';
import type { AdminGroup } from './groups';
import { canModerate, hasPermission, type Permission } from './permissions';

type ConsolePlayer = { id: number };
type Handler = (
  player: ConsolePlayer | null,
  args: string[],
) => void | Promise<void>;
type SpawnPoint = Vector3 & { yaw: number };
export type UnstuckRequest = {
  requestId: number;
  position: Vector3;
  yaw: number;
};
export type AdminFlightState = { issues?: string[]; noclip: boolean; invisible: boolean };
export type AdminAction =
  | { action: 'position' | 'noclip' | 'stealth' }
  | { action: 'teleport'; position: Vector3 }
  | { action: 'unstuck'; playerId?: number | undefined }
  | { action: 'kick'; playerId: number; reason: string }
  | { action: 'ban'; accountId: number; reason: string }
  | { action: 'unban'; accountId: number };
const ARRIVAL_WINDOW_MS = 20_000;
const ARRIVAL_RADIUS = 6;
export interface AdminCommandsPort {
  add(name: string, handler: Handler): void;
}

export interface AdminDeps {
  canTravel?(id: number): boolean;
  travelBlocked?(id: number): string;
  needs?: Pick<import('../needs/service').NeedsService, 'set'>;
  death?: Pick<import('../death/service').DeathService,'adminHeal'|'adminHealed'>;
  rescueNotice?(id:number):string;
  eyeGlowCommand?(id: number, args: string[]): string;
  roleChanged?(accountId: number): void;
  player(id: number): RPPlayer | undefined;
  getGroup(accountId: number): AdminGroup;
  setGroup(accountId: number, group: AdminGroup): Promise<boolean>;
  setBan(
    accountId: number,
    reason?: string,
    actorAccountId?: number,
  ): Promise<boolean>;
  kickAccount(accountId: number): void;
  position(id: number): Vector3 | undefined;
  /** F7 admin places: position of `place:<id>`, undefined once removed. */
  place?(id: number): Promise<Vector3 | undefined>;
  reportPosition(id: number, serverPosition?: Vector3): void;
  unstuckSpawn(originId?: string): SpawnPoint | undefined;
  requestUnstuck(id: number, request: UnstuckRequest): void;
  saveUnstuck(id: number, point: SpawnPoint): Promise<void>;
  notice(id: number, message: string): void;
  noclip(id: number, enabled: boolean): void;
  stealth(id: number, enabled: boolean): boolean;
  publishStealth(): void;
  flightState(id: number, state: AdminFlightState): void;
  log(message: string): void;
  /** Admin gifts through the RP inventory; the refusal reason when refused (the admin got the notice). */
  giveItem?(
    actor: RPPlayer,
    target: RPPlayer,
    item: string,
    n: number,
  ): true | 'inventoryFull' | 'invalid';
  /** Lot 6: `rpjob` and `rpjobtest`; resolves to the reply for the admin. */
  jobsCommand?(
    id: number,
    name: 'rpjob' | 'rpjobtest',
    args: string[],
  ): Promise<string>;
  /** Lot 8: `rpveh give|org`; resolves to the reply for the admin. */
  vehiclesCommand?(id: number, args: string[]): Promise<string>;
  /** Lot 4.1q: server_settings rows (ITP settings set from the admin menu). */
  serverSettings?: {
    read(name: string): Promise<string | undefined>;
    write(name: string, value: string): Promise<void>;
  };
}

const ok: AdminOutcome = { ok: true };
const refuse = (reason: AdminRefusal): AdminOutcome => ({ ok: false, reason });

export function installAdminCommands(
  commands: AdminCommandsPort,
  deps: AdminDeps,
) {
  commands.add('rpeyeglow', (source, args) => {
    reply(source?.id, source ? deps.eyeGlowCommand?.(source.id, args) ?? 'CyberRP: indisponible.' : 'CyberRP: personnage requis.');
  });
  const flying = new Map<number, number>();
  const hidden = new Map<number, number>();
  const rescues = new Map<
    number,
    { target: RPPlayer; request: UnstuckRequest; expiresAt: number }
  >();
  let nextRequestId = 0;
  const flightState = (id: number): AdminFlightState => ({
    noclip: flying.has(id),
    invisible: hidden.has(id),
  });

  function reply(id: number | undefined, message: string) {
    if (id === undefined) deps.log(message);
    else deps.notice(id, message);
  }

  function allowedPlayer(id: number, permission: Permission) {
    const caller = deps.player(id);
    return caller && hasPermission(deps.getGroup(caller.accountId), permission)
      ? caller
      : undefined;
  }

  function adminCommand(
    permission: Permission,
    action: (caller: RPPlayer, args: string[]) => void,
  ): Handler {
    return (source, args) => {
      const id = source?.id || undefined;
      const caller =
        id === undefined ? undefined : allowedPlayer(id, permission);
      if (!caller) {
        reply(id, 'CyberRP: permission refusée.');
        return;
      }
      action(caller, args);
    };
  }

  function movePlayer(target: RPPlayer, position: Vector3, yaw?: number) {
    rescues.delete(target.id);
    stopFlight(target.id);
    target.setPosition(position, yaw);
  }

  function stopFlight(id: number) {
    const wasHidden = hidden.delete(id);
    const wasFlying = flying.delete(id);
    if (wasHidden) {
      deps.stealth(id, false);
      deps.publishStealth();
    }
    if (wasFlying) deps.noclip(id, false);
    if (wasHidden || wasFlying) deps.flightState(id, flightState(id));
  }

  function unstuck(target: RPPlayer, requester?: number, automatic=false): AdminOutcome {
    const origin = target.ext.origin;
    const point = deps.unstuckSpawn(
      typeof origin === 'string' ? origin : undefined,
    );
    if (!point || !isPlayablePosition(point)) {
      reply(requester, 'CyberRP: aucun point de déblocage valide.');
      return refuse('gameFailed');
    }
    const { x, y, z, yaw } = point;
    stopFlight(target.id);
    const request = { requestId: ++nextRequestId, position: { x, y, z }, yaw };
    rescues.set(target.id, {
      target,
      request,
      expiresAt: Date.now() + ARRIVAL_WINDOW_MS,
    });
    deps.requestUnstuck(target.id, request);
    deps.log(
      `CyberRP: déblocage demandé pour le joueur ${target.id} vers ${x}, ${y}, ${z}.`,
    );
    deps.notice(
      target.id,
      (automatic ? deps.rescueNotice?.(target.id) : undefined) ?? 'CyberRP: déplacement vers le point de déblocage demandé.',
    );
    return ok;
  }

  function rescueTarget(args: string[], requester?: number) {
    const [id] = args;
    const target =
      args.length === 1 && /^\d+$/.test(id ?? '')
        ? deps.player(Number(id))
        : undefined;
    if (target) unstuck(target, requester);
    else
      reply(
        requester,
        'CyberRP: unstuck <id joueur connecté avec un personnage chargé>',
      );
  }

  const unstuckFromGame = adminCommand('unstuck', (caller, args) => {
    if (args.length) rescueTarget(args, caller.id);
    else unstuck(caller, caller.id);
  });

  function teleport(caller: RPPlayer, position: Vector3) {
    movePlayer(caller, position);
    const { x, y, z } = position;
    deps.log(
      `CyberRP: téléportation demandée par le joueur ${caller.id} vers ${x}, ${y}, ${z}.`,
    );
  }

  function toggleNoclip(caller: RPPlayer) {
    const enabled = !flying.has(caller.id);
    if (enabled) flying.set(caller.id, caller.accountId);
    else flying.delete(caller.id);
    deps.noclip(caller.id, enabled);
    deps.flightState(caller.id, flightState(caller.id));
    deps.notice(
      caller.id,
      enabled
        ? 'CyberRP: noclip activé. WASD/ZQSD et souris, Espace pour monter, Maj pour descendre.'
        : 'CyberRP: noclip désactivé.',
    );
  }

  function toggleStealth(caller: RPPlayer): AdminOutcome {
    const id = caller.id;
    const enabled = !hidden.has(id);
    if (!deps.stealth(id, enabled)) return refuse('gameFailed');
    if (enabled) hidden.set(id, caller.accountId);
    else hidden.delete(id);
    deps.publishStealth();
    deps.flightState(id, flightState(id));
    deps.notice(
      id,
      enabled
        ? 'CyberRP: invisibilité activée.'
        : 'CyberRP: invisibilité désactivée.',
    );
    return ok;
  }

  function kick(caller: RPPlayer, playerId: number, reason: string): AdminOutcome {
    const target = deps.player(playerId);
    const message = reason.replace(/[\r\n]/g, ' ').trim();
    if (!target) return refuse('notFound');
    if (target.id === caller.id) return refuse('self');
    if (!message || message.length > 160) return refuse('invalid');
    if (
      !canModerate(
        deps.getGroup(caller.accountId),
        deps.getGroup(target.accountId),
      )
    )
      return refuse('forbidden');
    stopFlight(target.id);
    target.kick(message);
    deps.log(
      `CyberRP: joueur ${playerId} expulsé par le compte ${caller.accountId}. Motif : ${message}`,
    );
    deps.notice(caller.id, `CyberRP: joueur ${playerId} expulsé.`);
    return ok;
  }

  async function changeBan(
    accountId: number,
    reason?: string,
    actor?: RPPlayer,
  ): Promise<AdminOutcome> {
    const message = reason?.replace(/[\r\n]/g, ' ').trim();
    if (!Number.isSafeInteger(accountId) || accountId < 1) return refuse('invalid');
    if (accountId === actor?.accountId) return refuse('self');
    if (message !== undefined && (!message || message.length > 160))
      return refuse('invalid');
    if (
      actor &&
      !canModerate(deps.getGroup(actor.accountId), deps.getGroup(accountId))
    )
      return refuse('forbidden');
    try {
      if (!(await deps.setBan(accountId, message, actor?.accountId)))
        return refuse('gameFailed');
    } catch (error) {
      deps.log(
        `CyberRP: modification du bannissement du compte ${accountId} impossible: ${String(error)}`,
      );
      return refuse('gameFailed');
    }
    if (message !== undefined) {
      try {
        deps.kickAccount(accountId);
      } catch (error) {
        deps.log(
          `CyberRP: compte ${accountId} banni, déconnexion immédiate impossible: ${String(error)}`,
        );
      }
    }
    const action = message === undefined ? 'débanni' : 'banni';
    deps.log(
      `CyberRP: compte ${accountId} ${action} par ${actor?.accountId ?? 'la console'}${message ? ` — ${message}` : ''}.`,
    );
    return ok;
  }

  function banCommand(ban: boolean): Handler {
    return async (source, [id, ...rest]) => {
      const actor = source?.id ? allowedPlayer(source.id, 'ban') : undefined;
      if (source?.id && !actor) {
        reply(source.id, 'CyberRP: permission refusée.');
        return;
      }
      const usage = ban
        ? 'rpban <id compte CyberRP> <motif>'
        : 'rpunban <id compte CyberRP>';
      const ok =
        /^\d+$/.test(id ?? '') &&
        (ban || rest.length === 0) &&
        (await changeBan(Number(id), ban ? rest.join(' ') : undefined, actor)).ok;
      reply(
        actor?.id,
        ok
          ? 'CyberRP: bannissement mis à jour.'
          : `CyberRP: action refusée. ${usage}`,
      );
    };
  }

  const toggleInvisibleCommand = adminCommand('noclip', (caller) => {
    toggleStealth(caller);
  });
  const handlers: Record<string, Handler> = {
    needs: adminCommand('health', (caller, args) => {
      const usage = () => reply(caller.id, 'CyberRP: needs <hunger> <thirst> [cyberpsychosis] [playerId]');
      if (args.length < 2 || args.length > 4 || args.some(v => !v.trim() || !Number.isFinite(Number(v)))) return usage();
      const [hunger, thirst, cyberpsychosis, id] = args.map(Number);
      if (id !== undefined && (!Number.isSafeInteger(id) || id < 1)) return usage();
      const target = id === undefined ? caller : deps.player(id);
      const clamp = (v: number) => Math.min(100, Math.max(0, v));
      const patch = { hunger: clamp(hunger), thirst: clamp(thirst),
        ...(cyberpsychosis === undefined ? {} : { cyberpsychosis: clamp(cyberpsychosis) }) };
      if (!target || !deps.needs?.set(target.character.id, patch)) return usage();
      reply(caller.id, 'CyberRP: needs #' + target.id + ' ' + JSON.stringify(patch));
    }),
    async rpgroup(source, [id, group, ...extra]) {
      // The JS runtime can wrap the server console in an MpPlayer with ID 0.
      if (source?.id) {
        reply(source.id, 'CyberRP: commande réservée à la console serveur.');
        return;
      }
      const accountId = Number(id);
      if (
        !/^\d+$/.test(id ?? '') ||
        !Number.isSafeInteger(accountId) ||
        accountId < 1 ||
        (group !== 'admin' && group !== 'superadmin' && group !== 'user') ||
        extra.length
      ) {
        deps.log(
          'CyberRP: rpgroup <id compte CyberRP> <user|admin|superadmin>',
        );
        return;
      }
      try {
        if (!(await deps.setGroup(accountId, group))) {
          deps.log(`CyberRP: compte ${accountId} introuvable.`);
          return;
        }
      } catch (error) {
        deps.log(
          `CyberRP: changement du groupe impossible pour le compte ${accountId}: ${String(error)}`,
        );
        return;
      }
      if (group === 'user') {
        for (const id of new Set([...flying.keys(), ...hidden.keys()])) {
          if (flying.get(id) === accountId || hidden.get(id) === accountId)
            stopFlight(id);
        }
      }
      deps.publishStealth();
      deps.roleChanged?.(accountId);
      deps.log(
        `CyberRP: groupe ${group} enregistré pour le compte ${accountId}.`,
      );
    },
    rppos: adminCommand('position', (caller) => {
      deps.reportPosition(caller.id, deps.position(caller.id));
    }),
    unstuck(source, args) {
      if (source?.id) unstuckFromGame(source, args);
      else rescueTarget(args);
    },
    rptp: adminCommand('teleport', (caller, args) => {
      const [x, y, z] = args.map(Number);
      if (
        args.length !== 3 ||
        !args.every((arg) => arg.trim() && Number.isFinite(Number(arg))) ||
        (x === 0 && y === 0 && z === 0)
      ) {
        deps.notice(caller.id, 'CyberRP: rptp <x> <y> <z>');
        return;
      }
      if (deps.canTravel?.(caller.id) === false) return reply(caller.id, deps.travelBlocked?.(caller.id) ?? 'CyberRP: rptp');
      teleport(caller, { x, y, z });
    }),
    rpnoclip: adminCommand('noclip', toggleNoclip),
    rpinvisible: toggleInvisibleCommand,
    rpnoclipstealth: toggleInvisibleCommand,
    rpkick: adminCommand('kick', (caller, [id, ...reason]) => {
      if (
        !/^\d+$/.test(id ?? '') ||
        !kick(caller, Number(id), reason.join(' ')).ok
      ) {
        deps.notice(
          caller.id,
          'CyberRP: rpkick <id autre joueur connecté> <motif>',
        );
      }
    }),
    rpban: banCommand(true),
    rpunban: banCommand(false),
  };

  for (const [name, handler] of Object.entries(handlers))
    commands.add(name, handler);
  return {
    autoUnstuck(id:number) {
      const target=deps.player(id);
      return !!target && unstuck(target,undefined,true).ok;
    },
    isProtected: (id: number) => hidden.has(id),
    hiddenPlayersFor(id: number): number[] {
      if (allowedPlayer(id, 'noclip')) return [];
      return [...hidden.keys()].filter((other) => other !== id);
    },
    menuState: (id: number) =>
      allowedPlayer(id, 'position') ? flightState(id) : null,
    executeMenuAction(
      id: number,
      input: AdminAction,
    ): AdminOutcome | Promise<AdminOutcome> {
      const permission =
        input.action === 'stealth'
          ? 'noclip'
          : input.action === 'unban'
            ? 'ban'
            : input.action;
      const caller = allowedPlayer(id, permission);
      if (!caller) return refuse('forbidden');
      switch (input.action) {
        case 'position':
          deps.reportPosition(id, deps.position(id));
          return ok;
        case 'noclip':
          toggleNoclip(caller);
          return ok;
        case 'stealth':
          return toggleStealth(caller);
        case 'kick':
          return kick(caller, input.playerId, input.reason);
        case 'ban':
          return changeBan(input.accountId, input.reason, caller);
        case 'unban':
          return changeBan(input.accountId, undefined, caller);
        case 'teleport':
          if (!isPlayablePosition(input.position)) return refuse('invalid');
          if (deps.canTravel?.(caller.id) === false) return refuse('gameFailed');
          teleport(caller, input.position);
          return ok;
        case 'unstuck': {
          const target =
            input.playerId === undefined ? caller : deps.player(input.playerId);
          return target ? unstuck(target, id) : refuse('notFound');
        }
      }
    },
    forgetPlayer(id: number) {
      stopFlight(id);
      rescues.delete(id);
    },
    stopFlights() {
      for (const id of new Set([...flying.keys(), ...hidden.keys()]))
        stopFlight(id);
    },
    stopFlight,
    async confirmUnstuck(id: number, requestId: number, observed: Vector3) {
      const pending = rescues.get(id);
      if (!pending || pending.request.requestId !== requestId) return;
      if (
        pending.target !== deps.player(id) ||
        pending.expiresAt < Date.now()
      ) {
        rescues.delete(id);
        return;
      }
      const { position, yaw } = pending.request;
      if (
        !isPlayablePosition(observed) ||
        Math.hypot(
          observed.x - position.x,
          observed.y - position.y,
          observed.z - position.z,
        ) > ARRIVAL_RADIUS
      )
        return;
      rescues.delete(id);
      await deps.saveUnstuck(id, { ...position, yaw });
      deps.notice(id, 'CyberRP: point de déblocage atteint et sauvegardé.');
      deps.log(`CyberRP: point de déblocage sauvegardé pour le joueur ${id}.`);
    },
  };
}
