import { coreUiText } from '../../../shared/core-texts';
import type { KeyRegistry } from './registry';

export function registerCoreActions(
  registry: KeyRegistry,
  deps: {
    interact(): void;
    panel(): void;
    emotes(): void;
    /** Stops an emote, leaves a pose, or enters the prompted place. */
    quickAction(): void;
    admin(): void;
    showcase(): void;
    third(): void;
    thirdRelease(): void;
    variant(): void;
    voice(): void;
    lock(): void;
    trunk(): void;
    /** Opens the keybinds screen (no line in the pause menu: the game does not draw ours). */
    keybinds(): void;
  },
) {
  const defs = [
    [
      'jobs.interact',
      'IK_F',
      'jobs',
      'Interagir',
      'Interact',
      undefined,
      deps.interact,
    ],
    [
      'jobs.panel',
      'IK_F5',
      'jobs',
      'Organisations',
      'Organisations',
      'jobs',
      deps.panel,
    ],
    [
      'emotes.menu',
      'IK_F6',
      'emotes',
      'Emotes',
      'Emotes',
      'emoteMenu',
      deps.emotes,
    ],
    [
      'emotes.stop',
      'IK_H',
      'emotes',
      'Arrêter l’animation',
      'Stop animation',
      undefined,
      deps.quickAction,
    ],
    [
      'camera.third',
      'IK_F4',
      'general',
      'Troisième personne',
      'Third person',
      undefined,
      deps.third,
    ],
    [
      'camera.variant',
      'IK_F10',
      'general',
      'Variante caméra',
      'Camera variant',
      undefined,
      deps.variant,
    ],
    [
      'voice.range',
      'IK_F11',
      'general',
      'Portée de voix',
      'Voice range',
      undefined,
      deps.voice,
    ],
    [
      'vehicles.lock',
      'IK_L',
      'vehicles',
      'Verrouiller le véhicule',
      'Lock vehicle',
      undefined,
      deps.lock,
    ],
    [
      'vehicles.trunk',
      'IK_K',
      'vehicles',
      'Ouvrir le coffre',
      'Open trunk',
      undefined,
      deps.trunk,
    ],
    [
      'keys.open',
      'IK_F9',
      'general',
      'Raccourcis CyberRP',
      'CyberRP keybinds',
      'keybinds',
      deps.keybinds,
    ],
  ] as const;
  for (const [id, defaultKey, category, fr, en, toggles, onPress] of defs)
    registry.register('cyberrp', {
      id: `cyberrp:${id}`,
      defaultKey,
      category,
      label: { fr, en },
      ...(toggles ? { toggles } : {}),
      onPress,
      ...(id === 'camera.third' ? { onRelease: deps.thirdRelease } : {}),
    });
  let removeShowcase: (() => void) | undefined;
  let removeAdmin: (() => void) | undefined;
  return {
    adminAllowed(allowed: boolean) {
      if (allowed && !removeAdmin)
        removeAdmin = registry.register('cyberrp', {
          id: 'cyberrp:admin.menu',
          defaultKey: 'IK_F7',
          category: 'admin',
          label: coreUiText('client.admin'),
          toggles: 'adminMenu',
          onPress: deps.admin,
        });
      if (allowed && !removeShowcase)
        removeShowcase = registry.register('cyberrp', {
          id: 'cyberrp:ui.showcase',
          defaultKey: 'IK_F12',
          category: 'admin',
          label: coreUiText('showcase.title'),
          toggles: 'showcase',
          onPress: deps.showcase,
        });
      if (!allowed) {
        removeShowcase?.();
        removeShowcase = undefined;
        removeAdmin?.();
        removeAdmin = undefined;
      }
    },
  };
}
