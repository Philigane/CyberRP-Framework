# Guide d’administration / Administration guide

[Français](#français) · [English](#english)

---

## Français

Ce guide part d’un serveur installé en suivant le [README](../README.md#installation) et va jusqu’à un monde prêt à jouer : premier administrateur, organisations, terminaux, banque, garages, portes. Les réglages par fichier sont dans [Configuration](configuration.md).

### Première connexion

1. Démarrer le serveur et attendre `CyberRP started` dans le journal.
2. Dans le client CyberMP, se connecter à l’adresse du serveur. Sur la même machine : `127.0.0.1:2077`. Pour des joueurs extérieurs, ouvrir le port 2077 en **TCP et UDP** dans le pare-feu et sur le routeur.
3. Dans l’onglet **Inscription**, créer un compte. Nom : 3 à 20 lettres sans accent, chiffres, `_`, `.` ou `-`. Mot de passe : 8 à 128 caractères.
4. Créer un personnage : identité, origine, apparence.

### Nommer le premier administrateur

`rpgroup` attend l’identifiant du **compte**, différent de l’identifiant du joueur en ligne. Sur une base neuve, le premier compte créé porte normalement le numéro 1. Pour le vérifier avec Docker, dans PowerShell 7 ou bash :

```bash
docker compose -f docker-compose.dev.yml exec cyberrp-db sh -c 'MYSQL_PWD=$MARIADB_ROOT_PASSWORD mariadb -uroot $MARIADB_DATABASE -e "SELECT account_id, username FROM local_credentials"'
```

Ouvrir ensuite la console du serveur :

```bash
docker attach cybermp-freeroam-dev
```

Avec l’image de production, utiliser `docker compose attach server`. Sans Docker, la console est la fenêtre où tourne le serveur. Taper :

```text
rpgroup 1 superadmin
```

Quitter la console Docker avec **Ctrl+P** puis **Ctrl+Q** : Ctrl+C arrêterait le serveur.

En jeu, **F7** ouvre le menu d’administration. La fiche d’un joueur y montre son identifiant de compte, ce qui suffit pour nommer les administrateurs suivants. Le nommage passe toujours par la console.

### Menu F7

| Famille | Pages |
|---|---|
| Joueurs | Liste des joueurs et fiche de chacun |
| Déplacement | Moi, Coordonnées, Lieux, Repères |
| Monde | Heure et météo, Entités, Portes |
| Objets | Objets, Véhicules, Possédés |
| Économie | Comptes, Distributeurs, Terminaux, Garages, puis les organisations |
| ITP | Caméra |
| Annonces | Serveur, Joueur |

**Commandes** liste les commandes du chat.

### Mettre le monde en place

L’ordre conseillé est celui-ci : les terminaux et les garages privés ont besoin d’une organisation existante.

#### 1. Organisations

**F7 → Économie → Nouvelle organisation**.

| Type | Usage | Salaire | Compte |
|---|---|---|---|
| Entreprise | Emploi avec service, factures, véhicules | Payé par le compte de l’organisation | Ouvert à la création, vide |
| Emploi libre | Emploi accessible à tous | Créé par le serveur | Aucun |
| Faction | Groupe sans prise de service | Aucun | Ouvert à la création, vide |

**Autorité (amendes)** permet à une entreprise, par exemple la police, de donner des amendes.

Les grades s’écrivent un par ligne, du plus bas au plus haut, sous la forme `nom;salaire;droit,droit` :

```text
Recrue;200
Agent;400;invoice,fine
Capitaine;800;recruit,promote,fire,announce,invoice,fine,account,salaries
```

| Droit | Permet de |
|---|---|
| `recruit` | Proposer l’embauche à une personne proche |
| `promote` | Changer le grade d’un membre |
| `fire` | Renvoyer un membre |
| `announce` | Publier une annonce |
| `invoice` | Envoyer une facture |
| `fine` | Donner une amende (entreprise avec autorité) |
| `account` | Gérer le compte et payer les pièces de l’organisation |
| `salaries` | Régler les salaires (entreprise) |

Le grade le plus haut a tous les droits. Hors faction, un droit ne sert que pendant le service.

Une entreprise paie ses salaires avec son propre compte. **Sans argent dessus, les salaires ne sont pas versés**, et un versement manqué n’est pas rattrapé. Créditer le compte à l’étape 3.

Ajouter enfin les membres et le patron dans la fiche de l’organisation.

Fermer une organisation demande un compte vide. La fermeture annule les factures et amendes encore dues, celles qu’elle a émises comme celles qu’elle doit. Celles restées en suspens d’une organisation fermée auparavant sont annulées au démarrage du serveur.

#### 2. Terminaux

Les joueurs gèrent leur organisation sur un ordinateur du monde. Se placer devant, à moins de 3 mètres et dans la dimension 0, puis ouvrir **F7 → Économie → Terminaux** :

- **Terminal d’organisation** : choisir l’organisation. Il sert à la prise de service, aux membres, au compte, aux pièces et aux véhicules.
- **Agence pour l’emploi** : les joueurs y trouvent les emplois libres. En poser au moins une si le serveur propose de tels emplois.

#### 3. Banque

Tous les points de dépôt du jeu sont des distributeurs dès le premier démarrage : il n’y a rien à poser.

- **Économie → Distributeurs** : activer, désactiver, transformer en guichet ou s’y rendre. Transformer les machines voulues en guichet pour offrir les services de banque complets.
- **Économie → Comptes** : chercher par numéro `MB-XXXX-XXXX` ou par nom de personnage, lire le journal, ajuster un solde. Le montant est un entier non nul, négatif pour débiter ; une raison est obligatoire.
- **Compte société** : ouvrir un compte sans organisation, avec au moins un titulaire. Un compte doit être vide pour être fermé.

#### 4. Garages

**F7 → Économie → Garages**.

1. Viser l’ordinateur du garage : il devient le terminal.
2. Se tenir à l’endroit où les véhicules doivent sortir, tout en restant près de l’ordinateur.
3. Donner un nom et un nombre de places, choisir public ou privé. Un garage privé appartient à un personnage ou à une organisation.
4. Pour affiner, se placer au bon endroit et utiliser **Point de sortie ici**. **Poser un terminal ici** relie un ordinateur de plus au même garage.

Supprimer un garage envoie ses véhicules à la fourrière.

#### 5. Véhicules

**F7 → Objets → Possédés** donne un véhicule à un personnage ou à une organisation, et retrouve un véhicule par plaque, modèle, personnage ou organisation. La fiche permet de verrouiller, rejoindre, amener, ranger, envoyer à la fourrière ou au réparateur, changer la serrure, gérer copropriétaires et puces, ou supprimer.

**Objets → Véhicules** fait seulement apparaître un véhicule temporaire.

#### 6. Portes

**F7 → Monde → Portes** : viser une porte, la lire, puis choisir un personnage ou une organisation avec un grade minimum. Voir [Portes](../resources/cyberrp/README.md#portes).

### Vérifier avant l’ouverture

- [ ] Un compte non administrateur se connecte et crée un personnage.
- [ ] Il reçoit l’argent et les objets de son origine.
- [ ] Il retire de l’argent à un distributeur.
- [ ] Il prend un emploi, prend son service et reçoit un salaire (`jobs.payIntervalMinutes`).
- [ ] Il sort un véhicule d’un garage et le range.
- [ ] Une porte attribuée lui reste fermée.
- [ ] Une sauvegarde a été faite et relue.

### Mettre en production

1. Remplacer les deux mots de passe de `.env` **avant** le premier démarrage. MariaDB ne les lit qu’à la création de la base : les changer plus tard dans le fichier ne change pas la base.
2. Garder `identityProvider` sur `local`. Le mode `dev` est refusé en production.
3. Lancer `node tools/setup-itp.mjs …` sur cette machine : l’image embarque les fichiers présents dans `resources`.
4. Construire et démarrer :

   ```bash
   docker compose up -d --build
   ```

5. Ouvrir seulement le port 2077, en TCP et UDP. La base n’est pas publiée par ce fichier Compose, et ne doit pas l’être.

`pnpm run docker` ne reconstruit pas une image existante : garder `--build` après un changement de code ou de configuration.

### Sauvegarder et restaurer

Tout l’état du serveur est dans deux endroits : la base MariaDB (`.local-data/cyberrp-db`) et `.local-data/character-profiles`. Ce dossier n’est pas dans git : ne jamais lancer `git clean -x`.

Sauvegarder, serveur allumé (ajouter `-f docker-compose.dev.yml` après `docker compose` en développement) :

```bash
docker compose exec cyberrp-db sh -c 'MYSQL_PWD=$MARIADB_ROOT_PASSWORD mariadb-dump -uroot --single-transaction $MARIADB_DATABASE > /tmp/cyberrp.sql'
docker compose cp cyberrp-db:/tmp/cyberrp.sql ./cyberrp.sql
```

Copier aussi `.local-data/character-profiles`. Le fichier SQL contient les comptes des joueurs : ne pas le publier.

Restaurer remplace les données actuelles. Arrêter d’abord le serveur, pas la base :

```bash
docker compose stop server
docker compose cp ./cyberrp.sql cyberrp-db:/tmp/cyberrp.sql
docker compose exec cyberrp-db sh -c 'MYSQL_PWD=$MARIADB_ROOT_PASSWORD mariadb -uroot $MARIADB_DATABASE < /tmp/cyberrp.sql'
docker compose start server
```

### Mettre à jour

Sauvegarder, puis :

```bash
git pull
pnpm install
pnpm build
```

Redémarrer ensuite le serveur de développement, ou lancer `docker compose up -d --build` en production. Le schéma de la base se met à jour seul au démarrage. Garder toutes les ressources `cyberrp*` à la même version.

### Dépannage

| Symptôme | Cause et solution |
|---|---|
| `Invalid CyberRP configuration:` | Clé inconnue ou valeur hors limites. Le journal liste chaque clé en cause. |
| `Invalid origin configuration:` | Même contrôle pour `cyberrp-origins.config.json`. |
| Le serveur s’arrête après six essais de connexion à la base | La base est arrêtée, ou `CYBERRP_DB_HOST` ne convient pas : `cyberrp-db` dans Docker, `127.0.0.1` en dehors. |
| Accès refusé à la base | Le mot de passe de `.env` a changé après la création de la base. Remettre l’ancien, ou changer celui de la base. |
| `hotreload: ITP archive` | Fichiers de la troisième personne absents : étape 3 de l’[installation](../README.md#installation). |
| Les joueurs extérieurs ne se connectent pas | Port 2077 à ouvrir en TCP **et** UDP. |
| F7 ne s’ouvre pas | Vérifier le numéro du **compte** donné à `rpgroup`, et la touche dans l’écran F9. |
| Un salaire n’arrive pas | Joueur hors service, compte de l’entreprise vide, ou intervalle non écoulé. |
| Un changement n’a pas d’effet | Relancer `pnpm build` puis le serveur ; en production, `--build`. |

Journaux : dossier `logs/` du serveur, ou `docker compose logs server`. Côté joueur : `resources/mp/logs` dans le dossier de CyberMP.

---

## English

This guide starts from a server installed with the [README](../README.md#installation-1) and ends with a world ready to play: first administrator, organisations, terminals, bank, garages, doors. File settings are described in [Configuration](configuration.md#english).

### First connection

1. Start the server and wait for `CyberRP started` in the log.
2. In the CyberMP client, connect to the server address. On the same machine: `127.0.0.1:2077`. For outside players, open port 2077 for **both TCP and UDP** in the firewall and on the router.
3. In the registration tab, create an account. Name: 3 to 20 unaccented letters, digits, `_`, `.` or `-`. Password: 8 to 128 characters.
4. Create a character: identity, origin, appearance.

### Naming the first administrator

`rpgroup` expects the **account** id, which is not the id of the online player. On a new database, the first account created is normally number 1. To check it with Docker, in PowerShell 7 or bash:

```bash
docker compose -f docker-compose.dev.yml exec cyberrp-db sh -c 'MYSQL_PWD=$MARIADB_ROOT_PASSWORD mariadb -uroot $MARIADB_DATABASE -e "SELECT account_id, username FROM local_credentials"'
```

Then open the server console:

```bash
docker attach cybermp-freeroam-dev
```

With the production image, use `docker compose attach server`. Without Docker, the console is the window running the server. Type:

```text
rpgroup 1 superadmin
```

Leave the Docker console with **Ctrl+P** then **Ctrl+Q**: Ctrl+C would stop the server.

In game, **F7** opens the admin menu. A player's sheet shows their account id, which is all you need to name the next administrators. Naming always goes through the console.

### F7 menu

| Family | Pages |
|---|---|
| Players | Player list and one sheet per player |
| Movement | Me, Coordinates, Places, Tags |
| World | Time & weather, Entities, Doors |
| Items | Items, Vehicles, Owned |
| Economy | Accounts, Machines, Terminals, Garages, then the organisations |
| ITP | Camera |
| Announcements | Server, Player |

**Commands** lists the chat commands.

### Setting up the world

Follow this order: terminals and private garages need an existing organisation.

#### 1. Organisations

**F7 → Economy → New organisation**.

| Type | Use | Salary | Account |
|---|---|---|---|
| Company | Job with duty, bills, vehicles | Paid from the organisation account | Opened at creation, empty |
| Free job | Job open to everyone | Created by the server | None |
| Faction | Group without duty | None | Opened at creation, empty |

**Authority (fines)** lets a company, such as the police, give fines.

Write one grade per line, lowest first, as `name;salary;right,right`:

```text
Recruit;200
Officer;400;invoice,fine
Captain;800;recruit,promote,fire,announce,invoice,fine,account,salaries
```

| Right | Allows |
|---|---|
| `recruit` | Offering a job to someone nearby |
| `promote` | Changing a member's grade |
| `fire` | Dismissing a member |
| `announce` | Publishing an announcement |
| `invoice` | Sending an invoice |
| `fine` | Giving a fine (company with authority) |
| `account` | Managing the account and paying the organisation's bills |
| `salaries` | Setting salaries (company) |

The highest grade has every right. Outside factions, a right only works while on duty.

A company pays salaries from its own account. **With no money in it, salaries are not paid**, and a missed payment is not made up later. Credit the account in step 3.

Finally, add the members and the boss in the organisation sheet.

Closing an organisation requires an empty account. Closing cancels the invoices and fines still due, both those it issued and those it owes. Bills left due by an organisation closed earlier are cancelled when the server starts.

#### 2. Terminals

Players manage their organisation on a computer in the world. Stand in front of one, within 3 metres and in dimension 0, then open **F7 → Economy → Terminals**:

- **Organisation terminal**: pick the organisation. It is used for duty, members, account, bills and vehicles.
- **Job agency**: players find free jobs there. Place at least one if the server offers such jobs.

#### 3. Bank

Every drop point in the game is an ATM from the first start: there is nothing to place.

- **Economy → Machines**: enable, disable, turn into a counter, or go there. Turn the machines you want into counters to offer full banking services.
- **Economy → Accounts**: search by `MB-XXXX-XXXX` number or character name, read the journal, adjust a balance. The amount is a non-zero whole number, negative to debit; a reason is required.
- **Company account**: open an account without an organisation, with at least one holder. An account must be empty before it can be closed.

#### 4. Garages

**F7 → Economy → Garages**.

1. Aim at the garage computer: it becomes the terminal.
2. Stand where vehicles should come out, while staying close to the computer.
3. Give a name and a number of places, pick public or private. A private garage belongs to a character or an organisation.
4. To refine it, stand at the right spot and use **Spawn point here**. **Place a terminal here** links one more computer to the same garage.

Removing a garage sends its vehicles to the impound.

#### 5. Vehicles

**F7 → Items → Owned** gives a vehicle to a character or an organisation, and finds a vehicle by plate, model, character or organisation. Its sheet lets you lock it, go to it, bring it, store it, send it to the impound or the repair shop, change the lock, manage co-owners and chips, or delete it.

**Items → Vehicles** only spawns a temporary vehicle.

#### 6. Doors

**F7 → World → Doors**: aim at a door, read it, then pick a character, or an organisation with a minimum rank. See [Doors](../resources/cyberrp/README.md#doors).

### Checks before opening

- [ ] A non-administrator account connects and creates a character.
- [ ] It receives the money and items of its origin.
- [ ] It withdraws money from an ATM.
- [ ] It takes a job, goes on duty and receives a salary (`jobs.payIntervalMinutes`).
- [ ] It takes a vehicle out of a garage and stores it.
- [ ] An assigned door stays closed for it.
- [ ] A backup has been made and restored once.

### Going to production

1. Replace the two passwords in `.env` **before** the first start. MariaDB only reads them when it creates the database: changing the file later does not change the database.
2. Keep `identityProvider` on `local`. The `dev` mode is refused in production.
3. Run `node tools/setup-itp.mjs …` on that machine: the image includes the files present in `resources`.
4. Build and start:

   ```bash
   docker compose up -d --build
   ```

5. Open port 2077 only, for TCP and UDP. This Compose file does not publish the database, and it should stay that way.

`pnpm run docker` does not rebuild an existing image: keep `--build` after a code or configuration change.

### Backup and restore

The whole server state lives in two places: the MariaDB database (`.local-data/cyberrp-db`) and `.local-data/character-profiles`. That folder is not in git: never run `git clean -x`.

Back up while the server is running (add `-f docker-compose.dev.yml` after `docker compose` in development):

```bash
docker compose exec cyberrp-db sh -c 'MYSQL_PWD=$MARIADB_ROOT_PASSWORD mariadb-dump -uroot --single-transaction $MARIADB_DATABASE > /tmp/cyberrp.sql'
docker compose cp cyberrp-db:/tmp/cyberrp.sql ./cyberrp.sql
```

Also copy `.local-data/character-profiles`. The SQL file contains the players' accounts: do not publish it.

Restoring replaces the current data. Stop the server first, but not the database:

```bash
docker compose stop server
docker compose cp ./cyberrp.sql cyberrp-db:/tmp/cyberrp.sql
docker compose exec cyberrp-db sh -c 'MYSQL_PWD=$MARIADB_ROOT_PASSWORD mariadb -uroot $MARIADB_DATABASE < /tmp/cyberrp.sql'
docker compose start server
```

### Updating

Make a backup, then:

```bash
git pull
pnpm install
pnpm build
```

Then restart the development server, or run `docker compose up -d --build` in production. The database schema updates itself at startup. Keep all `cyberrp*` resources at the same version.

### Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `Invalid CyberRP configuration:` | Unknown key or out-of-range value. The log lists each key involved. |
| `Invalid origin configuration:` | Same check for `cyberrp-origins.config.json`. |
| The server stops after six database connection attempts | The database is down, or `CYBERRP_DB_HOST` is wrong: `cyberrp-db` inside Docker, `127.0.0.1` outside. |
| Database access denied | The `.env` password changed after the database was created. Put the old one back, or change the one in the database. |
| `hotreload: ITP archive` | Third-person files are missing: step 3 of the [installation](../README.md#installation-1). |
| Outside players cannot connect | Port 2077 must be open for TCP **and** UDP. |
| F7 does not open | Check the **account** number given to `rpgroup`, and the key in the F9 screen. |
| A salary does not arrive | Player off duty, empty company account, or interval not over yet. |
| A change has no effect | Run `pnpm build` again, then restart the server; in production, use `--build`. |

Logs: the server's `logs/` folder, or `docker compose logs server`. On the player's side: `resources/mp/logs` in the CyberMP folder.
