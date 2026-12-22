import { mp } from './mp';

/**
 * The sex of V's body, read from the game: `IsBodyGenderMale()` on the state
 * of the customization system. `undefined` when the game does not answer
 * (no player yet, system not ready).
 * (Same logic as the cyberrp-appearance resource: copied, not imported.)
 */
export function readBodySex(): 'male' | 'female' | undefined {
  try {
    const state = mp.game.ScriptGameInstance.GetCharacterCustomizationSystem().GetState();
    return state.IsBodyGenderMale() ? 'male' : 'female';
  } catch {
    return undefined;
  }
}

export interface BodyReporterDeps {
  read(): 'male' | 'female' | undefined;
  send(sex: 'male' | 'female'): Promise<unknown>;
  log(message: string, error?: unknown): void;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
}

export const BODY_RETRY_MS = 2000;
export const BODY_RETRIES = 5;

/**
 * Reports the body sex to the server when the Identity step shows. A failed
 * read is retried every 2 s, 5 times; a new report cancels the previous one.
 */
export function createBodyReporter(d: BodyReporterDeps) {
  let timer: unknown;
  const cancel = () => {
    if (timer !== undefined) d.clearTimer(timer);
    timer = undefined;
  };
  const attempt = (left: number) => {
    const sex = d.read();
    if (sex) {
      d.send(sex).catch((err: unknown) => d.log('CyberRP: reporting the body sex failed', err));
      return;
    }
    if (left <= 0) {
      d.log('CyberRP: the body sex could not be read');
      return;
    }
    timer = d.setTimer(() => attempt(left - 1), BODY_RETRY_MS);
  };
  return {
    onCreationShown(stepId: string): void {
      if (stepId !== 'identity') return;
      cancel();
      attempt(BODY_RETRIES);
    },
    cancel,
  };
}
