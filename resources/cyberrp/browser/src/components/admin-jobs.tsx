import { useCallback, useEffect, useRef, useState } from 'react';
import type { JobsAdminAction, JobsAdminResult, JobsGradeInput, JobsOrgView } from '../../../shared/admin-tools';
import { useT } from '../hooks/use-t';
import { client } from '../rpc/client';
import { server } from '../rpc/server';
import { searchCharacters } from './admin-people';
import { Button, Choices, Field, TextArea, TextInput } from './ui';
import { ConfirmButton, StatusLine } from './ui/feedback';
import { ArrowSelector, Toggle } from './ui/native';
import { PersonPicker, type PersonOption } from './ui/person-picker';

/** One grade per line, lowest first: `name;salary;right,right`. The line number is the rank. */
export function parseGrades(text: string): JobsGradeInput[] | undefined {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  if (!lines.length) return undefined;
  const out: JobsGradeInput[] = [];
  for (const [rank, line] of lines.entries()) {
    const [name = '', salary = '0', rights = ''] = line.split(';').map(x => x.trim());
    if (!name || !/^\d+$/.test(salary)) return undefined;
    out.push({ rank, name, salary: Number(salary), rights: rights ? rights.split(',').map(r => r.trim()).filter(Boolean) : [] });
  }
  return out;
}
export const formatGrades = (grades: JobsGradeInput[]) =>
  [...grades].sort((a, b) => a.rank - b.rank).map(g => `${g.name};${g.salary};${g.rights.join(',')}`).join('\n');

type Result = Required<Pick<JobsAdminResult, 'ok'>> & JobsAdminResult;

/** The organisations and what the pages of Economy do to them; the column and the pages share one state. */
export function useJobsAdmin(onCreated?: (orgId: number) => void) {
  const t = useT();
  const text = useRef(t);
  text.current = t;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [status, setStatus] = useState<string>();
  const [orgs, setOrgs] = useState<JobsOrgView[]>([]);
  const [selected, setSelectedOrg] = useState<number>();
  /** The organisation whose members and bills were asked for last; an older answer is dropped. */
  const asked = useRef<number | undefined>(undefined);
  const [members, setMembers] = useState<NonNullable<JobsAdminResult['members']>>([]);
  const [terminals, setTerminals] = useState<NonNullable<JobsAdminResult['terminals']>>([]);
  const [bills, setBills] = useState<NonNullable<JobsAdminResult['bills']>>([]);

  const call = useCallback(async (action: JobsAdminAction): Promise<Result | undefined> => {
    try {
      const res = await server.adminTools.jobs.call(action) as Result;
      if (!res.ok) setError(res.message ?? text.current('admin.refused'));
      return res;
    } catch {
      setError(text.current('admin.failed'));
      return undefined;
    }
  }, []);
  const org = orgs.find(o => o.id === selected);
  const setSelected = useCallback((orgId: number | undefined) => {
    if (orgId !== asked.current) { setMembers([]); setBills([]); }
    setSelectedOrg(orgId);
  }, []);

  const refresh = useCallback(async (orgId = selected) => {
    const [o, term] = await Promise.all([call({ action: 'jobs.orgs.list' }), call({ action: 'jobs.terminals.list' })]);
    if (o?.orgs) setOrgs(o.orgs);
    if (term?.terminals) setTerminals(term.terminals);
    if (orgId !== undefined) {
      if (asked.current !== orgId) { setMembers([]); setBills([]); }
      asked.current = orgId;
      const [m, b] = await Promise.all([call({ action: 'jobs.members.list', orgId }), call({ action: 'jobs.bills.list', orgId })]);
      if (asked.current !== orgId) return;
      setMembers(m?.members ?? []);
      setBills(b?.bills ?? []);
    }
  }, [call, selected]);
  useEffect(() => { void refresh(); }, [refresh]);

  async function act(action: JobsAdminAction, done = 'admin.jobs.done') {
    if (busy) return;
    setBusy(true); setError(undefined); setStatus(undefined);
    try {
      const r = await call(action);
      if (r?.ok) {
        setStatus(t(done));
        await refresh(r.orgId ?? selected);
        if (r.orgId) setSelectedOrg(r.orgId);
        if (action.action === 'jobs.orgs.create' && r.orgId) onCreated?.(r.orgId);
      }
    } finally { setBusy(false); }
  }

  return { orgs, org, selected, setSelected, members, terminals, bills, busy, error, status, setError, act };
}
export type JobsAdmin = ReturnType<typeof useJobsAdmin>;

export function JobsMessages({ jobs }: { jobs: JobsAdmin }) {
  return (
    <>
      <StatusLine status={jobs.error ? { kind: 'error', text: jobs.error } : undefined} />
      <StatusLine status={jobs.status ? { kind: 'success', text: jobs.status } : undefined} />
    </>
  );
}

/** The sheet of one organisation: facts, members, grades, bills and closing. */
export function JobsOrgSheet({ jobs, org }: { jobs: JobsAdmin; org: JobsOrgView }) {
  const t = useT();
  const { busy, act, members, bills } = jobs;
  const [grades, setGrades] = useState(() => formatGrades(org.grades));
  const [newMember, setNewMember] = useState<PersonOption[]>([]);
  const facts: [string, string][] = [
    [t('admin.jobs.kind'), t(`admin.jobs.kind.${org.kind}`)],
    [t('admin.jobs.authority'), t(org.authority ? 'admin.jobs.yes' : 'admin.jobs.no')],
    [t('admin.jobs.account'), org.accountNumber ? `${org.accountNumber} (${org.balance ?? 0} €$)` : '-'],
  ];

  return (
    <section aria-label={org.name} className="space-y-4">
      <p className="text-lg text-neon">{org.name}{org.closed ? ` · ${t('admin.jobs.closed')}` : ''}</p>
      <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-dim">{label}</dt>
            <dd className="text-cyan">{value}</dd>
          </div>
        ))}
      </dl>
      {!org.closed && (
        <>
          <ul className="space-y-1 text-sm">
            {members.map(m => (
              <li key={m.characterId} className="flex flex-wrap items-center gap-2">
                <span>{`#${m.characterId} ${m.name}${m.online ? ' · ' + t('admin.jobs.online') : ''}${m.onDuty ? ' · ' + t('admin.jobs.onDuty') : ''}`}</span>
                <Choices value={m.rank} disabled={busy}
                  onChange={rank => void act({ action: 'jobs.members.rank', orgId: org.id, characterId: m.characterId, rank })}
                  options={org.grades.map(g => ({ value: g.rank, label: `${g.rank} · ${g.name}` }))} />
                <Button tone="ghost" disabled={busy} onClick={() => void act({ action: 'jobs.members.boss', orgId: org.id, characterId: m.characterId })}>{t('admin.jobs.boss')}</Button>
                <ConfirmButton disabled={busy} resetKey={m.characterId} onConfirm={() => void act({ action: 'jobs.members.remove', orgId: org.id, characterId: m.characterId })}>{t('admin.jobs.remove')}</ConfirmButton>
              </li>
            ))}
          </ul>
          <div className="space-y-2">
            <PersonPicker label={t('admin.jobs.newMember')} search={searchCharacters} value={newMember} onChange={setNewMember} disabled={busy} />
            <Button disabled={busy || !newMember[0]} onClick={() => {
              const characterId = newMember[0]?.id;
              if (characterId !== undefined) void act({ action: 'jobs.members.add', orgId: org.id, characterId });
            }}>{t('admin.jobs.add')}</Button>
          </div>
          <Field label={t('admin.jobs.grades')} hint={t('admin.jobs.gradesHint')}>
            <TextArea rows={5} value={grades} onChange={e => setGrades(e.target.value)} />
          </Field>
          <div className="flex gap-2">
            <Button disabled={busy || !parseGrades(grades)} onClick={() => void act({ action: 'jobs.grades.set', orgId: org.id, grades: parseGrades(grades)! })}>{t('admin.jobs.saveGrades')}</Button>
            <ConfirmButton disabled={busy} resetKey={org.id} onConfirm={() => void act({ action: 'jobs.orgs.close', orgId: org.id })}>{t('admin.jobs.close')}</ConfirmButton>
          </div>
          {bills.length > 0 && <h3 className="text-sm tracking-[0.2em] text-dim">{t('admin.jobs.bills')}</h3>}
          <ul className="space-y-1 text-sm">
            {bills.map(b => (
              <li key={b.id} className="flex flex-wrap items-center gap-2">
                <span>{`${b.at} · ${b.kind} · ${b.debtor} · ${b.amount} €$ · ${b.reason} · ${b.state}`}</span>
                {b.state === 'due' && <ConfirmButton tone="ghost" disabled={busy} resetKey={b.id} onConfirm={() => void act({ action: 'jobs.bills.cancel', billId: b.id })}>{t('admin.jobs.cancel')}</ConfirmButton>}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** The terminals page: make the computer in front of the admin a terminal, or remove one. */
export function JobsTerminals({ jobs }: { jobs: JobsAdmin }) {
  const t = useT();
  const { busy, act, orgs, selected, terminals, setError } = jobs;
  const [terminalRole, setTerminalRole] = useState<'org' | 'agency'>('org');
  const [picked, setPicked] = useState<number>();
  const openOrgs = orgs.filter(o => !o.closed);
  const orgId = openOrgs.find(o => o.id === (picked ?? selected))?.id;

  async function makeTerminal() {
    const position = await client.jobsUi.computer.call().catch(() => null);
    if (!position) { setError(t('admin.jobs.noComputer')); return; }
    await act({ action: 'jobs.terminals.make', role: terminalRole, ...(terminalRole === 'org' ? { orgId } : {}), position });
  }

  return (
    <section aria-label={t('admin.jobs.terminals')} className="space-y-3">
      <p className="text-sm text-dim">{t('admin.jobs.terminalsHint')}</p>
      <Field as="div" label={t('admin.jobs.terminalRole')}>
        <ArrowSelector<'org' | 'agency'> label={t('admin.jobs.terminalRole')} value={terminalRole} onChange={setTerminalRole}
          options={[{ value: 'org' as const, label: t('admin.jobs.role.org') }, { value: 'agency' as const, label: t('admin.jobs.role.agency') }]} />
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={busy || (terminalRole === 'org' && orgId === undefined)} onClick={() => void makeTerminal()}>{t('admin.jobs.make')}</Button>
      </div>
      {terminalRole === 'org' && (
        <div className="space-y-2">
          <p className="text-sm text-dim">{t('admin.jobs.terminalOrg')}</p>
          <Choices<number> label={t('admin.jobs.terminalOrg')} value={orgId ?? -1} onChange={setPicked} disabled={busy}
            options={openOrgs.map(o => ({ value: o.id, label: o.name }))} />
        </div>
      )}
      <ul className="space-y-1 text-sm">
        {terminals.map(m => (
          <li key={m.id} className="flex flex-wrap items-center gap-2">
            <span>{`${t(`admin.jobs.role.${m.role}`)}${m.orgName ? ' · ' + m.orgName : ''} · ${m.distance === null ? '-' : m.distance + ' m'}`}</span>
            <Button tone="danger" disabled={busy} onClick={() => void act({ action: 'jobs.terminals.remove', id: m.id })}>{t('admin.jobs.remove')}</Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The creation form of a new organisation. */
export function JobsCreate({ jobs }: { jobs: JobsAdmin }) {
  const t = useT();
  const { busy, act } = jobs;
  const [create, setCreate] = useState({ kind: 'company' as JobsOrgView['kind'], name: '', authority: false, grades: 'Employé;400;\nPatron;1000;recruit,promote,fire,announce,invoice,account,salaries' });

  return (
    <section aria-label={t('admin.jobs.create')} className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Choices value={create.kind} onChange={kind => setCreate({ ...create, kind, authority: false })}
          options={(['company', 'free', 'faction'] as const).map(k => ({ value: k, label: t(`admin.jobs.kind.${k}`) }))} />
        <TextInput placeholder={t('admin.jobs.name')} maxLength={64} value={create.name} onChange={e => setCreate({ ...create, name: e.target.value })} />
        {create.kind === 'company' && <label className="flex items-center gap-2 text-sm">
          <span aria-hidden="true">{t('admin.jobs.authority')}</span>
          <Toggle size="sm" label={t('admin.jobs.authority')} value={create.authority} onChange={authority => setCreate({ ...create, authority })} />
        </label>}
      </div>
      <TextArea rows={4} value={create.grades} onChange={e => setCreate({ ...create, grades: e.target.value })} />
      <Button disabled={busy || !create.name.trim() || !parseGrades(create.grades)}
        onClick={() => void act({ action: 'jobs.orgs.create', kind: create.kind, name: create.name.trim(), authority: create.authority, grades: parseGrades(create.grades)! })}>
        {t('admin.jobs.createBtn')}
      </Button>
    </section>
  );
}
