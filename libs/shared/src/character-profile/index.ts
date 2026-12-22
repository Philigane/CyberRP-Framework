import z from 'zod';

export const zCharacterAppearanceOption = z.object({
  category: z.enum(['head', 'body', 'arms']),
  name: z.string().min(1).max(160),
  // Cyberpunk option values can exceed 10,000 (for example for indexed
  // appearance assets). The old arbitrary cap rejected the entire profile.
  index: z.number().int().nonnegative().safe(),
  /**
   * Position of the option in the list of its category. The name of the
   * selected appearance changes when the player picks another variant, so the
   * position is the stable key used to find the slot again at restore time.
   */
  slot: z.number().int().nonnegative().safe().optional(),
});

export const zCharacterAppearanceComponent = z.object({
  componentName: z.string().min(1).max(160),
  componentClass: z.string().min(1).max(160),
  meshPath: z.string().min(1).max(512),
  appearanceName: z.string().max(160),
});

/**
 * One visual mesh component of the playable character, captured from the
 * native entity components (`entIComponent`). The three fields the CyberMP
 * developers asked for are all present: the mesh path, the appearance name and
 * the component name.
 */
export const zCharacterAppearanceComponentSnapshot = z.object({
  /** `entIComponent.GetName()`, stable between two sessions of the same build. */
  componentName: z.string().min(1).max(160),
  /**
   * `entIComponent.id`. Several components share the same name (the morph
   * target components do), so the identifier is the only reliable key to match
   * the components of two sessions. It is optional: the profiles captured
   * before it was read still have to be restorable.
   */
  componentId: z.string().max(160).optional(),
  /** `entIComponent.GetClassName()`, e.g. `entSkinnedMeshComponent`. */
  componentClass: z.string().min(1).max(160),
  /** Resource path of the mesh, e.g. `base\characters\player\...`. */
  meshPath: z.string().max(512),
  /** `entIComponent.GetAppearanceName()`, the selected appearance variant. */
  appearanceName: z.string().max(160),
  /** `entMeshComponent.chunkMask`, the chunk selection of the appearance. */
  chunkMask: z.number().int().safe(),
  /** `entIComponent.IsEnabled()`. */
  enabled: z.boolean(),
});

/** One morph blend weight, matching `entMorphTargetWeightEntry`. */
export const zCharacterAppearanceMorphSnapshot = z.object({
  targetName: z.string().min(1).max(160),
  regionName: z.string().min(1).max(160),
  weight: z.number(),
});

/**
 * Full appearance of the playable character, captured without opening the
 * native customization UI and restored without opening it either.
 */
export const zCharacterAppearanceSnapshot = z.object({
  components: z.array(zCharacterAppearanceComponentSnapshot).max(1024),
  morphWeights: z.array(zCharacterAppearanceMorphSnapshot).max(2048),
  capturedAt: z.string().datetime(),
});

/**
 * One entry of the CyberMP `playerAppearanceChange` payload. The server only
 * receives hashes there, so the payload cannot be applied on its own: it is
 * stored to cross-check the string based snapshot above.
 */
export const zReplicatedAppearanceProperty = z.object({
  meshType: z.number().int(),
  /** Spelling follows the CyberMP payload (`isEnabed`). */
  isEnabed: z.boolean(),
  pathToMesh: z.string().max(64),
  appearanceHash: z.string().max(64),
  chunkMask: z.string().max(64),
});

export const zReplicatedAppearanceWeight = z.object({
  targetHash: z.string().max(64),
  regionHash: z.string().max(64),
  weight: z.number(),
});

/**
 * Raw `playerAppearanceChange` payload, hashes serialized as strings.
 *
 * The shape published by `@cybermp/server-types` does not match what the
 * running server delivers: the payload is a positional array of four groups
 * (`[skinneds, garments, morphs, weights]`), each group holding tuples
 * `[meshType, isEnabled, pathToMesh, appearanceHash, chunkMask]`.
 *
 * The payload is stored as received (`payload`, `keys`) and, when it can be
 * decoded, also in its decoded form.
 */
export const zReplicatedAppearance = z.object({
  /** Keys exposed by the payload as it was received. */
  keys: z.array(z.string().max(80)).max(64),
  /** The payload exactly as the server delivered it. */
  payload: z.unknown().optional(),
  skinneds: z.array(zReplicatedAppearanceProperty).max(1024).optional(),
  garments: z.array(zReplicatedAppearanceProperty).max(1024).optional(),
  morphs: z.array(zReplicatedAppearanceProperty).max(1024).optional(),
  weights: z.array(zReplicatedAppearanceWeight).max(4096).optional(),
  receivedAt: z.string().datetime(),
});

export const zCharacterProfile = z.object({
  // v1: native creator option indexes. v2: component based appearance
  // snapshot that is captured and restored without the native editor.
  version: z.union([z.literal(1), z.literal(2)]),
  bodyGenderMale: z.boolean().optional(),
  brainGenderMale: z.boolean().optional(),
  lifePath: z.string().max(80).optional(),
  // The native customization system returns several hundred editable fields
  // across head, body, and arms; 256 truncated otherwise valid captures.
  options: z.array(zCharacterAppearanceOption).max(2048).optional(),
  // Optional for older profiles captured before component-based appearance
  // persistence was introduced.
  components: z.array(zCharacterAppearanceComponent).max(1024).optional(),
  /** v2: appearance of the playable character, applied without any menu. */
  appearance: zCharacterAppearanceSnapshot.optional(),
  /**
   * SPIKE P: signature of the meshes V wore once the editor closed, used to
   * skip the editor pass when V already wears the saved look.
   */
  look: z.array(z.string().min(1).max(400)).max(1024).optional(),
  /** v2: last appearance CyberMP reported for this player. */
  replicated: zReplicatedAppearance.optional(),
  savedAt: z.string().datetime(),
});

export type CharacterProfile = z.infer<typeof zCharacterProfile>;
export type CharacterAppearanceOption = z.infer<
  typeof zCharacterAppearanceOption
>;
export type CharacterAppearanceSnapshot = z.infer<
  typeof zCharacterAppearanceSnapshot
>;
export type CharacterAppearanceComponentSnapshot = z.infer<
  typeof zCharacterAppearanceComponentSnapshot
>;
export type CharacterAppearanceMorphSnapshot = z.infer<
  typeof zCharacterAppearanceMorphSnapshot
>;
export type ReplicatedAppearance = z.infer<typeof zReplicatedAppearance>;
