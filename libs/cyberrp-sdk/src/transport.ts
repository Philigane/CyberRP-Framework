import { CyberRPVersionMismatch } from './errors';
import type { CyberRPCoreHandle } from './types';
import { API_MAJOR } from './version';

/** The part of the server `mp` the SDK needs. */
export interface MpLike {
  events: {
    on(event: string, handler: (...args: any[]) => void): void;
    emit(event: string, ...args: any[]): void;
  };
  resources: { getCurrentName(): string };
}

export type HandshakeReply =
  | { ok: true; handle: CyberRPCoreHandle }
  | { ok: false; error: string };

/** Event the core listens to (TRANSPORT_SERVER = events). */
export const HANDSHAKE_EVENT = 'cyberrp:handshake';

/**
 * Asks the core for its handle. Synchronous: the core replies from inside the
 * local event. The only place that knows the transport.
 * Returns undefined when nobody answered; throws CyberRPVersionMismatch when
 * the core refused this SDK's major.
 */
export function requestHandle(
  mp: MpLike,
  owner: string,
): CyberRPCoreHandle | undefined {
  let reply: HandshakeReply | undefined;
  mp.events.emit(HANDSHAKE_EVENT, API_MAJOR, owner, (r: HandshakeReply) => {
    reply = r;
  });
  if (!reply) return undefined;
  if (!reply.ok) {
    const coreMajor = Number(/core API major (\d+)/.exec(reply.error)?.[1] ?? 0);
    throw new CyberRPVersionMismatch(API_MAJOR, coreMajor);
  }
  return reply.handle;
}
