import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { DeathScreen } from '../src/components/death-screen';
const view = { endsAt: 300000, key: 'E', abandonHoldMs: 3000, holdStartedAt: null };
it('shows localized waiting time and clamps at zero', () => {
  const html = renderToStaticMarkup(<DeathScreen view={view} now={1000} locale="fr" />);
  expect(html).toContain('Vous êtes inconscient');
  expect(html).toContain('En attente de secours');
  expect(html).toContain('04:59');
  expect(html).toContain('Abandonner');
  expect(html).not.toContain('progressbar');
  const en = renderToStaticMarkup(<DeathScreen view={view} now={301000} locale="en" />);
  expect(en).toContain('You are unconscious');
  expect(en).toContain('00:00');
  expect(en).toContain('Give up');
});
it('shows the progress only while held', () => {
  const html = renderToStaticMarkup(
    <DeathScreen view={{ ...view, holdStartedAt: 0 }} now={1500} locale="en" />,
  );
  expect(html).toContain('progressbar');
  expect(html).toContain('50%');
});
