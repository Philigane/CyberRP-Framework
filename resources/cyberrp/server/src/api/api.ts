import type { createEyeGlow } from '../eye-glow';
import { EYE_GLOW_ADMIN_OWNER } from '../../../shared/eye-glow';
import type {
  CyberRPCoreHandle,
  CyberRPEvents,
  CyberRPServerApi,
  Db,
  RPPlayer,
  PlayerGroup,
} from '@cyberrp/sdk/types';
import type { InventoryService } from '../inventory/service';
import { hasPermission } from '../admin/permissions';
import {
  callbackRequest, createCallbacks, decodeCallback, limitCallbacks, type CallbackRequest,
} from '../../../shared/callbacks';
import { API_MAJOR } from '@cyberrp/sdk/server';
import type { Emitter } from '../core/emitter';
import type { ExtensionRegistry } from '../core/extension-registry';
import type { PlayerRegistry } from '../core/player-registry';
import type { StepRegistry } from '../creation/step-registry';
import type { I18n } from '../i18n/i18n';
import type { LocaleRegistry } from '../i18n/locale-registry';
import type { IdentityRegistry } from '../identity/identity-registry';
import type { ServerActions } from '../ui/keys';
import type { ServerMenus } from '../ui/menus';
import type { Notifier } from '../ui/notify';

export interface CoreApiDeps {
  eyeGlow?: ReturnType<typeof createEyeGlow>;
  inventory: InventoryService;
  money: { forOwner(owner: string): CyberRPServerApi['money']; releaseOwner(owner: string): void };
  jobs: { forOwner(owner: string): CyberRPServerApi['jobs'] };
  needs?: CyberRPServerApi['needs'];
  death?: CyberRPServerApi['death'];
  doors?: CyberRPServerApi['doors'];
  vehicles: { forOwner(owner: string): CyberRPServerApi['vehicles'] };
  map: { forOwner(owner: string): CyberRPServerApi['map']; releaseOwner(owner: string): void };
  db: Db;
  players: PlayerRegistry;
  emitter: Emitter<CyberRPEvents>;
  extensions: ExtensionRegistry;
  steps: StepRegistry;
  identity: IdentityRegistry;
  i18n: I18n;
  /** declared languages and the language files of every resource (absent: fr/en, no files) */
  locales?: LocaleRegistry;
  group?(accountId: number): PlayerGroup;
  callClient?(id: number, input: CallbackRequest): Promise<string>;
  /** Lot 9: notifications and menus shown to players (absent: `ui` throws). */
  ui?: { notifier: Notifier; menus: ServerMenus };
  /** Lot 9: actions players bind to keys (absent: `keys` throws). */
  keys?: ServerActions;
}

/** Builds the handle handed to SDKs: the public API, per-owner scoping and release. */
export function buildCoreHandle(deps: CoreApiDeps): CyberRPCoreHandle & {
  invokeCallback(id: number, input: CallbackRequest): Promise<string>;
} {
  const callbacks = createCallbacks<[RPPlayer]>();
  const fromClient = limitCallbacks<RPPlayer>();
  const toClient = limitCallbacks<RPPlayer>();
  const resolvePlayer = (player: RPPlayer | number) => deps.players.get(typeof player === 'number' ? player : player.id);
  const group = (player: RPPlayer | number) => {
    const loaded = resolvePlayer(player);
    return loaded && (deps.group?.(loaded.accountId) ?? 'user');
  };
  const playerId = (player: RPPlayer | number) => (typeof player === 'number' ? player : player.id);
  const ui = () => {
    if (!deps.ui) throw new Error('CyberRP: ui unavailable');
    return deps.ui;
  };
  const keys = () => {
    if (!deps.keys) throw new Error('CyberRP: keys unavailable');
    return deps.keys;
  };
  const forOwner = (owner: string): CyberRPServerApi => {
    if (owner.toLowerCase() === EYE_GLOW_ADMIN_OWNER) throw new TypeError('CyberRP: reserved eye glow owner');
    return ({
    apiMajor: API_MAJOR,
    eyeGlow: {
      set: (player, on) => { deps.eyeGlow?.set(playerId(player), owner, on); },
      isOn: player => deps.eyeGlow?.isOn(playerId(player)) ?? false,
    },
    inventory: deps.inventory.forOwner(owner),
    money: deps.money.forOwner(owner),
    jobs: deps.jobs.forOwner(owner),
    get needs() {
      if (!deps.needs) throw new Error('CyberRP: needs unavailable');
      return deps.needs;
    },
    get death() {
      if (!deps.death) throw new Error('CyberRP: death unavailable');
      return deps.death;
    },
    get doors() {
      if (!deps.doors) throw new Error('CyberRP: doors unavailable');
      return deps.doors;
    },
    vehicles: deps.vehicles.forOwner(owner),
    map: deps.map.forOwner(owner),
    db: deps.db,
    callbacks: {
      register: (name, handler) => callbacks.register(owner, name, handler),
      async call(player, name, data) {
        const target = resolvePlayer(player);
        const send = deps.callClient;
        if (!target || !send) throw new Error('CyberRP: client callback unavailable');
        const input = callbackRequest(owner, name, data);
        return toClient(target, async () => {
          const reply = await send(target.id, input);
          if (deps.players.get(target.id) !== target) throw new Error('CyberRP: player session changed');
          return decodeCallback(reply);
        });
      },
    },
    ui: {
      notify: (player, n) => ui().notifier.notify(playerId(player), n),
      menu: {
        open: (player, def) => ui().menus.open(owner, playerId(player), def),
        close: (player) => ui().menus.close(playerId(player)),
      },
      input: (player, o) => ui().menus.input(owner, playerId(player), o),
      confirm: (player, o) => ui().menus.confirm(owner, playerId(player), o),
    },
    keys: {
      register(def, onPress) {
        // the SDK prefixes the id with the resource: an id of another owner is refused
        if (!def.id.startsWith(`${owner}:`)) throw new TypeError(`CyberRP: a key action of ${owner} must start with "${owner}:"`);
        return keys().register(owner, def, (id) => {
          const player = deps.players.get(id);
          // a promise is handed back so a failing handler is logged
          return player ? onPress(player) : undefined;
        });
      },
    },
    permissions: {
      group,
      has(player, permission) {
        const current = group(player);
        return current !== undefined && hasPermission(current, permission);
      },
    },
    players: {
      get: (id) => deps.players.get(id),
      all: () => deps.players.all(),
      byCharacterId: (id) => deps.players.byCharacterId(id),
    },
    on: (event, handler) => deps.emitter.on(event, handler, owner),
    extensions: {
      register: (def) => deps.extensions.register(def, owner),
    },
    creation: { registerStep: (def) => deps.steps.register(def, owner) },
    identity: { registerProvider: (p) => deps.identity.register(p, owner) },
    i18n: {
      register: (ns, dict) => deps.i18n.register(ns, dict, owner),
      t: (player: RPPlayer | number, key, vars) => {
        const p = typeof player === 'number' ? deps.players.get(player) : player;
        return deps.i18n.t(p?.locale, key, vars);
      },
      locales: () => deps.locales?.locales() ?? [],
      defaultLocale: () => deps.locales?.defaultLocale ?? 'fr',
      loadFiles: (ns) => deps.locales?.load(owner, ns, deps.i18n, owner),
      uiTexts: (locale) => deps.locales?.uiTexts(owner, locale) ?? {},
    },
  });
  };

  return {
    api: forOwner('core'),
    async invokeCallback(id, input) {
      const player = deps.players.get(id);
      if (!player) throw new Error('CyberRP: player session unavailable');
      return fromClient(player, async () => {
        const reply = await callbacks.invoke(input, player);
        if (deps.players.get(id) !== player) throw new Error('CyberRP: player session changed');
        return reply;
      });
    },
    forOwner,
    /**
     * Synchronous first: the CyberMP runtime drops the asynchronous part of a
     * `resourceStop` handler (nothing after the first await runs), and the SDK
     * calls this from one. Steps, providers, translations, listeners and
     * extensions are all removed before this returns; only the extension
     * saves run afterwards, best effort, and on a resource stop they usually
     * do not run at all (the data rolls back to the last autosave).
     */
    releaseOwner(owner) {
      callbacks.release(owner);
      deps.eyeGlow?.releaseOwner(owner);
      deps.inventory.releaseOwner(owner);
      deps.money.releaseOwner(owner);
      deps.map.releaseOwner(owner);
      deps.ui?.menus.releaseOwner(owner);
      deps.keys?.releaseOwner(owner);
      deps.steps.unregisterOwner(owner);
      deps.identity.unregisterOwner(owner);
      deps.i18n.unregisterOwner(owner);
      deps.emitter.offOwner(owner);
      return deps.extensions.unregisterOwner(owner);
    },
  };
}
