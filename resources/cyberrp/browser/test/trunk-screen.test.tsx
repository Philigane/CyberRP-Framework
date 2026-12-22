import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/rpc/client', () => ({ client: { trunkUi: { close: { trigger: vi.fn() } }, inventoryScreen: { names: { call: vi.fn() } } } }));
vi.mock('../src/rpc/server', () => ({ server: {} }));
vi.mock('../src/hooks/use-t', () => ({ useT: () => (k: string) => k }));

const { TrunkColumn } = await import('../src/components/trunk-screen');
const entry = (id: number, item: string, quantity: number, metadata: Record<string, string> | null = null) =>
  ({ id, item, quantity, quality: null, parts: [], worn: false, equipSlot: null, metadata });
const view = {
  entries: [], weight: 0, max: 40, quick: { heal: null, throw: null }, ground: [], nearby: [],
  catalog: {
    vehicle_chip: { category: 'misc' as const, labels: { fr: 'Puce · {plate}', en: 'Chip · {plate}' } },
    cash: { category: 'money' as const, labels: { fr: 'Liquide', en: 'Cash' } },
  },
};

describe('trunk screen', () => {
  it('lists trunk items with their names, the chip plate and the weight', () => {
    const html = renderToStaticMarkup(<TrunkColumn title="COFFRE" weight="3 / 40" view={view} names={{}} action="Prendre" busy={false}
      onMove={vi.fn()} entries={[entry(1, 'vehicle_chip', 1, { plate: 'NC-4821-KX', serial: 'CH-0000-0001' }), entry(2, 'cash', 250)]} />);
    expect(html).toContain('NC-4821-KX');
    expect(html).toContain('×250');
    expect(html).toContain('3 / 40');
    expect(html.match(/vehicles.trunk.quantity/g)).toHaveLength(1);
  });
  it('says the trunk is empty', () => {
    const html = renderToStaticMarkup(<TrunkColumn title="COFFRE" weight="0 / 40" view={view} names={{}} action="Prendre" busy={false}
      onMove={vi.fn()} entries={[]} />);
    expect(html).toContain('vehicles.trunk.empty');
  });
});
