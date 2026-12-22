// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '../public/holo-map/manifest.json';
import points from '../../shared/fast-travel-points.json';

const places = vi.fn();
vi.mock('../src/rpc/client', () => ({ client: {} }));
vi.mock('../src/rpc/server', () => ({ server: { adminTools: { places: { call: places } } } }));
vi.mock('../src/hooks/use-t', () => ({ useT: () => (key: string) => key }));

const { AdminLocations } = await import('../src/components/admin-tools');
const { ui } = await import('../src/store/ui');

const terminals = () => screen.getByRole('region', { name: 'admin.places.fastTravel' });
const search = (value: string) => fireEvent.change(screen.getByRole('textbox', { name: 'admin.search' }), { target: { value } });

beforeEach(() => { ui.locale = 'en'; places.mockResolvedValue({ ok: true, places: [] }); });
afterEach(() => { cleanup(); places.mockReset(); });

async function open() {
  const run = vi.fn(async () => true);
  render(<AdminLocations run={run} busy={false} setStatus={vi.fn()} />);
  await waitFor(() => expect(places).toHaveBeenCalled());
  return { run };
}

describe('fast travel terminals data', () => {
  it('holds at least 80 terminals with a unique id, both names and a district', () => {
    expect(points.length).toBeGreaterThanOrEqual(80);
    expect(new Set(points.map((point) => point.id)).size).toBe(points.length);
    for (const point of points) {
      expect(point.id).toMatch(/^[\w]+$/);
      expect(point.id.startsWith('FastTravelPoints.')).toBe(false);
      for (const text of [point.name, point.nameFr, point.district, point.districtFr]) expect(text.trim()).not.toBe('');
    }
  });

  it('places every terminal away from the origin and inside the holo map', () => {
    const { min, max } = manifest.bounds;
    for (const { id, position } of points) {
      const axes = [position.x, position.y, position.z];
      expect(axes.every((value) => value === 0), id).toBe(false);
      axes.forEach((value, axis) => {
        expect(value, id).toBeGreaterThanOrEqual(min[axis]!);
        expect(value, id).toBeLessThanOrEqual(max[axis]!);
      });
    }
  });
});

describe('fast travel terminals in Lieux', () => {
  it('lists every terminal under a heading per district', async () => {
    await open();
    const districts = [...new Set(points.map((point) => point.district))];
    for (const district of districts) {
      const section = within(terminals()).getByRole('region', { name: district });
      expect(within(section).getByRole('heading', { name: district })).toBeTruthy();
      expect(within(section).getAllByRole('button')).toHaveLength(points.filter((point) => point.district === district).length);
    }
  });

  it('shows the French names and districts in French', async () => {
    ui.locale = 'fr';
    await open();
    const tower = points.find((point) => point.id === 'cct_cpz_dataterm_02')!;
    const section = within(terminals()).getByRole('region', { name: tower.districtFr });
    expect(within(section).getByRole('button', { name: tower.nameFr })).toBeTruthy();
  });

  it('filters the terminals by name and by district with the page search', async () => {
    await open();
    const tower = points.find((point) => point.id === 'cct_cpz_dataterm_02')!;
    search(tower.name.toUpperCase());
    expect(within(terminals()).getAllByRole('button').map((button) => button.textContent)).toContain(tower.name);
    expect(within(terminals()).getAllByRole('heading', { level: 3 })).toHaveLength(1);

    search('pacifica');
    const pacifica = points.filter((point) => point.district === 'Pacifica');
    expect(within(terminals()).getAllByRole('button')).toHaveLength(pacifica.length);

    search('zzz no such terminal');
    expect(within(terminals()).queryAllByRole('button')).toHaveLength(0);
    expect(within(terminals()).getByText('admin.places.noFastTravel')).toBeTruthy();
  });

  it('teleports to a terminal with ft:<id>', async () => {
    const { run } = await open();
    const tower = points.find((point) => point.id === 'cct_cpz_dataterm_02')!;
    fireEvent.click(within(terminals()).getByRole('button', { name: tower.name }));
    expect(run).toHaveBeenCalledWith({ action: 'teleportLocation', location: 'ft:cct_cpz_dataterm_02' }, true);
  });
});

describe('Lieux search folding', () => {
  it('ignores accents: megabuilding finds a Mégabuilding terminal', async () => {
    ui.locale = 'fr';
    await open();
    search('megabuilding');
    const names = within(terminals()).getAllByRole('button').map((button) => button.textContent ?? '');
    expect(names.length).toBeGreaterThan(0);
    expect(names.some((name) => name.startsWith('Mégabuilding'))).toBe(true);
  });

  it('ignores non-breaking and repeated spaces: 101 nord finds 101 Nord', async () => {
    ui.locale = 'fr';
    await open();
    const nord = points.find((point) => point.id === 'bls_nth_dataterm_07')!;
    expect(nord.nameFr).toContain('\u00a0');
    search('101 nord');
    expect(within(terminals()).getByRole('button', { name: nord.nameFr })).toBeTruthy();
    search('  101   NORD ');
    expect(within(terminals()).getByRole('button', { name: nord.nameFr })).toBeTruthy();
  });
});
