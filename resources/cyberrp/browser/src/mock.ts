import type { Tab } from './lib/views';
import { seedKeybinds } from './mock-keys';
import { ui, uiActions } from './store/ui';

/**
 * Dev server only (no game): static data per route, so every screen renders
 * on its own. Query flags: `?lang=en`, `?errors=1` (invalid fields on the
 * creation steps), `?empty=1` (no character on the list), `/?holo=1` (holo map
 * at the city centre; `&dest=foreign` adds a destination set by someone else).
 */

const TAB_TITLES: [string, string][] = [
  ['identity', 'Identité'],
  ['appearance', 'Apparence'],
  ['outfit', 'Tenue'],
  ['origin', 'Origin'],
  ['description', 'Description'],
];

function tabsAt(current: string): Tab[] {
  const index = TAB_TITLES.findIndex(([id]) => id === current);
  return TAB_TITLES.map(([id, title], i) => ({
    id,
    title,
    state: i < index ? 'done' : i === index ? 'current' : 'todo',
  }));
}

const CHARACTERS = [
  {
    id: 1,
    firstname: 'Johnny',
    lastname: 'Reyes',
    birthdate: '2041-03-14',
    sex: 'male',
  },
  {
    id: 2,
    firstname: 'Aiko',
    lastname: 'Tanaka',
    birthdate: '2038-11-02',
    sex: 'female',
  },
];

export function seedMock(pathname: string, search: string): void {
  ui.screenVersion++;
  const query = new URLSearchParams(search);
  if (query.get('lang') === 'en') uiActions.pickLocale('en');

  // plausible static values for the clock of the creation header
  uiActions.setClock({ hours: 2, minutes: 17, weather: '24h_weather_sunny' });

  const creation = (stepId: string, draft: Record<string, unknown>) =>
    uiActions.setView({
      stepId,
      payload: { step: stepId, tabs: tabsAt(stepId), draft },
    });

  switch (pathname) {
    case '/':
      if (query.get('showcase') === '1') {
        uiActions.setView({ showcase: true, shortcut: 123 });
        break;
      }
      if (query.get('keybinds') === '1') {
        seedKeybinds();
        break;
      }
      if (query.get('holo') === '1') {
        seedHoloMap(query.get('dest') === 'foreign');
        break;
      }
      if (query.get('ui') === '1') {
        seedLot9Ui();
        break;
      }
      uiActions.setView(
        query.get('admin') === '1'
          ? { adminMenu: true }
          : query.get('emotes') === '1'
            ? { emoteMenu: true, emote: query.get('active') }
            : {},
      );
      break;
    case '/login':
      uiActions.setView(query.get('errors') ? { error: 'auth.invalid' } : {});
      break;
    case '/characters':
      uiActions.setView({
        characters: query.get('empty') ? [] : CHARACTERS,
        canCreate: true,
        hasDraft: true,
        allowDeletion: true,
      });
      break;
    case '/creation/identity':
      creation('identity', { firstname: 'Nova', sex: 'female' });
      if (query.get('errors')) {
        uiActions.setCreationError({
          key: 'creation.invalid',
          fields: {
            lastname: ['Invalid string'],
            birthdate: ['Invalid input'],
          },
        });
      }
      break;
    case '/creation/description':
      creation('description', {
        description:
          'Ancienne fixeuse de Watson, elle cherche un nouveau départ.',
      });
      break;
    case '/creation/step':
      creation('appearance', {});
      break;
    default:
      ui.view = {};
  }
}

/** Lot 9 mock-up: a generic menu, stacked notifications and help prompts. */
function seedLot9Ui(): void {
  uiActions.setView({
    uiMenu: {
      token: 1,
      def: {
        title: 'Garage',
        subtitle: 'Choisis un véhicule',
        items: [
          {
            kind: 'button',
            id: 'out',
            label: 'Sortir le véhicule',
            right: '200 €$',
            description: 'Le véhicule apparaît devant le garage.',
          },
          { kind: 'toggle', id: 'lights', label: 'Phares', value: true },
          {
            kind: 'choice',
            id: 'paint',
            label: 'Peinture',
            value: 'red',
            options: [
              { value: 'red', label: 'Rouge' },
              { value: 'black', label: 'Noir' },
            ],
          },
          {
            kind: 'number',
            id: 'fuel',
            label: 'Carburant',
            min: 0,
            max: 100,
            step: 10,
            value: 50,
          },
          { kind: 'text', id: 'plate', label: 'Plaque', max: 10, value: '' },
          {
            kind: 'submenu',
            id: 'more',
            label: 'Options',
            menu: {
              title: 'Options',
              items: [{ kind: 'button', id: 'sell', label: 'Vendre' }],
            },
          },
          {
            kind: 'button',
            id: 'locked',
            label: 'Indisponible',
            disabled: true,
          },
        ],
      },
    },
  });
  const tones = ['info', 'success', 'warning', 'error'] as const;
  for (const tone of tones)
    uiActions.pushNotification({
      text: `Notification ${tone}`,
      title: tone === 'success' ? 'Salaire' : undefined,
      tone,
      durationMs: 30000,
    });
  ui.helps = [
    { id: 'mock/a', keyLabel: 'G', text: 'Saluer' },
    { id: 'mock/b', keyLabel: 'C', text: 'Quitter' },
  ];
}

function seedHoloMap(foreignDestination: boolean): void {
  uiActions.setView({ holoMap: true });
  ui.holoMap = {
    pose: { x: -1400, y: 1260, z: 30, yaw: 30 },
    pins: [
      { id: 'atm-1', x: -1300, y: 1200, z: 30, kind: 'atm' },
      { id: 'shop-1', x: -1500, y: 1400, z: 30, kind: 'shop' },
      { id: 'player-2', x: -1350, y: 1350, z: 30, kind: 'player' },
      {
        id: 'bar-1',
        x: -1420,
        y: 1180,
        z: 30,
        kind: 'bar',
        label: { fr: 'Le Comptoir', en: 'The Counter' },
      },
      { id: 'med-1', x: -1250, y: 1300, z: 30, kind: 'medical' },
      { id: 'gar-1', x: -1450, y: 1300, z: 30, kind: 'garage' },
      { id: 'pol-1', x: -1380, y: 1230, z: 30, kind: 'police' },
    ],
    destination: foreignDestination
      ? { x: -1100, y: 900, z: 30, mine: false, state: 'active' }
      : null,
    inputMode: 'screen',
  };
}

/** Every screen of the page, for the dev index shown on `/`. */
export const MOCK_ROUTES = [
  '/connecting',
  '/login',
  '/characters',
  '/creation/identity',
  '/creation/description',
  '/creation/step',
] as const;
