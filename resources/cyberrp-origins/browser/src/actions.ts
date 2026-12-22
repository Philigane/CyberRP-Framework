import { RpcError } from '@cybermp/rpc-browser';
import { server } from './rpc/server';
import { ui } from './store';

/** Picks a origin and keeps the server's draft up to date. */
export function selectOrigin(id: string): void {
  ui.selectedId = id;
  ui.error = undefined;
  server.origins.updateDraft.call({ originId: id }).catch(() => {
    // the draft is best effort: Continue still sends the pick
  });
}

export async function confirm(): Promise<void> {
  const originId = ui.selectedId;
  if (!originId || ui.busy) return;
  ui.busy = true;
  try {
    const result = await server.origins.complete.call({ originId });
    if (!result.ok) ui.error = result.reason;
  } catch (e) {
    ui.error = e instanceof RpcError ? 'origins.timeout' : 'origins.internal';
  } finally {
    ui.busy = false;
  }
}

export function back(): void {
  if (ui.busy) return;
  server.origins.back.call().catch(() => {
    ui.error = 'origins.internal';
  });
}
