# Holo map

[Français](#français) · [English](#english)

## Français

Cet outil transforme la carte 3D de Cyberpunk 2077 en données pour la carte holographique de CyberRP : sol, bâtiments et contours des quartiers. Il lit seulement l’installation du jeu.

**Résultat :** le dossier `resources/cyberrp/browser/public/holo-map/`, avec `manifest.json`, `meshes.glb`, `cubes.bin` et `districts.json`. Il est dans le dépôt : relancer l’outil n’est utile qu’après une mise à jour du jeu ou un changement de format.

**Prérequis :** Cyberpunk 2077, WolvenKit 10, le SDK .NET 10 et Node 22. Le jeu s’indique avec `--game` ou `CP2077_DIR`, WolvenKit avec `--wolvenkit` ou `WOLVENKIT_DIR`.

**Lancement :** d’abord l’extracteur, puis `node tools/holo-map/build.mjs`, depuis la racine du dépôt. Les tests se lancent avec `node --test "tools/holo-map/test/*.test.mjs"`. Les options et les formats de fichier sont détaillés dans la partie anglaise.

## English

Offline pipeline that turns the native 3D map of Cyberpunk 2077 (`base\entities\cameras\3dmap\`) into
the data of the CyberRP holo map: ground meshes, building cubes and district outlines. It only reads
the game install. The output is committed, so players and other developers never need to run it: run
it again only after a game patch or to change the formats.

Output (committed), in `resources/cyberrp/browser/public/holo-map/` (about 5.2 MB):

- `manifest.json`: version, bounds, cube count and the file names below.
- `meshes.glb`: terrain, roads, metro, cliffs and water (about 1.1 MB).
- `cubes.bin`: the 255,532 building cubes (about 4.1 MB).
- `districts.json`: 8 districts and 16 sub-districts with their French and English names.

All four sit directly in the folder because the CyberMP server sends only the files listed in
`resources/cyberrp/resource.toml`, by one-level glob: it lists `./browser/dist/holo-map/*`. The total
must stay under 10 MB; `build.mjs` fails above that.

### Requirements

- A Cyberpunk 2077 install (2.x with Phantom Liberty). It is found in the GOG registry, then at the
  default Steam and Epic paths. Otherwise pass `--game <dir>` or set `CP2077_DIR`.
- [WolvenKit](https://github.com/WolvenKit/WolvenKit) 10 (tested with 10.0.0-beta.1), unpacked. The
  extractor loads its DLLs and native texture library. The default is
  `C:\Games\WolvenKit-10.0.0-beta.1`; otherwise pass `--wolvenkit <dir>` or set `WOLVENKIT_DIR`, for
  both the build (`-p:WolvenKitDir=<dir>` also works) and the run.
- .NET 10 SDK.
- Node 22 with `@gltf-transform/*` and `meshoptimizer` (`pnpm install` at the repo root provides them).

### Run

From the repo root:

```powershell
dotnet build tools/holo-map/extractor -c Release
dotnet tools/holo-map/extractor/bin/Release/net10.0/HoloMapExtractor.dll
node tools/holo-map/build.mjs
```

1. The extractor (under a minute) reads `3dmap_view.ent` and chains each component's
   `localTransform` through `parentTransform` → `bindName` up to the root, in game axes. It writes
   `tools/holo-map/.out/` (git-ignored, or `--out <dir>`):
   - `<layer>.glb` for `terrain`, `roads`, `roads_borders`, `metro`, `cliffs` and `water`, exported by
     WolvenKit `MeshTools.ExportMeshWithoutRig` (LOD 0, glTF axes, mesh-local), and `layers.json`:
     the world position and quaternion (i, j, k, r) of the component that draws each mesh;
   - `cubes/<district>.rgba16` (the base mip of `base\fx\textures\3dmap\static\<district>_data.xbm`,
     raw `R16G16B16A16_UNORM` texels, row-major) and `cubes/<district>.json` (`width`, `height`,
     `TransMin`, `TransMax`, `CubeSize` of its `3dmap_triangle_soup.mesh` material, and `position`,
     the world position of its `<district>_data` component). `nw4` and `sw1` have no `TransMin` and
     no component: the game does not draw them, they are skipped;
   - `triggers.json`: `[{ id, points: [[x, y], …] }]`, the outline of every
     `gameStaticTriggerAreaComponent` named `<id>_trigger`, in world space. `*_trigger_backup`, `ncx`
     (inside Morro Rock) and `worldmap_sub` (a copy of Dogtown) are skipped.
2. `build.mjs` (a few seconds) writes the four files and prints each size. `--work <dir>` reads
   another extractor output; `--position-bits <n>` (default 16) sets the mesh position quantization.

### Formats

Game axes are x east, y north, z up. three.js axes are game (x, y, z) → (x, z, −y), and a game
quaternion (i, j, k, r) → (i, k, −j, r).

#### `manifest.json`

```json
{
  "version": 1,
  "bounds": { "min": [x, y, z], "max": [x, y, z] },
  "cubes": { "count": 255532, "file": "cubes.bin", "maxHalf": 305.6 },
  "meshes": "meshes.glb",
  "districts": "districts.json"
}
```

`bounds` is the box of the cube centres, in game space: the quantization grid of `cubes.bin`.

#### `cubes.bin`

Little-endian, no header, 16 bytes per cube, `cubes.count` cubes. Each cube is an oriented box,
centre ± half-extent along its rotated axes, in game space:

| Offset | Type   | Value                                   |
| ------ | ------ | --------------------------------------- |
| 0      | u16 ×3 | centre x, y, z, quantized over `bounds` |
| 6      | u16 ×3 | half-extent x, y, z over `[0, maxHalf]` |
| 12     | i8 ×4  | quaternion x, y, z, w × 127             |

Dequantize (`dequantizeCubes` in `lib/cubes.mjs`, the formula the browser must use):

```
centre[a]  = bounds.min[a] + u16 / 65535 × (bounds.max[a] − bounds.min[a])
half[a]    = u16 / 65535 × cubes.maxHalf
quaternion = i8 / 127            (normalize before use)
```

The error is at most (span / 65535) / 2 on a centre (about 9 cm), maxHalf / 131070 on a
half-extent and 0.5 / 127 on a quaternion component.

The cubes come from the `*_data.xbm` textures, width 3H and height H. The texel at (row, column)
of block 0 (columns 0…H−1) and the texels at the same row and column + H, column + 2H describe one
cube; a block-0 texel with alpha 0 is empty. With v the UNORM value / 65535:

- centre = lerp(`TransMin`, `TransMax`, v) + the `*_data` component position (block 0);
- quaternion xyzw = 2v − 1, normalized (block 1);
- half-extent = v × `CubeSize` (block 2).

#### `meshes.glb`

One scene, one node per layer named `terrain`, `roads` (with `roads_borders`), `metro`, `cliffs` and
`water`, one triangle primitive each with `POSITION` only (no normal, UV or material). Positions are
already in three.js axes with each component transform applied: roads and metro turned 180° about
Y, terrain and water 2 m down, cliffs moved to the Pacifica/Dogtown coast. Compressed with
`EXT_meshopt_compression` and `KHR_mesh_quantization` (16-bit positions, dequantized by each node's
scale and translation): load it with a meshopt decoder (three.js `GLTFLoader.setMeshoptDecoder`).

#### `districts.json`

```json
[{ "id": "kabuki", "parent": "watson", "name": { "fr": "Kabuki", "en": "Kabuki" }, "points": [[x, y], …] }]
```

Game x/y, rounded to 0.1 m. `parent` is `null` for the 8 districts. Ids and names come from
`district-names.json`: the official names of the game (onscreens localization, keys 10945–10967,
87524 and 94156). `build.mjs` fails on a trigger missing from the table.

### Tests

```powershell
node --test "tools/holo-map/test/*.test.mjs"
```
