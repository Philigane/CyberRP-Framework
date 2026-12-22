import type { MpClient } from '@cybermp/client-types';
import { entAttachmentTarget } from '@cybermp/client-types/enums';
import { EYE_GLOW_LOCAL_Y, eyeGlowEffect } from '../../shared/eye-glow';
import { createEyeGlowModel } from './eye-glow-model';
// Native resource setters and effect blackboards are not fully declared.
type Native = Record<string, any>;
type Effect = { Kill(): void; SetBlackboardValue(name: string, value: number): void; AttachToSlot(...args: any[]): void };
export function installEyeGlow(mp: MpClient, log: (message: string, error?: unknown) => void) {
  const g = mp.game;
  const streamedOut = new Set<number>();
  const puppets = new Map<number, { hash: string; entity: Native }>();
  const kill = (pair: Effect[]) => {
    for (const effect of pair) { try { effect.Kill(); } catch (error) { log('CyberRP: eye glow kill failed', error); } }
  };
  const model = createEyeGlowModel({
    resolve(state) {
      if (!state.self && streamedOut.has(state.playerId)) return undefined;
      const gameId = state.self ? undefined : mp.network.getPlayerGameId(state.playerId);
      const entity = state.self ? g.GetPlayerObject() : gameId
        ? g.ScriptGameInstance.FindEntityByID(Object.assign(new g.entEntityID(), { hash: gameId })) : undefined;
      if (!entity) { puppets.delete(state.playerId); return undefined; }
      const hash = String((entity as unknown as Native).GetEntityID().hash);
      const previous = puppets.get(state.playerId);
      if (previous?.hash === hash) return previous;
      const puppet = { hash, entity: entity as unknown as Native };
      puppets.set(state.playerId, puppet); return puppet;
    },
    spawn(puppet, color, intensity) {
      const pair: Effect[] = [];
      try {
        for (const slot of ['EyeLeft', 'EyeRight']) {
          const local = new g.WorldTransform(); g.WorldTransform.SetIdentity(local);
          g.WorldTransform.SetPosition(local, Object.assign(new g.Vector4(), { x: 0, y: EYE_GLOW_LOCAL_Y, z: 0, w: 1 }));
          const world = new g.WorldTransform(); g.WorldTransform.SetIdentity(world);
          g.WorldTransform.SetPosition(world, puppet.entity.GetWorldPosition());
          const effect = g.ScriptGameInstance.GetFxSystem().SpawnEffect(
            Object.assign(new g.gameFxResource(), { effect: eyeGlowEffect(color) as any }), world) as unknown as Effect;
          if (!effect) throw new Error(`Eye glow SpawnEffect failed: ${slot}`);
          pair.push(effect);
          effect.AttachToSlot(puppet.entity, entAttachmentTarget.Transform, slot, local);
          effect.SetBlackboardValue('intensity', intensity);
        }
        return pair;
      } catch (error) { kill(pair); throw error; }
    },
    setIntensity(pair, intensity) { for (const effect of pair) effect.SetBlackboardValue('intensity', intensity); },
    kill, log: error => log('CyberRP: eye glow apply failed', error),
  });
  function reset() { model.reset(); puppets.clear(); streamedOut.clear(); }
  const timer = setInterval(model.retry, 1000);
  mp.events.on('remotePlayerStreamOut', id => { streamedOut.add(id); model.streamOut(id); puppets.delete(id); });
  mp.events.on('remotePlayerStreamIn', id => { streamedOut.delete(id); model.retry(); });
  mp.events.on('resourceStop', () => { clearInterval(timer); reset(); });
  return { ...model, reset };
}
