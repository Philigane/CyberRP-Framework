import { gamedataStatPoolType, gamedataStatType, gameGodModeType, gamePSMVitals, gameStatModifierType, type EWeatherState } from '@cybermp/client-types/enums';
import type { PlayerPuppet, entEntityID, gameStatModifierData_Deprecated, gameStatsObjectID } from '@cybermp/client-types/game';
import type { ClientPlayerInfo } from '@cyberrp/sdk/types';
import { minuteInDay, splitMinute } from '../../shared/admin-tools';
import type { Clock, HealthAction, WorldUpdate } from '../../shared/admin-tools';
import type { z } from 'zod';
import type { localVehicle } from '../../server/src/rpc/admin-schemas';
import { healthConfirmed, healthTarget, reviveMax } from './revive';
import { mp } from './mp';

const godmodeSource = 'CyberRP.AdminGodmode';
const invulnerable = gameGodModeType.Invulnerable;
const healthPool = gamedataStatPoolType.Health;
const healthStat = gamedataStatType.Health;
type RevivePose = { x: number; y: number; z: number; yaw: number };

export function createLocalAdminTools(
  currentPlayer: () => ClientPlayerInfo | undefined,
  log: (message: string, error?: unknown) => void,
  updateGodmode: (enabled: boolean) => void = () => {},
) {
  const game = () => mp.game.ScriptGameInstance;
  let ready = false;
  let localTime = false;
  let localWeather = false;
  let originalClock: Clock | undefined;
  let sharedClock: Clock | undefined;
  let sharedWeather: EWeatherState | undefined;
  let desiredTime: Clock | undefined;
  let desiredWeather: EWeatherState | undefined;
  let temporaryVehicle: number | undefined;
  let checkingVehicles = false;
  let vehicleCheckGeneration = 0;
  let vehicleCheckHandle: number | undefined;
  let godmodeEntity: entEntityID | undefined;
  let healing = false;
  let healGeneration = 0;
  let deathPose: { characterId: number; pose: RevivePose } | undefined;
  let knownHealth: { characterId: number; maximum: number } | undefined;
  let reviveModifier: { entity: entEntityID; modifier: gameStatModifierData_Deprecated } | undefined;
  const streamedVehicles = new Map<number, number>();

  mp.events.on('vehicleStreamIn', (netId, hash) => streamedVehicles.set(netId, hash));
  mp.events.on('vehicleStreamOut', (netId) => { streamedVehicles.delete(netId); });
  mp.events.on('resourceStop', clearLocalVehicle);
  mp.events.on('resourceStop', stopVehicleCheck);
  mp.events.on('resourceStop', clearGodmode);
  mp.events.on('resourceStop', () => { healGeneration++; });

  function clearVehicleCheckHandle() {
    const handle = vehicleCheckHandle;
    vehicleCheckHandle = undefined;
    if (handle !== undefined) mp.local.despawnVehicle(handle);
  }

  function stopVehicleCheck() {
    vehicleCheckGeneration++;
    clearVehicleCheckHandle();
    return true;
  }

  async function checkVehicles(list: { id: string; appearance: string }[], from: number,
    characterId = currentPlayer()?.characterId) {
    if (checkingVehicles || !characterId || currentPlayer()?.characterId !== characterId) return false;
    checkingVehicles = true;
    const generation = vehicleCheckGeneration;
    const isCurrent = () => generation === vehicleCheckGeneration && currentPlayer()?.characterId === characterId;
    const failures: string[] = [];
    let ok = 0;
    try {
      for (const [index, model] of list.entries()) {
        if (!isCurrent()) break;
        let created = false;
        try {
          const player = mp.game.GetPlayer();
          if (!player) break;
          const { x, y, z } = player.GetWorldPosition();
          const forward = player.GetWorldForward();
          const length = Math.hypot(forward.x, forward.y);
          if (![x, y, z, length, player.GetWorldYaw()].every(Number.isFinite) || length < 0.01) break;
          const handle = mp.local.spawnVehicle(
            BigInt(mp.game.hashes.toTweakdbid('Vehicle.' + model.id)),
            BigInt(mp.game.hashes.toCname(model.appearance)),
            x + 8 * forward.x / length, y + 8 * forward.y / length, z + 0.25,
            0, 0, player.GetWorldYaw(), false,
          );
          if (handle) {
            vehicleCheckHandle = handle;
            const deadline = Date.now() + 2400;
            while (Date.now() < deadline && isCurrent()) {
              if (findEntity(handle)) { created = true; break; }
              await wait(75);
            }
          }
        } catch (error) {
          log('CyberRP: [vehcheck] error ' + model.id, error);
        } finally {
          clearVehicleCheckHandle();
        }
        if (!isCurrent()) break;
        if (created) ok++;
        else {
          failures.push(model.id);
          log('CyberRP: [vehcheck] FAIL ' + model.id);
        }
        const done = from + index + 1;
        if (done % 25 === 0) log(`CyberRP: [vehcheck] ${done}/${from + list.length}`);
        await wait(300);
      }
      return true;
    } finally {
      checkingVehicles = false;
      log(`CyberRP: [vehcheck] done ok=${ok} fail=${failures.length} ids=${failures.join(',')}`);
    }
  }

  function clearLocalVehicle() {
    const handle = temporaryVehicle;
    temporaryVehicle = undefined;
    if (handle !== undefined) mp.local.despawnVehicle(handle);
  }

  function findEntity(hash: number) {
    const id = Object.assign(new mp.game.entEntityID(), { hash });
    return game().FindEntityByID(id);
  }

  const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

  function clearGodmode() {
    const entity = godmodeEntity;
    if (!entity) return;
    godmodeEntity = undefined;
    try {
      game().GetGodModeSystem().RemoveGodMode(entity, invulnerable, godmodeSource);
    } catch (error) {
      log('CyberRP: could not clear admin Godmode', error);
    }
    updateGodmode(false);
  }

  function playerDown(player: PlayerPuppet) {
    if (player.IsDead() || player.IsIncapacitated()) return true;
    const vitals = mp.game.GetAllBlackboardDefs()?.PlayerStateMachine?.Vitals;
    const state = vitals === undefined ? undefined : Number(player.GetPlayerStateMachineBlackboard()?.GetInt(vitals));
    return state === gamePSMVitals.Dead || state === gamePSMVitals.Resurrecting;
  }

  function localPuppet() {
    const player = mp.game.GetPlayer();
    if (player) return player;
    const system = game().GetPlayerSystem();
    return system?.GetPlayer() ?? (system?.GetLocalPlayerMainGameObject() ?? mp.game.GetPlayerObject()) as unknown as PlayerPuppet | undefined;
  }

  function revivePose(player: PlayerPuppet | undefined): RevivePose | undefined {
    if (!player) return undefined;
    const { x, y, z } = player.GetWorldPosition();
    const yaw = player.GetWorldYaw();
    return [x, y, z, yaw].every(Number.isFinite) && (x !== 0 || y !== 0 || z !== 0) ? { x, y, z, yaw } : undefined;
  }

  const statId = (entity: entEntityID) => entity as unknown as gameStatsObjectID;
  const validHealth = (value: number) => Number.isFinite(value) && value > 0;

  function rememberHealth() {
    try {
      const characterId = currentPlayer()?.characterId;
      const player = localPuppet();
      if (!characterId || !player) return;
      const maximum = game().GetStatsSystem().GetStatValue(statId(player.GetEntityID()), healthStat);
      if (validHealth(maximum)) knownHealth = { characterId, maximum };
    } catch (error) {
      log('CyberRP: could not read character maximum health', error);
    }
  }

  function clearReviveModifier() {
    const previous = reviveModifier;
    reviveModifier = undefined;
    if (!previous) return;
    try {
      game().GetStatsSystem().RemoveModifier(statId(previous.entity), previous.modifier);
    } catch (error) {
      log('CyberRP: could not remove revive health modifier', error);
    }
  }

  mp.game.onInit(() => {
    mp.game.observeBefore('PlayerPuppet', 'OnDeath', (puppet) => {
      try {
        const character = currentPlayer();
        if (!character || localPuppet()?.GetEntityID().hash !== puppet.GetEntityID().hash) return;
        const pose = revivePose(puppet);
        if (pose) deathPose = { characterId: character.characterId, pose };
        rememberHealth();
      } catch (error) {
        log('CyberRP: could not record local death position', error);
      }
    });
  });

  async function restoreHealth({characterId, pose: destination, healthFraction}: {
    characterId: number; pose?: RevivePose | null; healthFraction: number;
  }) {
    if (currentPlayer()?.characterId !== characterId || !(healthFraction > 0 && healthFraction <= 1)) return false;
    if (healing) {
      log('CyberRP: heal already in progress');
      return false;
    }
    healing = true;
    try {
      const puppet = localPuppet();
      const death = deathPose?.characterId === characterId ? deathPose : undefined;
      const generation = healGeneration;
      const isCurrent = () => generation === healGeneration && currentPlayer()?.characterId === characterId;
      const pools = game().GetStatPoolsSystem();
      const stats = game().GetStatsSystem();
      const read = (player: PlayerPuppet) => pools.GetStatPoolValue(statId(player.GetEntityID()), healthPool, false);
      const maximum = (player: PlayerPuppet) => stats.GetStatValue(statId(player.GetEntityID()), healthStat);
      const restore = (player: PlayerPuppet, max: number) =>
        pools.RequestSettingStatPoolValueIgnoreChangeMode(statId(player.GetEntityID()), healthPool, healthTarget(max, healthFraction), new mp.game.gameObject(), false);
      function initializeHealth(player: PlayerPuppet) {
        const entity = player.GetEntityID();
        if (reviveModifier && reviveModifier.entity.hash !== entity.hash) clearReviveModifier();
        const max = maximum(player);
        if (validHealth(max)) {
          knownHealth = { characterId, maximum: max };
          restore(player, max);
          return;
        }
        const poolMax = pools.GetStatPoolMaxPointValue(statId(entity), healthPool);
        const rebuildMax = reviveMax(poolMax, knownHealth?.characterId === characterId ? knownHealth.maximum : undefined);
        clearReviveModifier();
        const install = () => {
          const modifier = new mp.game.gameConstantStatModifierData_Deprecated();
          modifier.statType = healthStat;
          modifier.modifierType = gameStatModifierType.Additive;
          modifier.value = rebuildMax;
          const added = stats.AddModifier(statId(entity), modifier);
          if (added) reviveModifier = { entity, modifier };
          return added;
        };
        const added = install();
        let observedMax = maximum(player);
        log('CyberRP: revive health initialized target=' + rebuildMax + ' max=' + observedMax + ' added=' + added);
        // AddModifier can succeed while the effective stat remains zero after another death.
        if (!validHealth(observedMax)) {
          stats.RemoveAllModifiers(statId(entity), healthStat, true);
          reviveModifier = undefined;
          install();
          observedMax = maximum(player);
          log('CyberRP: revive health rebuilt with all modifiers cleared max=' + observedMax);
        }
        restore(player, validHealth(observedMax) ? observedMax : rebuildMax);
      }
      const before = puppet ? read(puppet) : NaN;
      const max = puppet ? maximum(puppet) : NaN;
      let previousEntity = puppet?.GetEntityID().hash;
      let requestedAbsolute = validHealth(max);
      const revive = !!destination || !puppet || before <= 0 || playerDown(puppet) || Boolean(death && !Number.isFinite(before));
      log('CyberRP: heal before=' + before + '/' + max + ' revive=' + revive + ' puppet=' + Boolean(puppet));
      if (revive) {
        const pose = destination ?? revivePose(puppet) ?? death?.pose;
        if (!pose) {
          log('CyberRP: revive failed because the local death position is unavailable');
          return false;
        }
        const { x, y, z, yaw } = pose;
        if (puppet) initializeHealth(puppet);
        if (!mp.local.spawnPlayer(x, y, z, yaw)) {
          log('CyberRP: revive spawn refused');
          return false;
        }
        await wait(250);
      } else if (puppet) {
        if (!validHealth(max)) return false;
        knownHealth = { characterId, maximum: max };
        restore(puppet, max);
      }

      const deadline = Date.now() + (revive ? 3200 : 800);
      let actualHealth = before;
      let down = revive;
      let stood = false;
      let standingMax: number | undefined;
      while (Date.now() < deadline && isCurrent()) {
        const live = localPuppet();
        if (live) {
          const entity = live.GetEntityID().hash;
          const changed = entity !== previousEntity;
          if (changed && !revive) return false;
          previousEntity = entity;
          actualHealth = read(live);
          const max = maximum(live);
          const validMax = validHealth(max);
          if (revive && changed) {
            stood = false;
            standingMax = undefined;
            requestedAbsolute = validMax;
            initializeHealth(live);
          } else if (!requestedAbsolute && validMax) {
            requestedAbsolute = true;
            if (healthFraction === 1 && !healthConfirmed(actualHealth, max, healthFraction, false)) restore(live, max);
          }
          if (revive && !stood && actualHealth > 0) {
            const controller = live.GetAnimationControllerComponent();
            if (controller) {
              // FreeRoam pulses SwimmingData after health returns.
              const swimming = new mp.game.AnimFeature_SwimmingData();
              const standing = new mp.game.AnimFeature_SwimmingData();
              swimming.state = 1;
              standing.state = 0;
              controller.ApplyFeature('SwimmingData', swimming);
              await wait(50);
              if (isCurrent() && localPuppet()?.GetEntityID().hash === entity) {
                controller.ApplyFeature('SwimmingData', standing);
              }
              stood = true;
              continue;
            }
          }
          down = playerDown(live);
          // Spawn and the standing animation can refill the pool. Only trust a later read.
          if (healthFraction < 1 && !down && validMax && actualHealth > 0 && standingMax !== max) {
            restore(live, max);
            standingMax = max;
          } else if (healthConfirmed(actualHealth, max, healthFraction, down)) {
            deathPose = undefined;
            log('CyberRP: heal confirmed health=' + actualHealth + '/' + max + ' revive=' + revive);
            return true;
          }
        }
        await wait(50);
      }
      log('CyberRP: heal unconfirmed health=' + actualHealth + ' down=' + down + ' stand=' + stood);
      return false;
    } finally {
      healing = false;
    }
  }

  async function health({ action, characterId }: { action: HealthAction; characterId: number }) {
    if (currentPlayer()?.characterId !== characterId) {
      if (action === 'heal') log('CyberRP: heal failed because the character session changed');
      return false;
    }
    try {
      if (action === 'godmode') {
        const player = mp.game.GetPlayerObject();
        if (!player) return false;
        const entity = player.GetEntityID();
        if (godmodeEntity && godmodeEntity.hash !== entity.hash) clearGodmode();
        const system = game().GetGodModeSystem();
        const enabled = !godmodeEntity;
        const ok = enabled ? system.AddGodMode(entity, invulnerable, godmodeSource)
          : system.RemoveGodMode(entity, invulnerable, godmodeSource);
        if (!ok) return false;
        godmodeEntity = enabled ? entity : undefined;
        updateGodmode(enabled);
        return true;
      }

      return await restoreHealth({characterId, healthFraction:1});
    } catch (error) {
      log('CyberRP: admin health action failed (' + action + ')', error);
      return false;
    }
  }

  function applyTime() {
    if (!desiredTime || !ready) return;
    const { hours, minutes } = splitMinute(minuteInDay(desiredTime));
    game().GetTimeSystem().SetGameTimeByHMS(hours, minutes, 0);
  }

  const WEATHER_BLEND_SECONDS = 1;

  function applyWeather() {
    if (!ready || !desiredWeather) return false;
    return game().GetWeatherSystem().SetWeather(desiredWeather, WEATHER_BLEND_SECONDS, 5);
  }

  function readWeather(): string {
    try {
      return game().GetWeatherSystem().GetWeatherState()?.name ?? '';
    } catch (error) {
      log('CyberRP: could not read the active weather', error);
      return '';
    }
  }

  function rememberTime() {
    const seconds = game().GetTimeSystem().GetGameTime().seconds;
    if (Number.isFinite(seconds)) originalClock = { minute: Math.floor(seconds / 60) % 1440, at: Date.now() };
  }

  function world(update: WorldUpdate) {
    try {
      const clock = update.clock && { at: Date.now(), minute: update.clock.minute };
      if (update.scope === 'server' || update.reset === 'time') sharedClock = clock ?? sharedClock;
      if (update.scope === 'server' || update.reset === 'weather') {
        sharedWeather = (update.weather as EWeatherState | undefined) ?? sharedWeather;
      }
      if ((update.clock && (!update.reset || update.reset === 'time')) || update.reset === 'time') {
        if (update.scope === 'local' && !update.reset && !localTime && ready) rememberTime();
        if (!(update.sync && localTime)) {
          localTime = update.scope === 'local' && !update.reset;
          desiredTime = update.reset ? sharedClock ?? originalClock : clock;
          applyTime();
        }
      }
      if ((update.weather && (!update.reset || update.reset === 'weather')) || update.reset === 'weather') {
        if (!(update.sync && localWeather)) {
          localWeather = update.scope === 'local' && !update.reset;
          desiredWeather = update.reset ? sharedWeather : update.weather as EWeatherState;
          if (update.reset && !sharedWeather && ready) {
            return game().GetWeatherSystem().ResetWeather(false, WEATHER_BLEND_SECONDS);
          }
          return applyWeather();
        }
      }
      return false;
    } catch (error) {
      log('CyberRP: world update failed', error);
      return false;
    }
  }

  function mount(
    player: NonNullable<ReturnType<typeof mp.game.GetPlayer>>,
    entity: NonNullable<ReturnType<ReturnType<typeof game>['FindEntityByID']>>,
  ) {
    try {
      const parent = entity.GetEntityID();
      const slot = new mp.game.gamemountingMountingSlotId();
      slot.id = 'seat_front_left';
      const info = new mp.game.gamemountingMountingInfo();
      info.childId = player.GetEntityID();
      info.parentId = parent;
      info.slotId = slot;
      const data = new mp.game.gameMountEventData();
      data.isInstant = true;
      data.slotName = 'seat_front_left';
      data.mountParentEntityId = parent;
      data.entryAnimName = 'forcedTransition';
      const request = new mp.game.gamemountingMountingRequest();
      request.lowLevelMountingInfo = info;
      request.mountData = data;
      game().GetMountingFacility().Mount(request);
    } catch (error) {
      log('CyberRP: could not enter the spawned vehicle', error);
    }
  }

  mp.game.onceGameLoaded(() => {
    ready = true;
    try {
      applyTime();
      applyWeather();
    } catch (error) {
      log('CyberRP: could not apply the initial world settings', error);
    }
  });

  return {
    checkVehicles,
    stopVehicleCheck,
    world,
    async confirmWeather(update: Required<Pick<WorldUpdate, 'scope' | 'weather'>>) {
      const previous = { localWeather, sharedWeather, desiredWeather };
      const accepted = world(update) === true;
      let active = readWeather();
      const deadline = Date.now() + 2500;
      while (accepted && active !== update.weather && Date.now() < deadline) {
        await wait(125);
        active = readWeather();
      }
      if (!accepted || active !== update.weather) {
        ({ localWeather, sharedWeather, desiredWeather } = previous);
      }
      return { accepted, active };
    },
    clear() {
      stopVehicleCheck();
      healGeneration++;
      deathPose = undefined;
      knownHealth = undefined;
      clearReviveModifier();
      clearGodmode();
      if (localTime) world({ scope: 'local', reset: 'time' });
      if (localWeather) world({ scope: 'local', reset: 'weather' });
      clearLocalVehicle();
    },
    health,
    revive: restoreHealth,
    playerDown,
    rememberHealth,
    godmodeEnabled: () => godmodeEntity !== undefined,
    position(characterId: number) {
      if (currentPlayer()?.characterId !== characterId) return null;
      const p = mp.game.GetPlayer()?.GetWorldPosition();
      return p ? { x: p.x, y: p.y, z: p.z } : null;
    },
    vehiclePose(characterId: number) {
      if (currentPlayer()?.characterId !== characterId) return null;
      const player = mp.game.GetPlayer();
      if (!player) return null;
      const { x, y, z } = player.GetWorldPosition();
      const forward = player.GetWorldForward();
      const length = Math.hypot(forward.x, forward.y);
      if (!Number.isFinite(length) || length < 0.01 || (!x && !y && !z)) return null;
      return { x: x + 5 * forward.x / length, y: y + 5 * forward.y / length, z: z + 0.25, yaw: player.GetWorldYaw() };
    },
    async spawnLocalVehicle({ characterId, model, appearance, pose }: z.infer<typeof localVehicle>) {
      if (currentPlayer()?.characterId !== characterId) return false;
      const handle = mp.local.spawnVehicle(
        BigInt(mp.game.hashes.toTweakdbid('Vehicle.' + model)),
        BigInt(mp.game.hashes.toCname(appearance)),
        pose.x, pose.y, pose.z, 0, 0, pose.yaw, false,
      );
      if (!handle) return false;
      let created = false;
      try {
        const deadline = Date.now() + 2400;
        while (Date.now() < deadline && currentPlayer()?.characterId === characterId) {
          const vehicle = findEntity(handle);
          if (vehicle) {
            const replacing = temporaryVehicle !== undefined;
            clearLocalVehicle();
            temporaryVehicle = handle;
            created = true;
            if (replacing) await wait(125);
            const player = mp.game.GetPlayer();
            if (player && currentPlayer()?.characterId === characterId) mount(player, vehicle);
            return true;
          }
          await wait(75);
        }
        return false;
      } finally {
        if (!created) mp.local.despawnVehicle(handle);
      }
    },
    async sit(netId: number, enter: boolean) {
      const characterId = currentPlayer()?.characterId;
      if (!characterId) return false;
      const deadline = Date.now() + 3200;
      while (Date.now() < deadline && currentPlayer()?.characterId === characterId) {
        const mapped = streamedVehicles.get(netId) ?? mp.network.getVehicleGameId(netId);
        const hash = mapped && mapped !== -1 ? mapped
          : mp.network.getStreamedPool('CVehicle').find((id) => mp.network.getVehicleId(id) === netId);
        if (hash) {
          const vehicle = findEntity(hash);
          if (vehicle) {
            if (enter) {
              if (temporaryVehicle !== undefined) {
                clearLocalVehicle();
                await wait(125);
              }
              const player = mp.game.GetPlayer();
              if (player && currentPlayer()?.characterId === characterId) mount(player, vehicle);
            }
            return true;
          }
        }
        await wait(125);
      }
      return false;
    },
  };
}
