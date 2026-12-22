// Packs the individual item icons (tools/item-icons/icons/*.webp) into a few sheets and writes the
// v2 manifest the CyberRP browser imports. See README.md.
//
//   node tools/item-icons/pack-atlas.mjs [--sharp <sharp package dir>]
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

const iconDir = join(toolDir, 'icons');
const v1Path = join(toolDir, 'icons-v1.json');
const sheetDir = join(repo, 'resources', 'cyberrp', 'browser', 'public', 'item-atlas');
const manifestPath = join(repo, 'resources', 'cyberrp', 'browser', 'src', 'generated', 'item-icons.json');

const CELL = 128;
const COLUMNS = 16;
const PER_SHEET = COLUMNS * COLUMNS;
const QUALITY = 85;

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
const v1 = JSON.parse(readFileSync(v1Path, 'utf8'));
if (v1.version !== 1) throw new Error(`icons-v1.json: expected version 1, got ${v1.version}`);

// Each distinct file once, sorted by name: the order (and so the cell of an icon) is stable.
const files = [...new Set(Object.values(v1.icons))].sort();
const slot = new Map(files.map((f, i) => [f, [Math.floor(i / PER_SHEET), i % PER_SHEET]]));
const sheetCount = Math.ceil(files.length / PER_SHEET);

mkdirSync(sheetDir, { recursive: true });
const sheets = [];
for (let s = 0; s < sheetCount; s++) {
  const composites = [];
  for (let i = 0; i < PER_SHEET; i++) {
    const file = files[s * PER_SHEET + i];
    if (!file) break;
    // The game crops are upside down (flipped Y axis): turn each icon the right way up here.
    const input = await sharp(join(iconDir, file)).ensureAlpha().flip().raw().toBuffer({ resolveWithObject: true });
    const { width, height } = input.info;
    if (width > CELL || height > CELL) throw new Error(`${file} is ${width}x${height}, larger than a ${CELL}px cell`);
    composites.push({
      input: input.data,
      raw: { width, height, channels: 4 },
      left: (i % COLUMNS) * CELL + Math.floor((CELL - width) / 2),
      top: Math.floor(i / COLUMNS) * CELL + Math.floor((CELL - height) / 2),
    });
  }
  const name = `sheet-${s}.webp`;
  await sharp({ create: { width: COLUMNS * CELL, height: COLUMNS * CELL, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(composites)
    .webp({ quality: QUALITY, alphaQuality: 100, effort: 6 })
    .toFile(join(sheetDir, name));
  sheets.push(name);
}

// Sheets that are not used any more.
for (const f of readdirSync(sheetDir)) {
  if (f.endsWith('.webp') && !sheets.includes(f)) unlinkSync(join(sheetDir, f));
}

const ids = Object.keys(v1.icons).sort();
const lines = ids.map((id) => `    ${JSON.stringify(id)}: ${JSON.stringify(slot.get(v1.icons[id]))}`);
const json =
  `{\n  "version": 2,\n  "base": "item-atlas/",\n  "cell": ${CELL},\n  "columns": ${COLUMNS},\n` +
  `  "sheets": ${JSON.stringify(sheets)},\n  "icons": {\n${lines.join(',\n')}\n  }\n}\n`;
writeFileSync(manifestPath, json);

const total = sheets.reduce((n, f) => n + statSync(join(sheetDir, f)).size, 0);
console.log(`${files.length} icons -> ${sheets.length} sheets, ${(total / 1024 / 1024).toFixed(2)} MB in ${sheetDir}`);
console.log(`manifest: ${ids.length} records -> ${manifestPath}`);
