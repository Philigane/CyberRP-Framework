import { RpcError } from '@cybermp/rpc-browser';

export type Outcome = { ok: true } | { ok: false; reason: string };

/** Runs a server call returning an `Outcome`; a transport failure becomes a reason key. */
export async function runCall(fn: () => Promise<Outcome>): Promise<Outcome> {
  try {
    return await fn();
  } catch (e) {
    return {
      ok: false,
      reason: e instanceof RpcError ? 'errors.timeout' : 'errors.internal',
    };
  }
}
