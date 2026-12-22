"""Prepare the CEF thumbnails from installed REDmod records and WolvenKit exports.

Usage: python build-outfit-thumbnails.py <REDmod database> <atlas JSON> <texture PNG>
Requires Pillow.
"""

import argparse
from functools import lru_cache
import json
from pathlib import Path, PureWindowsPath
import re

from PIL import Image

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("database", type=Path)
parser.add_argument("atlases", type=Path)
parser.add_argument("textures", type=Path)
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def read_records(path):
    text = path.read_text(encoding="utf-8-sig", errors="replace")
    return re.findall(r"(?m)^([\w.]+)\s*(?::\s*[\w.]+)?\s*\{([\s\S]*?)^\}", text)


def property_value(record, name):
    match = re.search(rf'{name}\s*=\s*"([^"]+)"', record)
    return match[1] if match else None


@lru_cache
def atlas_parts(name):
    atlas = read_json(atlases[name])["Data"]["RootChunk"]
    for slot in atlas["slots"]["Elements"]:
        stem = PureWindowsPath(slot["texture"]["DepotPath"]["$value"]).stem
        if stem in textures and slot["parts"]:
            return stem, {part["partName"]["$value"]: part["clippingRectInUVCoords"] for part in slot["parts"]}
    return None, {}


@lru_cache(maxsize=4)
def open_texture(stem):
    with Image.open(textures[stem]) as image:
        return image.convert("RGBA")


config = read_json(root / "cyberrp-appearance.config.json")
records = sorted({g["record"] for group in config["outfits"].values() for g in group})
names = {record.removeprefix("Items.") for record in records}
appearances = {}
for file in (args.database / "items/clothing").rglob("*.tweak"):
    for name, record in read_records(file):
        if name in names and (appearance := property_value(record, "appearanceName")):
            appearances[name] = appearance.rstrip("_")

icons = {}
generated_icons = args.database / "ui/icons/generated/items_icons.tweak"
for name, record in read_records(generated_icons):
    if (path := property_value(record, "atlasResourcePath")) and (part := property_value(record, "atlasPartName")):
        icons[name.casefold()] = (PureWindowsPath(path).name, part)

atlases = {file.name.removesuffix(".json"): file for file in args.atlases.rglob("*.inkatlas.json")}
textures = {file.stem: file for file in args.textures.rglob("*.png")}
destination = root / "browser/public/outfit-icons"
destination.mkdir(parents=True, exist_ok=True)
written = 0
missing = []
for record in records:
    appearance = appearances.get(record.removeprefix("Items."))
    pattern = re.compile(rf"_item_{re.escape(appearance or '')}__?(male|female)_(tpp_)?$", re.I)
    choices = {}
    for name, entry in icons.items():
        match = pattern.search(name) if appearance else None
        if match:
            sex = match[1].lower()
            if match[2] or sex not in choices:
                choices[sex] = entry

    for sex in ("male", "female"):
        entry = choices.get(sex) or next(iter(choices.values()), None)
        rect = None
        if entry and entry[0] in atlases:
            stem, parts = atlas_parts(entry[0])
            rect = parts.get(entry[1])
        if rect is None:
            missing.append(f"{record} ({sex})")
            continue
        texture = open_texture(stem)
        width, height = texture.size
        box = tuple(round(rect[edge] * scale) for edge, scale in (
            ("Left", width), ("Top", height), ("Right", width), ("Bottom", height),
        ))
        thumbnail = texture.crop(box)
        thumbnail.thumbnail((176, 176), Image.Resampling.LANCZOS)
        thumbnail.save(destination / f"{sex}--{record}.webp", lossless=True)
        written += 1

print(f"{written} thumbnails written. Missing thumbnails: {', '.join(missing) or 'none'}")
