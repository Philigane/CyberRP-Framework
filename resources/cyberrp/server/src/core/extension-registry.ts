import type { Db, ExtensionDef } from '@cyberrp/sdk/types';
import { runMigrations } from '../db/migrator';
import type { ExtensionSlot, PlayerState } from './rp-player';

export interface ExtensionRegistryDeps {
  db: Db;
  /** states of the players currently loaded */
  players(): PlayerState[];
  log?: (message: string, error: unknown) => void;
}

interface Registered {
  def: ExtensionDef;
  owner: string;
}

export class ExtensionRegistry {
  private readonly defs = new Map<string, Registered>();
  private readonly log: (message: string, error: unknown) => void;

  constructor(private readonly deps: ExtensionRegistryDeps) {
    this.log = deps.log ?? ((m, e) => console.error(m, e));
  }

  /** Runs the extension's migrations, then loads it for every loaded player. */
  async register(def: ExtensionDef, owner: string): Promise<void> {
    if (this.defs.has(def.name)) {
      throw new Error(`Extension "${def.name}" is already registered`);
    }
    if (def.migrations?.length) {
      await runMigrations(
        this.deps.db,
        `ext:${owner}:${def.name}`,
        def.migrations,
      );
    }
    // Re-check: another registration may have won while migrations ran.
    if (this.defs.has(def.name)) {
      throw new Error(`Extension "${def.name}" is already registered`);
    }
    this.defs.set(def.name, { def, owner });
    for (const state of this.deps.players()) {
      state.ext[def.name] = await this.loadOne(def, state.character.id);
    }
  }

  /** Loads every extension for a character; a failing load yields ok:false. */
  async loadAll(characterId: number): Promise<Record<string, ExtensionSlot>> {
    const out: Record<string, ExtensionSlot> = {};
    for (const { def } of this.defs.values()) {
      out[def.name] = await this.loadOne(def, characterId);
    }
    return out;
  }

  /**
   * Saves every extension whose load succeeded, inside the caller's
   * transaction. An error propagates so the whole save rolls back.
   */
  async saveAll(
    characterId: number,
    ext: Record<string, ExtensionSlot>,
    tx: Db,
  ): Promise<void> {
    for (const { def } of this.defs.values()) {
      const slot = ext[def.name];
      if (slot?.ok) await def.save(characterId, slot.data, tx);
    }
  }

  /**
   * Removes every extension registered by `owner`, then saves the data it held.
   *
   * Synchronous first: the defs and each player's slot are snapshotted and
   * removed before the returned promise starts any I/O. The CyberMP runtime
   * drops the asynchronous part of a `resourceStop` handler (nothing after the
   * first await runs), so on a resource stop the saves are best effort only and
   * usually do not run: the data rolls back to the last autosave.
   */
  unregisterOwner(owner: string): Promise<void> {
    const owned = [...this.defs.values()].filter((r) => r.owner === owner);
    if (owned.length === 0) return Promise.resolve();
    const pending = this.deps.players().map((state) => {
      const slots: Array<{ def: ExtensionDef; data: unknown }> = [];
      for (const { def } of owned) {
        const slot = state.ext[def.name];
        if (slot?.ok) slots.push({ def, data: slot.data });
        delete state.ext[def.name];
      }
      return { characterId: state.character.id, slots };
    });
    for (const { def } of owned) this.defs.delete(def.name);

    return (async () => {
      for (const { characterId, slots } of pending) {
        if (slots.length === 0) continue;
        try {
          await this.deps.db.transaction(async (tx) => {
            for (const { def, data } of slots) await def.save(characterId, data, tx);
          });
        } catch (err) {
          this.log(
            `CyberRP: saving extensions of "${owner}" for character ${characterId} failed`,
            err,
          );
        }
      }
    })();
  }

  private async loadOne(
    def: ExtensionDef,
    characterId: number,
  ): Promise<ExtensionSlot> {
    try {
      return { ok: true, data: await def.load(characterId, this.deps.db) };
    } catch (err) {
      this.log(
        `CyberRP: extension "${def.name}" failed to load for character ${characterId}`,
        err,
      );
      return { ok: false, data: undefined };
    }
  }
}
