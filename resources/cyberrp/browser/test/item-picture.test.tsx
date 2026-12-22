import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

// Controlled state, so the error handler can be called without a DOM.
const state = vi.hoisted(() => ({ failed: null as string | null, set: null as unknown as (v: string | null) => void }));
vi.mock('react', async (orig) => {
  const actual = await orig<typeof import('react')>();
  return {
    ...actual,
    // biome-ignore lint/correctness/useHookAtTopLevel: this mock stands in for the hook itself.
    useState: (init: unknown) => (state.set ? [state.failed, state.set] : actual.useState(init)),
  };
});
import { ItemPicture } from '../src/components/inventory/item-picture';

const fallback = <span data-fallback>name</span>;

describe('item picture', () => {
  it('shows a sheet icon as a cropped, positioned image', () => {
    const html = renderToStaticMarkup(
      <ItemPicture
        icon={{ kind: 'sheet', src: 'item-atlas/sheet-0.webp', cell: 128, col: 14, row: 3, columns: 16 }}
        className="h-8 w-8"
        fallback={fallback}
      />,
    );
    expect(html).toContain('data-item-image');
    expect(html).toContain('overflow-hidden');
    expect(html).toContain('h-8 w-8');
    expect(html).toContain('src="item-atlas/sheet-0.webp"');
    expect(html).toContain('width:1600%');
    expect(html).toContain('left:-1400%');
    expect(html).toContain('top:-300%');
    expect(html).not.toContain('data-fallback');
  });
  it('shows a plain url as an image', () => {
    const html = renderToStaticMarkup(<ItemPicture icon={{ kind: 'url', src: 'a.webp' }} className="w-full" fallback={fallback} />);
    expect(html).toContain('<img src="a.webp"');
    expect(html).toContain('data-item-image');
    expect(html).toContain('w-full');
  });
  it('shows the fallback when there is no icon', () => {
    const html = renderToStaticMarkup(<ItemPicture icon={undefined} className="w-full" fallback={fallback} />);
    expect(html).toContain('data-fallback');
    expect(html).not.toContain('data-item-image');
  });
  it('falls back once the image fails to load', () => {
    const set = vi.fn();
    state.set = set;
    try {
      const sheet = { kind: 'sheet', src: 's.webp', cell: 128, col: 0, row: 0, columns: 16 } as const;
      const tree = ItemPicture({ icon: sheet, className: 'h-8', fallback });
      const img = (tree as any).props.children.props.children;
      img.props.onError();
      expect(set).toHaveBeenCalledWith('s.webp');
      state.failed = 's.webp';
      expect(renderToStaticMarkup(<ItemPicture icon={sheet} className="h-8" fallback={fallback} />)).toContain('data-fallback');
      const url = { kind: 'url', src: 'a.webp' } as const;
      state.failed = 'a.webp';
      expect(renderToStaticMarkup(<ItemPicture icon={url} className="h-8" fallback={fallback} />)).toContain('data-fallback');
    } finally {
      state.set = null as never;
      state.failed = null;
    }
  });
});
