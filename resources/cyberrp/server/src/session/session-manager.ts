import { isLocaleCode } from '@cyberrp/sdk/i18n';
import type {
  CharacterInfo,
  CyberRPEvents,
  Db,
  Locale,
  Vector3,
} from '@cyberrp/sdk/types';
import type { CyberRPConfig } from '../config/config';
import type { CharacterSaver } from '../core/character-saver';
import type { Emitter } from '../core/emitter';
import type { ExtensionRegistry } from '../core/extension-registry';
import type { PlayerRegistry } from '../core/player-registry';
import type { PlayerState } from '../core/rp-player';
import type { IdentityRegistry } from '../identity/identity-registry';
import * as accountsRepo from '../repos/accounts.repo';
import * as charactersRepo from '../repos/characters.repo';
import * as credentialsRepo from '../repos/credentials.repo';
import type { CharacterRow } from '../repos/characters.repo';
import * as draftsRepo from '../repos/drafts.repo';
import type { RestartRow } from '../repos/restart-sessions.repo';
import type { SessionState } from './session-state';
import { isPlayablePosition } from '../mp-position';

/** What the session manager asks of the creation flow (implemented by Task 9). */
export interface CreationFlowPort {
  begin(
    mpPlayerId: number,
    accountId: number,
    opts?: { resume?: boolean },
  ): Promise<void>;
  /** back to the character list: keep the draft, release the flow state */
  cancel(mpPlayerId: number): Promise<void>;
  onDisconnect(mpPlayerId: number): Promise<void>;
}

export interface CharacterListView {
  characters: CharacterRow[];
  canCreate: boolean;
  hasDraft: boolean;
  allowDeletion: boolean;
  /** i18n key of the failure that sent the player back to this screen */
  error?: string;
}

/** Client-facing side of the session lifecycle (wired to RPC in Task 12). */
export interface SessionUi {
  /** `error` is an i18n key */
  showLogin(id: number, error?: string): void;
  showCharacters(id: number, view: CharacterListView): void;
  showCreation(id: number, view: Record<string, unknown>): void;
  spawn(id: number, pos: Vector3, yaw: number, bodySex?: CharacterInfo['sex']): void;
  setLocale(id: number, locale: Locale): void;
  /** hands the remember token to the client (mp.localStorage) */
  remember(id: number, token: string): void;
  forget(id: number): void;
}

export type SessionRepos = {
  resolveAccount: typeof accountsRepo.resolveAccount;
  setLocale: typeof accountsRepo.setLocale;
  touchAccount: typeof accountsRepo.touchAccount;
  getAccountLocale: typeof accountsRepo.getAccountLocale;
  listCharacters: typeof charactersRepo.listCharacters;
  countCharacters: typeof charactersRepo.countCharacters;
  loadCharacter: typeof charactersRepo.loadCharacter;
  softDeleteCharacter: typeof charactersRepo.softDeleteCharacter;
  getDraft: typeof draftsRepo.getDraft;
  deleteAccountTokens: typeof credentialsRepo.deleteAccountTokens;
};

const realRepos: SessionRepos = {
  resolveAccount: accountsRepo.resolveAccount,
  setLocale: accountsRepo.setLocale,
  touchAccount: accountsRepo.touchAccount,
  getAccountLocale: accountsRepo.getAccountLocale,
  listCharacters: charactersRepo.listCharacters,
  countCharacters: charactersRepo.countCharacters,
  loadCharacter: charactersRepo.loadCharacter,
  softDeleteCharacter: charactersRepo.softDeleteCharacter,
  getDraft: draftsRepo.getDraft,
  deleteAccountTokens: credentialsRepo.deleteAccountTokens,
};

export interface SessionManagerDeps {
  db: Db;
  config: CyberRPConfig;
  /** languages the server offers; defaults to `config.locales` */
  offersLocale?: (code: unknown) => boolean;
  identity: IdentityRegistry;
  players: PlayerRegistry;
  extensions: ExtensionRegistry;
  emitter: Emitter<CyberRPEvents>;
  saver: CharacterSaver;
  creationFlow: CreationFlowPort;
  ui: SessionUi;
  originSpawn?(id: string): Promise<(Vector3 & { yaw: number }) | undefined>;
  isBanned?(accountId: number): boolean;
  skipSpawnBodyProbe?(characterId: number): boolean;
  /** network identity of a connected player (ip, nickname) */
  getPlayerInfo(mpPlayerId: number): { ip: string; nickname: string };
  now(): number;
  repos?: SessionRepos;
  log?: (message: string, error?: unknown) => void;
}

export type SessionResult = { ok: true } | { ok: false; reason: string };

interface Session {
  state: SessionState;
  /** locale reported by the client, used for new accounts and the login screen */
  helloLocale?: Locale;
  locale: Locale;
  /** an async transition is running for this player: further inputs are ignored */
  busy: boolean;
  /** disconnect in progress: every input is ignored */
  closing: boolean;
}

const refuse = (reason: string): SessionResult => ({ ok: false, reason });

export class SessionManager {
  private readonly sessions = new Map<number, Session>();
  /** accountId -> mpPlayerId of the live session; released on disconnect */
  private readonly accountSessions = new Map<number, number>();
  private readonly repos: SessionRepos;
  private readonly log: (message: string, error?: unknown) => void;

  /** `code` is a language the server offers (declared, and its core file loaded). */
  private offers(code: unknown): code is Locale {
    return this.deps.offersLocale
      ? this.deps.offersLocale(code)
      : isLocaleCode(code) && this.deps.config.locales.includes(code);
  }

  /** A stored account language, or the default locale when it is no longer offered. */
  private usable(code: Locale): Locale {
    return this.offers(code) ? code : this.deps.config.defaultLocale;
  }

  constructor(private readonly deps: SessionManagerDeps) {
    this.repos = deps.repos ?? realRepos;
    this.log = deps.log ?? ((m, e) => console.error(m, e));
  }

  /** The client UI is up: pick the provider and authenticate or show the login. */
  async onClientReady(
    mpPlayerId: number,
    hello: { token?: string; locale?: Locale },
  ): Promise<void> {
    if (this.sessions.has(mpPlayerId)) return;
    const helloLocale = this.offers(hello.locale) ? hello.locale : undefined;
    const session: Session = {
      state: { kind: 'connecting' },
      helloLocale,
      locale: helloLocale ?? this.deps.config.defaultLocale,
      busy: true,
      closing: false,
    };
    this.sessions.set(mpPlayerId, session);
    try {
      const { ui } = this.deps;
      ui.setLocale(mpPlayerId, session.locale);
      const provider = this.deps.identity.get(this.deps.config.identityProvider);
      if (!provider) {
        this.log(
          `CyberRP: identity provider "${this.deps.config.identityProvider}" is not registered`,
        );
        session.state = { kind: 'login' };
        ui.showLogin(mpPlayerId, 'auth.unavailable');
        return;
      }
      if (!provider.interactive) {
        await this.authenticate(mpPlayerId, session, undefined);
        return;
      }
      if (hello.token) {
        await this.authenticate(mpPlayerId, session, {
          kind: 'token',
          token: hello.token,
        });
        return;
      }
      session.state = { kind: 'login' };
      ui.showLogin(mpPlayerId);
    } catch (err) {
      // Setup failed (e.g. the player is already gone): do not leave a stuck entry.
      this.log('CyberRP: client ready handling failed', err);
      if (this.sessions.get(mpPlayerId) === session) {
        this.sessions.delete(mpPlayerId);
      }
    } finally {
      session.busy = false;
    }
  }

  /** Copy of the state of one live session, undefined when absent or closing. */
  stateOf(mpPlayerId: number): SessionState | undefined {
    const s = this.sessions.get(mpPlayerId);
    return s && !s.closing ? { ...s.state } : undefined;
  }

  /** Read-only copy of the live sessions (closing ones skipped), for the restart snapshot. */
  snapshot(): Array<{ mpPlayerId: number; state: SessionState }> {
    const out: Array<{ mpPlayerId: number; state: SessionState }> = [];
    for (const [mpPlayerId, s] of this.sessions) {
      if (s.closing) continue;
      out.push({ mpPlayerId, state: { ...s.state } });
    }
    return out;
  }

  /**
   * Recreates the session of a player that was connected before a core restart,
   * without authenticating. Returns false (never throws) when it cannot; the
   * caller then falls back to the normal `onClientReady` path.
   */
  async adopt(mpPlayerId: number, row: RestartRow): Promise<boolean> {
    if (
      this.sessions.has(mpPlayerId) ||
      this.accountSessions.has(row.accountId) ||
      this.deps.isBanned?.(row.accountId)
    ) {
      return false;
    }
    const { ui, db } = this.deps;
    const session: Session = {
      state: { kind: 'connecting' },
      locale: this.deps.config.defaultLocale,
      busy: true,
      closing: false,
    };
    this.sessions.set(mpPlayerId, session);
    const stillOurs = () =>
      this.sessions.get(mpPlayerId) === session && !session.closing;
    let claimed = false;
    const abort = (): false => {
      if (stillOurs()) {
        if (claimed) this.releaseAccount(row.accountId, mpPlayerId);
        this.sessions.delete(mpPlayerId);
      }
      return false;
    };
    try {
      const locale = await this.repos.getAccountLocale(db, row.accountId);
      if (!stillOurs()) return false;
      if (!locale || this.accountSessions.has(row.accountId) || this.deps.isBanned?.(row.accountId)) return abort();
      // Claim in the same synchronous step as the check above.
      this.accountSessions.set(row.accountId, mpPlayerId);
      claimed = true;
      session.locale = this.usable(locale);
      session.state = { kind: 'selecting', accountId: row.accountId };
      ui.setLocale(mpPlayerId, session.locale);
      // The delegated transitions refuse a busy session.
      session.busy = false;
      let ok: boolean;
      if (row.state === 'playing') {
        ok =
          row.characterId !== null &&
          (
            await this.onSelectCharacter(mpPlayerId, row.characterId, {
              resumed: true,
            })
          ).ok;
      } else if (row.state === 'creating') {
        ok = (await this.beginCreation(mpPlayerId, session, row.accountId)).ok;
      } else {
        await this.showCharacterList(mpPlayerId, session, row.accountId);
        ok = true;
      }
      return ok && stillOurs() ? true : abort();
    } catch (err) {
      this.log('CyberRP: adopting a session after restart failed', err);
      return abort();
    } finally {
      session.busy = false;
    }
  }

  connectionForAccount(accountId: number): number | undefined {
    return this.accountSessions.get(accountId);
  }

  async onLoginInput(
    mpPlayerId: number,
    input: unknown,
  ): Promise<SessionResult> {
    const session = this.sessions.get(mpPlayerId);
    if (!session || session.closing || session.busy) return refuse('session.busy');
    if (session.state.kind !== 'login') return refuse('session.wrong_state');
    session.busy = true;
    try {
      return await this.authenticate(mpPlayerId, session, input);
    } finally {
      session.busy = false;
    }
  }

  async onSelectCharacter(
    mpPlayerId: number,
    characterId: number,
    opts: { resumed?: boolean; fromCreation?: boolean } = {},
  ): Promise<SessionResult> {
    const session = this.sessions.get(mpPlayerId);
    if (!session || session.closing || session.busy) return refuse('session.busy');
    const state = session.state;
    // A client picks from the selection screen; only the creation flow may
    // select while `creating` (it completes by selecting the new character).
    const expected = opts.fromCreation ? 'creating' : 'selecting';
    if (state.kind !== expected) return refuse('session.wrong_state');
    session.busy = true;
    try {
      const character = await this.repos.loadCharacter(
        this.deps.db,
        state.accountId,
        characterId,
      );
      if (!character) return refuse('character.not_found');
      const ext = await this.deps.extensions.loadAll(character.id);
      if (!isPlayablePosition(character.position)) {
        const origin = ext.origin?.ok ? ext.origin.data : undefined;
        let spawn = this.deps.config.defaultSpawn;
        if (typeof origin === 'string') {
          try {
            const point = await this.deps.originSpawn?.(origin);
            if (point && isPlayablePosition(point) && Number.isFinite(point.yaw)) spawn = point;
          } catch (err) {
            this.log('CyberRP: could not recover the origin spawn', err);
          }
        }
        character.position = { x: spawn.x, y: spawn.y, z: spawn.z };
        character.yaw = spawn.yaw;
        this.log(`CyberRP: recovered invalid saved position for character ${character.id}`);
      }
      // Everything below is synchronous on purpose: no await between `loadAll`
      // resolving and `players.add`, so an extension registered concurrently
      // either already took part in `loadAll` or sees this player in
      // `players()` and loads itself.
      if (this.sessions.get(mpPlayerId) !== session || session.closing) {
        return refuse('session.closed');
      }
      if (this.deps.isBanned?.(state.accountId)) return refuse('auth.banned');
      const playerState: PlayerState = {
        mpPlayerId,
        accountId: state.accountId,
        character,
        locale: session.locale,
        ext,
        valid: true,
      };
      session.state = {
        kind: 'playing',
        accountId: state.accountId,
        characterId: character.id,
      };
      const player = this.deps.players.add(playerState);
      if (!opts.resumed) {
        const appearance = ext.appearance?.ok
          ? ext.appearance.data as { sex?: unknown } | null
          : null;
        const sex = appearance?.sex;
        const bodySex = sex === 'male' || sex === 'female' ? sex : character.sex;
        this.deps.ui.spawn(
          mpPlayerId,
          character.position,
          character.yaw,
          this.deps.skipSpawnBodyProbe?.(character.id) ? undefined : bodySex,
        );
      }
      this.deps.emitter.emit('playerLoaded', player);
      return { ok: true };
    } catch (err) {
      this.log(`CyberRP: loading character ${characterId} failed`, err);
      return refuse('character.load_failed');
    } finally {
      session.busy = false;
    }
  }

  /** Starts the creation flow from the selection screen. */
  async onCreateCharacter(
    mpPlayerId: number,
    opts?: { resume?: boolean },
  ): Promise<SessionResult> {
    const session = this.sessions.get(mpPlayerId);
    if (!session || session.closing || session.busy) return refuse('session.busy');
    const state = session.state;
    if (state.kind !== 'selecting') return refuse('session.wrong_state');
    session.busy = true;
    try {
      const count = await this.repos.countCharacters(
        this.deps.db,
        state.accountId,
      );
      if (this.sessions.get(mpPlayerId) !== session || session.closing) {
        return refuse('session.closed');
      }
      if (count >= this.deps.config.maxCharacters) {
        return refuse('character.max_reached');
      }
      return await this.beginCreation(
        mpPlayerId,
        session,
        state.accountId,
        opts,
      );
    } catch (err) {
      this.log('CyberRP: starting character creation failed', err);
      return refuse('character.creation_failed');
    } finally {
      session.busy = false;
    }
  }

  /** Leaves the creation flow (draft kept) and shows the character list again. */
  async onCancelCreation(mpPlayerId: number): Promise<SessionResult> {
    const session = this.sessions.get(mpPlayerId);
    if (!session || session.closing || session.busy) return refuse('session.busy');
    const state = session.state;
    if (state.kind !== 'creating') return refuse('session.wrong_state');
    session.busy = true;
    try {
      try {
        await this.deps.creationFlow.cancel(mpPlayerId);
      } catch (err) {
        this.log('CyberRP: cancelling the creation flow failed', err);
      }
      if (this.sessions.get(mpPlayerId) !== session || session.closing) {
        return refuse('session.closed');
      }
      session.state = { kind: 'selecting', accountId: state.accountId };
      await this.showCharacterList(mpPlayerId, session, state.accountId);
      return { ok: true };
    } catch (err) {
      this.log('CyberRP: showing the character list failed', err);
      return refuse('errors.internal');
    } finally {
      session.busy = false;
    }
  }

  /**
   * Signs out from the character list: the account's remember tokens are
   * revoked first, so a failure leaves the player signed in rather than
   * half-signed-out, then the client forgets its token and sees the login.
   */
  async onLogout(mpPlayerId: number): Promise<SessionResult> {
    const session = this.sessions.get(mpPlayerId);
    if (!session || session.closing || session.busy) return refuse('session.busy');
    const state = session.state;
    if (state.kind !== 'selecting') return refuse('session.wrong_state');
    session.busy = true;
    try {
      await this.repos.deleteAccountTokens(this.deps.db, state.accountId);
      if (this.sessions.get(mpPlayerId) !== session || session.closing) {
        return refuse('session.closed');
      }
      this.deps.ui.forget(mpPlayerId);
      this.releaseAccount(state.accountId, mpPlayerId);
      session.state = { kind: 'login' };
      this.deps.ui.showLogin(mpPlayerId);
      return { ok: true };
    } catch (err) {
      this.log('CyberRP: logging out failed', err);
      return refuse('errors.internal');
    } finally {
      session.busy = false;
    }
  }

  async onDeleteCharacter(
    mpPlayerId: number,
    characterId: number,
    typedName: string,
  ): Promise<SessionResult> {
    const session = this.sessions.get(mpPlayerId);
    if (!session || session.closing || session.busy) return refuse('session.busy');
    const state = session.state;
    if (state.kind !== 'selecting') return refuse('session.wrong_state');
    if (!this.deps.config.allowCharacterDeletion) {
      return refuse('character.delete_disabled');
    }
    session.busy = true;
    try {
      const { db } = this.deps;
      const character = await this.repos.loadCharacter(
        db,
        state.accountId,
        characterId,
      );
      if (!character) return refuse('character.not_found');
      if (
        typeof typedName !== 'string' ||
        typedName.trim().toLowerCase() !== fullName(character).toLowerCase()
      ) {
        return refuse('character.delete_name_mismatch');
      }
      const deleted = await this.repos.softDeleteCharacter(
        db,
        state.accountId,
        characterId,
      );
      if (!deleted) return refuse('character.not_found');
      this.deps.emitter.emit('characterDeleted', {
        accountId: state.accountId,
        characterId,
      });
      if (this.sessions.get(mpPlayerId) === session && !session.closing) {
        return await this.enterSelection(mpPlayerId, session, state.accountId);
      }
      return { ok: true };
    } catch (err) {
      this.log(`CyberRP: deleting character ${characterId} failed`, err);
      return refuse('character.delete_failed');
    } finally {
      session.busy = false;
    }
  }

  async onSetLocale(mpPlayerId: number, locale: Locale): Promise<void> {
    const session = this.sessions.get(mpPlayerId);
    if (!session || session.closing || !this.offers(locale)) return;
    session.locale = locale;
    const { state } = session;
    if (state.kind === 'connecting' || state.kind === 'login') {
      session.helloLocale = locale;
    } else {
      try {
        await this.repos.setLocale(this.deps.db, state.accountId, locale);
      } catch (err) {
        this.log('CyberRP: saving the locale failed', err);
      }
      const ps = this.deps.players.state(mpPlayerId);
      if (ps) ps.locale = locale;
    }
    this.deps.ui.setLocale(mpPlayerId, locale);
  }

  async onDisconnect(mpPlayerId: number): Promise<void> {
    const session = this.sessions.get(mpPlayerId);
    if (!session || session.closing) return;
    session.closing = true;
    // Free the id at once so a new connection reusing it is not ignored; the
    // account claim is held until the teardown (save) is over.
    this.sessions.delete(mpPlayerId);
    const state = session.state;
    try {
      if (state.kind === 'playing') {
        const saved = this.deps.players.state(mpPlayerId);
        try {
          await this.deps.saver.save(mpPlayerId);
        } catch (err) {
          this.log(
            `CyberRP: saving character ${state.characterId} on disconnect failed`,
            err,
          );
        }
        // The id may have been reused meanwhile: only drop our own player.
        if (saved && this.deps.players.state(mpPlayerId) === saved) {
          this.deps.players.remove(mpPlayerId);
        }
        this.deps.emitter.emit('playerDropped', {
          playerId: mpPlayerId,
          accountId: state.accountId,
          characterId: state.characterId,
        });
      } else if (state.kind === 'creating') {
        try {
          await this.deps.creationFlow.onDisconnect(mpPlayerId);
        } catch (err) {
          this.log('CyberRP: creation flow disconnect handler failed', err);
        }
      }
    } finally {
      if ('accountId' in state) this.releaseAccount(state.accountId, mpPlayerId);
    }
  }

  /** Saves every loaded player (periodic; the timer is owned by the bootstrap). */
  async autosaveAll(): Promise<void> {
    const results = await Promise.allSettled(
      this.deps.players.all().map((p) => this.deps.saver.save(p.id)),
    );
    for (const r of results) {
      if (r.status === 'rejected') this.log('CyberRP: autosave failed', r.reason);
    }
  }

  /** Saves everyone and waits for every queued save. */
  async shutdown(): Promise<void> {
    await this.autosaveAll();
    await this.deps.saver.idle();
  }

  private async authenticate(
    mpPlayerId: number,
    session: Session,
    input: unknown,
  ): Promise<SessionResult> {
    const { ui, identity, config, db } = this.deps;
    let claimed: number | undefined;
    const fail = (reason: string): SessionResult => {
      if (session.state.kind === 'connecting') session.state = { kind: 'login' };
      return refuse(reason);
    };
    try {
      const provider = identity.get(config.identityProvider);
      if (!provider) return fail('auth.unavailable');
      const info = this.deps.getPlayerInfo(mpPlayerId);
      const result = await provider.authenticate(
        { id: mpPlayerId, ip: info.ip, nickname: info.nickname },
        input,
      );
      if (this.sessions.get(mpPlayerId) !== session || session.closing) {
        return refuse('session.closed');
      }
      if (!result.ok) {
        // A refused token is useless: drop it from the client.
        if (isTokenInput(input)) ui.forget(mpPlayerId);
        const r = fail(result.reason);
        // Without a token attempt the screen already shows the form; a silent
        // refused token just falls back to it.
        ui.showLogin(
          mpPlayerId,
          isTokenInput(input) ? undefined : result.reason,
        );
        return r;
      }
      const account = await this.repos.resolveAccount(
        db,
        provider.name,
        result.externalId,
        session.helloLocale ?? config.defaultLocale,
      );
      if (this.sessions.get(mpPlayerId) !== session || session.closing) {
        return refuse('session.closed');
      }
      // Check and claim in one synchronous step.
      if (this.deps.isBanned?.(account.accountId)) {
        // Banned accounts cannot proceed through token or regular authentication.
        ui.setLocale(mpPlayerId, this.usable(account.locale));
        ui.showLogin(mpPlayerId, 'auth.banned');
        return fail('auth.banned');
      }
      const holder = this.accountSessions.get(account.accountId);
      if (holder !== undefined && holder !== mpPlayerId) {
        const r = fail('auth.already_connected');
        ui.showLogin(mpPlayerId, 'auth.already_connected');
        return r;
      }
      this.accountSessions.set(account.accountId, mpPlayerId);
      claimed = account.accountId;
      session.locale = this.usable(account.locale);
      session.state = { kind: 'selecting', accountId: account.accountId };
      if (result.rememberToken) ui.remember(mpPlayerId, result.rememberToken);
      ui.setLocale(mpPlayerId, session.locale);
      try {
        await this.repos.touchAccount(db, account.accountId);
      } catch (err) {
        this.log('CyberRP: updating last seen failed', err);
      }
      if (this.sessions.get(mpPlayerId) === session && !session.closing) {
        return await this.enterSelection(mpPlayerId, session, account.accountId);
      }
      return { ok: true };
    } catch (err) {
      this.log('CyberRP: authentication failed', err);
      const stillOurs =
        this.sessions.get(mpPlayerId) === session && !session.closing;
      // After the claim: give the account back and return to the login form.
      // (A disconnect in progress releases the claim itself.)
      if (claimed !== undefined && stillOurs) {
        this.releaseAccount(claimed, mpPlayerId);
        session.state = { kind: 'login' };
      }
      const r = fail('auth.error');
      if (stillOurs) {
        try {
          ui.showLogin(mpPlayerId, 'auth.error');
        } catch (uiErr) {
          this.log('CyberRP: showing the login failed', uiErr);
        }
      }
      return r;
    }
  }

  /** Shows the character list, or starts creation when the account has none. */
  private async enterSelection(
    mpPlayerId: number,
    session: Session,
    accountId: number,
  ): Promise<SessionResult> {
    const characters = await this.repos.listCharacters(this.deps.db, accountId);
    if (this.sessions.get(mpPlayerId) !== session || session.closing) {
      return refuse('session.closed');
    }
    if (characters.length === 0) {
      return await this.beginCreation(mpPlayerId, session, accountId);
    }
    await this.showCharacterList(mpPlayerId, session, accountId, characters);
    return { ok: true };
  }

  private async showCharacterList(
    mpPlayerId: number,
    session: Session,
    accountId: number,
    known?: CharacterRow[],
    error?: string,
  ): Promise<void> {
    const { db, config, ui } = this.deps;
    const characters = known ?? (await this.repos.listCharacters(db, accountId));
    const draft = await this.repos.getDraft(db, accountId);
    if (this.sessions.get(mpPlayerId) !== session || session.closing) return;
    session.state = { kind: 'selecting', accountId };
    ui.showCharacters(mpPlayerId, {
      characters,
      canCreate: characters.length < config.maxCharacters,
      hasDraft: draft !== undefined,
      allowDeletion: config.allowCharacterDeletion,
      ...(error ? { error } : {}),
    });
  }

  private async beginCreation(
    mpPlayerId: number,
    session: Session,
    accountId: number,
    opts?: { resume?: boolean },
  ): Promise<SessionResult> {
    session.state = { kind: 'creating', accountId };
    try {
      if (opts) await this.deps.creationFlow.begin(mpPlayerId, accountId, opts);
      else await this.deps.creationFlow.begin(mpPlayerId, accountId);
      return { ok: true };
    } catch (err) {
      this.log('CyberRP: creation flow failed to begin', err);
      // Back to the selection screen so the player can retry.
      if (this.sessions.get(mpPlayerId) === session && !session.closing) {
        session.state = { kind: 'selecting', accountId };
        try {
          await this.showCharacterList(
            mpPlayerId,
            session,
            accountId,
            undefined,
            'character.creation_failed',
          );
        } catch (uiErr) {
          this.log('CyberRP: showing the character list failed', uiErr);
        }
      }
      return refuse('character.creation_failed');
    }
  }

  private releaseAccount(accountId: number, mpPlayerId: number): void {
    if (this.accountSessions.get(accountId) === mpPlayerId) {
      this.accountSessions.delete(accountId);
    }
  }
}

function fullName(c: Pick<CharacterInfo, 'firstname' | 'lastname'>): string {
  return `${c.firstname} ${c.lastname}`;
}

function isTokenInput(input: unknown): boolean {
  return (
    typeof input === 'object' &&
    input !== null &&
    (input as { kind?: unknown }).kind === 'token'
  );
}
