/**
 * Headless integration probe: an SDK built for API major 2 must be refused
 * by a major-1 core. Emits the handshake directly (no SDK dependency).
 */

interface ProbeMp {
  events: {
    on(event: string, handler: (...args: any[]) => void): void;
    emit(event: string, ...args: any[]): void;
  };
}

type Reply = { ok: true } | { ok: false; error: string };

const mp = (globalThis as unknown as { mp: ProbeMp }).mp;
let done = false;

function attempt(): void {
  if (done) return;
  let reply: Reply | undefined;
  mp.events.emit('cyberrp:handshake', 2, 'cyberrp-sdk-probe-v2', (r: Reply) => {
    reply = r;
  });
  if (!reply) return; // core not up yet: retried on cyberrp:started
  done = true;
  if (!reply.ok && /CyberRPVersionMismatch/.test(reply.error)) {
    console.log('PROBE ok refused');
  } else {
    console.log(`PROBE fail refused: ${JSON.stringify(reply)}`);
  }
}

mp.events.on('cyberrp:started', attempt);
attempt();
