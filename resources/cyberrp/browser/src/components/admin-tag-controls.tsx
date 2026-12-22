import { useEffect, useState } from 'react';
import {
  defaultTagDistance, maxTagDistance, minTagDistance, type TagSettings,
} from '../../../shared/player-tags';
import { useT } from '../hooks/use-t';
import { client } from '../rpc/client';
import { Button, ErrorLine, Field, TextInput } from './ui';

export function AdminTagControls() {
  const t = useT();
  const [settings, setSettings] = useState<TagSettings>();
  const [distance, setDistance] = useState(String(defaultTagDistance));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    void client.adminMenu.tagsSettings.call().then((value) => {
      if (!active || !value) return;
      setSettings(value);
      setDistance(String(value.distance));
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, []);

  const range = Number(distance);
  const valid = Number.isInteger(range) && range >= minTagDistance && range <= maxTagDistance;

  async function set(enabled: boolean) {
    if (!settings || busy || (enabled && !valid)) return;
    setBusy(true);
    setError(false);
    try {
      const actual = await client.adminMenu.tagsSettings.call({
        enabled, distance: valid ? range : settings.distance,
      });
      if (!actual || actual.enabled !== enabled) setError(true);
      if (actual) {
        setSettings(actual);
        setDistance(String(actual.distance));
      }
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="space-y-2" onSubmit={(event) => {
      event.preventDefault();
      if (settings?.enabled && valid) void set(true);
    }}>
      <Button tone={settings?.enabled ? 'primary' : 'ghost'} aria-pressed={settings?.enabled ?? false}
        disabled={!settings || busy || (!settings.enabled && !valid)}
        onClick={() => void set(!settings?.enabled)}>{t('admin.playerTags')}</Button>
      <div className="flex items-end gap-2">
        <Field label={t('admin.tagDistance')}>
          <TextInput type="number" min={minTagDistance} max={maxTagDistance} step={1}
            value={distance} onChange={(event) => setDistance(event.target.value)} />
        </Field>
        {settings?.enabled && <Button type="submit" tone="ghost" disabled={busy || !valid || range === settings.distance}>
          {t('admin.applyDistance')}
        </Button>}
      </div>
      {error && <ErrorLine>{t('admin.failed')}</ErrorLine>}
    </form>
  );
}
