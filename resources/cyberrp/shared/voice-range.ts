/**
 * The four voice ranges a player cycles through with the range key.
 * They choose the mouth animation, HUD icon and radius of the F11 ring.
 * CyberMP's voice channels cannot change how far a voice carries yet.
 */
export const voiceRanges = ['whisper', 'normal', 'shout', 'yell'] as const;
export type VoiceRange = (typeof voiceRanges)[number];
export type VoiceRangeMeters = Record<VoiceRange, number>;
export const defaultVoiceRangeMeters: VoiceRangeMeters = { whisper: 3, normal: 10, shout: 25, yell: 40 };

/** The two mouth animations: discreet lips, or a wide-open shout. */
export type MouthProfileName = 'talk' | 'shout';

export const voiceRangeProfile: Record<VoiceRange, MouthProfileName> = {
  whisper: 'talk',
  normal: 'talk',
  shout: 'shout',
  yell: 'shout',
};

export const defaultVoiceRange: VoiceRange = 'normal';

export function isVoiceRange(value: unknown): value is VoiceRange {
  return typeof value === 'string' && (voiceRanges as readonly string[]).includes(value);
}

/** whisper → normal → shout → yell → whisper */
export function nextVoiceRange(range: VoiceRange): VoiceRange {
  return voiceRanges[(voiceRanges.indexOf(range) + 1) % voiceRanges.length]!;
}
