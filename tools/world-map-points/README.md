# World map points

[Français](#français) · [English](#english)

## Français

Cet outil liste les lieux fixes de la carte de Cyberpunk 2077 (boutiques, charcudocs, bars, appartements, véhicules à vendre, contrats et activités) pour la carte holographique de CyberRP. Le jeu ne charge ces points qu’autour de V : le client ne peut donc pas les lire pour toute la ville. L’outil lit seulement l’installation du jeu.

**Résultat :** `resources/cyberrp/shared/world-map-points.json`. Le fichier est dans le dépôt : relancer l’outil n’est utile qu’après une mise à jour du jeu.

**Prérequis :** Cyberpunk 2077, WolvenKit 10, le SDK .NET 10 et Node 22. Le jeu s’indique avec `--game` ou `CP2077_DIR`, WolvenKit avec `--wolvenkit` ou `WOLVENKIT_DIR`.

**Lancement :** l’extracteur, puis `build.mjs`, depuis la racine du dépôt. Le contrôle se lance avec `node --test tools/world-map-points/test/points.test.mjs`. Les commandes complètes et les règles de choix sont dans la partie anglaise.

## English

Offline pipeline that lists the static points of interest of the Cyberpunk 2077 world map (shops,
ripperdocs, bars, apartments, vehicles for sale, gigs and activities…) for the CyberRP holo map. The
game registers these map pins only around V, so the client could not read them for the whole city. It
only reads the game install. The output is committed, so players and other developers never need to
run it: run it again only after a game patch.

Output (committed): `resources/cyberrp/shared/world-map-points.json`, sorted by variant, then by id:

```json
[{ "id": "service_points/std_arr_rippdoc_01", "variant": "ServicePointRipperdocVariant",
   "position": { "x": -1070.35, "y": -1272.8, "z": 7.12 } }]
```

The client (`resources/cyberrp/client/src/holo-map/pins.ts`, `completePins`) adds every point to the
holo map, with the kind its `gamedataMappinVariant` gives in `VARIANTS`, so the kind filters and the
server's `holoMap.hiddenKinds` apply. A live native pin of the same kind within 10 m stands for the point.

Source: Cyberpunk 2077 game data © CD Projekt RED, read with the DLLs of
[WolvenKit](https://github.com/WolvenKit/WolvenKit).

### Requirements

The same as for `tools/fast-travel`: a Cyberpunk 2077 install (GOG registry, then the default Steam
and Epic paths, or `--game <dir>` / `CP2077_DIR`), WolvenKit 10 unpacked (default
`C:\Games\WolvenKit-10.0.0-beta.1`, or `--wolvenkit <dir>` / `WOLVENKIT_DIR`), the .NET 10 SDK and Node 22.

### Run

From the repo root:

```powershell
dotnet build tools/world-map-points/extractor -c Release
dotnet tools/world-map-points/extractor/bin/Release/net10.0/WorldMapPointsExtractor.dll
node tools/world-map-points/build.mjs
node --test tools/world-map-points/test/points.test.mjs
```

The extractor (a few seconds) writes `tools/world-map-points/.out/poi-mappins.json` (git-ignored);
`build.mjs` writes the shared file and prints the count per variant.

### Rules

1. Points: the `cookedData` of `base\worlds\03_night_city\_compiled\default\03_night_city.poimappins`
   (`gamePointOfInterestMappinResource`): a world position and a `journalPathHash`. With game 2.x
   that is 554 points.
2. The hash names a `gameJournalPointOfInterestMappin` of `base\journal\cooked_journal.journal`: it is
   the Murmur3 (32-bit, seed `0x5EEDBA5E`) of the entry path, the ids joined with `/` from the root's
   children (`points_of_interest/service_points/std_arr_rippdoc_01`). The variant is the `variant` of
   its `mappinData.typedVariant` (`gamemappinsCommonVariant` or `gamemappinsPhaseVariant`).
3. `id`: the path without `points_of_interest/`; one point per id. Position in game axes (x east,
   y north, z up, metres), rounded to 1 cm.
4. A `FastTravelVariant` point within 10 m of a terminal of `fast-travel-points.json` is left out
   (the terminals are drawn from that file).
5. Quest pins (`03_night_city.mappins`) are left out: they follow the story of one player.
6. Only the `basegame_*` archives are read. Dogtown (Phantom Liberty) points would come from the
   `ep1` archives, absent from the install this was run on.
