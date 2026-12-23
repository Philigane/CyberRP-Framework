import { EYE_GLOW_ADMIN_OWNER } from '../../shared/eye-glow';
import { callbackRequest, createCallbacks, decodeCallback, limitCallbacks, type CallbackRequest } from '../../shared/callbacks';
import type {
  ClientActionDef,
  ClientPlayerInfo,
  ConfirmOptions,
  CyberRPClientEvents,
  InteractionKind,
  CyberRPClientHandle,
  InputOptions,
  MenuDef,
  MenuHandle,
  MenuHandlers,
  UiHelp,
  UiNotification,
} from '@cyberrp/sdk/types';
import { API_MAJOR } from '@cyberrp/sdk/client';

type Handler = (...args: any[]) => void;

/** Lot 9: what the core client draws and listens to for other resources, owner first. */
export interface ClientUiParts {
  notifier: { notify(owner: string, n: UiNotification): void };
  help: {
    show(owner: string, id: string, h: UiHelp): void;
    hide(owner: string, id: string): void;
    releaseOwner(owner: string): void;
  };
  menus: {
    open(owner: string, def: MenuDef, handlers: MenuHandlers): MenuHandle;
    input(owner: string, o: InputOptions): Promise<string | null>;
    confirm(owner: string, o: ConfirmOptions): Promise<boolean>;
    releaseOwner(owner: string): void;
  };
  keys: {
    register(owner: string, def: ClientActionDef): () => void;
    keyOf(id: string): string | null;
    releaseOwner(owner: string): void;
  };
}

/**
 * What other client resources see of CyberRP through `mp.exports.cyberrp.getApi()`:
 * a live object, so `getPlayer` and `on` run here, in this resource. The SDK
 * (libs/cyberrp-sdk/src/client) wraps it into `getCyberRP()`.
 */
export function createClientApi(
  log: (message: string, error?: unknown) => void = () => {},
  sendCallback?: (request: CallbackRequest) => Promise<string>,
) {
  const glowOwners = new Set<string>();
  let glowOn = false;
  let glowParts: { send(request: { owner: string; on: boolean }): void; isOn(): boolean } | undefined;
  function relayGlow(owner: string, on: boolean) {
    if (!/^[a-z0-9_-]+(:[a-z0-9_-]+)?$/i.test(owner) || owner.length > 64 || owner.toLowerCase() === EYE_GLOW_ADMIN_OWNER)
      throw new TypeError('CyberRP: invalid eye glow owner');
    if (!glowParts) throw new Error('CyberRP: eye glow unavailable');
    if (on && !player) return;
    if (on) glowOwners.add(owner); else glowOwners.delete(owner);
    glowParts.send({ owner, on });
  }
  function releaseEyeGlow() {
    for (const owner of [...glowOwners]) {
      try { relayGlow(owner, false); } catch (error) { log('CyberRP: eye glow release failed', error); }
    }
    eyeGlow(false);
  }
  function eyeGlow(on: boolean) {
    if (on === glowOn) return;
    glowOn = on; emit('eyeGlow', on);
  }
  const callbacks = createCallbacks<[]>();
  /** resources holding the crouch block (a screen in game mode) */
  const crouchOwners = new Set<string>();
  /** resources whose screen wants first person */
  const firstPersonOwners = new Set<string>();
  const fromServer = limitCallbacks<ClientPlayerInfo>();
  const toServer = limitCallbacks<ClientPlayerInfo>();
  let player: ClientPlayerInfo | undefined;
  let isDown = false;
  const activeInteractions = new Set<InteractionKind>();
  const listeners: { [K in keyof CyberRPClientEvents]: Set<Handler> } = {
    playerLoaded: new Set(),
    playerDropped: new Set(),
    holoMap: new Set(),
    down: new Set(),
    eyeGlow: new Set(),
    interaction: new Set(),
  };

  const emit = (event: keyof CyberRPClientEvents, ...args: unknown[]): void => {
    for (const handler of [...listeners[event]]) {
      try {
        handler(...args);
      } catch (err) {
        log(`CyberRP: a "${event}" listener failed`, err);
      }
    }
  };

  const handle: CyberRPClientHandle = {
    apiMajor: API_MAJOR,
    callbacks: {
      register: callbacks.register,
      async call(owner, name, data) {
        const current = player;
        if (!current || !sendCallback) throw new Error('CyberRP: server callback unavailable');
        return toServer(current, async () => {
          const reply = await sendCallback(callbackRequest(owner, name, data));
          if (current !== player) throw new Error('CyberRP: player session changed');
          const answer = decodeCallback(reply);
          // rarely meant: most often the server lost the answer between two resources
          if (answer === null) log(`CyberRP: server callback "${owner}:${name}" answered null`);
          return answer;
        });
      },
    },
    crouchBlock: {
      set(owner, on) {
        if (on) crouchOwners.add(owner);
        else crouchOwners.delete(owner);
      },
      releaseOwner(owner) { crouchOwners.delete(owner); },
    },
    getPlayer: () => (player ? { ...player } : undefined),
    on(event, handler) {
      const set = listeners[event];
      if (!set) throw new Error(`CyberRP: unknown client event "${String(event)}"`);
      set.add(handler as Handler);
      return () => void set.delete(handler as Handler);
    },
  };

  return {
    handle, eyeGlow, releaseEyeGlow,
    /** a satellite screen is in game mode: CTRL must not crouch V */
    blocksCrouch: (): boolean => crouchOwners.size > 0,
    interaction(kind: InteractionKind, started: boolean) {
      if (activeInteractions.has(kind) === started) return;
      if (started) activeInteractions.add(kind);
      else activeInteractions.delete(kind);
      emit('interaction', { kind, started });
    },
    /** `change` hears when the first resource asks for first person, and when the last one lets go. */
    provideFirstPerson(change: (on: boolean) => void) {
      const set = (owner: string, on: boolean): void => {
        const before = firstPersonOwners.size > 0;
        if (on) firstPersonOwners.add(owner);
        else firstPersonOwners.delete(owner);
        if (before !== firstPersonOwners.size > 0) change(!before);
      };
      handle.firstPerson = { set, releaseOwner: (owner) => set(owner, false) };
    },
    provideEyeGlow(parts: NonNullable<typeof glowParts>) {
      glowParts = parts;
      handle.eyeGlow = {
        set: relayGlow, isOn: parts.isOn,
        // A resource's sub-owners (`owner:call`) go with it.
        releaseOwner(owner) {
          for (const held of [...glowOwners]) if (held === owner || held.startsWith(`${owner}:`)) relayGlow(held, false);
        },
      };
    },
    async invokeCallback(input: CallbackRequest) {
      const current = player;
      if (!current) throw new Error('CyberRP: player session unavailable');
      return fromServer(current, async () => {
        const reply = await callbacks.invoke(input);
        if (current !== player) throw new Error('CyberRP: player session changed');
        return reply;
      });
    },
    setPlayer(info: ClientPlayerInfo): void {
      releaseEyeGlow();
      player = { ...info };
      emit('playerLoaded', { ...info });
    },
    clearPlayer(): void {
      if (!player) return;
      player = undefined;
      releaseEyeGlow();
      emit('playerDropped');
    },
    /** the holo map opened or closed */
    holoMap(open: boolean): void {
      emit('holoMap', open);
    },
    /** the local player went down or got back up */
    down(down: boolean): void {
      if (down === isDown) return;
      isDown = down;
      emit('down', down);
    },
    /** Lot 9: hands `ui` and `keys` to other resources once the core built them. */
    provideUi(parts: ClientUiParts): void {
      handle.ui = {
        notify: (owner, n) => parts.notifier.notify(owner, n),
        help: {
          show: (owner, id, h) => parts.help.show(owner, id, h),
          hide: (owner, id) => parts.help.hide(owner, id),
        },
        menu: { open: (owner, def, handlers) => parts.menus.open(owner, def, handlers) },
        input: (owner, o) => parts.menus.input(owner, o),
        confirm: (owner, o) => parts.menus.confirm(owner, o),
        releaseOwner(owner) {
          parts.help.releaseOwner(owner);
          parts.menus.releaseOwner(owner);
        },
      };
      handle.keys = {
        register(owner, def) {
          // the SDK prefixes the id with the resource: an id of another owner is refused
          if (!def.id.startsWith(`${owner}:`)) throw new TypeError(`CyberRP: a key action of ${owner} must start with "${owner}:"`);
          return parts.keys.register(owner, def);
        },
        keyOf: (id) => parts.keys.keyOf(id),
        releaseOwner: (owner) => parts.keys.releaseOwner(owner),
      };
    },
  };
}

export type ClientApi = ReturnType<typeof createClientApi>;
