import type { MpClient } from '@cybermp/client-types';
import { EInputKey } from '@cybermp/client-types/enums';
import {
  type createThirdPersonCamera,
  cycleTppAnimVariant,
} from './third-person-camera';

export const thirdPersonKey = EInputKey.IK_F4;
export const thirdPersonVariantKey = EInputKey.IK_F10;
/** Lot 4.1p: Immersive Third Person's Lua (resources/hotreload) owns F4; our view stays for later. */
export const USE_ITP_LUA = true;

export function createThirdPersonControls(
  mp: MpClient,
  camera: Pick<
    ReturnType<typeof createThirdPersonCamera>,
    'start' | 'stop' | 'isActive'
  >,
  canUse: () => boolean,
  log: (message: string, error?: unknown) => void,
  useItpLua = USE_ITP_LUA,
) {
  let allowed = false; // Unknown permission never grants access.
  let revision = 0;
  let pending: number | undefined;

  function stop(reason: string) {
    revision++;
    pending = undefined;
    log(`CyberRP: TPP return requested reason=${reason}`);
    return camera.stop();
  }

  function setAllowed(value: boolean, reason = 'server permission revoked') {
    allowed = value;
    log(`CyberRP: TPP server permission=${allowed}`);
    if (!allowed) void stop(reason);
  }

  async function toggle(): Promise<boolean> {
    log('CyberRP: TPP toggle requested key=F4');
    if (pending !== undefined || camera.isActive()) return stop('key');
    if (!allowed) {
      log('CyberRP: TPP refused: server permission missing or disabled');
      return false;
    }
    if (!canUse()) {
      log('CyberRP: TPP refused: character not in gameplay or menu open');
      return false;
    }
    const token = ++revision;
    pending = token;
    try {
      const actor = mp.game.GetPlayerObject();
      if (!actor) return false;
      const result = await camera.start(actor);
      if (token !== revision) return false;
      log(`CyberRP: TPP enabled=${result}`);
      return result;
    } catch (error) {
      log('CyberRP: TPP toggle failed', error);
      if (token === revision) await stop('failure');
      return false;
    } finally {
      if (pending === token) pending = undefined;
    }
  }

  function press() {
    if (useItpLua) mp.events.emit('cyberrp:camera-toggle', true);
    else
      void toggle().catch((error) =>
        log('CyberRP: [keys] camera toggle failed', error),
      );
  }
  function release() {
    if (useItpLua) mp.events.emit('cyberrp:camera-toggle', false);
  }
  function variant() {
    if (!useItpLua)
      log(`CyberRP: [keys] camera variant=${cycleTppAnimVariant().name}`);
  }
  mp.events.on('resourceStop', () => {
    allowed = false;
    void stop('resourceStop');
  });
  return { toggle, setAllowed, stop, press, release, variant };
}
