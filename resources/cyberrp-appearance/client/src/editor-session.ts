import type { SlotOption } from './game/options-port';
import type { EditorState } from './rpc/ui-contract';
import { applyPendingBodySex } from './game/body-sex';
import type { BodySex } from './game/body-sex';
import { planBodySexChoice } from './game/body-sex-choice';
import { optionsForSex, planOptionReset, type SexScopedOption } from './game/body-sex-options';

export type { OptionsPort, SlotOption } from './game/options-port';

type Category = 'head' | 'body' | 'arms';

export interface OptionViewPayload {
  category: Category;
  slot: number;
  name: string;
  group: string;
  label: Record<string, string>;
  blockedValues: number[];
}
export interface EditorPayload {
  locale: string;
  texts?: Record<string, string> | undefined;
  defaultLocale?: string | undefined;
  /** the sex of the body the server knows */
  sex: BodySex;
  options: OptionViewPayload[];
  start: { category: Category; slot: number; name: string; index: number }[];
  completedAppearance?: boolean | undefined;
  draft?: { category: Category; slot: number; name: string; index: number }[] | undefined;
}

export interface EditorLike {
  open(): Promise<number>;
  confirm(): boolean;
  isOpen(): boolean;
  /** Leaves the editor and any pause menu without confirming; gives up pending opens. */
  leave(): string;
  /** Calls `fn` once the editor is closed (now when it is not open). */
  whenClosed(fn: () => void): void;
  onReady(listener: () => void): void;
}

type Result = { ok: true } | { ok: false; key: string };

export interface EditorSessionDeps {
  editor: EditorLike;
  options: import('./game/options-port').OptionsPort;
  ui: {
    editorState(state: EditorState): void;
    error(input: { key: string }): void;
    hide(): void;
  };
  server: {
    submitAppearance(input: { options: SlotOption[]; look: string[] | null }): Promise<Result>;
    updateDraft(options: SlotOption[]): void;
    /** The sex of the body, once the game accepted the switch. */
    setBodySex(sex: BodySex, options?: SlotOption[]): Promise<Result>;
  };
  /**
   * Workstream D — the body of V. The switch happens here, in the open mirror
   * editor, and the server is told only after the game confirmed it.
   */
  bodySex: {
    /** the sex of the body, as the game sees it */
    current(): BodySex | undefined;
    /** true when the native mirror editor is open */
    editorOpen(): boolean;
    /** false when the game forbids the switch */
    transgenderAllowed(): boolean;
    /** the native switch; it says what it did in its log */
    apply(desired: BodySex): { ok: boolean; after: BodySex | undefined; log: string[] };
    /**
     * Gives V the sex the way the game does it (SetPlayerGender, then V is
     * spawned again in place). It runs before the mirror opens: the respawn
     * replaces the puppet the editor films. True when the body has the sex.
     */
    switchGender(desired: BodySex): Promise<boolean>;
  };
  /** The option table, with the sex of each option and the defaults of each sex. */
  catalog: {
    options: SexScopedOption[];
    defaults: Record<BodySex, { category: string; slot: number; index: number }[]>;
  };
  /** Hides the native editor interface; returns the function that shows it again. */
  hideNativeUi(): () => void;
  wait(ms: number): Promise<void>;
  random(): number;
  log(message: string, error?: unknown): void;
}

export const EDITOR_OPEN_TIMEOUT_MS = 10_000;
const OPTIONS_READY_TIMEOUT_MS = 5000;
const SETTLE_MS = 800;
const RECHECK_MS = 1200;
const APPLY_PASSES = 4;
const APPLY_PASS_MS = 300;
/**
 * Right after a gender switch the editor may read no option for a while
 * (in-game log 2026-11-23: "the head list has 0"): the lists are read again.
 */
const EMPTY_READ_RETRIES = 6;
const EMPTY_READ_WAIT_MS = 1000;
/** How long the mirror waits for the editor to be really closed before V is switched. */
const CLOSE_WAIT_MS = 4000;

const keyOf = (o: { category: string; slot: number }) => `${o.category}:${o.slot}`;

interface Row {
  view: OptionViewPayload;
  index: number;
  count: number;
}

/**
 * The editor logic: drives the native options on behalf of the page and sends
 * the choice to the server. The native editor is the real one (V in the
 * mirror); the page replaces its interface.
 */
export function createEditorSession(deps: EditorSessionDeps) {
  const { editor, options, ui, server, log } = deps;
  let payload: EditorPayload | undefined;
  let rows: Row[] = [];
  /** the sex of the body, as the server knows it (the choice changes it) */
  let sex: BodySex = 'male';
  let initializing: Promise<void> | undefined;
  let initialized = false;
  let showNativeUi: (() => void) | undefined;
  let busy = false;

  const restoreUi = (): void => {
    const show = showNativeUi;
    showNativeUi = undefined;
    try {
      show?.();
    } catch (error) {
      log('CyberRP appearance: showing the native editor interface failed', error);
    }
  };

  /**
   * The native interface comes back once the editor is closed, never over an
   * open one (a confirm still committing, a leave not done yet).
   */
  const restoreUiWhenClosed = (): void => {
    const show = showNativeUi;
    showNativeUi = undefined;
    if (!show) return;
    const run = (): void => {
      try {
        show();
      } catch (error) {
        log('CyberRP appearance: showing the native editor interface failed', error);
      }
    };
    try {
      editor.whenClosed(run);
    } catch (error) {
      log('CyberRP appearance: waiting for the editor to close failed', error);
    }
  };

  const state = (): EditorState => ({
    locale: payload?.locale ?? 'en',
    ...(payload?.texts ? { texts: payload.texts } : {}),
    ...(payload?.defaultLocale ? { defaultLocale: payload.defaultLocale } : {}),
    sex,
    options: rows.map((row) => ({ ...row.view, index: row.index, count: row.count })),
  });
  const push = (): void => ui.editorState(state());
  const saved = (): SlotOption[] =>
    rows.map((row) => ({
      category: row.view.category,
      slot: row.view.slot,
      name: row.view.name,
      index: row.index,
    }));
  const draft = (): void => server.updateDraft(saved());

  const setValue = (row: Row, index: number): void => {
    options.set(row.view.category, row.view.slot, index);
    row.index = index;
  };

  /** Bumped by every open, close and dispose: a stale initialization stops at its next check. */
  let gen = 0;

  async function waitReady(g: number): Promise<void> {
    let waited = 0;
    while (g === gen && !options.isReady() && waited < OPTIONS_READY_TIMEOUT_MS) {
      await deps.wait(200);
      waited += 200;
    }
  }

  async function applyPasses(list: SlotOption[], g: number): Promise<void> {
    for (let pass = 1; pass <= APPLY_PASSES && g === gen; pass++) {
      const { applied } = options.apply(list);
      if (applied === 0) break;
      await deps.wait(APPLY_PASS_MS);
    }
  }

  const differs = (list: SlotOption[]): boolean => {
    const now = new Map(options.read().map((o) => [keyOf(o), o.index]));
    return list.some((o) => now.get(keyOf(o)) !== o.index);
  };

  async function initialize(g: number): Promise<void> {
    const current = payload;
    if (!current || g !== gen) return;
    // Hidden by `open` already; hidden here when the editor was reached another way.
    showNativeUi ??= deps.hideNativeUi();
    await waitReady(g);
    await deps.wait(SETTLE_MS);
    if (g !== gen) return;

    // The draft (what the player chose before a disconnection) wins over the start.
    const wanted = new Map<string, SlotOption>();
    for (const o of current.start) wanted.set(keyOf(o), o);
    for (const o of current.draft ?? []) wanted.set(keyOf(o), o);
    const toApply = [...wanted.values()];
    await applyPasses(toApply, g);
    // The game may re-initialize its options after the puppet is ready: read again at 2 s.
    await deps.wait(RECHECK_MS);
    if (g !== gen) return;
    if (differs(toApply)) {
      log('CyberRP appearance: the options changed under the editor, applying them again');
      await applyPasses(toApply, g);
      if (g !== gen) return;
    }

    let next = readRows(current, false);
    for (let attempt = 1; next.length === 0 && attempt <= EMPTY_READ_RETRIES && g === gen; attempt++) {
      log(`CyberRP appearance: the editor reads no option yet (try ${attempt}/${EMPTY_READ_RETRIES}), reading again`);
      await deps.wait(EMPTY_READ_WAIT_MS);
      if (g !== gen) return;
      await applyPasses(toApply, g);
      next = readRows(current, false);
    }
    if (g !== gen) return;
    if (next.length === 0) next = readRows(current, true);
    rows = next;
    initialized = true;
    push();
  }

  /** The rows the editor can show now; `report` logs the options left out. */
  function readRows(current: EditorPayload, report: boolean): Row[] {
    const live = new Map(options.read().map((o) => [keyOf(o), o]));
    const next: Row[] = [];
    for (const view of current.options) {
      const found = live.get(keyOf(view));
      const count = options.count(view.category, view.slot);
      if (!found || count === undefined) {
        if (!report) continue;
        const why = !found ? 'not read (absent, no selection or no name)' : 'no value count';
        const held = options.inspect?.(view.category, view.slot);
        log(
          `CyberRP appearance: option ${keyOf(view)} (${view.name}) left out: ${why}` +
            (held ? `; the game holds ${held}` : ''),
        );
        continue;
      }
      next.push({ view, index: found.index, count });
    }
    return next;
  }

  const ensureInitialized = (): Promise<void> => {
    const g = gen;
    initializing ??= initialize(g).catch((error) => {
      if (g !== gen) return;
      initializing = undefined;
      log('CyberRP appearance: editor initialization failed', error);
      ui.error({ key: 'appearance.error_reconnect' });
    });
    return initializing;
  };

  editor.onReady(() => {
    // The sex of the body can only be switched while the editor is open:
    // it is applied before the options are read, so the lists are the ones
    // of the new sex.
    applyPendingBodySex((message) => log(message));
    if (payload) void ensureInitialized();
  });

  const allowed = (row: Row): number[] => {
    const out: number[] = [];
    for (let i = 0; i < row.count; i++) if (!row.view.blockedValues.includes(i)) out.push(i);
    return out;
  };

  /**
   * Workstream D — the options of the body when the sex changes.
   *
   * The options of the other sex do not exist any more: they are reset to the
   * default of the new sex when the table has one, otherwise the game drops
   * them. The shared options keep the value the player chose.
   */
  const resetOptionsForSex = (newSex: BodySex): void => {
    const chosen = rows.map((row) => ({
      category: row.view.category,
      slot: row.view.slot,
      name: row.view.name,
      index: row.index,
    }));
    const plan = planOptionReset(
      chosen,
      deps.catalog.options,
      deps.catalog.defaults[newSex],
      newSex,
    );
    for (const item of plan.reset) {
      if (item.to === null) continue; // the game does not have that slot any more
      const row = rows.find((r) => keyOf(r.view) === keyOf(item.option));
      if (!row || row.count <= item.to) continue;
      setValue(row, item.to);
    }
    // The list of the editor is the one of the new sex.
    const live = new Map(options.read().map((o) => [keyOf(o), o]));
    const blocked = new Map((payload?.options ?? []).map((o) => [keyOf(o), o.blockedValues]));
    const next: Row[] = [];
    for (const def of optionsForSex(deps.catalog.options, newSex)) {
      const category = def.category as Category;
      const count = options.count(category, def.slot);
      if (count === undefined) continue;
      const view = payload?.options.find((o) => keyOf(o) === keyOf(def));
      const found = live.get(keyOf(def));
      next.push({
        view: {
          category,
          slot: def.slot,
          name: def.name,
          group: def.group ?? view?.group ?? 'body',
          label: def.label ?? view?.label ?? { fr: def.name, en: def.name },
          blockedValues: blocked.get(keyOf(def)) ?? [],
        },
        index: found?.index ?? 0,
        count,
      });
    }
    rows = next;
  };

  return {
    async open(next: EditorPayload): Promise<void> {
      const g = ++gen;
      payload = next;
      sex = next.sex;
      // The sex chosen at the identity step may differ from V's body: V is
      // switched before the mirror opens, so the editor films the new body
      // and reads the options of the new sex.
      const body = deps.bodySex.current();
      if (body !== next.sex && editor.isOpen()) {
        // The switch respawns V: the editor must be gone first, or the new
        // editor opens on a half-closed one and reads no option.
        log('CyberRP appearance: body sex — the mirror is closed before V is switched');
        restoreUi();
        try {
          if (!editor.confirm()) editor.leave();
        } catch (error) {
          log('CyberRP appearance: closing the editor before the switch failed', error);
        }
        for (let waited = 0; editor.isOpen() && waited < CLOSE_WAIT_MS; waited += 200) {
          await deps.wait(200);
        }
        await deps.wait(SETTLE_MS);
        if (g !== gen) return;
      }
      if (body !== next.sex) {
        log(`CyberRP appearance: body sex — the identity chose ${next.sex}, the body is ${body ?? 'unknown'}: V is switched before the mirror opens`);
        let switched = false;
        try {
          switched = await deps.bodySex.switchGender(next.sex);
        } catch (error) {
          log('CyberRP appearance: body sex — the switch failed', error);
        }
        if (g !== gen) return;
        if (!switched) log(`CyberRP appearance: body sex — V could not be switched to ${next.sex}, the mirror opens anyway`);
      }
      initialized = false;
      initializing = undefined;
      rows = [];
      // Before the open: the native menu can show before the puppet is ready.
      restoreUi();
      showNativeUi = deps.hideNativeUi();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<'timeout'>((resolve) => {
        timer = setTimeout(() => resolve('timeout'), EDITOR_OPEN_TIMEOUT_MS);
      });
      try {
        const opened = Promise.resolve()
          .then(() => editor.open())
          .then(() => 'opened' as const);
        const outcome = await Promise.race([opened, timeout]);
        if (g !== gen) return;
        if (outcome === 'timeout') {
          ui.error({ key: 'appearance.error_editor_timeout' });
          return;
        }
      } catch (error) {
        if (g !== gen) return;
        log('CyberRP appearance: opening the editor failed', error);
        ui.error({ key: 'appearance.error_reconnect' });
        return;
      } finally {
        if (timer !== undefined) clearTimeout(timer);
      }
      await ensureInitialized();
    },

    /** Retry button: opens again with the same payload. */
    async retry(): Promise<void> {
      if (payload) await this.open(payload);
    },

    change(input: { category: Category; slot: number; delta: number }): void {
      const row = rows.find((r) => keyOf(r.view) === keyOf(input));
      if (!row || row.count <= 1) return;
      const step = input.delta < 0 ? -1 : 1;
      for (let k = 1; k < row.count; k++) {
        const candidate = (((row.index + step * k) % row.count) + row.count) % row.count;
        if (row.view.blockedValues.includes(candidate)) continue;
        setValue(row, candidate);
        push();
        draft();
        return;
      }
    },

    random(): void {
      for (const row of rows) {
        const values = allowed(row);
        if (values.length === 0) continue;
        const pick = values[Math.floor(deps.random() * values.length)]!;
        if (pick !== row.index) setValue(row, pick);
      }
      push();
      draft();
    },

    reset(): void {
      const start = new Map((payload?.start ?? []).map((o) => [keyOf(o), o.index]));
      for (const row of rows) {
        const index = start.get(keyOf(row.view));
        if (index !== undefined && index !== row.index) setValue(row, index);
      }
      push();
      draft();
    },

    /**
     * Workstream D — the player asks for another sex, at the beginning of the
     * appearance step.
     *
     * The switch happens in the open mirror editor: the game forbids it when
     * transgender is not allowed, and it would wipe the character when the
     * editor is closed. The server is told only after the game confirmed the
     * new sex; the options of the other sex are reset then.
     */
    async setBodySex(desired: BodySex): Promise<void> {
      if (busy) return;
      const plan = planBodySexChoice({
        current: deps.bodySex.current(),
        desired,
        editorOpen: deps.bodySex.editorOpen(),
        transgenderAllowed: deps.bodySex.transgenderAllowed(),
      });
      if (plan.action === 'refuse_editor_closed') {
        ui.error({ key: 'appearance.error_sex_editor_closed' });
        return;
      }
      if (plan.action === 'refuse_transgender') {
        ui.error({ key: 'appearance.error_sex_forbidden' });
        return;
      }
      if (plan.action === 'switch') {
        // The server keeps the new body sex and sends the step again with the
        // options of that sex; `open` closes the mirror, switches V like at
        // the identity step (sound muted) and opens the mirror on the new body.
        log(`CyberRP appearance: body sex — the mirror asks for ${desired}, the server sends the step again`);
        const result = await deps.server.setBodySex(desired);
        if (!result.ok) ui.error({ key: result.key });
        return;
      }
      // The server is told only after the game accepted the new sex.
      const result = await deps.server.setBodySex(desired);
      if (!result.ok) {
        ui.error({ key: result.key });
        return;
      }
      sex = desired;
      resetOptionsForSex(desired);
      push();
      draft();
    },

    async validate(): Promise<void> {
      if (busy) return;
      busy = true;
      try {
        // `look` is null: the look read before the confirmation is stale, so
        // the server keeps none and the next restore runs the editor pass.
        const result = await server.submitAppearance({ options: saved(), look: null });
        if (!result.ok) {
          ui.error({ key: result.key });
          return;
        }
        // Still open: the widgets are set back to what they were and the game
        // closes its menus itself. Our page is over the game meanwhile.
        restoreUi();
        editor.confirm();
        restoreUiWhenClosed();
      } catch (error) {
        log('CyberRP appearance: submitting the appearance failed', error);
        ui.error({ key: 'appearance.error_reconnect' });
      } finally {
        busy = false;
      }
    },

    /** The server closes the editor (step done, kick, disconnection). */
    close(): void {
      gen++;
      // The native editor has no cancel: it is confirmed to leave it. Without
      // its menu (puppet never ready) confirm cannot close it: it is left by
      // force, so the control and a clear screen always come back.
      restoreUi();
      try {
        const confirmed = editor.isOpen() && editor.confirm();
        if (!confirmed) {
          const left = editor.leave();
          if (left !== 'nothing to leave') log(`CyberRP appearance: editor left by force: ${left}`);
        }
      } catch (error) {
        log('CyberRP appearance: closing the editor failed', error);
      }
      restoreUiWhenClosed();
      payload = undefined;
      rows = [];
      initialized = false;
      initializing = undefined;
      ui.hide();
    },

    dispose(): void {
      gen++;
      restoreUiWhenClosed();
      payload = undefined;
    },
  };
}

export type EditorSession = ReturnType<typeof createEditorSession>;
