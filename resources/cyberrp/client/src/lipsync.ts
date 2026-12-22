import type { MpClient } from '@cybermp/client-types';
import type { gameObject } from '@cybermp/client-types/game';
import type { MouthProfileName } from '../../shared/voice-range';

/**
 * Procedural mouth movement for a speaking character. The jaw is driven
 * through the `edgefab_lipsync` feature that lipsync/cyberrp_lipsync.archive
 * adds to the facial graphs (LS1 route): `direction` = jaw opening 0..1,
 * `source` = envelope 0..1, `intensity` = 0.
 *
 * Nothing here listens to a voice: a caller says who speaks and how
 * (`setSpeaking`). The real voice detection is wired once CyberMP has
 * proximity chat; the mouth must never follow the push-to-talk key.
 */

export interface MouthProfile {
  /** jaw opening at the top of a syllable, picked in [minPeak, maxPeak] */
  minPeak: number;
  maxPeak: number;
  /** opening kept between syllables while speaking */
  floor: number;
  minSyllableMs: number;
  maxSyllableMs: number;
  /** chance that a syllable is a short closed pause */
  pauseChance: number;
  /** envelope rise and fall, in ms for the full 0..1 range */
  attackMs: number;
  releaseMs: number;
  /** time constant of the jaw following its target */
  smoothMs: number;
}

export const mouthProfiles: Record<MouthProfileName, MouthProfile> = {
  talk: {
    // in game the lips stayed sealed at 0.22-0.45 and parted only sometimes
    // at 0.42-0.6 (2026-11-28): every syllable peaks at 0.5 or more and there
    // are no closed pauses. This is the version the player liked best.
    minPeak: 0.5, maxPeak: 0.65, floor: 0.38,
    minSyllableMs: 120, maxSyllableMs: 210, pauseChance: 0,
    attackMs: 70, releaseMs: 160, smoothMs: 45,
  },
  shout: {
    minPeak: 0.65, maxPeak: 1, floor: 0.2,
    minSyllableMs: 170, maxSyllableMs: 300, pauseChance: 0.08,
    attackMs: 50, releaseMs: 220, smoothMs: 55,
  },
};

export interface MouthState {
  jaw: number;
  envelope: number;
  syllableMs: number;
  syllableLeftMs: number;
  peak: number;
}

export const restingMouth = (): MouthState => ({ jaw: 0, envelope: 0, syllableMs: 0, syllableLeftMs: 0, peak: 0 });

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

export const PROFILE_BLEND_MS = 400;

/** Linearly blends every profile field, with progress clamped to 0..1. Pure. */
export function blendProfiles(from: MouthProfile, to: MouthProfile, t: number): MouthProfile {
  const progress = clamp01(t);
  if (progress === 0) return { ...from };
  if (progress === 1) return { ...to };
  const blend = (key: keyof MouthProfile) => from[key] + (to[key] - from[key]) * progress;
  return {
    minPeak: blend('minPeak'), maxPeak: blend('maxPeak'), floor: blend('floor'),
    minSyllableMs: blend('minSyllableMs'), maxSyllableMs: blend('maxSyllableMs'),
    pauseChance: blend('pauseChance'), attackMs: blend('attackMs'),
    releaseMs: blend('releaseMs'), smoothMs: blend('smoothMs'),
  };
}

/** Advances the mouth by `dtMs`. `random` returns [0, 1). Pure. */
export function stepMouth(
  state: MouthState,
  profile: MouthProfile,
  speaking: boolean,
  dtMs: number,
  random: () => number,
): MouthState {
  const dt = Math.max(0, dtMs);
  const rate = speaking ? dt / profile.attackMs : -dt / profile.releaseMs;
  const envelope = clamp01(state.envelope + rate);

  let { syllableMs, syllableLeftMs, peak } = state;
  syllableLeftMs -= dt;
  if (speaking && syllableLeftMs <= 0) {
    syllableMs = profile.minSyllableMs + random() * (profile.maxSyllableMs - profile.minSyllableMs);
    syllableLeftMs = syllableMs;
    peak = random() < profile.pauseChance ? 0 : profile.minPeak + random() * (profile.maxPeak - profile.minPeak);
  }

  let target = 0;
  if (speaking && syllableMs > 0) {
    const progress = clamp01(1 - syllableLeftMs / syllableMs);
    target = profile.floor + (peak - profile.floor) * Math.max(0, Math.sin(Math.PI * progress));
    if (peak === 0) target = 0;
  }
  const follow = 1 - Math.exp(-dt / profile.smoothMs);
  const jaw = clamp01(state.jaw + (target - state.jaw) * follow);
  return { jaw, envelope, syllableMs, syllableLeftMs: Math.max(syllableLeftMs, -1), peak };
}

/** The mouth is closed and silent: the feature can be released. */
export const mouthAtRest = (state: MouthState) => state.envelope <= 0 && state.jaw < 0.01;

/** V and, in third person, the TPP head that carries the visible face. */
export function selfTargets(mp: MpClient): gameObject[] {
  const player = mp.game.GetPlayerObject() as gameObject | undefined;
  if (!player) return [];
  const targets = [player];
  try {
    const head = mp.game.ScriptGameInstance.GetTransactionSystem()
      .GetItemInSlot(player, 'AttachmentSlots.TppHead') as gameObject | undefined;
    if (head) targets.push(head);
  } catch {
    // no TPP head (first person): the player puppet alone
  }
  return targets;
}

export const LIPSYNC_TICK_MS = 33;

interface Speaker {
  resolve: () => gameObject[];
  profile: MouthProfile;
  profileName: MouthProfileName;
  blend: { from: MouthProfile; elapsedMs: number } | undefined;
  speaking: boolean;
  state: MouthState;
  sent: gameObject[];
}

export function createLipsync(
  mp: MpClient,
  log: (message: string, error?: unknown) => void,
  random: () => number = Math.random,
) {
  const speakers = new Map<string, Speaker>();
  let timer: ReturnType<typeof setInterval> | undefined;
  let last = 0;

  function send(target: gameObject, jaw: number, envelope: number) {
    const feature = new mp.game.AnimFeature_Bump();
    feature.direction = jaw;
    feature.source = envelope;
    feature.intensity = 0;
    mp.game.entAnimationControllerComponent.ApplyFeature(target, 'edgefab_lipsync', feature);
  }

  function release(key: string, speaker: Speaker) {
    speakers.delete(key);
    for (const target of speaker.sent) {
      try { send(target, 0, 0); } catch { /* entity gone */ }
    }
  }

  function tick() {
    const now = Date.now();
    const dt = Math.min(100, now - last);
    last = now;
    for (const [key, speaker] of speakers) {
      try {
        if (speaker.blend) {
          speaker.blend.elapsedMs += dt;
          speaker.profile = blendProfiles(speaker.blend.from, mouthProfiles[speaker.profileName],
            speaker.blend.elapsedMs / PROFILE_BLEND_MS);
          if (speaker.blend.elapsedMs >= PROFILE_BLEND_MS) speaker.blend = undefined;
        }
        speaker.state = stepMouth(speaker.state, speaker.profile, speaker.speaking, dt, random);
        if (!speaker.speaking && mouthAtRest(speaker.state)) {
          release(key, speaker);
          continue;
        }
        const targets = speaker.resolve();
        speaker.sent = targets;
        for (const target of targets) send(target, speaker.state.jaw, speaker.state.envelope);
      } catch (error) {
        log('CyberRP: lipsync ' + key + ' stopped', error);
        release(key, speaker);
      }
    }
    if (speakers.size === 0) stopTimer();
  }

  function stopTimer() {
    if (timer !== undefined) clearInterval(timer);
    timer = undefined;
  }

  /**
   * Starts (`profile` set) or stops (`null`) the mouth of `key`. Stopping
   * closes the mouth smoothly, then releases the feature.
   */
  function setSpeaking(key: string, resolve: () => gameObject[], profile: MouthProfileName | null) {
    const speaker = speakers.get(key);
    if (profile === null) {
      if (speaker) speaker.speaking = false;
      return;
    }
    if (speaker) {
      if (!speaker.speaking) {
        speaker.profile = mouthProfiles[profile];
        speaker.blend = undefined;
      } else if (speaker.profileName !== profile) {
        speaker.blend = { from: speaker.profile, elapsedMs: 0 };
      }
      speaker.profileName = profile;
      speaker.speaking = true;
      speaker.resolve = resolve;
    } else {
      speakers.set(key, {
        resolve, profile: mouthProfiles[profile], profileName: profile, blend: undefined,
        speaking: true, state: restingMouth(), sent: [],
      });
    }
    if (timer === undefined) {
      last = Date.now();
      timer = setInterval(tick, LIPSYNC_TICK_MS);
    }
  }

  /** Releases every mouth at once (resource stop). */
  function stopAll() {
    for (const [key, speaker] of speakers) release(key, speaker);
    stopTimer();
  }

  return { setSpeaking, stopAll, isActive: (key: string) => speakers.has(key) };
}
