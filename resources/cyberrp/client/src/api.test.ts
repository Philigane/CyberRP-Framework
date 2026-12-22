import { expect, it, vi } from 'vitest';
import { createClientApi } from './api';
it('relays owner requests and only releases active owners', () => {
  const api = createClientApi(); const send = vi.fn();
  api.setPlayer({ characterId: 1, name: 'V', locale: 'fr' });
  api.provideEyeGlow({ send, isOn: () => true });
  api.handle.eyeGlow!.set('police', true);
  expect(send).toHaveBeenCalledWith({ owner: 'police', on: true });
  expect(api.handle.eyeGlow!.isOn()).toBe(true);
  api.handle.eyeGlow!.releaseOwner('other'); expect(send).toHaveBeenCalledTimes(1);
  api.handle.eyeGlow!.releaseOwner('police');
  expect(send).toHaveBeenLastCalledWith({ owner: 'police', on: false });
  api.handle.eyeGlow!.releaseOwner('police'); expect(send).toHaveBeenCalledTimes(2);
});
it('emits eyeGlow once per on/off change', () => {
  const api = createClientApi(); const listener = vi.fn(); api.handle.on('eyeGlow', listener);
  api.eyeGlow(true); api.eyeGlow(true); api.eyeGlow(false); api.eyeGlow(false);
  expect(listener.mock.calls).toEqual([[true], [false]]);
});
it('releases all relayed owners on shutdown and clears the local event', () => {
  const api = createClientApi(); const send = vi.fn();
  api.setPlayer({ characterId: 1, name: 'V', locale: 'fr' });
  api.provideEyeGlow({ send, isOn: () => true });
  api.handle.eyeGlow!.set('police', true); api.handle.eyeGlow!.set('cyberrp:map', true);
  api.releaseEyeGlow();
  expect(send.mock.calls.slice(2)).toEqual([[{ owner: 'police', on: false }], [{ owner: 'cyberrp:map', on: false }]]);
});
it('refuses reserved and malformed owners', () => {
  const api = createClientApi(); const send = vi.fn(); api.provideEyeGlow({ send, isOn: () => false });
  expect(() => api.handle.eyeGlow!.set('cyberrp:admin', true)).toThrow(TypeError);
  expect(() => api.handle.eyeGlow!.set('', true)).toThrow(TypeError);
  expect(send).not.toHaveBeenCalled();
});
