import type { Db, RPPlayer } from '@cyberrp/sdk/types';
import { describe, expect, it, vi } from 'vitest';
import {
  type AppearanceData,
  createAppearanceExtension,
  persistAppearance,
} from '../src/appearance-extension';
import { registerRestore } from '../src/restore';
import { runMigrations } from '../../../cyberrp/server/src/db/migrator';
import { config, hair, makeFakeDb, makeView, skin, tattoo } from './fixtures';

const saved = {
  sex: 'male' as const,
  options: [skin, hair],
  look: ['a'],
};

describe('appearance extension', () => {
  it('is named appearance and ships the migration of both tables', () => {
    const ext = createAppearanceExtension();
    expect(ext.name).toBe('appearance');
    expect(ext.migrations?.[0]?.version).toBe(1);
    const sql = ext.migrations?.[0]?.sql ?? '';
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS character_appearance');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS character_garments');
  });

  it('load returns null for a character without data', async () => {
    expect(await createAppearanceExtension().load(5, makeFakeDb())).toBeNull();
  });

  it('load returns body data without reading garments', async () => {
    const db = makeFakeDb();
    db.origins.set(5, 'ncpd');
    db.sexes.set(5, 'male');
    await persistAppearance(config, 5, saved, db);
    db.garments.set(
      5,
      new Map([
        ['Items.Cap', 1],
        ['Items.Boots', 0],
      ]),
    );
    const query = vi.spyOn(db, 'query');
    expect(await createAppearanceExtension().load(5, db)).toEqual({
      ...saved,
    });
    expect(query.mock.calls.some(([sql]) => sql.includes('character_garments'))).toBe(false);
  });

  it('load keeps a null look', async () => {
    const db = makeFakeDb();
    db.origins.set(5, 'ncpd');
    db.sexes.set(5, 'female');
    await persistAppearance(config, 5, { sex: 'female', options: [], look: null }, db);
    expect((await createAppearanceExtension().load(5, db))?.look).toBeNull();
  });

  it('the character autosave leaves the confirmed outfit in storage', async () => {
    const db = makeFakeDb();
    db.garments.set(
      5,
      new Map([
        ['Items.Cap', 1],
        ['Items.Boots', 0],
      ]),
    );
    const data: AppearanceData = {
      ...saved,
    };
    await createAppearanceExtension().save(5, data, db);
    expect([...(db.garments.get(5) ?? [])]).toEqual([
      ['Items.Cap', 1],
      ['Items.Boots', 0],
    ]);
  });

  it('save does nothing for null data', async () => {
    const db = makeFakeDb();
    await expect(createAppearanceExtension().save(5, null, db)).resolves.toBeUndefined();
  });
});

describe('persistAppearance', () => {
  it('revalidates against the origin stored in the transaction and throws on refusal', async () => {
    const db = makeFakeDb();
    db.origins.set(5, 'ncpd');
    await expect(
      persistAppearance(config, 5, { ...saved, options: [skin, tattoo] }, db),
    ).rejects.toThrow(/appearance refused.*error_forbidden/);
    expect(db.appearance.size).toBe(0);
  });

  it('accepts the reserved option for the origin it is reserved to', async () => {
    const db = makeFakeDb();
    db.origins.set(5, 'tyger_claws');
    await persistAppearance(config, 5, { ...saved, options: [tattoo] }, db);
    expect(db.appearance.has(5)).toBe(true);
  });

  it('throws when the character has no origin row', async () => {
    await expect(persistAppearance(config, 5, saved, makeFakeDb())).rejects.toThrow(/no origin/);
  });

  it('fails the whole transaction on refusal', async () => {
    const db = makeFakeDb();
    await expect(
      db.transaction(async (tx) => {
        await tx.execute('INSERT INTO character_origins (character_id, origin_id) VALUES (?, ?)', [
          5,
          'ncpd',
        ]);
        await persistAppearance(config, 5, { ...saved, options: [tattoo] }, tx);
      }),
    ).rejects.toThrow();
    expect(db.origins.size).toBe(0);
  });
});

function fakePlayer(id: number, data: AppearanceData | undefined, locale: 'fr' | 'en' = 'fr'): RPPlayer {
  return { id, character: { id }, locale, ext: data === undefined ? {} : { appearance: data } } as unknown as RPPlayer;
}

describe('restore on playerLoaded', () => {
  function setup(skipOnce?: (id: number) => boolean) {
    const view = makeView();
    const log = vi.fn();
    let handler: (p: RPPlayer) => void = () => {};
    registerRestore(
      {
        players: { get: () => undefined, all: () => [], byCharacterId: () => undefined },
        on: ((_event: string, h: (p: RPPlayer) => void) => {
          if (_event === 'playerLoaded') handler = h;
          return () => {};
        }) as never,
      },
      view,
      log,
      skipOnce,
    );
    return { view, log, loaded: (p: RPPlayer) => handler(p) };
  }

  it('restore payload has no garments', () => {
    const { view, loaded } = setup();
    const data: AppearanceData = {
      ...saved,
    };
    loaded(fakePlayer(7, data));
    expect(view.restore).toHaveBeenCalledWith(7, {
      locale: 'fr',
      sex: 'male',
      options: saved.options,
      look: saved.look,
    });
  });

  it('sends the session locale, so the cover is drawn in it after a reconnect', () => {
    const { view, loaded } = setup();
    loaded(fakePlayer(7, { ...saved }, 'en'));
    expect(view.restore).toHaveBeenCalledWith(7, expect.objectContaining({ locale: 'en' }));
  });

  it('sends nothing for data that is null or absent', () => {
    const { view, loaded } = setup();
    loaded(fakePlayer(7, null));
    loaded(fakePlayer(8, undefined));
    expect(view.restore).not.toHaveBeenCalled();
  });

  it('skips sending the saved profile for the selected diagnostic login', () => {
    const skip = vi.fn<(id: number) => boolean>()
      .mockImplementationOnce(() => true)
      .mockImplementation(() => false);
    const { view, loaded } = setup(skip);
    const data = { ...saved };
    loaded(fakePlayer(14, data));
    expect(skip).toHaveBeenCalledWith(14);
    expect(view.restore).not.toHaveBeenCalled();
    loaded(fakePlayer(14, data));
    expect(view.restore).toHaveBeenCalledTimes(1);
  });

  it('logs instead of throwing when the client cannot be reached', () => {
    const { view, log, loaded } = setup();
    view.restore.mockImplementation(() => {
      throw new Error('gone');
    });
    expect(() => loaded(fakePlayer(7, { ...saved }))).not.toThrow();
    expect(log).toHaveBeenCalledWith(expect.stringContaining('gone'));
  });
});

it('migration copies garments once', async () => {
  const migrations = createAppearanceExtension().migrations!;
  const copies = migrations.filter(m => /INSERT INTO character_items/.test(m.sql));
  expect(copies).toHaveLength(1);
  expect(copies[0]?.version).toBe(3);
  expect(new Set(migrations.map(m => m.version)).size).toBe(migrations.length);
  const applied = new Set([1, 2]);
  const execute = vi.fn(async (sql: string, params: unknown[] = []) => {
    if (sql.startsWith('INSERT INTO cyberrp_migrations')) applied.add(params[1] as number);
    return { affectedRows: 1, insertId: 1 };
  });
  const tx: Db = {
    query: async <T>() => [...applied].map(version => ({ version })) as T[],
    execute,
    transaction: async fn => fn(tx),
  };
  expect(await runMigrations(tx, 'appearance', migrations)).toEqual([3]);
  expect(await runMigrations(tx, 'appearance', migrations)).toEqual([]);
  expect(execute.mock.calls.filter(([sql]) => sql.startsWith('INSERT INTO character_items'))).toHaveLength(1);
  expect(copies[0]?.sql.replace(/\s+/g, ' ').trim()).toBe(
    "INSERT INTO character_items (character_id, container, item, quantity, worn) SELECT character_id, 'main', record, 1, equipped FROM character_garments;",
  );
});
