import { coreUiText } from '../../../shared/core-texts';
import { initialRegeneration, regenerationStep, regenGuard, type RegenerationEvent } from './regeneration';
import { createResume } from './resume';
import type { DeathResume, DeathSettings, DeathState, WakeRequest } from '../../../server/src/death/schema';
import type { DeathView } from '../../../shared/death';
import { keyLabel } from '../../../shared/ui-keys';
import type { createLocalAdminTools } from '../admin-tools';
import type { KeyRegistry } from '../keys/registry';
import { server } from '../rpc/server';
import { createDeathGame } from './game';
import { createDeathWatch } from './watch';

const action = 'cyberrp:death.abandon';
export function createDeathClient(d: {
  keys: KeyRegistry;
  tools: Pick<ReturnType<typeof createLocalAdminTools>, 'revive' | 'playerDown'>;
  characterId(): number | undefined;
  loading(): boolean;
  noclip(): boolean;
  moving(): boolean;
  changed(down: boolean): void;
  draw(view: DeathView | null): void;
  log(message: string, error?: unknown): void;
}) {
  const game = createDeathGame(() => !!d.characterId(), d.log);
  let regeneration = initialRegeneration;
  let retry: ReturnType<typeof setTimeout> | undefined;
  function updateRegeneration(event: RegenerationEvent) {
    regeneration = regenerationStep(regeneration, event);
    if (event === 'drop') clearTimeout(retry);
    if (!regeneration.request) return;
    clearTimeout(retry);
    const enabled = regeneration.request === 'reset';
    // The local puppet may not be accessible in the spawn callback itself.
    function apply(attempt: number) {
      if (!game.regeneration(enabled) && event !== 'drop' && attempt < 8) {
        retry = setTimeout(() => apply(attempt + 1), 250);
      }
    }
    if (event === 'spawn') retry = setTimeout(() => apply(0), 0);
    else apply(0);
  }
  const resume = createResume(d.log, game.putDown);
  const guard = regenGuard();
  const guardTimer = setInterval(() => {
    try {
      if (regeneration.enabled !== false || active) return guard.reset();
      if (guard.sample(game.health(), Date.now())) {
        d.log('CyberRP: health rose while regeneration is off, cutting it again');
        game.regeneration(false);
      }
    } catch (error) {
      d.log('CyberRP: regeneration guard failed', error);
    }
  }, 1000);
  let watch = createDeathWatch();
  let cfg: DeathSettings | undefined;
  let unregister: (() => void) | undefined;
  let active: Extract<DeathState, { down: true }> | undefined;
  let holdStartedAt: number | null = null;
  let hold: ReturnType<typeof setTimeout> | undefined;
  function refresh() {
    const key = d.keys.keyOf(action);
    d.draw(
      active
        ? {
            endsAt: active.endsAt,
            abandonHoldMs: active.abandonHoldMs,
            key: key ? keyLabel(key) : '—',
            holdStartedAt,
          }
        : null,
    );
  }
  function release() {
    if (holdStartedAt === null) return;
    clearTimeout(hold);
    holdStartedAt = null;
    refresh();
  }
  function press() {
    if (!active || holdStartedAt !== null) return;
    holdStartedAt = Date.now();
    hold = setTimeout(() => {
      if (active && holdStartedAt !== null)
        void server.death.abandon.call().catch((error) => d.log('CyberRP: abandon failed', error));
    }, active.abandonHoldMs);
    refresh();
  }
  function settings(value: DeathSettings) {
    updateRegeneration(value.regeneration);
    if (cfg?.abandonKey !== value.abandonKey) {
      unregister?.();
      unregister = d.keys.register('cyberrp', {
        id: action,
        category: 'general',
        defaultKey: value.abandonKey,
        label: coreUiText('client.giveUp'),
        onPress: press,
        onRelease: release,
      });
    }
    cfg = value;
    if (active) refresh();
  }
  function state(value: DeathState) {
    if (value.down) {
      resume.reset();
      const first = !active;
      active = value;
      if (first) {
        game.lock();
        d.changed(true);
      }
    } else {
      active = undefined;
      release();
      game.unlock();
      d.changed(false);
    }
    refresh();
  }
  function reset() {
    updateRegeneration('drop');
    resume.reset();
    state({ down: false });
    watch = createDeathWatch();
    unregister?.();
    cfg = unregister = undefined;
  }
  const timer = setInterval(() => {
    try {
      if (active) return;
      const characterId = d.characterId();
      const loaded = !!characterId;
      const loading = !loaded || d.loading();
      const sample = loading ? undefined : game.sample(d.tools.playerDown);
      if (resume.tick(characterId, loading, Date.now(), sample?.down)) return;
      const result = watch(
        Date.now(),
        {
          ...(sample ?? { down: false, z: NaN, vehicle: false }),
          loaded,
          loading: !sample,
          ack: false,
          noclip: d.noclip(),
          moving: d.moving(),
        },
        cfg?.fallRescue ?? { enabled: false, minZ: 0, fallSeconds: 0, minDropPerSecond: 0 },
      );
      if (result === 'down') game.report();
      if (result)
        void server.death[result === 'down' ? 'down' : 'fallRescue']
          .call()
          .catch((error) => d.log('CyberRP: death report failed', error));
    } catch (error) {
      d.log('CyberRP: death sample failed', error);
    }
  }, 250);
  return {
    settings,
    loaded: () => updateRegeneration('loaded'),
    spawned: () => updateRegeneration('spawn'),
    resume: (request: DeathResume) => resume.start(request, Date.now()),
    restored: resume.restored,
    state,
    refresh,
    reset,
    stop() {
      clearInterval(timer);
      clearInterval(guardTimer);
      reset();
    },
    async wake(request: WakeRequest): Promise<boolean> {
      const characterId = d.characterId();
      if (!characterId || !active) return false;
      return d.tools.revive({ characterId, pose: request.pose, healthFraction: request.healthFraction });
    },
  };
}
