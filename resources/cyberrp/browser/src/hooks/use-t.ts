import { useSnapshot } from 'valtio';
import { translate } from '../i18n';
import { ui } from '../store/ui';

/** Translator bound to the current locale; re-renders when the locale changes. */
export function useT() {
  const { locale, textsVersion } = useSnapshot(ui);
  void textsVersion; // redraw when the server sends texts
  return (key: string, params?: Record<string, string | number>): string =>
    translate(locale, key, params);
}
