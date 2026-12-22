import type {
  CreationSession,
  CreationStepDef,
  Db,
  Locale,
} from '@cyberrp/sdk/types';
import { z } from 'zod';
import type { StepRegistry } from './step-registry';

// Copy of resources/cyberrp/server/src/creation/creation-flow.ts, kept for the
// integration test only: the repos are injected, so the real ones are dropped.
export type DraftRow = {
  currentStep: string;
  data: { completed: Record<string, unknown>; current?: unknown };
  updatedAt: Date;
};
export interface Spawn { x: number; y: number; z: number; yaw: number }

/** Client-facing side of the creation flow (wired to RPC in a later task). */
export interface CreationUi {
  showCreation(
    mpPlayerId: number,
    stepId: string,
    payload: Record<string, unknown>,
  ): void;
  /** the player resumed an unfinished character (show `creation.draft_restored`) */
  notifyDraftRestored(mpPlayerId: number): void;
  /** `errorKey` is an i18n key; `fieldErrors` are Zod errors flattened by field */
  showError(
    mpPlayerId: number,
    errorKey: string,
    fieldErrors?: Record<string, string[]>,
  ): void;
}

export type CreationRepos = {
  getDraft(db: Db, accountId: number): Promise<DraftRow | undefined>;
  upsertDraft(db: Db, accountId: number, step: string, data: DraftRow['data']): Promise<void>;
  deleteDraft(db: Db, accountId: number): Promise<void>;
  countCharacters(db: Db, accountId: number): Promise<number>;
  insertCharacter(
    tx: Db,
    accountId: number,
    identity: { firstname: string; lastname: string; birthdate: string; sex: 'male' | 'female' },
    description: string,
    spawn: Spawn,
  ): Promise<number>;
};

export interface CreationFlowDeps {
  db: Db;
  config: { maxCharacters: number; defaultSpawn: Spawn };
  registry: StepRegistry;
  ui: CreationUi;
  /** called once the character is written (wired to SessionManager.onSelectCharacter) */
  onFinished(mpPlayerId: number, characterId: number): Promise<unknown>;
  getLocale(mpPlayerId: number): Locale;
  repos: CreationRepos;
  log?: (message: string, error?: unknown) => void;
}

interface FlowState {
  accountId: number;
  stepId: string;
  completed: Record<string, unknown>;
  /** last value pushed by the current step's UI */
  draft: unknown;
  lastWritten?: string;
  /** finish in progress: inputs are ignored and the draft is not written */
  finishing: boolean;
  /** last draft write, awaited before finishing */
  pending: Promise<void>;
  session: CreationSession;
}

/** `errors`: first message per invalid field (empty when the input was ignored) */
export type CompleteResult =
  | { ok: true }
  | { ok: false; errors: Record<string, string> };

export interface CreationStateView {
  accountId: number;
  stepId: string;
  completed: Readonly<Record<string, unknown>>;
}

const byKey = ([a]: [string, unknown], [b]: [string, unknown]) =>
  a < b ? -1 : a > b ? 1 : 0;

/** stable JSON: object keys sorted so equal content compares equal */
function stableJson(value: unknown): string {
  return (
    JSON.stringify(value, (_k, v: unknown) =>
      v && typeof v === 'object' && !Array.isArray(v)
        ? Object.fromEntries(
            Object.entries(v as Record<string, unknown>).sort(byKey),
          )
        : v,
    ) ?? 'null'
  );
}

const identityShape = z.object({
  firstname: z.string(),
  lastname: z.string(),
  birthdate: z.string(),
  sex: z.enum(['male', 'female']),
});
const descriptionShape = z.object({ description: z.string() });

export type BodySex = 'male' | 'female';

export class CreationFlow {
  private readonly states = new Map<number, FlowState>();
  /** sex of each player's game body, as reported by their client */
  private readonly bodySexes = new Map<number, BodySex>();
  private readonly repos: CreationRepos;
  private readonly log: (message: string, error?: unknown) => void;

  constructor(private readonly deps: CreationFlowDeps) {
    this.repos = deps.repos;
    this.log = deps.log ?? ((m, e) => console.error(m, e));
  }

  stateOf(mpPlayerId: number): CreationStateView | undefined {
    const s = this.states.get(mpPlayerId);
    return (
      s && { accountId: s.accountId, stepId: s.stepId, completed: s.completed }
    );
  }

  bodySexOf(mpPlayerId: number): BodySex | undefined {
    return this.bodySexes.get(mpPlayerId);
  }

  /**
   * The client read the sex of V's body: the Identity step is locked to it.
   * The step is shown again so the page learns it.
   */
  setBodySex(mpPlayerId: number, sex: BodySex): void {
    const changed = this.bodySexes.get(mpPlayerId) !== sex;
    this.bodySexes.set(mpPlayerId, sex);
    if (!changed) return; // the client reports on every show: do not loop
    const state = this.states.get(mpPlayerId);
    if (state && !state.finishing && state.stepId === 'identity') {
      this.startStep(mpPlayerId, state, state.draft);
    }
  }

  /** ids of the players currently creating a character */
  activePlayers(): number[] {
    return [...this.states.keys()];
  }

  async begin(
    mpPlayerId: number,
    accountId: number,
    opts: { resume?: boolean } = {},
  ): Promise<void> {
    const resume = opts.resume ?? true;
    const steps = this.deps.registry.ordered();
    const first = steps[0];
    if (!first) {
      this.log('CyberRP: no creation step registered');
      this.deps.ui.showError(mpPlayerId, 'creation.failed');
      return;
    }
    let completed: Record<string, unknown> = {};
    let stepId = first.id;
    let draft: unknown;
    let restored = false;
    try {
      if (resume) {
        const row = await this.repos.getDraft(this.deps.db, accountId);
        if (row) {
          completed = this.validCompleted(steps, row.data?.completed ?? {});
          const firstOpen =
            steps.find((s) => !(s.id in completed)) ?? steps[steps.length - 1]!;
          const saved = steps.find((s) => s.id === row.currentStep);
          // never skip over a step whose data is missing or no longer valid
          const target =
            saved && steps.indexOf(saved) <= steps.indexOf(firstOpen)
              ? saved
              : firstOpen;
          stepId = target.id;
          if (target.id === row.currentStep) {
            draft = this.validDraft(target, row.data?.current);
          }
          restored = Object.keys(completed).length > 0 || draft !== undefined;
        }
      } else {
        await this.repos.deleteDraft(this.deps.db, accountId);
      }
    } catch (err) {
      this.log('CyberRP: could not load the creation draft', err);
      completed = {};
      stepId = first.id;
      draft = undefined;
      restored = false;
    }

    const previous = this.states.get(mpPlayerId);
    if (previous) this.stopStep(previous);
    const state: FlowState = {
      accountId,
      stepId,
      completed,
      draft,
      finishing: false,
      pending: Promise.resolve(),
      session: undefined as unknown as CreationSession,
    };
    state.session = this.makeSession(mpPlayerId, state);
    this.states.set(mpPlayerId, state);
    state.lastWritten = stableJson(this.payload(state));
    this.startStep(mpPlayerId, state, draft);
    if (restored) this.deps.ui.notifyDraftRestored(mpPlayerId);
  }

  async complete(
    mpPlayerId: number,
    stepId: string,
    data: unknown,
  ): Promise<CompleteResult> {
    const ignored: CompleteResult = { ok: false, errors: {} };
    const state = this.states.get(mpPlayerId);
    if (!state || state.finishing || state.stepId !== stepId) return ignored;
    const step = this.deps.registry.get(stepId);
    if (!step) return ignored;
    const parsed = step.schema.safeParse(data);
    if (!parsed.success) {
      const fieldErrors = z.flattenError(parsed.error).fieldErrors as Record<
        string,
        string[] | undefined
      >;
      this.deps.ui.showError(
        mpPlayerId,
        'creation.invalid',
        fieldErrors as Record<string, string[]>,
      );
      const errors: Record<string, string> = {};
      for (const [field, messages] of Object.entries(fieldErrors)) {
        if (messages?.[0]) errors[field] = messages[0];
      }
      return { ok: false, errors };
    }
    if (stepId === 'identity') {
      const sex = (parsed.data as { sex?: unknown } | undefined)?.sex;
      const body = this.bodySexes.get(mpPlayerId);
      if (body && sex !== body) {
        const key = 'creation.error_sex_body';
        this.deps.ui.showError(mpPlayerId, key, { sex: [key] });
        return { ok: false, errors: { sex: key } };
      }
      if (!body) {
        this.log(
          `CyberRP: body sex of player ${mpPlayerId} unknown, the chosen sex is accepted unchecked`,
        );
      }
    }
    state.completed[stepId] = parsed.data;
    state.draft = undefined;
    const steps = this.deps.registry.ordered();
    const next = steps[steps.findIndex((s) => s.id === stepId) + 1];
    if (!next) {
      // last step: completing it finishes the creation
      await this.finish(mpPlayerId);
      return { ok: true };
    }
    this.stopStep(state, step);
    state.stepId = next.id;
    await this.writeDraft(mpPlayerId, state);
    this.startStep(mpPlayerId, state, undefined);
    return { ok: true };
  }

  async back(mpPlayerId: number): Promise<void> {
    const state = this.states.get(mpPlayerId);
    if (!state || state.finishing) return;
    const steps = this.deps.registry.ordered();
    const idx = steps.findIndex((s) => s.id === state.stepId);
    const prev = steps[idx - 1];
    if (!prev) return;
    this.stopStep(state);
    state.stepId = prev.id;
    // the completed data of that step is offered again as its draft
    state.draft = state.completed[prev.id];
    await this.writeDraft(mpPlayerId, state);
    this.startStep(mpPlayerId, state, state.draft);
  }

  updateDraft(mpPlayerId: number, stepId: string, data: unknown): void {
    const state = this.states.get(mpPlayerId);
    if (!state || state.finishing || state.stepId !== stepId) return;
    state.draft = data;
  }

  async finish(mpPlayerId: number): Promise<void> {
    const state = this.states.get(mpPlayerId);
    if (!state || state.finishing) return;
    state.finishing = true;
    try {
      await state.pending;
      const steps = this.deps.registry.ordered();
      const identity = identityShape.safeParse(state.completed['identity']);
      if (!identity.success || steps.some((s) => !(s.id in state.completed))) {
        this.deps.ui.showError(mpPlayerId, 'creation.invalid');
        return;
      }
      const count = await this.repos.countCharacters(
        this.deps.db,
        state.accountId,
      );
      if (count >= this.deps.config.maxCharacters) {
        this.deps.ui.showError(mpPlayerId, 'creation.failed');
        return;
      }
      const description = descriptionShape.safeParse(
        state.completed['description'],
      );
      const characterId = await this.deps.db.transaction(async (tx) => {
        const id = await this.repos.insertCharacter(
          tx,
          state.accountId,
          identity.data,
          description.success ? description.data.description : '',
          this.deps.config.defaultSpawn,
        );
        for (const step of steps) {
          await step.persist?.(id, state.completed[step.id], tx);
        }
        await this.repos.deleteDraft(tx, state.accountId);
        return id;
      });
      if (this.states.get(mpPlayerId) !== state) return; // player left meanwhile
      try {
        await this.deps.onFinished(mpPlayerId, characterId);
      } catch (err) {
        this.log('CyberRP: selecting the new character failed', err);
      }
      if (this.states.get(mpPlayerId) === state) {
        this.states.delete(mpPlayerId);
        this.stopStep(state);
      }
    } catch (err) {
      this.log('CyberRP: character creation failed', err);
      this.deps.ui.showError(mpPlayerId, 'creation.failed');
    } finally {
      state.finishing = false;
    }
  }

  /** Back to the character list: keep the draft, release the state. */
  async cancel(mpPlayerId: number): Promise<void> {
    await this.release(mpPlayerId);
  }

  async onDisconnect(mpPlayerId: number): Promise<void> {
    this.bodySexes.delete(mpPlayerId);
    await this.release(mpPlayerId);
  }

  /** Resource stop: write every draft. Never throws. */
  async flushAll(): Promise<void> {
    await Promise.all(
      [...this.states.keys()].map((id) => this.writeDraft(id)),
    );
  }

  /** Writes the draft of one player if its content changed. Never throws. */
  writeDraft(mpPlayerId: number, known?: FlowState): Promise<void> {
    const s = known ?? this.states.get(mpPlayerId);
    if (!s || s.finishing) return Promise.resolve();
    const run = s.pending.then(async () => {
      try {
        const payload = this.payload(s);
        const json = stableJson(payload);
        if (json === s.lastWritten) return;
        await this.repos.upsertDraft(
          this.deps.db,
          s.accountId,
          s.stepId,
          payload,
        );
        s.lastWritten = json;
      } catch (err) {
        this.log('CyberRP: could not write the creation draft', err);
      }
    });
    s.pending = run;
    return run;
  }

  private async release(mpPlayerId: number): Promise<void> {
    const state = this.states.get(mpPlayerId);
    if (!state) return;
    try {
      await this.writeDraft(mpPlayerId, state);
    } finally {
      if (this.states.get(mpPlayerId) === state) {
        this.states.delete(mpPlayerId);
      }
      this.stopStep(state);
    }
  }

  private payload(s: FlowState): DraftRow['data'] {
    const step = this.deps.registry.get(s.stepId);
    let current: unknown;
    try {
      current = step?.snapshot?.(s.session) ?? s.draft;
    } catch (err) {
      this.log('CyberRP: step snapshot failed', err);
      current = s.draft;
    }
    return { completed: s.completed, current };
  }

  private validCompleted(
    steps: CreationStepDef[],
    raw: Record<string, unknown>,
  ): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const step of steps) {
      if (!(step.id in raw)) continue;
      const r = step.schema.safeParse(raw[step.id]);
      if (r.success) out[step.id] = r.data;
    }
    return out;
  }

  private validDraft(step: CreationStepDef, raw: unknown): unknown {
    if (raw === undefined || raw === null) return undefined;
    if (!step.draftSchema) return raw;
    const r = step.draftSchema.safeParse(raw);
    return r.success ? r.data : undefined;
  }

  private makeSession(mpPlayerId: number, state: FlowState): CreationSession {
    const getLocale = this.deps.getLocale;
    return {
      playerId: mpPlayerId,
      get stepId() {
        return state.stepId;
      },
      get locale() {
        return getLocale(mpPlayerId);
      },
      get completed() {
        return state.completed;
      },
      complete: (data) => void this.complete(mpPlayerId, state.stepId, data),
      back: () => void this.back(mpPlayerId),
      updateDraft: (data) => this.updateDraft(mpPlayerId, state.stepId, data),
    };
  }

  private startStep(
    mpPlayerId: number,
    state: FlowState,
    draft: unknown,
  ): void {
    const step = this.deps.registry.get(state.stepId);
    if (!step) return;
    try {
      step.start(state.session, draft);
    } catch (err) {
      this.log(`CyberRP: creation step "${step.id}" failed to start`, err);
      this.deps.ui.showError(mpPlayerId, 'creation.failed');
    }
  }

  private stopStep(state: FlowState, step?: CreationStepDef): void {
    const s = step ?? this.deps.registry.get(state.stepId);
    try {
      s?.stop?.(state.session);
    } catch (err) {
      this.log(`CyberRP: creation step "${s?.id}" failed to stop`, err);
    }
  }
}
