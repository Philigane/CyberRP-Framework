import { EInputAction } from '@cybermp/client-types/enums';
import { describe, expect, it, vi } from 'vitest';
import { createCapture } from '../src/keys/capture';

it('captures only a game press, cancels Escape and reports forbidden keys', () => {
  const onKey = vi.fn(),
    onCancel = vi.fn(),
    onForbidden = vi.fn();
  const capture = createCapture({ onKey, onCancel, onForbidden });
  expect(capture.input(EInputAction.IACT_Press, 'IK_J')).toBe(false);
  capture.set(true);
  capture.input(EInputAction.IACT_Release, 'IK_J');
  expect(onKey).not.toHaveBeenCalled();
  capture.input(EInputAction.IACT_Press, 'IK_Escape');
  expect(onCancel).toHaveBeenCalledOnce();
  expect(onKey).not.toHaveBeenCalled();
  capture.set(true);
  capture.input(EInputAction.IACT_Press, 'IK_W');
  expect(onForbidden).toHaveBeenCalledWith('IK_W');
  capture.set(true);
  capture.input(EInputAction.IACT_Press, 'IK_J');
  expect(onKey).toHaveBeenCalledWith('IK_J');
  expect(capture.active()).toBe(false);
  expect(capture.input(EInputAction.IACT_Release, 'IK_J')).toBe(true);
});

describe('keys typed while the page has the keyboard', () => {
  it('takes one key without waiting for a release, Escape cancels', async () => {
    const { createCapture } = await import('../src/keys/capture');
    const onKey = vi.fn(),
      onCancel = vi.fn(),
      onForbidden = vi.fn();
    const capture = createCapture({ onKey, onCancel, onForbidden });
    expect(capture.take('IK_J')).toBe(false);
    capture.set(true);
    expect(capture.take('IK_J')).toBe(true);
    expect(onKey).toHaveBeenCalledWith('IK_J');
    expect(capture.active()).toBe(false);
    capture.set(true);
    capture.take('IK_Escape');
    expect(onCancel).toHaveBeenCalledOnce();
    capture.set(true);
    capture.take('IK_I');
    expect(onForbidden).toHaveBeenCalledWith('IK_I');
  });
});
