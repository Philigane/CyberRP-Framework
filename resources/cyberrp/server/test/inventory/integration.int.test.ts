import { describe, expect, it, vi } from 'vitest';
import type { CyberRPEvents, Db } from '@cyberrp/sdk/types';
import catalogData from '../../../shared/inventory-catalog.json';
import { Emitter } from '../../src/core/emitter';
import { ExtensionRegistry } from '../../src/core/extension-registry';
import { PlayerRegistry } from '../../src/core/player-registry';
import { I18n } from '../../src/i18n/i18n';
import { en } from '../../src/i18n/locales/en';
import { fr } from '../../src/i18n/locales/fr';
import { createCatalog } from '../../src/inventory/catalog';
import { createInventoryService } from '../../src/inventory/service';
import { resolveAccount } from '../../src/repos/accounts.repo';
import { insertCharacter } from '../../src/repos/characters.repo';
import { testDbUrl, useTestDb } from '../repos/helpers';
import { makeCharacter, makeConfig } from '../session/harness';

const stackable = 'Items.BlackLaceV1';
const weapon = 'Items.Preset_Unity_Default';
const garment = 'Items.Q005_Johnny_Shirt';
type Character = ReturnType<typeof makeCharacter>;

async function setup(db: Db) {
  const kick = vi.fn();
  const log = vi.fn();
  const players = new PlayerRegistry({
    getMpPosition: () => ({ x: 0, y: 0, z: 0 }),
    teleport: () => {}, kick, save: async () => {},
  });
  const emitter = new Emitter<CyberRPEvents>();
  const config = makeConfig().inventory;
  // BlackLace currently falls back to non-stackable in the shared catalog.
  // This fixture needs a stack so a give writes both the giver and receiver.
  const catalog = createCatalog({
    ...catalogData,
    items: {
      ...catalogData.items,
      [stackable]: { category: 'consumable', weight: 0.2, stackable: true, maxStack: 20 },
    },
  }, config);
  const i18n = new I18n('en');
  i18n.register('', { fr, en }, 'cyberrp');
  const service = createInventoryService({ db, players, emitter, catalog, config, i18n, log });
  const extensions = new ExtensionRegistry({ db, players: () => players.states(), log });
  await extensions.register(service.extension, 'cyberrp');
  async function player(mpPlayerId: number, character: Character) {
    const ext = await extensions.loadAll(character.id);
    expect(ext.inventory?.ok).toBe(true);
    return players.add({
      mpPlayerId, accountId: character.accountId, character,
      locale: 'en', valid: true, ext,
    });
  }
  return { players, emitter, config, service, api: service.forOwner('test'), player, kick, log };
}

/** Keep the real BEGIN/ROLLBACK; fail after the first statement has completed. */
function crashOnSecondStatement(db: Db) {
  const error = new Error('simulated crash during inventory transfer');
  const attempts: number[] = [];
  let armed = false;
  const wrapped: Db = {
    query: (sql, params) => db.query(sql, params),
    execute: (sql, params) => db.execute(sql, params),
    transaction: fn => db.transaction(async tx => {
      if (!armed) return fn(tx);
      const attempt = attempts.push(0) - 1;
      function beforeStatement() {
        attempts[attempt]++;
        if (attempts[attempt] === 2) throw error;
      }
      const crashingTx: Db = {
        async query(sql, params) {
          beforeStatement();
          return tx.query(sql, params);
        },
        async execute(sql, params) {
          beforeStatement();
          return tx.execute(sql, params);
        },
        transaction: nested => nested(crashingTx),
      };
      return fn(crashingTx);
    }),
  };
  return { db: wrapped, error, attempts, arm: () => { armed = true; } };
}

describe.skipIf(!testDbUrl)('inventory (integration)', () => {
  const t = useTestDb();

  async function character(externalId: string) {
    const { accountId } = await resolveAccount(t.db, 'dev', externalId, 'en');
    const template = makeCharacter(0, accountId);
    const id = await t.db.transaction(tx => insertCharacter(tx, accountId, {
      firstname: template.firstname, lastname: template.lastname,
      birthdate: template.birthdate, sex: template.sex,
    }, template.description, template.position));
    return makeCharacter(id, accountId);
  }

  it('add, give, crash between two ops, reload', async () => {
    const ca = await character('a');
    const cb = await character('b');
    const crash = crashOnSecondStatement(t.db);
    const h = await setup(crash.db);
    const a = await h.player(101, ca);
    const b = await h.player(102, cb);
    expect(h.api.of(a).add(stackable, 3)).toEqual({ ok: true });
    await h.service.drain(ca.id);
    const committed = h.api.of(a).list();
    expect(committed).toHaveLength(1);
    expect(committed[0].id).toBeGreaterThan(0);

    // Every retry must crash too: a successful retry would commit the transfer.
    crash.arm();
    expect(h.api.transfer(a, b, stackable, 1)).toEqual({ ok: true });
    await Promise.all([
      expect(h.service.drain(ca.id)).rejects.toBe(crash.error),
      expect(h.service.drain(cb.id)).rejects.toBe(crash.error),
    ]);
    expect(crash.attempts).toEqual(Array(h.config.writeRetries).fill(2));
    expect(h.kick).toHaveBeenCalledTimes(2);
    for (const p of [a, b]) {
      expect(h.kick).toHaveBeenCalledWith(p.id, expect.any(String));
      expect(h.log).toHaveBeenCalledWith(
        '[inventory] save failed for character ' + p.character.id, crash.error,
      );
    }

    // Read through a fresh queue/cache, not the optimistic state of the failed service.
    const recovered = await setup(t.db);
    const ra = await recovered.player(101, ca);
    const rb = await recovered.player(102, cb);
    expect(recovered.api.of(ra).list()).toEqual(committed);
    expect(recovered.api.of(ra).count(stackable)).toBe(3);
    expect(recovered.api.of(rb).list()).toEqual([]);
    expect(recovered.api.of(rb).count(stackable)).toBe(0);

    expect(recovered.api.transfer(ra, rb, stackable, 1)).toEqual({ ok: true });
    await Promise.all([recovered.service.drain(ca.id), recovered.service.drain(cb.id)]);
    const reloaded = await setup(t.db);
    const aa = await reloaded.player(101, ca);
    const bb = await reloaded.player(102, cb);
    expect(reloaded.api.of(aa).count(stackable)).toBe(2);
    expect(reloaded.api.of(bb).count(stackable)).toBe(1);
    expect(reloaded.api.of(aa).list()).toEqual(recovered.api.of(ra).list());
    expect(reloaded.api.of(bb).list()).toEqual(recovered.api.of(rb).list());
  });

  it('reconnect loads the same entries', async () => {
    const ca = await character('a');
    const h = await setup(t.db);
    const a = await h.player(101, ca);
    expect(h.api.of(a).add(stackable, 3)).toEqual({ ok: true });
    expect(h.api.of(a).add(weapon, 1, {
      quality: 'Rare', parts: [{ slot: 'Scope', item: 'Items.Scope' }],
      metadata: { serial: 'integration-weapon', provenance: { crafted: true }, upgrades: [1, 2] },
    })).toEqual({ ok: true });
    expect(h.api.of(a).add(garment, 1, {
      worn: true, metadata: { label: 'favourite shirt' },
    })).toEqual({ ok: true });
    await h.service.drain(ca.id);
    const before = h.api.of(a).list();
    expect(before).toHaveLength(3);
    expect(before.every(entry => entry.id > 0)).toBe(true);
    expect(before.find(entry => entry.item === garment)?.worn).toBe(true);

    h.emitter.emit('playerDropped', { playerId: a.id, accountId: ca.accountId, characterId: ca.id });
    h.players.remove(a.id);
    expect(a.isValid()).toBe(false);
    const reconnected = await setup(t.db);
    const next = await reconnected.player(201, ca);
    // Full equality includes database ids, equipSlot and all JSON fields.
    expect(reconnected.api.of(next).list()).toEqual(before);
  });

  it('resource restart drains then reloads', async () => {
    const ca = await character('a');
    const cb = await character('b');
    const h = await setup(t.db);
    const a = await h.player(101, ca);
    const b = await h.player(102, cb);
    // These synchronous APIs enqueue independent writes; no drain between them.
    expect(h.api.of(a).add(stackable, 5)).toEqual({ ok: true });
    expect(h.api.of(a).add(stackable, 2)).toEqual({ ok: true });
    expect(h.api.of(b).add(garment, 1, { worn: true })).toEqual({ ok: true });
    expect(h.api.of(a).remove(stackable, 1)).toEqual({ ok: true });
    expect(h.api.transfer(a, b, stackable, 2)).toEqual({ ok: true });

    // bootstrap.stop -> sessionManager.shutdown -> CharacterSaver emits
    // characterSaving and awaits inventory.drain before invalidating players.
    for (const p of h.players.all()) h.emitter.emit('characterSaving', p);
    await Promise.all(h.players.all().map(p => h.service.drain(p.character.id)));
    const beforeA = h.api.of(a).list();
    const beforeB = h.api.of(b).list();
    h.players.invalidateAll();

    const restarted = await setup(t.db);
    const nextA = await restarted.player(201, ca);
    const nextB = await restarted.player(202, cb);
    expect(restarted.api.of(nextA).count(stackable)).toBe(4);
    expect(restarted.api.of(nextB).count(stackable)).toBe(2);
    expect(restarted.api.of(nextB).count(garment)).toBe(1);
    expect(restarted.api.of(nextA).list()).toEqual(beforeA);
    expect(restarted.api.of(nextB).list()).toEqual(beforeB);
    expect(h.kick).not.toHaveBeenCalled();
    expect(h.log).not.toHaveBeenCalled();
  });
});
