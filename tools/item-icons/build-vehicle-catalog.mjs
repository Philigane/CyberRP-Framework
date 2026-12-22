import { copyFile, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { buildVehicles, categories } from './vehicle-rules.mjs';

const read = async path => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
const path = new URL('../../resources/cyberrp/shared/admin-catalog.json', import.meta.url);
const text = await readFile(path, 'utf8');
const catalog = JSON.parse(text);
// Freeze only the original 39 entries: previously generated records must remain removable.
const legacy = await read('./vehicle-legacy.json');
const current = legacy.map(old => catalog.vehicles.find(v => v.id === old.id) ?? old);
const records = await read('./.out/vehicles.json');
for (const record of records) {
  const icon = `vehicle-icons/${record.id.replace(/^Vehicle\./, '')}.webp`;
  record.icon = existsSync(new URL(icon, import.meta.url)) ? icon : undefined;
}
const vehicles = buildVehicles(records, current, await read('./vehicle-exclusions.json'));
const eol = text.includes('\r\n') ? '\r\n' : '\n';
const json = `[${eol}${vehicles.map(v => `    ${JSON.stringify(v)}`).join(`,${eol}`)}${eol}  ]`;
// Locate the array's end while respecting escaped quotes in localized names.
const match = /"vehicles"\s*:\s*\[/.exec(text);
if (!match) throw new Error('Missing vehicles array');
const start = match.index + match[0].length - 1;
let end = start + 1, quoted = false, depth = 1;
for (; depth && end < text.length; end++) {
  const ch = text[end];
  if (quoted) {
    if (ch === '\\') end++;
    else if (ch === '"') quoted = false;
  } else if (ch === '"') quoted = true;
  else if (ch === '[') depth++;
  else if (ch === ']') depth--;
}
const next = text.slice(0, start) + json + text.slice(end);
if (next !== text) await writeFile(path, next);
// The page bundles every file of this folder: copy only the icons of the catalog.
const shipped = new URL('../../resources/cyberrp/browser/src/generated/vehicle-icons/', import.meta.url);
await mkdir(shipped, { recursive: true });
const used = new Set(vehicles.flatMap(v => v.image?.startsWith('vehicle-icons/') ? [v.image.slice('vehicle-icons/'.length)] : []));
for (const file of await readdir(shipped)) if (!used.has(file)) await rm(new URL(file, shipped));
for (const file of used) await copyFile(new URL(`vehicle-icons/${file}`, import.meta.url), new URL(file, shipped));
console.log(`Icons shipped: ${used.size}`);
for (const category of categories) console.log(`${category}: ${vehicles.filter(v => v.category === category).length}`);
console.log(`Total: ${vehicles.length}`);
