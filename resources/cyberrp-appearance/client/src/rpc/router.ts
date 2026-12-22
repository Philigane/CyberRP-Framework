import { RpcApplyType, type RpcClientContext } from '@cybermp/rpc-client';
import { type InferRouterInputs, RpcRouter } from '@cybermp/rpc-router/server';
import { z } from 'zod';
import type { ClientRouter as ServerSideClientRouter } from '../../../server/src/rpc/client';
import { rpc } from './rpc';
import { optional } from './schema';

export const r = new RpcRouter<RpcClientContext>(rpc);

const zCategory = z.enum(['head', 'body', 'arms']);
const zSavedOption = z.object({
  category: zCategory,
  slot: z.number().int().nonnegative(),
  name: z.string().max(64),
  index: z.number().int().nonnegative(),
});
const zOptionView = z.object({
  category: zCategory,
  slot: z.number().int().nonnegative(),
  name: z.string(),
  group: z.string(),
  label: z.record(z.string(), z.string()),
  blockedValues: z.array(z.number()),
});
/** Bounded like the server's `lookSchema`: what the server sends is not trusted either. */
const zLook = z.array(z.string().max(128)).max(128);
const zGarmentArea = z.enum([
  'head',
  'face',
  'outer_chest',
  'inner_chest',
  'legs',
  'feet',
  'outfit',
]);

export type EditorPayload = {
  locale: string;
  /** the page's texts in that language (`locales/<code>.json`), and the server default */
  texts?: Record<string, string> | undefined;
  defaultLocale?: string | undefined;
  sex: 'male' | 'female';
  options: z.infer<typeof zOptionView>[];
  start: z.infer<typeof zSavedOption>[];
  completedAppearance?: boolean | undefined;
  draft?: z.infer<typeof zSavedOption>[] | undefined;
};
export interface WardrobePayload {
  locale: string;
  /** the page's texts in that language (`locales/<code>.json`), and the server default */
  texts?: Record<string, string> | undefined;
  defaultLocale?: string | undefined;
  garments: { record: string; area: z.infer<typeof zGarmentArea>; image?: string | undefined }[];
  selected: string[];
  appearance?: { sex: 'male' | 'female'; options: z.infer<typeof zSavedOption>[] } | undefined;
  location?: { x: number; y: number; z: number; yaw: number } | undefined;
}
export interface RestorePayload {
  locale: string;
  /** the page's texts in that language (`locales/<code>.json`), and the server default */
  texts?: Record<string, string> | undefined;
  defaultLocale?: string | undefined;
  sex: 'male' | 'female';
  options: z.infer<typeof zSavedOption>[];
  look: string[] | null;
}
export type GarmentAreaName = z.infer<typeof zGarmentArea>;

/** What each order does, independent of the transport. */
export interface ClientHandlers {
  // From the server.
  openEditor(input: EditorPayload): void;
  closeEditor(keepPuppet?: boolean): void;
  openWardrobe(input: WardrobePayload): void;
  closeWardrobe(input: { keep: string[]; keepPuppet?: boolean | undefined; enteringWorld?: boolean | undefined }): void;
  restore(input: RestorePayload): void;
  // From the page.
  ui: {
    change(input: { category: 'head' | 'body' | 'arms'; slot: number; delta: number }): void;
    random(): void;
    reset(): void;
    validate(): void;
    /** The Retry button of the editor error. */
    retry(): void;
    /**
     * Workstream D — the sex of the body, asked at the beginning of the
     * appearance step. The client switches the body in the open mirror editor
     * and tells the server once the game confirmed it.
     */
    setBodySex(input: { sex: 'male' | 'female' }): void;
    /** `null` is the way back from a hover: V wears the selection again (preview only). */
    tryOn(record: string | null): void;
    choose(input: { record: string | null; area: GarmentAreaName }): void;
    validateOutfit(): void;
    back(): void;
    /** The camera bar of the wardrobe: turn and zoom the camera on V. */
    camera(input: {
      action: 'rotate' | 'zoom' | 'pan' | 'focus' | 'reset';
      delta?: number;
      pointer?: { x: number; y: number } | undefined;
      area?: string;
    }): void;
  };
}

/**
 * The procedures the server and the page trigger on this client. The server
 * part mirrors `clientContract` (resources/cyberrp-appearance/server/src/rpc/client.ts);
 * the assertion at the bottom fails to compile when the two drift apart.
 */
export function buildClientRouter(h: ClientHandlers) {
  // ON, not REGISTER: these are triggered orders (see the core client).
  const p = () => r.procedure.method(RpcApplyType.ON).validate({ input: true });
  return {
    appearance: {
      openEditor: p()
        .input(
          z.object({
            locale: z.string().min(1).max(16),
            texts: optional(z.record(z.string(), z.string())),
            defaultLocale: optional(z.string().min(1).max(16)),
            sex: z.enum(['male', 'female']),
            options: z.array(zOptionView).max(512),
            start: z.array(zSavedOption).max(512),
            completedAppearance: optional(z.boolean()),
            draft: optional(z.array(zSavedOption).max(512)),
          }),
        )
        .handler((c) => h.openEditor(c.data)),
      closeEditor: p().input(z.object({ keepPuppet: optional(z.boolean()) }))
        .handler((c) => h.closeEditor(c.data.keepPuppet)),
      openWardrobe: p()
        .input(
          z.object({
            locale: z.string().min(1).max(16),
            texts: optional(z.record(z.string(), z.string())),
            defaultLocale: optional(z.string().min(1).max(16)),
            garments: z
              .array(
                z.object({
                  record: z.string().max(128),
                  area: zGarmentArea,
                  image: optional(z.string()),
                }),
              )
              .max(4096),
            selected: z.array(z.string().max(128)).max(64),
            appearance: optional(z.object({ sex: z.enum(['male', 'female']), options: z.array(zSavedOption).max(512) })),
            location: optional(z.strictObject({ x: z.number(), y: z.number(), z: z.number(), yaw: z.number() })),
          }),
        )
        .handler((c) => h.openWardrobe(c.data)),
      closeWardrobe: p()
        .input(z.object({
          keep: z.array(z.string().max(128)).max(64),
          keepPuppet: optional(z.boolean()),
          enteringWorld: optional(z.boolean()),
        }))
        .handler((c) => h.closeWardrobe(c.data)),
      restore: p()
        .input(
          z.object({
            locale: z.string().min(1).max(16),
            texts: optional(z.record(z.string(), z.string())),
            defaultLocale: optional(z.string().min(1).max(16)),
            sex: z.enum(['male', 'female']),
            options: z.array(zSavedOption).max(512),
            look: zLook.nullable(),
          }),
        )
        .handler((c) => h.restore(c.data)),
      ui: {
        change: p()
          .input(z.object({ category: zCategory, slot: z.number().int(), delta: z.number().int() }))
          .handler((c) => h.ui.change(c.data)),
        random: p().handler(() => h.ui.random()),
        reset: p().handler(() => h.ui.reset()),
        validate: p().handler(() => h.ui.validate()),
        retry: p().handler(() => h.ui.retry()),
        setBodySex: p()
          .input(z.object({ sex: z.enum(['male', 'female']) }))
          .handler((c) => h.ui.setBodySex(c.data)),
        tryOn: p()
          .input(z.string().max(128).nullable())
          .handler((c) => h.ui.tryOn(c.data)),
        choose: p()
          .input(z.object({ record: z.string().max(128).nullable(), area: zGarmentArea }))
          .handler((c) => h.ui.choose(c.data)),
        validateOutfit: p().handler(() => h.ui.validateOutfit()),
        back: p().handler(() => h.ui.back()),
        camera: p()
          .input(
            z.object({
              action: z.enum(['rotate', 'zoom', 'pan', 'focus', 'reset']),
              delta: z.number().optional(),
              area: z.string().optional(),
              pointer: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }).optional(),
            }),
          )
          .handler((c) => h.ui.camera(c.data)),
      },
    },
  };
}

export type ClientRouter = ReturnType<typeof buildClientRouter>;

type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
  ? true
  : false;
type ClientInputs = Omit<InferRouterInputs<ClientRouter>['appearance'], 'ui'>;
type ServerInputs = InferRouterInputs<ServerSideClientRouter>['appearance'];
/** Compile-time check: the inputs this client accepts are exactly what the server sends. */
export const clientRouterMatchesServer: Same<ClientInputs, ServerInputs> = true;
