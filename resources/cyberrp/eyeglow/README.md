# Eye glow archive

[Français](#français) · [English](#english)

## Français

Cette archive contient 12 effets en boucle qui font luire les yeux, un par couleur : rouge, orange, or, jaune, vert, aqua, cyan, bleu, violet, rose, magenta et blanc. Elle compte 72 fichiers et ne remplace aucun fichier du jeu. Les effets sont dérivés de ressources de CD PROJEKT RED.

**Réglages.** Dans `cyberrp.config.json`, `eyeGlow` contient `intensity` (0 à 1, 0,1 par défaut), `defaultColor` (`cyan`) et `colors`, qui donne une couleur à chaque ressource. Si plusieurs ressources allument les yeux, la plus récente décide de la couleur. Un administrateur peut essayer avec `rpeyeglow <couleur|off> [intensité]` dans F8.

**Reconstruire l’archive.** Il faut le jeu, WolvenKit 10 et le SDK .NET 10. Les commandes sont dans la partie anglaise. L’outil doit afficher `PASS 72 packed CR2W files`. Copier ensuite `cyberrp_eyeglow.archive` dans ce dossier.

## English

The archive contains 12 looping eye effects under `cyberrp\fx\eyes\eye_glow_<color>.effect`,
each with a particle system and four material instances: 72 files total.
It overrides no game file. Effects are derived from CD PROJEKT RED resources.
The material colour multiplier is three times the original; runtime intensity is 0..1.

| Color | RGB |
| --- | --- |
| red | 255, 0, 0 |
| orange | 255, 200, 40 |
| gold | 255, 170, 20 |
| yellow | 255, 255, 0 |
| green | 0, 255, 30 |
| aqua | 0, 255, 150 |
| cyan | 0, 255, 255 |
| blue | 0, 110, 255 |
| purple | 130, 30, 255 |
| pink | 255, 140, 255 |
| magenta | 255, 0, 255 |
| white | 255, 255, 255 |

### Rebuild

Requires .NET 10, WolvenKit 10 and the installed game. From the repository root:

```powershell
dotnet build tools/item-icons/extractor
dotnet run --no-build --project tools/item-icons/extractor -- --eyeglow-build "C:/Program Files/GOG Galaxy/Games/Cyberpunk 2077" "<output>"
Copy-Item "<output>/cyberrp_eyeglow.archive" resources/cyberrp/eyeglow/
```

WolvenKit defaults to `C:\Games\WolvenKit-10.0.0-beta.1`; set `WOLVENKIT_DIR`
or append `--wolvenkit <dir>` to override it. The generator verifies each packed
file and compares restored effects and particles against their original data.
Expect `PASS 72 packed CR2W files`. Relaunch the game to mount a new archive.

### Configuration and SDK

Set `eyeGlow` in `resources/cyberrp/cyberrp.config.json`:

```json
{
  "eyeGlow": {
    "intensity": 0.1,
    "colors": { "cyberrp:map": "cyan", "police": "red", "mobiglass": "blue" },
    "defaultColor": "cyan"
  }
}
```

`intensity` ranges from 0 to 1 (default 0.1, tuned in game to look like the original
game glow; our effects are colour-boosted, so 1 is much brighter). `colors` maps resource names
to the twelve keys above. Missing resources use `defaultColor` (default cyan).
Unknown colours or invalid intensity prevent startup. The default map colour is cyan.

Server resource:

```ts
import { getCyberRP } from '@cyberrp/sdk/server';
const rp = getCyberRP();
rp.eyeGlow.set(player, true); // RPPlayer or numeric player id
const glowing = rp.eyeGlow.isOn(player); // any active resource
rp.eyeGlow.set(player, false);
```

Client resource (local player):

```ts
import { getCyberRP } from '@cyberrp/sdk/client';
const rp = getCyberRP();
rp.eyeGlow.set(true);
rp.on('eyeGlow', on => { /* server-confirmed on/off change */ });
const glowing = rp.eyeGlow.isOn();
rp.eyeGlow.set(false);
```

The SDK uses the calling resource as owner. Each owner has one request per player:
calling `set(true)` again moves it to the newest position without adding a count.
The newest active owner determines the colour. Turning it off or stopping its
resource restores the previous active owner's colour; no owners means no glow.
`isOn` reports whether any owner is active, even at intensity zero. Client calls
are relayed asynchronously, so `isOn()` changes when the server state arrives.
Requests made before a local character is loaded are ignored.

The holo map uses `cyberrp:map`: opening requests glow and closing releases it,
including forced closure and death. Character drop clears all server requests;
client shutdown releases its relayed owners. Effects are attached to both eye
slots, follow the puppet, and are removed on stream-out and resource shutdown.
Pending effects retry when the puppet becomes available. State is shared only
within the player's dimension, including the player themself.

Administrators can use `rpeyeglow <color|off> [intensity]`, for example
`rpeyeglow gold 0.8` or `rpeyeglow off`. It requires the `eyeGlow` permission and
controls the administrator's own character under the reserved `cyberrp:admin`
owner. SDK callers and client requests cannot claim that owner. Turning this
override off restores any active module; it does not forcibly clear other owners.

Visual checks require a game relaunch after installing the archive: map open/close,
all twelve command colours, intensity 0.33 and 1, eyelid occlusion, first/third
person, death and reconnect. With two clients, also check colour visibility,
dimension separation, stream-out and returning to range.
