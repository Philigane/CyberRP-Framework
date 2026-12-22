import type { CreationSession, Db } from '@cyberrp/sdk/types';
import { type Mock, vi } from 'vitest';
import { type AppearanceConfig, loadAppearanceConfig } from '../src/config';

const text = (s: string) => ({ fr: s, en: s });

export const config: AppearanceConfig = loadAppearanceConfig({
  options: [
    { category: 'head', slot: 1, name: 'skin_color', group: 'skin', label: text('Skin') },
    { category: 'head', slot: 39, name: 'hairstyle', group: 'hair', label: text('Hair') },
    { category: 'body', slot: 5, name: 'body_tattoo', group: 'tattoos', label: text('Tattoo') },
  ],
  rules: [{ category: 'body', slot: 5, reserved: ['tyger_claws'] }],
  defaults: {
    male: [
      { category: 'head', slot: 1, index: 2 },
      { category: 'head', slot: 39, index: 0 },
    ],
    female: [{ category: 'head', slot: 1, index: 3 }],
  },
  outfits: {
    ncpd: [
      { record: 'Items.Cap', area: 'head' },
      { record: 'Items.Jacket', area: 'outer_chest', image: 'jacket.png' },
      { record: 'Items.Coat', area: 'outer_chest' },
      { record: 'Items.Boots', area: 'feet' },
    ],
    tyger_claws: [{ record: 'Items.Kimono', area: 'outfit' }],
  },
  defaultOutfit: { ncpd: ['Items.Jacket', 'Items.Boots'] },
});

export const skin = { category: 'head', slot: 1, name: 'skin_color', index: 4 } as const;
export const hair = { category: 'head', slot: 39, name: 'hairstyle', index: 1 } as const;
export const tattoo = { category: 'body', slot: 5, name: 'body_tattoo', index: 1 } as const;

/** A creation session as the flow hands it to a step. */
export function makeSession(
  completed: Record<string, unknown> = {
    identity: { sex: 'male' },
    origin: { originId: 'ncpd' },
  },
  playerId = 7,
): CreationSession & {
  complete: Mock<(data: unknown) => void>;
  back: Mock<() => void>;
  updateDraft: Mock<(data: unknown) => void>;
} {
  return {
    playerId,
    stepId: 'appearance',
    locale: 'fr',
    completed,
    complete: vi.fn<(data: unknown) => void>(),
    back: vi.fn<() => void>(),
    updateDraft: vi.fn<(data: unknown) => void>(),
  };
}

export function makeView() {
  return {
    openEditor: vi.fn(),
    closeEditor: vi.fn(),
    openWardrobe: vi.fn(),
    closeWardrobe: vi.fn(),
    restore: vi.fn(),
  };
}

export interface FakeDb extends Db {
  origins: Map<number, string>;
  sexes: Map<number, 'male' | 'female'>;
  appearance: Map<number, { options: string; look: string | null; sex: 'male' | 'female' }>;
  garments: Map<number, Map<string, number>>;
}

/**
 * In-memory stand-in for the tables of these resources. It understands only
 * the statements they issue; anything else throws. A transaction that throws
 * is rolled back, like MySQL does.
 */
export function makeFakeDb(): FakeDb {
  const state = {
    origins: new Map<number, string>(),
    sexes: new Map<number, 'male' | 'female'>(),
    appearance: new Map<number, { options: string; look: string | null; sex: 'male' | 'female' }>(),
    garments: new Map<number, Map<string, number>>(),
  };
  const db: FakeDb = {
    ...state,
    query: async <T>(sql: string, params: unknown[] = []) => {
      const id = params[0] as number;
      if (/^\s*SELECT origin_id FROM character_origins WHERE character_id = \?/.test(sql)) {
        const f = state.origins.get(id);
        return (f === undefined ? [] : [{ origin_id: f }]) as T[];
      }
      if (
        /^\s*SELECT a\.options, a\.look, a\.sex AS appearance_sex,\s*c\.sex AS character_sex\s+FROM character_appearance a/.test(
          sql,
        )
      ) {
        const a = state.appearance.get(id);
        const sex = state.sexes.get(id);
        return (
          a && sex
            ? [
                {
                  options: a.options,
                  look: a.look,
                  appearance_sex: a.sex,
                  character_sex: sex,
                },
              ]
            : []
        ) as T[];
      }
      if (/^\s*SELECT record, equipped FROM character_garments WHERE character_id = \?/.test(sql)) {
        const rows = [...(state.garments.get(id) ?? [])].map(([record, equipped]) => ({
          record,
          equipped,
        }));
        return rows as T[];
      }
      throw new Error(`unexpected query: ${sql}`);
    },
    execute: async (sql, params = []) => {
      const id = params[0] as number;
      if (/^\s*INSERT INTO character_origins \(character_id, origin_id\) VALUES \(\?, \?\)/.test(sql)) {
        state.origins.set(id, params[1] as string);
      } else if (
        /^\s*INSERT INTO character_appearance \(character_id, sex, options, look, updated_at\) VALUES \(\?, \?, \?, \?, NOW\(\)\)/.test(
          sql,
        )
      ) {
        if (state.appearance.has(id)) throw new Error('duplicate primary key');
        state.appearance.set(id, {
          sex: params[1] as 'male' | 'female',
          options: params[2] as string,
          look: params[3] as string | null,
        });
      } else if (
        /^\s*INSERT INTO character_garments \(character_id, record, equipped\) VALUES \(\?, \?, \?\)/.test(
          sql,
        )
      ) {
        const rows = state.garments.get(id) ?? new Map<string, number>();
        if (rows.has(params[1] as string)) throw new Error('duplicate primary key');
        rows.set(params[1] as string, params[2] as number);
        state.garments.set(id, rows);
      } else if (/^\s*UPDATE characters SET sex = \? WHERE id = \?/.test(sql)) {
        state.sexes.set(params[1] as number, params[0] as 'male' | 'female');
      } else {
        throw new Error(`unexpected statement: ${sql}`);
      }
      return { affectedRows: 1, insertId: 0 };
    },
    transaction: async (fn) => {
      const before = {
        origins: new Map(state.origins),
        sexes: new Map(state.sexes),
        appearance: new Map(state.appearance),
        garments: new Map([...state.garments].map(([k, v]) => [k, new Map(v)])),
      };
      try {
        return await fn(db);
      } catch (err) {
        for (const key of ['origins', 'sexes', 'appearance', 'garments'] as const) {
          state[key].clear();
          for (const [k, v] of before[key] as Map<number, never>) state[key].set(k, v);
        }
        throw err;
      }
    },
  };
  return db;
}
