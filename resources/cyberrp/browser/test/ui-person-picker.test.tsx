// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PersonPicker, type PersonOption } from '../src/components/ui/person-picker';

const ana: PersonOption = { kind: 'character', id: 1, name: 'Ana Park', online: true };
const bob: PersonOption = { kind: 'player', id: 2, name: 'Bob Park', online: false };
const corp: PersonOption = { kind: 'organization', id: 3, name: 'Arasaka' };

function Harness({ search, multiple, initial = [], disabled }: {
  search(query: string): Promise<PersonOption[]>;
  multiple?: boolean;
  initial?: PersonOption[];
}) {
  const [value, setValue] = useState<PersonOption[]>(initial);
  return <PersonPicker label="Holder" search={search} value={value} onChange={setValue} multiple={multiple} disabled={disabled} />;
}

async function type(text: string, ms = 250) {
  fireEvent.change(screen.getByRole('textbox'), { target: { value: text } });
  await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('PersonPicker', () => {
  it('searches 250 ms after typing, not before', async () => {
    const search = vi.fn().mockResolvedValue([ana]);
    render(<Harness search={search} />);
    await type('pa', 249);
    expect(search).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(search).toHaveBeenCalledWith('pa');
    expect(screen.getByText('Ana Park')).toBeTruthy();
  });

  it('does not search under 2 characters', async () => {
    const search = vi.fn().mockResolvedValue([ana]);
    render(<Harness search={search} />);
    await type('p');
    expect(search).not.toHaveBeenCalled();
  });

  it('ignores a stale answer', async () => {
    let resolvePa: (v: PersonOption[]) => void = () => {};
    let resolvePar: (v: PersonOption[]) => void = () => {};
    const search = vi.fn((q: string) => new Promise<PersonOption[]>((resolve) => {
      if (q === 'pa') resolvePa = resolve; else resolvePar = resolve;
    }));
    render(<Harness search={search} />);
    await type('pa');
    await type('par');
    await act(async () => { resolvePar([bob]); });
    await act(async () => { resolvePa([ana]); });
    expect(screen.getByText('Bob Park')).toBeTruthy();
    expect(screen.queryByText('Ana Park')).toBeNull();
  });

  it('single mode replaces, multiple mode adds and removes chips', async () => {
    const search = vi.fn().mockResolvedValue([ana, bob]);
    const single = render(<Harness search={search} />);
    await type('pa');
    fireEvent.click(screen.getByText('Ana Park'));
    expect(screen.queryByRole('listbox')).toBeNull();
    await type('pa');
    fireEvent.click(screen.getByText('Bob Park'));
    expect(screen.getByLabelText('Retirer Bob Park')).toBeTruthy();
    expect(screen.queryByLabelText('Retirer Ana Park')).toBeNull();
    single.unmount();

    render(<Harness search={search} multiple />);
    await type('pa');
    fireEvent.click(screen.getByText('Ana Park'));
    await type('pa');
    fireEvent.click(screen.getByText('Bob Park'));
    expect(screen.getByLabelText('Retirer Ana Park')).toBeTruthy();
    expect(screen.getByLabelText('Retirer Bob Park')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Retirer Ana Park'));
    expect(screen.queryByLabelText('Retirer Ana Park')).toBeNull();
    expect(screen.getByLabelText('Retirer Bob Park')).toBeTruthy();
  });

  it('hides already chosen people', async () => {
    const search = vi.fn().mockResolvedValue([ana, bob]);
    render(<Harness search={search} multiple initial={[ana]} />);
    await type('pa');
    expect(screen.getByRole('listbox').textContent).not.toContain('Ana Park');
    expect(screen.getByRole('listbox').textContent).toContain('Bob Park');
  });

  it('shows the online badge and the id', async () => {
    const search = vi.fn().mockResolvedValue([ana, bob, corp]);
    render(<Harness search={search} />);
    await type('pa');
    expect(screen.getByText('En ligne')).toBeTruthy();
    expect(screen.getByText('Hors ligne')).toBeTruthy();
    expect(screen.getByText('Organisation')).toBeTruthy();
    expect(screen.getByText('#1')).toBeTruthy();
    expect(screen.getByText('#3')).toBeTruthy();
  });

  it('shows an empty line when nothing matches', async () => {
    render(<Harness search={vi.fn().mockResolvedValue([])} />);
    await type('zz');
    expect(screen.getByText('Aucun résultat')).toBeTruthy();
  });

  it('shows an error line when search rejects', async () => {
    render(<Harness search={vi.fn().mockRejectedValue(new Error('boom'))} />);
    await type('pa');
    expect(screen.getByText('La recherche a échoué')).toBeTruthy();
  });

  it('keeps a pending search when the parent passes a new search function', async () => {
    const first = vi.fn().mockResolvedValue([ana]);
    const { rerender } = render(<Harness search={first} />);
    await type('pa', 100);
    const second = vi.fn().mockResolvedValue([bob]);
    rerender(<Harness search={second} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(150); });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Bob Park')).toBeTruthy();
  });

  it('picking from an already shown list does nothing when disabled', async () => {
    const { rerender } = render(<Harness search={vi.fn().mockResolvedValue([ana])} />);
    await type('pa');
    rerender(<Harness search={vi.fn().mockResolvedValue([ana])} disabled />);
    fireEvent.click(screen.getByText('Ana Park'));
    expect(screen.getByRole('listbox')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Retirer Ana Park/ })).toBeNull();
  });

  it('cancels Enter so a surrounding form is not submitted', async () => {
    render(<form><Harness search={vi.fn().mockResolvedValue([ana])} /></form>);
    await type('an');
    // fireEvent returns false when the event was default-prevented, which is what stops implicit submission.
    expect(fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' })).toBe(false);
  });

  it('reports the typed text, and an empty text once someone is picked', async () => {
    const onQueryChange = vi.fn();
    function Watched() {
      const [value, setValue] = useState<PersonOption[]>([]);
      return <PersonPicker label="Holder" search={vi.fn().mockResolvedValue([ana])} value={value} onChange={setValue} onQueryChange={onQueryChange} />;
    }
    render(<Watched />);
    await type('an');
    expect(onQueryChange).toHaveBeenLastCalledWith('an');
    fireEvent.click(screen.getByText('Ana Park'));
    expect(onQueryChange).toHaveBeenLastCalledWith('');
  });
});
