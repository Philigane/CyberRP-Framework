import type { AdminOutcome } from '../../../shared/admin-tools';

/** Chat commands guard `execute` with `&&`, so the result may also be a falsy guard value. */
export function chatSucceeded(result: AdminOutcome | false | '' | undefined): boolean {
  return !!result && result.ok;
}
