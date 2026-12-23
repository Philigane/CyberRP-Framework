# CyberRP SDK

[Français](#français) · [English](#english)

## Français

Le paquet `@cyberrp/sdk` permet à une ressource CyberMP d’utiliser le framework : personnages, inventaire, argent, emplois, véhicules, portes, menus et notifications. Les types complets et commentés sont dans [`types.ts`](../libs/cyberrp-sdk/src/types.ts).

| Import | Usage |
| --- | --- |
| `@cyberrp/sdk/server` | API serveur |
| `@cyberrp/sdk/client` | API client |
| `@cyberrp/sdk/types` | Types seuls |
| `@cyberrp/sdk/i18n` | Outils de langue |

### Créer une ressource

Le plus simple est de partir de [`cyberrp-origins`](../resources/cyberrp-origins), qui contient un serveur, un client et une interface.

1. Créer `resources/ma-ressource/resource.toml` :

```toml
#:schema https://schemas.cyber.mp/resource/schema.json
version = "1.0.0"
server_script = ["./server/dist/index.js"]
client_script = ["./client/dist/index.js"]
use_game_natives = "true"
hotreload = true
```

2. Ajouter `"@cyberrp/sdk": "workspace:*"` aux dépendances de `server/package.json` et `client/package.json`, puis lancer `pnpm install` à la racine. Tout dossier sous `resources/` fait partie de l’espace de travail pnpm.
3. Compiler chaque partie en un seul fichier CommonJS avec toutes ses dépendances. Reprendre les fichiers `tsdown.config.ts` de `cyberrp-origins`.
4. Ajouter le nom du dossier après `cyberrp` dans `server.toml`.

### Modules du paquet

| Import | Contenu |
|---|---|
| `@cyberrp/sdk/server` | API serveur |
| `@cyberrp/sdk/client` | API client |
| `@cyberrp/sdk/types` | Types partagés |
| `@cyberrp/sdk/i18n` | Outils de traduction et codes de langue |
| `@cyberrp/sdk/errors` | `CyberRPUnavailable` (cœur absent), `CyberRPStaleHandle` (cœur rechargé, redemander l’API), `CyberRPVersionMismatch` (version majeure différente) |
| `@cyberrp/sdk/describe-error` | `describeError(err)` : texte lisible, la console du jeu affichant une erreur sous la forme `{ }` |
| `@cyberrp/sdk/loading-events` | Noms des événements de l’écran de chargement : `begin`, `update`, `end` |

### Attendre le cœur

`getCyberRP()` lève une erreur `CyberRPUnavailable` tant que le cœur n’a pas fini de démarrer. L’événement `cyberrp:started` indique que l’API est prête.

```ts
import { getCyberRP } from '@cyberrp/sdk/server';

const mp = (globalThis as any).mp;
let started = false;

function start() {
  if (started) return;
  let rp: ReturnType<typeof getCyberRP>;
  try {
    rp = getCyberRP();
  } catch (err) {
    if ((err as Error).name === 'CyberRPUnavailable') return; // attendre cyberrp:started
    throw err;
  }
  started = true;
  rp.on('playerLoaded', (player) => {
    rp.ui.notify(player, { text: { fr: `Bienvenue ${player.name}`, en: `Welcome ${player.name}` }, tone: 'success' });
  });
}

mp.events.on('cyberrp:started', start);
start();
```

Comparer `err.name` et non `instanceof` : le moteur de CyberMP reconstruit les erreurs. Les enregistrements (écouteurs, touches, objets utilisables, extensions…) sont rejoués si le cœur redémarre et retirés à l’arrêt de la ressource. Ne pas garder un objet `RPPlayer` au-delà d’un redémarrage du cœur : son usage lève `CyberRPStaleHandle`.

### Règles communes

- **Droits** : les appels `money`, `jobs`, `vehicles` et `doors` ne vérifient aucun droit. La ressource décide, par exemple avec `jobs.can`, `vehicles.hasAccess` ou `permissions.has`.
- **Résultats** : la plupart des écritures renvoient `{ ok: true }` ou `{ ok: false, reason }` au lieu de lever une erreur.
- **Textes** : un texte affiché est une chaîne ou un objet par langue, `{ fr: '…', en: '…' }`.
- **Identifiants** : `player.id` est l’identifiant de connexion, `player.character.id` celui du personnage.

### API serveur

| Module | Fonctions | Rôle |
| --- | --- | --- |
| `players` | `get`, `all`, `byCharacterId` | Joueurs dont le personnage est chargé |
| `permissions` | `group`, `has` | Groupe et permissions d’administration |
| `inventory` | `of`, `transfer`, `batch`, `seed`, `defineItem`, `registerUsable` | Inventaire, objets personnalisés et objets utilisables |
| `money` | `accounts`, `account`, `history`, `credit`, `debit`, `transfer`, `openPersonal`, `openCompany`, `close`, `setHolders`, `before` | Comptes, virements, refus ou frais sur les opérations d’un joueur |
| `jobs` | `orgs`, `org`, `memberships`, `onlineMembers`, `can`, `createOrg`, `closeOrg`, `join`, `setRank`, `setBoss`, `remove`, `setDuty`, `announce`, `announcements` | Entreprises, organisations libres et factions |
| `jobs.bills` | `issue`, `dueOf`, `dueOfOrg`, `ofOrg`, `pay`, `cancel` | Factures et amendes |
| `vehicles` | `get`, `ofCharacter`, `ofOrg`, `byEntity`, `lookup`, `responsible`, `hasAccess`, `give`, `transfer`, `remove` | Véhicules possédés |
| `vehicles` (accès) | `lock`, `unlock`, `grantStart`, `addCoOwner`, `removeCoOwner`, `coOwnerIdentity`, `issueChip`, `revokeChip`, `relock`, `chips` | Verrou, copropriétaires et puces |
| `vehicles` (lieu) | `spawn`, `store`, `impound`, `sendToRepair`, `release`, `repair`, `trunk` | Garage, fourrière, réparation et coffre. `repair` vérifie seulement la plaque : l’état du véhicule n’est pas conservé. |
| `doors` | `list`, `state`, `setState` | Portes attribuées |
| `needs` | `get`, `set`, `add` | Faim, soif et cyberpsychose |
| `death` | `isDown`, `revive`, `respawnAtHospital` | Inconscience et secours |
| `map` | `setPoint`, `removePoint` | Points de carte de la ressource |
| `eyeGlow` | `set`, `isOn` | Lueur des yeux |
| `ui` | `notify`, `menu.open`, `menu.close`, `input`, `confirm` | Notifications, menus et dialogues |
| `holophone` | `available`, `apps.register`, `numberOf`, `characterOf`, `notify`, `sendMessage`, `on` | Apps, notifications et messages du Holophone, une ressource à part, facultative. Sans elle, `available` vaut `false` |
| `keys` | `register` | Actions associées à une touche modifiable par le joueur |
| `callbacks` | `register`, `call` | Questions et réponses entre serveur et client |
| `extensions` | `register` | Données propres à une ressource, chargées et sauvegardées avec le personnage |
| `creation` | `registerStep` | Étape supplémentaire dans la création de personnage |
| `identity` | `registerProvider` | Autre méthode de connexion |
| `i18n` | `register`, `t`, `locales`, `defaultLocale`, `loadFiles`, `uiTexts` | Traductions |
| `db` | `query`, `execute`, `transaction` | Accès à MariaDB |
| `on` | — | Écoute d’un événement, renvoie la fonction de retrait |

#### Objet utilisable

```ts
rp.inventory.defineItem({
  id: 'ma-ressource:badge', category: 'misc', weight: 0.05, stackable: false, maxStack: 1,
  labels: { fr: 'Badge', en: 'Badge' },
});
rp.inventory.registerUsable('ma-ressource:badge', (player) => {
  rp.ui.notify(player, { text: { fr: 'Badge présenté', en: 'Badge shown' } });
});

const bag = rp.inventory.of(player);
if (bag.canCarry('ma-ressource:badge', 1)) bag.add('ma-ressource:badge', 1);
```

#### Paiement et virement

```ts
const [account] = rp.money.accounts(player.character.id);
if (account) {
  const paid = rp.money.debit(account.number, 250, 'Réparation');
  if (!paid.ok) rp.ui.notify(player, { text: `Refus : ${paid.reason}`, tone: 'error' });
}

// Frais de 5 sur chaque retrait fait par un joueur sur une machine.
rp.money.before('withdraw', () => ({ fee: 5 }));
```

`before` accepte `open`, `close`, `withdraw`, `deposit` et `transfer`. Renvoyer `{ refuse: 'raison' }` bloque l’opération. Les appels faits par le SDK ne déclenchent ni ces fonctions ni les frais.

#### Menu

```ts
const result = await rp.ui.menu.open(player, {
  title: 'Atelier',
  items: [
    { kind: 'choice', id: 'part', label: 'Pièce', value: 'engine',
      options: [{ value: 'engine', label: 'Moteur' }, { value: 'wheels', label: 'Roues' }] },
    { kind: 'number', id: 'count', label: 'Quantité', min: 1, max: 10, value: 1 },
    { kind: 'button', id: 'buy', label: 'Acheter' },
  ],
});
if ('item' in result && result.item === 'buy') console.log(result.values.part, result.values.count);
```

Les sortes d’éléments sont `button`, `submenu`, `toggle`, `choice`, `number` et `text`. Un menu contient 1 à 100 éléments et cinq niveaux au plus. Sans sélection, le résultat est `{ closed: 'player' | 'busy' | 'gone' }`.

#### Données propres à une ressource

```ts
await rp.extensions.register({
  name: 'reputation',
  migrations: [{ version: 1, name: 'init', sql:
    'CREATE TABLE reputation (character_id INT PRIMARY KEY, score INT NOT NULL DEFAULT 0)' }],
  load: async (id, db) => {
    const [row] = await db.query<{ score: number }>('SELECT score FROM reputation WHERE character_id = ?', [id]);
    return { score: row?.score ?? 0 };
  },
  save: async (id, data: { score: number }, db) => {
    await db.execute('REPLACE INTO reputation (character_id, score) VALUES (?, ?)', [id, data.score]);
  },
});
```

Les données sont ensuite dans `player.ext.reputation`. La sauvegarde a lieu à l’intervalle `autosaveMinutes`, à la déconnexion et sur `player.save()`. Elle n’est **pas garantie** à l’arrêt d’une ressource : écrire tout de suite en base ce qui a de la valeur.

### Événements serveur

| Événement | Contenu |
| --- | --- |
| `playerLoaded`, `characterSaving` | Le joueur |
| `playerDropped` | `{ playerId, accountId, characterId }` |
| `characterDeleted` | `{ accountId, characterId }` |
| `inventory:changed` | `{ player, source }` |
| `inventory:item:added`, `inventory:item:removed` | `{ player, item, delta, total, entryId?, source }` |
| `inventory:item:used` | `{ player, item, entryId, source }` |
| `needs:changed` | `{ characterId, hunger, thirst, cyberpsychosis }`, hors baisse périodique |
| `down` | `{ characterId, endsAt }`, échéance en millisecondes Unix |
| `death` | `{ characterId, reason }` : `timeout`, `abandon` ou `revived` |
| `playerRespawned` | `{ playerId, characterId }` |
| `door` | `{ hash, state, by }`, `by` vaut `null` pour une action admin ou SDK |
| `jobMemberChanged`, `jobDutyChanged` | `{ orgId, characterId }`, plus `onDuty` pour le second |
| `jobPaid`, `jobPayMissed` | `{ characterId, orgId, amount }` |
| `billIssued`, `billSettled` | `{ bill }` |
| `jobAnnounced` | `{ announcement }` |
| `vehicleLocationChanged`, `vehicleLockChanged`, `vehicleOwnerChanged`, `vehicleCoOwnerAdded`, `vehicleChipIssued`, `vehicleDestroyed`, `vehicleDriverChanged` | `{ vehicle }` |

### API client

Appeler `getCyberRP()` au chargement du script, pas dans un rappel tardif.

| Module | Rôle |
| --- | --- |
| `player` | Personnage local, ou `undefined` avant son chargement |
| `ui.notify`, `ui.help.show/hide`, `ui.menu.open`, `ui.input`, `ui.confirm` | Interface dessinée par le cœur. `menu.open` prend `onSelect`, `onChange` et `onClose`, puis renvoie `update` et `close`. |
| `keys.register`, `keys.keyOf` | Action sur une touche modifiable dans l’écran Raccourcis |
| `callbacks.register`, `callbacks.call` | Questions et réponses avec le serveur |
| `loading.begin` | Écran de chargement, renvoie `update` et `end` |
| `eyeGlow.set`, `eyeGlow.isOn` | Lueur des yeux du joueur local. `set(on, sub)` demande la couleur `<ressource>:<sub>` de `eyeGlow.colors` |
| `firstPerson.set` | Première personne tant qu’un écran est devant les yeux de V, F4 est bloquée ; la troisième personne revient ensuite |
| `crouchBlock.set` | V ne s’accroupit pas tant qu’un écran laisse les commandes au jeu avec CTRL |
| `on` | `playerLoaded`, `playerDropped`, `holoMap`, `interaction`, `eyeGlow`, `down` (V à terre ou relevé) |

```ts
import { getCyberRP } from '@cyberrp/sdk/client';

const rp = getCyberRP();
rp.keys.register({
  id: 'hello', category: 'general', defaultKey: 'IK_J',
  label: { fr: 'Saluer', en: 'Say hello' },
  onPress: () => rp.ui.notify({ text: { fr: 'Bonjour !', en: 'Hello!' } }),
});
rp.on('interaction', ({ kind, started }) => console.log(kind, started));
```

`interaction` concerne uniquement le joueur local. `kind` vaut `bench`, `couch`, `rail`, `wall`, `smoke` ou `consume`. Chaque action émet `started: true` puis `started: false`.

## English

The `@cyberrp/sdk` package lets a CyberMP resource use the framework: characters, inventory, money, jobs, vehicles, doors, menus and notifications. The full commented types are in [`types.ts`](../libs/cyberrp-sdk/src/types.ts).

| Import | Use |
| --- | --- |
| `@cyberrp/sdk/server` | Server API |
| `@cyberrp/sdk/client` | Client API |
| `@cyberrp/sdk/types` | Types only |
| `@cyberrp/sdk/i18n` | Language helpers |

### Create a resource

The easiest start is [`cyberrp-origins`](../resources/cyberrp-origins), which has a server, a client and a user interface.

1. Create `resources/my-resource/resource.toml`:

```toml
#:schema https://schemas.cyber.mp/resource/schema.json
version = "1.0.0"
server_script = ["./server/dist/index.js"]
client_script = ["./client/dist/index.js"]
use_game_natives = "true"
hotreload = true
```

2. Add `"@cyberrp/sdk": "workspace:*"` to the dependencies of `server/package.json` and `client/package.json`, then run `pnpm install` at the root. Every folder under `resources/` is part of the pnpm workspace.
3. Build each part into a single CommonJS file with all its dependencies. Reuse the `tsdown.config.ts` files of `cyberrp-origins`.
4. Add the folder name after `cyberrp` in `server.toml`.

### Package modules

| Import | Content |
|---|---|
| `@cyberrp/sdk/server` | Server API |
| `@cyberrp/sdk/client` | Client API |
| `@cyberrp/sdk/types` | Shared types |
| `@cyberrp/sdk/i18n` | Translation helpers and language codes |
| `@cyberrp/sdk/errors` | `CyberRPUnavailable` (core missing), `CyberRPStaleHandle` (core reloaded, ask for the API again), `CyberRPVersionMismatch` (different major version) |
| `@cyberrp/sdk/describe-error` | `describeError(err)`: readable text, since the game console prints an error as `{ }` |
| `@cyberrp/sdk/loading-events` | Names of the loading screen events: `begin`, `update`, `end` |

### Wait for the core

`getCyberRP()` throws `CyberRPUnavailable` until the core has finished starting. The `cyberrp:started` event says the API is ready.

```ts
import { getCyberRP } from '@cyberrp/sdk/server';

const mp = (globalThis as any).mp;
let started = false;

function start() {
  if (started) return;
  let rp: ReturnType<typeof getCyberRP>;
  try {
    rp = getCyberRP();
  } catch (err) {
    if ((err as Error).name === 'CyberRPUnavailable') return; // wait for cyberrp:started
    throw err;
  }
  started = true;
  rp.on('playerLoaded', (player) => {
    rp.ui.notify(player, { text: { fr: `Bienvenue ${player.name}`, en: `Welcome ${player.name}` }, tone: 'success' });
  });
}

mp.events.on('cyberrp:started', start);
start();
```

Compare `err.name`, not `instanceof`: the CyberMP runtime rebuilds errors. Registrations (listeners, keys, usable items, extensions…) are replayed if the core restarts, and removed when the resource stops. Do not keep an `RPPlayer` object across a core restart: using it throws `CyberRPStaleHandle`.

### Common rules

- **Rights**: `money`, `jobs`, `vehicles` and `doors` calls check no right. The resource decides, for example with `jobs.can`, `vehicles.hasAccess` or `permissions.has`.
- **Results**: most writes return `{ ok: true }` or `{ ok: false, reason }` instead of throwing.
- **Texts**: a displayed text is a string or an object per language, `{ fr: '…', en: '…' }`.
- **Ids**: `player.id` is the connection id, `player.character.id` is the character id.

### Server API

| Module | Functions | Purpose |
| --- | --- | --- |
| `players` | `get`, `all`, `byCharacterId` | Players whose character is loaded |
| `permissions` | `group`, `has` | Administration group and permissions |
| `inventory` | `of`, `transfer`, `batch`, `seed`, `defineItem`, `registerUsable` | Inventory, custom items and usable items |
| `money` | `accounts`, `account`, `history`, `credit`, `debit`, `transfer`, `openPersonal`, `openCompany`, `close`, `setHolders`, `before` | Accounts, transfers, refusals or fees on player operations |
| `jobs` | `orgs`, `org`, `memberships`, `onlineMembers`, `can`, `createOrg`, `closeOrg`, `join`, `setRank`, `setBoss`, `remove`, `setDuty`, `announce`, `announcements` | Companies, free organisations and factions |
| `jobs.bills` | `issue`, `dueOf`, `dueOfOrg`, `ofOrg`, `pay`, `cancel` | Invoices and fines |
| `vehicles` | `get`, `ofCharacter`, `ofOrg`, `byEntity`, `lookup`, `responsible`, `hasAccess`, `give`, `transfer`, `remove` | Owned vehicles |
| `vehicles` (access) | `lock`, `unlock`, `grantStart`, `addCoOwner`, `removeCoOwner`, `coOwnerIdentity`, `issueChip`, `revokeChip`, `relock`, `chips` | Lock, co-owners and chips |
| `vehicles` (place) | `spawn`, `store`, `impound`, `sendToRepair`, `release`, `repair`, `trunk` | Garage, impound, repair and trunk. `repair` only checks the plate: vehicle health is not kept. |
| `doors` | `list`, `state`, `setState` | Assigned doors |
| `needs` | `get`, `set`, `add` | Hunger, thirst and cyberpsychosis |
| `death` | `isDown`, `revive`, `respawnAtHospital` | Unconsciousness and rescue |
| `map` | `setPoint`, `removePoint` | Map points of the resource |
| `eyeGlow` | `set`, `isOn` | Eye glow |
| `ui` | `notify`, `menu.open`, `menu.close`, `input`, `confirm` | Notifications, menus and dialogs |
| `holophone` | `available`, `apps.register`, `numberOf`, `characterOf`, `notify`, `sendMessage`, `on` | Apps, notifications and messages of the Holophone, a separate, optional resource. Without it, `available` is `false` |
| `keys` | `register` | Actions on a key the player can change |
| `callbacks` | `register`, `call` | Questions and answers between server and client |
| `extensions` | `register` | Data of a resource, loaded and saved with the character |
| `creation` | `registerStep` | Extra step in the character creation |
| `identity` | `registerProvider` | Another login method |
| `i18n` | `register`, `t`, `locales`, `defaultLocale`, `loadFiles`, `uiTexts` | Translations |
| `db` | `query`, `execute`, `transaction` | MariaDB access |
| `on` | — | Listens to an event, returns the function that removes the listener |

#### Usable item

```ts
rp.inventory.defineItem({
  id: 'my-resource:badge', category: 'misc', weight: 0.05, stackable: false, maxStack: 1,
  labels: { fr: 'Badge', en: 'Badge' },
});
rp.inventory.registerUsable('my-resource:badge', (player) => {
  rp.ui.notify(player, { text: { fr: 'Badge présenté', en: 'Badge shown' } });
});

const bag = rp.inventory.of(player);
if (bag.canCarry('my-resource:badge', 1)) bag.add('my-resource:badge', 1);
```

#### Payment and fees

```ts
const [account] = rp.money.accounts(player.character.id);
if (account) {
  const paid = rp.money.debit(account.number, 250, 'Repair');
  if (!paid.ok) rp.ui.notify(player, { text: `Refused: ${paid.reason}`, tone: 'error' });
}

// A fee of 5 on each withdrawal a player makes on a machine.
rp.money.before('withdraw', () => ({ fee: 5 }));
```

`before` accepts `open`, `close`, `withdraw`, `deposit` and `transfer`. Returning `{ refuse: 'reason' }` blocks the operation. Calls made through the SDK trigger neither these functions nor the fees.

#### Menu

```ts
const result = await rp.ui.menu.open(player, {
  title: 'Workshop',
  items: [
    { kind: 'choice', id: 'part', label: 'Part', value: 'engine',
      options: [{ value: 'engine', label: 'Engine' }, { value: 'wheels', label: 'Wheels' }] },
    { kind: 'number', id: 'count', label: 'Quantity', min: 1, max: 10, value: 1 },
    { kind: 'button', id: 'buy', label: 'Buy' },
  ],
});
if ('item' in result && result.item === 'buy') console.log(result.values.part, result.values.count);
```

Item kinds are `button`, `submenu`, `toggle`, `choice`, `number` and `text`. A menu has 1 to 100 items and five levels at most. Without a selection, the result is `{ closed: 'player' | 'busy' | 'gone' }`.

#### Data of a resource

```ts
await rp.extensions.register({
  name: 'reputation',
  migrations: [{ version: 1, name: 'init', sql:
    'CREATE TABLE reputation (character_id INT PRIMARY KEY, score INT NOT NULL DEFAULT 0)' }],
  load: async (id, db) => {
    const [row] = await db.query<{ score: number }>('SELECT score FROM reputation WHERE character_id = ?', [id]);
    return { score: row?.score ?? 0 };
  },
  save: async (id, data: { score: number }, db) => {
    await db.execute('REPLACE INTO reputation (character_id, score) VALUES (?, ?)', [id, data.score]);
  },
});
```

The data is then in `player.ext.reputation`. It is saved every `autosaveMinutes`, on disconnect and on `player.save()`. Saving is **not guaranteed** when a resource stops: write anything of value to the database right away.

### Server events

| Event | Content |
| --- | --- |
| `playerLoaded`, `characterSaving` | The player |
| `playerDropped` | `{ playerId, accountId, characterId }` |
| `characterDeleted` | `{ accountId, characterId }` |
| `inventory:changed` | `{ player, source }` |
| `inventory:item:added`, `inventory:item:removed` | `{ player, item, delta, total, entryId?, source }` |
| `inventory:item:used` | `{ player, item, entryId, source }` |
| `needs:changed` | `{ characterId, hunger, thirst, cyberpsychosis }`, except the periodic decrease |
| `down` | `{ characterId, endsAt }`, deadline in Unix milliseconds |
| `death` | `{ characterId, reason }`: `timeout`, `abandon` or `revived` |
| `playerRespawned` | `{ playerId, characterId }` |
| `door` | `{ hash, state, by }`, `by` is `null` for an admin or SDK action |
| `jobMemberChanged`, `jobDutyChanged` | `{ orgId, characterId }`, plus `onDuty` for the second |
| `jobPaid`, `jobPayMissed` | `{ characterId, orgId, amount }` |
| `billIssued`, `billSettled` | `{ bill }` |
| `jobAnnounced` | `{ announcement }` |
| `vehicleLocationChanged`, `vehicleLockChanged`, `vehicleOwnerChanged`, `vehicleCoOwnerAdded`, `vehicleChipIssued`, `vehicleDestroyed`, `vehicleDriverChanged` | `{ vehicle }` |

### Client API

Call `getCyberRP()` when the script loads, not in a later callback.

| Module | Purpose |
| --- | --- |
| `player` | Local character, or `undefined` before it is loaded |
| `ui.notify`, `ui.help.show/hide`, `ui.menu.open`, `ui.input`, `ui.confirm` | Interface drawn by the core. `menu.open` takes `onSelect`, `onChange` and `onClose`, then returns `update` and `close`. |
| `keys.register`, `keys.keyOf` | Action on a key the player can change in the Shortcuts screen |
| `callbacks.register`, `callbacks.call` | Questions and answers with the server |
| `loading.begin` | Loading screen, returns `update` and `end` |
| `eyeGlow.set`, `eyeGlow.isOn` | Eye glow of the local player. `set(on, sub)` asks for the colour `<resource>:<sub>` of `eyeGlow.colors` |
| `firstPerson.set` | First person while a screen is in front of V’s eyes, F4 is blocked; third person comes back after |
| `crouchBlock.set` | V does not crouch while a screen hands the input to the game with CTRL |
| `on` | `playerLoaded`, `playerDropped`, `holoMap`, `interaction`, `eyeGlow`, `down` (V down or back up) |

```ts
import { getCyberRP } from '@cyberrp/sdk/client';

const rp = getCyberRP();
rp.keys.register({
  id: 'hello', category: 'general', defaultKey: 'IK_J',
  label: { fr: 'Saluer', en: 'Say hello' },
  onPress: () => rp.ui.notify({ text: { fr: 'Bonjour !', en: 'Hello!' } }),
});
rp.on('interaction', ({ kind, started }) => console.log(kind, started));
```

`interaction` is about the local player only. `kind` is `bench`, `couch`, `rail`, `wall`, `smoke` or `consume`. Each action emits `started: true`, then `started: false`.
