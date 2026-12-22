import clsx from 'clsx';
import { useSnapshot } from 'valtio';
import { useT } from '../hooks/use-t';
import { Choice } from './choice';
import type { Locale } from '../i18n';
import { server } from '../rpc';
import { ui, uiActions } from '../store/ui';

/** Until the server lists its languages (mock page, first frame). */
const BUNDLED = [
  { code: 'en', name: 'English' },
  { code: 'fr', name: 'Français' },
];
/** Beyond this many languages, the F7 drop-down list replaces the buttons. */
const MAX_BUTTONS = 3;

/** Language picker. Changes the page at once, then tells the server to remember it. */
export function LocaleToggle() {
  const { locale, locales } = useSnapshot(ui);
  const t = useT();
  const offered = locales.length > 0 ? locales : BUNDLED;

  const pick = (next: Locale) => {
    if (next === locale) return;
    uiActions.pickLocale(next);
    server.locale.set.call(next).catch((e: unknown) => {
      console.error('[cyberrp] locale.set failed', e);
      uiActions.setNotice('errors.locale_failed');
    });
  };

  if (offered.length > MAX_BUTTONS) {
    return (
      <div className="w-44">
        <Choice
          label={t('locale.label')}
          hideLabel
          value={locale}
          options={offered.map((l) => ({ value: l.code, label: l.name }))}
          choose={pick}
        />
      </div>
    );
  }

  return (
    <div role="group" aria-label={t('locale.label')} className="flex items-center gap-1 text-sm">
      {offered.map((l, i) => (
        <span key={l.code} className="flex items-center gap-1">
          {i > 0 && <span className="text-line">/</span>}
          <button
            type="button"
            onClick={() => pick(l.code)}
            aria-pressed={l.code === locale}
            className={clsx(
              'px-1.5 py-0.5 tracking-widest transition',
              l.code === locale ? 'text-neon' : 'text-dim hover:text-fg',
            )}
          >
            {l.name}
          </button>
        </span>
      ))}
    </div>
  );
}
