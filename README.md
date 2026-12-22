# CyberRP

**[Français](#français) · [English](#english)**

---

## Français

CyberRP est un framework roleplay open source pour [CyberMP](https://cyber.mp), le mode multijoueur de Cyberpunk 2077. Il fournit les personnages, l’inventaire, l’argent, les emplois, les véhicules, les portes, les menus et une API pour écrire ses propres ressources.

Il est construit sur [CyberMP-Freeroam](https://github.com/Cyber-MP/CyberMP-Freeroam), le mode de jeu officiel de CyberMP.

### Documentation

- [Fonctionnement détaillé](resources/cyberrp/README.md)
- [Mise en place et administration](docs/admin-guide.md) : premier administrateur, organisations, banque, garages, production, sauvegardes, dépannage
- [Configuration](docs/configuration.md)
- [API pour les ressources (SDK)](docs/sdk.md)

### Fonctionnalités

| Domaine | Contenu |
|---|---|
| Personnages | Création guidée, plusieurs personnages par joueur, sauvegarde automatique, brouillon de création, origines avec point d’apparition et dotation de départ |
| Apparence | Éditeur du corps, du visage, des cheveux, des tatouages et des implants, garde-robe, tenues, règles par origine |
| Inventaire | Poids, objets utilisables, dons, objets au sol, raccourcis, coffre de véhicule, kit de départ, limites de ramassage |
| Argent | Comptes personnels et de société, virements, distributeurs, guichets, historique |
| Emplois | Sociétés, factions et organisations libres, grades et droits, prise de service, salaires, factures, amendes, annonces |
| Véhicules | Propriété, copropriété, clés, puces, garages, fourrière, réparation, coffre |
| Portes | Attribution d’une porte à un personnage ou à une organisation, verrouillage synchronisé |
| Santé et besoins | Faim, soif, cyberpsychose, inconscience, réveil à l’hôpital, dépannage après une chute sous la carte |
| Interactions | S’asseoir, s’appuyer, fumer, manger, boire, menu d’emotes avec aperçus |
| Carte et GPS | Carte holographique visible des autres joueurs, points d’intérêt, filtres, guidage |
| Caméra | Troisième personne grâce à Immersive Third Person, que le serveur peut interdire |
| Voix | Choix de la portée : chuchoter, normal, crier, hurler. Le son de proximité dépend de CyberMP. |
| Administration | Menu F7 et commandes F8, groupes, permissions, bannissements, annonces, gestion du monde |
| Langues | Français et anglais fournis, autres langues par fichier JSON, langue du jeu suivie |
| Développement | SDK serveur et client typé, événements, menus, touches, base de données, extensions |

### Prérequis

- Node.js 22 ou plus récent
- pnpm 11.8.0
- Docker avec Docker Compose, ou les exécutables du serveur CyberMP dans `mp/win` ou `mp/linux` et un serveur MariaDB 10.6
- Cyberpunk 2077 et le client CyberMP pour jouer ([documentation CyberMP](https://docs.cyber.mp))

### Installation

1. Cloner le dépôt et installer les dépendances :

   ```bash
   git clone https://github.com/Philigane/CyberRP-Framework.git
   cd CyberRP-Framework
   pnpm install
   ```

2. Copier `.env.example` vers `.env`, puis remplacer les deux mots de passe.

3. Installer les fichiers de la troisième personne. Le dépôt contient le code Lua d’Immersive Third Person, mais pas son archive de 940 Mo. Télécharger la version 2.0.1 sur [Nexus Mods](https://www.nexusmods.com/cyberpunk2077/mods/32203), l’extraire, puis lancer :

   ```bash
   node tools/setup-itp.mjs "chemin/du/dossier/extrait"
   ```

   Le script copie les fichiers dans `resources/hotreload/assets/itp` et les déclare dans `resources/hotreload/resource.toml`. Ne pas publier ces deux modifications. Le serveur envoie ensuite les fichiers aux joueurs. Le premier démarrage prend environ 30 secondes de plus.

   Sans cette étape, le serveur signale `hotreload: ITP archive` au démarrage et la caméra à la troisième personne est incomplète. Mettre alors `allowThirdPerson` à `false` dans `resources/cyberrp/cyberrp.config.json`.

4. Compiler, puis démarrer :

   ```bash
   pnpm build
   pnpm run dev:docker
   ```

Le journal affiche `CyberRP: composants OK`, puis `CyberRP started`. Le serveur écoute sur le port 2077 (TCP et UDP).

La suite est dans le [guide d’administration](docs/admin-guide.md) : première connexion, premier administrateur, mise en place du monde.

### Autres façons de démarrer

| Commande | Usage |
|---|---|
| `pnpm run dev:build` | Recompile les ressources à chaque modification |
| `pnpm run dev:docker` | Serveur de développement avec Docker, base accessible sur `127.0.0.1:3307` |
| `pnpm run docker` | Construit et lance l’image de production de ce dépôt |
| `pnpm run dev:win`, `pnpm run win` | Serveur Windows depuis `mp/win`, développement ou production |
| `pnpm run dev:linux`, `pnpm run linux` | Serveur Linux depuis `mp/linux`, développement ou production |

Sans Docker, définir les variables `CYBERRP_DB_*` dans l’environnement du serveur. `docker-compose.prod.yml` utilise l’image officielle de CyberMP-Freeroam, qui ne contient pas CyberRP.

### Vérifications

```bash
pnpm type:check
pnpm test
```

Les types sont aussi vérifiés avant chaque commit et chaque push.

### Structure

```text
.
├── docs/                    # admin-guide.md, configuration.md, sdk.md
├── libs/
│   ├── cyberrp-sdk/         # @cyberrp/sdk/server, @cyberrp/sdk/client
│   ├── inversify/           # Inversify wrappers
│   └── shared/              # shared CyberMP types and helpers
├── mp/                      # CyberMP server binaries (linux/, win/), not in git
├── resources/
│   ├── hotreload/           # hot reload, also serves the third-person files
│   ├── cyberrp/             # framework core (server, client, browser)
│   ├── cyberrp-appearance/  # character editor and wardrobe
│   ├── cyberrp-origins/     # origins, spawn points and starter kits
│   ├── cyberrp-itp/         # third-person camera
│   └── freeroam/            # original CyberMP gamemode (not started by default)
├── tests/integration/       # integration tests
├── tools/                   # catalogue, icon, map and setup tools
└── server.toml              # CyberMP server configuration
```

Les ressources `cyberrp*` forment un seul framework : les garder à la même version et dans l’ordre donné par `server.toml`. Le navigateur, le client et le serveur communiquent par le [RPC de CyberMP](https://github.com/cyber-mp/cybermp-rpc).

### Problèmes connus

- **Aperçus d’emotes** : plusieurs vignettes ou vidéos montrent V immobile. Quatre emotes prévues pour la première personne n’ont pas d’aperçu.
- **Yeux des autres joueurs** : CyberMP ne garde qu’un des deux éléments qui partagent la même ressource. L’iris d’un joueur distant est donc perdu.
- **Cheveux sous un chapeau** : sur un joueur distant, une coiffure attachée sous un chapeau peut manquer.
- **Voix** : l’animation des lèvres n’est pas encore reliée à la voix.

### Mods tiers

| Mod | Auteur | Ce que CyberRP en utilise |
|---|---|---|
| [Immersive Third Person 2.0.1](https://www.nexusmods.com/cyberpunk2077/mods/32203) | CybrDrake | **Repris.** Son code Lua est intégré dans `resources/cyberrp-itp`, et son graphe d’animation sert de base à `resources/cyberrp/upperbody`. Son archive de 940 Mo n’est pas dans le dépôt. |
| [Sit And Smoke](https://www.nexusmods.com/cyberpunk2077/mods/36337) | voir la page du mod | **Repris.** Une animation (`v_sit_smoke_bench.anims`) est copiée dans `resources/cyberrp/interactions`. |
| [Smoke And Walk](https://www.nexusmods.com/cyberpunk2077/mods/37968) | voir la page du mod | **Dérivé.** Les trajectoires de main de son `curves.json` sont intégrées aux gestes des bras de `resources/cyberrp/upperbody`. |
| [Sit Anywhere](https://www.nexusmods.com/cyberpunk2077/mods/7299) | voir la page du mod | **Dérivé.** Ses workspots ont servi de modèle aux nôtres (bancs et canapés). |
| [Lean Anywhere](https://www.nexusmods.com/cyberpunk2077/mods/9938) | voir la page du mod | **Dérivé.** Ses workspots ont servi de modèle aux nôtres (murs et rambardes). |
| [LS1, dans REDcode](https://github.com/edgemodders/REDcode) | Edgemodders | **Dérivé.** Recette de transformation des graphes faciaux de `resources/cyberrp/lipsync`. |

Smoke Anywhere, Consumable Animations et YiYan smoking pose pack ont servi d’inspiration : aucun de leurs fichiers n’est repris.

Chaque mod appartient à son auteur. La licence MIT de ce dépôt ne couvre pas leurs fichiers.

### Remerciements

- L’équipe de **CyberMP** : [site](https://cyber.mp), [documentation](https://docs.cyber.mp), [GitHub](https://github.com/Cyber-MP), [CyberMP-Freeroam](https://github.com/Cyber-MP/CyberMP-Freeroam).
- [S1NGer-iwni](https://github.com/S1NGer-iwni) et [mixvd](https://github.com/mixvd) pour leur travail.
- [WolvenKit](https://github.com/WolvenKit/WolvenKit), utilisé pour lire les fichiers du jeu.

### Licence

Le code est sous [licence MIT](LICENSE). Cyberpunk 2077 et ses données (icônes, points de carte, animations, modèles) appartiennent à CD PROJEKT RED. CyberRP est un projet de fans, sans lien avec CD PROJEKT RED.

---

## English

CyberRP is an open source roleplay framework for [CyberMP](https://cyber.mp), the multiplayer mode for Cyberpunk 2077. It provides characters, inventory, money, jobs, vehicles, doors, menus and an API to write your own resources.

It is built on [CyberMP-Freeroam](https://github.com/Cyber-MP/CyberMP-Freeroam), the official CyberMP gamemode.

### Documentation

- [How it works](resources/cyberrp/README.md#english)
- [Setup and administration](docs/admin-guide.md#english): first administrator, organisations, bank, garages, production, backups, troubleshooting
- [Configuration](docs/configuration.md#english)
- [Resource API (SDK)](docs/sdk.md#english)

### Features

| Area | Content |
|---|---|
| Characters | Guided creation, several characters per player, autosave, creation drafts, origins with a spawn point and a starter kit |
| Appearance | Body, face, hair, tattoo and implant editor, wardrobe, outfits, rules per origin |
| Inventory | Weight, usable items, giving, ground items, quick slots, vehicle trunk, starter kit, loot limits |
| Money | Personal and company accounts, transfers, ATMs, counters, history |
| Jobs | Companies, factions and free organisations, ranks and rights, duty, salaries, bills, fines, announcements |
| Vehicles | Ownership, co-ownership, keys, chips, garages, impound, repair, trunk |
| Doors | Assign a door to a character or an organisation, synchronised lock |
| Health and needs | Hunger, thirst, cyberpsychosis, unconsciousness, hospital respawn, rescue after falling under the map |
| Interactions | Sitting, leaning, smoking, eating, drinking, emote menu with previews |
| Map and GPS | Holographic map that other players can see, points of interest, filters, guidance |
| Camera | Third person through Immersive Third Person, which the server can forbid |
| Voice | Range selection: whisper, normal, shout, yell. Proximity sound depends on CyberMP. |
| Administration | F7 menu and F8 commands, groups, permissions, bans, announcements, world management |
| Languages | French and English included, other languages through JSON files, game language follows |
| Development | Typed server and client SDK, events, menus, keys, database, extensions |

### Requirements

- Node.js 22 or later
- pnpm 11.8.0
- Docker with Docker Compose, or the CyberMP server executables in `mp/win` or `mp/linux` and a MariaDB 10.6 server
- Cyberpunk 2077 and the CyberMP client to play ([CyberMP documentation](https://docs.cyber.mp))

### Installation

1. Clone the repository and install the dependencies:

   ```bash
   git clone https://github.com/Philigane/CyberRP-Framework.git
   cd CyberRP-Framework
   pnpm install
   ```

2. Copy `.env.example` to `.env`, then replace the two passwords.

3. Install the third-person files. The repository contains the Lua code of Immersive Third Person, but not its 940 MB archive. Download version 2.0.1 from [Nexus Mods](https://www.nexusmods.com/cyberpunk2077/mods/32203), extract it, then run:

   ```bash
   node tools/setup-itp.mjs "path/to/the/extracted/folder"
   ```

   The script copies the files to `resources/hotreload/assets/itp` and declares them in `resources/hotreload/resource.toml`. Do not publish these two changes. The server then sends the files to the players. The first start takes about 30 seconds longer.

   Without this step, the server reports `hotreload: ITP archive` at startup and the third-person camera is incomplete. In that case, set `allowThirdPerson` to `false` in `resources/cyberrp/cyberrp.config.json`.

4. Build, then start:

   ```bash
   pnpm build
   pnpm run dev:docker
   ```

The log shows `CyberRP: composants OK`, then `CyberRP started`. The server listens on port 2077 (TCP and UDP).

Continue with the [administration guide](docs/admin-guide.md#english): first connection, first administrator, world setup.

### Other ways to start

| Command | Use |
|---|---|
| `pnpm run dev:build` | Rebuilds the resources on every change |
| `pnpm run dev:docker` | Development server with Docker, database reachable at `127.0.0.1:3307` |
| `pnpm run docker` | Builds and starts the production image of this repository |
| `pnpm run dev:win`, `pnpm run win` | Windows server from `mp/win`, development or production |
| `pnpm run dev:linux`, `pnpm run linux` | Linux server from `mp/linux`, development or production |

Without Docker, set the `CYBERRP_DB_*` variables in the server environment. `docker-compose.prod.yml` uses the official CyberMP-Freeroam image, which does not contain CyberRP.

### Checks

```bash
pnpm type:check
pnpm test
```

Types are also checked before every commit and push.

### Structure

```text
.
├── docs/                    # admin-guide.md, configuration.md, sdk.md
├── libs/
│   ├── cyberrp-sdk/         # @cyberrp/sdk/server, @cyberrp/sdk/client
│   ├── inversify/           # Inversify wrappers
│   └── shared/              # shared CyberMP types and helpers
├── mp/                      # CyberMP server binaries (linux/, win/), not in git
├── resources/
│   ├── hotreload/           # hot reload, also serves the third-person files
│   ├── cyberrp/             # framework core (server, client, browser)
│   ├── cyberrp-appearance/  # character editor and wardrobe
│   ├── cyberrp-origins/     # origins, spawn points and starter kits
│   ├── cyberrp-itp/         # third-person camera
│   └── freeroam/            # original CyberMP gamemode (not started by default)
├── tests/integration/       # integration tests
├── tools/                   # catalogue, icon, map and setup tools
└── server.toml              # CyberMP server configuration
```

The `cyberrp*` resources form a single framework: keep them at the same version and in the order given by `server.toml`. Browser, client and server communicate through the [CyberMP RPC](https://github.com/cyber-mp/cybermp-rpc).

### Known issues

- **Emote previews**: several thumbnails or videos show V standing idle. Four emotes made for first person have no preview.
- **Other players' eyes**: CyberMP keeps only one of the two pieces that share a resource, so the iris of a remote player is lost.
- **Hair under a hat**: on a remote player, a hairstyle tied under a hat may be missing.
- **Voice**: lip animation is not connected to the voice yet.

### Third-party mods

| Mod | Author | What CyberRP uses from it |
|---|---|---|
| [Immersive Third Person 2.0.1](https://www.nexusmods.com/cyberpunk2077/mods/32203) | CybrDrake | **Included.** Its Lua code is bundled in `resources/cyberrp-itp`, and its animation graph is the base of `resources/cyberrp/upperbody`. Its 940 MB archive is not in this repository. |
| [Sit And Smoke](https://www.nexusmods.com/cyberpunk2077/mods/36337) | see the mod page | **Included.** One animation (`v_sit_smoke_bench.anims`) is copied into `resources/cyberrp/interactions`. |
| [Smoke And Walk](https://www.nexusmods.com/cyberpunk2077/mods/37968) | see the mod page | **Derived.** The hand trajectories of its `curves.json` are baked into the arm gestures of `resources/cyberrp/upperbody`. |
| [Sit Anywhere](https://www.nexusmods.com/cyberpunk2077/mods/7299) | see the mod page | **Derived.** Its workspots were the template for ours (benches and couches). |
| [Lean Anywhere](https://www.nexusmods.com/cyberpunk2077/mods/9938) | see the mod page | **Derived.** Its workspots were the template for ours (walls and rails). |
| [LS1, in REDcode](https://github.com/edgemodders/REDcode) | Edgemodders | **Derived.** Recipe that transforms the facial graphs of `resources/cyberrp/lipsync`. |

Smoke Anywhere, Consumable Animations and YiYan smoking pose pack were an inspiration: none of their files is used.

Each mod belongs to its author. The MIT licence of this repository does not cover their files.

### Thanks

- The **CyberMP** team: [website](https://cyber.mp), [documentation](https://docs.cyber.mp), [GitHub](https://github.com/Cyber-MP), [CyberMP-Freeroam](https://github.com/Cyber-MP/CyberMP-Freeroam).
- [S1NGer-iwni](https://github.com/S1NGer-iwni) and [mixvd](https://github.com/mixvd) for their work.
- [WolvenKit](https://github.com/WolvenKit/WolvenKit), used to read the game files.

### Licence

The code is under the [MIT licence](LICENSE). Cyberpunk 2077 and its data (icons, map points, animations, models) belong to CD PROJEKT RED. CyberRP is a fan project, not affiliated with CD PROJEKT RED.
