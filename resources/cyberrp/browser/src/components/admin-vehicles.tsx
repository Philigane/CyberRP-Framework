import { useCallback, useEffect, useRef, useState } from 'react';
import catalog from '../../../shared/admin-catalog.json';
import type { GarageAdminView, VehicleAdminCard, VehicleAdminRow, VehiclesAdminAction, VehiclesAdminResult } from '../../../shared/admin-tools';
import { useT } from '../hooks/use-t';
import { server } from '../rpc/server';
import { searchCharacters, searchPlayers, searchPlayersOrOrgs } from './admin-people';
import { Button, Choices, Field, TextInput } from './ui';
import { ConfirmButton, StatusLine } from './ui/feedback';
import { ArrowSelector } from './ui/native';
import { PersonPicker, type PersonOption } from './ui/person-picker';

type Result = Required<Pick<VehiclesAdminResult, 'ok'>> & VehiclesAdminResult;
type Translate = (key: string, vars?: Record<string, string | number>) => string;
const modelName = (id: string) => catalog.vehicles.find(m => m.id === id)?.name ?? id;
const rowLabel = (r: Pick<VehicleAdminRow, 'plate' | 'model' | 'owner' | 'location'>) => `${r.plate} · ${modelName(r.model)} · ${r.owner} · ${r.location}`;

/** The vehicle card: real co-owners with their trace, chips, last driver; every action asks the server. */
export function VehicleCard({ card, garages, busy, t, act }: {
  card: VehicleAdminCard; garages: GarageAdminView[]; busy: boolean; t: Translate;
  act(action: VehiclesAdminAction): void;
}) {
  const [coOwner, setCoOwner] = useState<PersonOption[]>([]);
  const [coName, setCoName] = useState('');
  const [chipTo, setChipTo] = useState<PersonOption[]>([]);
  const coId = coOwner[0]?.id;
  const chipId = chipTo[0]?.id;
  const [garageId, setGarageId] = useState<number | undefined>(garages[0]?.id);
  const plate = card.plate;
  return (
    <section className="space-y-3" aria-label={plate}>
      <h2 className="text-lg font-semibold text-neon">{`${modelName(card.model)} · ${plate}`}</h2>
      <p className="text-sm">{`${t('admin.vehicles.owner')} ${card.owner} · ${card.location}${card.locked ? ' · ' + t('admin.vehicles.locked') : ''} · ${t('admin.vehicles.minRank')} ${card.minRank}`}</p>
      {card.lastDriver && <p className="text-sm text-dim">{`${t('admin.vehicles.lastDriver')} ${card.lastDriver}`}</p>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy} onClick={() => act({ action: 'vehicles.lock', plate, locked: !card.locked })}>{t(card.locked ? 'admin.vehicles.unlock' : 'admin.vehicles.lock')}</Button>
        <Button tone="ghost" disabled={busy} onClick={() => act({ action: 'vehicles.goto', plate })}>{t('admin.vehicles.goto')}</Button>
        <Button tone="ghost" disabled={busy} onClick={() => act({ action: 'vehicles.move', plate, to: 'here' })}>{t('admin.vehicles.here')}</Button>
        <Button tone="ghost" disabled={busy} onClick={() => act({ action: 'vehicles.move', plate, to: 'impound' })}>{t('admin.vehicles.impound')}</Button>
        <Button tone="ghost" disabled={busy} onClick={() => act({ action: 'vehicles.move', plate, to: 'repair' })}>{t('admin.vehicles.repair')}</Button>
        <Button tone="ghost" disabled={busy} onClick={() => act({ action: 'vehicles.chips.relock', plate })}>{t('admin.vehicles.relock')}</Button>
        <ConfirmButton disabled={busy} resetKey={plate} confirmLabel={t('admin.vehicles.confirmDelete')} onConfirm={() => act({ action: 'vehicles.remove', plate })}>{t('admin.vehicles.delete')}</ConfirmButton>
      </div>
      {garages.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <Choices value={garageId ?? garages[0]!.id} onChange={v => setGarageId(Number(v))} options={garages.map(g => ({ value: g.id, label: g.name }))} />
          <Button tone="ghost" disabled={busy} onClick={() => act({ action: 'vehicles.move', plate, to: 'garage', garageId: garageId ?? garages[0]!.id })}>{t('admin.vehicles.toGarage')}</Button>
        </div>
      )}
      <h3 className="text-sm tracking-[0.2em] text-dim">{t('admin.vehicles.coOwners')}</h3>
      <ul className="space-y-1 text-sm">
        {card.coOwners.map(c => (
          <li key={c.characterId} className="flex flex-wrap items-center gap-2">
            <span>{`#${c.characterId} ${c.name} · « ${c.registeredName} » · ${c.origin}${c.trace ? ' · ' + c.trace : ''}`}</span>
            <Button tone="danger" disabled={busy} onClick={() => act({ action: 'vehicles.coOwners.remove', plate, characterId: c.characterId })}>{t('admin.vehicles.remove')}</Button>
          </li>
        ))}
      </ul>
      <PersonPicker label={t('admin.vehicles.coOwner')} search={searchCharacters} value={coOwner} disabled={busy}
        onChange={next => { setCoOwner(next); if (next[0]) setCoName(next[0].name); }} />
      <div className="flex flex-wrap gap-2">
        <TextInput placeholder={t('admin.vehicles.registeredName')} maxLength={64} value={coName} onChange={e => setCoName(e.target.value)} />
        <Button disabled={busy || coId === undefined || !coName.trim()}
          onClick={() => { if (coId !== undefined) act({ action: 'vehicles.coOwners.add', plate, characterId: coId, registeredName: coName.trim() }); }}>{t('admin.vehicles.add')}</Button>
      </div>
      <h3 className="text-sm tracking-[0.2em] text-dim">{t('admin.vehicles.chips')}</h3>
      <ul className="space-y-1 text-sm">
        {card.chips.map(c => (
          <li key={c.serial} className="flex flex-wrap items-center gap-2">
            <span className={c.valid ? '' : 'text-dim line-through'}>{`${c.serial} · ${c.issuedTo ?? '-'} · ${c.origin}`}</span>
            {c.valid && <ConfirmButton disabled={busy} resetKey={c.serial} onConfirm={() => act({ action: 'vehicles.chips.revoke', serial: c.serial })}>{t('admin.vehicles.revoke')}</ConfirmButton>}
          </li>
        ))}
      </ul>
      <PersonPicker label={t('admin.vehicles.chipHolder')} search={searchPlayers} value={chipTo} onChange={setChipTo} disabled={busy} />
      <Button disabled={busy || chipId === undefined}
        onClick={() => { if (chipId !== undefined) act({ action: 'vehicles.chips.give', plate, playerId: chipId }); }}>{t('admin.vehicles.giveChip')}</Button>
    </section>
  );
}

/** Catalog vehicles matching the text (name or id), at most 40: a native select shows one line in the game's browser. */
export function ModelList({ query, selected, onPick }: { query: string; selected: string; onPick(model: string): void }) {
  const q = query.trim().toLowerCase();
  const list = catalog.vehicles.filter(m => !q || m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q)).slice(0, 40);
  return (
    <ul className="grid max-h-48 grid-cols-2 gap-1 overflow-y-auto text-sm">
      {list.map(m => (
        <li key={m.id}>
          <button type="button" data-model={m.id} className={m.id === selected ? 'text-neon' : 'text-fg hover:text-neon'} onClick={() => onPick(m.id)}>{m.name}</button>
        </li>
      ))}
    </ul>
  );
}

export function AdminVehicles() {
  const t = useT();
  const text = useRef(t);
  text.current = t;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [status, setStatus] = useState<string>();
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<VehicleAdminRow[]>([]);
  const [card, setCard] = useState<VehicleAdminCard>();
  const [garages, setGarages] = useState<GarageAdminView[]>([]);
  const [give, setGive] = useState({ owner: [] as PersonOption[], model: catalog.vehicles[0]?.id ?? '' });
  const [modelQuery, setModelQuery] = useState('');
  const giveTo = give.owner[0];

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
  const refresh = useCallback(async (plate = card?.plate) => {
    const [s, g, c] = await Promise.all([call({ action: 'vehicles.search', query }), call({ action: 'vehicles.garages.list' }),
      plate ? call({ action: 'vehicles.card', plate }) : Promise.resolve(undefined)]);
    if (s?.vehicles) setRows(s.vehicles);
    if (g?.garages) setGarages(g.garages);
    setCard(c?.card);
  }, [call, query, card?.plate]);
  useEffect(() => { void refresh(); }, []);

  async function act(action: VehiclesAdminAction, plate = card?.plate) {
    if (busy) return;
    setBusy(true); setError(undefined); setStatus(undefined);
    try {
      const r = await call(action);
      if (r?.ok) { setStatus(r.message ?? t('admin.vehicles.done')); await refresh(action.action === 'vehicles.remove' ? undefined : r.plate ?? plate); }
    } finally { setBusy(false); }
  }
  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div className="flex gap-2">
          <TextInput placeholder={t('admin.vehicles.search')} maxLength={64} value={query} onChange={e => setQuery(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') void refresh(); }} />
          <Button disabled={busy} onClick={() => void refresh()}>{t('admin.vehicles.find')}</Button>
        </div>
        {/* The open card stays among the options (a vehicle just given may not match the search);
            once it is gone, the selector falls back to the first vehicle and opens its card. */}
        {(rows.length > 0 || card) && <Field as="div" label={t('admin.vehicles.list')}>
          <ArrowSelector label={t('admin.vehicles.list')} value={card?.plate ?? ''} onChange={plate => void refresh(plate)}
            options={[...rows, ...(card && !rows.some(r => r.plate === card.plate) ? [card] : [])]
              .map(r => ({ value: r.plate, label: rowLabel(r) }))} />
        </Field>}
      </section>

      {card && <VehicleCard card={card} garages={garages} busy={busy} t={t}
        act={a => void act(a)} />}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-neon">{t('admin.vehicles.give')}</h2>
        <PersonPicker label={t('admin.vehicles.owner')} search={searchPlayersOrOrgs} value={give.owner} onChange={owner => setGive({ ...give, owner })} disabled={busy} />
        <div className="flex flex-wrap items-center gap-2">
          <TextInput placeholder={t('admin.vehicles.model')} maxLength={64} value={modelQuery} onChange={e => setModelQuery(e.target.value)} />
          <span className="text-sm text-neon">{modelName(give.model)}</span>
          <Button disabled={busy || !giveTo} onClick={() => {
            if (giveTo) void act({ action: 'vehicles.give', owner: giveTo.kind === 'organization' ? 'org' : 'player', id: giveTo.id, model: give.model });
          }}>{t('admin.vehicles.giveBtn')}</Button>
        </div>
        <ModelList query={modelQuery} selected={give.model} onPick={model => setGive({ ...give, model })} />
      </section>
      <StatusLine status={error ? { kind: 'error', text: error } : undefined} />
      <StatusLine status={status ? { kind: 'success', text: status } : undefined} />
    </div>
  );
}
