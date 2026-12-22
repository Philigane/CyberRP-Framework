import { useEffect, useState } from 'react';
import type { AdminDoorAction, AdminDoorResult } from '../../../server/src/doors/schema';
import { useT } from '../hooks/use-t';
import { client } from '../rpc/client';
import { server } from '../rpc/server';
import { searchCharactersOrOrgs } from './admin-people';
import { Button, Field, TextInput } from './ui';
import { ConfirmButton, StatusLine } from './ui/feedback';
import { Slider } from './ui/native';
import { PersonPicker, type PersonOption } from './ui/person-picker';

type View = Omit<AdminDoorResult, 'ok'>;
export function AdminDoors({ initial = {} }: { initial?: View }) {
  const t = useT();
  const [target, setTarget] = useState(initial.target);
  const [assigned, setAssigned] = useState(initial.assigned);
  const [rows, setRows] = useState(initial.rows ?? []);
  const [owner, setOwner] = useState<PersonOption[]>([]);
  const [label, setLabel] = useState('');
  const [rank, setRank] = useState('0');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [radius, setRadius] = useState(60);

  const chosen = owner[0];

  async function request(action: AdminDoorAction) {
    const result = await server.adminTools.doors.call(action);
    if (!result?.ok) throw Error(result?.reason ?? 'failed');
    return result;
  }

  async function refresh(action?: AdminDoorAction) {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      if (!action) {
        const aimed = await client.adminTools.aimedDoor.call();
        const result = await request({ action: 'doors.aimed', target: aimed });
        setTarget(result.target);
        setAssigned(result.assigned);
        setLabel(result.assigned?.label ?? '');
        // A new door defaults to the admin's own character, the most common case.
        const current = result.assigned?.owner;
        setOwner(
          current
            ? [{ ...current, name: `${t('admin.doors.' + current.kind)} #${current.id}` }]
            : result.self
              ? [{ kind: 'character', id: result.self, name: t('admin.doors.self', { id: result.self }) }]
              : [],
        );
        setRank(String(result.assigned?.minRank ?? 0));
      } else if (action.action !== 'doors.near') {
        const result = await request(action);
        if ('hash' in action && target?.hash === action.hash) {
          if (action.action === 'doors.assign') setAssigned(result.assigned);
          if (action.action === 'doors.unassign') setAssigned(null);
        }
      }
      const metres = Math.min(200, Math.max(1, radius));
      setRows((await request({ action: 'doors.near', radius: metres })).rows ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'failed');
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);

  return (
    <section className="space-y-3 border-t border-line pt-4">
      <h2 className="text-lg font-semibold text-neon">{t('admin.doors.title')}</h2>
      <div className="flex items-center gap-3">
        <Button tone="ghost" disabled={busy} onClick={() => void refresh()}>
          {t('admin.doors.aim')}
        </Button>
        <span className="text-sm">{target ? target.hash : t('admin.doors.noTarget')}</span>
      </div>
      {target && (
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!chosen) return;
            void refresh({
              action: 'doors.assign',
              hash: target.hash,
              ownerKind: chosen.kind === 'organization' ? 'organization' : 'character',
              ownerId: chosen.id,
              minRank: Number(rank),
              label,
            });
          }}
        >
          <PersonPicker
            label={t('admin.doors.owner')}
            search={searchCharactersOrOrgs}
            value={owner}
            onChange={setOwner}
            disabled={busy}
          />
          <div className="grid grid-cols-2 gap-2">
            {chosen?.kind === 'organization' && (
              <Field label={t('admin.doors.minRank')}>
                <TextInput type="number" min={0} value={rank} onChange={(e) => setRank(e.target.value)} />
              </Field>
            )}
            <Field label={t('admin.doors.label')}>
              <TextInput maxLength={64} value={label} onChange={(e) => setLabel(e.target.value)} />
            </Field>
          </div>
          <Button type="submit" disabled={busy || !chosen}>
            {t(assigned ? 'admin.doors.replace' : 'admin.doors.assign')}
          </Button>
        </form>
      )}
      <div className="grid grid-cols-[12rem_auto] items-end gap-2">
        <Field as="div" label={t('admin.world.radius')}>
          <Slider label={t('admin.world.radius')} min={1} max={200} step={1} value={radius} onChange={setRadius} />
        </Field>
        <Button
          tone="ghost"
          disabled={busy}
          onClick={() => void refresh({ action: 'doors.near', radius })}
        >
          {t('admin.doors.near')}
        </Button>
      </div>
      <StatusLine status={error ? { kind: 'error', text: t('admin.doors.refused.' + error) } : undefined} />
      {!busy && !rows.length && <p className="text-sm text-dim">{t('admin.doors.empty')}</p>}
      <ul className="space-y-2">
        {rows.map((row) => (
          <li key={row.hash} className="flex items-center gap-2 text-sm normal-case tracking-normal">
            <div className="min-w-0 flex-1">
              <p>
                {row.label || row.hash} · {row.distance.toFixed(1)} m · {t('admin.doors.' + row.state)}
              </p>
              <p className="text-dim">
                {t('admin.doors.' + row.owner.kind)} #{row.owner.id} · {row.ownerName}
                {row.owner.kind === 'organization' && ' · ' + t('admin.doors.minRank') + ' ' + row.minRank}
              </p>
            </div>
            <Button
              disabled={busy}
              onClick={() =>
                void refresh({
                  action: 'doors.setState',
                  hash: row.hash,
                  state: row.state === 'open' ? 'closed' : 'open',
                })
              }
            >
              {t(row.state === 'open' ? 'admin.doors.close' : 'admin.doors.unlock')}
            </Button>
            <ConfirmButton
              disabled={busy}
              resetKey={row.hash}
              onConfirm={() => void refresh({ action: 'doors.unassign', hash: row.hash })}
            >
              {t('admin.doors.remove')}
            </ConfirmButton>
          </li>
        ))}
      </ul>
    </section>
  );
}
