import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { BankAccountView, BankAction, BankHistoryRow, BankMachineView, BankResult } from '../../../shared/admin-tools';
import { useT } from '../hooks/use-t';
import { server } from '../rpc/server';
import { Button, Field, TextInput } from './ui';
import { ConfirmButton, StatusLine } from './ui/feedback';

function formatAt(iso: string) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString();
}

/** The Economy pages backed by the bank: the accounts (with the company account forms) or the machines. */
export function AdminBank({ page }: { page: 'accounts' | 'machines' }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [status, setStatus] = useState<string>();
  const text = useRef(t);
  text.current = t;

  const call = useCallback(async (action: BankAction): Promise<BankResult | undefined> => {
    try {
      const res = await server.adminTools.bank.call(action) as BankResult;
      if (!res.ok) setError(res.message ?? text.current('admin.refused'));
      return res;
    } catch {
      setError(text.current('admin.failed'));
      return undefined;
    }
  }, []);

  async function act<T>(work: () => Promise<T>): Promise<T | undefined> {
    if (busy) return undefined;
    setBusy(true);
    setError(undefined);
    setStatus(undefined);
    try { return await work(); } finally { setBusy(false); }
  }

  return (
    <div className="space-y-8">
      {page === 'machines' ? <Machines call={call} act={act} /> : (
        <>
          <Accounts call={call} act={act} setStatus={setStatus} setError={setError} busy={busy} />
          <Company call={call} act={act} setStatus={setStatus} setError={setError} busy={busy} />
        </>
      )}
      <StatusLine status={error ? { kind: 'error', text: error } : undefined} />
      <StatusLine status={status ? { kind: 'success', text: status } : undefined} />
    </div>
  );
}

type Shared = {
  call: (action: BankAction) => Promise<BankResult | undefined>;
  act: <T>(work: () => Promise<T>) => Promise<T | undefined>;
};
type WithStatus = Shared & { setStatus: (text: string | undefined) => void; setError: (text: string | undefined) => void; busy: boolean };

function Machines({ call, act }: Shared) {
  const t = useT();
  const [machines, setMachines] = useState<BankMachineView[]>();

  const run = useCallback(async (action: BankAction) => {
    const res = await act(() => call(action));
    if (res?.ok && res.machines) setMachines(res.machines);
  }, [act, call]);

  useEffect(() => {
    void call({ action: 'bank.machines.list' }).then((res) => { if (res?.ok) setMachines(res.machines ?? []); });
  }, [call]);

  return (
    <section aria-label={t('admin.bank.machines')} className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm tracking-widest text-neon">{t('admin.bank.machines')}</h2>
        <Button tone="ghost" onClick={() => void run({ action: 'bank.machines.list' })}>{t('admin.bank.refresh')}</Button>
      </div>
      {machines === undefined ? <p className="text-sm text-dim">{t('common.loading')}</p>
        : machines.length === 0 ? <p className="text-sm text-dim">{t('admin.bank.empty')}</p> : (
          <ul className="max-h-80 space-y-2 overflow-y-auto">
            {machines.map((m) => (
              <li key={m.id} className="space-y-1 border border-line p-2 text-sm normal-case tracking-normal">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{m.id}</span>
                  <span className="text-dim">{t(`admin.bank.source.${m.source}`)} · {t(`admin.bank.role.${m.role}`)}</span>
                  {!m.enabled && <span className="text-hot">{t('admin.bank.disabled')}</span>}
                  <span className="ml-auto text-dim">{m.distance === null ? '—' : `${m.distance} m`}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button tone="ghost" onClick={() => void run({ action: 'bank.machines.teleport', id: m.id })}>
                    {t('admin.bank.teleport')}
                  </Button>
                  {m.source === 'drop_point' && (
                    <>
                      <Button tone="ghost" onClick={() => void run({ action: 'bank.machines.dropPoint', id: m.id, enabled: !m.enabled })}>
                        {t(m.enabled ? 'admin.bank.disable' : 'admin.bank.enable')}
                      </Button>
                      <Button tone="ghost" onClick={() => void run({
                        action: 'bank.machines.dropPoint', id: m.id, role: m.role === 'atm' ? 'counter' : 'atm',
                      })}>{t(m.role === 'atm' ? 'admin.bank.toCounter' : 'admin.bank.toAtm')}</Button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}

function Accounts({ call, act, setStatus, setError, busy }: WithStatus) {
  const t = useT();
  const [query, setQuery] = useState('');
  const [accounts, setAccounts] = useState<BankAccountView[]>();
  const [selected, setSelected] = useState<string>();
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [history, setHistory] = useState<{ rows: BankHistoryRow[]; more: boolean; offset: number }>();

  const find = useCallback(async (text: string) => {
    const res = await act(() => call({ action: 'bank.accounts.find', query: text }));
    if (res?.ok) setAccounts(res.accounts ?? []);
  }, [act, call]);

  async function showHistory(number: string, offset: number) {
    const res = await act(() => call({ action: 'bank.accounts.history', number, offset }));
    if (res?.ok) setHistory({ rows: res.history ?? [], more: res.more === true, offset });
  }

  async function adjust(number: string) {
    const value = Number(amount);
    if (amount.trim() === '' || !Number.isSafeInteger(value) || value === 0) { setError(t('admin.bank.invalidAmount')); return; }
    const res = await act(() => call({ action: 'bank.accounts.adjust', number, amount: value, reason }));
    if (!res?.ok) return;
    setStatus(t('admin.bank.adjusted', { balance: res.balance ?? 0 }));
    setAmount('');
    setReason('');
    void find(query);
    if (history) void showHistory(number, 0);
  }

  return (
    <section aria-label={t('admin.bank.accounts')} className="space-y-3">
      <h2 className="text-sm tracking-widest text-neon">{t('admin.bank.accounts')}</h2>
      <form className="grid grid-cols-[1fr_auto] items-end gap-2"
        onSubmit={(event: FormEvent) => { event.preventDefault(); setSelected(undefined); setHistory(undefined); void find(query); }}>
        <Field label={t('admin.bank.query')}>
          <TextInput value={query} maxLength={128} onChange={(event) => setQuery(event.target.value)} />
        </Field>
        <Button type="submit" disabled={busy}>{t('admin.bank.search')}</Button>
      </form>
      {accounts?.length === 0 && <p className="text-sm text-dim">{t('admin.bank.noResult')}</p>}
      <ul className="space-y-2">
        {accounts?.map((a) => (
          <li key={a.number} className="space-y-2 border border-line p-2 text-sm normal-case tracking-normal">
            <button type="button" className="flex w-full flex-wrap items-center gap-2 text-left"
              onClick={() => { setSelected(selected === a.number ? undefined : a.number); setHistory(undefined); }}>
              <span className="font-semibold">{a.number}</span>
              <span className="text-dim">{a.label ?? a.holders.map((h) => h.name).join(', ')}</span>
              {a.closed && <span className="text-hot">{t('admin.bank.closed')}</span>}
              <span className="ml-auto">{a.balance} €$</span>
            </button>
            {selected === a.number && (
              <div className="space-y-3">
                <p className="text-dim">{t('admin.bank.holders')} : {a.holders.map((h) => `${h.name} (#${h.id})`).join(', ') || '—'}</p>
                <form className="grid grid-cols-[10rem_1fr_auto] items-end gap-2"
                  onSubmit={(event: FormEvent) => { event.preventDefault(); void adjust(a.number); }}>
                  <Field label={t('admin.bank.amount')}>
                    <TextInput inputMode="numeric" value={amount} onChange={(event) => setAmount(event.target.value)} />
                  </Field>
                  <Field label={t('admin.bank.reason')}>
                    <TextInput value={reason} maxLength={120} onChange={(event) => setReason(event.target.value)} />
                  </Field>
                  <Button type="submit" disabled={busy}>{t('admin.bank.adjust')}</Button>
                </form>
                <Button tone="ghost" disabled={busy} onClick={() => void showHistory(a.number, 0)}>{t('admin.bank.history')}</Button>
                {history && (
                  <div className="space-y-1">
                    {history.rows.length === 0 && <p className="text-dim">{t('admin.bank.noHistory')}</p>}
                    <ul className="space-y-1">
                      {history.rows.map((row) => (
                        <li key={row.id} className="grid grid-cols-[9rem_8rem_6rem_6rem_1fr] gap-2">
                          <span className="text-dim">{formatAt(row.at)}</span>
                          <span>{row.kind}{row.counterpart ? ` ${row.counterpart}` : ''}</span>
                          <span>{row.amount}</span>
                          <span className="text-dim">{row.balanceAfter}</span>
                          <span className="truncate text-dim">{row.reason ?? ''}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="flex gap-2">
                      <Button tone="ghost" disabled={busy || history.offset === 0}
                        onClick={() => void showHistory(a.number, Math.max(0, history.offset - 20))}>{t('admin.bank.newer')}</Button>
                      <Button tone="ghost" disabled={busy || !history.more}
                        onClick={() => void showHistory(a.number, history.offset + 20)}>{t('admin.bank.older')}</Button>
                    </div>
                  </div>
                )}
                {a.kind === 'company' && !a.closed && (
                  <HoldersForm key={a.number} account={a} call={call} act={act} setStatus={setStatus} setError={setError} busy={busy}
                    onSaved={() => void find(query)} />
                )}
                {a.kind === 'company' && !a.closed && (
                  <CloseCompanyForm key={`close-${a.number}`} account={a} call={call} act={act} setStatus={setStatus} setError={setError}
                    busy={busy} onClosed={() => void find(query)} />
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function HoldersForm({ account, call, act, setStatus, setError, busy, onSaved }: WithStatus & { account: BankAccountView; onSaved: () => void }) {
  const t = useT();
  const [picked, setPicked] = useState(account.holders);
  return (
    <form className="grid grid-cols-[1fr_auto] items-end gap-2" onSubmit={(event: FormEvent) => {
      event.preventDefault();
      const holders = picked.map((h) => h.id);
      if (holders.length === 0) { setError(t('admin.bank.invalidHolders')); return; }
      void act(() => call({ action: 'bank.company.holders', number: account.number, holders })).then((res) => {
        if (res?.ok) { setStatus(t('admin.bank.done')); onSaved(); }
      });
    }}>
      <HolderPicker value={picked} onChange={setPicked} call={call} />
      <Button type="submit" disabled={busy}>{t('admin.bank.companySave')}</Button>
    </form>
  );
}

function CloseCompanyForm({ account, call, act, setStatus, busy, onClosed }: WithStatus & { account: BankAccountView; onClosed: () => void }) {
  const t = useT();
  const [reason, setReason] = useState('');
  return (
    // The close button asks for a second click; Enter alone never closes the account.
    <form className="grid grid-cols-[1fr_auto] items-end gap-2" onSubmit={(event: FormEvent) => event.preventDefault()}>
      <Field label={t('admin.bank.reason')} hint={t('admin.bank.companyCloseHint')}>
        <TextInput value={reason} maxLength={120} onChange={(event) => setReason(event.target.value)} />
      </Field>
      <ConfirmButton disabled={busy} resetKey={account.number} onConfirm={() => {
        void act(() => call({ action: 'bank.company.close', number: account.number, reason })).then((res) => {
          if (res?.ok) { setStatus(t('admin.bank.companyClosed', { number: account.number })); setReason(''); onClosed(); }
        });
      }}>{t('admin.bank.companyClose')}</ConfirmButton>
    </form>
  );
}

function Company({ call, act, setStatus, setError, busy }: WithStatus) {
  const t = useT();
  const [label, setLabel] = useState('');
  const [picked, setPicked] = useState<Person[]>([]);
  return (
    <section aria-label={t('admin.bank.company')} className="space-y-3">
      <h2 className="text-sm tracking-widest text-neon">{t('admin.bank.company')}</h2>
      <form className="grid grid-cols-[12rem_1fr_auto] items-end gap-2" onSubmit={(event: FormEvent) => {
        event.preventDefault();
        const holders = picked.map((h) => h.id);
        if (holders.length === 0) { setError(t('admin.bank.invalidHolders')); return; }
        void act(() => call({ action: 'bank.company.open', label, holders })).then((res) => {
          if (res?.ok) { setStatus(t('admin.bank.opened', { number: res.number ?? '' })); setLabel(''); setPicked([]); }
        });
      }}>
        <Field label={t('admin.bank.companyLabel')}>
          <TextInput value={label} maxLength={64} onChange={(event) => setLabel(event.target.value)} />
        </Field>
        <HolderPicker value={picked} onChange={setPicked} call={call} />
        <Button type="submit" disabled={busy}>{t('admin.bank.companyOpen')}</Button>
      </form>
    </section>
  );
}

type Person = { id: number; name: string };

/** Search-as-you-type character picker: chips show names, the ids are what gets sent. */
function HolderPicker({ value, onChange, call }: {
  value: Person[];
  onChange: (next: Person[]) => void;
  call: (action: BankAction) => Promise<BankResult | undefined>;
}) {
  const t = useT();
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<Person[]>([]);

  useEffect(() => {
    const text = query.trim();
    if (!text) { setMatches([]); return; }
    let live = true;
    const timer = setTimeout(() => {
      void call({ action: 'bank.characters.find', query: text }).then((res) => { if (live) setMatches(res?.characters ?? []); });
    }, 250);
    return () => { live = false; clearTimeout(timer); };
  }, [query, call]);

  const choices = matches.filter((m) => !value.some((v) => v.id === m.id));
  return (
    <div className="space-y-2">
      <Field label={t('admin.bank.companyHolders')}>
        <TextInput value={query} placeholder={t('admin.bank.holderSearch')} onChange={(event) => setQuery(event.target.value)} />
      </Field>
      {choices.length > 0 && (
        <ul className="max-h-40 overflow-y-auto border border-line">
          {choices.map((m) => (
            <li key={m.id}>
              <button type="button" className="w-full px-3 py-1.5 text-left text-sm normal-case tracking-normal hover:text-neon"
                onClick={() => { onChange([...value, m]); setQuery(''); setMatches([]); }}>
                {m.name} (#{m.id})
              </button>
            </li>
          ))}
        </ul>
      )}
      <ul className="flex flex-wrap gap-2">
        {value.map((p) => (
          <li key={p.id} className="flex items-center gap-1 border border-neon px-2 py-1 text-sm normal-case tracking-normal">
            {p.name} (#{p.id})
            <button type="button" aria-label={`${t('admin.bank.removeHolder')} ${p.name}`} className="text-hot"
              onClick={() => onChange(value.filter((v) => v.id !== p.id))}>×</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
