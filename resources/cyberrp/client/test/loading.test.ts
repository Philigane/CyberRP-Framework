import { afterEach, expect, it, vi } from 'vitest';
import { createDraftLoading, createLoadingScreens } from '../src/loading';

afterEach(() => vi.useRealTimers());

it('keeps the next pending load visible when another operation finishes', () => {
  vi.useFakeTimers();
  const render = vi.fn();
  const loading = createLoadingScreens(render);
  const spawn = loading.start({ title: 'character' });
  loading.begin('appearance', 'restoring', { title: 'restoring', detail: 'outfit' });
  spawn.update({ progress: 65 });
  expect(render).toHaveBeenLastCalledWith({ title: 'restoring', detail: 'outfit' });
  loading.update('appearance', 'restoring', { progress: 110 });
  expect(render).toHaveBeenLastCalledWith({ title: 'restoring', detail: 'outfit', progress: 100 });
  loading.end('appearance', 'restoring');
  expect(render).toHaveBeenLastCalledWith({ title: 'character', progress: 65 });
  spawn.end();
  expect(render).toHaveBeenLastCalledWith(null);
});

it('clears a stopped resource and expires a load whose owner never finishes', () => {
  vi.useFakeTimers();
  const render = vi.fn();
  const loading = createLoadingScreens(render);
  loading.begin('slow', 'work', { title: 'loading', timeoutMs: 1200 });
  loading.begin('stopped', 'work', { title: 'background operation' });
  loading.clearOwner('stopped');
  expect(render).toHaveBeenLastCalledWith({ title: 'loading' });
  vi.advanceTimersByTime(1200);
  expect(render).toHaveBeenLastCalledWith(null);
});

it('lets an explicit load take precedence over the native fallback', () => {
  vi.useFakeTimers();
  const render = vi.fn();
  const loading = createLoadingScreens(render);
  const spawn = loading.start({ title: 'character' });
  loading.setFallback({ title: 'native', progress: 35 });
  expect(render).toHaveBeenLastCalledWith({ title: 'character' });
  spawn.end();
  expect(render).toHaveBeenLastCalledWith({ title: 'native', progress: 35 });
  loading.setFallback(null);
  expect(render).toHaveBeenLastCalledWith(null);
});

it('holds the draft cover until the expected page is visible', () => {
  vi.useFakeTimers();
  const render = vi.fn();
  const loading = createLoadingScreens(render);
  const draft = createDraftLoading(loading.start);
  draft.show('origin');
  draft.show('outfit');
  draft.ready('origin');
  expect(render).toHaveBeenLastCalledWith({ title: 'loading.creation', detail: 'loading.draft.outfit' });
  draft.ready('outfit');
  expect(render).toHaveBeenLastCalledWith(null);
});
