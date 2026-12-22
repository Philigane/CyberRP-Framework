# Voice range decal archive

[Français](#français) · [English](#english)

## Français

Avec F11, la portée de la voix s’affiche au sol sous la forme d’un cercle rouge pendant 3 secondes. L’archive contient ce cercle pour les portées de 3, 5, 10, 15, 20, 25, 30 et 40 m. Elle ne remplace aucun fichier du jeu. Les effets sont dérivés de ressources de CD PROJEKT RED.

**Reconstruire l’archive.** Il faut le jeu, WolvenKit 10 et le SDK .NET 10. Utiliser l’extracteur de `tools/item-icons` avec `--voicerange-build`, comme indiqué dans la partie anglaise. L’outil doit afficher `PASS 10 packed CR2W files`. Garder `normalThreshold` à 1.

## English

F11 shows the player's voice range as a red ring projected top-down on the ground,
slopes, and the tops of props and vehicles, with a faint red fill inside. It appears at
full size, holds about 1.2 s and is faded out at 3 s. The archive overrides no game file.
Effects are derived from CD PROJEKT RED resources.

| Depot path | Content |
| --- | --- |
| `cyberrp\fx\voice\voice_range_<m>.effect` | one effect per radius bucket: 3, 5, 10, 15, 20, 25, 30, 40 m |
| `cyberrp\fx\voice\voice_range.mi` | red emissive decal material (`decal_emissive_color.mt`), RGB 255, 40, 40, EV 4.5 |
| `cyberrp\fx\voice\voice_range_ring.xbm` | 1024 px BC7 mask with mips: white RGB, ring and ~15% fill in alpha |

Source: `base\fx\quest\q104\av_crashsite\q104_av_warning_zone.effect` and its `.mi`, a
20 x 20 m red emissive warning-zone decal. Each bucket keeps its decal streaming particle,
drops its loop, and has two decal tracks with the same box: `DRM_AllStatic`
(static meshes, terrain, roads) and `DRM_ObjectType` + `ROT_Vehicle`. The box is
2r x 2r wide and max(r, 6 m) tall, centred on the spawn point. `normalThreshold` is 1,
as in the stock effect: in game, 60 hid the whole decal (diagnostic of 17 December).
Timing: 3 s long, fade-in 0.15 s, fade-out 1.8 s, no loop.

The radius is baked into each file: the client spawns the bucket nearest to the
configured range (`resources/cyberrp/client/src/voice-range-decal.ts`).

### Rebuild

Requires .NET 10, WolvenKit 10 and the installed game. From the repository root:

```powershell
dotnet build tools/item-icons/extractor
dotnet run --no-build --project tools/item-icons/extractor -- --voicerange-build "C:/Program Files/GOG Galaxy/Games/Cyberpunk 2077" "<output>"
Copy-Item "<output>/cyberrp_voicerange.archive" resources/cyberrp/voicerange/
```

WolvenKit defaults to `C:\Games\WolvenKit-10.0.0-beta.1`; set `WOLVENKIT_DIR`
or append `--wolvenkit <dir>` to override it. The generator writes the ring PNG
(`<output>/voice_range_ring.png`), imports it as an xbm, then verifies each packed
file: box size per bucket, surfaces, timing, material and texture references, and
the decoded texture alpha (fill, ring, edge). Expect `PASS 10 packed CR2W files`.
The archive bytes differ between runs; the content does not. Relaunch the game to
mount a new archive.

### In-game checks

Flat street, slope, stairs, car roof, props, interiors with a ceiling, day and
night, each range. Keep `normalThreshold` at 1: 60 made the decal invisible.
