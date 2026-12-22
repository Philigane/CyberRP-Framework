import { createTppIdle } from './third-person-idle';
import { createIdleOrbit } from './third-person-idle-orbit';
import { captureHeadVisibility, logBodyVisibility, ENABLE_MANUAL_TPP_HEAD_SWAP, ENABLE_SPAWNED_CAMERA_REPRESENTATION_EVENT } from './third-person-visibility';
import type { MpClient } from '@cybermp/client-types';
import { gamePSMLocomotionStates, gamePSMDetailedLocomotionStates, gamePSMHighLevel, gamePSMVitals } from '@cybermp/client-types/enums';
import type { PlayerPuppet, gameObject, Vector4, Quaternion, gameCameraComponent, gameFPPCameraComponent, gameItemID, gameTransactionSystem } from '@cybermp/client-types/game';

// CyberMP's native bindings accept record paths as strings, unlike CET's TweakDBID.new.
const slot = 'AttachmentSlots.TppHead';
const timeout = 1500;
const clothingSlots = ['Chest', 'Torso', 'Head', 'Outfit', 'Eyes'];
const maxHeadRepairs = 3;
const headRepairBackoffMs = 500;
// Debug variants cycled with F10 (spike): which animation nudges F4 applies.
export const tppAnimVariants = [
  { name: 'feature-only', feature: true, poke: false },
  { name: 'poke-only', feature: false, poke: true },
  { name: 'feature+poke', feature: true, poke: true },
  { name: 'none', feature: false, poke: false },
] as const;
export const tppAnimVariant = { index: 0 };
export function cycleTppAnimVariant() {
  tppAnimVariant.index = (tppAnimVariant.index + 1) % tppAnimVariants.length;
  return tppAnimVariants[tppAnimVariant.index]!;
}
const currentAnimVariant = () => tppAnimVariants[tppAnimVariant.index]!;
type Preview = {
  actor: gameObject;
  camera: gameCameraComponent;
  fpp: gameFPPCameraComponent;
  orientation: Quaternion;
  represented: boolean;
  animFeatureAttempted?: boolean;
  pokeTimer?: ReturnType<typeof setTimeout>;
  reassertTimer?: ReturnType<typeof setTimeout>;
  psmTimer?: ReturnType<typeof setTimeout>;
  diagnose?: (stage: string) => void;
  visibility?: ReturnType<typeof captureHeadVisibility>;
  spawned?: { destroy(): void; follow(): void };
  appearances: { item: gameItemID; name: string }[];
  position: Vector4;
  transaction: gameTransactionSystem;
  head: gameItemID;
  previousHead?: gameItemID;
  given: boolean;
  touched: boolean;
  moved: boolean;
  tick?: ReturnType<MpClient['setTick']>;
};

export function createThirdPersonCamera(mp: MpClient, log: (message: string, error?: unknown) => void, emotePlaying: () => boolean = () => false) {
  const idle = createTppIdle(mp, log, emotePlaying);
  // The workspot locks V's yaw, so the orbit follows the mouse during the idle and workspot emotes.
  const inWorkspot = () => {
    try {
      const player = mp.game.GetPlayerObject();
      return !!player && mp.game.ScriptGameInstance.GetWorkspotSystem().IsActorInWorkspot(player);
    } catch { return false; }
  };
  const orbit = createIdleOrbit(mp, log, () => idle.isActive() || (emotePlaying() && inWorkspot()));
  let preview: Preview | undefined;
  let revision = 0;
  let diagnosed = false;
  let pendingCamera: (() => void) | undefined;
  let cleanup = Promise.resolve(true);
  let lastDeactivation: number | undefined;
  const vector = (p: Vector4) => Object.assign(new mp.game.Vector4(), { x: p.x, y: p.y, z: p.z, w: p.w });
  const itemName = (item?: gameItemID) => item ? String(mp.game.ItemID.GetTDBID(item)) : 'empty';

  function monitorPsm(current: Preview, cancelled: () => boolean) {
    let previous: string | undefined;
    let failed = false;
    const poll = () => {
      current.psmTimer = undefined;
      if (preview !== current) return;
      try {
        if (cancelled()) { void stop(); return; }
        const defs = mp.game.GetAllBlackboardDefs().PlayerStateMachine;
        const player = current.actor as unknown as Pick<PlayerPuppet, 'GetPlayerStateMachineBlackboard' | 'GetVelocity'>;
        const blackboard = player.GetPlayerStateMachineBlackboard();
        // Stance and Crouch are not fields of PlayerStateMachineDef in this SDK.
        // Both locomotion enums match Immersive's psmLocomotion/psmDetailed maps.
        const fields = [
          ['Locomotion', gamePSMLocomotionStates],
          ['LocomotionDetailed', gamePSMDetailedLocomotionStates],
          ['HighLevel', gamePSMHighLevel],
          ['Vitals', gamePSMVitals],
        ] as const;
        const state = fields.map(([field, names]) => {
          const value = Number(blackboard.GetInt(defs[field]));
          return field + '=' + value + '(' + (names[value] ?? 'Unknown') + ')';
        }).join(' ');
        // Speed accompanies state transitions; speed changes alone do not spam logs.
        if (state !== previous) {
          const velocity = player.GetVelocity();
          log('CyberRP: TPP psm ' + state + ' speed=' + Math.hypot(velocity.x, velocity.y).toFixed(1));
          previous = state;
        }
        failed = false;
      } catch (error) {
        if (!failed) log('CyberRP: TPP psm read failed', error);
        failed = true;
      }
      if (preview === current) current.psmTimer = setTimeout(poll, 100);
    };
    poll();
  }

  function applyAnimFeature(current: Preview, active: boolean): boolean {
    if (!currentAnimVariant().feature) return true;
    current.animFeatureAttempted = active;
    try {
      const feature = new mp.game.gameAnimFeature_TPPRepresentation();
      feature.IsActive = active;
      mp.game.entAnimationControllerComponent.ApplyFeature(current.actor, 'TPPRepresentation', feature);
      // The SDK returns void: ok means the call completed, not visual confirmation.
      log('CyberRP: TPP anim feature applied active=' + active + ' ok=true');
      return true;
    } catch (error) {
      log('CyberRP: TPP anim feature applied active=' + active + ' ok=false', error);
      return false;
    }
  }

  function activateRepresentation(current: Preview) {
    const event = new mp.game.ActivateTPPRepresentationEvent();
    Object.assign(event, { playerController: current.actor });
    current.represented = true;
    current.actor.QueueEvent(event);
  }

  function scheduleAnimation(current: Preview, cancelled: () => boolean) {
    const live = () => {
      if (preview !== current) return false;
      try { if (!cancelled()) return true; }
      catch (error) { log('CyberRP: TPP animation context failed', error); }
      void stop();
      return false;
    };
    if (currentAnimVariant().poke) {
      let attempts = 0;
      const poke = () => {
        current.pokeTimer = undefined;
        if (!live()) return;
        log('CyberRP: TPP stand poke attempt=' + (++attempts));
        try { mp.game.entAnimationControllerComponent.PushEvent(current.actor, 'StandEnter'); }
        catch (error) { log('CyberRP: TPP stand poke failed', error); }
        if (attempts < 6) current.pokeTimer = setTimeout(poke, 150);
      };
      current.pokeTimer = setTimeout(poke, 150);
    }
    if (lastDeactivation !== undefined && Date.now() - lastDeactivation < 3000) {
      current.reassertTimer = setTimeout(() => {
        current.reassertTimer = undefined;
        if (!live()) return;
        log('CyberRP: TPP rep reassert');
        applyAnimFeature(current, true);
        try { activateRepresentation(current); }
        catch (error) { log('CyberRP: TPP rep reassert failed', error); }
      }, 1500);
    }
  }

  // Use the same independent camera entity as wardrobe-camera; unlike spectateCamera,
  // this does not require a particular player template. Its entity has identity rotation.
  async function spawnCamera(actor: gameObject, cancelled: () => boolean) {
    const base = vector(actor.GetWorldPosition());
    const hash = mp.local.spawnObject(mp.game.redResourceReferenceScriptToken.GetHash(
      'base\\entities\\cameras\\simple_free_camera.ent'), 0, base.x, base.y, base.z, 0, 0, 0, false);
    let live = true;
    let camera: gameCameraComponent | undefined;
    const destroy = () => {
      if (!live) return;
      live = false;
      try { camera?.Deactivate(0, false); }
      finally { mp.local.despawnObject(hash); }
      log('CyberRP: TPP spawned camera removed');
    };
    pendingCamera = destroy;
    try {
      const id = Object.assign(new mp.game.entEntityID(), { hash });
      const ready = await waitFor(() => {
        const entity = mp.game.ScriptGameInstance.FindEntityByID(id);
        camera = entity?.FindComponentByName('camera') as gameCameraComponent | undefined;
        return !!camera;
      }, Date.now() + 5000, cancelled);
      if (!ready || cancelled() || !camera) throw new Error('TPP spawned camera unavailable or cancelled');
      const found = camera;
      const follow = () => {
        const p = actor.GetWorldPosition();
        const yaw = preview ? orbit.read(actor.GetWorldYaw(), preview.fpp) : actor.GetWorldYaw();
        const radians = yaw * Math.PI / 180;
        const forward = { x: -Math.sin(radians), y: Math.cos(radians) };
        found.SetLocalPosition(Object.assign(new mp.game.Vector4(), {
          x: p.x - base.x - forward.x * 3 + forward.y * 0.35,
          y: p.y - base.y - forward.y * 3 - forward.x * 0.35,
          z: p.z - base.z + 1.8, w: 1,
        }));
        found.SetLocalOrientation(mp.game.EulerAngles.ToQuat(Object.assign(new mp.game.EulerAngles(), {
          roll: 0, pitch: 0, yaw,
        })));
      };
      return { camera: found, destroy, follow };
    } catch (error) {
      destroy();
      throw error;
    } finally {
      if (pendingCamera === destroy) pendingCamera = undefined;
    }
  }

  function turnClothes(current: Preview) {
    const ts = current.transaction;
    for (const name of clothingSlots) {
      const clothingSlot = 'AttachmentSlots.' + name;
      if (ts.IsSlotEmpty(current.actor, clothingSlot)) continue;
      const item = ts.GetItemInSlot(current.actor, clothingSlot).GetItemID();
      const appearance = ts.GetItemAppearance(current.actor, item);
      const tpp = appearance.replace(/&FPP(?=&|$)/g, '&TPP');
      if (appearance === tpp) continue;
      current.appearances.push({ item, name: appearance });
      ts.ChangeItemAppearanceByName(current.actor, item, tpp);
      log('CyberRP: TPP clothing ' + name + ' appearance=' + tpp);
    }
    log('CyberRP: TPP clothing conversion complete');
  }

  // Always inspect on a later frame: a successful native request is not a confirmation.
  function waitFor(check: () => boolean, deadline: number, cancelled = () => false): Promise<boolean> {
    return new Promise((resolve) => {
      let done = false;
      const finish = (result: boolean) => {
        if (done) return;
        done = true;
        mp.clearTick(tick);
        clearTimeout(timer);
        resolve(result);
      };
      const tick = mp.setTick(() => {
        try {
          if (cancelled()) finish(false);
          else if (check()) finish(true);
          else if (Date.now() >= deadline) finish(false);
        } catch (error) {
          log('CyberRP: TPP head confirmation failed', error);
          finish(false);
        }
      });
      const timer = setTimeout(() => finish(false), Math.max(0, deadline - Date.now()));
    });
  }

  async function restore(current: Preview): Promise<boolean> {
    const { actor, camera, position, transaction: ts, head, previousHead } = current;
    let ok = true;
    const attempt = (step: string, action: () => unknown) => {
      try {
        if (action() === false) throw new Error('native operation refused');
        log('CyberRP: TPP ' + step);
        return true;
      } catch (error) {
        log('CyberRP: TPP ' + step + ' failed', error);
        ok = false;
        return false;
      }
    };
    clearTimeout(current.pokeTimer);
    clearTimeout(current.reassertTimer);
    clearTimeout(current.psmTimer);
    if (current.tick !== undefined) attempt('camera monitor stopped', () => mp.clearTick(current.tick!));
    if (current.animFeatureAttempted) ok = applyAnimFeature(current, false) && ok;
    if (current.represented) {
      lastDeactivation = Date.now();
      attempt('representation deactivate event sent', () => {
        const event = new mp.game.DeactivateTPPRepresentationEvent();
        Object.assign(event, { playerController: actor });
        actor.QueueEvent(event);
      });
      current.diagnose?.('after-deactivate');
    }
    if (current.represented || current.moved) {
      attempt('FPP pitch reset', () => current.fpp.ResetPitch());
      attempt('FPP camera activated', () => current.fpp.Activate(0));
      current.diagnose?.('after-fpp');
    }
    if (current.spawned) attempt('spawned camera cleanup', current.spawned.destroy);
    if (current.moved && !current.spawned) {
      attempt('camera restored ' + JSON.stringify(position), () => camera.SetLocalPosition(position));
      attempt('camera orientation restored', () => camera.SetLocalOrientation(current.orientation));
    }
    for (const appearance of current.appearances) {
      attempt('FPP clothing restored appearance=' + appearance.name,
        () => ts.ChangeItemAppearanceByName(actor, appearance.item, appearance.name));
    }
    if (current.visibility) attempt('head visibility restored', () => current.visibility!.restore());
    if (current.touched) {
      // Flush a pending attachment before issuing its removal, including cancellation during start.
      const settled = await waitFor(() => !ts.IsSlotSpawningAnyItem(actor, slot), Date.now() + timeout);
      log('CyberRP: TPP pending head attachment settled=' + settled);
      ok = settled && ok;
      if (!ts.IsSlotEmpty(actor, slot)) {
        attempt('head removal requested', () => ts.RemoveItemFromSlot(actor, slot, true, true, true));
      }
      const empty = await waitFor(() => ts.IsSlotEmpty(actor, slot) && !ts.IsSlotSpawningAnyItem(actor, slot), Date.now() + timeout);
      log('CyberRP: TPP head removal confirmed=' + empty);
      ok = empty && ok;
      if (empty && previousHead) {
        let nextAttempt = 0;
        let tries = 0;
        const restored = await waitFor(() => {
          if (ts.HasItemInSlot(actor, slot, previousHead)) return true;
          if (Date.now() >= nextAttempt) {
            nextAttempt = Date.now() + 150;
            const accepted = ts.AddItemToSlot(actor, slot, previousHead, true);
            log('CyberRP: TPP previous head restore attempt=' + (++tries) + ' accepted=' + accepted + ' tdbid=' + itemName(previousHead));
          }
          return false;
        }, Date.now() + timeout);
        log('CyberRP: TPP previous head restored confirmed=' + restored);
        ok = restored && ok;
      }
    }
    if (current.given) {
      // GiveItem can also complete after cancellation; do not remove before it arrives.
      const received = await waitFor(() => ts.HasItem(actor, head), Date.now() + timeout);
      log('CyberRP: TPP temporary head inventory received=' + received);
      if (received) attempt('temporary head inventory removed', () => ts.RemoveItem(actor, head, 1));
    }
    return ok;
  }

  function stop(): Promise<boolean> {
    idle.stop();
    orbit.reset();
    revision++;
    if (pendingCamera) {
      try { pendingCamera(); } catch (error) { log('CyberRP: TPP pending camera cleanup failed', error); }
      pendingCamera = undefined;
    }
    const current = preview;
    if (!current) return cleanup;
    preview = undefined; // Only one owner may restore this snapshot.
    cleanup = restore(current).catch((error) => {
      log('CyberRP: TPP restoration failed', error);
      return false;
    });
    return cleanup;
  }

  async function start(actor: gameObject): Promise<boolean> {
    const stopped = stop();
    const generation = revision;
    if (!(await stopped) || generation !== revision) return false;
    let current: Preview | undefined;
    let spawned: Awaited<ReturnType<typeof spawnCamera>> | undefined;
    try {
      if (actor.IsDead() || mp.game.GetMountedVehicle(actor)) return false;
      const lookup = <T>(method: string, read: () => T): T | undefined => {
        try { return read(); } catch (error) { log('CyberRP: TPP lookup failed method=' + method, error); }
      };
      const components = lookup('GetComponents', () => actor.GetComponents()) ?? [];
      if (!diagnosed) {
        diagnosed = true;
        log('CyberRP: TPP component diagnostic count=' + components.length);
        for (const component of components) {
          log('CyberRP: TPP component name=' + lookup('GetName', () => component.GetName())
            + ' class=' + lookup('GetClassName', () => component.GetClassName()));
        }
      }
      let camera = lookup('name:tppCamera', () => actor.FindComponentByName('tppCamera')) as gameCameraComponent | undefined;
      log('CyberRP: TPP lookup name=tppCamera found=' + !!camera);
      let method = 'name:tppCamera';
      if (!camera) {
        camera = lookup('type:gameTPPCameraComponent', () => actor.FindComponentByType('gameTPPCameraComponent')) as gameCameraComponent | undefined;
        method = 'type:gameTPPCameraComponent';
      }
      if (!camera) {
        // Exact class only: never accept a vehicle-specific camera subclass.
        camera = components.find((c) => lookup('scan class', () => c.GetClassName()) === 'gameTPPCameraComponent') as gameCameraComponent | undefined;
        method = 'scan:gameTPPCameraComponent';
      }
      const fppByGetter = lookup('GetFPPCameraComponent', () =>
        (actor as unknown as Pick<PlayerPuppet, 'GetFPPCameraComponent'>).GetFPPCameraComponent());
      const fppByName = lookup('name:camera', () => actor.FindComponentByName('camera')) as gameFPPCameraComponent | undefined;
      log('CyberRP: TPP lookup name=camera found=' + !!fppByName);
      const fpp = fppByGetter || fppByName;
      log('CyberRP: TPP FPP lookup method=' + (fppByGetter ? 'GetFPPCameraComponent' : 'name:camera') + ' found=' + !!fpp);
      if (!fpp) throw new Error('FPP camera unavailable; TPP refused before changes');
      const entityId = actor.GetEntityID().hash;
      const contextEnded = () => {
        const player = mp.game.GetPlayerObject();
        return generation !== revision || !player || player.GetEntityID().hash !== entityId
          || player.IsDead() || !!mp.game.GetMountedVehicle(player);
      };
      if (!camera) {
        log('CyberRP: TPP native camera unavailable; trying spawned-camera fallback');
        spawned = await spawnCamera(actor, contextEnded);
        camera = spawned.camera;
        method = 'spawned-camera';
      }
      log('CyberRP: TPP camera lookup succeeded method=' + method);
      const rotation = camera.GetLocalOrientation();
      const orientation = Object.assign(new mp.game.Quaternion(), { i: rotation.i, j: rotation.j, k: rotation.k, r: rotation.r });
      const position = vector(camera.GetLocalPosition());
      if (![position.x, position.y, position.z, position.w].every(Number.isFinite)) throw new Error('invalid original camera position');
      const ts = mp.game.ScriptGameInstance.GetTransactionSystem();
      const male = mp.game.ScriptGameInstance.GetCharacterCustomizationSystem().GetState().IsBodyGenderMale();
      // JB TPP's Gender:AddTppHead uses these gameplay heads, not PhotomodeHead.
      // https://github.com/striderxfossility/tppmodcyberpunk/blob/master/bin/x64/plugins/cyber_engine_tweaks/mods/jb_third_person_mod/classes/Gender.lua
      const baseRecord = male ? 'Items.PlayerMaTppHead' : 'Items.PlayerWaTppHead';
      const record = ENABLE_MANUAL_TPP_HEAD_SWAP ? prepareHeadClone(mp, baseRecord, log) : baseRecord;
      const head = mp.game.ItemID.FromTDBID(record);
      if (!mp.game.ItemID.IsValid(head)) throw new Error('invalid head item ID: ' + record);
      // Check emptiness first: native null handles may still expose a JS proxy.
      const initiallyEmpty = ts.IsSlotEmpty(actor, slot);
      const previousHead = initiallyEmpty ? undefined : ts.GetItemInSlot(actor, slot)?.GetItemID();
      if (!initiallyEmpty && !previousHead) throw new Error('original head unavailable; refusing to replace it');
      if (previousHead && !mp.game.ItemID.IsValid(previousHead)) throw new Error('invalid original head item ID');
      current = { actor, camera, spawned, fpp, orientation, represented: false, appearances: [], position, transaction: ts, head, previousHead, given: false, touched: false, moved: false };
      const owned = current;
      preview = current;
      const entity = actor.GetEntityID().hash;
      const cancelled = () => {
        const player = mp.game.GetPlayerObject();
        return preview !== owned || generation !== revision || !player || player.GetEntityID().hash !== entity || player.IsDead() || !!mp.game.GetMountedVehicle(player);
      };
      const deadline = Date.now() + timeout;
      log('CyberRP: TPP camera captured ' + JSON.stringify(position));
      log('CyberRP: TPP head identifiers slot=' + slot + ' slotHash=' + mp.game.hashes.toTweakdbid(slot) + ' record=' + record + ' tdbid=' + itemName(head) + ' previous=' + itemName(previousHead));
      current.visibility = captureHeadVisibility(actor.GetComponents(), log);
      current.moved = true;
      if (spawned) {
        spawned.follow();
        camera.Activate(0, false);
        // Follow during asynchronous head preparation as well as after it.
        current.tick = mp.setTick(() => {
          if (preview !== owned) return;
          try {
            if (cancelled()) { void stop(); return; }
            spawned?.follow();
          } catch (error) { log('CyberRP: TPP camera follow failed', error); void stop(); }
        });
      } else {
        camera.Activate(0);
        camera.SetLocalPosition(Object.assign(new mp.game.Vector4(), { x: 0.35, y: -3, z: 1.8, w: 1 }));
        camera.SetLocalOrientation(Object.assign(new mp.game.Quaternion(), { i: 0, j: 0, k: 0, r: 1 }));
      }
      log('CyberRP: TPP camera activated method=' + method);
      let lastHead: string | undefined;
      current.diagnose = (stage) => {
        try {
          const id = ts.IsSlotEmpty(actor, slot) ? undefined : ts.GetItemInSlot(actor, slot)?.GetItemID();
          const record = itemName(id);
          if (record !== lastHead) {
            lastHead = record;
            const owner = record === 'CyberRP.MaTppHead' || record === 'CyberRP.WaTppHead' ? 'ours'
              : record === 'Items.PlayerFppHead' ? 'game-fpp'
              : record === 'Items.PlayerMaTppHead' || record === 'Items.PlayerWaTppHead' ? 'game-tpp' : record === 'empty' ? 'empty' : 'other';
            log('CyberRP: TPP head slot changed stage=' + stage + ' record=' + record + ' owner=' + owner);
          }
          logBodyVisibility(actor.GetComponents(), stage, log);
        } catch (error) { log('CyberRP: TPP representation diagnostic failed', error); }
      };
      current.diagnose('after-camera');
      if (!spawned || ENABLE_SPAWNED_CAMERA_REPRESENTATION_EVENT) {
        log('CyberRP: TPP anim variant=' + currentAnimVariant().name);
        applyAnimFeature(current, true);
        activateRepresentation(current);
        log('CyberRP: TPP representation event sent');
        scheduleAnimation(current, cancelled);
      } else {
        log('CyberRP: TPP representation event skipped (spawned camera)');
      }
      current.diagnose('after-event');
      monitorPsm(current, cancelled);
      let attached = false;
      if (ENABLE_MANUAL_TPP_HEAD_SWAP) {
        const hadItem = ts.HasItem(actor, head);
        log('CyberRP: TPP head inventory before=' + hadItem);
        if (!hadItem) {
          current.given = true;
          const accepted = ts.GiveItem(actor, head, 1);
          log('CyberRP: TPP head GiveItem accepted=' + accepted + ' HasItem=' + ts.HasItem(actor, head));
          if (!accepted) { current.given = false; throw new Error('head inventory addition refused'); }
        }
        if (!(await waitFor(() => ts.HasItem(actor, head), deadline, cancelled)) || cancelled()) throw new Error('head inventory unconfirmed or cancelled');
        log('CyberRP: TPP head inventory confirmed=true');
        let nextAttempt = 0;
        let tries = 0;
        attached = await waitFor(() => {
          if (ts.HasItemInSlot(actor, slot, head)) return true;
          if (Date.now() >= nextAttempt && !ts.IsSlotSpawningAnyItem(actor, slot)) {
            nextAttempt = Date.now() + 150;
            owned.touched = true;
            if (!ts.IsSlotEmpty(actor, slot)) ts.RemoveItemFromSlot(actor, slot, true, true, true);
            const accepted = ts.AddItemToSlot(actor, slot, head, true);
            owned.diagnose?.('after-attach-attempt');
            log('CyberRP: TPP head attach attempt=' + (++tries) + ' accepted=' + accepted + ' present=' + ts.HasItemInSlot(actor, slot, head));
          }
          return false;
        }, deadline, cancelled);
        if (cancelled()) throw new Error('head attachment cancelled');
        log('CyberRP: TPP head slot present=' + attached + ' confirmed');
        current.visibility.afterAttach(actor.GetComponents());
        turnClothes(current);
      } else {
        log('CyberRP: TPP manual head swap skipped (game representation owns slot)');
      }
      current.diagnose('after-preparation');
      let nextDiagnostic = 0;
      let repairs = 0;
      let nextRepair = 0;
      let exhausted = false;
      let wasPresent = attached;
      if (current.tick !== undefined) mp.clearTick(current.tick);
      current.tick = mp.setTick(() => {
        if (preview !== owned) return;
        try {
          if (cancelled()) { log('CyberRP: TPP context ended (death, vehicle or player changed)'); void stop(); return; }
          idle.update(actor);
          spawned?.follow();
          if (!spawned) {
            const relative = (orbit.read(actor.GetWorldYaw(), owned.fpp) - actor.GetWorldYaw()) * Math.PI / 180;
            owned.camera.SetLocalPosition(Object.assign(new mp.game.Vector4(), {
              x: 3 * Math.sin(relative) + 0.35 * Math.cos(relative),
              y: -3 * Math.cos(relative) + 0.35 * Math.sin(relative), z: 1.8, w: 1,
            }));
            owned.camera.SetLocalOrientation(mp.game.EulerAngles.ToQuat(Object.assign(new mp.game.EulerAngles(), {
              roll: 0, pitch: 0, yaw: relative * 180 / Math.PI,
            })));
          }
          if (Date.now() >= nextDiagnostic) {
            nextDiagnostic = Date.now() + 1000;
            owned.diagnose?.('monitor');
          }
          if (!ENABLE_MANUAL_TPP_HEAD_SWAP) return;
          const present = ts.HasItemInSlot(actor, slot, head);
          if (present && !wasPresent) log('CyberRP: TPP head repair confirmed=true');
          wasPresent = present;
          if (!present && Date.now() >= nextRepair && !ts.IsSlotSpawningAnyItem(actor, slot)) {
            if (repairs < maxHeadRepairs) {
              const backoff = headRepairBackoffMs * 2 ** repairs;
              nextRepair = Date.now() + backoff;
              repairs++;
              if (!ts.IsSlotEmpty(actor, slot)) ts.RemoveItemFromSlot(actor, slot, true, true, true);
              const accepted = ts.AddItemToSlot(actor, slot, head, true);
              owned.diagnose?.('after-repair');
              log('CyberRP: TPP head repair attempt=' + repairs + ' accepted=' + accepted + ' backoffMs=' + backoff);
            } else if (!exhausted) {
              exhausted = true;
              log('CyberRP: TPP head repair exhausted; keeping TPP camera active');
            }
          }
        } catch (error) {
          log('CyberRP: TPP camera monitoring failed', error);
          // A missing head or transient native read failure must not force FPP.
        }
      });
      return true;
    } catch (error) {
      log('CyberRP: TPP view failed', error);
      if (current && preview === current) await stop();
      else if (!current && spawned) {
        try { spawned.destroy(); } catch (cleanupError) { log('CyberRP: TPP spawned camera cleanup failed', cleanupError); }
      }
      return false;
    }
  }

  mp.events.on('resourceStop', () => { void stop(); });
  return { start, stop, stopIdle: () => { const active = idle.isActive(); idle.stop(); return active; }, isActive: () => preview !== undefined };
}

// The binding accepts a blueprint key. Verify/copy the head's rendering flats too;
// a true createRecord return alone does not prove a usable clone in this runtime.
function prepareHeadClone(mp: MpClient, base: string, log: (message: string) => void): string {
  const key = base === 'Items.PlayerMaTppHead' ? 'CyberRP.MaTppHead' : 'CyberRP.WaTppHead';
  const db = mp.game.TweakDB;
  const created = db.createRecord(key, base);
  log('CyberRP: TPP head clone createRecord key=' + key + ' base=' + base + ' success=' + created);
  if (!created && !db.getRecord(key)) throw new Error('head clone creation failed: ' + key);
  for (const flat of ['entityName', 'appearanceName', 'itemType', 'equipArea', 'placementSlots', 'tags']) {
    const source = db.getFlat(base + '.' + flat);
    if (source === undefined || source === null) throw new Error('head clone source flat unavailable: ' + flat);
    if (!db.setFlat(key + '.' + flat, source)) throw new Error('head clone flat refused: ' + flat);
    const cloned = db.getFlat(key + '.' + flat);
    const describe = (value: unknown) => JSON.stringify(value, (_key, v) => typeof v === 'bigint' ? String(v) : v);
    const confirmed = describe(source) === describe(cloned);
    log('CyberRP: TPP head clone flat=' + key + '.' + flat + ' value=' + describe(cloned) + ' confirmed=' + confirmed);
    if (!confirmed) throw new Error('head clone flat unconfirmed: ' + flat);
  }
  return key;
}
