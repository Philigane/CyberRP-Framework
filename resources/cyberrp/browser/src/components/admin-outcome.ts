import type { AdminOutcome } from '../../../shared/admin-tools';
import type { Status } from './ui/feedback';

type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** Maps an admin action result to the status line: refusals are errors, success only shows when a message is given. */
export function outcomeStatus(outcome: AdminOutcome, t: Translate, success?: string): Status | undefined {
  if (!outcome.ok) return { kind: 'error', text: t('admin.refusal.' + outcome.reason) };
  return success ? { kind: 'success', text: t(success) } : undefined;
}
