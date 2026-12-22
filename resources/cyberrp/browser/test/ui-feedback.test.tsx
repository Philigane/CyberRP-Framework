// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfirmButton, StatusLine } from '../src/components/ui/feedback';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('StatusLine', () => {
  it('StatusLine renders nothing without status', () => {
    const { container } = render(<StatusLine />);
    expect(container.firstChild).toBeNull();
  });
  it('an error status is an alert, others are status', () => {
    render(
      <>
        <StatusLine status={{ kind: 'error', text: 'boom' }} />
        <StatusLine status={{ kind: 'success', text: 'ok' }} />
        <StatusLine status={{ kind: 'warning', text: 'careful' }} />
        <StatusLine status={{ kind: 'info', text: 'fyi' }} />
      </>,
    );
    expect(screen.getByRole('alert').textContent).toBe('boom');
    expect(screen.getAllByRole('status').map((n) => n.textContent)).toEqual(['ok', 'careful', 'fyi']);
    expect(screen.getByText('boom').className).toContain('text-red');
    expect(screen.getByText('ok').className).toContain('text-cyan');
    expect(screen.getByText('careful').className).toContain('text-yellow');
    expect(screen.getByText('fyi').className).toContain('text-fg');
  });
});

describe('ConfirmButton', () => {
  it('ConfirmButton needs two clicks', () => {
    const onConfirm = vi.fn();
    render(<ConfirmButton onConfirm={onConfirm}>Delete</ConfirmButton>);
    fireEvent.click(screen.getByText('Delete'));
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Confirmer'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Delete')).toBeTruthy();
  });
  it('uses a custom confirm label', () => {
    render(<ConfirmButton onConfirm={() => {}} confirmLabel="Sure?">Delete</ConfirmButton>);
    fireEvent.click(screen.getByText('Delete'));
    expect(screen.getByText('Sure?')).toBeTruthy();
  });
  it('ConfirmButton disarms after 4 s', () => {
    vi.useFakeTimers();
    const onConfirm = vi.fn();
    render(<ConfirmButton onConfirm={onConfirm}>Delete</ConfirmButton>);
    fireEvent.click(screen.getByText('Delete'));
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(screen.getByText('Delete')).toBeTruthy();
    fireEvent.click(screen.getByText('Delete'));
    expect(onConfirm).not.toHaveBeenCalled();
  });
  it('ConfirmButton disarms when resetKey changes', () => {
    const onConfirm = vi.fn();
    const { rerender } = render(<ConfirmButton onConfirm={onConfirm} resetKey="a">Delete</ConfirmButton>);
    fireEvent.click(screen.getByText('Delete'));
    expect(screen.getByText('Confirmer')).toBeTruthy();
    rerender(<ConfirmButton onConfirm={onConfirm} resetKey="b">Delete</ConfirmButton>);
    expect(screen.getByText('Delete')).toBeTruthy();
    expect(onConfirm).not.toHaveBeenCalled();
  });
  it('a disabled ConfirmButton never arms', () => {
    render(<ConfirmButton onConfirm={() => {}} disabled>Delete</ConfirmButton>);
    fireEvent.click(screen.getByText('Delete'));
    expect(screen.queryByText('Confirmer')).toBeNull();
  });
});
