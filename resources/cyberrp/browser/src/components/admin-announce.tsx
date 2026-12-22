import { useState } from 'react';
import { announcementMaxLength } from '../../../shared/admin-tools';
import { useT } from '../hooks/use-t';
import { server } from '../rpc/server';
import { searchPlayers } from './admin-people';
import { outcomeStatus } from './admin-outcome';
import { Button, Field, TextArea } from './ui';
import { ArrowSelector } from './ui/native';
import type { Status } from './ui/feedback';
import { PersonPicker, type PersonOption } from './ui/person-picker';

/** The « Announcements » family: a message to everyone, or to one player. */
export function AdminAnnounce({ page, setStatus }: {
  page: 'server' | 'player';
  setStatus: (status: Status | undefined) => void;
}) {
  const t = useT();
  const [text, setText] = useState('');
  const [target, setTarget] = useState<PersonOption[]>([]);
  const [warning, setWarning] = useState(false);
  const [busy, setBusy] = useState(false);
  const length = text.length;
  const tooLong = length > announcementMaxLength;
  const ready = text.trim() !== '' && (page === 'server' || target.length > 0);

  async function send() {
    if (busy) return;
    // Nothing leaves the page when the text is empty or too long.
    if (text.trim() === '' || tooLong) {
      setStatus({ kind: 'error', text: t('admin.refusal.invalid') });
      return;
    }
    setBusy(true);
    setStatus(undefined);
    try {
      const outcome = await server.adminTools.announce.call(
        page === 'server'
          ? { scope: 'server', text }
          : { scope: 'player', playerId: target[0]!.id, text, ...(warning ? { warning: true } : {}) },
      );
      setStatus(outcomeStatus(outcome, t, 'admin.announce.sent'));
      if (outcome.ok) {
        setText('');
        setWarning(false);
      }
    } catch {
      setStatus({ kind: 'error', text: t('admin.failed') });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-xl space-y-4">
      {page === 'player' && (
        <PersonPicker
          label={t('admin.announce.target')}
          search={searchPlayers}
          value={target}
          onChange={setTarget}
          disabled={busy}
        />
      )}
      {page === 'player' && (
        <Field as="div" label={t('admin.announce.kind')}>
          <ArrowSelector
            label={t('admin.announce.kind')}
            options={[
              { value: 'info', label: t('admin.announce.kindInfo') },
              { value: 'warning', label: t('admin.announce.kindWarning') },
            ]}
            value={warning ? 'warning' : 'info'}
            onChange={(v) => setWarning(v === 'warning')}
          />
        </Field>
      )}
      <Field label={t('admin.announce.text')}>
        <TextArea
          rows={4}
          value={text}
          invalid={tooLong}
          disabled={busy}
          onChange={(event) => setText(event.target.value)}
        />
      </Field>
      <p
        aria-live="polite"
        className={`text-sm normal-case tracking-normal ${tooLong ? 'text-red' : 'text-cyan'}`}
      >
        {length} / {announcementMaxLength}
      </p>
      <Button disabled={busy || !ready} onClick={() => void send()}>
        {t('admin.announce.send')}
      </Button>
    </div>
  );
}
