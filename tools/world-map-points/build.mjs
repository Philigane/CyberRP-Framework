#!/usr/bin/env node
// Converts the extractor output (tools/world-map-points/.out/poi-mappins.json) into
// resources/cyberrp/shared/world-map-points.json. See README.md.
//   node tools/world-map-points/build.mjs [--work <extractor output folder>]
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { toWorldPoints } from './lib/points.mjs';

const TOOL = dirname(fileURLToPath(import.meta.url));
const SHARED = resolve(TOOL, '../../resources/cyberrp/shared');
const args = process.argv.slice(2);
const i = args.indexOf('--work');
const work = resolve(i >= 0 ? args[i + 1] : join(TOOL, '.out'));

const raw = JSON.parse(await readFile(join(work, 'poi-mappins.json'), 'utf8'));
const terminals = JSON.parse(await readFile(join(SHARED, 'fast-travel-points.json'), 'utf8'));
const points = toWorldPoints(raw, terminals);
await writeFile(join(SHARED, 'world-map-points.json'), JSON.stringify(points, null, 2) + '\n');
const counts = new Map();
for (const p of points) counts.set(p.variant, (counts.get(p.variant) ?? 0) + 1);
for (const [variant, n] of [...counts].sort((a, b) => b[1] - a[1])) console.log(`  ${variant}: ${n}`);
console.log(`Wrote ${points.length} points (${raw.length - points.length} left out) to ${join(SHARED, 'world-map-points.json')}`);
