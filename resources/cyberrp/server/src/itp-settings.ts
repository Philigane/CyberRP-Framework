// Immersive Third Person settings set by an admin for the whole server.
// Stored in server_settings, published as the synced global meta `cyberrp:itpSettings`, and applied by
// restarting the cyberrp-itp resource (its Lua shim lays them over ITP's own settings when ITP loads).
import {
  encodeItpSettings, itpBooleanKeys, itpCameraKeys, itpCameraRanges, itpDefaults, type ItpSettings,
} from '../../shared/itp-settings';

export const ITP_SETTINGS_ROW = 'itpSettings';
export const ITP_SETTINGS_META = 'cyberrp:itpSettings';
export const ITP_RESOURCE = 'cyberrp-itp';

export interface ItpSettingsDeps {
  read(name: string): Promise<string | undefined>;
  write(name: string, value: string): Promise<void>;
  publish(key: string, value: string): void;
  restart(resource: string): void;
  log(message: string, error?: unknown): void;
  restartDelayMs?: number;
}

/** Completes a partial or stale stored value with ITP's defaults, clamping camera values to their ranges. */
export function normalizeItpSettings(input: unknown): ItpSettings {
  const source = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const out = { ...itpDefaults };
  for (const key of itpCameraKeys) {
    const value = source[key];
    if (typeof value !== 'number' || !Number.isFinite(value)) continue;
    const { min, max } = itpCameraRanges[key];
    out[key] = Math.min(max, Math.max(min, value));
  }
  for (const key of itpBooleanKeys) {
    if (typeof source[key] === 'boolean') out[key] = source[key] as boolean;
  }
  return out;
}

export function createItpSettings(deps: ItpSettingsDeps) {
  let current: ItpSettings = { ...itpDefaults };
  let pendingRestart: ReturnType<typeof setTimeout> | undefined;

  function publish() {
    try {
      deps.publish(ITP_SETTINGS_META, encodeItpSettings(current));
    } catch (error) { deps.log('CyberRP: ITP settings meta publish failed', error); }
  }

  return {
    get: (): ItpSettings => ({ ...current }),

    async load(): Promise<void> {
      try {
        const raw = await deps.read(ITP_SETTINGS_ROW);
        current = normalizeItpSettings(raw === undefined ? undefined : JSON.parse(raw));
        deps.log(`CyberRP: ITP settings ${raw === undefined ? 'defaults' : 'loaded'} ${encodeItpSettings(current)}`);
      } catch (error) {
        current = { ...itpDefaults };
        deps.log('CyberRP: ITP settings could not be read, using defaults', error);
      }
      publish();
    },

    /** Saves, publishes, then restarts cyberrp-itp so every client reloads ITP with the new values. */
    async set(settings: ItpSettings, actor: string): Promise<boolean> {
      const next = normalizeItpSettings(settings);
      await deps.write(ITP_SETTINGS_ROW, JSON.stringify(next));
      current = next;
      publish();
      deps.log(`CyberRP: ITP settings changed by ${actor}: ${encodeItpSettings(current)}`);
      if (pendingRestart) clearTimeout(pendingRestart);
      pendingRestart = setTimeout(() => {
        pendingRestart = undefined;
        try {
          deps.restart(ITP_RESOURCE);
          deps.log(`CyberRP: resource ${ITP_RESOURCE} restarted for the new ITP settings`);
        } catch (error) { deps.log(`CyberRP: restart of ${ITP_RESOURCE} failed`, error); }
      }, deps.restartDelayMs ?? 1000);
      return true;
    },

    /** The meta is republished now and then, as cyberrp:allowThirdPerson is, for players who join late. */
    republish: publish,
  };
}

export const ITP_THIRD_PERSON_ROW = 'itpThirdPerson';

/**
 * The admin's third person switch (F4). Off means F4 is ignored and players go back to first
 * person at once; ITP stays loaded. It joins the JSON flag (both must allow), so no resource restart is needed.
 */
export function createThirdPersonSwitch(deps: Pick<ItpSettingsDeps, 'read' | 'write' | 'log'>) {
  let enabled = true;
  return {
    get: (): boolean => enabled,
    async load(): Promise<void> {
      try {
        enabled = (await deps.read(ITP_THIRD_PERSON_ROW)) !== 'false';
        deps.log(`CyberRP: third person switch ${enabled ? 'on' : 'off'}`);
      } catch (error) {
        enabled = true;
        deps.log('CyberRP: third person switch could not be read, left on', error);
      }
    },
    async set(next: boolean, actor: string): Promise<boolean> {
      await deps.write(ITP_THIRD_PERSON_ROW, next ? 'true' : 'false');
      enabled = next;
      deps.log(`CyberRP: third person switch turned ${next ? 'on' : 'off'} by ${actor}`);
      return true;
    },
  };
}

export type ThirdPersonSwitch = ReturnType<typeof createThirdPersonSwitch>;

export type ItpSettingsModule = ReturnType<typeof createItpSettings>;
