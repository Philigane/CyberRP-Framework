# Item icons

[Français](#français) · [English](#english)

## Français

Cet outil transforme les icônes d’inventaire de Cyberpunk 2077 en petites images webp pour les écrans de CyberRP. Il lit seulement l’installation du jeu. Les résultats sont dans le dépôt : le relancer n’est utile qu’après une mise à jour du jeu ou un changement de règles.

**Prérequis :** Cyberpunk 2077, WolvenKit 10, le SDK .NET 10 et Node 22. Le jeu s’indique avec `--game` ou `CP2077_DIR`, WolvenKit avec `--wolvenkit` ou `WOLVENKIT_DIR`.

**Lancement des icônes :** l’extracteur, puis `build-webp.mjs`, puis `pack-atlas.mjs`, depuis la racine du dépôt.

L’extracteur produit aussi d’autres données :

| Option | Résultat |
| --- | --- |
| `--items` | Catalogue des objets du menu administrateur, avec `build-admin-catalog.mjs` |
| `--vehicles` | Catalogue des véhicules, avec `build-vehicle-catalog.mjs` |
| `--holster-meshes` | Modèles des armes portées |
| `--eyeglow-build` | Archive de la lueur des yeux |
| `--voicerange-build` | Archive du cercle de portée de la voix |
| `--interactions-build` | Archive des interactions |
| `--upperbody-build` | Archive des gestes du haut du corps |
| `--emote-catalog` | Catalogue des emotes |

Certaines de ces archives contiennent des éléments de mods tiers ou en dérivent. Demander l’accord de leurs auteurs avant de les redistribuer. La partie anglaise détaille chaque commande, les règles de choix et les contrôles.

## English

Offline pipeline that turns the inventory icons of Cyberpunk 2077 `Items.*` records into small webp
files for the CyberRP browser UI. It only reads the game install. The output is committed, so
players and other developers never need to run it: run it again only after a game patch or to
change the rules.

Output (committed):

- `tools/item-icons/icons/*.webp`: one file per distinct icon, at most 128×128 px and 8 KB (about
  2,400 files, 8.5 MB). They are the input of the packer and are not shipped.
- `tools/item-icons/icons-v1.json`: record id → file, the input of the packer.
- `resources/cyberrp/browser/public/item-atlas/sheet-<n>.webp`: the icons packed into sheets of
  16×16 cells of 128×128 px (2,048×2,048 px, transparent background, each icon centred in its cell).
  Currently 10 sheets, about 8.8 MB.
- `resources/cyberrp/browser/src/generated/item-icons.json`: the manifest (version 2), record id →
  sheet and cell.

Why sheets: the CyberMP server sends the game only the files listed in `resources/cyberrp/resource.toml`
(no recursion in sub-folders), one entry per file. With 2,400 individual icons the resource took
26 s to load instead of 2 s, the database connection timed out, and CyberRP did not start. A few
big files avoid that. `resource.toml` lists `./browser/dist/item-atlas/*`.

### Requirements

- A Cyberpunk 2077 install (2.x with Phantom Liberty). It is found in the GOG registry, then at the
  default Steam and Epic paths. Otherwise pass `--game <dir>` or set `CP2077_DIR`.
- [WolvenKit](https://github.com/WolvenKit/WolvenKit) 10 (tested with 10.0.0-beta.1), unpacked. The
  extractor loads its DLLs and native texture library. The default is
  `C:\Games\WolvenKit-10.0.0-beta.1`; otherwise pass `--wolvenkit <dir>` or set `WOLVENKIT_DIR`, for
  both the build (`-p:WolvenKitDir=<dir>` also works) and the run.
- .NET 10 SDK.
- Node 22 with `sharp` (`pnpm install` at the repo root provides it; otherwise pass
  `--sharp <sharp package dir>` or set `SHARP_PATH`).

### Run

From the repo root:

```powershell
dotnet build tools/item-icons/extractor -c Release
dotnet tools/item-icons/extractor/bin/Release/net10.0/ItemIconExtractor.dll
node tools/item-icons/build-webp.mjs
node tools/item-icons/pack-atlas.mjs
```

1. The extractor (about 2 minutes, mostly loading TweakDB):
   - resolves the icon of every `Items.*` item record;
   - crops each distinct icon once from the highest-resolution atlas texture.

   It writes `tools/item-icons/.out/` (git-ignored), which holds:
   - `png/`: the crops;
   - `map.json`: record → png, type and rule, plus the unresolved records;
   - `unresolved.tsv`: the unresolved records with the fields used by the rules.
2. `build-webp.mjs`:
   - converts the PNGs to webp: fit inside 128 px, quality 75, then lower quality and size until each
     file is 8 KB or less;
   - deletes webp files that are no longer referenced;
   - writes `icons-v1.json`.
3. `pack-atlas.mjs` (about 2 minutes):
   - reads `icons/*.webp` and `icons-v1.json`, so it can be run alone to change the packing;
   - sorts the distinct files by name and places each once, row by row, 256 per sheet, centred in
     its 128 px cell (webp quality 85, alpha kept);
   - removes sheets that are no longer used;
   - writes the version 2 manifest.

### Item dump

Run the extractor with `--items` to write the full `Items.*` item-record catalog instead of icons:

```powershell
dotnet tools/item-icons/extractor/bin/Release/net10.0/ItemIconExtractor.dll --items
```

This writes `items.json` to `tools/item-icons/.out/` (git-ignored), or to `--out <dir>`.
The JSON array is sorted by full record id and includes item types, categories, equipment areas,
quality, tags, appearance fields, the raw display-name key, and recipe crafting results.
`name` and `nameFr` resolve English and French onscreens localization from installed
`lang_*_text` archives in `archive/pc/content` and `archive/pc/ep1`, including Phantom Liberty
when present. Names prefer the female variant, then the male variant; missing keys or languages
produce `null`. This mode skips all icon/PNG work and does not need the webp or atlas steps.
The default icon mode is unchanged.

### Build the admin catalog

After running `ItemIconExtractor.dll --items`, run from the repo root:

```powershell
node tools/item-icons/build-admin-catalog.mjs
```

Requires Node 22, with no dependencies. Reads `tools/item-icons/.out/items.json` and
`resources/cyberrp/shared/{admin-catalog,inventory-catalog}.json`; updates only those two
catalog JSON files. Paths resolve relative to the script. A custom extractor `--out` directory
must be copied to the default `.out/items.json` first. No icon build is needed.

- Selection requires a nonblank English name and a supported category. Recipes and
  `UIGlamdocCustomizationItem` records are excluded, as are tags `IgnoreInventory`, `DummyPart`,
  `HideInUI`, `Left_Hand`, and `Left_Hand_Retrofix`. `HideInBackpackUI` is allowed only for
  implants and `Gen_CraftingMaterial`. IDs matching
  `/^Items\.(debug|dummy|deprecated|replacer|npc_|cpo_|base_|w_|ma_temp_)|_(test|debug|dummy|npc|temp)(_|$)|Test$/i`
  are excluded (Testera and Shingen_Prototype remain eligible). `_Retrofix` and `_Crafting`
  twins are dropped when their unsuffixed base is selected.
- `WeaponItem` types map to blades (Knife, ShortBlade, Machete, Katana, LongBlade, Sword,
  Chainsword, Axe), melee (Hammer, OneHandedClub, TwoHandedClub, Fists), handguns (Handgun,
  Revolver), smgs (SubmachineGun), rifles (Rifle, PrecisionRifle), shotguns (Shotgun,
  ShotgunDual), snipers (SniperRifle), or heavy (LightMachineGun, HeavyMachineGun), using
  the `Wea_` type prefix. `Cyb_*` weapons are implants; other weapon types and weapons
  named exactly `Fists` are excluded.
- Grenade/Gadget records or `Gad_Grenade` become grenades; ConsumableItem or `Con_*` become
  consumables. Clothing areas HeadArmor, FaceArmor, ChestArmor, InnerChest, LegArmor, Feet,
  and Outfit map respectively to headwear/head, eyewear/face, jackets/outer_chest,
  shirts/inner_chest, legwear/legs, footwear/feet, and outfits/outfit. Other clothing areas
  are excluded. `Cyberware`/`Cyb_*` become implants, `Prt_*` become mods except excluded
  `Prt_Fragment`, `Gen_CraftingMaterial` becomes crafting, Gen_Junk/Gen_Jewellery/Gen_Tarot
  become junk, and Gen_Misc/Gen_Readable become misc. Gen_MoneyShard and unknown types
  are excluded.
- Every existing admin entry retains its id and image, even if excluded above. Categories
  are recomputed when possible; legacy weapons/clothes use type/area, supported categories
  remain, and unclassifiable legacy entries fall back to misc with a warning. Names use
  English/French game localization, normalize whitespace, and preserve Unicode. Missing
  English localization on retained entries keeps the old name with a warning. Duplicate
  English names (case-insensitive) receive ` (<id without Items.>)` in both available languages.
- Admin ids omit `Items.`. Items sort by melee, blades, handguns, smgs, rifles, shotguns,
  snipers, heavy, grenades, consumables, headwear, eyewear, jackets, shirts, legwear, footwear,
  outfits, implants, mods, crafting, junk, misc, then English name and id. Items use one
  compact object per line; vehicles, locations, and their positions remain untouched.
- Inventory expectations are weapon/3/nonstackable/1 for weapons;
  consumable/0.2/stackable/20 for grenades and consumables; clothing/1/nonstackable/1 plus
  the area above for clothing; misc/0.05/stackable/999 for crafting; and
  misc/0.5/stackable/99 for junk. Implants, mods, and misc have no expectation.
  Resolution matches `server/src/inventory/catalog.ts`: defaults
  (misc, defaultItemWeight, nonstackable, 1), longest matching prefix, then item overrides.
  Only category, area, stackable, and maxStack differences trigger additions; weight alone
  does not, so server weight configuration is not needed. Existing inventory entries are
  never overwritten; conflicts produce warnings. New full `Items.*` overrides append in id
  order, preserving rule order and existing definitions, with two-space JSON formatting.
- The script prints counts for every admin category, the total, inventory overrides added,
  and all warnings. Review warnings before using the regenerated catalogs.

### How an icon is found

`Items.X.icon` is always the generic `UIIcon.ItemIcon`, so it is not used. The real icon is a
`UIIcon.<name>` record (atlas + part). Its name is tried in this order:

| Rule            | Name                                                                                   |
|-----------------|----------------------------------------------------------------------------------------|
| `iconPath`      | the record's `iconPath` flat (cyberware, consumables, mods, junk, …)                   |
| `clothing`      | `clothing_<entityName>_<appearanceName>_<Female\|Male>_`, then `outfit_…`, then any clothing/outfit icon with the same appearance |
| `weapon`        | `weapon_<appearanceResourceName>_<appearanceName or None>__<visualTag or Default>`     |
| `weapon-base`   | `Base_<X>` weapon templates: `weapon_Preset_<X>_Default_None__Default`                 |
| `recipe`        | the icon of the item the recipe crafts (`craftingResult.item`)                         |
| `name`          | `<record name without Items.>`                                                         |
| `undefined`     | world props: `undefined_<entityName>_<appearanceName or None>_`                        |
| `generic-shard` | readables (`ItemType.Gen_Readable`): `undefined_shard_None_`                           |

Coordinates: the crop's Y axis is flipped (`y = H - top*H - h`).
The extracted crops are therefore upside down; `pack-atlas.mjs` flips every icon vertically when it
places it in its sheet cell (`icons/` keeps the raw crops).

Many `undefined_*` icons (and the generic shard) have atlas rects that are thin slices of the atlas
rather than a picture. `build-webp.mjs` drops records of those two rules whose crop is under 24 px
on one side.

About 75% of the records get an icon. The rest are mostly templates and abstract records (`Base_*`,
`Intrinsic`, empty slots), weapon parts, stat shards and shards without their own picture. They are
left out on purpose, with no guessed mapping.

### Manifest

```json
{
  "version": 2,
  "base": "item-atlas/",
  "cell": 128,
  "columns": 16,
  "sheets": ["sheet-0.webp", "sheet-1.webp"],
  "icons": {
    "Items.Preset_Carnage_Default": [0, 37]
  }
}
```

- `icons` maps a TweakDB record id (`Items.…`) to `[sheet index, cell index]`. The cell is counted
  row by row: column = index % columns, row = floor(index / columns). Many records share a cell.
- `base` is the folder of the sheets, relative to the page. The browser is built by vite with
  `base: './'` and `public/item-atlas/` is copied to `item-atlas/` next to `index.html`.
- `version` changes if the format changes.

Resolving an icon in the browser: the sheet is shown at `columns` times the size of a square box
(width and height `columns * 100%`), shifted by `-col * 100%` and `-row * 100%`.

```ts
import manifest from '../generated/item-icons.json'; // path relative to the importing file

export function itemIconCell(recordId: string) {
  const slot = (manifest.icons as unknown as Record<string, [number, number]>)[recordId];
  if (!slot) return undefined;
  const [sheet, index] = slot;
  return {
    src: new URL(manifest.base + manifest.sheets[sheet], document.baseURI).href,
    col: index % manifest.columns,
    row: Math.floor(index / manifest.columns),
  };
}
```

When it returns `undefined` (unknown or unresolved record), show the UI's own placeholder. Also
handle the image `onerror` the same way.


### Holster meshes and types

The client imports `resources/cyberrp/shared/holster-meshes.json` as a fallback for weapons it has never captured. Runtime captures take precedence and are the only entries written to `cyberrp:holsterMeshes`. The table generated on 2026-12-04 covers 710 of the 720 catalog weapons and matches all 8 runtime captures in `tools/item-icons/holster-captures.json` (exported from the client's `cyberrp:holsterMeshes` storage).

The same run writes `resources/cyberrp/shared/holster-types.json` (record to `gamedataItemType` name, e.g. `Wea_Katana`). The client cannot read TweakDB item types at runtime, and weapons in the bag are not in the game inventory, so this table is how it classifies owned weapons to prewarm their holster copies in first person.

From the repository root, with the requirements above installed:

```powershell
dotnet build tools/item-icons/extractor -c Release
dotnet tools/item-icons/extractor/bin/Release/net10.0/ItemIconExtractor.dll --holster-meshes --catalog resources/cyberrp/shared/admin-catalog.json --captures tools/item-icons/holster-captures.json --holster-output resources/cyberrp/shared/holster-meshes.json
pnpm --dir resources/cyberrp/client exec vitest run src/holster.test.ts src/holster-remote.test.ts src/holster-placement.test.ts src/holster-frame.test.ts
pnpm --dir resources/cyberrp/client exec tsc --noEmit --incremental false
```

This mode skips icons and textures. It selects only melee, blades, handguns, smgs, rifles, shotguns, snipers and heavy catalog entries, normalizing ids to `Items.*`. It reads stock base/expansion archives only and never writes to the game install. New input/output paths resolve before switching the working directory to WolvenKit. Use `--game` and `--wolvenkit` as for the icon extractor.

Diagnostics default to `tools/item-icons/extractor/holster-output/` (override with `--out <directory>`):

- `holster-meshes.candidate.json`: sorted record keys, component arrays in decoded order; unresolved and capture-mismatching records are omitted.
- `resolution.txt`: TweakDB appearance fields, available appearance tags, schema metadata, selection rule, component hashes/depot paths, and slot-part preset metadata.
- `unresolved.json`: record-specific failure reasons, also printed to the console.
- `validation.json`: match count, resolved mismatch count, candidate byte size, missing/extra meshes with known depot paths, and `appearanceComparisons` for every available definition of captured records. Exact alternative matches are diagnostic only; captures never drive selection.

The extractor indexes cooked factory CSV rows, resolves entityName to the entity and appearanceResourceName to a factory app or named entity appearance, then selects the app appearance. It collects decoded app components followed by entity components. The [WolvenKit component readers](https://github.com/WolvenKit/WolvenKit/tree/main/WolvenKit.RED4/Archive/IO) expose cooked component buffers as Components; includes must not be added again. ResourcePath.GetRedHash supplies the unsigned RED4 hash even for unresolved path names. WolvenKit mesh constructors supply the default all-bits chunk mask. Decimal hashes and masks remain strings without floating-point conversion.

**Resolution rules still require verification against the installed game.** Explicit non-default appearances take priority when found. Otherwise the extractor matches all record visual tags against each definition's visual and inherited tags, then tries the mapped/template default, literal default, or a sole definition. Entity appearance mappings have no visual-tag field in WolvenKit: tags are read from their referenced app definitions. Schema metadata is logged; it is not interpreted as an appearance-name concatenation rule. When several variants match the visual tags (the game picks one at random), the first in resource order is taken and traced, so the colour may differ from the game's pick until the weapon is drawn once and captured. Entities without appearance mappings can use a factory/direct app path or their own compiled components. Uncompiled part/inheritance graphs remain unresolved.

The next run compares all available app definitions for each capture, including GoG katana, Aldecados bat, Zhuo and Cassidy, and records the exact matches and remaining differences with depot paths. This distinguishes appearance changes from meshes absent from the chosen graph. Slot-part presets and concrete child item metadata are logged, but randomized item-part lists and child attachments are not synthesized: their relationship to the capture must be verified before adding meshes that might already be in compiled components.

Publication permits unresolved records, leaving those weapons to runtime fallback. Every capture whose record **resolved** must match the multiset of hash/appearance/mask triples (order ignored, duplicate counts preserved). A resolved mismatch is removed from the candidate and added to unresolved diagnostics, but still blocks the entire publication attempt with exit code 2; the existing destination is untouched. An empty candidate also blocks publication. Unresolved or out-of-catalog captures are reported separately and do not block otherwise valid output. Captures never seed or overwrite extraction results. The client JSON format is unchanged: default appearance and all-bits masks remain present. Runs report the exact UTF-8 candidate size, also stored as `jsonBytes` in validation.json. Do not commit diagnostic/build outputs.

The existing server RPC schema caps reports at eight meshes per weapon, so reports use the first eight fallback meshes just as they do runtime meshes. Local copies use the complete array. Four supplied captures exceed this cap (Zhuo, Senkoh, Overture and Yukimura); complete remote copies need a separate authorized server schema change.

### Vehicles

`dotnet run --project tools/item-icons/extractor -- --vehicles` reads all `Vehicle.*`
vehicle records, English/French names, type, optional class, tags, affiliation,
manufacturer, model, appearance and entity template into `.out/vehicles.json`, sorted by id.
It is exclusive with `--items` and `--holster-meshes`. Game and WolvenKit installs are read only.
Allow about two minutes for TweakDB loading.

VehicleUIData in WolvenKit 10 contains specifications; the vehicle's `Icon` reference
provides the UIIcon atlas and part. The shared atlas cropper feeds
`build-vehicle-icons.mjs` automatically (Node and sharp required). This corrects the
vertical texture orientation and writes `vehicle-icons/<id without Vehicle.>.webp`,
at most 128 px, using the item quality/8 KB budget. Unresolved icons are omitted.
PNG intermediates and the mapping remain under `.out/`; commit only the webp icons.
Images are imported by Vite, without adding per-vehicle resource.toml entries.

#### Generate the vehicle catalog

Run `node tools/item-icons/build-vehicle-catalog.mjs` after `--vehicles`.
The script updates only `vehicles` in `shared/admin-catalog.json`, one compact entry
per line. `vehicle-legacy.json` freezes the original 39 ids and fallback entries;
current catalog values for these ids are preserved verbatim. Generated entries are
never treated as legacy on subsequent runs, so exclusions remain effective.
`vehicle-exclusions.json` accepts ids with or without `Vehicle.`.
Phantom Liberty vehicles (entity template under `ep1\`) get `"dlc": true`: their models load only
on games with the expansion, and the game cannot spawn them otherwise (checked on 11/12/2026 with
`rpvehcheck`: all 85 failures were `ep1` vehicles). F7 marks them « DLC » and can hide them.
The script copies the icons the catalog uses to
`resources/cyberrp/browser/src/generated/vehicle-icons/`, the folder the page bundles.

Selection requires Car/Bike/Motorcycle and an entity template. Type alone is not
enough (some AVs are Car): id, entity path and tags also reject AV, train, tank,
panzer, trailer, mech, drone, test/debug/dummy/quest, broken/destroyed and decoration
markers. Quest/activity/cutscene prefixes (`q`/`sq`/`mq` with digits, `cs_`, `ma_`,
`mws_`, `sts_`, `ow_`, district-number ids, `vm_`) and E3 variants are excluded.
Categories use class, tags, affiliation, id and entity path: service first, then
bikes, utility (including Supron/Columbus and Kaukaz), offroad/nomad, sport, street.
The installed data has no vehicleClass flat, so tags and entity paths supply it.
Missing localized names fall back to a readable id. Duplicate names gain a variant
suffix in both languages; legacy names remain unchanged. Output sorts by the six
category order, English name, then id. Existing webp files supply new images;
legacy images remain unchanged. Validate with `node --test tools/item-icons/vehicle-rules.test.mjs`.

### Eye glow

The extractor also builds the [eye glow archive](../../resources/cyberrp/eyeglow/README.md)
with `--eyeglow-build <game> <outDir>`. See that recipe for colours and verification.

### Voice range decal

The extractor also builds the [F11 voice range archive](../../resources/cyberrp/voicerange/README.md)
with `--voicerange-build <game> <outDir>`. See that recipe for the effect layout and verification.

### Interactions

Build the interaction archive and its sibling `shared/interactions.json` manifest:

```powershell
dotnet run --project tools/item-icons/extractor -- --interactions-build "<mods dir>" "<game>" resources/cyberrp/interactions
```

The mods directory must contain the extracted `Sit_Anywhere`, `Lean_Anywher` and
`Sit_And_Smok` directories with their archives. WolvenKit is resolved from
`WOLVENKIT_DIR`, or the extractor's usual default. Mod scripts are never executed.
Sit Anywhere and Lean Anywhere provide workspot tree templates; the only copied
mod asset is `sit_smoke\anims\v_sit_smoke_bench.anims`. Credits are in the root README.

The archive contains six generated `cyberrp\interactions\*.workspot` resources:

- `bench` and `couch`: entry 10, seat tag 4, pose 2, exit tag 29 and clip 30,
  smoke tag 19 and smoke loop 20. Both use the same validated bench tree;
  couch placement still needs in-game validation.
- `rail`: the rail template's entry, looping pose and exit, without smoking.
- `wall`: the rail tree with the player clip
  `player_johnny__stand_wall_lean270__arms_crossed_front__01` from
  `q108_05_backalley__player_johnny.anims` as its looping pose. This source has no
  entry/exit clips, so the rail transitions remain. Alignment and those transitions
  need in-game validation before treating wall support as validated.
- `eat`: right-hand take-out then the `bite` tag and pill-to-mouth clip; prop at
  500 ms and instantaneous jump to `bite` at 2000 ms.
- `drink`: Johnny's bottle animation, left-hand prop at 500 ms.

Every pose includes male transitions on the female rig as both cinematic and
loading references. Only V's two rig entries are kept. The generator verifies every
clip, including exit animations and container idles, against each rig's animation
sets; missing clips abort the build. It rereads the packed archive, verifies its
exact file count, bytes and workspot trees, and forbids `base\` and `ep1\` output
paths. Game animation sets remain references, never copied assets. Each successful
build prints the archive SHA-256 and removes its unique staging directory.

### Emote catalogue

`--emote-catalog` writes `resources/cyberrp/shared/workspot-emotes.json`, the animations of the emote
menu, from the game files. Run it again after a game patch:

```
dotnet run --project tools/item-icons/extractor -- --emote-catalog "<game>" resources/cyberrp/shared/workspot-emotes.json --previous resources/cyberrp/shared/workspot-emotes.json --loop-archive resources/cyberrp/emotes/cyberrp_emote_loops.archive --report <report.md> [--compare <punkmp animations-workspots.json>]
```

Rules:

- A `.workspot` is a candidate when one of its `WorkspotTree.FinalAnimsets` targets a V skeleton
  (`player_man_skeleton.rig` or `player_woman_skeleton.rig`). NPC animations are left out: bound to V's
  skeleton they play with a broken body (different rest poses).
- Left out by path or name: `synced` (several characters), `takedown`, `finisher`, `grapple`,
  `disposal`, `boss`, devices (`\devices\`, `device`, `turret`, `minigame`), doors (`singledoor`,
  `doubledoor`, `\doors\`), vehicles (`vehicle`, `\av_`, `veh_`, `zodiac`), `swim`, `fpp`, `sex`, and every
  path listed in `tools/item-icons/emote-exclude.txt` (add a line there for an animation that misbehaves in game).
- Category from the file name tokens, first match wins: dance; activities (smoke, phone, drink, eat,
  guitar, walk, jog, crawling, concert…); lie; kneel; sit; lean; stand. No match: left out.
- `seconds`: the longest clip the workspot plays, read from its `.anims`; 5 when none can be read.
- Ids: `workspot-` + CRC-32 of the path, `dance` for `player__stand__dance__01`. They never change for a
  path, so saved quick emotes stay valid.
- Phantom Liberty: when the `ep1` archives are not installed, the `ep1\` entries of `--previous` are kept
  as they were.
- The output is sorted by path and identical from one run to the next.
- `--loop-archive <archive>` (give `resources/cyberrp/emotes/cyberrp_emote_loops.archive`) also writes a
  looping copy of each game emote, at `cyberrp\workspots\loop\<id>.workspot`, and marks the entry `"loops": true`.
  The copy turns on `LoopInfinitely` for every sequence that holds an idle, the way the Sit Anywhere and Lean
  Anywhere mods loop a pose: the game then loops it with no idle in between, until it is stopped. The menu's
  « En boucle » plays this copy.
- `emote-exclude.txt` also holds the emotes that do not play in game: an in-game sweep found them (refused, or V
  left within 1.2 s). Checked with a female V.

The report lists the totals per category, every workspot left out with its reason, the entries of
`--previous` that are gone, and with `--compare` the differences with the punkmp list (punkmp marks some
NPC workspots as player ones; those do not animate V).

### Walking smoke animations

Run from the repository root with the original game installation, the matching ITP archive and
the Smoke And Walk author's animation data. Set the three input paths to your local copies.

```powershell
$game = 'C:\Program Files\GOG Galaxy\Games\Cyberpunk 2077'
$itp = 'resources\hotreload\assets\itp\immersive_third_person.archive'
$curves = 'C:\mods\Smoke_And_Wa\bin\x64\plugins\cyber_engine_tweaks\mods\SmokeAndWalkAnimations\curves.json'
dotnet run -c Release --project tools/item-icons/extractor -- --upperbody-build $game $itp $curves resources/cyberrp/upperbody/0000_cyberrp_upperbody.archive
```

Append `--wolvenkit <dir>` to override the local WolvenKit installation.
The builder reads only `curves.json` from Smoke And Walk. Obtain the author's permission before redistribution.
It adds four baked smoking clips and two original game clips for eating and drinking to the sick locomotion set.
The ITP graph applies the right-arm layer (`cyberrp_upper`) first, then the upper-body layer
(`cyberrp_body`), then the ITP body adjustments. The builder checks both switches, the native payloads and
the serialized clips by forward kinematics. A successful build prints wrist errors in mm and a SHA256.
Rebuild when updating ITP.
