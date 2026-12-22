import { useCallback, useEffect, useRef, useState } from 'react';
import type { GarageAdminView, VehiclesAdminAction, VehiclesAdminResult } from '../../../shared/admin-tools';
import { useT } from '../hooks/use-t';
import { client } from '../rpc/client';
import { server } from '../rpc/server';
import { searchCharactersOrOrgs } from './admin-people';
import { Choice } from './choice';
import { Button, Choices, TextInput } from './ui';
import { ConfirmButton, StatusLine } from './ui/feedback';
import { PersonPicker, type PersonOption } from './ui/person-picker';

type Result = Required<Pick<VehiclesAdminResult, 'ok'>> & VehiclesAdminResult;
const digits = (s: string) => s.replace(/\D/g, '').slice(0, 9);
const emptyForm = { name: '', kind: 'public' as 'public' | 'private', owner: [] as PersonOption[], capacity: '4' };

/** The « Garages » page of the Economy family: a search, the matching garages in a list, the chosen sheet and the creation block. */
export function AdminGarages() {
  const t = useT();
  const text = useRef(t);
  text.current = t;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [status, setStatus] = useState<string>();
  const [garages, setGarages] = useState<GarageAdminView[]>([]);
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<number>();
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState<number>();

  const call = useCallback(async (action: VehiclesAdminAction): Promise<Result | undefined> => {
    try {
      const res = await server.adminTools.vehicles.call(action) as Result;
      if (!res.ok) setError(res.message ?? text.current('admin.refused'));
      return res;
    } catch {
      setError(text.current('admin.failed'));
      return undefined;
    }
  }, []);
  const refresh = useCallback(async () => {
    const res = await call({ action: 'vehicles.garages.list' });
    if (res?.garages) setGarages(res.garages);
  }, [call]);
  useEffect(() => { void refresh(); }, [refresh]);

  const needle = query.trim().toLowerCase();
  const matching = garages.filter(g => !needle || g.name.toLowerCase().includes(needle));
  // A garage the search no longer shows is never acted on: the sheet empties instead.
  const garage = matching.find(g => g.id === chosen);

  async function act(action: VehiclesAdminAction) {
    if (busy) return;
    setBusy(true); setError(undefined); setStatus(undefined);
    try {
      const r = await call(action);
      if (r?.ok) { setStatus(r.message ?? t('admin.vehicles.done')); await refresh(); }
    } finally { setBusy(false); }
  }
  async function save(id: number | undefined, fields: typeof emptyForm, withComputer: boolean, spawnHere = true) {
    const computer = withComputer ? await client.jobsUi.computer.call().catch(() => null) : undefined;
    if (withComputer && !computer) { setError(t('admin.jobs.noComputer')); return; }
    const picked = fields.owner[0];
    const owner = fields.kind === 'private' && picked
      ? { kind: picked.kind === 'organization' ? 'organization' as const : 'character' as const, id: picked.id }
      : null;
    await act({ action: 'vehicles.garages.save', ...(id !== undefined ? { id } : {}), name: fields.name.trim(), kind: fields.kind, owner,
      capacity: Number(fields.capacity || 0), spawnHere, ...(computer ? { computer } : {}) });
  }
  const formOf = (g: GarageAdminView) => ({
    name: g.name, kind: g.kind, owner: g.owner ? [{ ...g.owner, name: g.ownerName ?? `#${g.owner.id}` }] : [], capacity: String(g.capacity),
  });

  return (
    <section className="space-y-6" aria-label={t('admin.vehicles.garages')}>
      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-neon">{t('admin.vehicles.garages')}</h2>
        <p className="text-sm text-dim">{t('admin.vehicles.garagesHint')}</p>
        <TextInput placeholder={t('admin.garages.search')} aria-label={t('admin.garages.search')} maxLength={64} value={query} onChange={e => setQuery(e.target.value)} />
        {matching.length > 0
          ? <Choice label={t('admin.garages.list')} value={garage ? String(garage.id) : ''}
            options={[...(garage ? [] : [{ value: '', label: t('admin.garages.choose') }]), ...matching.map(g => ({ value: String(g.id), label: g.name }))]}
            choose={id => { if (id) setChosen(Number(id)); }} />
          : <p className="text-sm text-dim">{t('admin.garages.none')}</p>}
      </div>

      {garage
        ? (
          <div className="space-y-3" role="region" aria-label={garage.name}>
            <h3 className="text-base font-semibold text-neon">{`#${garage.id} ${garage.name}`}</h3>
            <p className="text-sm">{`${t(`admin.vehicles.kind.${garage.kind}`)}${garage.ownerName ? ' · ' + garage.ownerName : ''} · ${garage.stored}/${garage.kind === 'public' ? '∞' : garage.capacity} ${t('admin.vehicles.capacity')} · ${garage.terminals} ${t('admin.vehicles.terminals')} · ${garage.distance === null ? '-' : garage.distance + ' m'}`}</p>
            <div className="flex flex-wrap gap-2">
              <Button tone="ghost" disabled={busy} onClick={() => { setEditing(garage.id); setForm(formOf(garage)); }}>{t('admin.vehicles.edit')}</Button>
              <Button tone="ghost" disabled={busy} onClick={() => void save(garage.id, editing === garage.id ? form : formOf(garage), true)}>{t('admin.garages.terminalHere')}</Button>
              <ConfirmButton disabled={busy} resetKey={garage.id} onConfirm={() => {
                if (editing === garage.id) { setEditing(undefined); setForm(emptyForm); }
                void act({ action: 'vehicles.garages.remove', id: garage.id });
              }}>{t('admin.vehicles.remove')}</ConfirmButton>
            </div>
          </div>
        )
        : <p className="text-sm text-dim">{t('admin.garages.pick')}</p>}

      <div className="space-y-3" role="region" aria-label={t(editing === undefined ? 'admin.garages.create' : 'admin.vehicles.edit')}>
        <h3 className="text-base font-semibold text-neon">{t(editing === undefined ? 'admin.garages.create' : 'admin.vehicles.edit')}</h3>
        <div className="flex flex-wrap items-center gap-2">
          <TextInput placeholder={t('admin.vehicles.garageName')} maxLength={64} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
          <Choices value={form.kind} onChange={kind => setForm({ ...form, kind })}
            options={(['public', 'private'] as const).map(k => ({ value: k, label: t(`admin.vehicles.kind.${k}`) }))} />
          {form.kind === 'private' &&
            <TextInput inputMode="numeric" className="w-20" value={form.capacity} onChange={e => setForm({ ...form, capacity: digits(e.target.value).slice(0, 3) })} aria-label={t('admin.vehicles.capacity')} />}
        </div>
        {form.kind === 'private' &&
          <PersonPicker label={t('admin.vehicles.garageOwner')} search={searchCharactersOrOrgs} value={form.owner} onChange={owner => setForm({ ...form, owner })} disabled={busy} />}
        <div className="flex flex-wrap gap-2">
          {editing === undefined
            ? <Button disabled={busy || !form.name.trim()} onClick={() => void save(undefined, form, true)}>{t('admin.vehicles.makeGarage')}</Button>
            : <>
              <Button disabled={busy || !form.name.trim()} onClick={() => void save(editing, form, false, false)}>{t('admin.vehicles.saveGarage')}</Button>
              <Button tone="ghost" disabled={busy || !form.name.trim()} onClick={() => void save(editing, form, false, true)}>{t('admin.vehicles.spawnHere')}</Button>
              <Button tone="ghost" disabled={busy} onClick={() => { setEditing(undefined); setForm(emptyForm); }}>{t('admin.vehicles.newGarage')}</Button>
            </>}
        </div>
      </div>
      <StatusLine status={error ? { kind: 'error', text: error } : undefined} />
      <StatusLine status={status ? { kind: 'success', text: status } : undefined} />
    </section>
  );
}
