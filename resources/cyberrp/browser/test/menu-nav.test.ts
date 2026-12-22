import { describe, expect, it } from 'vitest';
import type { MenuDef } from '../../shared/ui';
import {
  initNav,
  type NavEvent,
  type NavState,
  navReducer,
} from '../src/lib/menu-nav';

const sub: MenuDef = {
  title: 'Sous',
  items: [
    { kind: 'button', id: 'inner', label: 'Dedans' },
    { kind: 'text', id: 'name', label: 'Nom', max: 4, value: '' },
  ],
};
const def: MenuDef = {
  title: 'Menu',
  items: [
    { kind: 'button', id: 'a', label: 'A' },
    { kind: 'button', id: 'off', label: 'Off', disabled: true },
    {
      kind: 'choice',
      id: 'color',
      label: 'Couleur',
      value: 'red',
      options: [
        { value: 'red', label: 'Rouge' },
        { value: 'blue', label: 'Bleu' },
      ],
    },
    {
      kind: 'number',
      id: 'qty',
      label: 'Quantité',
      min: 1,
      max: 10,
      step: 4,
      value: 5,
    },
    { kind: 'toggle', id: 'on', label: 'Actif', value: false },
    { kind: 'submenu', id: 'more', label: 'Plus', menu: sub },
  ],
};
const run = (state: NavState, ...events: NavEvent[]) =>
  events.reduce(navReducer, state);
const ev = (
  type: 'up' | 'down' | 'left' | 'right' | 'enter' | 'back',
): NavEvent => ({ type });

describe('menu navigation', () => {
  it('starts on the first enabled item with the values of the menu', () => {
    const s = initNav(def);
    expect(s.index).toBe(0);
    expect(s.values).toEqual({ color: 'red', qty: 5, on: false });
  });
  it('down skips disabled items and wraps; up goes back', () => {
    expect(run(initNav(def), ev('down')).index).toBe(2);
    expect(run(initNav(def), ev('up')).index).toBe(5);
    expect(run(initNav(def), ev('down'), ev('up')).index).toBe(0);
  });
  it('left/right cycle a choice', () => {
    const s = run(initNav(def), ev('down'), ev('right'));
    expect(s.values.color).toBe('blue');
    expect(s.outcome).toEqual({ changed: 'color' });
    expect(run(s, ev('right')).values.color).toBe('red');
    expect(run(initNav(def), ev('down'), ev('left')).values.color).toBe('blue');
  });
  it('left/right step a number within min and max', () => {
    const at = run(initNav(def), ev('down'), ev('down'));
    expect(run(at, ev('right')).values.qty).toBe(9);
    expect(run(at, ev('right'), ev('right')).values.qty).toBe(10);
    expect(run(at, ev('left'), ev('left')).values.qty).toBe(1);
  });
  it('enter flips a toggle and chooses a button', () => {
    const toggle = run(initNav(def), ev('up'), ev('up'), ev('enter'));
    expect(toggle.values.on).toBe(true);
    expect(run(initNav(def), ev('enter')).outcome).toEqual({ selected: 'a' });
  });
  it('the mouse cannot focus a disabled item', () => {
    expect(run(initNav(def), { type: 'focus', index: 1 }).index).toBe(0);
    expect(run(initNav(def), { type: 'focus', index: 3 }).index).toBe(3);
  });
  it('enter opens a sub-menu and back returns to the parent at the same item', () => {
    const inside = run(initNav(def), ev('up'), ev('enter'));
    expect(inside.stack).toHaveLength(2);
    expect(inside.index).toBe(0);
    expect(inside.values.name).toBe('');
    const back = run(inside, ev('back'));
    expect(back.stack).toHaveLength(1);
    expect(back.index).toBe(5);
    expect(back.outcome).toBeUndefined();
  });
  it('back on the root closes the menu', () => {
    expect(run(initNav(def), ev('back')).outcome).toEqual({ closed: true });
  });
  it('typing a text keeps it within max', () => {
    const inside = run(initNav(def), ev('up'), ev('enter'));
    const s = navReducer(inside, { type: 'set', id: 'name', value: 'abcdef' });
    expect(s.values.name).toBe('abcd');
    expect(s.outcome).toEqual({ changed: 'name' });
  });
  it('a menu without enabled items stays put', () => {
    const none: MenuDef = {
      title: 'x',
      items: [{ kind: 'button', id: 'a', label: 'A', disabled: true }],
    };
    expect(run(initNav(none), ev('down'), ev('enter')).outcome).toBeUndefined();
  });
});
