import { createFileRoute } from '@tanstack/react-router';
import clsx from 'clsx';
import { type FormEvent, useState } from 'react';
import { useSnapshot } from 'valtio';
import { Button, ErrorLine, Field, Panel, TextInput } from '../components/ui';
import { useT } from '../hooks/use-t';
import { withLoading } from '../lib/loading';
import { runCall } from '../lib/call';
import { parseLoginView } from '../lib/views';
import { server } from '../rpc';
import { ui } from '../store/ui';

type Mode = 'login' | 'register';

function LoginForm() {
  const t = useT();
  const [mode, setMode] = useState<Mode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const pushed = parseLoginView(useSnapshot(ui).view as Record<string, unknown>).error;
  const shown = error ?? pushed;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (mode === 'register' && password !== confirm) {
      setError('auth.password_mismatch');
      return;
    }
    setBusy(true);
    setError(undefined);
    const result = await withLoading({ title: 'loading.auth' }, () =>
      runCall(() => server.auth.submit.call({ kind: mode, username, password })));
    setBusy(false);
    // on success the server moves the page to the character list
    if (!result.ok) {
      setError(result.reason);
      setPassword('');
      setConfirm('');
    }
  };

  const tab = (m: Mode, label: string) => (
    <button
      type="button"
      onClick={() => {
        setMode(m);
        setError(undefined);
      }}
      aria-pressed={mode === m}
      className={clsx(
        'flex-1 border-b-2 py-3 text-sm tracking-[0.25em] transition',
        mode === m ? 'border-neon text-neon' : 'border-line text-dim hover:text-fg',
      )}
    >
      {label}
    </button>
  );

  return (
    <div className="flex h-screen w-screen items-center justify-center">
      <Panel className="flex w-[30rem] flex-col gap-6 p-10">
        <h1 className="text-xl font-bold tracking-[0.2em]">{t('auth.title')}</h1>
        <div className="flex">
          {tab('login', t('auth.tab_login'))}
          {tab('register', t('auth.tab_register'))}
        </div>
        <form onSubmit={submit} className="flex flex-col gap-5">
          <Field
            label={t('auth.username')}
            hint={mode === 'register' ? t('auth.username_rule') : undefined}
          >
            <TextInput
              autoFocus
              autoComplete="username"
              maxLength={20}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </Field>
          <Field
            label={t('auth.password')}
            hint={mode === 'register' ? t('auth.password_rule') : undefined}
          >
            <TextInput
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              maxLength={128}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          {mode === 'register' && (
            <Field label={t('auth.password_confirm')}>
              <TextInput
                type="password"
                autoComplete="new-password"
                maxLength={128}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </Field>
          )}
          {shown && <ErrorLine>{t(shown)}</ErrorLine>}
          <Button type="submit" disabled={busy || !username || !password}>
            {busy ? t('common.loading') : mode === 'login' ? t('auth.login') : t('auth.register')}
          </Button>
        </form>
      </Panel>
    </div>
  );
}

function Login() {
  // a new `setView` (e.g. after a server refusal) starts the form afresh
  const { viewVersion } = useSnapshot(ui);
  return <LoginForm key={viewVersion} />;
}

export const Route = createFileRoute('/login')({ component: Login });
