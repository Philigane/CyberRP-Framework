import { inspectComponents } from './components';
import { randomBytes } from 'node:crypto';
import { createEyeGlow } from './eye-glow';
import { createEyeGlowCommand } from './admin/eye-glow';
import type { CyberRPConfig } from './config/config';
import adminCatalog from '../../shared/admin-catalog.json';
import type { Pose } from '../../shared/vehicles';
import { browser } from './rpc/browser';
import './zod-setup';
import { RpcRouter } from '@cybermp/rpc-router/server';
import type { RpcServerContext } from '@cybermp/rpc-server';
import { describeError } from '@cyberrp/sdk/describe-error';
import { callbackTimeout } from '../../shared/callbacks';
import { INTERACTION_SETTINGS_META, interactionSettings } from '../../shared/interaction-settings';
import { HOLO_MAP_SETTINGS_META } from '../../shared/holo-map';
import type { NotificationTone } from '../../shared/ui';
import { setFallbackLocale } from '../../shared/ui';
import { type AdminDeps, installAdminCommands } from './admin/commands';
import { chatSucceeded } from './admin/chat-outcome';
import { hasPermission } from './admin/permissions';
import { createAdminTools } from './admin/tools';
import { startCore, type Transport } from './bootstrap';
import { loadConfig } from './config/config';
import { createMariaDb } from './db/mariadb-db';
import { createCigarette } from './cigarette';
import { createUpperBodyRelay } from './upper-body';
import { createInteractionState } from './interactions';
import { createEmoteState } from './emotes';
import { preRegisterEvents } from './events/early-events';
import { remoteAppearance } from './remote-appearance';
import { createHolsterState } from './holster';
import { createItpSettings, createThirdPersonSwitch } from './itp-settings';
import { mp } from './mp';
import { readMpPosition } from './mp-position';
import { client } from './rpc/client';
import { buildRouter } from './rpc/router';
import { rpc } from './rpc/rpc';
import { createThirdPersonPolicy } from './third-person';
import { createServerMenus } from './ui/menus';
import { createNotifier, noticeTone } from './ui/notify';
import { forgetAdminVehicle, trackAdminVehicle } from './world/admin-vehicles';
import type { WorldEntities } from './world/entities';

const log = (message: string, error?: unknown) => {
  if (error === undefined) console.log(message);
  // An Error prints as `{ }` in the server console: describe it instead.
  else console.error(`${message}: ${describeError(error)}`);
};

const componentCheck = setTimeout(() => {
  const issues = inspectComponents(mp.resources);
  log('CyberRP: composants ' + (issues.join(', ') || 'OK'));
}, 5000);
const c = client.cyberrp;
// `notifications.defaultSeconds` of the config, known once the core loads it
let notificationSeconds = 5;
// `defaultLocale` of the config, known once the core loads it
let defaultLocale = 'fr';
// Lot 9: what the server tells a player is an on-screen notification (also written to the F8 log).
const notifier = createNotifier({
  send: (id, n) => client.ui.notify.trigger(id, n),
  locale: (id) => adminRuntime?.player(id)?.locale ?? defaultLocale,
  log,
  defaultSeconds: () => notificationSeconds,
});
const notice = (
  id: number,
  text: string,
  tone: NotificationTone = noticeTone(text),
) => notifier.notify(id, { text, tone });
const uiMenus = createServerMenus({
  send: {
    open: (id, token, def) => client.ui.menu.open.trigger(id, { token, def }),
    close: (id, token) => client.ui.menu.close.trigger(id, { token }),
  },
  locale: (id) => adminRuntime?.player(id)?.locale ?? defaultLocale,
  log,
});
const observedSpawns = new Set<number>();
let spawnWithoutBodyFor: number | undefined;

if (globalThis.process?.env.NODE_ENV === 'development') {
  mp.commands.add('rp_probe_skip_body', (source, [value, ...extra]) => {
    if (source?.id) return;
    const id = Number(value);
    if (
      extra.length ||
      !/^\d+$/.test(value ?? '') ||
      !Number.isSafeInteger(id) ||
      id < 1
    ) {
      log(
        `CyberRP: rp_probe_skip_body <character id> | armed: ${spawnWithoutBodyFor ?? 'none'}`,
      );
      return;
    }
    spawnWithoutBodyFor = id;
    log(`CyberRP: spawn body probe armed for character ${id}, next spawn only`);
  });
}

function describeReplication(id: number): string {
  const spawn = observedSpawns.has(id) ? 'observé' : 'non observé';
  try {
    const player = mp.players.at(id);
    if (!player) return `entité absente | playerSpawn ${spawn}`;
    const raw = player.position as unknown;
    let position: string;
    if (Array.isArray(raw)) {
      position = `[${raw.slice(0, 3).map(String).join(', ')}]`;
    } else if (raw && typeof raw === 'object') {
      const p = raw as { x?: unknown; y?: unknown; z?: unknown };
      position = `{x: ${String(p.x)}, y: ${String(p.y)}, z: ${String(p.z)}}`;
    } else {
      position = String(raw);
    }
    return `dimension ${String(player.dimension)} | entité ${String(player.exist)} | playerSpawn ${spawn} | position brute ${position}`;
  } catch (error) {
    return `playerSpawn ${spawn} | lecture serveur échouée (${describeError(error)})`;
  }
}

function createTransport(): Transport {
  return {
    inventoryMirror: (id, mirror) =>
      client.inventory.mirror.trigger(id, mirror),
    inventoryChanged: (id, view) => browser.inventory.changed.trigger(id, view),
    inventoryUse: (id, item) => client.inventory.use.trigger(id, item),
    inventoryBags: (id, piles) => client.inventory.bags.trigger(id, piles),
    keyActions: (id, list) => client.keys.serverActions.trigger(id, list),
    keysConfig: (id, config) => client.keys.config.trigger(id, config),
    uiConfig: (id, config) => client.ui.config.trigger(id, config),
    deathResume: (id, request) => client.death.resume.trigger(id, request),
    needsSettings: (id, value) => client.needs.settings.trigger(id, value),
    needsState: (id, value) => client.needs.state.trigger(id, value),
    needsStarve: (id, fraction) => client.needs.starve.trigger(id, { fraction }),
    deathState: (id,state) => client.death.state.trigger(id,state),
    deathSettings: (id,settings) => client.death.settings.trigger(id,settings),
    requestWake: (id,request) => client.death.wake.call(id,request,undefined,{timeout:15000}),
    doorsSync: (id, message) => client.doors.sync.trigger(id, message),
    vehiclesState: (id, state) => client.vehicles.state.trigger(id, state),
    vehiclesLocate: (id, point) => client.vehicles.locate.trigger(id, point),
    moneyMachines: (id, items) => client.money.machines.trigger(id, items),
    jobsProposal: (id, proposal) => client.jobs.proposal.trigger(id, proposal),
    mapPoints: (id, points) => client.mapPoints.set.trigger(id, points),
    session: {
      showLogin: (id, error) => c.showLogin.trigger(id, { error }),
      showCharacters: (id, view) =>
        c.showCharacters.trigger(id, {
          ...view,
          characters: view.characters as unknown as Record<string, unknown>[],
        }),
      showCreation: (id, view) =>
        c.showCreation.trigger(id, {
          stepId: String(view.step ?? ''),
          payload: view,
        }),
      spawn: (id, position, yaw, bodySex) =>
        c.spawn.trigger(id, { position, yaw, ...(bodySex ? { bodySex } : {}) }),
      setLocale: (id, state) => c.setLocale.trigger(id, state),
      remember: (id, token) => c.remember.trigger(id, token),
      forget: (id) => c.forget.trigger(id),
    },
    creation: {
      showCreation: (id, stepId, payload) =>
        c.showCreation.trigger(id, { stepId, payload }),
      notifyDraftRestored: (id) => c.draftRestored.trigger(id),
      showError: (id, key, fields) =>
        c.creationError.trigger(id, { key, fields }),
    },
    callClientCallback: (id, input) =>
      client.sdk.invoke.call(id, input, undefined, { timeout: callbackTimeout }),
    teleport: (id, position, yaw) => c.teleport.trigger(id, { position, yaw }),
    adminNotice: (id, message, tone) => notice(id, message, tone),
    adminAnnounce: (id, a) => client.ui.announce.trigger(id, a),
    ui: { notifier, menus: uiMenus },
    adminPosition: (id, position) => {
      const diagnostic = `CyberRP: réplication du joueur ${id} | ${describeReplication(id)}`;
      log(diagnostic);
      notice(id, diagnostic);
      c.adminPosition.trigger(id, position ? { position } : {});
    },
    adminNoclip: (id, enabled) => {
      if (mp.players.at(id)?.exist) c.adminNoclip.trigger(id, enabled);
    },
    adminStealth: (id, enabled) => {
      try {
        if (!mp.players.at(id)?.exist) return !enabled;
        c.adminNoclipProtection.trigger(id, enabled);
        return true;
      } catch (error) {
        log(`CyberRP: échec du mode discret pour le joueur ${id}`, error);
        return false;
      }
    },
    publishAdminStealth: () => {
      for (const player of mp.players.toArray()) {
        if (player.exist)
          c.adminStealthVisibility.trigger(
            player.id,
            adminCommands.hiddenPlayersFor(player.id),
          );
      }
    },
    adminFlightState: (id, state) => {
      if (mp.players.at(id)?.exist) c.adminFlightState.trigger(id, state);
    },
    requestUnstuck: (id, request) => c.unstuck.trigger(id, request),
    playerLoaded: (id, info) => {
      c.playerLoaded.trigger(id, info);
      thirdPersonPolicy.publish(id);
      adminTools.publishWorld(id);
      c.adminStealthVisibility.trigger(id, adminCommands.hiddenPlayersFor(id));
    },
    apply(handlers, keys) {
      for (const [id, permission, fr, en] of [
        ['noclip', 'noclip', 'Basculer noclip', 'Toggle noclip'],
        ['godmode', 'health', 'Basculer invincibilité', 'Toggle godmode'],
        ['heal', 'health', 'Se soigner', 'Heal yourself'],
      ] as const)
        keys?.register(
          'cyberrp:admin',
          {
            id: `cyberrp:admin.${id}`,
            label: { fr, en },
            category: 'admin',
            defaultKey: null,
            permission,
          },
          (playerId) => {
            if (id === 'noclip')
              void adminCommands.executeMenuAction(playerId, {
                action: 'noclip',
              });
            else
              void adminTools
                .execute(playerId, { action: id })
                .catch((error) =>
                  log('CyberRP: [keys] admin action failed', error),
                );
          },
        );
      const r = new RpcRouter<RpcServerContext>(rpc);
      r.apply(
        buildRouter(
          r,
          handlers,
          adminTools,
          emotes,
          thirdPersonPolicy.get,
          adminItpSettings,
          holster,
          keys,
          uiMenus,
          eyeGlow,
          {
            ...interactions,
            set(id, place) {
              const accepted = interactions.set(id, place);
              if (accepted && !place) cigarette.stop(id);
              else if (accepted) cigarette.reconcilePlayer(id);
              return accepted;
            },
          },
          upperBodyRelay,
        ),
      );
    },
  };
}

// Registered now, while the script loads: see preRegisterEvents.
const events = preRegisterEvents(
  mp as never,
  ['cyberrp:handshake', 'playerDisconnected', 'resourceStop'],
  log,
);
mp.events.on('playerSpawn', (id) => {
  observedSpawns.add(id);
  log(`CyberRP: playerSpawn ${id} | ${describeReplication(id)}`);
});
events.on('playerDisconnected', (id: number) => {
  observedSpawns.delete(id);
  uiMenus.dropped(id);
});

// Like event listeners, console commands must be registered while the resource loads.
let adminRuntime: AdminDeps | undefined;
// biome-ignore format: Preserve the existing adjacent camera integration block.
const settingsRows = {
  read: (name: string) => adminRuntime?.serverSettings?.read(name) ?? Promise.resolve(undefined),
  write: (name: string, value: string) =>
    adminRuntime?.serverSettings?.write(name, value) ?? Promise.reject(new Error('CyberRP is starting')),
};
// The admin's F4 switch; third person needs both it and the JSON flag.
const thirdPersonSwitch = createThirdPersonSwitch({ ...settingsRows, log });
const thirdPersonPolicy = createThirdPersonPolicy({
  read: () => {
    const config = JSON.parse(
      mp.resources.loadFile('cyberrp', 'cyberrp.config.json'),
    );
    return thirdPersonSwitch.get()
      ? config
      : { ...config, allowThirdPerson: false };
  },
  viewers: () =>
    mp.players
      .toArray()
      .filter((p) => p.exist && !!adminRuntime?.player(p.id))
      .map((p) => p.id),
  publish: (id, allowed) => client.thirdPerson.permission.trigger(id, allowed),
  log,
});
// ITP settings an admin sets in the F7 menu (server_settings row, meta cyberrp:itpSettings).
const itpSettings = createItpSettings({
  ...settingsRows,
  publish: (key, value) => mp.meta.setGlobalMeta(key, value, true),
  restart: (name) => mp.resources.restart(name),
  log,
});
const itpAdmin = (id: number) => {
  const actor = adminRuntime?.player(id);
  return actor &&
    adminRuntime &&
    hasPermission(adminRuntime.getGroup(actor.accountId), 'worldServer')
    ? actor
    : undefined;
};
const adminItpSettings = {
  get: (id: number) => (itpAdmin(id) ? itpSettings.get() : null),
  set: async (id: number, settings: Parameters<typeof itpSettings.set>[0]) => {
    const actor = itpAdmin(id);
    return actor ? itpSettings.set(settings, actor.name) : false;
  },
  thirdPerson: (id: number) => (itpAdmin(id) ? thirdPersonSwitch.get() : null),
  setThirdPerson: async (id: number, enabled: boolean) => {
    const actor = itpAdmin(id);
    if (!actor) return false;
    await thirdPersonSwitch.set(enabled, actor.name);
    syncThirdPerson();
    return true;
  },
};
// Lot 4.1p: the Immersive Third Person Lua shim (resources/hotreload) reads this synced global.
let thirdPersonMeta: { value: boolean; at: number } | undefined;
function syncThirdPerson() {
  const allowed = thirdPersonPolicy.refresh();
  const now = Date.now();
  if (thirdPersonMeta?.value === allowed && now - thirdPersonMeta.at < 15000)
    return;
  try {
    mp.meta.setGlobalMeta('cyberrp:allowThirdPerson', allowed, true);
    if (thirdPersonMeta?.value !== allowed)
      log(`CyberRP: TPP global meta cyberrp:allowThirdPerson=${allowed}`);
    thirdPersonMeta = { value: allowed, at: now };
  } catch (error) {
    log('CyberRP: TPP global meta publish failed', error);
  }
}
syncThirdPerson();
const thirdPersonSync = setInterval(syncThirdPerson, 1000);
let interactionConfig = interactionSettings();
const emotes = createEmoteState({
  consumablesEnabled: () => interactionConfig.consumables,
  dimension: (id) =>
    adminRuntime?.player(id) && mp.players.exists(id)
      ? mp.players.at(id).dimension
      : undefined,
  viewers: () =>
    mp.players
      .toArray()
      .filter((player) => player.exist && !!adminRuntime?.player(player.id))
      .map((player) => player.id),
  publish: (viewer, state) => client.emotes.update.trigger(viewer, state),
});
const upperBodyRelay = createUpperBodyRelay({
  enabled: () => interactionConfig.consumables,
  now: Date.now,
  dimension: id => adminRuntime?.player(id) && mp.players.exists(id) ? mp.players.at(id).dimension : undefined,
  viewers: () => mp.players.toArray().filter(p => p.exist).map(p => p.id),
  publish: (id, event) => client.upperBody.update.trigger(id, event),
});
const interactions = createInteractionState({
  placesEnabled: () => interactionConfig.places,
  log,
  smokeStop: id => cigarette.stop(id),
  position: (id) => adminRuntime?.position(id),
  dimension: (id) =>
    adminRuntime?.player(id) && mp.players.exists(id)
      ? mp.players.at(id).dimension
      : undefined,
  viewers: () =>
    mp.players
      .toArray()
      .filter((player) => player.exist && !!adminRuntime?.player(player.id))
      .map((player) => player.id),
  publish: (viewer, state) => client.interactions.update.trigger(viewer, state),
});
let cigaretteSeconds = 180;
const cigarette = createCigarette({
  enabled: () => interactionConfig.cigarette,
  seated: id => interactions.isSeated(id),
  leaning: id => interactions.isLeaning(id),
  published: id => interactions.isSmoking(id),
  blocked: id => !adminRuntime?.player(id) || !mp.players.exists(id) || !!mp.players.at(id).vehicle || emotes.list(id).some(state => state.playerId === id),
  seconds: () => cigaretteSeconds,
  start: id => client.interactions.smoke.call(id, true, undefined, { timeout: 5000 }),
  stop: id => { if (mp.players.exists(id)) void client.interactions.smoke.call(id, false).catch(error => log('CyberRP: smoke cleanup failed', error)); },
  smoke: (id, on) => interactions.smoke(id, on),
  log,
});
// Reconcile dimension changes even if the actor sends no further interaction RPC.
const interactionsSync = setInterval(() => { interactions.list(0); cigarette.reconcile(); }, 1000);
const appearanceRelay = remoteAppearance(() => mp.players.toArray().filter(player => player.exist));
// CyberMP emits this native event before it is available in server-types.
interface AppearanceEvents {
  on(event: 'playerAppearanceChange', handler: (playerId: number, data: unknown) => void): void;
}
(mp.events as unknown as AppearanceEvents).on('playerAppearanceChange', appearanceRelay.changed);
events.on('playerDisconnected', appearanceRelay.drop);
events.on('resourceStop', appearanceRelay.stop);

const holster = createHolsterState({
  dimension: (id) =>
    adminRuntime?.player(id) && mp.players.exists(id)
      ? mp.players.at(id).dimension
      : undefined,
  viewers: () =>
    mp.players
      .toArray()
      .filter((player) => player.exist && !!adminRuntime?.player(player.id))
      .map((player) => player.id),
  publish: (viewer, state) => client.holster.update.trigger(viewer, state),
});
let eyeGlowConfig: CyberRPConfig['eyeGlow'] = { intensity: 0.1, colors: { 'cyberrp:map': 'cyan' }, defaultColor: 'cyan' };
const eyeGlow = createEyeGlow({
  config: () => eyeGlowConfig,
  dimension: (id) =>
    adminRuntime?.player(id) && mp.players.exists(id)
      ? mp.players.at(id).dimension
      : undefined,
  viewers: () =>
    mp.players
      .toArray()
      .filter((player) => player.exist && !!adminRuntime?.player(player.id))
      .map((player) => player.id),
  publish: (viewer, state) => client.eyeGlow.update.trigger(viewer, state),
});
const eyeGlowCommand = createEyeGlowCommand({
  eyeGlow,
  player: id => {
    const player = adminRuntime?.player(id);
    return player ? { group: adminRuntime!.getGroup(player.accountId) } : undefined;
  },
});
// Reconcile dimension changes even when no resource changes its request.
const eyeGlowSync = setInterval(() => { eyeGlow.list(0); }, 1000);
const adminCommands = installAdminCommands(mp.commands, {
  travelBlocked: id => adminRuntime?.travelBlocked?.(id) ?? 'CyberRP: rptp',
  canTravel: id => adminRuntime?.canTravel?.(id) ?? false,
  eyeGlowCommand: eyeGlowCommand.command,
  player: (id) => adminRuntime?.player(id),
  roleChanged: (id) => adminRuntime?.roleChanged?.(id),
  getGroup: (id) => adminRuntime?.getGroup(id) ?? 'user',
  setGroup: (id, group) =>
    adminRuntime?.setGroup(id, group) ??
    Promise.reject(new Error('CyberRP is starting')),
  setBan: (id, reason, actor) =>
    adminRuntime?.setBan(id, reason, actor) ??
    Promise.reject(new Error('CyberRP is starting')),
  kickAccount: (id) => adminRuntime?.kickAccount(id),
  position: (id) => adminRuntime?.position(id),
  reportPosition: (id, position) => adminRuntime?.reportPosition(id, position),
  get needs() { return adminRuntime?.needs; },
  rescueNotice: id=>adminRuntime?.rescueNotice?.(id) ?? '',
  unstuckSpawn: (origin) => adminRuntime?.unstuckSpawn(origin),
  requestUnstuck: (id, request) => adminRuntime?.requestUnstuck(id, request),
  saveUnstuck: (id, point) =>
    adminRuntime?.saveUnstuck(id, point) ??
    Promise.reject(new Error('CyberRP is starting')),
  notice: (id, message) => adminRuntime?.notice(id, message),
  noclip: (id, enabled) => adminRuntime?.noclip(id, enabled),
  stealth: (id, enabled) => adminRuntime?.stealth(id, enabled) ?? false,
  publishStealth: () => adminRuntime?.publishStealth(),
  flightState: (id, state) => adminRuntime?.flightState(id, state),
  log,
});
const ownedVehicles = new Map<number, Set<number>>();
let worldEntities: WorldEntities | undefined;

function clearAdminVehicles(id: number) {
  const owned = ownedVehicles.get(id);
  ownedVehicles.delete(id);
  for (const vehicle of owned ?? []) {
    if (worldEntities) forgetAdminVehicle(worldEntities, vehicle);
    if (mp.vehicles.exists(vehicle)) mp.vehicles.destroy(vehicle);
  }
}

const adminTools = createAdminTools({
  allowed: (id, permission) => {
    const actor = adminRuntime?.player(id);
    return actor &&
      adminRuntime &&
      hasPermission(adminRuntime.getGroup(actor.accountId), permission)
      ? actor
      : undefined;
  },
  player: (id) => adminRuntime?.player(id),
  loadedPlayers: () =>
    mp.players.toArray().flatMap((player) => {
      const character = player.exist && adminRuntime?.player(player.id);
      return character ? [character] : [];
    }),
  players: (caller) =>
    mp.players
      .toArray()
      .filter((player) => player.exist && player.id > 0)
      .map((player) => {
        const character = adminRuntime?.player(player.id);
        return {
          id: player.id,
          self: player.id === caller,
          nickname: player.nickname,
          ping: player.ping ?? 0,
          ...(character
            ? {
                character: {
                  accountId: character.accountId,
                  id: character.character.id,
                  name: character.name,
                },
              }
            : {}),
        };
      }),
  position: async (actor) => {
    const player = mp.players.at(actor.id);
    if (!player?.exist) return undefined;
    return (
      readMpPosition(player.position) ??
      (await client.adminTools.position.call(
        actor.id,
        actor.character.id,
        undefined,
        { timeout: callbackTimeout },
      )) ??
      undefined
    );
  },
  dimension: (id) => {
    const player = mp.players.at(id);
    return player?.exist ? player.dimension : undefined;
  },
  place: async (id) => adminRuntime?.place?.(id),
  teleport: async (actor, position, dimension) => {
    const player = mp.players.at(actor.id);
    if (!player?.exist) return false;
    if (!adminRuntime?.canTravel?.(actor.id)) return false;
    const previous = player.dimension;
    const changed = dimension !== undefined && dimension !== previous;
    if (changed) player.dimension = dimension;
    let moved = false;
    try {
      moved = (await adminCommands.executeMenuAction(actor.id, {
        action: 'teleport',
        position,
      })).ok;
      return moved;
    } finally {
      if (changed && !moved && player.exist) player.dimension = previous;
    }
  },
  give: (actor, target, item, quantity) =>
    adminRuntime?.giveItem?.(actor, target, item, quantity) ?? 'invalid',
  adminHealed: id=>adminRuntime?.death?.adminHealed(id),
  health: (actor, action) => {
    const heal=()=>client.adminTools.health.call(
      actor.id,
      { action, characterId: actor.character.id },
      undefined,
      { timeout: callbackTimeout },
    );
    return action==='heal' && adminRuntime?.death ? adminRuntime.death.adminHeal(actor.id,heal) : heal();
  },
  vehiclePose: (actor) =>
    client.adminTools.vehiclePose.call(
      actor.id,
      actor.character.id,
      undefined,
      { timeout: 2000 },
    ),
  vehicle: async (actor, model, position) => {
    const player = mp.players.at(actor.id);
    if (!player?.exist) return false;
    const owned = ownedVehicles.get(actor.id) ?? new Set<number>();
    const current = player.vehicle;
    if (current && !owned.has(current.id)) return false;
    const spawnLocal = async () => {
      if (
        adminRuntime?.player(actor.id) !== actor ||
        !hasPermission(adminRuntime.getGroup(actor.accountId), 'vehicle')
      )
        return false;
      const created = await client.adminTools.spawnLocalVehicle.call(
        actor.id,
        {
          characterId: actor.character.id,
          model: model.id,
          appearance: model.appearance,
          pose: position,
        },
        undefined,
        { timeout: 3100 },
      );
      if (created) {
        notice(
          actor.id,
          'CyberRP : véhicule de secours visible uniquement sur ton client.',
        );
        log(
          'CyberRP: temporary local vehicle ' +
            model.id +
            ' for admin ' +
            actor.accountId,
        );
      }
      return created;
    };
    if (!readMpPosition(player.position)) return spawnLocal();

    const vehicle = mp.vehicles.create({
      model: mp.hashes.tweakdbid(`Vehicle.${model.id}`),
      appearance: mp.hashes.cname(model.appearance),
      position: [position.x, position.y, position.z],
      yaw: position.yaw,
      dimension: player.dimension,
      health: 2000,
    });
    if (!vehicle?.exist) return false;
    const vehicleId = vehicle.id;
    const previousId = current?.id;
    owned.add(vehicleId);
    ownedVehicles.set(actor.id, owned);
    let confirmed = false;
    try {
      confirmed = await client.adminTools.sit.call(
        actor.id,
        { netId: vehicleId, mount: previousId === undefined },
        undefined,
        { timeout: 3900 },
      );
    } catch (error) {
      log(
        `CyberRP: timed out waiting for network vehicle #${vehicleId}`,
        error,
      );
    }
    const coordinates = [position.x, position.y, position.z]
      .map((coordinate) => coordinate.toFixed(2))
      .join(', ');
    log(
      'CyberRP: vehicle #' +
        vehicleId +
        ' ' +
        model.id +
        ' at (' +
        coordinates +
        ')' +
        ' client=' +
        (confirmed ? 'streamed' : 'unconfirmed') +
        ' for admin ' +
        actor.accountId,
    );
    if (!confirmed) {
      if (owned.delete(vehicleId) && mp.vehicles.exists(vehicleId))
        mp.vehicles.destroy(vehicleId);
      return spawnLocal();
    }
    if (worldEntities) {
      trackAdminVehicle(
        {
          registry: worldEntities,
          owned: ownedVehicles,
          destroy: (id) => {
            if (mp.vehicles.exists(id)) mp.vehicles.destroy(id);
          },
        },
        {
          id: actor.id,
          accountId: actor.accountId,
          characterId: actor.character.id,
          name: actor.name,
        },
        {
          id: vehicleId,
          label: model.name,
          position: { x: position.x, y: position.y, z: position.z },
          dimension: player.dimension,
        },
      );
    }
    if (previousId !== undefined && adminRuntime?.player(actor.id) === actor) {
      owned.delete(previousId);
      if (worldEntities) forgetAdminVehicle(worldEntities, previousId);
      if (mp.vehicles.exists(previousId)) mp.vehicles.destroy(previousId);
      void client.adminTools.sit
        .call(actor.id, { netId: vehicleId, mount: true }, undefined, {
          timeout: 3900,
        })
        .catch((error) =>
          log(
            `CyberRP: could not switch the driver to vehicle #${vehicleId}`,
            error,
          ),
        );
    }
    if (owned.size > 3) {
      const oldest = owned.values().next().value;
      if (oldest === undefined) return true;
      owned.delete(oldest);
      if (worldEntities) forgetAdminVehicle(worldEntities, oldest);
      if (mp.vehicles.exists(oldest)) mp.vehicles.destroy(oldest);
    }
    return true;
  },
  world: (id, update) => client.adminTools.world.trigger(id, update),
  weather: (id, update) =>
    client.adminTools.weather.call(id, update, undefined, { timeout: 3700 }),
  log,
});
const worldSync = setInterval(adminTools.syncClock, 15000);
for (const [command, action] of [
  ['rpgodmode', 'godmode'],
  ['rpheal', 'heal'],
] as const) {
  mp.commands.add(command, async (source, args) => {
    const id = source?.id;
    if (!id) {
      log(`CyberRP: ${command} est disponible en jeu pour les admins.`);
      return;
    }
    const ok = chatSucceeded(
      !args.length && (await adminTools.execute(id, { action })),
    );
    notice(
      id,
      ok
        ? action === 'heal'
          ? 'CyberRP : santé restaurée.'
          : 'CyberRP : Godmode basculé.'
        : action === 'heal'
          ? 'CyberRP : le soin ou la réanimation n’a pas été confirmé.'
          : 'CyberRP : action refusée.',
      ok ? 'success' : 'error',
    );
  });
}
for (const name of ['rpjob', 'rpjobtest'] as const) {
  mp.commands.add(name, async (source, args) => {
    const id = source?.id;
    if (!id) {
      log(`CyberRP: ${name} est disponible en jeu pour les admins.`);
      return;
    }
    const reply =
      (await adminRuntime?.jobsCommand?.(id, name, args)) ??
      'CyberRP: action refusée.';
    notice(id, reply);
  });
}
const vehicleChecks = new Map<number, object>();
events.on('playerDisconnected', (id) => { vehicleChecks.delete(id); });
mp.commands.add('rpvehcheck', async (source, args) => {
  const id = source?.id;
  const actor = id ? adminRuntime?.player(id) : undefined;
  if (!id || !actor || !adminRuntime || !hasPermission(adminRuntime.getGroup(actor.accountId), 'vehicle')) {
    if (id) notice(id, 'CyberRP: action refusée.', 'error');
    else log('CyberRP: rpvehcheck est disponible en jeu pour les admins.');
    return;
  }
  if (args.length === 1 && args[0] === 'stop') {
    try {
      await client.adminTools.stopVehicleCheck.call(id, undefined, undefined, { timeout: 2000 });
      notice(id, 'CyberRP: arrêt de la vérification demandé.');
    } catch (error) {
      log('CyberRP: rpvehcheck stop failed', error);
    }
    return;
  }
  if (args.length > 1 || (args[0] !== undefined && !/^\d+$/.test(args[0]))) {
    notice(id, 'CyberRP: rpvehcheck [début] | stop', 'error');
    return;
  }
  const from = Number(args[0] ?? 0);
  if (!Number.isSafeInteger(from) || from >= adminCatalog.vehicles.length) {
    notice(id, 'CyberRP: index de véhicule invalide.', 'error');
    return;
  }
  if (vehicleChecks.has(id)) {
    notice(id, 'CyberRP: une vérification tourne déjà. Utilisez rpvehcheck stop.', 'error');
    return;
  }
  const token = {};
  vehicleChecks.set(id, token);
  const list = adminCatalog.vehicles.slice(from).map(({ id, appearance }) => ({ id, appearance }));
  notice(id, `CyberRP: vérification de ${list.length} véhicules ; résultats dans le journal client.`);
  try {
    const accepted = await client.adminTools.checkVehicles.call(id,
      { characterId: actor.character.id, list, from }, undefined,
      { timeout: list.length * 3000 + 10000 });
    if (!accepted && adminRuntime.player(id) === actor) notice(id, 'CyberRP: vérification refusée par le client.', 'error');
  } catch (error) {
    log('CyberRP: rpvehcheck failed', error);
    if (adminRuntime.player(id) === actor) {
      await client.adminTools.stopVehicleCheck.call(id, undefined, undefined, { timeout: 2000 }).catch(() => {});
      notice(id, 'CyberRP: vérification interrompue.', 'error');
    }
  } finally {
    if (vehicleChecks.get(id) === token) vehicleChecks.delete(id);
  }
});
mp.commands.add('rpveh', async (source, args) => {
  const id = source?.id;
  if (!id) {
    log('CyberRP: rpveh est disponible en jeu pour les admins.');
    return;
  }
  const reply =
    (await adminRuntime?.vehiclesCommand?.(id, args)) ??
    'CyberRP: action refusée.';
  notice(id, reply);
});
mp.commands.add(
  'rpgive',
  async (source, [target, rawItem, count, ...extra]) => {
    const id = source?.id;
    const item = rawItem?.replace(/^Items\./, '');
    if (!id) {
      log('CyberRP: rpgive est disponible en jeu pour les admins.');
      return;
    }
    const ok = chatSucceeded(
      item &&
        /^\d+$/.test(target ?? '') &&
        /^\d+$/.test(count ?? '') &&
        !extra.length &&
        (await adminTools.execute(id, {
          action: 'give',
          item,
          playerId: Number(target),
          quantity: Number(count),
        })),
    );
    notice(
      id,
      ok
        ? 'CyberRP: objet donné.'
        : 'CyberRP: action refusée. rpgive <id joueur> <objet> <quantité>',
      ok ? 'success' : 'error',
    );
  },
);
events.on('playerDisconnected', clearAdminVehicles);
events.on('resourceStop', () => {
  clearTimeout(componentCheck);
  clearInterval(thirdPersonSync);
  clearInterval(eyeGlowSync);
  clearInterval(interactionsSync);
  cigarette.dispose();
  clearInterval(worldSync);
  for (const id of [...ownedVehicles.keys()]) clearAdminVehicles(id);
  adminCommands.stopFlights();
});
// This platform event expects a synchronous return value for cancellation.
mp.events.on('damage', (_sourceId, data) => {
  if (adminCommands.isProtected(data.victimId)) return false;
});

void startCore({
  mp: {
    events,
    players: mp.players,
    objects: mp.objects,
    hashes: mp.hashes,
    vehicles: {
      at: (id: number) => mp.vehicles.at(id),
      exists: (id: number) => mp.vehicles.exists(id),
      destroy: (id: number) => {
        if (mp.vehicles.exists(id)) mp.vehicles.destroy(id);
      },
      create: (model: string, appearance: string, pose: Pose) => {
        const vehicle = mp.vehicles.create({
          model: mp.hashes.tweakdbid(`Vehicle.${model}`),
          appearance: mp.hashes.cname(appearance),
          position: [pose.x, pose.y, pose.z],
          yaw: pose.yaw,
          dimension: pose.dimension,
          health: 2000,
        });
        // Health is not kept (lot 8): every spawn is whole; without it the game made wrecks or nothing.
        return vehicle?.exist ? vehicle.id : undefined;
      },
    },
  } as never,
  readResourceFile: (resource, path) => mp.resources.loadFile(resource, path),
  skipSpawnBodyProbe: (characterId) => {
    if (spawnWithoutBodyFor !== characterId) return false;
    spawnWithoutBodyFor = undefined;
    log(
      `CyberRP: spawn probe skips body preparation for character ${characterId}`,
    );
    return true;
  },
  admin: {
    bind: (deps) => {
      adminRuntime = deps;
      if (deps) {
        void itpSettings.load();
        void thirdPersonSwitch.load();
      }
    },
    forgetPlayer: (id) => {
      emotes.stop(id);
      cigarette.stop(id);
      interactions.stop(id);
      holster.stop(id);
      eyeGlow.stop(id);
      adminCommands.forgetPlayer(id);
    },
    autoUnstuck: adminCommands.autoUnstuck,
    confirmUnstuck: adminCommands.confirmUnstuck,
    menuState: (id) => {
      const state = adminCommands.menuState(id);
      return state && { ...state, issues: inspectComponents(mp.resources) };
    },
    executeMenuAction: adminCommands.executeMenuAction,
    stopFlight: adminCommands.stopFlight,
  },
  eyeGlow,
  outfit: {
    token: () => randomBytes(16).toString('hex'),
    send: (id, event) => client.outfit.start.trigger(id, event),
    stopRelay: upperBodyRelay.stopOutfit,
    blocked: id => !adminRuntime?.player(id) || !mp.players.exists(id) || !!mp.players.at(id).vehicle ||
      interactions.isSmoking(id) || emotes.list(id).some(state => state.playerId === id),
  },
  registerCigarette: inventory => { cigarette.register({ inventory }); },
  loadConfig() {
    const config = loadConfig();
    eyeGlowConfig = config.eyeGlow;
    cigaretteSeconds = config.interactions.cigaretteSeconds;
    interactionConfig = interactionSettings(config.interactions);
    try {
      mp.meta.setGlobalMeta(INTERACTION_SETTINGS_META, interactionConfig, true);
    } catch (error) {
      log('CyberRP: interaction settings publish failed', error);
    }
    notificationSeconds = config.notifications.defaultSeconds;
    defaultLocale = config.defaultLocale;
    setFallbackLocale(config.defaultLocale);
    try {
      mp.meta.setGlobalMeta(
        HOLO_MAP_SETTINGS_META,
        {
          minimap: config.hud.minimap,
          hiddenKinds: config.holoMap.hiddenKinds,
          keepVehicleCamera: config.holoMap.keepVehicleCamera,
        },
        true,
      );
    } catch (error) {
      log('CyberRP: holo map global meta publish failed', error);
    }
    return config;
  },
  createDb: createMariaDb,
  createTransport,
  log,
}).then((core) => {
  worldEntities = core?.worldEntities;
});
