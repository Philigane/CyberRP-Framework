import { expect, it } from 'vitest';
import { adminRefusals } from '../../shared/admin-tools';
import en from '../../locales/en.json';
import fr from '../../locales/fr.json';
import { outcomeStatus } from '../src/components/admin-outcome';

const t = (key: string) => `t:${key}`;
const frUi = fr.ui as Record<string, string>;
const enUi = en.ui as Record<string, string>;

it('turns each refusal into a translated error', () => {
  for (const reason of adminRefusals)
    expect(outcomeStatus({ ok: false, reason }, t)).toEqual({ kind: 'error', text: t('admin.refusal.' + reason) });
});
it('gives a success status only when a success key is passed', () => {
  expect(outcomeStatus({ ok: true }, t, 'admin.kicked')).toEqual({ kind: 'success', text: t('admin.kicked') });
  expect(outcomeStatus({ ok: true }, t)).toBeUndefined();
});
it('has every refusal key in fr and en', () => {
  for (const reason of adminRefusals) {
    expect(frUi['admin.refusal.' + reason]).toBeTruthy();
    expect(enUi['admin.refusal.' + reason]).toBeTruthy();
  }
});
