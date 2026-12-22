/**
 * Workstream D — the sex of V's body.
 *
 * The sex of the body is read from the game (`body.ts`, `IsBodyGenderMale()`).
 * This module is the spike of the write path: switching the sex of the body
 * at run time.
 *
 * Constraints observed so far:
 *
 * - the switch can only happen **while the native mirror editor is open**;
 *   outside of it, the state calls of the customization system wipe the
 *   character (crash seen on 2026-11-21);
 * - the game may refuse the switch when `IsTransgenderAllowed()` is false;
 * - `SetIsBodyGenderMale` alone is not known to rebuild the body mesh: the
 *   options have to be bound to the puppet again with
 *   `SetCustomizationOptionsResource(puppet, isMale)`.
 *
 * The logic is kept pure and injectable (`BodySexIo`) so it can be tested
 * without the game; `gameBodySexIo()` is the real implementation.
 */

import { mp } from './mp';

export type BodySex = 'male' | 'female';

/** What the game is asked to do, computed without touching the game. */
export interface BodySexPlan {
  /** True when the body has to be switched. */
  flip: boolean;
  /** The native calls to run, in order. */
  steps: string[];
  /** Why the plan is what it is. */
  reason: string;
}

/** The game calls the switch needs, injectable for the tests. */
export interface BodySexIo {
  /** The sex of the body, as the game sees it. */
  readSex(): BodySex | undefined;
  /** False when the game forbids the switch. */
  isTransgenderAllowed(): boolean;
  /** `gameuiICharacterCustomizationState.SetIsBodyGenderMale`. */
  setStateSex(isMale: boolean): void;
  /** `gameuiICharacterCustomizationSystem.SetCustomizationOptionsResource`. */
  bindOptionsResource(isMale: boolean): void;
  /** Redraws the option list of the native editor. */
  refreshList(): void;
  /** The body type of the puppet, for the log. */
  readBodyType?(): string | undefined;
  /** The resolved gender name of the puppet, for the log. */
  readResolvedGender?(): string | undefined;
}

/**
 * What has to be done to give V the wanted sex.
 *
 * - the game refuses the switch when transgender is not allowed;
 * - nothing has to be done when the body already has the wanted sex;
 * - the sex of the state is set first, then the options are bound to the
 *   puppet again with the new sex, then the list is redrawn.
 */
export function planBodySexSwitch(
  current: BodySex | undefined,
  desired: BodySex,
  transgenderAllowed: boolean,
): BodySexPlan {
  if (!transgenderAllowed) {
    return {
      flip: false,
      steps: [],
      reason: 'the game does not allow the switch (IsTransgenderAllowed is false)',
    };
  }
  if (current === desired) {
    return { flip: false, steps: [], reason: `the body already is ${desired}` };
  }
  const isMale = desired === 'male';
  return {
    flip: true,
    steps: [
      `SetIsBodyGenderMale(${isMale})`,
      `SetCustomizationOptionsResource(puppet, ${isMale})`,
      'RefreshList()',
    ],
    reason: `the body goes from ${current ?? 'unknown'} to ${desired}`,
  };
}

/** The result of a switch, with the log of what was done. */
export interface BodySexResult {
  ok: boolean;
  /** What was done, one line per step. */
  log: string[];
  /** The plan that was followed. */
  plan: BodySexPlan;
  /** The sex of the body after the switch, as the game sees it. */
  after: BodySex | undefined;
}

/**
 * Runs the switch. Every call is guarded: a failing native call must not
 * break the editor, it is logged and the switch is reported as failed.
 */
export function applyBodySex(desired: BodySex, io: BodySexIo): BodySexResult {
  const log: string[] = [];
  const current = safeRead(io);
  let allowed = true;
  try {
    allowed = io.isTransgenderAllowed();
  } catch (error) {
    log.push(`IsTransgenderAllowed() failed: ${String(error)}`);
    allowed = false;
  }
  const plan = planBodySexSwitch(current, desired, allowed);
  log.push(`body sex: ${current ?? 'unknown'} -> ${desired} (${plan.reason})`);
  if (!plan.flip) {
    return { ok: false, log, plan, after: current };
  }

  const isMale = desired === 'male';
  try {
    io.setStateSex(isMale);
    log.push(`SetIsBodyGenderMale(${isMale}) done`);
  } catch (error) {
    log.push(`SetIsBodyGenderMale(${isMale}) failed: ${String(error)}`);
    return { ok: false, log, plan, after: safeRead(io) };
  }
  try {
    io.bindOptionsResource(isMale);
    log.push(`SetCustomizationOptionsResource(puppet, ${isMale}) done`);
  } catch (error) {
    log.push(`SetCustomizationOptionsResource(puppet, ${isMale}) failed: ${String(error)}`);
    return { ok: false, log, plan, after: safeRead(io) };
  }
  try {
    io.refreshList();
    log.push('RefreshList() done');
  } catch (error) {
    log.push(`RefreshList() failed: ${String(error)}`);
  }
  const bodyType = safeReadOptional(io, 'readBodyType');
  const gender = safeReadOptional(io, 'readResolvedGender');
  if (bodyType !== undefined || gender !== undefined) {
    log.push(`the puppet now says: body type ${bodyType ?? 'unknown'}, gender ${gender ?? 'unknown'}`);
  }
  return { ok: true, log, plan, after: safeRead(io) };
}

function safeReadOptional(
  io: BodySexIo,
  name: 'readBodyType' | 'readResolvedGender',
): string | undefined {
  try {
    return io[name]?.();
  } catch {
    return undefined;
  }
}

function safeRead(io: BodySexIo): BodySex | undefined {
  try {
    return io.readSex();
  } catch {
    return undefined;
  }
}

/** The native calls, as they are exposed by the game. */
interface NativeSystem {
  SetCustomizationOptionsResource(puppet: unknown, isMale: boolean): void;
  IsTransgenderAllowed(): boolean;
}

/**
 * The real game implementation. The puppet is the local player: the game
 * gives it as a handle, and the options are bound to it.
 */
export function gameBodySexIo(): BodySexIo {
  const system = () =>
    mp.game.ScriptGameInstance.GetCharacterCustomizationSystem();
  const player = () => {
    const game = mp.game as unknown as { GetPlayer?: () => unknown };
    return game.GetPlayer?.();
  };
  return {
    readSex: () => {
      const state = system().GetState();
      return state.IsBodyGenderMale() ? 'male' : 'female';
    },
    isTransgenderAllowed: () => (system() as unknown as NativeSystem).IsTransgenderAllowed(),
    setStateSex: (isMale) => {
      system().GetState().SetIsBodyGenderMale(isMale);
    },
    bindOptionsResource: (isMale) => {
      const puppet = player();
      if (!puppet) throw new Error('the local player is not available');
      (system() as unknown as NativeSystem).SetCustomizationOptionsResource(puppet, isMale);
    },
    refreshList: () => {
      // The list is redrawn by the native editor menu; when it is not there
      // the switch still stands, the list is rebuilt on the next open.
    },
    readBodyType: () => {
      const puppet = player() as { GetBodyType?: () => string } | undefined;
      return puppet?.GetBodyType?.();
    },
    readResolvedGender: () => {
      const puppet = player() as { GetResolvedGenderName?: () => string } | undefined;
      return puppet?.GetResolvedGenderName?.();
    },
  };
}

/**
 * The sex asked for, waiting for the editor to be open.
 *
 * The switch needs the mirror editor: the identity step (or the appearance
 * step) asks for a sex, and the editor applies it when it is ready.
 */
let pending: BodySex | undefined;

/** Asks for a sex: it is applied as soon as the mirror editor is open. */
export function requestBodySex(desired: BodySex): void {
  pending = desired;
}

/** The sex asked for, if any. */
export function pendingBodySex(): BodySex | undefined {
  return pending;
}

/** Forgets the sex asked for. */
export function clearPendingBodySex(): void {
  pending = undefined;
}

/**
 * Applies the sex asked for, if any. To be called when the editor is open
 * and its puppet is ready, **before** the options are read or applied.
 */
export function applyPendingBodySex(log: (message: string) => void): boolean {
  const desired = pending;
  if (!desired) return false;
  pending = undefined;
  const result = applyBodySex(desired, gameBodySexIo());
  for (const line of result.log) log(`CyberRP appearance: body sex — ${line}`);
  return result.ok;
}
