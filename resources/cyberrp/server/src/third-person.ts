import { z } from 'zod';

export const thirdPersonConfig = z.object({ allowThirdPerson: z.boolean().default(true) });

/** The JSON flag is live; no client procedure may change it. */
export function createThirdPersonPolicy(deps: {
  read(): unknown;
  viewers(): number[];
  publish(id: number, allowed: boolean): void;
  log(message: string, error?: unknown): void;
}) {
  let allowed = false;
  let invalid = false;
  function publish(id: number) {
    try { deps.publish(id, allowed); }
    catch (error) { deps.log('CyberRP: TPP permission publish failed for ' + id, error); }
  }
  function refresh() {
    let next = false;
    try {
      next = thirdPersonConfig.parse(deps.read()).allowThirdPerson;
      invalid = false;
    } catch (error) {
      if (!invalid) deps.log('CyberRP: TPP config invalid; permission disabled', error);
      invalid = true;
    }
    if (next !== allowed) {
      allowed = next;
      deps.log('CyberRP: TPP server permission=' + allowed);
      for (const id of deps.viewers()) publish(id);
    }
    return allowed;
  }
  return { refresh, publish, get: () => allowed };
}
