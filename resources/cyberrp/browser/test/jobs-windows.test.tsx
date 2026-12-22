import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/rpc/client', () => ({ client: { jobsUi: { close: { trigger: vi.fn() } } } }));
vi.mock('../src/rpc/server', () => ({ server: {} }));
vi.mock('../src/hooks/use-t', () => ({ useT: () => (k: string) => k }));

const { InteractView, PanelBody, PromptView } = await import('../src/components/jobs-windows');
const t = (k: string, p?: Record<string, string | number>) => (p ? `${k}:${JSON.stringify(p)}` : k);
const proposal = (kind: 'recruit' | 'invoice' | 'fine') => ({ id: 1, kind, orgName: 'NCPD', gradeName: 'Agent', amount: 90, reason: 'Excès', expiresAt: 30_000, accounts: [{ number: 'MB-1111-1111', label: null, balance: 500 }] });
const org = (over = {}) => ({
  id: 1, kind: 'company' as const, name: 'NCPD', grade: 'Capitaine', boss: true, onDuty: true, canAnnounce: true, canLeave: false,
  first: true, last: true, online: [{ name: 'Jackie Welles', grade: 'Agent', onDuty: true }], announcements: [], ...over,
});

describe('jobs windows', () => {
  it('the face-to-face menu shows only the actions the server sent', () => {
    const html = renderToStaticMarkup(<InteractView t={t} busy={false} error="" onAct={vi.fn()}
      menu={{ targetId: 2, targetName: 'Bob', actions: [{ kind: 'invoice', orgId: 3, orgName: 'Taxi' }] }} />);
    expect(html.match(/data-action=/g)).toHaveLength(1);
    expect(html).toContain('data-action="invoice"');
    expect(html).not.toContain('data-action="recruit"');
  });
  it('a fine has no refuse button, only pay now and later', () => {
    const html = renderToStaticMarkup(<PromptView proposal={proposal('fine')} t={t} busy={false} error="" now={0} onAnswer={vi.fn()} />);
    expect(html).not.toContain('data-answer="refuse"');
    expect(html).toContain('data-answer="later"');
    expect(html).toContain('jobs.payNow');
    expect(html).toContain('jobs.expires:{&quot;s&quot;:30}');
  });
  it('an invoice can be refused; a recruitment accepted or refused', () => {
    expect(renderToStaticMarkup(<PromptView proposal={proposal('invoice')} t={t} busy={false} error="" now={0} onAnswer={vi.fn()} />)).toContain('data-answer="refuse"');
    const html = renderToStaticMarkup(<PromptView proposal={proposal('recruit')} t={t} busy={false} error="" now={0} onAnswer={vi.fn()} />);
    expect(html).toContain('data-answer="accept"');
    expect(html).not.toContain('MB-1111-1111');
  });
  it('the panel shows no leave for the boss, and the announcement field stops at 280', () => {
    const html = renderToStaticMarkup(<PanelBody t={t} busy={false} error="" onAction={vi.fn()}
      panel={{ orgs: [org(), org({ id: 2, name: 'Taxi', boss: false, canLeave: true, canAnnounce: false })], bills: [], accounts: [] }} />);
    expect(html.match(/jobs\.panel\.leave/g)).toHaveLength(1);
    expect(html).toContain('maxLength="280"');
    expect(html).toContain('Jackie Welles');
  });
  it.each([true, false])('the panel shows duty %s as a read-only status', onDuty => {
    const html = renderToStaticMarkup(<PanelBody t={t} busy={false} error="" onAction={vi.fn()}
      panel={{ orgs: [org({ onDuty, online: [] })], bills: [], accounts: [] }} />);
    const state = onDuty ? 'jobs.panel.onDuty' : 'jobs.panel.offDuty';
    expect(html).toMatch(new RegExp(`<span[^>]*>${state}</span>`));
    expect(html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g)?.some(button => button.includes(state))).toBe(false);
  });
  it('a faction has no duty status', () => {
    const html = renderToStaticMarkup(<PanelBody t={t} busy={false} error="" onAction={vi.fn()}
      panel={{ orgs: [org({ kind: 'faction', online: [] })], bills: [], accounts: [] }} />);
    expect(html).not.toContain('jobs.panel.onDuty');
    expect(html).not.toContain('jobs.panel.offDuty');
  });
  it('the paying account is a row of buttons, never a native select the game page cannot open', () => {
    const accounts = [{ number: 'MB-1111-1111', label: null, balance: 500 }, { number: 'MB-2222-2222', label: 'Épargne', balance: 90 }];
    const html = renderToStaticMarkup(<PanelBody t={t} busy={false} error="" onAction={vi.fn()}
      panel={{ orgs: [], bills: [{ id: 4, org: 'NCPD', kind: 'fine', amount: 100, reason: 'Test', at: '10/12' }], accounts }} />);
    expect(html).not.toContain('<select');
    expect(html).toContain('data-choice="MB-2222-2222"');
    expect(html).toContain('aria-checked="true" data-choice="MB-1111-1111"');
  });
});
