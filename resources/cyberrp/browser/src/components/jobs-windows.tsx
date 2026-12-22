import { useEffect, useState } from 'react';
import {
  ANNOUNCE_MAX,
  BILL_REASON_MAX,
  type InteractKind,
  type InteractMenuView,
  type JobsReply,
  type PanelView,
  type PayAccount,
  type ProposalView,
} from '../../../shared/jobs-ui';
import { useT } from '../hooks/use-t';
import { client } from '../rpc/client';
import { server } from '../rpc/server';
import { Button, Choices, ErrorLine, Panel, TextInput } from './ui';
import { ConfirmButton, StatusLine } from './ui/feedback';
import { TitleFrame } from './ui/native';

type T = (key: string, params?: Record<string, string | number>) => string;
export type JobsView =
  | { mode: 'interact'; menu: InteractMenuView }
  | { mode: 'prompt'; proposal: ProposalView }
  | { mode: 'panel' };

const money = (n: number) => `${n.toLocaleString('fr-FR')} €$`;
const close = () => client.jobsUi.close.trigger();
/** A refusal reason in words; an unknown one (a money refusal without a text here) reads as a plain failure. */
const refusal = (t: T, r: JobsReply) => {
  if (r.ok) return '';
  const key = `jobs.refusal.${r.reason}`;
  const text = t(key);
  return text === key ? t('jobs.failed') : text;
};

function Frame({
  title,
  children,
  wide,
}: {
  title: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const t = useT();
  return (
    <div className="fixed inset-0 z-40 flex items-start justify-start bg-black/35 px-4 py-4 sm:px-6">
      <Panel
        className={`max-h-full w-full ${wide ? 'max-w-2xl' : 'max-w-md'} overflow-y-auto border-t-2 border-t-neon p-4`}
      >
        <section
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className="space-y-4"
        >
          <header className="flex items-center justify-between gap-3">
            <h1 className="text-xl font-semibold text-neon">{title}</h1>
            <Button tone="ghost" onClick={close}>
              {t('admin.close')}
            </Button>
          </header>
          {children}
        </section>
      </Panel>
    </div>
  );
}

function AccountChoice({
  accounts,
  value,
  onChange,
  t,
}: {
  accounts: PayAccount[];
  value: string;
  onChange(n: string): void;
  t: T;
}) {
  if (!accounts.length)
    return <p className="text-sm text-hot">{t('jobs.noAccount')}</p>;
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs tracking-[0.2em] text-dim">
        {t('jobs.payFrom')}
      </span>
      <Choices
        label={t('jobs.payFrom')}
        value={value}
        onChange={onChange}
        options={accounts.map((a) => ({
          value: a.number,
          label: `${a.label ?? a.number} · ${money(a.balance)}`,
        }))}
      />
    </div>
  );
}

/** Face-to-face menu: the actions the server allowed; bills ask an amount and a reason. */
export function InteractView({
  menu,
  t,
  busy,
  error,
  onAct,
}: {
  menu: InteractMenuView;
  t: T;
  busy: boolean;
  error: string;
  onAct(
    kind: InteractKind,
    orgId: number,
    amount?: number,
    reason?: string,
  ): void;
}) {
  const [bill, setBill] = useState<{
    kind: InteractKind;
    orgId: number;
  } | null>(null);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const value = Number(amount);
  return (
    <Frame title={menu.targetName}>
      {!bill &&
        menu.actions.map((a) => (
          <Button
            key={`${a.kind}:${a.orgId}`}
            tone="ghost"
            className="w-full text-left"
            disabled={busy}
            data-action={a.kind}
            onClick={() =>
              a.kind === 'recruit' ? onAct(a.kind, a.orgId) : setBill(a)
            }
          >
            {t(`jobs.act.${a.kind}`, { org: a.orgName })}
          </Button>
        ))}
      {bill && (
        <div className="space-y-3">
          <TextInput
            inputMode="numeric"
            aria-label={t('jobs.amount')}
            placeholder={t('jobs.amount')}
            value={amount}
            onChange={(e) =>
              setAmount(e.target.value.replace(/\D/g, '').slice(0, 9))
            }
          />
          <TextInput
            aria-label={t('jobs.reason')}
            placeholder={t('jobs.reason')}
            value={reason}
            maxLength={BILL_REASON_MAX}
            onChange={(e) =>
              setReason(e.target.value.slice(0, BILL_REASON_MAX))
            }
          />
          <div className="flex gap-2">
            <Button tone="ghost" onClick={() => setBill(null)}>
              {t('jobs.back')}
            </Button>
            <Button
              disabled={busy || !(value > 0) || !reason.trim()}
              onClick={() => onAct(bill.kind, bill.orgId, value, reason.trim())}
            >
              {t(`jobs.send.${bill.kind}`)}
            </Button>
          </div>
        </div>
      )}
      {error && <ErrorLine>{error}</ErrorLine>}
    </Frame>
  );
}

/** What the target answers: a fine cannot be refused, only paid now or later. */
export function PromptView({
  proposal,
  t,
  busy,
  error,
  now,
  onAnswer,
}: {
  proposal: ProposalView;
  t: T;
  busy: boolean;
  error: string;
  now: number;
  onAnswer(answer: 'accept' | 'refuse' | 'later', from?: string): void;
}) {
  const [from, setFrom] = useState(proposal.accounts[0]?.number ?? '');
  const left = Math.max(0, Math.ceil((proposal.expiresAt - now) / 1000));
  const p = proposal;
  return (
    <Frame title={t(`jobs.prompt.${p.kind}`, { org: p.orgName })}>
      {p.kind === 'recruit' && (
        <p>
          {t('jobs.prompt.recruitText', {
            org: p.orgName,
            grade: p.gradeName ?? '',
          })}
        </p>
      )}
      {p.kind !== 'recruit' && (
        <>
          <p className="text-2xl text-neon">{money(p.amount ?? 0)}</p>
          <p className="text-sm text-dim">{p.reason}</p>
          <AccountChoice
            accounts={p.accounts}
            value={from}
            onChange={setFrom}
            t={t}
          />
        </>
      )}
      <div className="flex flex-wrap gap-2">
        {p.kind === 'recruit' && (
          <Button
            disabled={busy}
            data-answer="accept"
            onClick={() => onAnswer('accept')}
          >
            {t('jobs.accept')}
          </Button>
        )}
        {p.kind !== 'recruit' && (
          <Button
            disabled={busy || !from}
            data-answer="accept"
            onClick={() => onAnswer('accept', from)}
          >
            {t(p.kind === 'fine' ? 'jobs.payNow' : 'jobs.pay')}
          </Button>
        )}
        {p.kind === 'fine' ? (
          <Button
            tone="ghost"
            disabled={busy}
            data-answer="later"
            onClick={() => onAnswer('later')}
          >
            {t('jobs.later')}
          </Button>
        ) : (
          <Button
            tone="ghost"
            disabled={busy}
            data-answer="refuse"
            onClick={() => onAnswer('refuse')}
          >
            {t('jobs.refuse')}
          </Button>
        )}
      </div>
      <p className="text-xs text-dim">{t('jobs.expires', { s: left })}</p>
      {error && <ErrorLine>{error}</ErrorLine>}
    </Frame>
  );
}

export type PanelAction =
  | { op: 'order'; orgId: number; dir: 'up' | 'down' }
  | { op: 'leave'; orgId: number }
  | { op: 'announce'; orgId: number; text: string }
  | { op: 'pay'; billId: number; from: string };

/** Provisional organisations panel (F5), until the mobiglass. */
export function PanelBody({
  panel,
  t,
  busy,
  error,
  onAction,
}: {
  panel: PanelView | null;
  t: T;
  busy: boolean;
  error: string;
  onAction(a: PanelAction): void;
}) {
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [from, setFrom] = useState('');
  if (!panel)
    return (
      <Frame title={t('jobs.panel.title')} wide>
        <p className="text-dim">{t('jobs.loading')}</p>
      </Frame>
    );
  const payFrom = from || panel.accounts[0]?.number || '';
  return (
    <Frame title={t('jobs.panel.title')} wide>
      {!panel.orgs.length && <p className="text-dim">{t('jobs.panel.none')}</p>}
      {panel.orgs.map((o) => (
        <article key={o.id} data-org={o.id} className="space-y-2">
          <TitleFrame title={o.name} />
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-cyan">{o.grade}</span>
            {o.kind !== 'faction' && (
              <span
                className={o.onDuty ? 'text-sm text-cyan' : 'text-sm text-dim'}
              >
                {t(o.onDuty ? 'jobs.panel.onDuty' : 'jobs.panel.offDuty')}
              </span>
            )}
            {o.kind !== 'faction' && !o.first && (
              <Button
                tone="ghost"
                disabled={busy}
                onClick={() =>
                  onAction({ op: 'order', orgId: o.id, dir: 'up' })
                }
              >
                {t('jobs.panel.up')}
              </Button>
            )}
            {o.kind !== 'faction' && !o.last && (
              <Button
                tone="ghost"
                disabled={busy}
                onClick={() =>
                  onAction({ op: 'order', orgId: o.id, dir: 'down' })
                }
              >
                {t('jobs.panel.down')}
              </Button>
            )}
            {o.canLeave && (
              <ConfirmButton
                disabled={busy}
                confirmLabel={t('jobs.panel.leaveConfirm', { name: o.name })}
                onConfirm={() => onAction({ op: 'leave', orgId: o.id })}
              >
                {t('jobs.panel.leave')}
              </ConfirmButton>
            )}
          </div>
          <p className="text-xs tracking-[0.2em] text-dim">
            {t('jobs.panel.online', { n: o.online.length })}
          </p>
          <ul role="list" className="divide-y divide-edge text-sm">
            {o.online.map((m) => (
              <li
                key={m.name}
                className="flex flex-wrap items-center justify-between gap-2 py-1"
              >
                <span>{m.name}</span>
                <span className="text-cyan">{m.grade}</span>
                {m.onDuty && (
                  <span className="text-dim">{t('jobs.panel.onDuty')}</span>
                )}
              </li>
            ))}
          </ul>
          {o.announcements.map((a) => (
            <p
              key={a.at + a.text}
              className="text-sm normal-case"
            >{`${new Date(a.at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })} · ${a.text}`}</p>
          ))}
          {o.canAnnounce && (
            <div className="flex gap-2">
              <TextInput
                aria-label={t('jobs.panel.announce')}
                placeholder={t('jobs.panel.announce')}
                maxLength={ANNOUNCE_MAX}
                value={drafts[o.id] ?? ''}
                onChange={(e) =>
                  setDrafts({
                    ...drafts,
                    [o.id]: e.target.value.slice(0, ANNOUNCE_MAX),
                  })
                }
              />
              <Button
                disabled={busy || !(drafts[o.id] ?? '').trim()}
                onClick={() => {
                  onAction({
                    op: 'announce',
                    orgId: o.id,
                    text: (drafts[o.id] ?? '').trim(),
                  });
                  setDrafts({ ...drafts, [o.id]: '' });
                }}
              >
                {t('jobs.panel.post')}
              </Button>
            </div>
          )}
        </article>
      ))}
      {panel.bills.length > 0 && (
        <section className="space-y-2">
          <TitleFrame title={t('jobs.panel.bills')} />
          <AccountChoice
            accounts={panel.accounts}
            value={payFrom}
            onChange={setFrom}
            t={t}
          />
          <table className="w-full text-left text-sm">
            <thead className="text-xs tracking-[0.2em] text-dim">
              <tr>
                <th scope="col">{t('jobs.panel.colObject')}</th>
                <th scope="col">{t('jobs.panel.colAmount')}</th>
                <th scope="col">{t('jobs.panel.colActions')}</th>
              </tr>
            </thead>
            <tbody>
              {panel.bills.map((b) => (
                <tr key={b.id} className="border-t border-edge">
                  <td className="py-1">{`${t(`jobs.kind.${b.kind}`)} · ${b.org} · ${b.reason}`}</td>
                  <td className="text-cyan">{money(b.amount)}</td>
                  <td>
                    <Button
                      disabled={busy || !payFrom}
                      onClick={() =>
                        onAction({ op: 'pay', billId: b.id, from: payFrom })
                      }
                    >
                      {t('jobs.pay')}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {error && <StatusLine status={{ kind: 'error', text: error }} />}
    </Frame>
  );
}

/** The lot 6 window the client asked for (view.jobs). */
export function JobsWindow({ view }: { view: JobsView }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [panel, setPanel] = useState<PanelView | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      close();
    }
    window.addEventListener('keydown', onKey);
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.removeEventListener('keydown', onKey);
      clearInterval(timer);
    };
  }, []);
  const refresh = () =>
    server.jobs.panel
      .call()
      .then(setPanel)
      .catch(() => setError(t('jobs.failed')));
  useEffect(() => {
    if (view.mode === 'panel') void refresh();
  }, [view.mode]);

  async function run(call: () => Promise<JobsReply>, done?: () => void) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const r = await call();
      if (r.ok) done?.();
      else setError(refusal(t, r));
    } catch {
      setError(t('jobs.failed'));
    } finally {
      setBusy(false);
    }
  }

  if (view.mode === 'interact') {
    return (
      <InteractView
        menu={view.menu}
        t={t}
        busy={busy}
        error={error}
        onAct={(kind, orgId, amount, reason) =>
          void run(
            () =>
              server.jobs.act.call({
                targetId: view.menu.targetId,
                kind,
                orgId,
                ...(amount === undefined ? {} : { amount }),
                ...(reason === undefined ? {} : { reason }),
              }),
            close,
          )
        }
      />
    );
  }
  if (view.mode === 'prompt') {
    return (
      <PromptView
        key={view.proposal.id}
        proposal={view.proposal}
        t={t}
        busy={busy}
        error={error}
        now={now}
        onAnswer={(answer, from) =>
          void run(
            () =>
              server.jobs.answer.call({
                proposalId: view.proposal.id,
                answer,
                ...(from ? { from } : {}),
              }),
            close,
          )
        }
      />
    );
  }
  return (
    <PanelBody
      panel={panel}
      t={t}
      busy={busy}
      error={error}
      onAction={(a) =>
        void run(
          () => {
            switch (a.op) {
              case 'order':
                return server.jobs.order.call({ orgId: a.orgId, dir: a.dir });
              case 'leave':
                return server.jobs.leave.call({ orgId: a.orgId });
              case 'announce':
                return server.jobs.announce.call({
                  orgId: a.orgId,
                  text: a.text,
                });
              case 'pay':
                return server.jobs.pay.call({ billId: a.billId, from: a.from });
            }
          },
          () => void refresh(),
        )
      }
    />
  );
}
