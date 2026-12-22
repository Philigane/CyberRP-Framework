import { useState } from 'react';
import { useSnapshot } from 'valtio';
import { useT } from '../hooks/use-t';
import { ui } from '../store/ui';
import type { AdminRun } from './admin-menu';
import { AdminTagControls } from './admin-tag-controls';
import { AdminLocations } from './admin-tools';
import { Button, Field, TextInput } from './ui';
import type { Status } from './ui/feedback';

/** The « Movement » family: the admin's own state, coordinates, places and tags. */
export function AdminMovement({ page, run, busy, setStatus }: {
  page: 'me' | 'coords' | 'places' | 'tags';
  run: AdminRun;
  busy: boolean;
  setStatus: (status: Status | undefined) => void;
}) {
  if (page === 'places') return <AdminLocations run={run} busy={busy} setStatus={setStatus} />;
  if (page === 'tags') return <AdminTagControls />;
  if (page === 'coords') return <Coordinates run={run} busy={busy} setStatus={setStatus} />;
  return <Me run={run} busy={busy} />;
}

function Me({ run, busy }: { run: AdminRun; busy: boolean }) {
  const t = useT();
  const { adminPosition, view } = useSnapshot(ui);
  const noclip = view.noclip === true;
  const invisible = view.invisible === true;
  const godmode = view.godmode === true;

  return (
    <>
      <section
        aria-label={t('admin.sub.me')}
        className="grid grid-cols-1 gap-2 sm:grid-cols-2"
      >
        <Button
          disabled={busy}
          aria-pressed={noclip}
          tone={noclip ? 'primary' : 'ghost'}
          onClick={() => void run({ action: 'noclip' }, false)}
        >
          {t('admin.noclip')}
        </Button>
        <Button
          disabled={busy}
          aria-pressed={invisible}
          tone={invisible ? 'primary' : 'ghost'}
          onClick={() => void run({ action: 'stealth' }, false)}
        >
          {t('admin.stealth')}
        </Button>
        <Button
          disabled={busy}
          tone="ghost"
          onClick={() => void run({ action: 'position' }, false)}
        >
          {t('admin.position')}
        </Button>
        <Button
          disabled={busy}
          aria-pressed={godmode}
          tone={godmode ? 'primary' : 'ghost'}
          onClick={() => void run({ action: 'godmode' }, false)}
        >
          {t('admin.godmode')}
        </Button>
        <Button
          disabled={busy}
          tone="ghost"
          onClick={() => void run({ action: 'heal' }, false)}
        >
          {t('admin.heal')}
        </Button>
        <Button
          disabled={busy}
          tone="ghost"
          // No target: the admin's own character goes to the rescue point and the menu closes.
          onClick={() => void run({ action: 'unstuck' })}
        >
          {t('admin.unstuckSelf')}
        </Button>
      </section>
      {adminPosition && (
        <dl
          aria-live="polite"
          className="mt-3 space-y-1 border-l-2 border-neon-dim pl-3 text-sm normal-case tracking-normal"
        >
          <div>
            <dt className="inline text-dim">{t('admin.local')} </dt>
            <dd className="inline">
              {adminPosition.local || t('admin.unavailable')}
            </dd>
          </div>
          <div>
            <dt className="inline text-dim">{t('admin.server')} </dt>
            <dd className="inline">
              {adminPosition.remote || t('admin.unavailable')}
            </dd>
          </div>
        </dl>
      )}
    </>
  );
}

function Coordinates({ run, busy, setStatus }: {
  run: AdminRun;
  busy: boolean;
  setStatus: (status: Status) => void;
}) {
  const t = useT();
  const [coordinates, setCoordinates] = useState({ x: '', y: '', z: '' });

  return (
    <form
      aria-label={t('admin.teleport')}
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        const { x, y, z } = coordinates;
        if (
          ![x, y, z].every(
            (value) => value.trim() && Number.isFinite(Number(value)),
          )
        ) {
          setStatus({ kind: 'error', text: t('admin.coordinates') });
          return;
        }
        void run({
          action: 'teleport',
          position: { x: Number(x), y: Number(y), z: Number(z) },
        });
      }}
    >
      <div className="grid grid-cols-3 gap-2">
        {(['x', 'y', 'z'] as const).map((axis) => (
          <Field key={axis} label={axis.toUpperCase()}>
            <TextInput
              type="number"
              step="any"
              value={coordinates[axis]}
              onChange={(event) =>
                setCoordinates({
                  ...coordinates,
                  [axis]: event.target.value,
                })
              }
            />
          </Field>
        ))}
      </div>
      <Button
        tone="ghost"
        type="submit"
        disabled={busy}
        className="w-full"
      >
        {t('admin.teleport')}
      </Button>
    </form>
  );
}
