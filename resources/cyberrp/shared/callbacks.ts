import type { CallbackReply, JsonValue } from '../../../libs/cyberrp-sdk/src/types';

export const callbackTimeout = 5000;
export const maxCallbackPayload = 16_384;
const token = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,63}$/;
export type CallbackRequest = { owner: string; name: string; payload: string };

function keyOf(owner: string, name: string) {
  if (!token.test(owner) || !token.test(name)) throw new Error('CyberRP: invalid callback name');
  return owner + ':' + name;
}

export function callbackRequest(owner: string, name: string, data: JsonValue = null): CallbackRequest {
  keyOf(owner, name);
  return { owner, name, payload: encodeCallback(data) };
}

export function encodeCallback(data: JsonValue): string {
  const payload = JSON.stringify(data);
  if (typeof payload !== 'string' || payload.length > maxCallbackPayload) {
    throw new Error('CyberRP: callback payload too large or not JSON');
  }
  return payload;
}

export function decodeCallback(payload: string): JsonValue {
  if (typeof payload !== 'string' || payload.length > maxCallbackPayload) {
    throw new Error('CyberRP: invalid callback payload');
  }
  return JSON.parse(payload) as JsonValue;
}

export function createCallbacks<Args extends unknown[]>() {
  const callbacks = new Map<string, (...args: [...Args, JsonValue]) => CallbackReply>();
  return {
    register(owner: string, name: string, handler: (...args: [...Args, JsonValue]) => CallbackReply) {
      const key = keyOf(owner, name);
      if (callbacks.has(key)) throw new Error('CyberRP: callback already registered (' + key + ')');
      callbacks.set(key, handler);
      return () => { if (callbacks.get(key) === handler) callbacks.delete(key); };
    },
    release(owner: string) {
      for (const key of callbacks.keys()) if (key.startsWith(owner + ':')) callbacks.delete(key);
    },
    async invoke(input: CallbackRequest, ...args: Args): Promise<string> {
      const run = callbacks.get(keyOf(input.owner, input.name));
      if (!run) throw new Error('CyberRP: callback unavailable');
      return encodeCallback(await run(...args, decodeCallback(input.payload)));
    },
  };
}

export function limitCallbacks<Key>() {
  const active = new Map<Key, number>();
  return async function run<T>(key: Key, invoke: () => Promise<T> | T): Promise<T> {
    const pending = active.get(key) ?? 0;
    if (pending >= 8) throw new Error('CyberRP: too many pending callbacks');
    active.set(key, pending + 1);
    try {
      return await invoke();
    } finally {
      const remaining = (active.get(key) ?? 1) - 1;
      if (remaining === 0) active.delete(key);
      else active.set(key, remaining);
    }
  };
}
