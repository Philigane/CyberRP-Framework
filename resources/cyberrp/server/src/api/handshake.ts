import { API_MAJOR } from '@cyberrp/sdk/server';
import type { CyberRPCoreHandle } from '@cyberrp/sdk/types';

/** The part of `mp` the handshake needs. */
export interface HandshakeMp {
  events: {
    on(event: string, handler: (...args: any[]) => void): void;
    off?(event: string, handler: (...args: any[]) => void): void;
    emit(event: string, ...args: any[]): void;
  };
}

export type HandshakeReply =
  | { ok: true; handle: CyberRPCoreHandle }
  | { ok: false; error: string };

/**
 * Serves the handle to SDKs over the local `cyberrp:handshake` event
 * (TRANSPORT_SERVER = events; mp.exports does not exist on the server).
 * Emits `cyberrp:started` once installed. Returns `stopping()` to announce
 * `cyberrp:stopping` before the core goes down, and `uninstall()` to stop
 * answering (when the runtime has `events.off`).
 */
export function installHandshake(
  mp: HandshakeMp,
  handle: CyberRPCoreHandle,
  log: (message: string) => void = (m) => console.error(m),
): { stopping(): void; uninstall(): void } {
  const listener = (
    apiMajor: number,
    owner: string,
    reply: (r: HandshakeReply) => void,
  ): void => {
    if (apiMajor !== API_MAJOR) {
      log(
        `CyberRPVersionMismatch: resource "${owner}" uses SDK API major ${apiMajor}, core API major ${API_MAJOR}`,
      );
      reply({
        ok: false,
        error: `CyberRPVersionMismatch: core API major ${API_MAJOR}, SDK major ${apiMajor}`,
      });
      return;
    }
    try {
      reply({ ok: true, handle });
    } catch (err) {
      // The runtime copies event arguments across resources; a failure here
      // would otherwise be silent and leave the SDK "unavailable".
      log(`CyberRP: handshake reply to "${owner}" failed: ${String(err)}`);
    }
  };
  mp.events.on('cyberrp:handshake', listener);
  mp.events.emit('cyberrp:started');
  return {
    stopping: () => mp.events.emit('cyberrp:stopping'),
    uninstall: () => mp.events.off?.('cyberrp:handshake', listener),
  };
}
