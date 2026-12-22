// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/rpc/client', () => ({ client: { jobsUi: { close: { trigger: vi.fn() } } } }));
vi.mock('../src/rpc/server', () => ({ server: {} }));
vi.mock('../src/hooks/use-t', () => ({
  useT: () => (k: string, p?: Record<string, string | number>) => (p ? `${k}:${JSON.stringify(p)}` : k),
}));

const { PanelBody } = await import('../src/components/jobs-windows');
const t = (k: string, p?: Record<string, string | number>) => (p ? `${k}:${JSON.stringify(p)}` : k);
const org = (over = {}) => ({
  id: 2, kind: 'company' as const, name: 'Taxi', grade: 'Chauffeur', boss: false, onDuty: true, canAnnounce: false, canLeave: true,
  first: true, last: true, online: [{ name: 'Jackie Welles', grade: 'Agent', onDuty: true }, { name: 'Panam', grade: 'Recrue', onDuty: false }],
  announcements: [], ...over,
});
const bill = { id: 4, org: 'NCPD', kind: 'fine' as const, amount: 100, reason: 'Test', at: '10/12' };
const accounts = [{ number: 'MB-1111-1111', label: null, balance: 500 }];

afterEach(cleanup);

describe('F5 organisations au style F12', () => {
  it('each organisation has a title frame with its name', () => {
    const { container } = render(<PanelBody t={t} busy={false} error="" onAction={vi.fn()}
      panel={{ orgs: [org(), org({ id: 3, name: 'NCPD', canLeave: false })], bills: [], accounts: [] }} />);
    const frames = [...container.querySelectorAll('.rp-title-frame')].map((n) => n.textContent);
    expect(frames).toContain('Taxi');
    expect(frames).toContain('NCPD');
  });
  it('members are a list, one row each, grade in cyan', () => {
    render(<PanelBody t={t} busy={false} error="" onAction={vi.fn()}
      panel={{ orgs: [org()], bills: [], accounts: [] }} />);
    const rows = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0]!.textContent).toContain('Jackie Welles');
    expect(within(rows[0]!).getByText('Agent').className).toContain('text-cyan');
  });
  it('bills are a table with object, amount and actions columns', () => {
    render(<PanelBody t={t} busy={false} error="" onAction={vi.fn()}
      panel={{ orgs: [], bills: [bill], accounts }} />);
    const table = screen.getByRole('table');
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent))
      .toEqual(['jobs.panel.colObject', 'jobs.panel.colAmount', 'jobs.panel.colActions']);
    expect(within(table).getAllByRole('row')).toHaveLength(2);
    expect(within(table).getByText('jobs.pay')).toBeTruthy();
  });
  it('leaving needs a confirmation that names the organisation', () => {
    const onAction = vi.fn();
    render(<PanelBody t={t} busy={false} error="" onAction={onAction}
      panel={{ orgs: [org()], bills: [], accounts: [] }} />);
    fireEvent.click(screen.getByText('jobs.panel.leave'));
    expect(onAction).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('jobs.panel.leaveConfirm:{"name":"Taxi"}'));
    expect(onAction).toHaveBeenCalledWith({ op: 'leave', orgId: 2 });
  });
  it('an error shows on an error status line', () => {
    render(<PanelBody t={t} busy={false} error="boom" onAction={vi.fn()}
      panel={{ orgs: [], bills: [], accounts: [] }} />);
    expect(screen.getByRole('alert').textContent).toBe('boom');
  });
});
