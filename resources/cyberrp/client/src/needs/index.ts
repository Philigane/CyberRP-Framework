import { coreUiText } from '../../../shared/core-texts';
import { gamedataStatPoolType as Pool } from '@cybermp/client-types/enums';
import type { gameStatsObjectID, PlayerPuppet } from '@cybermp/client-types/game';
import type { Needs } from '@cyberrp/sdk/types';
import type { NeedsView } from '../../../shared/needs';
import { mp } from '../mp';
import type { NeedsSettings } from '../../../server/src/needs/schema';
import type { KeyRegistry } from '../keys/registry';
import { needsShown, starveTarget, viewChanged, type ShowLimits } from './model';

export const REVEAL_ACTION = 'cyberrp:needs.reveal';

interface Deps {
  loaded(): boolean;
  down(): boolean;
  hidden(): boolean;
  playerDown(player: PlayerPuppet): boolean;
  hud(enabled: boolean): void;
  draw(value: NeedsView | null): void;
  log(message: string, error?: unknown): void;
  keys?: Pick<KeyRegistry, 'register'>;
}
const integer = (v: number) => Math.round(Math.max(0, Math.min(100, v)));
export function createNeedsClient(d: Deps) {
  let state: Needs | undefined;
  let visible = false;
  let last: NeedsView | null = null;
  let limits: ShowLimits = { showBelow: 30, psychosisShowFrom: 25 };
  let reveal = false;
  d.keys?.register('cyberrp', {
    id: REVEAL_ACTION,
    category: 'general',
    defaultKey: 'IK_LControl',
    label: coreUiText('client.needsToggle'),
    onPress: () => { reveal = true; sample(); },
    onRelease: () => { reveal = false; sample(); },
  });
  function publish(next: NeedsView | null, force = false) {
    if (force || viewChanged(last, next)) {
      d.draw(next);
      last = next;
    }
  }
  function sample(force = false) {
    try {
      if (!visible || !state || !d.loaded() || d.down() || d.hidden()) return publish(null, force);
      const player = mp.game.GetPlayer();
      if (!player) return publish(null, force);
      const pools = mp.game.ScriptGameInstance.GetStatPoolsSystem();
      const id = player.GetEntityID() as unknown as gameStatsObjectID;
      const health = pools.GetStatPoolValue(id, Pool.Health, true);
      const stamina = pools.GetStatPoolValue(id, Pool.Stamina, true);
      if (!Number.isFinite(health) || !Number.isFinite(stamina)) return publish(null, force);
      publish(
        {
          health: integer(health),
          stamina: integer(stamina),
          hunger: integer(state.hunger),
          thirst: integer(state.thirst),
          cyberpsychosis: integer(state.cyberpsychosis),
          show: needsShown(state, limits, reveal),
        },
        force,
      );
    } catch (error) {
      publish(null, force);
      d.log('CyberRP: needs sample failed', error);
    }
  }
  function refreshHud() {
    if (!d.down()) d.hud(visible);
    sample();
  }
  function starve(fraction: number) {
    if (!d.loaded() || d.down()) return;
    try {
      const player = mp.game.GetPlayer();
      if (!player || d.playerDown(player)) return;
      const pools = mp.game.ScriptGameInstance.GetStatPoolsSystem();
      const id = player.GetEntityID() as unknown as gameStatsObjectID;
      const before = pools.GetStatPoolValue(id, Pool.Health, true);
      if (!Number.isFinite(before) || before <= 0) return;
      const after = starveTarget(before, fraction);
      pools.RequestSettingStatPoolValueIgnoreChangeMode(
        id,
        Pool.Health,
        after,
        new mp.game.gameObject(),
        true,
      );
      d.log('CyberRP: needs starve health=' + before + '->' + after);
    } catch (error) {
      d.log('CyberRP: needs starve failed', error);
    }
  }
  function reset() {
    state = undefined;
    reveal = false;
    visible = false;
    refreshHud();
  }
  const timer = setInterval(() => sample(), 250);
  return {
    starve,
    refreshHud,
    reset,
    state(value: Needs) {
      state = value;
      sample();
    },
    settings(value: NeedsSettings) {
      visible = value.hud;
      limits = { showBelow: value.showBelow, psychosisShowFrom: value.psychosisShowFrom };
      refreshHud();
    },
    refresh: () => sample(true),
    stop() {
      clearInterval(timer);
      reset();
    },
  };
}
