import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { QuickItemSquares } from '../src/components/quick-item-hud';

const hud = (heal: [string | null, number], thrown: [string | null, number]) => ({
  heal: { item: heal[0], quantity: heal[1] }, throw: { item: thrown[0], quantity: thrown[1] },
});

describe('quick item squares', () => {
  it('render nothing before the first mirror', () => {
    expect(renderToStaticMarkup(<QuickItemSquares quick={null} />)).toBe('');
  });
  it('show two empty squares, heal then throwable, when neither slot holds anything', () => {
    const html = renderToStaticMarkup(<QuickItemSquares quick={hud([null, 0], [null, 0])} />);
    expect(html.match(/data-quick-item=/g)).toHaveLength(2);
    expect(html.match(/data-quick-empty/g)).toHaveLength(2);
    expect(html.indexOf('data-quick-item="heal"')).toBeLessThan(html.indexOf('data-quick-item="throw"'));
    expect(html).toContain('bg-panel/70');
    expect(html).toContain('h-9 w-9');
    expect(html).not.toContain('data-item-image');
    expect(html).not.toContain('<svg');
    expect(html).not.toContain('data-quick-quantity');
  });
  it('show the picture and a quantity above one', () => {
    const html = renderToStaticMarkup(<QuickItemSquares quick={hud(['Items.Boots_03_old_01', 4], [null, 0])} />);
    expect(html).toContain('data-item-image');
    expect(html).toContain('data-quick-quantity');
    expect(html).toContain('>4<');
    expect(html.match(/data-quick-empty/g)).toHaveLength(1);
  });
  it('fall back to the category icon, with no quantity for a single unit', () => {
    const html = renderToStaticMarkup(<QuickItemSquares quick={hud([null, 0], ['Items.NoSuchRecord', 1])} />);
    expect(html).not.toContain('data-item-image');
    expect(html).toContain('<svg');
    expect(html).not.toContain('data-quick-quantity');
    expect(html).toContain('title="No Such Record"');
  });
  it('are never dimmed: an item shows plainly while some remain', () => {
    const html = renderToStaticMarkup(<QuickItemSquares quick={hud(['Items.Boots_03_old_01', 3], [null, 0])} />);
    expect(html).not.toContain('opacity-40');
  });
});
