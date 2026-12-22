import { expect, it } from 'vitest';
import { chatSucceeded } from '../src/admin/chat-outcome';

it('counts only an accepted outcome as a success', () => {
  expect(chatSucceeded({ ok: true })).toBe(true);
});

it('does not turn a refused outcome into a success', () => {
  expect(chatSucceeded({ ok: false, reason: 'forbidden' })).toBe(false);
  expect(chatSucceeded({ ok: false, reason: 'inventoryFull' })).toBe(false);
});

it('treats a command that never reached the tool as a failure', () => {
  expect(chatSucceeded(false)).toBe(false);
  expect(chatSucceeded(undefined)).toBe(false);
  expect(chatSucceeded('')).toBe(false);
});
