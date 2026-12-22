import { describe, expect, it, vi } from 'vitest';
import { loadOriginConfig } from '../src/config';
import { createOriginExtension, persistOrigin } from '../src/origin-extension';
import { makeFakeDb } from './fake-db';

const config = loadOriginConfig({
  origins: [{ id: 'mox', name: { fr: 'M', en: 'M' }, description: { fr: 'd', en: 'd' } }],
});

describe('origin extension', () => {
  it('is named origin and creates character_origins in migration 1', () => {
    const ext = createOriginExtension({ config, log: vi.fn() });
    expect(ext.name).toBe('origin');
    expect(ext.migrations?.[0]?.version).toBe(1);
    expect(ext.migrations?.[0]?.sql).toMatch(
      /CREATE TABLE IF NOT EXISTS character_origins \(\s*character_id INT PRIMARY KEY,\s*origin_id VARCHAR\(64\) NOT NULL/,
    );
  });

  it('load returns null without a row', async () => {
    const ext = createOriginExtension({ config, log: vi.fn() });
    expect(await ext.load(1, makeFakeDb())).toBeNull();
  });

  it('persist then load returns the id', async () => {
    const db = makeFakeDb();
    const ext = createOriginExtension({ config, log: vi.fn() });
    await persistOrigin(3, { originId: 'mox' }, db);
    expect(await ext.load(3, db)).toBe('mox');
  });

  it('load still returns a removed origin and logs a warning', async () => {
    const db = makeFakeDb();
    const log = vi.fn();
    const ext = createOriginExtension({ config, log });
    await persistOrigin(3, { originId: 'gone' }, db);
    expect(await ext.load(3, db)).toBe('gone');
    expect(log).toHaveBeenCalledTimes(1);
    expect(String(log.mock.calls[0]?.[0])).toContain('gone');
  });

  it('does not warn for a configured origin', async () => {
    const db = makeFakeDb();
    const log = vi.fn();
    await persistOrigin(3, { originId: 'mox' }, db);
    await createOriginExtension({ config, log }).load(3, db);
    expect(log).not.toHaveBeenCalled();
  });

  it('save does nothing', async () => {
    const db = makeFakeDb();
    const spy = vi.spyOn(db, 'execute');
    await createOriginExtension({ config, log: vi.fn() }).save(3, 'mox', db);
    expect(spy).not.toHaveBeenCalled();
    expect(db.rows.size).toBe(0);
  });
});
