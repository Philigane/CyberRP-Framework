// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const select = vi.fn();
const change = vi.fn();
const close = vi.fn();
vi.mock('../src/rpc/client', () => ({
  client: {
    uiMenu: {
      select: { trigger: select },
      change: { trigger: change },
      close: { trigger: close },
    },
  },
}));

const { UiMenu } = await import('../src/components/ui-menu');
const view = {
  token: 3,
  def: {
    title: 'Garage',
    subtitle: 'Choisis',
    items: [
      {
        kind: 'button' as const,
        id: 'go',
        label: 'Sortir',
        right: '200 €$',
        description: 'Sort le véhicule',
      },
      { kind: 'toggle' as const, id: 'lights', label: 'Phares', value: false },
      {
        kind: 'text' as const,
        id: 'plate',
        label: 'Plaque',
        max: 5,
        value: '',
      },
      {
        kind: 'submenu' as const,
        id: 'more',
        label: 'Plus',
        menu: {
          title: 'Plus',
          items: [{ kind: 'button' as const, id: 'deep', label: 'Profond' }],
        },
      },
    ],
  },
};

describe('generic menu', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('draws title, subtitle, items and the description of the focused one', () => {
    render(<UiMenu view={view} />);
    expect(screen.getByRole('dialog', { name: 'Garage' })).toBeTruthy();
    expect(screen.getByText('Choisis')).toBeTruthy();
    expect(screen.getByText('200 €$')).toBeTruthy();
    expect(screen.getByText('Sort le véhicule')).toBeTruthy();
  });
  it('Enter on a button sends the choice with the values', () => {
    render(<UiMenu view={view} />);
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(change).toHaveBeenCalledWith({
      token: 3,
      item: 'lights',
      values: { lights: true, plate: '' },
    });
    fireEvent.keyDown(window, { key: 'ArrowUp' });
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(select).toHaveBeenCalledWith({
      token: 3,
      item: 'go',
      values: { lights: true, plate: '' },
    });
  });
  it('typing in a text item does not move the menu, and its value goes along', () => {
    render(<UiMenu view={view} />);
    const input = screen.getByLabelText('Plaque') as HTMLInputElement;
    input.focus();
    fireEvent.change(input, { target: { value: 'NC123456' } });
    fireEvent.keyDown(input, { key: 'Backspace' });
    expect(close).not.toHaveBeenCalled();
    expect(input.value).toBe('NC123');
    expect(change).toHaveBeenLastCalledWith({
      token: 3,
      item: 'plate',
      values: { lights: false, plate: 'NC123' },
    });
  });
  it('Escape closes; Backspace leaves a sub-menu, then closes on the root', () => {
    render(<UiMenu view={view} />);
    fireEvent.click(screen.getByText('Plus'));
    expect(screen.getByText('Profond')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Backspace' });
    expect(screen.getByText('Sortir')).toBeTruthy();
    expect(close).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: 'Backspace' });
    expect(close).toHaveBeenCalledWith({ token: 3 });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(close).toHaveBeenCalledTimes(2);
  });
});
