/**
 * Workstream D — the choice of the sex of V's body.
 *
 * The choice is offered at the very beginning of the appearance step. The
 * body of V can only be switched **while the native mirror editor is open**
 * (outside of it, the state calls of the customization system wipe the
 * character: crash seen on 2026-11-21), and the game may forbid the switch
 * (`IsTransgenderAllowed`).
 *
 * The logic is pure: it says what to do, the caller does it.
 */

import type { BodySex } from './body-sex';

export type BodySexChoiceAction =
  /** the body has to be switched */
  | 'switch'
  /** the body already has the wanted sex: nothing to do */
  | 'already'
  /** the game forbids the switch */
  | 'refuse_transgender'
  /** the mirror editor is not open: the switch would wipe the character */
  | 'refuse_editor_closed';

export interface BodySexChoiceArgs {
  /** the sex of the body, as the game sees it */
  current: BodySex | undefined;
  /** the sex the player asked for */
  desired: BodySex;
  /** true when the native mirror editor is open */
  editorOpen: boolean;
  /** false when the game forbids the switch */
  transgenderAllowed: boolean;
}

export interface BodySexChoicePlan {
  action: BodySexChoiceAction;
  /** why the plan is what it is */
  reason: string;
  desired: BodySex;
  current: BodySex | undefined;
}

/**
 * What to do for a sex asked by the player.
 *
 * The order matters: the editor is checked first (the switch without it is
 * not safe), then the game setting, then the sex itself.
 */
export function planBodySexChoice(args: BodySexChoiceArgs): BodySexChoicePlan {
  const { current, desired } = args;
  if (!args.editorOpen) {
    return {
      action: 'refuse_editor_closed',
      reason: 'the body sex can only be switched while the mirror editor is open',
      desired,
      current,
    };
  }
  if (!args.transgenderAllowed) {
    return {
      action: 'refuse_transgender',
      reason: 'the game does not allow the switch (IsTransgenderAllowed is false)',
      desired,
      current,
    };
  }
  if (current === desired) {
    return { action: 'already', reason: `the body already is ${desired}`, desired, current };
  }
  return {
    action: 'switch',
    reason: `the body goes from ${current ?? 'unknown'} to ${desired}`,
    desired,
    current,
  };
}
