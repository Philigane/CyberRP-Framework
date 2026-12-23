import { CyberRPUnavailable, CyberRPVersionMismatch } from '../errors';
import type {
  ClientActionDef,
  ClientCallback,
  CyberRPClientApi,
  CyberRPClientEvents,
  CyberRPClientHandle,
  UiHelp,
} from '../types';
import { loadingEvents } from '../loading-events';
import { API_MAJOR } from '../version';

export * from '../errors';
export type * from '../types';
export * from '../version';

/** The part of the client `mp` the SDK needs. */
export interface MpClientLike {
  /** TRANSPORT_CLIENT = exports. A proxy: never enumerate it. */
  exports: Record<string, any>;
  resources?: { getCurrentName(): string };
  events?: { on(event: string, handler: (...args: any[]) => void): void; emit?(event: string, ...args: any[]): void };
}

/** Resource name of the core client and the export it serves (the only place that knows the transport). */
const CORE_RESOURCE = 'cyberrp';
const CORE_EXPORT = 'getApi';
/** Local event the core client emits once its export is registered. */
const STARTED_EVENT = 'cyberrp:started';

interface ListenerEntry {
  event: keyof CyberRPClientEvents;
  handler: (...args: any[]) => void;
  off?: () => void;
}

/** Lot 9 parts of the handle; an older core has none. */
function uiOf(handle: CyberRPClientHandle): NonNullable<CyberRPClientHandle['ui']> {
  if (!handle.ui) throw new CyberRPUnavailable('CyberRP: ui needs a newer cyberrp core');
  return handle.ui;
}
function keysOf(handle: CyberRPClientHandle): NonNullable<CyberRPClientHandle['keys']> {
  if (!handle.keys) throw new CyberRPUnavailable('CyberRP: keys need a newer cyberrp core');
  return handle.keys;
}

function eyeGlowOf(handle: CyberRPClientHandle): NonNullable<CyberRPClientHandle['eyeGlow']> {
  if (!handle.eyeGlow) throw new CyberRPUnavailable('CyberRP: eye glow needs a newer cyberrp core');
  return handle.eyeGlow;
}

/** Asks the cyberrp client resource for its live handle. Throws CyberRPUnavailable / CyberRPVersionMismatch. */
function fetchHandle(mp: MpClientLike): CyberRPClientHandle {
  let handle: CyberRPClientHandle | undefined;
  try {
    handle = mp.exports[CORE_RESOURCE]?.[CORE_EXPORT]?.();
  } catch (err) {
    throw new CyberRPUnavailable(
      `CyberRP client is unreachable: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  if (!handle || typeof handle.getPlayer !== 'function') throw new CyberRPUnavailable();
  if (handle.apiMajor !== API_MAJOR) {
    throw new CyberRPVersionMismatch(API_MAJOR, Number(handle.apiMajor));
  }
  return handle;
}

/**
 * Builds the client facade. The handle is fetched on every use, so a restart of
 * the cyberrp resource is picked up; listeners are remembered and re-attached
 * when the core announces itself again.
 */
function createFacade(mp: MpClientLike): { api: CyberRPClientApi; reattach(): void } {
  const listeners: ListenerEntry[] = [];
  const callbacks: { name: string; handler: ClientCallback; off?: () => void }[] = [];
  /** key actions, their id already prefixed with the resource */
  const actions: { def: ClientActionDef; off?: () => void }[] = [];
  /** helps on screen, shown again when the core restarts */
  const helps = new Map<string, UiHelp>();
  let nextLoadingTicket = 0;
  const owner = mp.resources?.getCurrentName();
  const ownerName = () => {
    if (!owner) throw new CyberRPUnavailable('CyberRP: cannot identify the client resource');
    return owner;
  };
  /** `hello` is this resource's `resource:hello`; a full `resource:name` is kept */
  const fullId = (id: string) => (id.includes(':') ? id : `${ownerName()}:${id}`);
  const fullHelp = (h: UiHelp): UiHelp => (h.action ? { ...h, action: fullId(h.action) } : { ...h });

  mp.events?.on('resourceStop', () => {
    for (const entry of callbacks.splice(0)) {
      try { entry.off?.(); } catch { /* core already stopped */ }
    }
    for (const entry of actions.splice(0)) {
      try { entry.off?.(); } catch { /* core already stopped */ }
    }
    helps.clear();
    if (owner) {
      try {
        const handle = fetchHandle(mp);
        handle.eyeGlow?.releaseOwner(owner);
        handle.crouchBlock?.releaseOwner(owner);
        handle.firstPerson?.releaseOwner(owner);
        handle.keys?.releaseOwner(owner);
        handle.ui?.releaseOwner(owner);
      } catch { /* core already stopped */ }
    }
    for (const entry of listeners.splice(0)) {
      try { entry.off?.(); } catch { /* core already stopped */ }
    }
  });

  const attach = (entry: ListenerEntry): void => {
    try {
      entry.off = fetchHandle(mp).on(entry.event, entry.handler as never);
    } catch (err) {
      entry.off = undefined;
      console.error('CyberRP SDK: could not attach a listener', err);
    }
  };

  fetchHandle(mp); // fail fast when the core is not there

  const api: CyberRPClientApi = {
    eyeGlow: {
      set: (on, sub) => {
        if (sub !== undefined && (typeof sub !== 'string' || !/^[a-z0-9_-]+$/.test(sub))) {
          throw new TypeError(`CyberRP: eye glow sub must match [a-z0-9_-]+, got ${JSON.stringify(sub)}`);
        }
        eyeGlowOf(fetchHandle(mp)).set(sub === undefined ? ownerName() : `${ownerName()}:${sub}`, on);
      },
      isOn: () => eyeGlowOf(fetchHandle(mp)).isOn(),
    },
    crouchBlock: {
      set: (on) => {
        const block = fetchHandle(mp).crouchBlock;
        if (!block) throw new CyberRPUnavailable('CyberRP: crouch block needs a newer cyberrp core');
        block.set(ownerName(), on);
      },
    },
    firstPerson: {
      set: (on) => {
        const firstPerson = fetchHandle(mp).firstPerson;
        if (!firstPerson) throw new CyberRPUnavailable('CyberRP: first person needs a newer cyberrp core');
        firstPerson.set(ownerName(), on);
      },
    },
    loading: {
      begin(options) {
        const scope = ownerName();
        const id = String(++nextLoadingTicket);
        const events = mp.events;
        if (!events?.emit) throw new CyberRPUnavailable('CyberRP: local loading events are unavailable');
        events.emit(loadingEvents.begin, scope, id, options);
        let active = true;
        return {
          update(patch) {
            if (active) events.emit?.(loadingEvents.update, scope, id, patch);
          },
          end() {
            if (!active) return;
            active = false;
            events.emit?.(loadingEvents.end, scope, id);
          },
        };
      },
    },
    ui: {
      notify: (n) => uiOf(fetchHandle(mp)).notify(ownerName(), n),
      help: {
        show(id, h) {
          const help = fullHelp(h);
          uiOf(fetchHandle(mp)).help.show(ownerName(), id, help);
          helps.delete(id);
          helps.set(id, help);
        },
        hide(id) {
          helps.delete(id);
          uiOf(fetchHandle(mp)).help.hide(ownerName(), id);
        },
      },
      menu: {
        open: (def, handlers) => uiOf(fetchHandle(mp)).menu.open(ownerName(), def, handlers),
      },
      input: async (o) => uiOf(fetchHandle(mp)).input(ownerName(), o),
      confirm: async (o) => uiOf(fetchHandle(mp)).confirm(ownerName(), o),
    },
    keys: {
      register(def) {
        const entry: (typeof actions)[number] = { def: { ...def, id: `${ownerName()}:${def.id}` } };
        entry.off = keysOf(fetchHandle(mp)).register(ownerName(), entry.def);
        actions.push(entry);
        return () => {
          const index = actions.indexOf(entry);
          if (index >= 0) actions.splice(index, 1);
          try { entry.off?.(); } finally { entry.off = undefined; }
        };
      },
      keyOf: (id) => keysOf(fetchHandle(mp)).keyOf(fullId(id)),
    },
    callbacks: {
      register(name, handler) {
        const entry: (typeof callbacks)[number] = { name, handler, off: fetchHandle(mp).callbacks.register(ownerName(), name, handler) };
        callbacks.push(entry);
        return () => {
          const index = callbacks.indexOf(entry);
          if (index >= 0) callbacks.splice(index, 1);
          try { entry.off?.(); } finally { entry.off = undefined; }
        };
      },
      async call(name, data) { return fetchHandle(mp).callbacks.call(ownerName(), name, data); },
    },
    get apiMajor() {
      return fetchHandle(mp).apiMajor;
    },
    get player() {
      return fetchHandle(mp).getPlayer();
    },
    on(event, handler) {
      const entry: ListenerEntry = { event, handler: handler as never };
      listeners.push(entry);
      attach(entry);
      return () => {
        const i = listeners.indexOf(entry);
        if (i >= 0) listeners.splice(i, 1);
        try {
          entry.off?.();
        } catch {
          // the core is gone: nothing to detach from
        }
        entry.off = undefined;
      };
    },
  };
  return {
    api,
    reattach() {
      for (const entry of listeners) attach(entry);
      for (const entry of callbacks) {
        try {
          try { entry.off?.(); } catch { /* previous handle is stale */ }
          entry.off = fetchHandle(mp).callbacks.register(ownerName(), entry.name, entry.handler);
        } catch (err) {
          entry.off = undefined;
          console.error('CyberRP SDK: could not reattach a callback', err);
        }
      }
      for (const entry of actions) {
        try {
          try { entry.off?.(); } catch { /* previous handle is stale */ }
          entry.off = keysOf(fetchHandle(mp)).register(ownerName(), entry.def);
        } catch (err) {
          entry.off = undefined;
          console.error('CyberRP SDK: could not reattach a key action', err);
        }
      }
      for (const [id, help] of helps) {
        try {
          uiOf(fetchHandle(mp)).help.show(ownerName(), id, help);
        } catch (err) {
          console.error('CyberRP SDK: could not show a help again', err);
        }
      }
    },
  };
}

/** Builds a facade that re-attaches itself on `cyberrp:started` (listener registered now, so call it at load). */
export function createCyberRP(mp: MpClientLike): CyberRPClientApi {
  const { api, reattach } = createFacade(mp);
  mp.events?.on(STARTED_EVENT, reattach);
  return api;
}

let cached: { api: CyberRPClientApi; reattach(): void } | undefined;

const globalMp = (): MpClientLike | undefined =>
  (globalThis as unknown as { mp?: MpClientLike }).mp;

// Registered when this module is evaluated, i.e. while the consumer loads: the
// runtime only delivers events to listeners present by then. A no-op until
// getCyberRP() created the instance, and harmless when cyberrp is absent.
try {
  globalMp()?.events?.on(STARTED_EVENT, () => cached?.reattach());
} catch {
  // no client runtime (tests, tooling)
}

/**
 * The CyberRP client API for the calling resource. Call it at load time (not
 * from a later callback). Throws CyberRPUnavailable / CyberRPVersionMismatch:
 * match them on `err.name`, `instanceof` fails in this runtime.
 */
export function getCyberRP(): CyberRPClientApi {
  const mp = globalMp();
  if (!mp) throw new CyberRPUnavailable();
  cached ??= createFacade(mp);
  return cached.api;
}
