# Fast travel terminals

[Français](#français) · [English](#english)

## Français

Cet outil liste les terminaux de voyage rapide de Cyberpunk 2077 pour la page « Lieux » du menu F7. Il lit seulement l’installation du jeu.

**Résultat :** `resources/cyberrp/shared/fast-travel-points.json`, avec 141 des 154 terminaux du jeu. Le fichier est dans le dépôt : relancer l’outil n’est utile qu’après une mise à jour du jeu.

**Prérequis :** Cyberpunk 2077, WolvenKit 10 et le SDK .NET 10. Le jeu est cherché aux emplacements habituels, ou indiqué avec `--game` ou `CP2077_DIR`. WolvenKit s’indique avec `--wolvenkit` ou `WOLVENKIT_DIR`.

**Lancement :** les commandes de la partie anglaise, depuis la racine du dépôt. Compter environ une minute. Le format du fichier et les terminaux écartés y sont aussi détaillés.

## English

Offline pipeline that lists the fast travel data terminals of Cyberpunk 2077 for F7 › Déplacement ›
Lieux. It only reads the game install. The output is committed, so players and other developers never
need to run it: run it again only after a game patch.

Output (committed): `resources/cyberrp/shared/fast-travel-points.json`, sorted by English district,
then by English name:

```json
[{ "id": "cct_cpz_dataterm_02", "name": "Arasaka Tower", "nameFr": "Tour Arasaka",
   "district": "City Center", "districtFr": "Centre-ville", "position": { "x": -1447.89, "y": 43.99, "z": 16.2 } }]
```

The server teleports to a terminal when `teleportLocation` gets `ft:<id>` (type `FastTravelPoint` in
`resources/cyberrp/shared/admin-tools.ts`).

### Requirements

The same as for `tools/holo-map` and `tools/garment-catalog`:

- a Cyberpunk 2077 install with the English and French text languages, found in the GOG registry, then
  at the default Steam and Epic paths (or `--game <dir>` / `CP2077_DIR`);
- WolvenKit 10, unpacked (default `C:\Games\WolvenKit-10.0.0-beta.1`, or `--wolvenkit <dir>` /
  `WOLVENKIT_DIR`);
- the .NET 10 SDK.

### Run

From the repo root:

```powershell
dotnet build tools/fast-travel/extractor -c Release
dotnet tools/fast-travel/extractor/bin/Release/net10.0/FastTravelExtractor.dll
```

It takes about a minute. It prints the count per district and the records that no world sector
places. `--repo <dir>` writes into another checkout.

### Rules

1. Terminals: the `gamedataFastTravelPoint_Record` records of `r6/cache/tweakdb.bin` named
   `FastTravelPoints.*`, metro stations (`subwayStation`) left out. `id` is the record name without
   `FastTravelPoints.`.
2. Only the records placed in the world are kept: a `DataTerm` entity of a world sector
   (`*.streamingsector` that references `base\gameplay\devices\fast_travel\`) whose
   `linkedFastTravelPoint.pointRecord` is the record. With game 2.x that is 141 of the 154 records;
   the others are test and legacy records (`gym_tech_gmpl_*`, `WatsonMain`…) and `wat_lch_dataterm_08`.
3. `position`: the arrival point of the terminal, the `worldStaticMarkerNode` of the
   `always_loaded_*` sectors with `term` in its debug name nearest to the terminal node, about 1 m in
   front of it. The extractor fails if none is within 3 m. Game axes: x east, y north, z up, metres,
   rounded to 1 cm.
4. `name`: the `displayName` LocKey of the record; `district`: the `localizedName` LocKey of its
   district, followed up `parentDistrict` to the top (Little China → Watson). Both are read from the
   `onscreens` localization of `en-us` and `fr-fr` (female variant, else male).

The browser test `resources/cyberrp/browser/test/admin-fast-travel.test.tsx` checks the file: at least
80 terminals, none at the origin, all inside the bounds of the holo map
(`resources/cyberrp/browser/public/holo-map/manifest.json`).
