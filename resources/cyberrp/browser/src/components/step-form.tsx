import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useSnapshot } from 'valtio';
import { useT } from '../hooks/use-t';
import { runCall } from '../lib/call';
import { withTransition } from '../lib/loading';
import { createDraftSaver } from '../lib/draft-saver';
import { parseCreationView } from '../lib/views';
import { server } from '../rpc';
import { ui, uiActions } from '../store/ui';
import { CreationShell } from './creation-shell';
import { Button, ErrorLine, Panel } from './ui';

/**
 * State and actions shared by the core creation steps: the data typed so far,
 * a debounced draft save and the Back / Next buttons of the step.
 */
export function useStepForm<T extends Record<string, unknown>>(stepId: string, initial: T) {
  const [data, setData] = useState<T>(initial);
  const [busy, setBusy] = useState(false);
  const saver = useRef(
    createDraftSaver<T>(
      (draft) => server.creation.updateDraft.call({ stepId, data: draft }),
      () => uiActions.setNotice('creation.autosave_failed'),
    ),
  ).current;

  // leaving the step (route change, new `setView`) keeps the last keystrokes
  useEffect(() => () => void saver.flush(), [saver]);

  const update = (patch: Partial<T>) => {
    const next = { ...data, ...patch };
    setData(next);
    for (const field of Object.keys(patch)) uiActions.clearFieldError(field);
    saver.schedule(next);
  };

  const next = async () => {
    if (busy) return;
    saver.discard();
    setBusy(true);
    uiActions.clearCreationError();
    try {
      const result = await withTransition({ title: 'loading.creation' }, () => server.creation.complete.call({ stepId, data }));
      if (!result.ok) {
        if ('reason' in result) {
          uiActions.setCreationError({ key: result.reason });
          return;
        }
        const fields = Object.fromEntries(
          Object.entries(result.errors ?? {}).map(([field, message]) => [field, [message]]),
        );
        // a refusal without field error is the server saying no: its own message
        const key = Object.keys(fields).length > 0 ? 'creation.invalid' : 'creation.server_refused';
        uiActions.setCreationError({ key, fields });
      }
    } catch {
      uiActions.setCreationError({ key: 'errors.internal' });
    } finally {
      setBusy(false);
    }
  };

  const back = async (firstStep: boolean) => {
    if (busy) return;
    setBusy(true);
    uiActions.clearCreationError();
    await saver.flush();
    const result = await withTransition({ title: 'loading.creation' }, () => runCall(async () => {
      if (firstStep) return server.creation.cancel.call();
      await server.creation.back.call();
      return { ok: true };
    }));
    if (!result.ok) uiActions.setCreationError({ key: result.reason });
    setBusy(false);
  };

  return { data, update, next, back, busy };
}

/** Shell + form panel + Back/Next (or Finish on the last tab) of a core step. */
export function StepFrame({
  stepId,
  title,
  busy,
  onBack,
  onNext,
  children,
}: {
  stepId: string;
  title: string;
  busy: boolean;
  onBack: (firstStep: boolean) => void;
  onNext: () => void;
  children: ReactNode;
}) {
  const t = useT();
  const snap = useSnapshot(ui);
  const { tabs } = parseCreationView(snap.view as Record<string, unknown>);
  const index = tabs.findIndex((tab) => tab.id === stepId);
  const first = index <= 0;
  const last = index >= 0 && index === tabs.length - 1;
  const error = snap.creationError;
  const hasFieldErrors = !!error && Object.keys(error.fields).length > 0;

  return (
    <CreationShell title={title}>
      <Panel className="flex flex-col gap-5 p-8">
        {snap.draftRestored && (
          <p className="border-l-2 border-neon bg-neon/10 px-3 py-2 text-sm text-neon">
            {t('creation.draft_restored')}
          </p>
        )}
        {busy && (
          <p role="status" className="text-sm text-dim">
            {t('creation.loading')}
          </p>
        )}
        {error && !hasFieldErrors && (
          <div className="flex items-center justify-between gap-4">
            <ErrorLine>{t(error.key)}</ErrorLine>
            <Button tone="ghost" onClick={onNext}>
              {t('creation.retry')}
            </Button>
          </div>
        )}
        {children}
      </Panel>
      <div className="flex justify-between">
        <Button tone="ghost" disabled={busy} onClick={() => onBack(first)}>
          {t('creation.back')}
        </Button>
        <Button disabled={busy} onClick={onNext}>
          {last ? t('creation.finish') : t('creation.next')}
        </Button>
      </div>
    </CreationShell>
  );
}
