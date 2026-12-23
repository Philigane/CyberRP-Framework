import { CyberRPStaleHandle, CyberRPUnavailable } from '../errors';
import { fromTimer } from '../from-timer';
import { createHolophoneFacade } from '../holophone';
import { type MpLike, requestHandle } from '../transport';
import type {
  ActionDecl,
  CreationStepDef,
  CyberRPCoreHandle,
  CyberRPEvents,
  CyberRPSdk,
  CyberRPServerApi,
  ExtensionDef,
  IdentityProvider,
  ItemDef,
  InventoryEntry,
  Locale,
  MapPointDef,
  MoneyHookAnswer,
  MoneyHookInput,
  MoneyOp,
  RPPlayer,
  ServerCallback,
} from '../types';

export * from '../errors';
export type * from '../types';
export * from '../version';
export type { MpLike } from '../transport';

interface Generation {
  stale: boolean;
}

interface ListenerEntry {
  event: keyof CyberRPEvents;
  handler: (...args: any[]) => void;
  off?: () => void;
}

const guardedTargets = new WeakMap<object, object>();

/** Wraps a value so every access throws CyberRPStaleHandle once its generation is stale. */
function guard<T extends object>(target: T, gen: Generation, path: string): T {
  const proxy = new Proxy(target, {
    get(t, prop) {
      const name = `${path}.${String(prop)}`;
      if (prop === 'isValid') {
        return () => !gen.stale && (t as unknown as RPPlayer).isValid();
      }
      if (gen.stale) throw new CyberRPStaleHandle(name);
      const value = Reflect.get(t, prop);
      if (typeof value === 'function') {
        return (...args: unknown[]) => {
          if (gen.stale) throw new CyberRPStaleHandle(name);
          return value.apply(t, args);
        };
      }
      if (prop === 'meta' && value && typeof value === 'object') {
        return guard(value, gen, name);
      }
      return value;
    },
  });
  guardedTargets.set(proxy, target);
  return proxy;
}

const plain = <T>(value: T): T =>
  value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);

/**
 * A zod schema keeps safeParse on its prototype, and the runtime copies only
 * own properties across resources, so the core would get no method. Hand it a
 * plain object whose only own property is a safeParse that runs the real
 * schema here and returns a plain, clone-safe result (step data is JSON).
 */
function bridgeSchema(schema: { safeParse(data: unknown): any }): {
  safeParse(data: unknown): unknown;
} {
  return {
    safeParse: (data: unknown) => {
      const r = schema.safeParse(data);
      return r.success
        ? { success: true, data: plain(r.data) }
        : { success: false, error: { issues: plain(r.error.issues) } };
    },
  };
}

function bridgeStep(def: CreationStepDef): CreationStepDef {
  const out: Record<string, unknown> = { ...def };
  if (def.schema) out['schema'] = bridgeSchema(def.schema);
  if (def.draftSchema) out['draftSchema'] = bridgeSchema(def.draftSchema);
  return out as unknown as CreationStepDef;
}

/**
 * Builds the facade a resource gets from getCyberRP(). It remembers every
 * registration so it can replay them when the core restarts, and guards the
 * players handed out so they fail loudly after a core restart.
 */
export function createCyberRP(mp: MpLike): CyberRPSdk {
  const owner = mp.resources.getCurrentName();
  let handle: CyberRPCoreHandle | undefined;
  let scoped: CyberRPServerApi | undefined;
  let gen: Generation = { stale: false };

  const memo = {
    items: [] as ItemDef[],
    usages: [] as { item: string; handler: (p: RPPlayer, entry: InventoryEntry) => boolean | void; off?: () => void }[],
    callbacks: [] as { name: string; handler: ServerCallback; off?: () => void }[],
    extensions: [] as ExtensionDef[],
    steps: [] as CreationStepDef[],
    providers: [] as IdentityProvider[],
    i18n: [] as { ns: string; dict: Record<Locale, Record<string, string>> }[],
    /** namespaces whose language files this resource loads */
    i18nFiles: [] as string[],
    listeners: [] as ListenerEntry[],
    /** map points by id, in the order they were first set */
    points: new Map<string, MapPointDef>(),
    hooks: [] as { op: MoneyOp; handler: (input: MoneyHookInput) => MoneyHookAnswer | void; off?: () => void }[],
    /** key actions, their id already prefixed with the resource */
    keys: [] as { def: ActionDecl; onPress: (player: RPPlayer) => void; off?: () => void }[],
  };

  const logError = (message: string, err: unknown): void =>
    console.error(`CyberRP SDK (${owner}): ${message}`, err);

  const connect = (): boolean => {
    const h = requestHandle(mp, owner);
    if (!h) return false;
    handle = h;
    scoped = h.forOwner(owner);
    gen = { stale: false };
    return true;
  };

  const drop = (): void => {
    gen.stale = true;
    handle = undefined;
    scoped = undefined;
    for (const l of memo.listeners) l.off = undefined;
    for (const entry of memo.callbacks) entry.off = undefined;
    for (const entry of memo.usages) entry.off = undefined;
    for (const entry of memo.hooks) entry.off = undefined;
    for (const entry of memo.keys) entry.off = undefined;
  };

  const attach = (l: ListenerEntry, api: CyberRPServerApi): void => {
    const g = gen;
    l.off = api.on(l.event, ((...args: unknown[]) => {
      const wrapped = args.map((a) =>
        a && typeof a === 'object' && 'isValid' in a
          ? guard(a as RPPlayer, g, 'player')
          : a && typeof a === 'object' && 'player' in a
            ? { ...a, player: guard((a as { player: RPPlayer }).player, g, 'player') } : a,
      );
      l.handler(...wrapped);
    }) as never);
  };

  const replay = (api: CyberRPServerApi): void => {
    const safe = (what: string, fn: () => unknown): void => {
      try {
        const r = fn();
        if (r instanceof Promise) {
          r.catch((e) => logError(`replay of ${what} failed`, e));
        }
      } catch (e) {
        logError(`replay of ${what} failed`, e);
      }
    };
    for (const def of memo.items) safe('item ' + def.id, () => api.inventory.defineItem(def));
    for (const entry of memo.usages) safe('usable ' + entry.item, () => attachUsable(entry, api));
    for (const p of memo.providers) {
      safe(`identity provider "${p.name}"`, () => api.identity.registerProvider(p));
    }
    for (const s of memo.steps) {
      safe(`creation step "${s.id}"`, () => api.creation.registerStep(s));
    }
    for (const t of memo.i18n) {
      safe(`translations "${t.ns}"`, () => api.i18n.register(t.ns, t.dict));
    }
    for (const ns of memo.i18nFiles) {
      safe(`language files "${ns}"`, () => api.i18n.loadFiles(ns));
    }
    for (const e of memo.extensions) {
      safe(`extension "${e.name}"`, () => api.extensions.register(e));
    }
    for (const entry of memo.callbacks) safe('callback ' + entry.name, () => attachCallback(entry, api));
    for (const [id, def] of memo.points) safe('map point ' + id, () => api.map.setPoint(id, def));
    for (const entry of memo.hooks) safe('money hook ' + entry.op, () => { entry.off = api.money.before(entry.op, entry.handler); });
    for (const entry of memo.keys) safe('key action ' + entry.def.id, () => attachKey(entry, api));
    for (const l of memo.listeners) attach(l, api);
  };

  function attachUsable(entry: (typeof memo.usages)[number], api: CyberRPServerApi) {
    const g = gen;
    entry.off = api.inventory.registerUsable(entry.item, (player, value) =>
      entry.handler(guard(player, g, 'player'), value));
  }
  function inventoryPlayer(player: RPPlayer | number): RPPlayer | number {
    if (typeof player === 'number') return player;
    if (!player.isValid()) throw new CyberRPStaleHandle('inventory');
    return (guardedTargets.get(player) as RPPlayer | undefined) ?? player;
  }

  function attachKey(entry: (typeof memo.keys)[number], api: CyberRPServerApi) {
    const g = gen;
    entry.off = api.keys.register(entry.def, (player) => entry.onPress(guard(player, g, 'player')));
  }

  function attachCallback(entry: (typeof memo.callbacks)[number], api: CyberRPServerApi) {
    const g = gen;
    entry.off = api.callbacks.register(entry.name, (player, data) =>
      fromTimer(() => entry.handler(guard(player, g, 'player'), data)));
  }

  const current = (): CyberRPServerApi => {
    if (!scoped) throw new CyberRPUnavailable();
    return scoped;
  };
  /** The jobs namespace of the live handle; a handle kept past a core stop throws CyberRPStaleHandle. */
  const jobs = (name: string): CyberRPServerApi['jobs'] => {
    if (gen.stale) throw new CyberRPStaleHandle('jobs.' + name);
    return current().jobs;
  };
  const needs = (name: string) => {
    if (gen.stale) throw new CyberRPStaleHandle('needs.' + name);
    return current().needs;
  };
  const death = (name:string) => {
    if (gen.stale) throw new CyberRPStaleHandle('death.' + name);
    return current().death;
  };
  const doors = (name: string) => {
    if (gen.stale) throw new CyberRPStaleHandle('doors.' + name);
    return current().doors;
  };
  const vehicles = (name: string): CyberRPServerApi['vehicles'] => {
    if (gen.stale) throw new CyberRPStaleHandle('vehicles.' + name);
    return current().vehicles;
  };
  /** The money namespace of the live handle; a handle kept past a core stop throws CyberRPStaleHandle. */
  const money = (name: string): CyberRPServerApi['money'] => {
    if (gen.stale) throw new CyberRPStaleHandle('money.' + name);
    return current().money;
  };
  /** The map namespace of the live handle; throws CyberRPStaleHandle while the core is stopped. */
  const map = (name: string): CyberRPServerApi['map'] => {
    if (gen.stale) throw new CyberRPStaleHandle('map.' + name);
    return current().map;
  };
  /** The ui namespace of the live handle; throws CyberRPStaleHandle while the core is stopped. */
  const ui = (name: string): CyberRPServerApi['ui'] => {
    if (gen.stale) throw new CyberRPStaleHandle('ui.' + name);
    const api = current().ui;
    if (!api) throw new CyberRPUnavailable('CyberRP: ui needs a newer cyberrp core');
    return api;
  };
  const idOf = (player: RPPlayer | number): number => (typeof player === 'number' ? player : player.id);
  const wrap = (p: RPPlayer | undefined): RPPlayer | undefined =>
    p && guard(p, gen, 'player');

  if (!connect()) throw new CyberRPUnavailable();

  const holophone = createHolophoneFacade({
    mp, owner, logError,
    player: id => wrap(current().players.get(id)),
    callback: name => memo.callbacks.find(entry => entry.name === name)?.handler,
  });

  mp.events.on('cyberrp:stopping', () => drop());
  mp.events.on('cyberrp:started', () => {
    // Still connected (no cyberrp:stopping since): a duplicate, e.g. our own
    // listener added while the core's first cyberrp:started was being emitted.
    if (handle) return;
    try {
      if (connect()) replay(current());
    } catch (e) {
      logError('handshake after cyberrp:started failed', e);
    }
  });
  mp.events.on('resourceStop', () => {
    try {
      holophone.release();
    } catch (e) {
      logError('Holophone release failed', e);
    }
    const h = handle;
    drop();
    h?.releaseOwner(owner).catch((e) => logError('releaseOwner failed', e));
  });

  const remember = <T>(list: T[], item: T, apply: () => void): void => {
    list.push(item);
    try {
      apply();
    } catch (e) {
      list.splice(list.indexOf(item), 1);
      throw e;
    }
  };

  return {
    holophone,
    get apiMajor() {
      return current().apiMajor;
    },
    get db() {
      return current().db;
    },
    eyeGlow: {
      set: (player, on) => current().eyeGlow.set(player, on),
      isOn: player => current().eyeGlow.isOn(player),
    },
    inventory: {
      of: player => guard(current().inventory.of(inventoryPlayer(player)), gen, 'inventory'),
      transfer: (from, to, item, n) => current().inventory.transfer(inventoryPlayer(from), inventoryPlayer(to), item, n),
      batch: fn => current().inventory.batch(fn),
      seed: (characterId, item, n, opts, tx) => current().inventory.seed(characterId, item, n, opts, tx),
      defineItem(def) {
        const copy = plain(def);
        remember(memo.items, copy, () => scoped?.inventory.defineItem(copy));
      },
      registerUsable(item, handler) {
        const entry: (typeof memo.usages)[number] = { item, handler };
        remember(memo.usages, entry, () => { if (scoped) attachUsable(entry, scoped); });
        return () => {
          const index = memo.usages.indexOf(entry);
          if (index >= 0) memo.usages.splice(index, 1);
          entry.off?.();
          entry.off = undefined;
        };
      },
    },
    jobs: {
      orgs: () => jobs('orgs').orgs(),
      org: id => jobs('org').org(id),
      memberships: id => jobs('memberships').memberships(id),
      onlineMembers: id => jobs('onlineMembers').onlineMembers(id),
      can: (who, orgId, right) => jobs('can').can(who, orgId, right),
      createOrg: def => jobs('createOrg').createOrg(def),
      closeOrg: id => jobs('closeOrg').closeOrg(id),
      join: (orgId, characterId) => jobs('join').join(orgId, characterId),
      setRank: (orgId, characterId, rank) => jobs('setRank').setRank(orgId, characterId, rank),
      setBoss: (orgId, characterId) => jobs('setBoss').setBoss(orgId, characterId),
      remove: (orgId, characterId) => jobs('remove').remove(orgId, characterId),
      setDuty: (characterId, orgId, on) => jobs('setDuty').setDuty(characterId, orgId, on),
      announce: (orgId, characterId, text) => jobs('announce').announce(orgId, characterId, text),
      announcements: (orgId, limit) => jobs('announcements').announcements(orgId, limit),
      bills: {
        issue: input => jobs('bills.issue').bills.issue(input),
        dueOf: id => jobs('bills.dueOf').bills.dueOf(id),
        ofOrg: id => jobs('bills.ofOrg').bills.ofOrg(id),
        dueOfOrg: id => jobs('bills.dueOfOrg').bills.dueOfOrg(id),
        pay: (id, from) => jobs('bills.pay').bills.pay(id, from),
        cancel: id => jobs('bills.cancel').bills.cancel(id),
      },
    },
    needs: {
      get: id => needs('get').get(id),
      set: (id, patch) => needs('set').set(id, patch),
      add: (id, key, delta) => needs('add').add(id, key, delta),
    },
    death: {
      isDown: id => death('isDown').isDown(id),
      revive: (id, opts) => death('revive').revive(id, opts),
      respawnAtHospital: (id, reason) => death('respawnAtHospital').respawnAtHospital(id, reason),
    },
    doors: {
      list: () => doors('list').list(),
      state: hash => doors('state').state(hash),
      setState: (hash, state) => doors('setState').setState(hash, state),
    },
    vehicles: {
      get: (...args) => (vehicles('get').get as (...a: unknown[]) => never)(...args),
      ofCharacter: (...args) => (vehicles('ofCharacter').ofCharacter as (...a: unknown[]) => never)(...args),
      ofOrg: (...args) => (vehicles('ofOrg').ofOrg as (...a: unknown[]) => never)(...args),
      byEntity: (...args) => (vehicles('byEntity').byEntity as (...a: unknown[]) => never)(...args),
      lookup: (...args) => (vehicles('lookup').lookup as (...a: unknown[]) => never)(...args),
      responsible: (...args) => (vehicles('responsible').responsible as (...a: unknown[]) => never)(...args),
      hasAccess: (...args) => (vehicles('hasAccess').hasAccess as (...a: unknown[]) => never)(...args),
      give: (...args) => (vehicles('give').give as (...a: unknown[]) => never)(...args),
      transfer: (...args) => (vehicles('transfer').transfer as (...a: unknown[]) => never)(...args),
      addCoOwner: (...args) => (vehicles('addCoOwner').addCoOwner as (...a: unknown[]) => never)(...args),
      removeCoOwner: (...args) => (vehicles('removeCoOwner').removeCoOwner as (...a: unknown[]) => never)(...args),
      coOwnerIdentity: (...args) => (vehicles('coOwnerIdentity').coOwnerIdentity as (...a: unknown[]) => never)(...args),
      lock: (...args) => (vehicles('lock').lock as (...a: unknown[]) => never)(...args),
      unlock: (...args) => (vehicles('unlock').unlock as (...a: unknown[]) => never)(...args),
      grantStart: (...args) => (vehicles('grantStart').grantStart as (...a: unknown[]) => never)(...args),
      store: (...args) => (vehicles('store').store as (...a: unknown[]) => never)(...args),
      spawn: (...args) => (vehicles('spawn').spawn as (...a: unknown[]) => never)(...args),
      impound: (...args) => (vehicles('impound').impound as (...a: unknown[]) => never)(...args),
      sendToRepair: (...args) => (vehicles('sendToRepair').sendToRepair as (...a: unknown[]) => never)(...args),
      release: (...args) => (vehicles('release').release as (...a: unknown[]) => never)(...args),
      repair: (...args) => (vehicles('repair').repair as (...a: unknown[]) => never)(...args),
      remove: (...args) => (vehicles('remove').remove as (...a: unknown[]) => never)(...args),
      issueChip: (...args) => (vehicles('issueChip').issueChip as (...a: unknown[]) => never)(...args),
      revokeChip: (...args) => (vehicles('revokeChip').revokeChip as (...a: unknown[]) => never)(...args),
      relock: (...args) => (vehicles('relock').relock as (...a: unknown[]) => never)(...args),
      chips: (...args) => (vehicles('chips').chips as (...a: unknown[]) => never)(...args),
      trunk: (...args) => (vehicles('trunk').trunk as (...a: unknown[]) => never)(...args),
    },
    money: {
      accounts: id => money('accounts').accounts(id),
      account: number => money('account').account(number),
      history: (number, offset, limit) => money('history').history(number, offset, limit),
      credit: (number, amount, reason) => money('credit').credit(number, amount, reason),
      debit: (number, amount, reason) => money('debit').debit(number, amount, reason),
      transfer: (from, to, amount, reason) => money('transfer').transfer(from, to, amount, reason),
      openPersonal: id => money('openPersonal').openPersonal(id),
      openCompany: (label, holders) => money('openCompany').openCompany(label, holders),
      close: number => money('close').close(number),
      setHolders: (number, holders) => money('setHolders').setHolders(number, holders),
      before(op, handler) {
        const entry: (typeof memo.hooks)[number] = { op, handler };
        remember(memo.hooks, entry, () => { if (scoped) entry.off = scoped.money.before(op, handler); });
        return () => {
          const index = memo.hooks.indexOf(entry);
          if (index >= 0) memo.hooks.splice(index, 1);
          entry.off?.();
          entry.off = undefined;
        };
      },
    },
    map: {
      setPoint(id, def) {
        const api = map('setPoint');
        const copy = plain(def);
        // The core validates; a refused point leaves the remembered one as it was.
        api.setPoint(id, copy);
        memo.points.set(id, copy);
      },
      removePoint(id) {
        map('removePoint').removePoint(id);
        memo.points.delete(id);
      },
    },
    ui: {
      notify: (player, n) => ui('notify').notify(idOf(player), plain(n)),
      menu: {
        open: (player, def) => ui('menu.open').menu.open(idOf(player), plain(def)),
        close: (player) => ui('menu.close').menu.close(idOf(player)),
      },
      input: (player, o) => ui('input').input(idOf(player), plain(o)),
      confirm: (player, o) => ui('confirm').confirm(idOf(player), plain(o)),
    },
    keys: {
      register(def, onPress) {
        if (gen.stale) throw new CyberRPStaleHandle('keys.register');
        const entry: (typeof memo.keys)[number] = { def: { ...plain(def), id: `${owner}:${def.id}` }, onPress };
        remember(memo.keys, entry, () => {
          const api = current();
          if (!api.keys) throw new CyberRPUnavailable('CyberRP: keys need a newer cyberrp core');
          attachKey(entry, api);
        });
        return () => {
          const index = memo.keys.indexOf(entry);
          if (index >= 0) memo.keys.splice(index, 1);
          entry.off?.();
          entry.off = undefined;
        };
      },
    },
    callbacks: {
      register(name, handler) {
        const entry: (typeof memo.callbacks)[number] = { name, handler };
        remember(memo.callbacks, entry, () => attachCallback(entry, current()));
        return () => {
          const index = memo.callbacks.indexOf(entry);
          if (index >= 0) memo.callbacks.splice(index, 1);
          entry.off?.();
          entry.off = undefined;
        };
      },
      call: (player, name, data) => current().callbacks.call(typeof player === 'number' ? player : player.id, name, data),
    },
    permissions: {
      group: (player) => current().permissions.group(typeof player === 'number' ? player : player.id),
      has: (player, permission) => current().permissions.has(typeof player === 'number' ? player : player.id, permission),
    },
    players: {
      get: (id) => wrap(current().players.get(id)),
      all: () => current().players.all().map((p) => guard(p, gen, 'player')),
      byCharacterId: (id) => wrap(current().players.byCharacterId(id)),
    },
    on(event, handler) {
      const entry: ListenerEntry = { event, handler: handler as never };
      memo.listeners.push(entry);
      if (scoped) attach(entry, scoped);
      return () => {
        const i = memo.listeners.indexOf(entry);
        if (i >= 0) memo.listeners.splice(i, 1);
        entry.off?.();
        entry.off = undefined;
      };
    },
    extensions: {
      async register(def) {
        memo.extensions.push(def);
        try {
          if (scoped) await scoped.extensions.register(def);
        } catch (e) {
          memo.extensions.splice(memo.extensions.indexOf(def), 1);
          throw e;
        }
      },
    },
    creation: {
      registerStep: (def) => {
        const bridged = bridgeStep(def);
        remember(memo.steps, bridged, () =>
          scoped?.creation.registerStep(bridged),
        );
      },
    },
    identity: {
      registerProvider: (p) =>
        remember(memo.providers, p, () => scoped?.identity.registerProvider(p)),
    },
    i18n: {
      register: (ns, dict) =>
        remember(memo.i18n, { ns, dict }, () => scoped?.i18n.register(ns, dict)),
      t: (player, key, vars) => current().i18n.t(player, key, vars),
      locales: () => current().i18n.locales(),
      defaultLocale: () => current().i18n.defaultLocale(),
      loadFiles: (ns) =>
        remember(memo.i18nFiles, ns, () => scoped?.i18n.loadFiles(ns)),
      uiTexts: (locale) => current().i18n.uiTexts(locale),
    },
  };
}

let cached: CyberRPSdk | undefined;

/** The CyberRP server API for the calling resource. Throws CyberRPUnavailable / CyberRPVersionMismatch. */
export function getCyberRP(): CyberRPSdk {
  cached ??= createCyberRP((globalThis as unknown as { mp: MpLike }).mp);
  return cached;
}
