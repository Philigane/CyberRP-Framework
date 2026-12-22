import type { NativeLanguage } from '../../shared/locale';
import type { ClientPlayerInfo, Locale } from '@cyberrp/sdk/types';
import type { EntryScene } from './entry-scene';
import type { ClientHandlers } from './rpc/router';
import type { Screens } from './screens';
import { setCoreTexts } from '../../shared/core-texts';
import { setFallbackLocale } from '../../shared/ui';

type Vector3 = { x: number; y: number; z: number };

/** What the server orders act on (split out of index.ts so it can be tested). */
export interface HandlerDeps {
  screens: Pick<
    Screens,
    | 'showLogin'
    | 'showCharacters'
    | 'showCreation'
    | 'creationError'
    | 'draftRestored'
    | 'setLocale'
    | 'hide'
  >;
  scene: Pick<EntryScene, 'activate' | 'deactivate'>;
  clientApi: { setPlayer(info: ClientPlayerInfo): void; clearPlayer(): void };
  tokens: { save(token: string): void; clear(): void };
  locales: { save(locale: Locale): void };
  /** lot 11h-2: the game's own language follows the player's */
  nativeLanguage?: { apply(code: string, options?: NativeLanguage): void };
  beforeSpawn?(): void;
  leaveDraft?(): void;
  spawn(position: Vector3, yaw: number, bodySex?: 'male' | 'female'): void;
  teleport(position: Vector3, yaw?: number): void;
  adminPosition(serverPosition?: Vector3): void;
  adminNoclip(enabled: boolean): void;
  adminNoclipProtection(enabled: boolean): void;
  adminStealthVisibility(playerIds: number[]): void;
  adminFlightState: ClientHandlers['adminFlightState'];
  unstuck: ClientHandlers['unstuck'];
  /** a creation step was shown (the Identity one reports the body sex) */
  onCreationShown(stepId: string): void;
}

/** The handler of each server order. */
export function buildHandlers(d: HandlerDeps): ClientHandlers {
  return {
    showLogin(input) {
      d.leaveDraft?.();
      d.scene.activate();
      d.screens.showLogin(input);
    },
    showCharacters(input) {
      d.leaveDraft?.();
      d.scene.activate();
      d.screens.showCharacters(input);
    },
    showCreation(input) {
      d.scene.activate();
      d.onCreationShown(input.stepId);
      d.screens.showCreation(input);
    },
    creationError: (input) => {
      if (input.key === 'creation.failed') d.leaveDraft?.();
      d.screens.creationError(input);
    },
    draftRestored: () => d.screens.draftRestored(),
    spawn({ position, yaw, bodySex }) {
      d.beforeSpawn?.();
      d.leaveDraft?.();
      d.screens.hide();
      d.scene.deactivate();
      d.spawn(position, yaw, bodySex);
    },
    teleport: ({ position, yaw }) => d.teleport(position, yaw),
    adminPosition: ({ position }) => d.adminPosition(position),
    adminNoclip: d.adminNoclip,
    adminNoclipProtection: d.adminNoclipProtection,
    adminStealthVisibility: d.adminStealthVisibility,
    adminFlightState: d.adminFlightState,
    unstuck: d.unstuck,
    setLocale(state) {
      d.locales.save(state.locale);
      setCoreTexts(state.locale, state.texts, state.defaultLocale);
      setFallbackLocale(state.defaultLocale);
      d.screens.setLocale(state);
      d.nativeLanguage?.apply(state.locale, state.native);
    },
    remember: (token) => d.tokens.save(token),
    forget: () => d.tokens.clear(),
    playerLoaded(info) {
      // After a core restart the player is resumed in place, without a spawn
      // order: this is what takes the "Connecting" screen down then.
      d.screens.hide();
      d.scene.deactivate();
      d.clientApi.setPlayer(info);
    },
    playerDropped: () => d.clientApi.clearPlayer(),
  };
}
