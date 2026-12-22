import { localizedText } from '../i18n/localized-schema';
import type { Permission } from '@cyberrp/sdk/types';
import { z } from 'zod';
import type { ActionDecl } from '../../../shared/ui';
import { isBindableKey } from '../../../shared/ui-keys';

const text = z.union([
  z.string().min(1).max(200),
  localizedText(200),
]);
export const actionIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9_.-]+:[A-Za-z0-9_.-]+$/)
  .max(160);
export const actionDeclSchema = z.strictObject({
  id: actionIdSchema,
  label: text,
  category: text,
  defaultKey: z.string().refine(isBindableKey).nullable(),
  permission: z
    .enum([
      'position',
      'teleport',
      'noclip',
      'unstuck',
      'kick',
      'ban',
      'players',
      'give',
      'vehicle',
      'worldLocal',
      'worldServer',
      'eyeGlow',
      'health',
      'world',
      'bank',
      'jobs',
      'vehicles',
      'announce',
    ])
    .optional(),
  toggles: z.string().min(1).max(80).optional(),
});

export type ServerActions = ReturnType<typeof createServerActions>;
export function createServerActions(deps: {
  send(playerId: number, list: ActionDecl[]): void;
  players(): number[];
  can(playerId: number, permission: Permission): boolean;
  now(): number;
  log(m: string): void;
}) {
  const actions = new Map<
    string,
    { owner: string; def: ActionDecl; onPress(playerId: number): void }
  >();
  const rates = new Map<
    number,
    Map<string, { start: number; count: number; warned: boolean }>
  >();
  function listFor(playerId: number) {
    return [...actions.values()]
      .filter((a) => !a.def.permission || deps.can(playerId, a.def.permission))
      .map((a) => actionDeclSchema.parse(a.def));
  }
  function resend(playerId?: number) {
    for (const id of playerId === undefined ? deps.players() : [playerId])
      deps.send(id, listFor(id));
  }
  function remove(id: string) {
    actions.delete(id);
    for (const rate of rates.values()) rate.delete(id);
  }
  return {
    register(
      owner: string,
      input: ActionDecl,
      onPress: (playerId: number) => void,
    ) {
      const def = actionDeclSchema.parse(input);
      if (actions.has(def.id))
        throw new Error(`Duplicate key action: ${def.id}`);
      const entry = { owner, def, onPress };
      actions.set(def.id, entry);
      resend();
      return () => {
        if (actions.get(def.id) === entry) {
          remove(def.id);
          resend();
        }
      };
    },
    releaseOwner(owner: string) {
      for (const [id, a] of actions) if (a.owner === owner) remove(id);
      resend();
    },
    listFor,
    resend,
    press(playerId: number, id: string) {
      const action = actions.get(id);
      if (
        !action ||
        !deps.players().includes(playerId) ||
        (action.def.permission && !deps.can(playerId, action.def.permission))
      )
        return;
      let playerRates = rates.get(playerId);
      if (!playerRates) {
        playerRates = new Map();
        rates.set(playerId, playerRates);
      }
      const now = deps.now();
      let rate = playerRates.get(id);
      if (!rate || now - rate.start >= 1000 || now < rate.start) {
        rate = { start: now, count: 0, warned: false };
        playerRates.set(id, rate);
      }
      if (++rate.count > 10) {
        if (!rate.warned) {
          rate.warned = true;
          deps.log(
            `CyberRP: [keys] rate limit player=${playerId} action=${id}`,
          );
        }
        return;
      }
      try {
        const result: unknown = action.onPress(playerId);
        if (result instanceof Promise)
          void result.catch((e) =>
            deps.log(`CyberRP: [keys] handler failed ${id}: ${String(e)}`),
          );
      } catch (e) {
        deps.log(`CyberRP: [keys] handler failed ${id}: ${String(e)}`);
      }
    },
    // Server actions currently expose onPress only. Keep the release transport explicit.
    release(_playerId: number, _id: string) {},
    dropped(playerId: number) {
      rates.delete(playerId);
    },
  };
}
