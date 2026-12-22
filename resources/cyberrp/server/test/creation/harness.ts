import { vi } from 'vitest';
import type { CreationStepDef, Db } from '@cyberrp/sdk/types';
import { z } from 'zod';
import {
  CreationFlow,
  type CreationFlowDeps,
  type CreationRepos,
  type CreationUi,
} from '../../src/creation/creation-flow';
import { createCoreSteps } from '../../src/creation/core-steps';
import { StepRegistry } from '../../src/creation/step-registry';
import type { DraftRow } from '../../src/repos/drafts.repo';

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
    starterKit?: CreationFlowDeps['starterKit'];
    inventory?: CreationFlowDeps['inventory'];
    money?: CreationFlowDeps['money'];
    maxCharacters?: number;
    existingCharacters?: number;
    extraSteps?: CreationStepDef[];
  } = {},
) {
  const drafts = new Map<number, DraftRow['data'] & { step: string }>();
  const characters: { accountId: number; description: string }[] = [];
  const upserts: number[] = [];
  const spawns: unknown[] = [];
  const fail = { upsert: false };

  const db: Db = {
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
            data: { completed: d.completed, current: d.current, parked: d.parked },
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
    insertCharacter: async (tx, accountId, _identity, description, spawn) => {
      apply(tx, () => spawns.push(spawn));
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
    ...(opts.starterKit ? { starterKit: opts.starterKit } : {}),
    ...(opts.inventory ? { inventory: opts.inventory } : {}),
    ...(opts.money ? { money: opts.money } : {}),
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
    spawns,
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
