// Installs the client files of Immersive Third Person (CybrDrake, Nexus Mods 32203) into the
// hotreload resource, from the user's own download. The mod itself is not part of this repository.
//
// Usage: node tools/setup-itp.mjs <folder where the Nexus download was extracted> [repository root]
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const EXPECTED_ARCHIVE_BYTES = 940_470_272; // version 2.0.1
const SCRIPTS = [
  'api', 'bridge', 'dash', 'ground_level', 'headlook', 'holocall_eyes', 'install_notice', 'item_plane',
  'male_climb', 'male_dash', 'male_knockdown', 'male_landing', 'move360', 'notify', 'settings', 'sprint_stop',
];
const FILES = [
  'immersive_third_person.archive',
  'immersive_third_person.archive.xl',
  'api_level.yaml',
  'install_notice.yaml',
  'tpp_head.yaml',
  ...SCRIPTS.map((name) => `scripts/tpp_camera_${name}.reds`),
];

function fail(message) {
  console.error(message);
  process.exit(1);
}

const [sourceArg, rootArg] = process.argv.slice(2);
if (!sourceArg) fail('Usage: node tools/setup-itp.mjs <extracted mod folder>');
const source = resolve(sourceArg);
if (!existsSync(source) || !statSync(source).isDirectory()) fail(`Not a folder: ${source}`);
const root = rootArg ? resolve(rootArg) : resolve(dirname(fileURLToPath(import.meta.url)), '..');
const manifestPath = join(root, 'resources/hotreload/resource.toml');
if (!existsSync(manifestPath)) fail(`Missing ${manifestPath}`);

const found = new Map();
for (const entry of readdirSync(source, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const name = entry.name.toLowerCase();
  found.set(name, [...(found.get(name) ?? []), join(entry.parentPath, entry.name)]);
}

// Check everything before writing anything.
const baseName = (file) => file.split('/').at(-1);
const missing = FILES.filter((file) => !found.has(baseName(file)));
if (missing.length) fail(`Files not found in ${source}:\n  ${missing.join('\n  ')}`);
const doubles = FILES.filter((file) => found.get(baseName(file)).length > 1);
if (doubles.length) fail(`Found more than once in ${source}, keep a single copy:\n  ${doubles.join('\n  ')}`);

const manifest = readFileSync(manifestPath, 'utf8');
const declared = manifest.includes('immersive_third_person.archive');
if (!declared && /^\s*file\s*=/m.test(manifest))
  fail(`${manifestPath} already has a "file" list: add the ./assets/itp files to it by hand.`);

const target = join(root, 'resources/hotreload/assets/itp');
mkdirSync(join(target, 'scripts'), { recursive: true });
for (const file of FILES) copyFileSync(found.get(baseName(file))[0], join(target, file));

if (!declared) {
  const list = FILES.map((file) => `  "./assets/itp/${file}"`).join(',\n');
  writeFileSync(
    manifestPath,
    `${manifest.trimEnd()}\n\n# Immersive Third Person by CybrDrake, added by tools/setup-itp.mjs (do not commit)\nfile = [\n${list}\n]\n`,
  );
}

if (statSync(join(target, FILES[0])).size !== EXPECTED_ARCHIVE_BYTES)
  console.warn('Warning: the archive size differs from version 2.0.1, the only version CyberRP was tested with.');
console.log(`Copied ${FILES.length} files to ${target}. Restart the server.`);
