# CyberRP

[Français](#français) · [English](#english)

## Français

CyberRP est le cœur du framework : comptes, personnages, permissions, inventaire, argent, emplois, véhicules, portes, besoins, mort, carte, menus et SDK. Cette page explique son utilisation en jeu et son administration. Tous les réglages sont dans la [configuration](../../docs/configuration.md), et les appels pour développeurs dans le [guide du SDK](../../docs/sdk.md).

### Les quatre dossiers du framework

| Dossier sous `resources/` | Rôle | Configuration |
| --- | --- | --- |
| `cyberrp` | Cœur, écrans et base de données | `cyberrp.config.json` |
| `cyberrp-appearance` | Création du personnage, apparence et vêtements | `cyberrp-appearance.config.json` |
| `cyberrp-origins` | Origines et dotations de départ | `cyberrp-origins.config.json` |
| `cyberrp-itp` | Troisième personne | Menu F7, valeurs gardées en base |

Ils forment un seul framework, avec une seule commande `pnpm build` à la racine. Les déployer ensemble avec `server.toml`. Le dossier `hotreload` doit démarrer avant eux. Leurs versions dans `resource.toml` évoluent ensemble.

La troisième personne utilise le mod [Immersive Third Person 2.0.1 de CybrDrake](https://www.nexusmods.com/cyberpunk2077/mods/32203). Son archive n’est pas dans le dépôt : `tools/setup-itp.mjs` l’installe depuis un téléchargement Nexus, comme l’explique le [README principal](../../README.md#installation). Sans elle, le serveur démarre et signale `hotreload: ITP archive` dans son journal.

### Interactions

Près d’un banc ou d’un canapé, **H** permet de s’asseoir. Face à une rambarde ou à un mur, **H** permet de s’appuyer. Un nouvel appui relève le personnage.

Une cigarette s’utilise depuis l’inventaire, assis, debout ou en marchant. **H** la jette avant la fin. Un personnage assis reste alors assis, et un second appui le relève.

Les emotes **Manger** et **Boire** jouent un geste sans consommer d’objet. Un aliment ou une boisson utilisé depuis l’inventaire applique son effet avec une animation du haut du corps.

La section `interactions` de la configuration peut couper chaque partie :

- `places` désactivé : plus d’invite ni de pose.
- `cigarette` désactivé : l’usage est refusé et l’objet est conservé.
- `consumables` désactivé : les deux emotes disparaissent et les aliments agissent sans animation.

Limites connues : une pose en T peut apparaître un court instant en s’asseyant, et fumer est refusé en appui contre un mur ou une rambarde.

### Tenues

Dans l’inventaire, ouvrir le profil à droite et cliquer sur **+ Tenue** avec au moins un vêtement porté. Le nom compte 1 à 32 caractères. La tenue devient un objet de 0,01 : le survol affiche ses pièces et le clic droit permet de la renommer.

**Utiliser** applique la tenue entière en trois secondes. Les zones vides de la tenue sont vidées sur le personnage. Si une pièce manque, sa zone ne change pas. Si toutes manquent, un message l’indique et rien ne change. Monter en véhicule, combattre, mourir, fumer ou lancer une emote interrompt le changement. Les autres joueurs voient le geste, pas la barre de progression.

**Donner** et **Jeter** emportent le raccourci et un exemplaire de chaque pièce disponible, même portée. **Ramasser** récupère une tenue au sol avec les pièces encore dans le sac.

### Portes

Avec la permission `world`, dans la dimension 0, ouvrir **F7 → Monde → Portes**, viser une porte et cliquer sur **Lire la porte visée**. Elle s’attribue à un personnage ou à une organisation, et l’attribution la ferme.

- Une faction donne accès à partir d’un grade minimum.
- Une entreprise demande aussi d’avoir pris son service.
- Une organisation libre ne donne aucun droit.

Le joueur autorisé verrouille ou déverrouille la porte visée avec **L**. Si la même touche verrouille un véhicule, la porte visée est prioritaire. Une porte déverrouillée s’ouvre pour tous avec l’interaction normale du jeu. Retirer l’attribution rend la porte au jeu.

### Mort et secours

Un personnage à terre voit un compte à rebours fixé par le serveur. Il peut attendre, maintenir la touche d’abandon (**E** par défaut) ou recevoir un soin d’un administrateur depuis F7. À la fin du délai ou à l’abandon, il se réveille à l’hôpital avec une partie de sa santé.

Se déconnecter à terre n’évite rien : le personnage retombe au même endroit à son retour, avec un compte à rebours complet.

Position de réveil, dans l’ordre : `death.hospital`, `unstuckByOrigin` pour l’origine du personnage, `unstuckSpawn`, puis `defaultSpawn`.

Un joueur qui tombe sans fin sous la carte est replacé automatiquement, au plus une fois toutes les 15 secondes. Voir `fallRescue`.

### Besoins

La faim se vide en 3 h et la soif en 2 h par défaut. Elles s’arrêtent hors connexion et à terre. Chaque jauge vide fait perdre de la santé à chaque période. L’hôpital les remonte à un minimum, un soin sur place les laisse telles quelles.

Santé et endurance sont toujours affichées. Faim et soif apparaissent quand elles sont basses, la cyberpsychose quand elle est haute. **Ctrl gauche** maintenu les affiche toutes. La touche se change dans l’écran Raccourcis.

La cyberpsychose n’évolue que par commande ou par le SDK. La table `needs.items` règle l’effet de chaque objet, par exemple `{"Items.Alcohol1":{"thirst":-20}}`.

### Carte holographique

`holoMap.hiddenKinds` retire des sortes de points pour tous les joueurs, par exemple `["quest", "danger"]`. Les joueurs ont ensuite leurs propres filtres, gardés sur leur machine. Ces filtres sont visuels : ils ne protègent pas les coordonnées.

Sortes : `player`, `atm`, `counter`, `shop`, `garage`, `medical`, `police`, `bar`, `custom`, `other`, `travel`, `home`, `contract`, `quest`, `poi`, `vehicle`, `service`, `danger`, `interaction`, `loot`.

De loin, les points proches sont regroupés et le survol indique leur nombre. Zoomer permet d’en choisir un. Les terminaux de voyage affichés ne débloquent pas le voyage rapide du jeu.

### Langues

Les textes sont dans `locales/<code>.json` de `cyberrp`, `cyberrp-appearance` et `cyberrp-origins`. Chaque fichier contient `name` (nom de la langue), `server` et `ui`. Le français et l’anglais sont livrés.

Pour ajouter l’allemand, par exemple :

1. Copier `locales/en.json` vers `locales/de.json` dans les trois ressources.
2. Traduire les valeurs sans toucher aux clés ni aux variables comme `{amount}`. Mettre `"Deutsch"` dans `name`.
3. Ajouter `"de"` à `locales` dans `cyberrp.config.json`. `defaultLocale` doit figurer dans cette liste.
4. Redémarrer le serveur.

La langue apparaît sur l’écran de connexion. Un texte absent est remplacé par celui de la langue par défaut, puis par l’anglais. Un fichier absent ou invalide est signalé dans le journal sans bloquer le démarrage. S’il manque dans `cyberrp`, la langue n’est pas proposée. Modifier ces fichiers permet aussi de corriger un texte livré.

L’affichage du jeu (menus, HUD, objets et carte) suit la langue du joueur sans redémarrage. Le son et les sous-titres ne changent pas. La langue d’origine est remise quand le joueur quitte le serveur, ou à la sortie suivante après un plantage. `nativeLanguage` permet de couper ce suivi ou d’imposer une langue du jeu :

```json
"nativeLanguage": { "enabled": true, "map": { "es": "es-mx" } }
```

Codes du jeu : `pl-pl`, `en-us`, `es-es`, `fr-fr`, `it-it`, `de-de`, `es-mx`, `kr-kr`, `zh-cn`, `ru-ru`, `pt-br`, `jp-jp`, `zh-tw`, `ar-ar`, `cz-cz`, `hu-hu`, `tr-tr`, `th-th`, `ua-ua`.

### Administration

Le premier administrateur se nomme depuis la **console du serveur**, avec l’identifiant du compte CyberRP :

```text
rpgroup <id du compte> <user|admin|superadmin>
```

**F7** ouvre ensuite le menu d’administration. Un `admin` ne peut pas modérer un `superadmin`.

| Commande F8 | Effet |
| --- | --- |
| `rppos` | Affiche la position |
| `rptp <x> <y> <z>` | Téléporte à une position |
| `rpnoclip` | Active ou coupe le vol libre |
| `rpinvisible`, `rpnoclipstealth` | Deux noms de la même commande : active ou coupe l’invisibilité |
| `unstuck` | Replace le personnage. Depuis la console : `unstuck <id du joueur>` |
| `rpkick <id du joueur> <raison>` | Expulse un joueur |
| `rpban <id du compte> <raison>` | Bannit un compte |
| `rpunban <id du compte>` | Lève un bannissement |
| `needs <faim> <soif> [cyberpsychose] [id du joueur]` | Règle les jauges, les siennes sans identifiant |
| `rpgodmode` | Active ou coupe l’invincibilité, pour soi |
| `rpheal` | Se soigne ou se réanime |
| `rpgive <id du joueur> <objet> <quantité>` | Donne un objet |
| `rpjob <id du joueur> <id de l’organisation> <rang>` | Place un personnage à un rang (0 pour le plus bas) |
| `rpveh give <id du joueur> <modèle>` | Donne un véhicule à un personnage |
| `rpveh org <id de l’organisation> <modèle>` | Donne un véhicule à une organisation |
| `rpeyeglow <couleur\|off> [intensité]` | Règle la lueur des yeux |
| `rpmapins` | Écrit les marqueurs du jeu dans le journal du client |

Exemple : `needs 0 0 10 7` vide la faim et la soif du joueur 7 et met sa cyberpsychose à 10.

Commandes de test : `rpjobtest <recruit|invoice|fine> <id de l’organisation>` s’envoie une proposition, `rpveh fine <plaque> <id de l’organisation émettrice>` crée une amende de 100, `rpvehcheck [début] | stop` fait apparaître les véhicules du catalogue un par un et écrit le résultat dans le journal du client.

La mise en place du monde est décrite dans le [guide d’administration](../../docs/admin-guide.md).

### Données du jeu

`shared/world-map-points.json` et les autres données extraites viennent des fichiers de Cyberpunk 2077, © CD Projekt RED. Elles sont produites avec [WolvenKit](https://github.com/WolvenKit/WolvenKit) par les outils du dossier `tools/`.

## English

CyberRP is the core of the framework: accounts, characters, permissions, inventory, money, jobs, vehicles, doors, needs, death, map, menus and SDK. This page covers how it works in game and how to administer it. Every setting is described in the [configuration](../../docs/configuration.md#english), and developer calls in the [SDK guide](../../docs/sdk.md#english).

### The four folders of the framework

| Folder under `resources/` | Role | Configuration |
| --- | --- | --- |
| `cyberrp` | Core, screens and database | `cyberrp.config.json` |
| `cyberrp-appearance` | Character creation, appearance and clothing | `cyberrp-appearance.config.json` |
| `cyberrp-origins` | Origins and starter grants | `cyberrp-origins.config.json` |
| `cyberrp-itp` | Third person | F7 menu, values kept in the database |

They are one framework, built by a single `pnpm build` at the root. Deploy them together with `server.toml`. The `hotreload` folder must start before them. Their versions in `resource.toml` move together.

Third person uses the mod [Immersive Third Person 2.0.1 by CybrDrake](https://www.nexusmods.com/cyberpunk2077/mods/32203). Its archive is not in the repository: `tools/setup-itp.mjs` installs it from a Nexus download, as explained in the [main README](../../README.md#installation-1). Without it, the server starts and reports `hotreload: ITP archive` in its log.

### Interactions

Near a bench or a couch, **H** sits the character down. Facing a railing or a wall, **H** leans on it. Press again to stand up.

A cigarette is used from the inventory while seated, standing or walking. **H** throws it away early. A seated character stays seated, and a second press stands them up.

The **Eat** and **Drink** emotes play a gesture without using an item. Food or drink used from the inventory applies its effect with an upper-body animation.

The `interactions` section of the configuration can turn off each part:

- `places` off: no more prompts or poses.
- `cigarette` off: use is refused and the item is kept.
- `consumables` off: both emotes disappear and food works without an animation.

Known limits: a T-pose can show for a moment when sitting down, and smoking is refused while leaning on a wall or a railing.

### Outfits

In the inventory, open the profile on the right and click **+ Outfit** while wearing at least one garment. The name has 1 to 32 characters. The outfit becomes an item weighing 0.01: hover it to see its pieces, right-click to rename it.

**Use** applies the whole outfit in three seconds. Slots that are empty in the outfit are cleared on the character. If a piece is missing, its slot does not change. If all are missing, a message says so and nothing changes. Entering a vehicle, fighting, dying, smoking or playing an emote interrupts the change. Other players see the gesture, not the progress bar.

**Give** and **Drop** take the shortcut and one copy of each available piece, even when worn. **Pick up** recovers an outfit from the ground with the pieces still in the bag.

### Doors

With the `world` permission, in dimension 0, open the doors page of the World section in the **F7** menu, aim at a door and read it. It can be assigned to a character or an organisation, and assigning it closes it.

- A faction gives access from a minimum rank.
- A company also requires being on duty.
- A free organisation gives no right.

An authorised player locks or unlocks the door they aim at with **L**. If the same key locks a vehicle, the door comes first. An unlocked door opens for everyone with the normal game interaction. Removing the assignment gives the door back to the game.

### Death and rescue

A downed character sees a countdown set by the server. They can wait, hold the give-up key (**E** by default) or be healed by an administrator from F7. When the time runs out or they give up, they wake up at the hospital with part of their health.

Disconnecting while down does not avoid it: the character falls again at the same place on return, with a full countdown.

Wake-up position, in order: `death.hospital`, `unstuckByOrigin` for the character's origin, `unstuckSpawn`, then `defaultSpawn`.

A player who keeps falling below the map is moved back automatically, at most once every 15 seconds. See `fallRescue`.

### Needs

Hunger empties in 3 h and thirst in 2 h by default. They stop while offline and while down. Each empty gauge costs health every period. The hospital raises them to a minimum, a heal on the spot leaves them as they are.

Health and stamina are always shown. Hunger and thirst appear when low, cyberpsychosis when high. Holding **left Ctrl** shows them all. The key can be changed in the Shortcuts screen.

Cyberpsychosis only changes through a command or the SDK. The `needs.items` table sets the effect of each item, for example `{"Items.Alcohol1":{"thirst":-20}}`.

### Holographic map

`holoMap.hiddenKinds` removes kinds of points for every player, for example `["quest", "danger"]`. Players then have their own filters, kept on their machine. These filters are visual: they do not protect coordinates.

Kinds: `player`, `atm`, `counter`, `shop`, `garage`, `medical`, `police`, `bar`, `custom`, `other`, `travel`, `home`, `contract`, `quest`, `poi`, `vehicle`, `service`, `danger`, `interaction`, `loot`.

From afar, close points are grouped and hovering shows how many there are. Zoom in to pick one. The travel terminals shown do not unlock the game's fast travel.

### Languages

Texts are in `locales/<code>.json` of `cyberrp`, `cyberrp-appearance` and `cyberrp-origins`. Each file holds `name` (the name of the language), `server` and `ui`. French and English are included.

To add German, for example:

1. Copy `locales/en.json` to `locales/de.json` in the three resources.
2. Translate the values without touching keys or variables such as `{amount}`. Set `name` to `"Deutsch"`.
3. Add `"de"` to `locales` in `cyberrp.config.json`. `defaultLocale` must be in that list.
4. Restart the server.

The language appears on the login screen. A missing text falls back to the default language, then to English. A missing or invalid file is reported in the log and does not block startup. If it is missing from `cyberrp`, the language is not offered. Editing these files is also how to correct a shipped text.

The game display (menus, HUD, items and map) follows the player's language without a restart. Sound and subtitles do not change. The original language is restored when the player leaves the server, or on the next exit after a crash. `nativeLanguage` turns this off or forces a game language:

```json
"nativeLanguage": { "enabled": true, "map": { "es": "es-mx" } }
```

Game codes: `pl-pl`, `en-us`, `es-es`, `fr-fr`, `it-it`, `de-de`, `es-mx`, `kr-kr`, `zh-cn`, `ru-ru`, `pt-br`, `jp-jp`, `zh-tw`, `ar-ar`, `cz-cz`, `hu-hu`, `tr-tr`, `th-th`, `ua-ua`.

### Administration

The first administrator is named from the **server console**, with the CyberRP account id:

```text
rpgroup <account id> <user|admin|superadmin>
```

**F7** then opens the admin menu. An `admin` cannot moderate a `superadmin`.

| F8 command | Effect |
| --- | --- |
| `rppos` | Shows the position |
| `rptp <x> <y> <z>` | Teleports to a position |
| `rpnoclip` | Turns free flight on or off |
| `rpinvisible`, `rpnoclipstealth` | Two names for the same command: turn invisibility on or off |
| `unstuck` | Moves the character back. From the console: `unstuck <player id>` |
| `rpkick <player id> <reason>` | Kicks a player |
| `rpban <account id> <reason>` | Bans an account |
| `rpunban <account id>` | Lifts a ban |
| `needs <hunger> <thirst> [cyberpsychosis] [player id]` | Sets the gauges, your own without an id |
| `rpgodmode` | Turns invincibility on or off, for yourself |
| `rpheal` | Heals or revives you |
| `rpgive <player id> <item> <quantity>` | Gives an item |
| `rpjob <player id> <organisation id> <rank>` | Puts a character at a rank (0 is the lowest) |
| `rpveh give <player id> <model>` | Gives a vehicle to a character |
| `rpveh org <organisation id> <model>` | Gives a vehicle to an organisation |
| `rpeyeglow <color\|off> [intensity]` | Sets the eye glow |
| `rpmapins` | Writes the game markers to the client log |

Example: `needs 0 0 10 7` empties hunger and thirst for player 7 and sets their cyberpsychosis to 10.

Test commands: `rpjobtest <recruit|invoice|fine> <organisation id>` sends a proposal to yourself, `rpveh fine <plate> <issuing organisation id>` creates a fine of 100, `rpvehcheck [start] | stop` spawns the catalogue vehicles one by one and writes the result to the client log.

Setting up the world is described in the [administration guide](../../docs/admin-guide.md#english).

### Game data

`shared/world-map-points.json` and the other extracted data come from the files of Cyberpunk 2077, © CD Projekt RED. They are produced with [WolvenKit](https://github.com/WolvenKit/WolvenKit) by the tools in `tools/`.
