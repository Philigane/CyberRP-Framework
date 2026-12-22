import { OUTFIT } from '../../../../shared/outfit';
import { useEffect, useRef, useState } from 'react';
import { useSnapshot } from 'valtio';
import type { InvView, UiAction } from '../../../../server/src/inventory/schemas';
import { client } from '../../rpc/client';
import { server } from '../../rpc/server';
import { ui } from '../../store/ui';
import { translate } from '../../i18n';
import { Button, Panel } from '../ui';
import { InventoryScreen } from './inventory-screen';

/** Every game item the view names, for the client to read their names in the game. */
function itemsOf(view: InvView): string[] {
  const items = new Set(Object.keys(view.catalog));
  for (const e of view.entries) { items.add(e.item); for (const p of e.parts) items.add(p.item); }
  for (const pile of view.ground) for (const i of pile.items) items.add(i.item);
  for (const slot of [view.quick.heal, view.quick.throw]) if (slot) items.add(slot);
  return [...items].filter((item) => !item.startsWith('rp:'));
}

/** The RP inventory overlay: asks the server for the view, then follows its pushes and replies. */
export function InventoryMenu() {
  const { locale, view: screenView, holsterFamilies } = useSnapshot(ui);
  const pushed = screenView.inventory as InvView | undefined;
  const [inv, setInv] = useState<InvView | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const asked = useRef(new Set<string>());
  const [selected, setSelected] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [vviewAllowed, setVViewAllowed] = useState(false);
  const [vviewOn, setVViewOn] = useState(false);

  const close = () => {
    setVViewOn(false);
    void server.inventory.close.call().catch(() => {});
    client.inventoryScreen.close.trigger();
  };

  const setVView = (on: boolean) => {
    // the icon follows what the client ended up in, not what was asked
    client.inventoryScreen.vview.call(on)
      .then((state) => setVViewOn(state))
      .catch(() => setVViewOn(false));
  };

  useEffect(() => {
    let live = true;
    client.inventoryScreen.vviewAllowed.call()
      .then((allowed) => { if (live) setVViewAllowed(allowed); })
      .catch(() => {});
    return () => { live = false; };
  }, []);

  useEffect(() => {
    let live = true;
    // a call to a server that went away never settles: say so instead of an empty screen
    const late = setTimeout(() => { if (live) setError('inventory.unavailable'); }, 5000);
    server.inventory.view.call()
      .then((v) => { if (live) { setInv(v); setError(null); } })
      .catch(() => { if (live) setError('inventory.unavailable'); })
      .finally(() => clearTimeout(late));
    return () => { live = false; clearTimeout(late); };
  }, []);

  useEffect(() => { if (pushed) setInv(pushed); }, [pushed]);

  useEffect(() => {
    if (!inv) return;
    const missing = itemsOf(inv).filter((item) => !asked.current.has(item));
    if (missing.length === 0) return;
    for (const item of missing) asked.current.add(item);
    for (let offset = 0; offset < missing.length; offset += 200) {
      client.inventoryScreen.names.call(missing.slice(offset, offset + 200))
        .then((found) => setNames((known) => ({ ...known, ...found })))
        .catch(() => {});
    }
  }, [inv]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      // CTRL toggles the cursor in the game, even while typing in a field
      if (event.key === 'Control') {
        if (!event.repeat) client.inventoryScreen.ctrl.trigger();
        return;
      }
      if (event.key === 'Tab') {
        event.preventDefault();
        close();
        return;
      }
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) {
        if (event.key !== 'Escape') return;
      } else if (event.key !== 'Escape' && event.key !== 'i' && event.key !== 'I') return;
      event.preventDefault();
      close();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  async function act(action: UiAction) {
    if (busy) return;
    setBusy(true);
    try {
      const reply = await server.inventory.action.call(action);
      if (reply.result.ok && action.action === 'use' && inv?.entries.some(e => e.id === action.entryId && e.item === OUTFIT)) {
        void server.inventory.close.call().catch(() => {});
      }
      setInv(reply.view);
      setError(reply.result.ok ? null : reply.result.reason);
    } catch {
      setError('inventory.invalidAction');
    } finally {
      setBusy(false);
    }
  }

  if (!inv) {
    if (!error) return null;
    return (
      <div className="fixed inset-0 z-20 flex items-center justify-center bg-void/60 p-4">
        <Panel className="flex flex-col gap-4 p-6">
          <p role="alert" className="text-sm normal-case text-hot">{translate(locale, error)}</p>
          <Button tone="ghost" onClick={close}>{translate(locale, 'inventory.close')}</Button>
        </Panel>
      </div>
    );
  }
  const current = inv.entries.some((e) => e.id === selected) ? selected : null;
  return (
    <InventoryScreen holsterFamilies={holsterFamilies} view={inv} names={names} selected={current} locale={locale} busy={busy} error={error}
      onSelect={setSelected} onAction={(a) => void act(a)} onClose={close}
      vview={{ allowed: vviewAllowed, on: vviewOn }} onVView={setVView} />
  );
}
