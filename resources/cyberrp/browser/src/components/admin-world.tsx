import { useCallback, useEffect, useState } from 'react';
import { useT } from '../hooks/use-t';
import { server } from '../rpc/server';
import {
  canRemoveAll, checkedKinds, clampRadius, countToRemove, defaultRadius, formatDistance, formatTime, worldKinds,
  type KindFilter, type WorldEntityRow,
} from './admin-world-model';
import { Button, ErrorLine, Field } from './ui';
import { ConfirmButton } from './ui/feedback';
import { Slider, Toggle } from './ui/native';

export function AdminWorld() {
  const t = useT();
  const [radius, setRadius] = useState<number>(defaultRadius);
  const [kinds, setKinds] = useState<KindFilter>({ bag: true, vehicle: true, prop: true });
  const [rows, setRows] = useState<WorldEntityRow[] | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [removed, setRemoved] = useState<number>();
  const [loadedRadius, setLoadedRadius] = useState<number>();

  const load = useCallback(async (value: number) => {
    const clamped = clampRadius(String(value));
    setRadius(clamped);
    try {
      setRows(await server.adminTools.worldEntities.call({ radius: clamped }) as WorldEntityRow[] | null);
      setLoadedRadius(clamped);
    } catch {
      setError('admin.failed');
    }
  }, []);

  useEffect(() => { void load(defaultRadius); }, [load]);

  async function act(work: () => Promise<number | undefined>) {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    setRemoved(undefined);
    try {
      const count = await work();
      await load(radius);
      if (count !== undefined) setRemoved(count);
    } catch {
      setError('admin.failed');
    } finally {
      setBusy(false);
    }
  }

  const list = rows ?? [];
  const count = countToRemove(list, kinds);
  const selected = checkedKinds(kinds);

  const removable = canRemoveAll(list, kinds, String(radius), loadedRadius);

  if (rows === null) return <ErrorLine>{t('admin.world.forbidden')}</ErrorLine>;

  return (
    <div className="space-y-4">
      <form className="grid grid-cols-[12rem_auto] items-end gap-2" onSubmit={(event) => {
        event.preventDefault();
        void act(async () => undefined);
      }}>
        <Field as="div" label={t('admin.world.radius')}>
          <Slider label={t('admin.world.radius')} min={1} max={200} step={1} value={radius} onChange={setRadius} />
        </Field>
        <Button tone="ghost" type="submit" disabled={busy}>{t('admin.world.refresh')}</Button>
      </form>
      <fieldset className="flex flex-wrap gap-4">
        {worldKinds.map((kind) => (
          <label key={kind} className="flex items-center gap-2 text-sm normal-case tracking-normal">
            <span aria-hidden="true">{t(`admin.world.kinds.${kind}`)}</span>
            <Toggle size="sm" label={t(`admin.world.kinds.${kind}`)} value={kinds[kind]}
              onChange={(next) => setKinds({ ...kinds, [kind]: next })} />
          </label>
        ))}
      </fieldset>
      {rows === undefined ? (error ? null : <p className="text-sm text-dim">{t('common.loading')}</p>)
        : list.length === 0 ? <p className="text-sm text-dim">{t('admin.world.empty')}</p> : (
          <ul className="space-y-1">
            {list.map((row) => (
              <li key={row.id} className="grid grid-cols-[5rem_1fr_4rem_8rem_3rem_auto] items-center gap-2 text-sm normal-case tracking-normal">
                <span className="text-dim">{t(`admin.world.kinds.${row.kind}`)}</span>
                <span className="truncate">{row.label}</span>
                <span>{formatDistance(row.distance)}</span>
                <span className="truncate text-dim">{row.createdBy ?? ''}</span>
                <span className="text-dim">{formatTime(row.createdAt)}</span>
                <Button tone="danger" disabled={busy}
                  onClick={() => void act(async () =>
                    (await server.adminTools.removeWorldEntity.call(row.id)) ? 1 : undefined)}>
                  {t('admin.world.remove')}
                </Button>
              </li>
            ))}
          </ul>
        )}
      <ConfirmButton className="w-full" disabled={busy || !removable} resetKey={count}
        confirmLabel={t('admin.world.confirm', { n: count })}
        onConfirm={() => void act(async () => (await server.adminTools.removeWorldEntitiesNear.call({
          radius: loadedRadius ?? clampRadius(String(radius)), kinds: selected,
        })) ?? 0)}>{t('admin.world.removeAll')}</ConfirmButton>
      {error && <ErrorLine>{t(error)}</ErrorLine>}
      {removed !== undefined && <p role="status" className="text-sm text-neon">{t('admin.world.removed', { n: removed })}</p>}
    </div>
  );
}
