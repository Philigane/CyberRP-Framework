// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ArrowSelector, Slider, TitleFrame, Toggle } from '../src/components/ui/native';
import { ui } from '../src/store/ui';

afterEach(() => {
  cleanup();
  ui.locale = 'fr';
});

it('Toggle flips and shows OUI/NON', () => {
  ui.locale = 'fr';
  const onChange = vi.fn();
  const page = render(<Toggle value={false} onChange={onChange} label="Actif" />);
  expect(page.getByRole('switch', { name: 'Actif' }).textContent).toContain('Non');
  fireEvent.click(page.getByRole('switch'));
  expect(onChange).toHaveBeenCalledWith(true);
  page.rerender(<Toggle value onChange={onChange} />);
  const on = page.getByRole('switch');
  expect(on.getAttribute('aria-checked')).toBe('true');
  expect(on.textContent).toContain('Oui');
});

it('a disabled Toggle does not change', () => {
  const onChange = vi.fn();
  const page = render(<Toggle value={false} onChange={onChange} disabled />);
  fireEvent.click(page.getByRole('switch'));
  expect(onChange).not.toHaveBeenCalled();
});

it('ArrowSelector wraps both ways', () => {
  const onChange = vi.fn();
  const options = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }, { value: 'c', label: 'C' }];
  const page = render(<ArrowSelector options={options} value="a" onChange={onChange} label="Choix" />);
  fireEvent.click(page.getByRole('button', { name: 'Précédent' }));
  expect(onChange).toHaveBeenLastCalledWith('c');
  fireEvent.click(page.getByRole('button', { name: 'Suivant' }));
  expect(onChange).toHaveBeenLastCalledWith('b');
  expect(page.container.querySelectorAll('i[data-active="true"]')).toHaveLength(1);
  expect(page.container.querySelectorAll('i')).toHaveLength(3);
});

it('Slider steps and clamps', () => {
  const onChange = vi.fn();
  const page = render(<Slider value={0.35} step={0.05} min={0} max={1} onChange={onChange} label="Volume" />);
  expect(page.container.textContent).toContain('0.35');
  fireEvent.click(page.getByRole('button', { name: 'Suivant' }));
  expect(onChange).toHaveBeenCalledWith(0.4);
  page.rerender(<Slider value={1} step={0.05} min={0} max={1} onChange={onChange} label="Volume" />);
  expect((page.getByRole('button', { name: 'Suivant' }) as HTMLButtonElement).disabled).toBe(true);
  page.rerender(<Slider value={0} step={0.05} min={0} max={1} onChange={onChange} label="Volume" />);
  expect((page.getByRole('button', { name: 'Précédent' }) as HTMLButtonElement).disabled).toBe(true);
});

it('TitleFrame shows its title', () => {
  const page = render(<TitleFrame title="Inventaire" />);
  expect(page.getByText('Inventaire')).toBeTruthy();
});

it('selector and slider frames use cut-top, not cut, so the bevel line is drawn', () => {
  const options = [{ value: 'a', label: 'A' }];
  const page = render(<>
    <ArrowSelector options={options} value="a" onChange={() => {}} label="Choix" />
    <Slider value={0} step={1} min={0} max={2} onChange={() => {}} label="Volume" />
  </>);
  for (const name of ['Choix', 'Volume']) {
    const root = page.getByRole('group', { name });
    expect(root.classList.contains('cut-top')).toBe(true);
    expect(root.classList.contains('cut')).toBe(false);
  }
});

it('Toggle size="sm" adds the small class and keeps the switch semantics', () => {
  const page = render(<Toggle value onChange={() => {}} label="Boucle" size="sm" />);
  const toggle = page.getByRole('switch', { name: 'Boucle' });
  expect(toggle.classList.contains('rp-toggle')).toBe(true);
  expect(toggle.classList.contains('rp-toggle-sm')).toBe(true);
  expect(toggle.getAttribute('aria-checked')).toBe('true');
  page.rerender(<Toggle value={false} onChange={() => {}} label="Boucle" />);
  expect(page.getByRole('switch').classList.contains('rp-toggle-sm')).toBe(false);
});

it('ArrowSelector falls back to the first option when the value is gone', () => {
  const onChange = vi.fn();
  const options = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }];
  const page = render(<ArrowSelector options={options} value="z" onChange={onChange} label="Choix" />);
  expect(page.getByRole('group', { name: 'Choix' }).textContent).toContain('A');
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChange).toHaveBeenCalledWith('a');
  page.rerender(<ArrowSelector options={[...options]} value="z" onChange={onChange} label="Choix" />);
  expect(onChange).toHaveBeenCalledTimes(1);
  page.rerender(<ArrowSelector options={options} value="b" onChange={onChange} label="Choix" />);
  expect(onChange).toHaveBeenCalledTimes(1);
  page.rerender(<ArrowSelector options={[]} value="b" onChange={onChange} label="Choix" />);
  expect(onChange).toHaveBeenCalledTimes(1);
});

it('ArrowSelector shows a counter instead of dots past twelve options', () => {
  const options = Array.from({ length: 31 }, (_, i) => ({ value: i, label: 'V' + i }));
  const page = render(<ArrowSelector options={options} value={4} onChange={() => {}} label="Variante" />);
  expect(page.container.querySelectorAll('.rp-dots i')).toHaveLength(0);
  expect(page.container.textContent).toContain('5 / 31');
  page.rerender(<ArrowSelector options={options.slice(0, 12)} value={4} onChange={() => {}} label="Variante" />);
  expect(page.container.querySelectorAll('.rp-dots i')).toHaveLength(12);
  expect(page.container.textContent).not.toContain('/ 12');
});
