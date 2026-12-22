import { describe, expect, it, vi } from 'vitest';
import { createStickyHide } from '../src/game/sticky-hide';

function setup() {
  let chain: string[] = [];
  const visible = new Map<string, boolean>();
  const sets: [string, boolean][] = [];
  const timers: (() => void)[] = [];
  const logs: string[] = [];
  const hider = createStickyHide<string>({
    chain: () => chain,
    isVisible: (w) => visible.get(w) ?? true,
    setVisible: (w, v) => {
      sets.push([w, v]);
      visible.set(w, v);
      return true;
    },
    setTimer: (fn) => {
      timers.push(fn);
      return timers.length - 1;
    },
    clearTimer: vi.fn((h) => {
      timers[h as number] = () => {};
    }),
    log: (m) => logs.push(m),
  });
  return {
    hider,
    visible,
    sets,
    logs,
    setChain: (next: string[]) => {
      chain = next;
    },
    tick: () => timers.forEach((t) => { t(); }),
  };
}

describe('sticky hide of the native editor interface', () => {
  it('hides the editor menu that initializes after the hide was asked', () => {
    const t = setup();
    t.hider.hide(); // asked before the editor menu exists (restore, editor session)
    expect(t.visible.size).toBe(0);
    expect(t.logs.some((m) => m.includes('not there yet'))).toBe(true);
    t.setChain(['root', 'parent']);
    t.hider.onMenuReady();
    expect(t.visible.get('root')).toBe(false);
    expect(t.visible.get('parent')).toBe(false);
  });

  it('keeps hiding while wanted (the game shows it again on its own)', () => {
    const t = setup();
    t.setChain(['root']);
    t.hider.hide();
    t.visible.set('root', true);
    t.tick();
    expect(t.visible.get('root')).toBe(false);
  });

  it('shows everything again on restore and stops hiding', () => {
    const t = setup();
    t.setChain(['root', 'parent']);
    const show = t.hider.hide();
    show();
    expect(t.visible.get('root')).toBe(true);
    expect(t.visible.get('parent')).toBe(true);
    t.tick();
    t.hider.onMenuReady();
    expect(t.visible.get('root')).toBe(true);
  });

  it('stays hidden until the last of two hides is restored', () => {
    const t = setup();
    t.setChain(['root']);
    const first = t.hider.hide();
    const second = t.hider.hide();
    first();
    first(); // a second call does nothing
    t.visible.set('root', true);
    t.tick();
    expect(t.visible.get('root')).toBe(false);
    second();
    expect(t.visible.get('root')).toBe(true);
  });

  it('never sets visible a widget that was invisible before the hide', () => {
    const t = setup();
    t.visible.set('parent', false);
    t.setChain(['root', 'parent']);
    const show = t.hider.hide();
    show();
    expect(t.sets.filter(([w]) => w === 'parent')).toEqual([]);
    expect(t.visible.get('parent')).toBe(false);
    expect(t.visible.get('root')).toBe(true);
  });

  it('sets nothing visible once the editor menu is gone', () => {
    const t = setup();
    t.setChain(['root', 'parent']);
    const show = t.hider.hide();
    t.setChain([]); // the editor uninitialized, the game owns the layers again
    t.sets.length = 0;
    show();
    expect(t.sets).toEqual([]);
    expect(t.logs.some((m) => m.includes('0 set back') && m.includes('2 left to the game'))).toBe(true);
  });

  it('sets back exactly the widgets it hid, once each, while the menu exists', () => {
    const t = setup();
    t.setChain(['root', 'parent']);
    const show = t.hider.hide();
    t.tick();
    t.setChain(['root', 'parent', 'other']); // a widget that is not ours
    t.sets.length = 0;
    show();
    expect(t.sets).toEqual([
      ['root', true],
      ['parent', true],
    ]);
  });

  it('sets back what it hid while the menu exists, even when the game hands out new wrappers', () => {
    // The game gives a new script object for the same widget on every read,
    // so the widgets of a later chain are never the recorded objects.
    const visible = new Map<string, boolean>();
    const logs: string[] = [];
    const chain = () => ['root', 'parent'].map((id) => ({ id }));
    const hider = createStickyHide<{ id: string }>({
      chain,
      isVisible: (w) => visible.get(w.id) ?? true,
      setVisible: (w, v) => {
        visible.set(w.id, v);
        return true;
      },
      setTimer: () => 0,
      clearTimer: () => {},
      log: (m) => logs.push(m),
    });
    const show = hider.hide();
    expect(visible.get('root')).toBe(false);
    show();
    expect(visible.get('root')).toBe(true);
    expect(visible.get('parent')).toBe(true);
    expect(logs.some((m) => m.includes('2 set back') && m.includes('0 left to the game'))).toBe(true);
  });
});
