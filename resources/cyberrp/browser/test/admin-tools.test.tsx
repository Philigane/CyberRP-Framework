// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const players = vi.fn();
vi.mock('../src/rpc/client', () => ({ client: {} }));
vi.mock('../src/rpc/server', () => ({ server: { adminTools: { players: { call: players } } } }));
vi.mock('../src/hooks/use-t', () => ({ useT: () => (key: string) => key }));

const { AdminToolPanel } = await import('../src/components/admin-tools');
const { ui } = await import('../src/store/ui');

const admin = { id: 1, nickname: 'boss', self: true, ping: 5, character: { name: 'Vincent Moreau', id: 1, accountId: 1 } };

beforeAll(() => { ui.locale = 'en'; });
afterEach(cleanup);

function search(text: string) {
  fireEvent.change(screen.getByLabelText('admin.search'), { target: { value: text } });
}

function card(name: string) {
  const found = Array.from(document.querySelectorAll<HTMLButtonElement>('.admin-card'))
    .find((button) => button.querySelector('span')?.textContent === name);
  if (!found) throw new Error('no card ' + name);
  return found;
}

async function items() {
  const run = vi.fn();
  players.mockResolvedValue([admin]);
  render(<AdminToolPanel tab="items" run={run} busy={false} />);
  await waitFor(() => expect(screen.getByLabelText('admin.search')).toBeTruthy());
  return run;
}

/** The arrow selector named `name`, and its shown option. */
const selector = (name: string) => screen.getByRole('group', { name });
const shown = (name: string) => selector(name).querySelector('.rp-selector-value > span')!.textContent;
/** Clicks « next » until `label` is shown. */
function pick(name: string, label: string) {
  for (let i = 0; i < 40 && shown(name) !== label; i++) fireEvent.click(within(selector(name)).getByRole('button', { name: 'ui.next' }));
  expect(shown(name)).toBe(label);
}

function give() {
  fireEvent.click(screen.getByRole('button', { name: 'admin.giveItem' }));
}

describe('item variants', () => {
  it('offers the variants of a grouped item and gives the chosen one', async () => {
    const run = await items();
    search('Baseball Bat');
    expect(card('Baseball Bat').textContent).toContain('admin.variants');
    fireEvent.click(card('Baseball Bat'));
    expect(selector('admin.variant').querySelectorAll('.rp-dots i')).toHaveLength(10);
    expect(shown('admin.variant')).toBe('Baseball Bat Aldecados');
    pick('admin.variant', 'Baseball Bat Mox');
    give();
    expect(run).toHaveBeenCalledWith(expect.objectContaining({ action: 'give', item: 'Preset_Baseball_Bat_Mox' }));
  });

  it('shows no variant choice for a single-variant item', async () => {
    const run = await items();
    search('x-MOD2');
    expect(card('Baseball Bat x-MOD2').textContent).not.toContain('admin.variants');
    fireEvent.click(card('Baseball Bat x-MOD2'));
    expect(screen.queryByRole('group', { name: 'admin.variant' })).toBeNull();
    give();
    expect(run).toHaveBeenCalledWith(expect.objectContaining({ action: 'give', item: 'VHard_50_BodyCool_Weapon4' }));
  });

  it('finds a group by one of its variants and preselects that variant', async () => {
    const run = await items();
    search('Neon');
    fireEvent.click(card('Baseball Bat'));
    expect(shown('admin.variant')).toBe('Baseball Bat Neon');
    give();
    expect(run).toHaveBeenCalledWith(expect.objectContaining({ item: 'Preset_Baseball_Bat_Neon' }));
  });
});

describe('vehicle variants', () => {
  it('spawns the chosen variant of a grouped vehicle', () => {
    const run = vi.fn();
    render(<AdminToolPanel tab="vehicles" run={run} busy={false} />);
    search('911 Turbo');
    fireEvent.click(card('911 Turbo'));
    expect(run).not.toHaveBeenCalled();
    pick('admin.variant', '911 Turbo Cabriolet (930)');
    fireEvent.click(screen.getByRole('button', { name: 'admin.spawnVehicle' }));
    expect(run).toHaveBeenCalledWith({ action: 'vehicle', model: 'v_sport2_porsche_911turbo_cabrio' }, true);
  });

  it('spawns a single-variant vehicle at once', () => {
    const run = vi.fn();
    render(<AdminToolPanel tab="vehicles" run={run} busy={false} />);
    search('archer quartz bandit');
    fireEvent.click(card('Archer Quartz Bandit'));
    expect(screen.queryByRole('group', { name: 'admin.variant' })).toBeNull();
    expect(run).toHaveBeenCalledWith({ action: 'vehicle', model: 'v_standard2_archer_bandit' }, true);
  });
});

describe('variant chooser visibility', () => {
  it('scrolls the chooser into view when a multi-variant card is picked', async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    try {
      await items();
      search('Baseball Bat');
      expect(scroll).not.toHaveBeenCalled();
      fireEvent.click(card('Baseball Bat'));
      expect(scroll).toHaveBeenCalledWith({ block: 'nearest' });
      expect(scroll.mock.contexts[0]).toBe(selector('admin.variant').closest('.admin-variant-choice'));
    } finally {
      delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    }
  });

  it('floats the vehicle chooser in a sticky zero-height anchor so the grid stays put', () => {
    render(<AdminToolPanel tab="vehicles" run={vi.fn()} busy={false} />);
    search('911 Turbo');
    const first = () => document.querySelector('.admin-card');
    const before = first();
    fireEvent.click(card('911 Turbo'));
    const anchor = selector('admin.variant').closest('.admin-variant-sticky');
    expect(anchor).toBeTruthy();
    expect(first()).toBe(before);
    expect(anchor!.parentElement!.children[0]).not.toBe(anchor);
  });
});

describe('vehicle chooser panel', () => {
  it('keeps the search before the panel and usable while a variant group is selected', () => {
    render(<AdminToolPanel tab="vehicles" run={vi.fn()} busy={false} />);
    search('911 Turbo');
    fireEvent.click(card('911 Turbo'));
    const input = screen.getByLabelText('admin.search');
    const panel = document.querySelector('.admin-variant-sticky')!;
    expect(input.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    search('Quadra');
    expect((screen.getByLabelText('admin.search') as HTMLInputElement).value).toBe('Quadra');
  });

  it('closes the panel and clears the selection', () => {
    render(<AdminToolPanel tab="vehicles" run={vi.fn()} busy={false} />);
    search('911 Turbo');
    fireEvent.click(card('911 Turbo'));
    fireEvent.click(screen.getByRole('button', { name: 'admin.variants.close' }));
    expect(document.querySelector('.admin-variant-sticky')).toBeNull();
    expect(screen.queryByRole('group', { name: 'admin.variant' })).toBeNull();
  });
});

describe('time and weather', () => {
  it('applies the weather to the scope chosen with the arrows', () => {
    const run = vi.fn();
    render(<AdminToolPanel tab="world" run={run} busy={false} />);
    expect(shown('admin.worldScope')).toBe('admin.worldLocal');
    pick('admin.worldScope', 'admin.worldServer');
    pick('admin.weather', 'admin.weather.24h_weather_rain');
    fireEvent.click(screen.getByRole('button', { name: 'admin.applyWeather' }));
    expect(run).toHaveBeenCalledWith({ action: 'weather', scope: 'server', weather: '24h_weather_rain' });
    expect(screen.queryByRole('button', { name: 'admin.worldReset' })).toBeNull();
  });

  it('applies the time chosen with the hour and minute sliders', () => {
    const run = vi.fn();
    render(<AdminToolPanel tab="world" run={run} busy={false} />);
    expect(document.querySelector('input[type="number"]')).toBeNull();
    const hours = screen.getByRole('slider', { name: 'admin.hours' }) as HTMLInputElement;
    const minutes = screen.getByRole('slider', { name: 'admin.minutes' }) as HTMLInputElement;
    expect([hours.min, hours.max, hours.step, hours.value]).toEqual(['0', '23', '1', '12']);
    expect([minutes.min, minutes.max, minutes.step, minutes.value]).toEqual(['0', '59', '1', '0']);
    fireEvent.change(hours, { target: { value: '21' } });
    fireEvent.change(minutes, { target: { value: '45' } });
    fireEvent.click(screen.getByRole('button', { name: 'admin.applyTime' }));
    expect(run).toHaveBeenCalledWith({ action: 'time', scope: 'local', hours: 21, minutes: 45 });
  });
});
