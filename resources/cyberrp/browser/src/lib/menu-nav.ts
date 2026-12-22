import {
  type MenuDef,
  type MenuItem,
  type MenuValues,
  menuValues,
} from '../../../shared/ui';

/** What the last event asks the menu to do. */
export type NavOutcome =
  | { selected: string }
  | { closed: true }
  | { changed: string };
export interface NavState {
  /** the root menu first, the open sub-menu last */
  stack: MenuDef[];
  /** the item each parent menu stood on when its sub-menu opened */
  trail: number[];
  index: number;
  values: MenuValues;
  outcome?: NavOutcome;
}
export type NavEvent =
  | { type: 'up' | 'down' | 'left' | 'right' | 'enter' | 'back' }
  | { type: 'focus'; index: number }
  | { type: 'set'; id: string; value: string | number };

const enabled = (item: MenuItem | undefined): item is MenuItem =>
  !!item && !item.disabled;

/** The next enabled item from `from` in `step` direction (wrapping), or `from` when none. */
function move(items: MenuItem[], from: number, step: 1 | -1): number {
  for (let n = 1; n <= items.length; n++) {
    const at =
      (((from + step * n) % items.length) + items.length) % items.length;
    if (enabled(items[at])) return at;
  }
  return from;
}

const first = (items: MenuItem[]): number =>
  Math.max(
    0,
    items.findIndex((i) => !i.disabled),
  );

/** Values of `def` not met yet are added, the ones already changed stay. */
const meet = (values: MenuValues, def: MenuDef): MenuValues => ({
  ...menuValues(def),
  ...values,
});

export function initNav(def: MenuDef): NavState {
  return {
    stack: [def],
    trail: [],
    index: first(def.items),
    values: menuValues(def),
  };
}

function stepValue(
  item: MenuItem,
  current: unknown,
  dir: 1 | -1,
): string | number | boolean | undefined {
  if (item.kind === 'choice') {
    const at = item.options.findIndex((o) => o.value === current);
    const next =
      ((((at < 0 ? 0 : at) + dir) % item.options.length) +
        item.options.length) %
      item.options.length;
    return item.options[next]?.value;
  }
  if (item.kind === 'number') {
    const value = typeof current === 'number' ? current : item.value;
    return Math.min(
      item.max,
      Math.max(item.min, value + dir * (item.step ?? 1)),
    );
  }
  if (item.kind === 'toggle') return !(current ?? item.value);
  return undefined;
}

/** Pure navigation of a menu: arrows, Enter, Backspace, the mouse and typed texts. */
export function navReducer(state: NavState, event: NavEvent): NavState {
  const s: NavState = { ...state, outcome: undefined };
  const menu = s.stack[s.stack.length - 1] as MenuDef;
  const item = menu.items[s.index];
  const change = (
    id: string,
    value: string | number | boolean | undefined,
  ): NavState =>
    value === undefined
      ? s
      : {
          ...s,
          values: { ...s.values, [id]: value },
          outcome: { changed: id },
        };

  switch (event.type) {
    case 'up':
    case 'down':
      return {
        ...s,
        index: move(menu.items, s.index, event.type === 'down' ? 1 : -1),
      };
    case 'focus':
      return enabled(menu.items[event.index])
        ? { ...s, index: event.index }
        : s;
    case 'left':
    case 'right':
      if (
        !enabled(item) ||
        (item.kind !== 'choice' &&
          item.kind !== 'number' &&
          item.kind !== 'toggle')
      )
        return s;
      return change(
        item.id,
        stepValue(item, s.values[item.id], event.type === 'right' ? 1 : -1),
      );
    case 'enter':
      if (!enabled(item)) return s;
      if (item.kind === 'button')
        return { ...s, outcome: { selected: item.id } };
      if (item.kind === 'submenu') {
        return {
          ...s,
          stack: [...s.stack, item.menu],
          trail: [...s.trail, s.index],
          index: first(item.menu.items),
          values: meet(s.values, item.menu),
        };
      }
      if (item.kind === 'toggle' || item.kind === 'choice')
        return change(item.id, stepValue(item, s.values[item.id], 1));
      return s;
    case 'back':
      if (s.stack.length === 1) return { ...s, outcome: { closed: true } };
      return {
        ...s,
        stack: s.stack.slice(0, -1),
        trail: s.trail.slice(0, -1),
        index: s.trail[s.trail.length - 1] ?? 0,
      };
    case 'set': {
      const target = menu.items.find((i) => i.id === event.id);
      if (!enabled(target)) return s;
      if (target.kind === 'text')
        return change(target.id, String(event.value).slice(0, target.max));
      if (target.kind === 'number') {
        const n = Number(event.value);
        return Number.isFinite(n)
          ? change(target.id, Math.min(target.max, Math.max(target.min, n)))
          : s;
      }
      return s;
    }
  }
}
