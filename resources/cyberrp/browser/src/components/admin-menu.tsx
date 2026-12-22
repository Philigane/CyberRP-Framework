import { useSnapshot } from 'valtio';
import { ui } from '../store/ui';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { AdminAction } from '../../../server/src/admin/commands';
import type { AdminPlayerEntry, ToolAction } from '../../../shared/admin-tools';
import { useT } from '../hooks/use-t';
import { client } from '../rpc/client';
import { server } from '../rpc/server';
import { AdminColumn } from './admin-column';
import { AdminAnnounce } from './admin-announce';
import { AdminDoors } from './admin-doors';
import { AdminEconomy } from './admin-economy';
import {
  adminFamilies,
  familyPages,
  type AdminFamily,
  type AdminPage,
} from './admin-families';
import { AdminItpSettings } from './admin-itp';
import { outcomeStatus } from './admin-outcome';
import { AdminPlayers } from './admin-players';
import { AdminMovement } from './admin-self';
import { AdminCommandHelp, AdminToolPanel } from './admin-tools';
import { AdminVehicles } from './admin-vehicles';
import { AdminWorld } from './admin-world';
import { Button, Panel } from './ui';
import { StatusLine, type Status } from './ui/feedback';

const close = () => client.adminMenu.close.trigger();
const successKeys: Partial<Record<(AdminAction | ToolAction)['action'], string>> = {
  kick: 'admin.kicked',
  ban: 'admin.banned',
  unban: 'admin.unbanned',
  weather: 'admin.weatherConfirmed',
  heal: 'admin.healed',
  give: 'admin.itemGiven',
  time: 'admin.worldUpdated',
  reset: 'admin.worldUpdated',
};

/** Sends an admin action; resolves to true when the server accepted it. */
export type AdminRun = (
  action: AdminAction | ToolAction,
  closeOnSuccess?: boolean,
) => Promise<boolean>;

/** A row of tabs with arrow keys, Home and End (WAI-ARIA tabs pattern). */
function TabRow<Id extends string>({
  ids,
  current,
  label,
  idOf,
  controls,
  className,
  text,
  onSelect,
}: {
  ids: readonly Id[];
  current: Id;
  label: string;
  idOf: (id: Id) => string;
  controls: (id: Id) => string;
  className: string;
  text: (id: Id) => ReactNode;
  onSelect: (id: Id) => void;
}) {
  return (
    <nav role="tablist" aria-label={label} className="admin-tablist">
      {ids.map((id, index) => (
        <button
          type="button"
          className={className}
          key={id}
          id={idOf(id)}
          role="tab"
          aria-selected={current === id}
          aria-controls={controls(id)}
          tabIndex={current === id ? 0 : -1}
          onClick={() => onSelect(id)}
          onKeyDown={(event) => {
            const next =
              event.key === 'Home'
                ? ids[0]
                : event.key === 'End'
                  ? ids[ids.length - 1]
                  : event.key === 'ArrowLeft'
                    ? ids[(index + ids.length - 1) % ids.length]
                    : event.key === 'ArrowRight'
                      ? ids[(index + 1) % ids.length]
                      : undefined;
            if (!next) return;
            event.preventDefault();
            onSelect(next);
            document.getElementById(idOf(next))?.focus();
          }}
        >
          {text(id)}
        </button>
      ))}
    </nav>
  );
}

export function AdminMenu() {
  const t = useT();
  const { view } = useSnapshot(ui);
  const issues: string[] = Array.isArray(view.issues) ? view.issues.filter(value => typeof value === 'string') : [];
  const [showHelp, setShowHelp] = useState(false);
  const helpAnchor = useRef<HTMLDivElement>(null);
  const [family, setFamily] = useState<AdminFamily>('movement');
  const [page, setPage] = useState<AdminPage | undefined>('me');
  const [giveTarget, setGiveTarget] = useState<AdminPlayerEntry>();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      if (showHelp) setShowHelp(false);
      else close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showHelp]);

  useEffect(() => {
    if (!showHelp) return;
    const onPointerDown = (event: MouseEvent) => {
      if (event.target instanceof Node && !helpAnchor.current?.contains(event.target)) setShowHelp(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [showHelp]);

  const run: AdminRun = async (action, closeOnSuccess = true) => {
    if (busy) return false;
    setBusy(true);
    setStatus(undefined);
    try {
      const outcome = await (action.action === 'give' ||
      action.action === 'vehicle' ||
      action.action === 'time' ||
      action.action === 'weather' ||
      action.action === 'reset' ||
      action.action === 'teleportPlayer' ||
      action.action === 'teleportLocation' ||
      action.action === 'heal' ||
      action.action === 'godmode'
        ? server.adminTools.execute.call(action)
        : server.admin.execute.call(action));
      if (outcome.ok && closeOnSuccess) close();
      else setStatus(outcomeStatus(outcome, t, successKeys[action.action]));
      return outcome.ok;
    } catch {
      setStatus({ kind: 'error', text: t('admin.failed') });
      return false;
    } finally {
      setBusy(false);
    }
  };
  const toolRun = (action: ToolAction, closeOnSuccess = false) =>
    void run(action, closeOnSuccess);

  function select(
    nextFamily: AdminFamily,
    nextPage: AdminPage | undefined = familyPages(nextFamily)[0],
  ) {
    setFamily(nextFamily);
    setPage(nextPage);
    setGiveTarget(undefined);
    setStatus(undefined);
  }

  function panel(): ReactNode {
    switch (page) {
      case undefined:
        return null;
      case 'me':
      case 'coords':
      case 'places':
      case 'tags':
        return (
          <AdminMovement page={page} run={run} busy={busy} setStatus={setStatus} />
        );
      case 'time':
      case 'items':
      case 'vehicles':
        return (
          <AdminToolPanel
            key={page}
            tab={page === 'time' ? 'world' : page}
            run={toolRun}
            busy={busy}
            initialTarget={giveTarget}
          />
        );
      case 'entities':
        return <AdminWorld />;
      case 'doors':
        return <AdminDoors />;
      case 'owned':
        return <AdminVehicles />;
      case 'camera':
        return <AdminItpSettings />;
      case 'server':
      case 'player':
        return <AdminAnnounce key={page} page={page} setStatus={setStatus} />;
      // Economy draws its own column.
      case 'accounts':
      case 'machines':
      case 'terminals':
        return null;
    }
  }

  /** The left column, then the detail of the chosen row with the status line under it. */
  function frame(column: ReactNode, detail: ReactNode) {
    return (
      <>
        {column}
        <section
          id="admin-page"
          role="tabpanel"
          aria-labelledby={`admin-family-${family}`}
          className="min-w-0 flex-1 overflow-y-auto"
        >
          {detail}
          <div className="mt-4">
            <StatusLine status={status} />
          </div>
        </section>
      </>
    );
  }

  return (
    <div className="fixed inset-0 z-40 flex items-start justify-start bg-black/35 px-4 py-4 sm:px-6">
      <Panel className="relative flex max-h-full w-full max-w-4xl flex-col border-t-2 border-t-neon p-4">
        {issues.length > 0 && <div role="alert" className="mb-2 text-sm text-amber-300">
          {t('components.warning')} {issues.map(issue => {
            const [name, code] = issue.split(': ');
            return name + ' · ' + (code?.includes('!=') ? code : t('components.' + code));
          }).join(' / ')}
        </div>}
        <div className="flex items-end gap-3">
          <div className="min-w-0 flex-1">
            <TabRow
              ids={adminFamilies}
              current={family}
              label={t('admin.title')}
              idOf={(id) => `admin-family-${id}`}
              controls={() => 'admin-page'}
              className="admin-tab"
              text={(id) => t(`admin.family.${id}`)}
              onSelect={(next) => select(next)}
            />
          </div>
          <div ref={helpAnchor}>
            <button
              type="button"
              className="admin-info-button mb-2"
              aria-label={t('admin.tabs.info')}
              title={t('admin.tabs.info')}
              aria-expanded={showHelp}
              aria-controls="admin-command-help"
              onClick={() => setShowHelp((visible) => !visible)}
            >
              i
            </button>
            {showHelp && (
              <section
                id="admin-command-help"
                role="dialog"
                aria-label={t('admin.tabs.info')}
                className="cut absolute right-4 top-16 z-20 max-h-[calc(100%-5rem)] w-[min(28rem,calc(100%-2rem))] overflow-y-auto border border-edge bg-panel p-4 shadow-2xl shadow-black/60"
              >
                <AdminCommandHelp />
              </section>
            )}
          </div>
          <Button tone="ghost" className="mb-1" onClick={close}>
            {t('admin.close')}
          </Button>
        </div>

        <div className="relative mt-3 flex min-h-96 flex-1 gap-6">
          {family === 'players' ? (
            <AdminPlayers
              run={run}
              busy={busy}
              setStatus={setStatus}
              gift={(player) => {
                select('objects', 'items');
                setGiveTarget(player);
              }}
              frame={frame}
            />
          ) : family === 'economy' ? (
            <AdminEconomy frame={frame} />
          ) : (
            frame(
              <AdminColumn
                items={familyPages(family).map((id) => ({ id, label: t(`admin.sub.${id}`) }))}
                selected={page}
                onSelect={(next) => select(family, next as AdminPage)}
              />,
              panel(),
            )
          )}
        </div>
      </Panel>
    </div>
  );
}
