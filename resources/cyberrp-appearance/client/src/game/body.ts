import { mp } from './mp';

/**
 * The sex of V's body, read from the game: `IsBodyGenderMale()` on the state
 * of the customization system. `undefined` when the game does not answer
 * (no player yet, system not ready).
 */
export function readBodySex(): 'male' | 'female' | undefined {
  try {
    const state = mp.game.ScriptGameInstance.GetCharacterCustomizationSystem().GetState();
    return state.IsBodyGenderMale() ? 'male' : 'female';
  } catch {
    return undefined;
  }
}
