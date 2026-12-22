import { expect, it } from 'vitest';
import { withTransition } from '../src/lib/loading';
import { ui } from '../src/store/ui';

it('holds the Play screen after the RPC responds until the client takes over', async () => {
  const operation = withTransition({ title: 'loading.character' }, async () => ({ ok: true }) as const);
  expect(ui.pendingLoading?.title).toBe('loading.character');
  await Promise.resolve();
  ui.loadingScreen = { title: 'loading.game' };
  await Promise.resolve();
  expect(ui.pendingLoading?.title).toBe('loading.character');
  ui.loadingScreen = { title: 'loading.character' };
  await expect(operation).resolves.toEqual({ ok: true });
  expect(ui.pendingLoading).toBeNull();
  ui.loadingScreen = null;
});

it('releases the cover when the server declines the transition', async () => {
  const refused = { ok: false, reason: 'character.load_failed' };
  await expect(withTransition({ title: 'loading.character' }, async () => refused)).resolves.toEqual(refused);
  expect(ui.pendingLoading).toBeNull();
});
