import type { CreationSession } from '@cyberrp/sdk/types';
import type { SavedOption, Sex } from './config';

/** The creation session of each player standing on one step. */
export class PlayerSessions<S> {
  private readonly byPlayer = new Map<number, S>();
  set(playerId: number, state: S): void {
    this.byPlayer.set(playerId, state);
  }
  get(playerId: number): S | undefined {
    return this.byPlayer.get(playerId);
  }
  delete(playerId: number): void {
    this.byPlayer.delete(playerId);
  }
}

export interface AppearanceState {
  session: CreationSession;
  sex: Sex;
  originId: string;
  /** last draft pushed by the editor, handed to the flow by `snapshot` */
  draft?: SavedOption[];
  draftsBySex?: Partial<Record<Sex, SavedOption[]>>;
  keepPuppet?: boolean;
}

export function appearanceDraftOf(state: AppearanceState) {
  if (!state.draftsBySex) return state.draft ? { options: state.draft } : {};

  const identitySex = completedSex(state.session);
  // The CyberMP bridge rejects repeated object references in a payload.
  // Store the active draft only once, alongside the other body's choices.
  const bodies = { ...state.draftsBySex };
  if (state.draft) bodies[state.sex] = state.draft;
  return {
    bodies,
    bodySex: state.sex,
    ...(identitySex ? { identitySex } : {}),
  };
}

export interface OutfitState {
  session: CreationSession;
  originId: string;
  draft?: string[];
  /** garments the player validated: kept on the body when the wardrobe closes */
  keep: string[];
  closed: boolean;
  keepPuppet?: boolean;
  enteringWorld?: boolean;
}

/** Shared by both steps and the RPC handlers, which do not know which step is open. */
export class CreationSessions {
  readonly appearance = new PlayerSessions<AppearanceState>();
  readonly outfit = new PlayerSessions<OutfitState>();
  /**
   * Sex chosen in the mirror, over the identity sex it replaced. It outlives
   * the appearance session, so going to the outfit step and back keeps it; it
   * is dropped as soon as the identity sex is no longer the one it replaced
   * (the player chose again at the identity step).
   */
  readonly mirrorSex = new PlayerSessions<{ sex: Sex; over: Sex }>();
}

/** The sex of the appearance step: the mirror's choice, else the identity's. */
export function appearanceSex(
  sessions: CreationSessions,
  session: CreationSession,
): Sex | undefined {
  const identity = completedSex(session);
  const mirror = sessions.mirrorSex.get(session.playerId);
  if (!identity || !mirror) return identity;
  if (mirror.over !== identity) {
    sessions.mirrorSex.delete(session.playerId);
    return identity;
  }
  return mirror.sex;
}

const SEXES = ['male', 'female'] as const;

/** Sex chosen on the identity step, read from the completed steps. */
export function completedSex(session: CreationSession): Sex | undefined {
  const sex = (session.completed['identity'] as { sex?: unknown } | undefined)
    ?.sex;
  return SEXES.find((s) => s === sex);
}

/** Origin chosen on the origin step, read from the completed steps. */
export function completedOrigin(session: CreationSession): string | undefined {
  const id = (
    session.completed['origin'] as { originId?: unknown } | undefined
  )?.originId;
  return typeof id === 'string' && id !== '' ? id : undefined;
}
