// Converts the PNG icons from the extractor (.out/map.json) to small webp files
// (tools/item-icons/icons/) and writes icons-v1.json, the input of pack-atlas.mjs, which builds
// the sheets and the manifest the CyberRP browser imports. See README.md.
//
//   node tools/item-icons/build-webp.mjs [--in <extractor out dir>] [--sharp <sharp package dir>]
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, unlinkSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const toolDir = dirname(fileURLToPath(import.meta.url));
const repo = resolve(toolDir, '..', '..');
const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

const inDir = resolve(arg('--in') ?? join(toolDir, '.out'));
const iconDir = join(toolDir, 'icons');
const manifestPath = join(toolDir, 'icons-v1.json');

const SIZE = 128;
const MAX_BYTES = 8 * 1024;

function loadSharp() {
  const require = createRequire(import.meta.url);
  const explicit = arg('--sharp') ?? process.env.SHARP_PATH;
  if (explicit) return require(resolve(explicit));
  for (const from of [join(repo, 'package.json'), join(repo, 'resources', 'cyberrp', 'browser', 'package.json')]) {
    try {
      return createRequire(from)('sharp');
    } catch {}
  }
  throw new Error('sharp not found: run pnpm install, or pass --sharp <dir of the sharp package> (or set SHARP_PATH)');
}

const sharp = loadSharp();
const map = JSON.parse(readFileSync(join(inDir, 'map.json'), 'utf8'));

mkdirSync(iconDir, { recursive: true });

// The atlas rects of many world-prop icons (undefined_* names, also used for the generic shard)
// are thin slices of the atlas, not a picture: drop those records so the UI shows its fallback.
const SLICE_RULES = new Set(['undefined', 'generic-shard']);
const MIN_SIDE = 24;
const dropped = [];
for (const [id, r] of Object.entries(map.records)) {
  if (!SLICE_RULES.has(r.rule)) continue;
  const { width, height } = await sharp(join(inDir, 'png', r.png)).metadata();
  if (Math.min(width, height) < MIN_SIDE) {
    dropped.push(id);
    delete map.records[id];
  }
}

// One webp per distinct PNG.
const pngs = [...new Set(Object.values(map.records).map((r) => r.png))].sort();
const wanted = new Set();
let total = 0;
let largest = { name: '', bytes: 0 };
for (const png of pngs) {
  const name = png.replace(/\.png$/i, '.webp');
  wanted.add(name);
  // Lower the quality down to 40, then the size, until the file fits in 8 KB.
  let buf;
  search: for (const size of [SIZE, 112, 96]) {
    const input = sharp(join(inDir, 'png', png)).resize(size, size, { fit: 'inside', withoutEnlargement: true });
    for (let quality = 75; quality >= 40; quality -= 5) {
      buf = await input.clone().webp({ quality, alphaQuality: 80, effort: 6 }).toBuffer();
      if (buf.length <= MAX_BYTES) break search;
    }
  }
  writeFileSync(join(iconDir, name), buf);
  total += buf.length;
  if (buf.length > largest.bytes) largest = { name, bytes: buf.length };
}

// Remove icons no record points to any more.
let removed = 0;
for (const f of readdirSync(iconDir)) {
  if (f.endsWith('.webp') && !wanted.has(f)) {
    unlinkSync(join(iconDir, f));
    removed++;
  }
}

// Manifest: record id -> file name, sorted, one entry per line.
const ids = Object.keys(map.records).sort();
const lines = ids.map((id) => `    ${JSON.stringify(id)}: ${JSON.stringify(map.records[id].png.replace(/\.png$/i, '.webp'))}`);
const json = `{\n  "version": 1,\n  "base": "item-icons/",\n  "icons": {\n${lines.join(',\n')}\n  }\n}\n`;
writeFileSync(manifestPath, json);

const kb = (n) => (n / 1024).toFixed(1) + ' KB';
console.log(`${pngs.length} webp in ${iconDir} (${removed} stale removed)`);
console.log(`total ${(total / 1024 / 1024).toFixed(2)} MB, average ${kb(total / pngs.length)}, largest ${largest.name} ${kb(largest.bytes)}`);
console.log(`${dropped.length} records dropped (atlas slice, not a picture)`);
console.log(`manifest: ${ids.length} records, ${kb(statSync(manifestPath).size)} -> ${manifestPath}`);
console.log('next: node tools/item-icons/pack-atlas.mjs');
