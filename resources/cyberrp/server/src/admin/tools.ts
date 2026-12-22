import type { RPPlayer, Vector3 } from '@cyberrp/sdk/types';
import catalog from '../../../shared/admin-catalog.json';
import { adminRpItems } from '../../../shared/admin-rp-items';
import fastTravelPoints from '../../../shared/fast-travel-points.json';
import { maximumGive, minuteInDay, weatherStates } from '../../../shared/admin-tools';
import type { TagPosition } from '../../../shared/player-tags';
import type { AdminOutcome, AdminPlayerEntry, AdminRefusal, HealthAction, ToolAction, Weather, WorldUpdate } from '../../../shared/admin-tools';
import { isPlayablePosition } from '../mp-position';
import type { Permission } from './permissions';

const itemIds = new Set([...catalog.items, ...adminRpItems].map((item) => item.id));
type Vehicle = (typeof catalog.vehicles)[number];
type VehiclePose = Vector3 & { yaw: number };

interface ToolDeps {
  allowed(id: number, permission: Permission): RPPlayer | undefined;
  player(id: number): RPPlayer | undefined;
  loadedPlayers?(): RPPlayer[];
  players(caller: number): AdminPlayerEntry[];
  position(player: RPPlayer): Promise<Vector3 | undefined>;
  dimension(id: number): number | undefined;
  teleport(player: RPPlayer, position: Vector3, dimension?: number): boolean | Promise<boolean>;
  give(actor: RPPlayer, target: RPPlayer, item: string, quantity: number):
    true | 'inventoryFull' | 'invalid' | Promise<true | 'inventoryFull' | 'invalid'>;
  adminHealed?(id:number):void;
  health(actor: RPPlayer, action: HealthAction): Promise<boolean>;
  vehiclePose(player: RPPlayer): Promise<VehiclePose | null>;
  vehicle(player: RPPlayer, model: Vehicle, position: VehiclePose): Promise<boolean>;
  /** Position of an admin place (`place:<id>`), undefined once removed. */
  place?(id: number): Promise<Vector3 | undefined>;
  world(id: number, update: WorldUpdate): void;
  weather(id: number, update: { scope: 'local' | 'server'; weather: Weather }): Promise<{ accepted: boolean; active: string }>;
  log(message: string, error?: unknown): void;
  now?: () => number;
}

export function createAdminTools(d: ToolDeps) {
  const spawningVehicles = new Set<number>();
  const serverWorld: WorldUpdate = { scope: 'server' };

  const now = d.now ?? Date.now;
  const pendingPositions = new Map<RPPlayer, { at: number; read: Promise<Vector3 | undefined> }>();

  function cachedPosition(player: RPPlayer) {
    const last = pendingPositions.get(player);
    if (last && now() - last.at < 1200) return last.read;
    const entry = { at: now(), read: d.position(player).catch(() => undefined) };
    pendingPositions.set(player, entry);
    void entry.read.then(() => {
      entry.at = now();
      setTimeout(() => {
        if (pendingPositions.get(player) === entry) pendingPositions.delete(player);
      }, 1200);
    });
    return entry.read;
  }

  async function tagPositions(id: number): Promise<TagPosition[] | null> {
    const actor = d.allowed(id, 'players');
    const dimension = d.dimension(id);
    if (!actor || dimension === undefined) return null;
    const others = (d.loadedPlayers?.() ?? []).filter((player) => player !== actor && d.dimension(player.id) === dimension);
    const positions = await Promise.all(others.map(async (player) => {
      const position = await cachedPosition(player);
      if (d.player(player.id) !== player || d.dimension(player.id) !== dimension) return undefined;
      return { id: player.id, position: position && isPlayablePosition(position) ? position : null };
    }));
    if (d.allowed(id, 'players') !== actor || d.dimension(id) !== dimension) return null;
    return positions.filter((position) => position !== undefined);
  }
  const latestClock = () => serverWorld.clock && { at: now(), minute: minuteInDay(serverWorld.clock, now()) };

  function publishWorld(id: number) {
    if (serverWorld.clock || serverWorld.weather) d.world(id, { ...serverWorld, clock: latestClock(), sync: true });
  }

  function syncClock() {
    const clock = latestClock();
    if (clock) d.world(-1, { scope: 'server', clock, sync: true });
  }

  const ok: AdminOutcome = { ok: true };
  const refuse = (reason: AdminRefusal): AdminOutcome => ({ ok: false, reason });

  async function execute(id: number, input: ToolAction): Promise<AdminOutcome> {
    let permission: Permission;
    switch (input.action) {
      case 'teleportPlayer': case 'teleportLocation': permission = 'teleport'; break;
      case 'give': case 'vehicle': permission = input.action; break;
      case 'heal': case 'godmode': permission = 'health'; break;
      case 'time': case 'weather': permission = input.scope === 'server' ? 'worldServer' : 'worldLocal'; break;
      case 'reset': permission = 'worldLocal'; break;
    }
    const actor = d.allowed(id, permission);
    if (!actor) {
      if (input.action === 'heal') d.log('CyberRP: heal rejected before client request for player ' + id);
      return refuse('forbidden');
    }
    const stillAllowed = () => d.allowed(id, permission) === actor;

    try {
      switch (input.action) {
        case 'heal':
        case 'godmode':
          if (!(await d.health(actor, input.action))) {
            if (input.action === 'heal') d.log('CyberRP: heal not confirmed by client for player ' + id);
            return refuse('gameFailed');
          }
          if (input.action === 'heal' && d.player(actor.id) === actor) d.adminHealed?.(actor.id);
          d.log('CyberRP: admin ' + actor.accountId + ' used ' + input.action + ' on character ' + actor.character.id + '.');
          return ok;
        case 'give': {
          const { item, quantity, playerId, characterId } = input;
          const target = d.player(playerId);
          if (!target || (characterId !== undefined && target.character.id !== characterId)) return refuse('notFound');
          if (!itemIds.has(item) || !Number.isInteger(quantity) || quantity < 1 || quantity > maximumGive) return refuse('invalid');
          const given = await d.give(actor, target, item, quantity);
          if (given !== true) return refuse(given);
          d.log('CyberRP: admin ' + actor.accountId + ' gave ' + quantity + ' × ' + item +
            ' to character ' + target.character.id + ' (player ' + playerId + ').');
          return ok;
        }
        case 'vehicle': {
          const vehicle = catalog.vehicles.find((entry) => entry.id === input.model);
          if (!vehicle || spawningVehicles.has(id)) return refuse('invalid');
          spawningVehicles.add(id);
          try {
            const position = await d.vehiclePose(actor);
            if (!stillAllowed()) return refuse('forbidden');
            if (!position || !isPlayablePosition(position) || !Number.isFinite(position.yaw)) return refuse('invalid');
            return (await d.vehicle(actor, vehicle, position)) ? ok : refuse('gameFailed');
          } finally {
            spawningVehicles.delete(id);
          }
        }
        case 'teleportPlayer': {
          const target = d.player(input.playerId);
          if (target === actor) return refuse('self');
          if (!target || target.character.id !== input.characterId) return refuse('notFound');
          const dimension = d.dimension(target.id);
          if (dimension === undefined) return refuse('notFound');
          const position = await d.position(target);
          if (!stillAllowed()) return refuse('forbidden');
          if (d.player(target.id) !== target || d.dimension(target.id) !== dimension) return refuse('notFound');
          if (!position || !isPlayablePosition(position)) return refuse('invalid');
          return (await d.teleport(actor, position, dimension)) ? ok : refuse('gameFailed');
        }
        case 'teleportLocation': {
          const place = /^place:(\d{1,10})$/.exec(input.location);
          if (place) {
            const position = await d.place?.(Number(place[1]));
            if (!stillAllowed()) return refuse('forbidden');
            if (!position) return refuse('notFound');
            return (await d.teleport(actor, position)) ? ok : refuse('gameFailed');
          }
          const location = input.location.startsWith('ft:')
            ? fastTravelPoints.find((point) => point.id === input.location.slice(3))
            : catalog.locations.find((entry) => entry.id === input.location);
          if (!location) return refuse('invalid');
          return (await d.teleport(actor, location.position)) ? ok : refuse('gameFailed');
        }
        case 'time': {
          const { hours, minutes, scope } = input;
          if (!Number.isInteger(hours) || hours < 0 || hours > 23 ||
              !Number.isInteger(minutes) || minutes < 0 || minutes > 59) return refuse('invalid');
          const clock = { at: now(), minute: hours * 60 + minutes };
          if (scope === 'server') serverWorld.clock = clock;
          d.world(scope === 'server' ? -1 : id, { scope, clock });
          if (scope === 'server') d.log('CyberRP: admin ' + actor.accountId + ' set server time to ' + hours + 'h' + minutes + '.');
          return ok;
        }
        case 'weather': {
          const { weather, scope } = input;
          if (!weatherStates.includes(weather)) return refuse('invalid');
          const update = { scope, weather };
          const { accepted, active } = await d.weather(id, update);
          const confirmed = accepted && active === weather;
          d.log('CyberRP: weather ' + scope + ' requested=' + weather + ' active=' + (active || 'unknown') +
            ' accepted=' + accepted + ' for admin ' + actor.accountId);
          if (!stillAllowed()) return refuse('forbidden');
          if (!confirmed) return refuse('gameFailed');
          if (scope === 'server') {
            serverWorld.weather = weather;
            for (const target of d.loadedPlayers?.() ?? []) {
              if (target.id !== id) d.world(target.id, update);
            }
          }
          return ok;
        }
        case 'reset':
          d.world(id, { ...serverWorld, clock: latestClock(), scope: 'local', reset: input.setting });
          return ok;
      }
    } catch (error) {
      d.log('CyberRP: admin action failed (' + input.action + ')', error);
      return refuse('gameFailed');
    }
  }

  return {
    execute,
    tagPositions,
    publishWorld,
    syncClock,
    players: (id: number) => d.allowed(id, 'players') ? d.players(id) : null,
  };
}
