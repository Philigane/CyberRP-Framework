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
it('releaseOwner("police") also releases "police:call"', () => {
  const api = createClientApi(); const send = vi.fn();
  api.setPlayer({ characterId: 1, name: 'V', locale: 'fr' });
  api.provideEyeGlow({ send, isOn: () => true });
  api.handle.eyeGlow!.set('police', true); api.handle.eyeGlow!.set('police:call', true); api.handle.eyeGlow!.set('policeman', true);
  api.handle.eyeGlow!.releaseOwner('police');
  expect(send.mock.calls.slice(3)).toEqual([[{ owner: 'police', on: false }], [{ owner: 'police:call', on: false }]]);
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
it('emits down to other resources once per change', () => {
  const api = createClientApi(); const listener = vi.fn(); api.handle.on('down', listener);
  api.down(true); api.down(true); api.down(false);
  expect(listener.mock.calls).toEqual([[true], [false]]);
});
it('first person holds while any resource asks, tells each change once, and goes with the resource', () => {
  const api = createClientApi(); const change = vi.fn(); api.provideFirstPerson(change);
  api.handle.firstPerson!.set('phone', true); api.handle.firstPerson!.set('phone', true);
  api.handle.firstPerson!.set('radio', true); api.handle.firstPerson!.set('radio', false);
  expect(change.mock.calls).toEqual([[true]]);
  api.handle.firstPerson!.releaseOwner('phone');
  expect(change.mock.calls).toEqual([[true], [false]]);
});
it('crouch block holds while any resource asks, and goes with the resource', () => {
  const api = createClientApi();
  expect(api.blocksCrouch()).toBe(false);
  api.handle.crouchBlock!.set('phone', true);
  api.handle.crouchBlock!.set('radio', true);
  api.handle.crouchBlock!.set('radio', false);
  expect(api.blocksCrouch()).toBe(true);
  api.handle.crouchBlock!.releaseOwner('phone');
  expect(api.blocksCrouch()).toBe(false);
});
it('tells when a server callback answered null, and only then', async () => {
  const log = vi.fn(); const send = vi.fn(async () => 'null');
  const api = createClientApi(log, send);
  api.setPlayer({ characterId: 1, name: 'V', locale: 'fr' });
  expect(await api.handle.callbacks.call('shop', 'buy', null)).toBeNull();
  expect(log.mock.calls).toEqual([['CyberRP: server callback "shop:buy" answered null']]);
  send.mockResolvedValue('false');
  expect(await api.handle.callbacks.call('shop', 'buy', null)).toBe(false);
  expect(log).toHaveBeenCalledTimes(1);
});
