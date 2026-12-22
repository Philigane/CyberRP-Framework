/**
 * Which action the "Réessayer" button repeats.
 *
 * The server refuses an action with a key of the `appearance` namespace
 * (`appearance.error_forbidden`, ...). A failure that never reached the server
 * is the generic one. Some keys mean the editor itself could not open: only
 * re-opening it can help.
 */

/** Keys of the `appearance` namespace, without their prefix. */
const bare = (key: string): string => (key.startsWith('appearance.') ? key.slice('appearance.'.length) : key);

/** The editor could not open: re-opening it is the only way forward. */
const EDITOR_ERRORS = new Set(['error_reconnect', 'error_editor_timeout']);
/** The creation session is over: nothing to retry. */
const NO_RETRY_ERRORS = new Set(['no_session']);

export type RetryKind = 'editor' | 'action' | 'none';

/**
 * What the Retry button of an error does: re-open the editor, repeat the
 * action that failed, or nothing at all (the session is over).
 */
export function retryKind(key: string | undefined): RetryKind {
  if (!key) return 'none';
  const name = bare(key);
  if (NO_RETRY_ERRORS.has(name)) return 'none';
  if (EDITOR_ERRORS.has(name)) return 'editor';
  return 'action';
}

/** Keys of a refusal the server sent (the player did something not allowed). */
const SERVER_REFUSALS = new Set([
  'error_invalid',
  'error_unknown_option',
  'error_forbidden',
  'error_duplicate_option',
  'error_unknown_garment',
  'error_garment_slot',
]);

/**
 * True when the server refused the action, as opposed to a failure that never
 * reached it: the message shown to the player differs.
 */
export function isServerRefusal(key: string | undefined): boolean {
  if (!key) return false;
  return SERVER_REFUSALS.has(bare(key));
}
