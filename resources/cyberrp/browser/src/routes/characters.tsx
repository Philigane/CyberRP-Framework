import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { useSnapshot } from 'valtio';
import { Button, ErrorLine, Field, Panel, TextInput } from '../components/ui';
import { useT } from '../hooks/use-t';
import { withTransition } from '../lib/loading';
import { runCall } from '../lib/call';
import { type CharacterCard, parseCharactersView } from '../lib/views';
import { server } from '../rpc';
import { ui } from '../store/ui';

function DeleteDialog({
  character,
  onClose,
  onFailed,
}: {
  character: CharacterCard;
  onClose: () => void;
  onFailed: (reason: string) => void;
}) {
  const t = useT();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const fullName = `${character.firstname} ${character.lastname}`;

  const confirm = async () => {
    setBusy(true);
    const result = await runCall(() =>
      server.characters.delete.call({ id: character.id, typedName: typed }),
    );
    setBusy(false);
    if (!result.ok) onFailed(result.reason);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-void/80">
      <Panel className="flex w-[30rem] flex-col gap-5 p-8" >
        <div role="dialog" aria-modal="true" className="flex flex-col gap-5">
          <h2 className="text-lg font-bold tracking-[0.2em] text-hot">{t('select.delete_title')}</h2>
          <p className="text-sm normal-case tracking-normal text-dim">
            {t('select.delete_confirm', { name: fullName })}
          </p>
          <Field label={t('select.delete_placeholder')}>
            <TextInput autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-3">
            <Button tone="ghost" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button tone="danger" disabled={busy || typed !== fullName} onClick={confirm}>
              {t('select.delete')}
            </Button>
          </div>
        </div>
      </Panel>
    </div>
  );
}

function Characters() {
  const t = useT();
  const snap = useSnapshot(ui);
  const view = parseCharactersView(snap.view as Record<string, unknown>);
  const [error, setError] = useState<string | undefined>();
  const [pendingDelete, setPendingDelete] = useState<CharacterCard | undefined>();
  const [busy, setBusy] = useState(false);
  const shown = error ?? view.error;

  const act = async (fn: () => Promise<{ ok: true } | { ok: false; reason: string }>, title?: string) => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    const result = await (title ? withTransition({ title }, () => runCall(fn)) : runCall(fn));
    setBusy(false);
    if (!result.ok) setError(result.reason);
  };

  return (
    <div className="flex h-screen w-screen items-center justify-center">
      <Panel className="flex w-[48rem] flex-col gap-6 p-10">
        <header className="flex flex-col gap-1">
          <span className="text-sm tracking-[0.3em] text-hot">{t('select.kicker')}</span>
          <h1 className="text-3xl font-bold tracking-wide">{t('select.title')}</h1>
        </header>

        {shown && <ErrorLine>{t(shown)}</ErrorLine>}

        <ul className="flex flex-col gap-3">
          {view.characters.length === 0 && (
            <li className="py-4 text-sm tracking-widest text-dim">{t('select.empty')}</li>
          )}
          {view.characters.map((c) => (
            <li
              key={c.id}
              className="cut-sm flex items-center gap-4 border border-line bg-void/60 px-5 py-4"
            >
              <div className="flex flex-1 flex-col gap-1">
                <span className="text-lg font-semibold">
                  {c.firstname} {c.lastname}
                </span>
                <span className="text-xs tracking-widest text-dim">
                  {t('select.born', { date: c.birthdate })}
                  {c.sex ? ` · ${t(`select.sex_${c.sex}`)}` : ''}
                </span>
              </div>
              {view.allowDeletion && (
                <Button tone="ghost" disabled={busy} onClick={() => setPendingDelete(c)}>
                  {t('select.delete')}
                </Button>
              )}
              <Button disabled={busy} onClick={() => act(() => server.characters.select.call(c.id), 'loading.character')}>
                {t('select.play')}
              </Button>
            </li>
          ))}
        </ul>

        {view.hasDraft && (
          <p className="border-l-2 border-neon bg-neon/10 px-3 py-2 text-sm text-neon">
            {t('select.draft_notice')}
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-3">
          <Button
            tone="ghost"
            className="mr-auto"
            disabled={busy}
            onClick={() => act(() => server.session.logout.call())}
          >
            {t('select.logout')}
          </Button>
          {view.hasDraft && (
            <>
              <Button
                tone="ghost"
                disabled={busy}
                onClick={() => act(() => server.characters.create.call({ resume: false }), 'loading.creation')}
              >
                {t('select.restart')}
              </Button>
              <Button
                disabled={busy}
                onClick={() => act(() => server.characters.create.call({ resume: true }), 'loading.creation')}
              >
                {t('select.resume')}
              </Button>
            </>
          )}
          {view.canCreate && !view.hasDraft && (
            <Button
              disabled={busy}
              onClick={() => act(() => server.characters.create.call({ resume: false }), 'loading.creation')}
            >
              {t('select.create')}
            </Button>
          )}
        </div>
      </Panel>

      {pendingDelete && (
        <DeleteDialog
          character={pendingDelete}
          onClose={() => setPendingDelete(undefined)}
          onFailed={setError}
        />
      )}
    </div>
  );
}

export const Route = createFileRoute('/characters')({ component: Characters });
