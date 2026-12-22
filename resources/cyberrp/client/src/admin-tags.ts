import { defaultTagDistance, type ScreenTag, type TagPosition, type TagSettings } from '../../shared/player-tags';
import { mp } from './mp';

const TAG_INTERVAL = 40;
const POSITION_INTERVAL = 1000;

export function createAdminTags(
  fetchPositions: () => Promise<TagPosition[] | null>,
  render: (tags: ScreenTag[]) => void,
  log: (message: string, error?: unknown) => void,
) {
  let settings: TagSettings = { enabled: false, distance: defaultTagDistance };
  let farPositions: TagPosition[] = [];
  let recentTags = false;
  let tick: ReturnType<typeof setInterval> | undefined;
  let refresh: ReturnType<typeof setTimeout> | undefined;
  let generation = 0;

  function draw() {
    try {
      const origin = mp.game.GetPlayer()?.GetWorldPosition();
      if (!origin) return;
      const camera = mp.game.ScriptGameInstance.GetCameraSystem();
      const forward = camera.GetActiveCameraForward();
      const nearby = new Map<number, NonNullable<TagPosition['position']>>();
      const self = mp.network.getLocalPlayerId();
      for (const gameId of mp.network.getStreamedPlayers()) {
        const id = mp.network.getPlayerId(gameId);
        if (id <= 0 || id === self) continue;
        const entity = Object.assign(new mp.game.entEntityID(), { hash: gameId });
        const point = mp.game.ScriptGameInstance.FindEntityByID(entity)?.GetWorldPosition();
        if (point) nearby.set(id, point);
      }
      const tags: ScreenTag[] = [];
      const positions = self > 0 ? [{ id: self, position: origin }, ...farPositions] : farPositions;
      for (const { id, position } of positions) {
        const isSelf = id === self;
        const point = nearby.get(id) ?? position;
        if (!point) continue;
        const dx = point.x - origin.x;
        const dy = point.y - origin.y;
        const dz = point.z + 2 - origin.z;
        if (!isSelf && (Math.hypot(dx, dy, dz) > settings.distance ||
            dx * forward.x + dy * forward.y + dz * forward.z <= 0)) continue;
        const target = Object.assign(new mp.game.Vector4(), { x: point.x, y: point.y, z: point.z + 2, w: 1 });
        const projected = camera.ProjectPoint(target);
        if (!Number.isFinite(projected.x) || !Number.isFinite(projected.y) ||
            Math.abs(projected.x) >= 1 || Math.abs(projected.y) >= 1) {
          if (isSelf) tags.push({ id, x: 50, y: 10 });
          continue;
        }
        tags.push({ id, x: (1 + projected.x) * 50, y: (1 - projected.y) * 50 });
      }
      if (tags.length || recentTags) render(tags);
      recentTags = tags.length > 0;
    } catch (error) {
      stop();
      log('CyberRP: player IDs overlay stopped', error);
    }
  }

  function stop() {
    generation++;
    settings = { ...settings, enabled: false };
    farPositions = [];
    if (tick !== undefined) clearInterval(tick);
    if (refresh !== undefined) clearTimeout(refresh);
    tick = undefined;
    refresh = undefined;
    if (recentTags) render([]);
    recentTags = false;
  }

  async function poll(current: number) {
    try {
      const positions = await fetchPositions();
      if (current !== generation) return;
      if (!positions) {
        stop();
        return;
      }
      farPositions = positions;
    } catch (error) {
      if (current !== generation) return;
      farPositions = [];
      log('CyberRP: player positions unavailable', error);
    }
    refresh = setTimeout(() => void poll(current), POSITION_INTERVAL);
  }

  return {
    stop,
    get: () => settings,
    async set(next: TagSettings) {
      if (!next.enabled) {
        stop();
        settings = next;
        return settings;
      }
      if (settings.enabled) {
        settings = next;
        return settings;
      }
      const current = ++generation;
      const positions = await fetchPositions();
      if (current !== generation || !positions) return settings;
      settings = next;
      farPositions = positions;
      tick = setInterval(draw, TAG_INTERVAL);
      refresh = setTimeout(() => void poll(current), POSITION_INTERVAL);
      return settings;
    },
  };
}
