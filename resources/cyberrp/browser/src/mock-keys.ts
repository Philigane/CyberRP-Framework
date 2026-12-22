import { getWorkspot, isEmote } from '../../shared/emotes';
import { isBindableKey } from '../../shared/ui-keys';
import { keybinds } from './store/keybinds';
import { uiActions } from './store/ui';

/** Preview only: `/?keybinds=1`. Real captures always come from the game client. */
export function seedKeybinds() {
  keybinds.view = {
    actions: [
      {
        id: 'cyberrp:vehicles.lock',
        label: { fr: 'Verrouiller le véhicule', en: 'Lock vehicle' },
        category: 'vehicles',
        defaultKey: 'IK_L',
        key: 'IK_L',
        owner: 'cyberrp',
      },
      {
        id: 'cyberrp:vehicles.trunk',
        label: { fr: 'Ouvrir le coffre', en: 'Open trunk' },
        category: 'vehicles',
        defaultKey: 'IK_K',
        key: 'IK_K',
        owner: 'cyberrp',
      },
      {
        id: 'cyberrp:admin.menu',
        label: 'Administration',
        category: 'admin',
        defaultKey: 'IK_F7',
        key: 'IK_F7',
        owner: 'cyberrp',
      },
    ],
    emotes: [],
    maxQuickEmotes: 10,
  };
  uiActions.setView({ keybinds: true });
}
let capturing = false;
let serial = 0;
export async function mockKeys(method: string, input: any = {}) {
  const view = keybinds.view;
  switch (method) {
    case 'capture': {
      capturing = input.on === true;
      if (!capturing) return true;
      const capture = (event: KeyboardEvent) => {
        if (!capturing) {
          window.removeEventListener('keydown', capture, true);
          return;
        }
        event.preventDefault();
        event.stopImmediatePropagation();
        capturing = false;
        window.removeEventListener('keydown', capture, true);
        const key = `IK_${event.key.length === 1 ? event.key.toUpperCase() : event.key}`;
        keybinds.captured = {
          key,
          status:
            key === 'IK_Escape'
              ? 'cancel'
              : isBindableKey(key)
                ? 'key'
                : 'forbidden',
          serial: ++serial,
        };
      };
      window.addEventListener('keydown', capture, true);
      return true;
    }
    case 'bind': {
      const action = view.actions.find((a) => a.id === input.id);
      if (!action || (input.key !== null && !isBindableKey(input.key)))
        return { ok: false, reason: 'forbidden' };
      const conflicts = view.actions.filter(
        (a) => a.id !== input.id && input.key !== null && a.key === input.key,
      );
      if (conflicts[0] && !input.replace)
        return { ok: false, reason: 'conflict', with: conflicts[0].id };
      for (const conflict of conflicts) conflict.key = null;
      action.key = input.key;
      return { ok: true };
    }
    case 'reset':
      for (const action of view.actions)
        if (!input.id || action.id === input.id) action.key = action.defaultKey;
      return true;
    case 'addEmote': {
      if (view.emotes.length >= view.maxQuickEmotes || !isEmote(input.emote))
        return false;
      let n = 1;
      while (view.emotes.some((e) => e.id === String(n))) n++;
      const id = String(n);
      view.emotes.push({
        id,
        emote: input.emote,
        loop: input.loop && !!getWorkspot(input.emote),
      });
      view.actions.push({
        id: `cyberrp:emote.${id}`,
        label: input.emote,
        category: 'emotes',
        defaultKey: null,
        key: null,
        owner: 'cyberrp',
      });
      return true;
    }
    case 'removeEmote':
      view.emotes = view.emotes.filter((e) => e.id !== input.id);
      view.actions = view.actions.filter(
        (a) => a.id !== `cyberrp:emote.${input.id}`,
      );
      return true;
    case 'close':
      capturing = false;
      uiActions.setView({});
      return;
  }
}
