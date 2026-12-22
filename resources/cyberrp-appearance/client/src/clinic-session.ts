import type {
  EditorPayload,
  EditorSessionDeps,
  OptionViewPayload,
} from './editor-session';
import type { SlotOption } from './game/options-port';
import type { createClinicPuppet } from './game/clinic-puppet';
import { createVisualCatalog } from './game/puppet-catalog';
import { isEyeSlot, regions } from './game/clinic-puppet';
import type { BodySex } from './game/body-sex';

const keyOf = (row: Pick<SlotOption, 'category' | 'slot'>) =>
  row.category + ':' + row.slot;

type Dependencies = Pick<EditorSessionDeps, 'ui' | 'log'> & {
  server: EditorSessionDeps['server'] & { back(): Promise<unknown> };
};
type Row = OptionViewPayload & {
  count: number;
  index: number;
  save: boolean;
};
export function createClinicSession(
  puppet: Pick<
    ReturnType<typeof createClinicPuppet>,
    | 'open'
    | 'close'
    | 'setRegion'
    | 'weights'
    | 'materials'
    | 'changeEyeMaterial'
  >,
  deps: Dependencies,
) {
  let payload: EditorPayload | undefined;
  let generation = 0;
  let ready = false;
  let busy = false;
  let rows: Row[] = [];
  let changed = new Map<string, number>();
  let retained: SlotOption[] = [];
  const activeRows = () => {
    if (!payload) return [];
    const catalog = createVisualCatalog(payload.sex);
    const selected = new Map(rows.map((row) => [row.name, row.index]));
    return rows.filter(
      (row) =>
        !catalog.isSkinToneVariant(row.name) &&
        catalog.variantActive(row.name, selected) &&
        (!catalog.variantParent(row.name) ||
          catalog.distinctVariants(row.name, selected) > 1),
    );
  };
  const push = () => {
    if (payload)
      deps.ui.editorState({
        locale: payload.locale,
        ...(payload.texts ? { texts: payload.texts } : {}),
        ...(payload.defaultLocale ? { defaultLocale: payload.defaultLocale } : {}),
        sex: payload.sex,
        options: activeRows(),
      });
  };
  const saved = (): SlotOption[] => [
    ...retained,
    ...activeRows()
      .filter((row) => row.save)
      .map(({ category, slot, name, index }) => ({
        category,
        slot,
        name,
        index,
      })),
  ];
  function choose(row: Row, index: number) {
    const target = payload && regions(payload.sex)[row.name]?.[index];
    if (row.blockedValues.includes(index)) return;
    if (target) puppet.setRegion(row.name, target);
    else {
      changed.delete(row.name);
      changed.set(row.name, index);
    }
    row.save = true;
    row.index = index;
  }
  function failed(error: unknown) {
    ready = false;
    deps.log('CyberRP: clinic appearance failed', error);
    deps.ui.error({ key: 'appearance.error_reconnect' });
  }
  async function open(next: EditorPayload) {
    const rev = ++generation;
    payload = next;
    ready = busy = false;
    rows = [];
    push();
    try {
      const catalog = createVisualCatalog(next.sex);
      const defaults = next.options.flatMap((view) => {
        const targets = regions(next.sex)[view.name];
        const count = targets?.length ?? catalog.count(view.name);
        const index = Array.from({ length: count }, (_, i) => i).find(
          (i) =>
            !view.blockedValues.includes(i) &&
            (targets
              ? !!targets[i]
              : catalog.resolve(view.name, i, new Map()) !== undefined),
        );
        if (index === undefined) return [];
        const { category, slot, name } = view;
        return [{ category, slot, name, index }];
      });
      const previous = next.draft?.length
        ? next.draft
        : next.completedAppearance
          ? next.start
          : [];
      const restored = new Map(
        defaults.map((option) => [keyOf(option), option]),
      );
      for (const option of previous) {
        const view = next.options.find(
          (row) => keyOf(row) === keyOf(option) && row.name === option.name,
        );
        if (!view || view.blockedValues.includes(option.index)) continue;
        const targets = regions(next.sex)[view.name];
        if (
          targets
            ? !targets[option.index]
            : catalog.resolve(view.name, option.index, new Map()) === undefined
        )
          continue;
        restored.set(keyOf(option), option);
      }
      const resumed = [...restored.values()];
      changed = new Map(resumed.map((o) => [o.name, o.index]));
      const resumedMorphs = new Map<string, string>();
      for (const option of resumed) {
        const allowed = next.options.some(
          (view) =>
            view.name === option.name &&
            view.slot === option.slot &&
            !view.blockedValues.includes(option.index),
        );
        const target = regions(next.sex)[option.name]?.[option.index];
        if (allowed && target) resumedMorphs.set(option.name, target);
      }
      await puppet.open(next.sex, changed, resumedMorphs);
      if (rev !== generation) return;
      const weights = puppet.weights();
      const stored = new Map(
        resumed
          .filter((o) =>
            next.options.some(
              (v) =>
                v.name === o.name &&
                v.slot === o.slot &&
                !v.blockedValues.includes(o.index),
            ),
          )
          .map((o) => [o.name, o]),
      );
      for (const view of next.options) {
        const targets = regions(next.sex)[view.name];
        if (!targets) {
          const count = catalog.count(view.name);
          if (!count || !catalog.family(view.name).size) continue;
          const matched =
            changed.get(view.name) ??
            catalog.match(view.name, puppet.materials(), changed);
          const missing = Array.from({ length: count }, (_, i) => i).filter(
            (i) => catalog.resolve(view.name, i, changed) === undefined,
          );
          const blockedValues = [
            ...new Set([...view.blockedValues, ...missing]),
          ];
          const index =
            matched ??
            Array.from({ length: count }, (_, i) => i).find(
              (i) => !blockedValues.includes(i),
            ) ??
            count;
          if (index >= count || blockedValues.includes(index)) continue;
          rows.push({
            ...view,
            blockedValues,
            count,
            index,
            save: matched !== undefined,
          });
          stored.delete(view.name);
          continue;
        }
        const current = weights.find(
          (w) => w.region === view.name && w.weight > 0.5,
        );
        const baseline = current
          ? Math.max(0, targets.indexOf(current.target))
          : 0;
        const previous = resumed.find((o) => o.name === view.name)?.index;
        const row = {
          ...view,
          count: targets.length,
          index: baseline,
          save: !current || targets.includes(current.target),
        };
        const desired = previous ?? baseline;
        if (row.blockedValues.includes(desired) || desired >= row.count) {
          const allowed = targets.findIndex(
            (_, i) => !row.blockedValues.includes(i),
          );
          if (allowed === -1) continue;
          choose(row, allowed);
        } else if (desired !== baseline) choose(row, desired);
        rows.push(row);
        stored.delete(view.name);
      }
      retained = [...stored.values()].filter(
        (o) => !catalog.variantParent(o.name),
      );
      ready = true;
      const familyRows = activeRows().filter((row) =>
        catalog.isVariantRoot(row.name),
      );
      deps.log(
        'CyberRP clinic: style selectors ' +
          familyRows.map((row) => row.name + '=' + (row.index + 1)).join(', '),
      );
      push();
    } catch (error) {
      if (rev === generation) {
        puppet.close();
        failed(error);
      }
    }
  }
  async function edit(fn: () => void) {
    if (!ready || busy || !payload) return;
    const current = payload;
    const rev = generation;
    const before = new Map(changed);
    const previousRows = rows.map((row) => ({ ...row }));
    busy = true;
    try {
      fn();
      const changedNames = [
        ...new Set([...before.keys(), ...changed.keys()]),
      ].filter((name) => before.get(name) !== changed.get(name));
      const eyeUpdates = rows.filter(
        (row) =>
          isEyeSlot(row.name) &&
          previousRows.find((previous) => keyOf(previous) === keyOf(row))
            ?.index !== row.index,
      );
      const needsAssembly =
        changedNames.some((name) => !isEyeSlot(name)) ||
        eyeUpdates.some(
          (row) =>
            isEyeSlot(row.name) &&
            !puppet.changeEyeMaterial(current.sex, row.name, row.index),
        );
      if (needsAssembly) {
        const targets = new Map<string, string>();
        for (const row of rows) {
          const target = regions(current.sex)[row.name]?.[row.index];
          if (row.save && target) targets.set(row.name, target);
        }
        // Geometry swaps on the running engine entity caused invisible
        // edits and a native crash. Prepare an assembled puppet at the
        // current heading before retiring the one the player sees.
        const visuals = new Map(changed);
        for (const row of eyeUpdates) {
          visuals.set(row.name, row.index);
        }
        await puppet.open(current.sex, visuals, targets);
        if (rev !== generation) return;
      }
      push();
      deps.server.updateDraft(saved());
    } catch (error) {
      if (rev !== generation) return;
      // Geometry that failed to assemble was never shown. Keep its previous
      // selections so they cannot accidentally be saved on the next edit.
      for (const row of rows) {
        if (regions(current.sex)[row.name]) continue;
        const previous = previousRows.find((p) => keyOf(p) === keyOf(row));
        if (previous) Object.assign(row, previous);
      }
      changed = before;
      deps.log('CyberRP: appearance change failed', error);
      push();
      deps.ui.error({ key: 'appearance.error_generic' });
    } finally {
      if (rev === generation) busy = false;
    }
  }
  function close(keepPuppet = false) {
    generation++;
    ready = busy = false;
    rows = [];
    retained = [];
    payload = undefined;
    try {
      if (!keepPuppet) puppet.close();
    } finally {
      deps.ui.hide();
    }
  }
  return {
    open,
    close,
    isOpen: () => payload !== undefined,
    async back() {
      if (!payload) return;
      await deps.server.back();
    },
    dispose: () => {
      if (payload) close();
    },
    retry: () => payload && open(payload),
    change(input: { category: string; slot: number; delta: number }) {
      edit(() => {
        const row = activeRows().find(
          (r) => r.category === input.category && r.slot === input.slot,
        );
        if (!row) return;
        for (let n = 1; n < row.count; n++) {
          const index =
            (row.index + Math.sign(input.delta) * n + row.count) % row.count;
          if (!row.blockedValues.includes(index)) {
            choose(row, index);
            break;
          }
        }
      });
    },
    random() {
      edit(() => {
        for (const row of activeRows()) {
          const values = Array.from({ length: row.count }, (_, i) => i).filter(
            (i) => !row.blockedValues.includes(i),
          );
          choose(row, values[Math.floor(Math.random() * values.length)]!);
        }
      });
    },
    async reset() {
      if (!ready || busy || !payload) return;
      const current = payload;
      const rev = generation + 1;
      await open({ ...current, draft: undefined, completedAppearance: false });
      if (ready && generation === rev) deps.server.updateDraft(saved());
    },
    async setBodySex(sex: BodySex) {
      if (!ready || busy || sex === payload?.sex) return;
      const rev = generation;
      busy = true;
      try {
        const result = await deps.server.setBodySex(sex, saved());
        if (rev === generation && !result.ok)
          deps.ui.error({ key: result.key });
      } finally {
        if (rev === generation) busy = false;
      }
    },
    async validate() {
      if (!ready || busy) return;
      const rev = generation;
      busy = true;
      try {
        const result = await deps.server.submitAppearance({
          options: saved(),
          look: null,
        });
        if (rev === generation && !result.ok)
          deps.ui.error({ key: result.key });
      } finally {
        if (rev === generation) busy = false;
      }
    },
  };
}
