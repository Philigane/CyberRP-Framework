import type {
  CyberRPServerApi,
  CreationSession,
  CreationStepDef,
  Db,
  Locale,
} from '@cyberrp/sdk/types';
import { z } from 'zod';
import type { CyberRPConfig } from '../config/config';
import type { MoneyService } from '../money/service';
import * as charactersRepo from '../repos/characters.repo';
import * as draftsRepo from '../repos/drafts.repo';
import type { StepRegistry } from './step-registry';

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
  getDraft: typeof draftsRepo.getDraft;
  upsertDraft: typeof draftsRepo.upsertDraft;
  deleteDraft: typeof draftsRepo.deleteDraft;
  countCharacters: typeof charactersRepo.countCharacters;
  insertCharacter: typeof charactersRepo.insertCharacter;
};

const realRepos: CreationRepos = {
  getDraft: draftsRepo.getDraft,
  upsertDraft: draftsRepo.upsertDraft,
  deleteDraft: draftsRepo.deleteDraft,
  countCharacters: charactersRepo.countCharacters,
  insertCharacter: charactersRepo.insertCharacter,
};

export interface CreationFlowDeps {
  db: Db;
  config: Pick<CyberRPConfig, 'maxCharacters' | 'defaultSpawn'>;
  starterKit?: CyberRPConfig['inventory']['starterKit'];
  inventory?: Pick<CyberRPServerApi['inventory'], 'seed'>;
  /** opens the personal bank account inside the creation transaction */
  money?: Pick<MoneyService, 'openPersonalTx' | 'adopt'>;
  registry: StepRegistry;
  ui: CreationUi;
  /** called once the character is written (wired to SessionManager.onSelectCharacter) */
  onFinished(mpPlayerId: number, characterId: number): Promise<unknown>;
  getLocale(mpPlayerId: number): Locale;
  repos?: CreationRepos;
  log?: (message: string, error?: unknown) => void;
}

interface FlowState {
  accountId: number;
  stepId: string;
  completed: Record<string, unknown>;
  /** last value pushed by the current step's UI */
  draft: unknown;
  parked: Map<string, unknown>;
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

const isSpawn = (v: unknown): v is { x: number; y: number; z: number; yaw: number } =>
  typeof v === 'object' &&
  v !== null &&
  ['x', 'y', 'z', 'yaw'].every((k) => Number.isFinite((v as Record<string, unknown>)[k]));

export class CreationFlow {
  private readonly states = new Map<number, FlowState>();
  /** sex of each player's game body, as reported by their client */
  private readonly bodySexes = new Map<number, BodySex>();
  private readonly repos: CreationRepos;
  private readonly log: (message: string, error?: unknown) => void;

  constructor(private readonly deps: CreationFlowDeps) {
    this.repos = deps.repos ?? realRepos;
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
    const parked = new Map<string, unknown>();
    let restored = false;
    try {
      if (resume) {
        const row = await this.repos.getDraft(this.deps.db, accountId);
        if (row) {
          completed = await this.validCompleted(steps, row.data?.completed ?? {});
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
            draft = await this.validDraft(target, row.data?.current);
          }
          for (const step of steps) {
            const value = await this.validDraft(step, row.data?.parked?.[step.id]);
            if (value !== undefined) parked.set(step.id, value);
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
      parked.clear();
      restored = false;
    }

    const previous = this.states.get(mpPlayerId);
    if (previous) this.stopStep(previous);
    const state: FlowState = {
      accountId,
      stepId,
      completed,
      draft,
      parked,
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
    let parsed: Awaited<ReturnType<typeof step.schema.safeParse>>;
    try {
      parsed = await step.schema.safeParse(data);
    } catch (err) {
      this.log(`CyberRP: step "${stepId}" could not validate its data`, err);
      this.deps.ui.showError(mpPlayerId, 'creation.failed');
      return ignored;
    }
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
      // The chosen sex may differ from V's body: the appearance step switches
      // the body in the mirror editor (workstream D).
      const body = this.bodySexes.get(mpPlayerId);
      if (body !== sex) {
        this.log(
          `CyberRP: player ${mpPlayerId} chose the sex ${String(sex)}, the body sex is ${body ?? 'unknown'}: the client switches the body`,
        );
      }
    }
    state.completed[stepId] = parsed.data;
    state.parked.delete(stepId);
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
    state.draft = state.parked.get(next.id);
    await this.writeDraft(mpPlayerId, state);
    this.startStep(mpPlayerId, state, state.draft);
    return { ok: true };
  }

  async back(mpPlayerId: number): Promise<void> {
    const state = this.states.get(mpPlayerId);
    if (!state || state.finishing) return;
    const steps = this.deps.registry.ordered();
    const idx = steps.findIndex((s) => s.id === state.stepId);
    const prev = steps[idx - 1];
    if (!prev) return;
    const outgoing = this.currentDraft(state);
    if (outgoing !== undefined) state.parked.set(state.stepId, outgoing);
    this.stopStep(state);
    state.stepId = prev.id;
    // the completed data of that step is offered again as its draft
    state.draft = state.parked.get(prev.id) ?? state.completed[prev.id];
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
      let spawn = this.deps.config.defaultSpawn;
      for (const step of steps) {
        const given = await step.spawn?.(state.completed[step.id]);
        if (given === undefined) continue;
        if (isSpawn(given)) {
          spawn = given;
          break;
        }
        this.log(`CyberRP: creation step "${step.id}" gave an invalid spawn, skipped`);
      }
      const { characterId, account } = await this.deps.db.transaction(async (tx) => {
        const id = await this.repos.insertCharacter(
          tx,
          state.accountId,
          identity.data,
          description.success ? description.data.description : '',
          spawn,
        );
        for (const step of steps) {
          await step.persist?.(id, state.completed[step.id], tx);
        }
        for (const e of this.deps.starterKit ?? []) {
          if (!this.deps.inventory) throw new Error('Starter kit requires inventory');
          const { worn, quality, parts, metadata } = e;
          const result = await this.deps.inventory.seed(id, e.item, e.quantity, {
            ...(worn !== undefined ? { worn } : {}),
            ...(quality !== undefined ? { quality } : {}),
            ...(parts !== undefined ? { parts } : {}),
            ...(metadata !== undefined ? { metadata } : {}),
          }, tx);
          if (!result.ok) this.log('CyberRP: starter kit item ' + e.item + ' refused: ' + result.reason);
        }
        const account = await this.deps.money?.openPersonalTx(tx, id);
        await this.repos.deleteDraft(tx, state.accountId);
        return { characterId: id, account };
      });
      if (account) this.deps.money?.adopt(account);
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

  private payload(s: FlowState): draftsRepo.DraftRow['data'] {
    const parked = Object.fromEntries([...s.parked].filter(([id]) => id !== s.stepId));
    return {
      completed: s.completed,
      current: this.currentDraft(s),
      ...(Object.keys(parked).length ? { parked } : {}),
    };
  }

  private currentDraft(s: FlowState): unknown {
    const step = this.deps.registry.get(s.stepId);
    try {
      return step?.snapshot?.(s.session) ?? s.draft;
    } catch (err) {
      this.log('CyberRP: step snapshot failed', err);
      return s.draft;
    }
  }

  private async validCompleted(
    steps: CreationStepDef[],
    raw: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const out: Record<string, unknown> = {};
    for (const step of steps) {
      if (!(step.id in raw)) continue;
      const r = await step.schema.safeParse(raw[step.id]);
      if (r.success) out[step.id] = r.data;
    }
    return out;
  }

  private async validDraft(
    step: CreationStepDef,
    raw: unknown,
  ): Promise<unknown> {
    if (raw === undefined || raw === null) return undefined;
    if (!step.draftSchema) return raw;
    const r = await step.draftSchema.safeParse(raw);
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
    if (this.deps.registry.ownerOf(step.id) !== 'core') {
      // A third-party step draws its form in its own page. The core page must
      // still learn the step: it hides its form, moves the tabs and lets go
      // of the focus (the core steps send this themselves, with their draft).
      this.deps.ui.showCreation(mpPlayerId, step.id, {
        step: step.id,
        tabs: this.deps.registry
          .ordered()
          .map((s) => ({ id: s.id, title: s.title })),
      });
    }
    try {
      // Plain data only across resources: on a back the draft is the very
      // object kept in `completed`, also reachable through the session, and
      // the runtime (wrapBigInts) takes that shared object for a cycle.
      const plain = draft === undefined ? undefined : (JSON.parse(JSON.stringify(draft)) as unknown);
      step.start(state.session, plain);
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
