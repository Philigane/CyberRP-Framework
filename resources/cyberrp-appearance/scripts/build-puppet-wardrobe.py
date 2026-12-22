"""Generate fitting recipes from REDmod item records and WolvenKit APP exports.

Usage: python build-puppet-wardrobe.py <REDmod items directory> <APP JSON directory>
"""

import argparse
import json
from pathlib import Path
import re

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("items", type=Path)
parser.add_argument("apps", type=Path)
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]


def load(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def value(field):
    return field.get("$value") if isinstance(field, dict) else field


def normalize(name):
    return re.sub("_+", "_", name).strip("_")


def components(appearance):
    compiled = (appearance.get("compiledData") or {}).get("Data") or {}
    parts = []
    for chunk in compiled.get("Chunks", []):
        kind = {
            "entGarmentSkinnedMeshComponent": "garment",
            "entSkinnedMeshComponent": "skinned",
            "entMorphTargetSkinnedMeshComponent": "morph",
        }.get(chunk["$type"])
        if not kind or not chunk.get("isEnabled", 1):
            continue
        resource = value(chunk.get("morphResource" if kind == "morph" else "mesh", {}).get("DepotPath"))
        mask = str(chunk["chunkMask"])
        if not resource or "shadow_meshes" in resource or not int(mask):
            continue
        skinning = (chunk.get("skinning") or {}).get("Data") or {}
        parts.append({
            "kind": kind,
            "name": value(chunk["name"]),
            "resource": resource,
            "variant": value(chunk["meshAppearance"]),
            "mask": mask,
            "bind": value(skinning.get("bindName", "root")),
        })
    return parts


config = load(root / "cyberrp-appearance.config.json")
records = sorted({
    garment["record"] for outfits in config["outfits"].values() for garment in outfits
})
names = {record.removeprefix("Items.") for record in records}
appearances = {}
definition = re.compile(r"(?m)^([\w.]+)\s*(?::\s*[\w.]+)?\s*\{([\s\S]*?)^\}")
for path in sorted(args.items.rglob("*.tweak")):
    for name, text in definition.findall(path.read_text(encoding="utf-8-sig", errors="replace")):
        if name in names:
            match = re.search(r'appearanceName\s*=\s*"([^"]+)"', text)
            if match:
                appearances[name] = match[1]

apps = {}
for path in sorted(args.apps.rglob("*.app.json")):
    data = load(path)["Data"]["RootChunk"]
    apps[path.name.removesuffix(".app.json")] = {
        normalize(value(entry["Data"]["name"])): entry["Data"]
        for entry in data.get("appearances", []) if entry.get("Data")
    }

result = {}
for record in records:
    name = appearances.get(record.removeprefix("Items."), "")
    stem = max((key for key in apps if name.startswith(key + "_")), key=len, default="")
    if not stem:
        raise SystemExit(f"No item appearance export for {record} ({name})")
    choices = apps[stem]
    wanted = normalize(name[len(stem):])
    result[record] = {}
    for sex, suffix in (("male", "m"), ("female", "w")):
        appearance = choices.get(f"{wanted}_{suffix}") or choices.get(wanted)
        parts = components(appearance) if appearance else []
        if not parts:
            raise SystemExit(f"No {sex} fitting components for {record} ({name})")
        result[record][sex] = parts

destination = root / "client/src/game/puppet-outfits.json"
destination.write_text(json.dumps(result, separators=(",", ":")) + "\n", encoding="utf-8")
print(f"{len(result)} item recipes, each with male and female components")
