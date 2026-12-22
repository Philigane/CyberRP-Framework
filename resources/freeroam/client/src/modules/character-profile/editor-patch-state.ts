import { injectable } from 'inversify';

/**
 * Whether the `/appearance` editor of the current session shows the saved
 * options:
 *
 * - `pending`: not yet (the patch is running, timed out, failed, or the
 *   profile is not loaded);
 * - `done`: the saved options were applied and the list refreshed;
 * - `n/a`: the profile is loaded and holds no saved options, so the editor
 *   starts from the state of the game.
 *
 * Written by `AppearanceCopiesService`, read by `CharacterProfileService`: a
 * confirm is only saved when the status is `done` or `n/a`.
 */
export type EditorPatchStatus = 'pending' | 'done' | 'n/a';

@injectable()
export class EditorPatchState {
  private current: EditorPatchStatus = 'pending';
  private session = 0;

  /** A new editor session starts: nothing is patched yet. */
  startSession(): number {
    this.session++;
    this.current = 'pending';
    return this.session;
  }

  /** The id of the current editor session. */
  sessionId(): number {
    return this.session;
  }

  status(): EditorPatchStatus {
    return this.current;
  }

  /** Sets the status, unless the session it belongs to is over. */
  set(session: number, status: EditorPatchStatus): void {
    if (session !== this.session) return;
    this.current = status;
  }
}
