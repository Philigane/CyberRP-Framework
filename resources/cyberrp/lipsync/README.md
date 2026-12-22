# cyberrp_lipsync.archive

[Français](#français) · [English](#english)

## Français

Cette archive contient les graphes d’animation du visage qui permettent à CyberRP d’ouvrir la mâchoire de V et des PNJ depuis un script. CyberMP l’envoie à chaque joueur : il n’y a rien à installer.

**Ne pas y ajouter les fichiers `.ent` du joueur** : ils cassent la caméra à la troisième personne.

**Crédit.** La méthode vient de LS1, d’Edgemodders ([REDcode](https://github.com/edgemodders/REDcode)). Les graphes d’origine appartiennent à CD PROJEKT RED.

**Limite connue.** Toutes les 10 à 12 secondes, l’animation de repos du visage peut reprendre un instant le dessus.

La partie anglaise donne la liste des graphes et la méthode de reconstruction.

## English

Facial animation graphs that let CyberRP open the jaw of V and NPCs from script,
through `ApplyFeature(target, 'edgefab_lipsync', AnimFeature_Bump)`
(`direction` = jaw opening 0..1, `source` = envelope, `intensity` = 0).

CyberMP serves this file to every client through the `file` list of
`../resource.toml`, so no manual install is needed.

Contents (CDPR graphs, transformed with the LS1 recipe):

- `base\animations\facial\_facial_graphs\man_average_sermo.animgraph`
- `base\animations\facial\_facial_graphs\woman_average_sermo.animgraph`
- `base\animations\facial\_facial_graphs\pma_paperdoll_sermo.animgraph` (male V)
- `base\animations\facial\_facial_graphs\player_woman_paperdoll_sermo.animgraph` (female V)
- `player_man_photomode_sermo.animgraph` (unchanged)

Never add player `.ent` files here: they override Immersive Third Person's
`player_ma_fpp.ent` / `player_wa_fpp.ent` and break its third-person camera.

Credits: graph transformation from LS1 by Edgemodders
(REDcode, revision 195e5d3c4475100210f351b6e1262a4812c0a867). Source assets
belong to CD PROJEKT RED. The rebuild method is below.

### Rebuild

Add the feature `edgefab_lipsync`, class `animAnimFeature_Bump`, to `animFeatures`. Then, before
the Sermo node of each graph, chain six `FloatTrackModifier` nodes in `Add` mode, each fed by its
own `FloatInput` node:

| Track | Input group | Input name |
| --- | --- | --- |
| `jaw_mid_openLipsyncPoseOutput` | `None` | `edgefab_jaw` |
| `jaw_mid_openLipsyncPoseOutput` | `edgefab_lipsync` | `direction` |
| `lipSyncEnvelope` | `None` | `edgefab_envelope` |
| `lipSyncEnvelope` | `edgefab_lipsync` | `source` |
| `jaw_mid_openAnimOverrideWeight` | `None` | `edgefab_override` |
| `jaw_mid_openAnimOverrideWeight` | `edgefab_lipsync` | `intensity` |

Add the new nodes to `nodesToInit` only in the graphs that already use that list. The original
script is
[build-jaw.mjs](https://github.com/edgemodders/REDcode/blob/195e5d3c4475100210f351b6e1262a4812c0a867/tools/probes/lipsync-live/build-jaw.mjs).

### Known limit

Every 10 to 12 s the game plays a short facial idle
on V (FacialMixerSlot, upstream of our Add modifiers). While the jaw is held
between about 0.2 and 0.6, it shows as 2-3 s of jaw going up and down, lower
than usual. Lowering jaw_mid_openAnimOverrideWeight (intensity -1) hides it
but hands the jaw back to the game, so our opening is lost. A real fix needs a
graph change (Override instead of Add, or muting the facial mixer while V talks).
