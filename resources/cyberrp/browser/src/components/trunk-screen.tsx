import { useEffect, useState } from 'react';
import { useSnapshot } from 'valtio';
import type { InvView } from '../../../server/src/inventory/schemas';
import { useT } from '../hooks/use-t';
import { client } from '../rpc/client';
import { server } from '../rpc/server';
import { ui } from '../store/ui';
import { itemName } from './inventory/inventory-screen';
import { Button, ErrorLine, Panel, TextInput } from './ui';

type Entry = InvView['entries'][number];
export interface TrunkView { plate: string; label: string; weight: number; capacity: number; items: Entry[]; inventory: InvView }
type Reply = { ok: true; view?: TrunkView } | { ok: false; reason: string };

const close = () => { void server.vehicles.trunk.close.call().catch(() => {}); client.trunkUi.close.trigger(); };
const kg = (n: number) => (Math.round(n * 10) / 10).toLocaleString('fr-FR');

export function TrunkColumn({ title, weight, entries, view, names, action, onMove, busy }: {
  title: string; weight: string; entries: readonly Entry[]; view: InvView; names: Record<string, string>;
  action: string; busy: boolean; onMove(entry: Entry, n: number): void;
}) {
  const t = useT();
  const { locale } = useSnapshot(ui);
  const [amounts, setAmounts] = useState<Record<number, string>>({});
  return (
    <section className="flex min-w-0 flex-1 flex-col gap-2" aria-label={title}>
      <header className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-[0.2em] text-neon">{title}</h2>
        <span className="text-xs text-dim">{weight}</span>
      </header>
      {entries.length === 0 && <p className="text-sm text-dim">{t('vehicles.trunk.empty')}</p>}
      <ul className="flex flex-col gap-1.5">
        {entries.map(entry => (
          <li key={entry.id} className="flex items-center gap-2 border border-white/10 bg-black/30 px-2 py-1.5">
            <span className="min-w-0 flex-1 truncate text-sm">
              {itemName(view, names, entry.item, locale, entry.metadata)}{entry.quantity > 1 ? ` ×${entry.quantity}` : ''}
            </span>
            {entry.quantity > 1 && (
              <TextInput aria-label={t('vehicles.trunk.quantity')} className="w-16" value={amounts[entry.id] ?? String(entry.quantity)}
                onChange={e => setAmounts(a => ({ ...a, [entry.id]: e.target.value.replace(/\D/g, '').slice(0, 9) }))} />
            )}
            <Button disabled={busy} onClick={() => {
              const n = Math.min(entry.quantity, Math.max(1, Number(amounts[entry.id] ?? entry.quantity) || 1));
              onMove(entry, n);
            }}>{action}</Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The trunk of an owned vehicle beside the character's inventory: take and put, the server checks everything. */
export function TrunkScreen({ plate }: { plate: string }) {
  const t = useT();
  const [view, setView] = useState<TrunkView | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [names, setNames] = useState<Record<string, string>>({});

  const reason = (r: { ok: false; reason: string }) => {
    const key = `vehicles.refusal.${r.reason}`; const text = t(key);
    return text === key ? t('vehicles.failed') : text;
  };
  const refresh = async () => {
    const reply = await server.vehicles.trunk.open.call(plate) as Reply;
    if (!reply.ok) { setError(reason(reply)); setView(null); return; }
    if (reply.view) setView(reply.view);
  };
  useEffect(() => { void refresh().catch(() => setError(t('vehicles.failed'))); }, [plate]);
  useEffect(() => {
    if (!view) return;
    const items = [...new Set([...view.items, ...view.inventory.entries].map(e => e.item))].filter(i => !(i in names));
    if (items.length) client.inventoryScreen.names.call(items.slice(0, 200)).then(found => setNames(n => ({ ...n, ...found }))).catch(() => {});
  }, [view]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const move = async (run: () => Promise<{ ok: boolean; reason?: string }>) => {
    setBusy(true); setError('');
    try {
      const r = await run();
      if (!r.ok) setError(reason(r as { ok: false; reason: string }));
      await refresh();
    } catch { setError(t('vehicles.failed')); } finally { setBusy(false); }
  };

  const title = view ? `${view.label} · ${plate}` : plate;
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/35 px-7 py-8">
      <Panel className="max-h-full w-full max-w-3xl overflow-y-auto border-t-2 border-t-neon p-6">
        <section role="dialog" aria-modal="true" aria-label={t('vehicles.trunk.title')} className="space-y-4">
          <header className="flex items-center justify-between gap-3">
            <h1 className="text-xl font-semibold text-neon">{t('vehicles.trunk.title')} · {title}</h1>
            <Button tone="ghost" onClick={close}>{t('admin.close')}</Button>
          </header>
          {error && <ErrorLine>{error}</ErrorLine>}
          {view && (
            <div className="flex flex-col gap-6 sm:flex-row">
              <TrunkColumn title={t('vehicles.trunk.trunk')} weight={`${kg(view.weight)} / ${kg(view.capacity)}`} entries={view.items}
                view={view.inventory} names={names} action={t('vehicles.trunk.take')} busy={busy}
                onMove={(entry, n) => void move(() => server.vehicles.trunk.take.call({ plate, itemRowId: entry.id, n }))} />
              <TrunkColumn title={t('vehicles.trunk.inventory')} weight={`${kg(view.inventory.weight)} / ${kg(view.inventory.max)}`}
                entries={view.inventory.entries.filter(e => !e.worn && e.equipSlot === null)} view={view.inventory} names={names}
                action={t('vehicles.trunk.put')} busy={busy}
                onMove={(entry, n) => void move(() => server.vehicles.trunk.put.call({ plate, entryId: entry.id, n }))} />
            </div>
          )}
        </section>
      </Panel>
    </div>
  );
}
