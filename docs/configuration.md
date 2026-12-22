# Configuration

**[Français](#français) · [English](#english)**

---

## Français

Cinq fichiers règlent un serveur CyberRP :

| Fichier | Rôle |
|---|---|
| `.env` | Base de données et secrets. Copié depuis `.env.example`, jamais publié. |
| `server.toml` | Serveur CyberMP : ports, nombre de joueurs, ressources chargées, options du jeu. |
| `resources/cyberrp/cyberrp.config.json` | Règles du framework. |
| `resources/cyberrp-origins/cyberrp-origins.config.json` | Origines proposées à la création d’un personnage. |
| `resources/cyberrp-appearance/cyberrp-appearance.config.json` | Éditeur d’apparence et garde-robe. |

Redémarrer le serveur après chaque changement.

Dans `cyberrp.config.json`, chaque clé est facultative : une clé absente prend la valeur par défaut des tableaux. Une clé inconnue ou une valeur hors limites empêche le démarrage, et le journal donne la liste des problèmes. Cela évite qu’une faute de frappe passe inaperçue.

### `.env`

| Variable | Exemple | Rôle |
|---|---|---|
| `CYBERRP_DB_HOST` | `cyberrp-db` | Hôte MariaDB. `cyberrp-db` est le service Docker ; `127.0.0.1` pour un serveur lancé hors Docker. |
| `CYBERRP_DB_PORT` | `3306` | Port de la base vu par le serveur. |
| `CYBERRP_DB_NAME` | `cyberrp` | Nom de la base. |
| `CYBERRP_DB_USER` | `cyberrp` | Utilisateur. |
| `CYBERRP_DB_PASSWORD` | à changer | Mot de passe de l’utilisateur. |
| `CYBERRP_DB_ROOT_PASSWORD` | à changer | Mot de passe administrateur, utilisé par le conteneur MariaDB seulement. |
| `CYBERRP_DB_PUBLISH_PORT` | `3307` | Port ouvert sur la machine locale en développement. |

Au démarrage, le serveur essaie six fois de joindre la base, à deux secondes d’intervalle, puis s’arrête avec l’erreur.

### `server.toml`

| Clé | Valeur livrée | Rôle |
|---|---|---|
| `tcp_host`, `udp_host` | `0.0.0.0:2077` | Adresse et port d’écoute. |
| `max_players` | `2048` | Nombre maximal de joueurs. |
| `disable_voice` | `false` | Coupe la voix de CyberMP. |
| `resources` | `hotreload`, `cyberrp`, `cyberrp-origins`, `cyberrp-appearance`, `cyberrp-itp` | Ressources chargées, dans cet ordre. Ajouter les vôtres à la fin. |
| `ep2_dlc_enabled` | `false` | Contenu de Phantom Liberty. |
| `cef_debug` | `false` | Débogage du navigateur intégré. |

Les sections `[core]` et `[core.overrides]` coupent des mécaniques solo (quêtes, tourelles, distributeurs, saut dans le temps…). Leur schéma est publié par CyberMP : `https://schemas.cyber.mp/server/schema.json`. CyberRP est testé avec les valeurs livrées.

### `cyberrp.config.json`

#### Comptes et personnages

| Clé | Défaut | Rôle |
|---|---|---|
| `identityProvider` | `"local"` | `local` : comptes par nom et mot de passe. `dev` : connexion simplifiée, refusée en production. Une ressource peut fournir la sienne (voir [SDK](sdk.md)). |
| `maxCharacters` | `1` | Personnages par compte, de 1 à 10. |
| `allowCharacterDeletion` | `true` | Autorise un joueur à supprimer son personnage. |
| `autosaveMinutes` | `5` | Intervalle de sauvegarde, de 1 à 60. |
| `creationDraftSaveSeconds` | `15` | Sauvegarde du brouillon de création, de 5 à 300. |
| `creationDraftTtlDays` | `30` | Durée de vie d’un brouillon, de 1 à 365. |
| `defaultSpawn` | `-1430.92, 1262.34, 23.07` | Point d’apparition `{ x, y, z, yaw }`. |
| `unstuckSpawn` | `null` | Destination de la commande de déblocage. `null` : `defaultSpawn`. |
| `unstuckByOrigin` | `{}` | Destination par origine, par exemple `{ "nomad": { "x": 0, "y": 0, "z": 0, "yaw": 0 } }`. |

#### Langues

| Clé | Défaut | Rôle |
|---|---|---|
| `locales` | `["fr", "en"]` | Langues proposées. Chacune demande un fichier `locales/<code>.json`. |
| `defaultLocale` | `"fr"` | Langue par défaut ; elle doit figurer dans `locales`. |
| `nativeLanguage.enabled` | `true` | La langue du jeu suit celle choisie par le joueur. |
| `nativeLanguage.map` | `{}` | Impose une langue du jeu pour un code, par exemple `{ "es": "es-mx" }`. |

La marche à suivre pour ajouter une langue est dans le [README du framework](../resources/cyberrp/README.md#langues).

#### Affichage

| Clé | Défaut | Rôle |
|---|---|---|
| `hud.minimap` | `true` | Affiche la minicarte. |
| `allowThirdPerson` | `true` | Autorise la troisième personne. |
| `notifications.max` | `5` | Notifications visibles en même temps, de 1 à 5. |
| `notifications.defaultSeconds` | `5` | Durée d’une notification, de 1 à 30. |
| `eyeGlow.intensity` | `0.1` | Intensité des yeux lumineux, de 0 à 1. |
| `eyeGlow.defaultColor` | `"cyan"` | Couleur par défaut. |
| `eyeGlow.colors` | `{ "cyberrp:map": "cyan" }` | Couleur par action. Couleurs : `red`, `orange`, `gold`, `yellow`, `green`, `aqua`, `cyan`, `blue`, `purple`, `pink`, `magenta`, `white`. |
| `holoMap.hiddenKinds` | `[]` | Sortes de points masquées à tous. Filtre visuel, pas une protection des coordonnées. |
| `holoMap.keepVehicleCamera` | `false` | Garde la caméra du véhicule quand la carte s’ouvre. |

Sortes de points : `player`, `atm`, `counter`, `shop`, `garage`, `medical`, `police`, `bar`, `custom`, `other`, `travel`, `home`, `contract`, `quest`, `poi`, `vehicle`, `service`, `danger`, `interaction`, `loot`.

#### Touches

| Clé | Défaut | Rôle |
|---|---|---|
| `keys.defaults` | `{}` | Touche par défaut d’une action, par exemple `{ "cyberrp:admin.menu": "IK_F2" }`. `null` : aucune touche. |
| `keys.maxQuickEmotes` | `10` | Raccourcis d’emotes par joueur, de 0 à 10. |

Le joueur garde le dernier mot : il change ses touches dans l’écran **F9**. Actions du framework :

| Action | Touche | Usage |
|---|---|---|
| `cyberrp:jobs.interact` | F | Utiliser un point de service |
| `cyberrp:jobs.panel` | F5 | Écran des emplois |
| `cyberrp:emotes.menu` | F6 | Menu d’animations |
| `cyberrp:emotes.stop` | H | Arrêter, s’asseoir, s’appuyer, se lever |
| `cyberrp:camera.third` | F4 | Troisième personne |
| `cyberrp:camera.variant` | F10 | Variante de caméra |
| `cyberrp:voice.range` | F11 | Portée de la voix |
| `cyberrp:vehicles.lock` | L | Verrouiller un véhicule |
| `cyberrp:vehicles.trunk` | K | Coffre |
| `cyberrp:doors.toggle` | L | Ouvrir ou fermer une porte |
| `cyberrp:death.abandon` | E (maintenir) | Abandonner et aller à l’hôpital |
| `cyberrp:keys.open` | F9 | Écran des touches |
| `cyberrp:admin.menu` | F7 | Menu d’administration |
| `cyberrp:ui.showcase` | F12 | Démonstration de l’interface (administrateurs) |

#### Voix

`voiceRangeMeters` : `{ "whisper": 3, "normal": 10, "shout": 25, "yell": 40 }`, chaque valeur entre 0,5 et 200 mètres. Le joueur choisit sa portée et un cercle la montre. CyberMP n’a pas encore de voix de proximité : ce réglage n’a donc pas d’effet sur le son.

#### Besoins et santé

| Clé | Défaut | Rôle |
|---|---|---|
| `needs.enabled` | `true` | Active la faim, la soif et la cyberpsychose. |
| `needs.hud` | `true` | Affiche les jauges. |
| `needs.tickSeconds` | `10` | Intervalle de calcul. |
| `needs.hungerHours`, `needs.thirstHours` | `3`, `2` | Temps de jeu pour vider la jauge. |
| `needs.eatRestore`, `needs.drinkRestore` | `30`, `30` | Points rendus par un aliment ou une boisson. |
| `needs.starveDamage` | `0.01` | Part de santé perdue à chaque calcul, par jauge vide, de 0 à 1. |
| `needs.wakeValue` | `50` | Valeur minimale des jauges au réveil. |
| `needs.showBelow` | `30` | Une jauge apparaît sous cette valeur. |
| `needs.psychosisShowFrom` | `25` | La cyberpsychose apparaît à partir de cette valeur. |
| `needs.items` | `{}` | Effet propre à un objet, de -100 à 100 : `{ "Items.Alcohol1": { "thirst": -20 } }`. |
| `health.regeneration` | `false` | Régénération naturelle de la santé. |

#### Mort et secours

| Clé | Défaut | Rôle |
|---|---|---|
| `death.timeoutSeconds` | `300` | Temps d’attente des secours avant l’hôpital. |
| `death.abandonKey` | `"IK_E"` | Touche pour abandonner. |
| `death.abandonHoldSeconds` | `3` | Durée d’appui. |
| `death.wakeHealth` | `0.25` | Part de santé au réveil, au-dessus de 0 et jusqu’à 1. |
| `death.hospital` | absent | Lieu de réveil `{ x, y, z, yaw }`. Sans lui : `unstuckByOrigin`, puis `unstuckSpawn`, puis `defaultSpawn`. |
| `fallRescue.enabled` | `true` | Ramène un joueur passé sous la carte. |
| `fallRescue.minZ` | `-150` | Altitude sous laquelle il est secouru. |
| `fallRescue.fallSeconds` | `10` | Durée de chute continue qui déclenche le secours. |
| `fallRescue.minDropPerSecond` | `5` | Vitesse de chute minimale, en mètres par seconde. |

#### Portes et interactions

| Clé | Défaut | Rôle |
|---|---|---|
| `doors.toggleKey` | `"IK_L"` | Touche d’une porte attribuée. |
| `doors.range` | `2.5` | Portée en mètres. |
| `doors.refreshSeconds` | `2` | Intervalle de rappel de l’état des portes. |
| `doors.refreshRadius` | `60` | Rayon de ce rappel. |
| `interactions.places` | `true` | S’asseoir et s’appuyer sur le décor. |
| `interactions.cigarette` | `true` | Fumer une cigarette de l’inventaire. |
| `interactions.consumables` | `true` | Animations pour manger et boire. |
| `interactions.cigaretteSeconds` | `180` | Durée d’une cigarette, 86400 au plus. |
| `interactions.reach` | `1.35` | Portée de l’invite, en mètres. Les murs restent limités à 0,80 m. |

#### Inventaire

| Clé (sous `inventory`) | Défaut | Rôle |
|---|---|---|
| `maxWeight` | `60` | Poids porté au maximum. |
| `defaultItemWeight` | `0.5` | Poids d’un objet sans poids propre. |
| `moneyWeightPerUnit` | `0.0001` | Poids d’un eddie en liquide. |
| `giveDistance` | `3` | Distance pour donner à un joueur. |
| `groundPickupDistance` | `2` | Distance de ramassage. |
| `groundTtlMinutes` | `30` | Durée de vie d’un sac au sol. |
| `groundBagRadius` | `100` | Distance d’affichage des sacs. |
| `spawnGuardSeconds` | `20` | Délai après l’apparition pendant lequel les ajouts du jeu sont ignorés. Le client utilise toujours 20 secondes : ne pas changer cette valeur. |
| `worldPickup.enabled` | `true` | Ramasser les objets du décor. |
| `worldPickup.weaponQuality`, `worldPickup.weaponParts` | `"default"` | `default` : le serveur décide. `client` : il accepte ce que le jeu du joueur annonce. |
| `mirrorCaps.ammo`, `mirrorCaps.consumable` | `120`, `3` | Quantités maximales recopiées dans l’inventaire du jeu. |
| `lootLimits.perMinute`, `lootLimits.perItemPerMinute` | `30`, `10` | Limites de ramassage par joueur. |
| `starterKit` | `[]` | Objets donnés à chaque nouveau personnage. |
| `writeRetries` | `3` | Nouvelles tentatives d’écriture en base. |

Un élément de `starterKit` : `{ "item": "Items.…", "quantity": 1 }`, avec en option `quality`, `parts` (`[{ "slot", "item" }]`), `metadata` et `worn`.

#### Argent

| Clé (sous `money`) | Défaut | Rôle |
|---|---|---|
| `startingBalance` | `0` | Solde du premier compte. |
| `feeAccount` | `null` | Compte qui reçoit les frais, au format `MB-0000-0000`. |
| `useRange` | `2` | Distance d’usage d’un distributeur ou d’un guichet. |
| `idleSeconds` | `60` | Fermeture de l’écran après inactivité. |
| `withdrawScan` | `true` | Un scan du visage vérifie que la personne au guichet est titulaire du compte. |
| `scanMs` | `2000` | Durée du scan. |
| `feedRadius` | `60` | Distance d’envoi des affichages de distributeur. |

#### Emplois et organisations

| Clé (sous `jobs`) | Défaut | Rôle |
|---|---|---|
| `maxJobs` | `1` | Emplois par personnage. |
| `maxFactions` | `1` | Factions par personnage. |
| `salaryRates` | `[100, 50, 25]` | Part du salaire, en %, du premier, deuxième et troisième emploi. |
| `payIntervalMinutes` | `30` | Intervalle de paie. |
| `salaryMax` | `5000` | Salaire maximal qu’un responsable peut fixer. |
| `billMax` | `100000` | Montant maximal d’une facture ou d’une amende. |
| `interactRange` | `3` | Distance d’usage d’un point de service. |
| `proposalSeconds` | `30` | Durée de validité d’une proposition. |

#### Véhicules

| Clé (sous `vehicles`) | Défaut | Rôle |
|---|---|---|
| `lockKey`, `trunkKey` | `"IK_L"`, `"IK_K"` | Touches de verrouillage et de coffre. |
| `lockRange`, `trunkRange`, `storeRange` | `5`, `6`, `15` | Distances pour verrouiller, ouvrir le coffre, ranger au garage. |
| `trunkCapacity` | `sport` 20, `street` 40, `offroad` 60, `bikes` 8, `utility` 80, `service` 40, `default` 30 | Poids du coffre par catégorie. |
| `chipFee`, `relockFee` | `100`, `500` | Prix d’une puce d’accès et du changement de serrure. |
| `storeFee`, `retrieveFee` | `0`, `0` | Prix pour ranger et sortir un véhicule. |
| `orgAutoChip` | `true` | Les membres d’une organisation reçoivent la puce de conduite de ses véhicules. |
| `positionSaveSeconds` | `60` | Intervalle de sauvegarde des positions. |

### `cyberrp-origins.config.json`

Un tableau `origins`. Chaque origine a un `id` unique (minuscules, chiffres et `_`), un `name` et une `description` par langue, et en option :

- `logo` : image de l’origine ;
- `spawn` : `{ name, x, y, z, yaw }` ;
- `starter` : `money`, `items` (32 au plus) et `vehicles` (16 au plus).

```json
{
  "origins": [
    {
      "id": "nomad",
      "name": { "fr": "Nomade", "en": "Nomad" },
      "description": { "fr": "…", "en": "…" },
      "starter": {
        "money": 500,
        "items": [
          { "record": "Items.FirstAidWhiffV0", "name": { "fr": "MaxDoc", "en": "MaxDoc" }, "quantity": 2 }
        ],
        "vehicles": [
          {
            "record": "v_sport1_rayfield_caliburn_player",
            "name": { "fr": "Rayfield Caliburn", "en": "Rayfield Caliburn" },
            "appearance": "rayfield_caliburn__basic_player_01"
          }
        ]
      }
    }
  ]
}
```

### `cyberrp-appearance.config.json`

| Clé | Rôle |
|---|---|
| `allGarments` | `true` : toute la garde-robe du jeu. `false` : seulement les tenues de `outfits`. |
| `options` | Réglages de l’éditeur : `category` (`head`, `body`, `arms`), `slot`, `name`, `group`, `label` par langue, `sex` facultatif. |
| `rules` | Valeurs réservées (`reserved`) ou interdites (`forbidden`) à des origines. |
| `defaults` | Apparence de départ, pour `male` et `female`. |
| `outfits` | Vêtements proposés par origine, ou pour toutes avec `default`. |
| `defaultOutfit` | Tenue de départ par origine ; chaque pièce doit figurer dans `outfits`. |
| `outfitLocation` | Lieu de l’essayage `{ x, y, z, yaw }`, facultatif. |

Groupes de `options` : `face`, `skin`, `eyes`, `eyebrows`, `hair`, `facial_hair`, `makeup`, `nails`, `scars`, `tattoos`, `implants`, `body`.

Exemple réduit. Une règle prend soit `reserved`, soit `forbidden` ; sans `values`, elle vaut pour tout le réglage. `area` vaut `head`, `face`, `outer_chest`, `inner_chest`, `legs`, `feet`, `outfit`.

```json
{
  "allGarments": false,
  "options": [
    { "category": "head", "slot": 1, "name": "skin_color", "group": "skin", "label": { "fr": "Teint", "en": "Skin tone" } }
  ],
  "rules": [
    { "category": "head", "slot": 1, "values": [3, 4], "reserved": ["nomad"] }
  ],
  "defaults": {
    "male": [{ "category": "head", "slot": 1, "index": 10 }],
    "female": []
  },
  "outfits": {
    "default": [{ "record": "Items.Q000_Corpo_FormalJacket", "area": "outer_chest" }]
  },
  "defaultOutfit": {
    "corpo": ["Items.Q000_Corpo_FormalJacket"]
  }
}
```

### Administrateurs

Le premier administrateur se nomme depuis la **console du serveur**. Les suivants aussi :

```text
rpgroup <id du compte CyberRP> <user|admin|superadmin>
```

`user` n’a aucune permission ; `admin` et `superadmin` les ont toutes. Un `admin` ne peut pas agir sur un `superadmin`. Les commandes sont décrites dans le [README du framework](../resources/cyberrp/README.md#administration) ; ouvrir la console et trouver l’identifiant du compte, dans le [guide d’administration](admin-guide.md#nommer-le-premier-administrateur).

---

## English

Five files configure a CyberRP server:

| File | Purpose |
|---|---|
| `.env` | Database and secrets. Copied from `.env.example`, never published. |
| `server.toml` | CyberMP server: ports, player count, loaded resources, game options. |
| `resources/cyberrp/cyberrp.config.json` | Framework rules. |
| `resources/cyberrp-origins/cyberrp-origins.config.json` | Origins offered at character creation. |
| `resources/cyberrp-appearance/cyberrp-appearance.config.json` | Appearance editor and wardrobe. |

Restart the server after each change.

In `cyberrp.config.json` every key is optional: a missing key takes the default shown in the tables. An unknown key or an out-of-range value stops the startup, and the log lists the problems. This way a typo cannot go unnoticed.

### `.env`

| Variable | Example | Purpose |
|---|---|---|
| `CYBERRP_DB_HOST` | `cyberrp-db` | MariaDB host. `cyberrp-db` is the Docker service; use `127.0.0.1` for a server run outside Docker. |
| `CYBERRP_DB_PORT` | `3306` | Database port as seen by the server. |
| `CYBERRP_DB_NAME` | `cyberrp` | Database name. |
| `CYBERRP_DB_USER` | `cyberrp` | User. |
| `CYBERRP_DB_PASSWORD` | change it | User password. |
| `CYBERRP_DB_ROOT_PASSWORD` | change it | Administrator password, used by the MariaDB container only. |
| `CYBERRP_DB_PUBLISH_PORT` | `3307` | Port opened on the local machine in development. |

At startup the server tries to reach the database six times, two seconds apart, then stops with the error.

### `server.toml`

| Key | Shipped value | Purpose |
|---|---|---|
| `tcp_host`, `udp_host` | `0.0.0.0:2077` | Listening address and port. |
| `max_players` | `2048` | Maximum number of players. |
| `disable_voice` | `false` | Turns CyberMP voice off. |
| `resources` | `hotreload`, `cyberrp`, `cyberrp-origins`, `cyberrp-appearance`, `cyberrp-itp` | Loaded resources, in this order. Add yours at the end. |
| `ep2_dlc_enabled` | `false` | Phantom Liberty content. |
| `cef_debug` | `false` | Embedded browser debugging. |

The `[core]` and `[core.overrides]` sections turn off single-player mechanics (quests, turrets, vending machines, time skip…). CyberMP publishes their schema: `https://schemas.cyber.mp/server/schema.json`. CyberRP is tested with the shipped values.

### `cyberrp.config.json`

#### Accounts and characters

| Key | Default | Purpose |
|---|---|---|
| `identityProvider` | `"local"` | `local`: name and password accounts. `dev`: simplified login, refused in production. A resource can provide its own (see [SDK](sdk.md#english)). |
| `maxCharacters` | `1` | Characters per account, 1 to 10. |
| `allowCharacterDeletion` | `true` | Lets players delete their character. |
| `autosaveMinutes` | `5` | Save interval, 1 to 60. |
| `creationDraftSaveSeconds` | `15` | Creation draft save interval, 5 to 300. |
| `creationDraftTtlDays` | `30` | Draft lifetime, 1 to 365. |
| `defaultSpawn` | `-1430.92, 1262.34, 23.07` | Spawn point `{ x, y, z, yaw }`. |
| `unstuckSpawn` | `null` | Destination of the unstuck command. `null`: `defaultSpawn`. |
| `unstuckByOrigin` | `{}` | Destination per origin, for example `{ "nomad": { "x": 0, "y": 0, "z": 0, "yaw": 0 } }`. |

#### Languages

| Key | Default | Purpose |
|---|---|---|
| `locales` | `["fr", "en"]` | Offered languages. Each needs a `locales/<code>.json` file. |
| `defaultLocale` | `"fr"` | Default language; must be listed in `locales`. |
| `nativeLanguage.enabled` | `true` | The game language follows the player's choice. |
| `nativeLanguage.map` | `{}` | Forces a game language for a code, for example `{ "es": "es-mx" }`. |

The steps to add a language are in the [framework README](../resources/cyberrp/README.md#languages).

#### Display

| Key | Default | Purpose |
|---|---|---|
| `hud.minimap` | `true` | Shows the minimap. |
| `allowThirdPerson` | `true` | Allows third person. |
| `notifications.max` | `5` | Notifications visible at once, 1 to 5. |
| `notifications.defaultSeconds` | `5` | Notification duration, 1 to 30. |
| `eyeGlow.intensity` | `0.1` | Glowing eyes intensity, 0 to 1. |
| `eyeGlow.defaultColor` | `"cyan"` | Default colour. |
| `eyeGlow.colors` | `{ "cyberrp:map": "cyan" }` | Colour per action. Colours: `red`, `orange`, `gold`, `yellow`, `green`, `aqua`, `cyan`, `blue`, `purple`, `pink`, `magenta`, `white`. |
| `holoMap.hiddenKinds` | `[]` | Point kinds hidden from everyone. A visual filter, not coordinate protection. |
| `holoMap.keepVehicleCamera` | `false` | Keeps the vehicle camera when the map opens. |

Point kinds: `player`, `atm`, `counter`, `shop`, `garage`, `medical`, `police`, `bar`, `custom`, `other`, `travel`, `home`, `contract`, `quest`, `poi`, `vehicle`, `service`, `danger`, `interaction`, `loot`.

#### Keys

| Key | Default | Purpose |
|---|---|---|
| `keys.defaults` | `{}` | Default key of an action, for example `{ "cyberrp:admin.menu": "IK_F2" }`. `null`: no key. |
| `keys.maxQuickEmotes` | `10` | Emote shortcuts per player, 0 to 10. |

Players have the last word: they change their keys in the **F9** screen. Framework actions:

| Action | Key | Use |
|---|---|---|
| `cyberrp:jobs.interact` | F | Use a service point |
| `cyberrp:jobs.panel` | F5 | Jobs screen |
| `cyberrp:emotes.menu` | F6 | Animation menu |
| `cyberrp:emotes.stop` | H | Stop, sit, lean, stand up |
| `cyberrp:camera.third` | F4 | Third person |
| `cyberrp:camera.variant` | F10 | Camera variant |
| `cyberrp:voice.range` | F11 | Voice range |
| `cyberrp:vehicles.lock` | L | Lock a vehicle |
| `cyberrp:vehicles.trunk` | K | Trunk |
| `cyberrp:doors.toggle` | L | Open or close a door |
| `cyberrp:death.abandon` | E (hold) | Give up and go to the hospital |
| `cyberrp:keys.open` | F9 | Keys screen |
| `cyberrp:admin.menu` | F7 | Administration menu |
| `cyberrp:ui.showcase` | F12 | Interface showcase (administrators) |

#### Voice

`voiceRangeMeters`: `{ "whisper": 3, "normal": 10, "shout": 25, "yell": 40 }`, each between 0.5 and 200 metres. Players choose their range and a circle shows it. CyberMP has no proximity voice yet, so this setting has no effect on sound.

#### Needs and health

| Key | Default | Purpose |
|---|---|---|
| `needs.enabled` | `true` | Enables hunger, thirst and cyberpsychosis. |
| `needs.hud` | `true` | Shows the gauges. |
| `needs.tickSeconds` | `10` | Update interval. |
| `needs.hungerHours`, `needs.thirstHours` | `3`, `2` | Play time to empty the gauge. |
| `needs.eatRestore`, `needs.drinkRestore` | `30`, `30` | Points restored by a food or a drink. |
| `needs.starveDamage` | `0.01` | Share of health lost per update for each empty gauge, 0 to 1. |
| `needs.wakeValue` | `50` | Minimum gauge value when waking up. |
| `needs.showBelow` | `30` | A gauge appears below this value. |
| `needs.psychosisShowFrom` | `25` | Cyberpsychosis appears from this value. |
| `needs.items` | `{}` | Effect of a given item, -100 to 100: `{ "Items.Alcohol1": { "thirst": -20 } }`. |
| `health.regeneration` | `false` | Natural health regeneration. |

#### Death and rescue

| Key | Default | Purpose |
|---|---|---|
| `death.timeoutSeconds` | `300` | Time to wait for help before the hospital. |
| `death.abandonKey` | `"IK_E"` | Key to give up. |
| `death.abandonHoldSeconds` | `3` | Hold duration. |
| `death.wakeHealth` | `0.25` | Share of health when waking up, above 0 and up to 1. |
| `death.hospital` | not set | Wake-up place `{ x, y, z, yaw }`. Without it: `unstuckByOrigin`, then `unstuckSpawn`, then `defaultSpawn`. |
| `fallRescue.enabled` | `true` | Brings back a player who fell under the map. |
| `fallRescue.minZ` | `-150` | Altitude below which they are rescued. |
| `fallRescue.fallSeconds` | `10` | Continuous fall that triggers the rescue. |
| `fallRescue.minDropPerSecond` | `5` | Minimum fall speed, in metres per second. |

#### Doors and interactions

| Key | Default | Purpose |
|---|---|---|
| `doors.toggleKey` | `"IK_L"` | Key of an assigned door. |
| `doors.range` | `2.5` | Range in metres. |
| `doors.refreshSeconds` | `2` | Interval at which door states are applied again. |
| `doors.refreshRadius` | `60` | Radius of that refresh. |
| `interactions.places` | `true` | Sit and lean on the scenery. |
| `interactions.cigarette` | `true` | Smoke a cigarette from the inventory. |
| `interactions.consumables` | `true` | Eating and drinking animations. |
| `interactions.cigaretteSeconds` | `180` | Cigarette duration, 86400 at most. |
| `interactions.reach` | `1.35` | Prompt range in metres. Walls stay limited to 0.80 m. |

#### Inventory

| Key (under `inventory`) | Default | Purpose |
|---|---|---|
| `maxWeight` | `60` | Maximum carried weight. |
| `defaultItemWeight` | `0.5` | Weight of an item that defines none. |
| `moneyWeightPerUnit` | `0.0001` | Weight of one eddie in cash. |
| `giveDistance` | `3` | Distance to give to a player. |
| `groundPickupDistance` | `2` | Pickup distance. |
| `groundTtlMinutes` | `30` | Lifetime of a bag on the ground. |
| `groundBagRadius` | `100` | Bag display distance. |
| `spawnGuardSeconds` | `20` | Delay after spawning during which items added by the game are ignored. The client always uses 20 seconds: leave this value alone. |
| `worldPickup.enabled` | `true` | Pick up items from the scenery. |
| `worldPickup.weaponQuality`, `worldPickup.weaponParts` | `"default"` | `default`: the server decides. `client`: it accepts what the player's game reports. |
| `mirrorCaps.ammo`, `mirrorCaps.consumable` | `120`, `3` | Maximum quantities copied to the game inventory. |
| `lootLimits.perMinute`, `lootLimits.perItemPerMinute` | `30`, `10` | Pickup limits per player. |
| `starterKit` | `[]` | Items given to every new character. |
| `writeRetries` | `3` | Database write retries. |

A `starterKit` entry: `{ "item": "Items.…", "quantity": 1 }`, optionally with `quality`, `parts` (`[{ "slot", "item" }]`), `metadata` and `worn`.

#### Money

| Key (under `money`) | Default | Purpose |
|---|---|---|
| `startingBalance` | `0` | Balance of the first account. |
| `feeAccount` | `null` | Account that receives fees, in `MB-0000-0000` format. |
| `useRange` | `2` | Distance to use an ATM or a counter. |
| `idleSeconds` | `60` | Closes the screen after inactivity. |
| `withdrawScan` | `true` | A face scan checks that the person at the counter holds the account. |
| `scanMs` | `2000` | Scan duration. |
| `feedRadius` | `60` | Distance at which ATM displays are sent. |

#### Jobs and organisations

| Key (under `jobs`) | Default | Purpose |
|---|---|---|
| `maxJobs` | `1` | Jobs per character. |
| `maxFactions` | `1` | Factions per character. |
| `salaryRates` | `[100, 50, 25]` | Share of the salary, in %, for the first, second and third job. |
| `payIntervalMinutes` | `30` | Pay interval. |
| `salaryMax` | `5000` | Highest salary a manager can set. |
| `billMax` | `100000` | Highest amount of a bill or a fine. |
| `interactRange` | `3` | Distance to use a service point. |
| `proposalSeconds` | `30` | How long a proposal stays valid. |

#### Vehicles

| Key (under `vehicles`) | Default | Purpose |
|---|---|---|
| `lockKey`, `trunkKey` | `"IK_L"`, `"IK_K"` | Lock and trunk keys. |
| `lockRange`, `trunkRange`, `storeRange` | `5`, `6`, `15` | Distances to lock, open the trunk, store in a garage. |
| `trunkCapacity` | `sport` 20, `street` 40, `offroad` 60, `bikes` 8, `utility` 80, `service` 40, `default` 30 | Trunk weight per category. |
| `chipFee`, `relockFee` | `100`, `500` | Price of an access chip and of a lock change. |
| `storeFee`, `retrieveFee` | `0`, `0` | Price to store and retrieve a vehicle. |
| `orgAutoChip` | `true` | Organisation members get the driving chip of its vehicles. |
| `positionSaveSeconds` | `60` | Position save interval. |

### `cyberrp-origins.config.json`

An `origins` array. Each origin has a unique `id` (lowercase letters, digits and `_`), a `name` and a `description` per language, and optionally:

- `logo`: image of the origin;
- `spawn`: `{ name, x, y, z, yaw }`;
- `starter`: `money`, `items` (32 at most) and `vehicles` (16 at most).

```json
{
  "origins": [
    {
      "id": "nomad",
      "name": { "fr": "Nomade", "en": "Nomad" },
      "description": { "fr": "…", "en": "…" },
      "starter": {
        "money": 500,
        "items": [
          { "record": "Items.FirstAidWhiffV0", "name": { "fr": "MaxDoc", "en": "MaxDoc" }, "quantity": 2 }
        ],
        "vehicles": [
          {
            "record": "v_sport1_rayfield_caliburn_player",
            "name": { "fr": "Rayfield Caliburn", "en": "Rayfield Caliburn" },
            "appearance": "rayfield_caliburn__basic_player_01"
          }
        ]
      }
    }
  ]
}
```

### `cyberrp-appearance.config.json`

| Key | Purpose |
|---|---|
| `allGarments` | `true`: the whole game wardrobe. `false`: only the garments of `outfits`. |
| `options` | Editor settings: `category` (`head`, `body`, `arms`), `slot`, `name`, `group`, `label` per language, optional `sex`. |
| `rules` | Values reserved for (`reserved`) or forbidden to (`forbidden`) some origins. |
| `defaults` | Starting appearance, for `male` and `female`. |
| `outfits` | Garments offered per origin, or to all with `default`. |
| `defaultOutfit` | Starting outfit per origin; every piece must be listed in `outfits`. |
| `outfitLocation` | Fitting place `{ x, y, z, yaw }`, optional. |

`options` groups: `face`, `skin`, `eyes`, `eyebrows`, `hair`, `facial_hair`, `makeup`, `nails`, `scars`, `tattoos`, `implants`, `body`.

Short example. A rule takes either `reserved` or `forbidden`; without `values`, it covers the whole setting. `area` is one of `head`, `face`, `outer_chest`, `inner_chest`, `legs`, `feet`, `outfit`.

```json
{
  "allGarments": false,
  "options": [
    { "category": "head", "slot": 1, "name": "skin_color", "group": "skin", "label": { "fr": "Teint", "en": "Skin tone" } }
  ],
  "rules": [
    { "category": "head", "slot": 1, "values": [3, 4], "reserved": ["nomad"] }
  ],
  "defaults": {
    "male": [{ "category": "head", "slot": 1, "index": 10 }],
    "female": []
  },
  "outfits": {
    "default": [{ "record": "Items.Q000_Corpo_FormalJacket", "area": "outer_chest" }]
  },
  "defaultOutfit": {
    "corpo": ["Items.Q000_Corpo_FormalJacket"]
  }
}
```

### Administrators

The first administrator is named from the **server console**, and so are the next ones:

```text
rpgroup <CyberRP account id> <user|admin|superadmin>
```

`user` has no permission; `admin` and `superadmin` have them all. An `admin` cannot act on a `superadmin`. The commands are described in the [framework README](../resources/cyberrp/README.md#administration-1); opening the console and finding the account id, in the [administration guide](admin-guide.md#naming-the-first-administrator).
