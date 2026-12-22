# Garment catalog

[Français](#français) · [English](#english)

## Français

Cet outil prépare les vêtements proposés à la création du personnage : pour chacun, la liste des éléments à afficher sur le mannequin. Il lit seulement l’installation du jeu.

**Résultat :** `resources/cyberrp-appearance/client/src/game/puppet-outfits.json`. Le fichier est dans le dépôt : relancer l’outil n’est utile qu’après une mise à jour du jeu ou du catalogue administrateur.

**Prérequis :** Cyberpunk 2077, WolvenKit 10 et le SDK .NET 10. Le jeu s’indique avec `--game` ou `CP2077_DIR`, WolvenKit avec `--wolvenkit` ou `WOLVENKIT_DIR`.

**Lancement :** les commandes de la partie anglaise, depuis la racine du dépôt. Compter environ deux minutes. Un vêtement n’est retenu que si ses versions homme et femme existent. Les vêtements déjà présents sont gardés tels quels, et ceux écartés sont listés dans `tools/garment-catalog/.out/dropped.tsv`.

## English

Offline pipeline that builds the puppet fitting recipe of every garment the character creation offers.
It only reads the game install. The output is committed, so players and other developers never need to
run it. Run it again only after a game patch, or after the admin catalog changes.

Input: the garment ids come from `resources/cyberrp/shared/admin-catalog.json`, the one list of
obtainable items, generated from TweakDB by `tools/item-icons` (`build-admin-catalog.mjs`). Its clothing
categories give the wardrobe area (`resources/cyberrp/shared/wardrobe-garments.ts`). The inventory
resolves the same areas from `inventory-catalog.json`.

Output (committed): `resources/cyberrp-appearance/client/src/game/puppet-outfits.json`: record →
`{ female, male }` mesh components that the creation puppet copies to try a garment on. The creation
offers every admin catalog garment that has a recipe.

### Requirements

The requirements are the same as for `tools/item-icons`:

- a Cyberpunk 2077 install, found in the GOG registry, then at the default Steam and Epic paths
  (or `--game <dir>` / `CP2077_DIR`);
- WolvenKit 10, unpacked (default `C:\Games\WolvenKit-10.0.0-beta.1`, or `--wolvenkit <dir>` /
  `WOLVENKIT_DIR`);
- the .NET 10 SDK.

### Run

From the repo root:

```powershell
dotnet build tools/garment-catalog/extractor -c Release
dotnet tools/garment-catalog/extractor/bin/Release/net10.0/GarmentCatalog.dll
```

It takes about 2 minutes, mostly to load TweakDB. It prints the count per area and why garments got
no recipe. The full list of left-out records is in `tools/garment-catalog/.out/dropped.tsv`
(git-ignored).

### Rules

1. Garments: the admin catalog items of the categories `headwear`, `eyewear`, `jackets`, `shirts`,
   `legwear`, `footwear` and `outfits`. Each must be a `gamedataClothing_Record` in
   `r6/cache/tweakdb.bin`, and its `equipArea` must match its category:

   | equipArea                   | category   | area          |
   |-----------------------------|------------|---------------|
   | `EquipmentArea.HeadArmor`   | headwear   | `head`        |
   | `EquipmentArea.FaceArmor`   | eyewear    | `face`        |
   | `EquipmentArea.ChestArmor`  | jackets    | `outer_chest` |
   | `EquipmentArea.InnerChest`  | shirts     | `inner_chest` |
   | `EquipmentArea.LegArmor`    | legwear    | `legs`        |
   | `EquipmentArea.Feet`        | footwear   | `feet`        |
   | `EquipmentArea.Outfit`      | outfits    | `outfit`      |

2. No recipe for:
   - test and debug records (`test`, `debug`, `dummy` or `placeholder` in the id or the entity name);
   - records tagged `HideInUI`;
   - templates without an `entityName` or an `appearanceName`.
3. Fitting: `entityName` is looked up in the item factories (`base\gameplay\factories.csv`, test
   factories excluded), which give the `.ent`. In it, the appearance named
   `<appearanceName>&Male&TPP` (or `&Female&TPP`) names the `.app` file and its appearance. The
   recipe holds that appearance's compiled mesh components:
   - garment, skinned and morph components;
   - disabled components, shadow meshes and empty chunk masks are skipped.

   A garment gets a recipe only when both its male and female recipes can be built.
4. One recipe per look: records with the same `entityName` and `appearanceName` show the same garment.
   These are store, quest, crafting and NPC loadout copies. Only one of them gets a recipe, so the
   creation shows the look once. The kept record is the plain store item (`<Type>_<nn>_<style>_<nn>`),
   then a record that is not a crafting or loadout copy, then the shortest id.

Recipes already in `puppet-outfits.json` are kept as they are. The first 74 were checked in game; to
rebuild the others after a game patch, remove their entries first. A
few of their chunk masks differ from what the archives hold today, for example bit 63, or the masks
of some formal shirts. New garments get a generated recipe.
