import React from 'react';
import { readFileSync } from 'node:fs';
import { transformWithEsbuild } from 'vite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { filterCatalogGroups, indexCatalogGroups, itemCategoryGroups } from '../src/components/admin-catalog-filter';

const source = readFileSync(new URL('../src/components/admin-tools.tsx', import.meta.url), 'utf8');
const choiceSource = readFileSync(new URL('../src/components/choice.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/styles/index.css', import.meta.url), 'utf8');

// Exercise the actual component/hook with a small hook harness: no browser DOM dependency
// or admin RPC/image loading is needed for these local event and state transitions.
async function harness(start: string, end: string, name: string, from = source) {
  const states: unknown[] = [];
  const refs: { current: any }[] = [];
  let cursor = 0;
  let refCursor = 0;
  const effects: (() => void | (() => void))[] = [];
  const cleanups: (() => void)[] = [];
  const hooks = {
    useId: () => 'choice',
    useState: (initial: unknown) => {
      const slot = cursor++;
      if (!(slot in states)) states[slot] = initial;
      return [states[slot], (value: unknown) => { states[slot] = value; }];
    },
    useRef: (initial: unknown) => {
      const at = refCursor++;
      refs[at] ??= { current: initial };
      return refs[at];
    },
    useEffect: (effect: () => void | (() => void)) => effects.push(effect),
    useMemo: (compute: () => unknown) => compute(),
  };
  const { code } = await transformWithEsbuild(from.slice(from.indexOf(start), end ? from.indexOf(end) : undefined), 'admin-choice.tsx', {
    loader: 'tsx', jsx: 'transform', jsxFactory: 'React.createElement', target: 'es2022',
  });
  const component = new Function('React', ...Object.keys(hooks), 'filterCatalogGroups', 'indexCatalogGroups', 'itemCategoryGroups',
    code + '\nreturn ' + name)(React, ...Object.values(hooks), filterCatalogGroups, indexCatalogGroups, itemCategoryGroups);
  return {
    refs,
    render: (...args: unknown[]) => {
      cleanups.splice(0).forEach((cleanup) => { cleanup(); });
      cursor = 0;
      refCursor = 0;
      const result = component(...args);
      effects.splice(0).forEach((effect) => { const cleanup = effect(); if (cleanup) cleanups.push(cleanup); });
      return result;
    },
    unmount: () => cleanups.splice(0).forEach((cleanup) => { cleanup(); }),
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('AdminChoice', () => {
  it('renders an absolute full-width scrollable overlay and dismisses outside clicks and Escape', async () => {
    class TestNode {}
    vi.stubGlobal('Node', TestNode);
    const listeners = new Set<(event: { target: TestNode }) => void>();
    vi.stubGlobal('document', {
      addEventListener: (type: string, listener: (event: { target: TestNode }) => void) => {
        expect(type).toBe('click'); listeners.add(listener);
      },
      removeEventListener: (_type: string, listener: (event: { target: TestNode }) => void) => listeners.delete(listener),
    });
    const view = await harness('function Choice', '', 'Choice', choiceSource);
    const choose = vi.fn();
    const props = { label: 'Category', value: '', options: [{ value: '', label: 'All' }, { value: 'armor', label: 'Armor' }], choose };
    let tree = view.render(props);
    const inside = new TestNode();
    const focus = vi.fn();
    view.refs[0]!.current = { focus };
    view.refs[1]!.current = { contains: (target: TestNode) => target === inside };
    expect(tree.props.className).toContain('admin-choice');
    expect(tree.props.children[2].props.hidden).toBe(true);
    tree.props.children[1].props.onClick();
    tree = view.render(props);
    expect(tree.props.children[1].props['aria-expanded']).toBe(true);
    expect(tree.props.children[2].props).toMatchObject({ className: 'admin-choice-options', role: 'group', hidden: false });
    expect(css).toMatch(/\.admin-choice\s*\{[^}]*position: relative/);
    const overlay = css.match(/\.admin-choice-options\s*\{([^}]*)\}/)![1]!;
    for (const rule of ['position: absolute', 'top: 100%', 'width: 100%', 'z-index: 100', 'max-height:', 'overflow: auto', 'background: var(--color-void)']) expect(overlay).toContain(rule);
    listeners.forEach((listener) => { listener({ target: inside }); });
    tree = view.render(props);
    expect(tree.props.children[2].props.hidden).toBe(false);
    listeners.forEach((listener) => { listener({ target: new TestNode() }); });
    tree = view.render(props);
    expect(tree.props.children[2].props.hidden).toBe(true);
    expect(focus).not.toHaveBeenCalled();
    expect(listeners.size).toBe(0);
    tree.props.children[1].props.onClick();
    tree = view.render(props);
    const stopPropagation = vi.fn();
    tree.props.onKeyDown({ key: 'Escape', stopPropagation });
    tree = view.render(props);
    expect(tree.props.children[2].props.hidden).toBe(true);
    expect(stopPropagation).toHaveBeenCalledOnce();
    expect(focus).toHaveBeenCalledOnce();
    tree.props.children[1].props.onClick();
    tree = view.render(props);
    tree.props.children[2].props.children[1].props.onClick();
    tree = view.render(props);
    expect(choose).toHaveBeenCalledWith('armor');
    expect(tree.props.children[2].props.hidden).toBe(true);
    tree.props.children[1].props.onClick();
    view.render(props);
    view.unmount();
    expect(listeners.size).toBe(0);
  });
});

/** useCatalog takes variant groups: one group per entry here. */
const single = <E extends { id: string; name: string }>(entries: E[]) =>
  entries.map((entry) => ({ key: entry.id, name: entry.name, variants: [entry] }));

describe('group selection state', () => {
  it('resets the subcategory and page on group changes and retains search', async () => {
    const view = await harness('function useCatalog', 'function CatalogPager', 'useCatalog');
    const entries = single(Array.from({ length: 130 }, (_, i) => ({ id: String(i), name: 'Item', category: i < 65 ? 'blades' : 'headwear' })));
    let filter = view.render(entries, true);
    filter.setCategory('melee');
    filter = view.render(entries, true);
    expect(filter.subcategories).toEqual(['blades', 'melee']);
    filter.setSubcategory('blades');
    filter.setQuery('item');
    filter.setPage(2);
    filter = view.render(entries, true);
    expect(filter.page).toBe(2);
    filter.setCategory('armor');
    filter = view.render(entries, true);
    expect(filter).toMatchObject({ category: 'armor', subcategory: '', page: 1, total: 65, query: 'item' });
    filter.setCategory('grenades');
    expect(view.render(entries, true).subcategories).toEqual(['grenades']);
    filter.setCategory('');
    expect(view.render(entries, true)).toMatchObject({ subcategories: [], total: 130 });
  });

  it('preserves flat vehicle category filtering', async () => {
    const view = await harness('function useCatalog', 'function CatalogPager', 'useCatalog');
    const entries = single([{ id: 'car', name: 'Car', category: 'sport' }]);
    const filter = view.render(entries);
    filter.setCategory('sport');
    expect(view.render(entries)).toMatchObject({ total: 1, grouped: false, subcategories: [], categories: ['sport'] });
  });
});
