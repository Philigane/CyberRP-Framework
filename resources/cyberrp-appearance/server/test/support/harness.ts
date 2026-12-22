import { vi } from 'vitest';
import type { CreationStepDef, Db } from '@cyberrp/sdk/types';
import { z } from 'zod';
import {
  CreationFlow,
  type CreationRepos,
  type CreationUi,
  type DraftRow,
} from './creation-flow';
import { createCoreSteps } from './core-steps';
import { StepRegistry } from './step-registry';

type StagedDb = Db & { ops: (() => void)[] };

export const validIdentity = {
  firstname: 'John',
  lastname: 'Doe',
  birthdate: '2000-05-17',
  sex: 'male' as const,
};

/** In-memory stand-ins: a transaction applies its staged writes only on commit. */
export function makeHarness(
  opts: {
    maxCharacters?: number;
    existingCharacters?: number;
    extraSteps?: CreationStepDef[];
    /** replaces the in-memory db: it must implement its own transactions */
    db?: Db;
  } = {},
) {
  const drafts = new Map<number, DraftRow['data'] & { step: string }>();
  const characters: { accountId: number; description: string }[] = [];
  const upserts: number[] = [];
  const fail = { upsert: false };

  const db: Db = opts.db ?? {
    query: async () => [],
    execute: async () => ({ affectedRows: 0, insertId: 0 }),
    transaction: async (fn) => {
      const tx = { ...db, ops: [] as (() => void)[] } as StagedDb;
      const result = await fn(tx);
      for (const op of tx.ops) op();
      return result;
    },
  };
  const apply = (target: Db, op: () => void) => {
    const staged = (target as Partial<StagedDb>).ops;
    if (staged) staged.push(op);
    else op();
  };

  const repos: CreationRepos = {
    getDraft: async (_db, accountId) => {
      const d = drafts.get(accountId);
      return d
        ? {
            currentStep: d.step,
            data: { completed: d.completed, current: d.current },
            updatedAt: new Date(),
          }
        : undefined;
    },
    upsertDraft: async (_db, accountId, step, data) => {
      if (fail.upsert) throw new Error('db down');
      upserts.push(accountId);
      drafts.set(accountId, { ...structuredClone(data), step });
    },
    deleteDraft: async (target, accountId) => {
      apply(target, () => void drafts.delete(accountId));
    },
    countCharacters: async () => opts.existingCharacters ?? 0,
    insertCharacter: async (tx, accountId, _identity, description) => {
      apply(tx, () => characters.push({ accountId, description }));
      return 101;
    },
  };

  const shown: { id: number; step: string; payload: Record<string, unknown> }[] =
    [];
  const errors: { id: number; key: string; fields?: Record<string, string[]> }[] =
    [];
  const restored: number[] = [];
  const ui: CreationUi = {
    showCreation: (id, step, payload) => shown.push({ id, step, payload }),
    notifyDraftRestored: (id) => restored.push(id),
    showError: (id, key, fields) => errors.push({ id, key, fields }),
  };

  const registry = new StepRegistry();
  let flowRef: CreationFlow | undefined;
  const { identityStep, descriptionStep } = createCoreSteps({
    showCreation: ui.showCreation,
    tabs: () => registry.ordered().map((s) => ({ id: s.id, title: s.title })),
    bodySexOf: (id) => flowRef?.bodySexOf(id),
  });
  registry.register(identityStep as CreationStepDef, 'core');
  registry.register(descriptionStep as CreationStepDef, 'core');
  for (const s of opts.extraSteps ?? []) registry.register(s, 'ext');

  const onFinished = vi.fn(async (_id: number, _characterId: number) => {});
  const log = vi.fn();
  const flow = new CreationFlow({
    db,
    config: {
      maxCharacters: opts.maxCharacters ?? 1,
      defaultSpawn: { x: 1, y: 2, z: 3, yaw: 4 },
    },
    registry,
    ui,
    onFinished,
    getLocale: () => 'en',
    repos,
    log,
  });
  flowRef = flow;
  return {
    db,
    drafts,
    characters,
    upserts,
    fail,
    shown,
    errors,
    restored,
    registry,
    flow,
    onFinished,
    log,
  };
}

/** A step with a custom persist, between identity (10) and description (90). */
export const makeExtraStep = (
  persist?: CreationStepDef['persist'],
  over: Partial<CreationStepDef> = {},
): CreationStepDef => ({
  id: 'extra',
  order: 50,
  title: 'extra.title',
  schema: z.object({ n: z.number() }),
  draftSchema: z.object({ n: z.number() }).partial(),
  start: () => {},
  persist,
  ...over,
});
