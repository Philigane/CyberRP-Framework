import { fromTimer } from './from-timer';
import type { MpLike } from './transport';
import type { JsonValue, Permission, RPPlayer, ServerCallback, UiText } from './types';

/** What an app may ask of the player who installed it; shown on its HoloMarket page. */
export type HoloPermission = 'player' | 'position' | 'payment' | 'notify' | 'org' | 'messages';
/** Every condition given must hold. `org` and `faction` are exact organisation names. */
export interface HoloAccess {
  org?: string;
  minRank?: number;
  faction?: string;
  permission?: Permission;
  /** Free rule of the resource; a throw or more than 2 s refuses. */
  check?: (player: RPPlayer) => boolean | Promise<boolean>;
}
export type HoloTone = 'primary' | 'danger';
export type HoloBlock =
  | { type: 'text'; text: UiText; big?: boolean }
  | { type: 'stat'; label: UiText; value: string }
  | { type: 'list'; items: { title: UiText; subtitle?: UiText; meta?: string; action?: string }[] }
  | { type: 'button'; label: UiText; action: string; tone?: HoloTone }
  | { type: 'input'; id: string; label: UiText; value?: string; maxLength?: number }
  | { type: 'toggle'; id: string; label: UiText; value?: boolean }
  | { type: 'choice'; id: string; label?: UiText; options: { id: string; label: UiText }[]; value?: string };
/** A screen of a data app; at most 60 blocks. */
export interface HoloScreen { title: UiText; blocks: HoloBlock[] }
/** Values of the inputs, toggles and choices of the screen, by block id. */
export type HoloValues = Record<string, string | boolean>;
export type HoloPayResult =
  | { ok: true; paymentId: string }
  | { ok: false; reason: 'cancelled' | 'funds' | 'refused' | 'busy' | 'timeout' | 'offline' | 'unavailable' };
export interface HoloContext {
  values: HoloValues;
  /** The player confirms and picks an account; resolves once done. */
  pay(amount: number, label: string): Promise<HoloPayResult>;
  notify(title: UiText, body: UiText): void;
}
export interface HoloManifest {
  /** `<resource>:<name>`, the name in a-z, 0-9, _ and -. */
  id: string;
  name: UiText;
  description: UiText;
  developer: string;
  /** Inline `<svg …>`, or the path of an image of the resource. */
  icon: string;
  /** `official` is kept for resources named `cyberrp` or `cyberrp-*`. */
  kind: 'official' | 'thirdParty';
  mode: 'html' | 'data';
  /** Page of an html app, relative to the resource. */
  url?: string;
  /** €$; 0 or absent: free. */
  price?: number;
  access?: HoloAccess;
  /** Not listed for a player without access. */
  hidden?: boolean;
  permissions: HoloPermission[];
  data?: {
    start(player: RPPlayer): HoloScreen | Promise<HoloScreen>;
    on(player: RPPlayer, action: string, ctx: HoloContext): HoloScreen | Promise<HoloScreen>;
  };
}
export interface HoloEvents {
  appInstalled(e: { appId: string; characterId: number }): void;
  appUninstalled(e: { appId: string; characterId: number }): void;
  /** The only proof of a payment: a page can lie to its server. */
  appPaid(e: { appId: string; characterId: number; paymentId: string; amount: number; label: string }): void;
  messageSent(e: { id: number; from: string; to: string }): void;
  callEnded(e: { from: string; to: string; video: boolean; durationMs: number }): void;
}
export type HoloResult = { ok: true } | { ok: false; reason: string };
export interface HoloNotification {
  appId: string;
  title: UiText;
  body: UiText;
  /** Handed to the app when the player opens it from the banner. */
  open?: string;
}
export interface HolophoneApi {
  /** False while the Holophone resource is stopped or absent. */
  readonly available: boolean;
  apps: {
    /** Remembered and replayed when the Holophone restarts. Throws when the manifest is refused. */
    register(manifest: HoloManifest): () => void;
  };
  numberOf(characterId: number): string | null;
  characterOf(number: string): number | null;
  notify(playerOrCharacterId: RPPlayer | number, n: HoloNotification): HoloResult;
  sendMessage(from: string | 'system', to: string, body: string): Promise<HoloResult>;
  on<K extends keyof HoloEvents>(event: K, handler: HoloEvents[K]): () => void;
}

/** Local server events between a resource's SDK and the Holophone. */
export const HOLO_HANDSHAKE = 'cyberrp:holophone:handshake';
export const HOLO_STARTED = 'cyberrp:holophone:started';
export const HOLO_STOPPING = 'cyberrp:holophone:stopping';
export const HOLO_API_MAJOR = 1;

/** The manifest without its functions; `checked` says a free rule exists. */
export type HoloManifestData = Omit<HoloManifest, 'access' | 'data'> & {
  access?: Omit<HoloAccess, 'check'> & { checked?: boolean };
};
/** What the Holophone calls in the app's resource. Only ids and JSON cross. */
export interface HoloHooks {
  check(playerId: number): Promise<boolean>;
  start(playerId: number): Promise<HoloScreen>;
  action(playerId: number, action: string, values: HoloValues): Promise<HoloScreen>;
  server(playerId: number, name: string, data: JsonValue): Promise<JsonValue>;
}
/** What the Holophone hands to one resource. */
export interface HoloHandle {
  register(manifest: HoloManifestData, hooks: HoloHooks): HoloResult;
  unregister(appId: string): void;
  release(): void;
  numberOf(characterId: number): string | null;
  characterOf(number: string): number | null;
  notify(characterId: number, n: HoloNotification): HoloResult;
  pay(playerId: number, appId: string, amount: number, label: string): Promise<HoloPayResult>;
  sendMessage(from: string, to: string, body: string): Promise<HoloResult>;
  on(event: keyof HoloEvents, handler: (e: never) => void): () => void;
}
export type HoloHandshakeReply = { ok: true; handle: HoloHandle } | { ok: false; error: string };

export interface HolophoneFacadeDeps {
  mp: MpLike;
  owner: string;
  player(id: number): RPPlayer | undefined;
  /** A callback registered by this same resource. */
  callback(name: string): ServerCallback | undefined;
  logError(message: string, error: unknown): void;
}

const plain = <T>(value: T): T =>
  value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);

/** `rp.holophone`: remembers apps and listeners and replays them when the Holophone restarts. */
export function createHolophoneFacade(deps: HolophoneFacadeDeps): HolophoneApi & { release(): void } {
  const { mp, owner, logError } = deps;
  const apps = new Map<string, HoloManifest>();
  const listeners: { event: keyof HoloEvents; handler: (e: never) => void; off?: () => void }[] = [];
  let handle: HoloHandle | undefined;

  const connect = (): HoloHandle | undefined => {
    mp.events.emit(HOLO_HANDSHAKE, HOLO_API_MAJOR, owner, (reply: HoloHandshakeReply) => {
      if (reply.ok) handle = reply.handle;
      else logError('Holophone handshake refused', reply.error);
    });
    return handle;
  };

  const playerOf = (id: number): RPPlayer => {
    const player = deps.player(id);
    if (!player) throw new Error('offline');
    return player;
  };

  const notify = (characterId: number, n: HoloNotification): HoloResult =>
    handle ? handle.notify(characterId, plain(n)) : { ok: false, reason: 'unavailable' };

  const send = (manifest: HoloManifest, to: HoloHandle): void => {
    const { access, data, ...rest } = manifest;
    const { check, ...rules } = access ?? {};
    const sent: HoloManifestData = plain(access ? { ...rest, access: check ? { ...rules, checked: true } : rules } : rest);
    const screens = () => {
      if (!data) throw new Error('noData');
      return data;
    };
    const result = to.register(sent, {
      check: id => fromTimer(async () => (check ? (await check(playerOf(id))) === true : true)),
      start: id => fromTimer(async () => plain(await screens().start(playerOf(id)))),
      action: (id, action, values) => fromTimer(async () => {
        const player = playerOf(id);
        const characterId = player.character.id;
        return plain(await screens().on(player, action, {
          values,
          pay: async (amount, label) =>
            handle ? handle.pay(id, manifest.id, amount, label) : { ok: false, reason: 'unavailable' },
          notify: (title, body) => void notify(characterId, { appId: manifest.id, title, body }),
        }));
      }),
      server: (id, name, value) => fromTimer(async () => {
        const callback = deps.callback(name);
        if (!callback) throw new Error('unknownCallback');
        return plain((await callback(playerOf(id), value)) ?? null);
      }),
    });
    if (!result.ok) throw new Error(`Holophone app "${manifest.id}" refused: ${result.reason}`);
  };

  connect();
  mp.events.on(HOLO_STOPPING, () => {
    handle = undefined;
    for (const l of listeners) l.off = undefined;
  });
  mp.events.on(HOLO_STARTED, () => {
    if (handle) return;
    const h = connect();
    if (!h) return;
    for (const manifest of apps.values()) {
      try {
        send(manifest, h);
      } catch (e) {
        logError(`replay of Holophone app "${manifest.id}" failed`, e);
      }
    }
    for (const l of listeners) l.off = h.on(l.event, l.handler);
  });

  return {
    get available() {
      return handle !== undefined;
    },
    apps: {
      register(manifest) {
        if (handle) send(manifest, handle);
        apps.set(manifest.id, manifest);
        return () => {
          if (apps.get(manifest.id) !== manifest) return;
          apps.delete(manifest.id);
          handle?.unregister(manifest.id);
        };
      },
    },
    numberOf: characterId => handle?.numberOf(characterId) ?? null,
    characterOf: number => handle?.characterOf(number) ?? null,
    notify: (who, n) => notify(typeof who === 'number' ? who : who.character.id, n),
    sendMessage: async (from, to, body) =>
      handle ? handle.sendMessage(from, to, body) : { ok: false, reason: 'unavailable' },
    on(event, handler) {
      const entry: (typeof listeners)[number] = { event, handler: handler as (e: never) => void };
      listeners.push(entry);
      entry.off = handle?.on(event, entry.handler);
      return () => {
        const index = listeners.indexOf(entry);
        if (index >= 0) listeners.splice(index, 1);
        entry.off?.();
        entry.off = undefined;
      };
    },
    release() {
      const h = handle;
      handle = undefined;
      h?.release();
    },
  };
}
