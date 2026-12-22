import { pickText } from '@cyberrp/sdk/i18n';
import type { CreationSession, CreationStepDef, Db, Locale } from '@cyberrp/sdk/types';
import { z } from 'zod';
import type { OriginConfig } from './config';
import { persistOrigin } from './origin-extension';
import type { OriginOption } from './rpc/schema';
import { opaque } from '../../../cyberrp-appearance/server/src/opaque-schema';

export interface OriginShowPayload {
  /** the session locale: the page draws its own texts in it */
  locale: Locale;
  /** the page's texts in that locale, from `locales/<code>.json` (absent: its bundled fr/en) */
  texts?: Record<string, string>;
  origins: OriginOption[];
  draft?: { originId?: string };
}

/** What the step needs from the client side (implemented over RPC in index.ts). */
export interface OriginView {
  show(mpPlayerId: number, payload: OriginShowPayload): void;
  hide(mpPlayerId: number): void;
}

export interface OriginStepData {
  originId: string;
}

/** The creation session of each player standing on the origin step. */
export class OriginSessions {
  private readonly byPlayer = new Map<number, CreationSession>();
  set(session: CreationSession): void {
    this.byPlayer.set(session.playerId, session);
  }
  delete(playerId: number): void {
    this.byPlayer.delete(playerId);
  }
  get(playerId: number): CreationSession | undefined {
    return this.byPlayer.get(playerId);
  }
}

export interface OriginStepDeps {
  config: OriginConfig;
  view: OriginView;
  sessions?: OriginSessions;
  appearanceSummary?: (id: string, locale: Locale) => Pick<OriginOption, 'restrictions' | 'wardrobe'>;
  /** the server's default language (fallback of the configured texts); absent: fr */
  defaultLocale?: () => Locale;
  /** the page's `ui` texts for a language */
  texts?: (locale: Locale) => Record<string, string>;
}

export const originDraftSchema = z.object({ originId: z.string().max(64) }).partial();

export function createOriginStep(deps: OriginStepDeps): CreationStepDef<OriginStepData> {
  const { config, view } = deps;
  const sessions = deps.sessions ?? new OriginSessions();
  const origins = new Map(config.origins.map((origin) => [origin.id, origin]));
  const options = (locale: Locale): OriginOption[] => {
    const fallback = deps.defaultLocale?.() ?? 'fr';
    const pick = (text: Record<string, string>) => pickText(text, locale, fallback);
    return config.origins.map((f) => ({
      id: f.id,
      name: pick(f.name),
      description: pick(f.description),
      ...(f.logo ? { logo: f.logo } : {}),
      ...(f.spawn ? { spawn: pick(f.spawn.name) } : {}),
      ...(f.starter?.money === undefined ? {} : { money: f.starter.money }),
      ...(f.starter?.items?.length ? {
        items: f.starter.items.map((item) => ({ name: pick(item.name), quantity: item.quantity })),
      } : {}),
      ...(f.starter?.vehicles?.length ? { vehicles: f.starter.vehicles.map((vehicle) => pick(vehicle.name)) } : {}),
      ...deps.appearanceSummary?.(f.id, locale),
    }));
  };

  return {
    id: 'origin',
    order: 20,
    title: 'origins.step_title',
    schema: opaque(z.strictObject({
      originId: z.string().refine((id) => origins.has(id), { message: 'unknown origin' }),
    })),
    draftSchema: opaque(originDraftSchema),
    start(session, draft) {
      sessions.set(session);
      const parsed = originDraftSchema.safeParse(draft);
      view.show(session.playerId, {
        locale: session.locale,
        ...(deps.texts ? { texts: deps.texts(session.locale) } : {}),
        origins: options(session.locale),
        ...(parsed.success && draft !== undefined ? { draft: parsed.data } : {}),
      });
    },
    stop(session) {
      sessions.delete(session.playerId);
      view.hide(session.playerId);
    },
    spawn({ originId }) {
      const point = origins.get(originId)?.spawn;
      if (point) return { x: point.x, y: point.y, z: point.z, yaw: point.yaw };
    },
    persist: (characterId: number, data: OriginStepData, tx: Db) =>
      persistOrigin(characterId, data, tx, origins.get(data.originId)?.starter),
  };
}
