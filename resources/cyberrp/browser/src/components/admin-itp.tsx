// The Immersive Third Person settings of the whole server (permission worldServer).
import { useEffect, useState } from 'react';
import {
  itpBooleanKeys, itpCameraKeys, itpCameraRanges, itpDefaults, type ItpCameraKey, type ItpSettings,
} from '../../../shared/itp-settings';
import { useT } from '../hooks/use-t';
import { server } from '../rpc/server';
import { Button, ErrorLine, Field, TextInput } from './ui';
import { Toggle } from './ui/native';

type Draft = Record<ItpCameraKey, string>;
const toDraft = (s: ItpSettings): Draft =>
  Object.fromEntries(itpCameraKeys.map((key) => [key, String(s[key])])) as Draft;

/** The F4 switch: applied at once, without reloading ITP. */
function ThirdPersonSwitch() {
  const t = useT();
  const [enabled, setEnabled] = useState<boolean | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    let active = true;
    void server.adminTools.itpThirdPerson.call().then((value) => { if (active) setEnabled(value); })
      .catch(() => { if (active) setError('admin.failed'); });
    return () => { active = false; };
  }, []);

  if (enabled === null) return null;

  async function change(next: boolean) {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      if (await server.adminTools.setItpThirdPerson.call(next)) setEnabled(next);
      else setError('admin.refused');
    } catch {
      setError('admin.failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-1 border-b border-line pb-4">
      <label className="flex items-center justify-between gap-3 text-sm normal-case tracking-normal">
        <span aria-hidden="true">{t('admin.itp.thirdPerson')}</span>
        <Toggle size="sm" label={t('admin.itp.thirdPerson')} value={enabled === true}
          disabled={busy || enabled === undefined} onChange={(next) => void change(next)} />
      </label>
      <p className="text-xs normal-case tracking-normal text-dim">{t('admin.itp.thirdPersonHelp')}</p>
      {error && <ErrorLine>{t(error)}</ErrorLine>}
    </div>
  );
}

export function AdminItpSettings() {
  const t = useT();
  const [settings, setSettings] = useState<ItpSettings | null>();
  const [draft, setDraft] = useState<Draft>(toDraft(itpDefaults));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [applied, setApplied] = useState(false);

  useEffect(() => {
    let active = true;
    void server.adminTools.itpSettings.call().then((value) => {
      if (!active) return;
      setSettings(value);
      if (value) setDraft(toDraft(value));
    }).catch(() => { if (active) setError('admin.failed'); });
    return () => { active = false; };
  }, []);

  if (settings === null) return <ErrorLine>{t('admin.itp.forbidden')}</ErrorLine>;
  if (!settings) return <p className="text-sm text-dim">{t('common.loading')}</p>;

  const invalid = itpCameraKeys.filter((key) => {
    const value = Number(draft[key]);
    const { min, max } = itpCameraRanges[key];
    return !draft[key].trim() || !Number.isFinite(value) || value < min || value > max;
  });

  async function apply(next: ItpSettings) {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    setApplied(false);
    try {
      if (await server.adminTools.setItpSettings.call(next)) {
        setSettings(next);
        setDraft(toDraft(next));
        setApplied(true);
      } else setError('admin.refused');
    } catch {
      setError('admin.failed');
    } finally {
      setBusy(false);
    }
  }

  const camera = Object.fromEntries(itpCameraKeys.map((key) => [key, Number(draft[key])]));

  return (
    <form className="space-y-4" onSubmit={(event) => {
      event.preventDefault();
      if (invalid.length) { setError('admin.itp.invalid'); return; }
      void apply({ ...settings, ...camera });
    }}>
      <ThirdPersonSwitch />
      <p className="text-sm normal-case tracking-normal text-dim">{t('admin.itp.help')}</p>
      <fieldset className="space-y-2">
        <legend className="mb-2 text-xs tracking-[0.2em] text-dim">{t('admin.itp.camera')}</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {itpCameraKeys.map((key) => (
            <Field key={key} label={t(`admin.itp.${key}`)}
              error={invalid.includes(key) ? `${itpCameraRanges[key].min} – ${itpCameraRanges[key].max}` : undefined}>
              <TextInput type="number" min={itpCameraRanges[key].min} max={itpCameraRanges[key].max}
                step={itpCameraRanges[key].step} value={draft[key]}
                onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} />
            </Field>
          ))}
        </div>
      </fieldset>
      <fieldset className="grid grid-cols-1 gap-2 border-t border-line pt-4 sm:grid-cols-2">
        <legend className="sr-only">{t('admin.itp.options')}</legend>
        {itpBooleanKeys.map((key) => (
          <label key={key} className="flex items-center justify-between gap-3 text-sm normal-case tracking-normal">
            <span aria-hidden="true">{t(`admin.itp.${key}`)}</span>
            <Toggle size="sm" label={t(`admin.itp.${key}`)} value={settings[key]} disabled={busy}
              onChange={(next) => setSettings({ ...settings, [key]: next })} />
          </label>
        ))}
      </fieldset>
      <div className="grid grid-cols-1 gap-2 border-t border-line pt-4 sm:grid-cols-[1fr_auto]">
        <Button type="submit" disabled={busy}>{t('admin.itp.apply')}</Button>
        <Button tone="ghost" disabled={busy} onClick={() => void apply({ ...itpDefaults })}>
          {t('admin.itp.defaults')}
        </Button>
      </div>
      {error && <ErrorLine>{t(error)}</ErrorLine>}
      {applied && <p role="status" className="text-sm text-neon">{t('admin.itp.applied')}</p>}
    </form>
  );
}
