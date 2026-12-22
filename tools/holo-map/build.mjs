#!/usr/bin/env node
// Converts the extractor output (tools/holo-map/.out) into the four holo map files shipped in
// resources/cyberrp/browser/public/holo-map. See README.md for the formats.
//   node tools/holo-map/build.mjs [--work <extractor output>] [--position-bits <n>]
import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, MathUtils, NodeIO, Primitive } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { cubeBounds, decodeTexels, quantizeCubes } from './lib/cubes.mjs';
import { toDistricts } from './lib/districts.mjs';

const TOOL = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(TOOL, '../../resources/cyberrp/browser/public/holo-map');
const MAX_TOTAL_BYTES = 10_000_000;
// Shipped node → extractor layers merged into it.
const LAYERS = { terrain: ['terrain'], roads: ['roads', 'roads_borders'], metro: ['metro'], cliffs: ['cliffs'], water: ['water'] };

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const work = resolve(option('--work', join(TOOL, '.out')));
const positionBits = Number(option('--position-bits', 16));

await mkdir(OUT, { recursive: true });
const sizes = {};
const write = async (file, data) => {
  await writeFile(join(OUT, file), data);
  sizes[file] = data.length;
};

// Cubes
const cubeDir = join(work, 'cubes');
const parts = [];
for (const file of (await readdir(cubeDir)).filter((f) => f.endsWith('.json')).sort()) {
  const meta = JSON.parse(await readFile(join(cubeDir, file), 'utf8'));
  const bytes = await readFile(join(cubeDir, file.replace(/\.json$/, '.rgba16')));
  const raw = new Uint16Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const cubes = decodeTexels(raw, meta);
  console.log(`cubes ${file.replace('.json', '')}: ${cubes.length / 10}`);
  parts.push(cubes);
}
const cubes = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
parts.reduce((offset, p) => (cubes.set(p, offset), offset + p.length), 0);
const count = cubes.length / 10;
const bounds = cubeBounds(cubes);
const { buffer: cubeBytes, maxHalf } = quantizeCubes(cubes, bounds);
await write('cubes.bin', cubeBytes);

// Districts
const triggers = JSON.parse(await readFile(join(work, 'triggers.json'), 'utf8'));
const names = JSON.parse(await readFile(join(TOOL, 'district-names.json'), 'utf8'));
const districts = toDistricts(triggers, names);
await write('districts.json', Buffer.from(JSON.stringify(districts)));

// Meshes
await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const placements = JSON.parse(await readFile(join(work, 'layers.json'), 'utf8'));
const doc = new Document();
const buffer = doc.createBuffer();
const scene = doc.createScene('holo-map');
for (const [name, sources] of Object.entries(LAYERS)) {
  const geometries = [];
  for (const source of sources) geometries.push(await readLayer(join(work, placements[source].file), placements[source]));
  const { positions, indices } = concat(geometries);
  const primitive = doc
    .createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(positions).setBuffer(buffer))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(indices).setBuffer(buffer));
  scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(primitive)));
  console.log(`mesh ${name}: ${positions.length / 3} vertices, ${indices.length / 3} triangles`);
}
await doc.transform(weld());
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: positionBits, quantizationVolume: 'mesh' }));
await write('meshes.glb', Buffer.from(await io.writeBinary(doc)));

// Manifest
const manifest = {
  version: 1,
  bounds,
  cubes: { count, file: 'cubes.bin', maxHalf },
  meshes: 'meshes.glb',
  districts: 'districts.json',
};
await write('manifest.json', Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`));

const total = Object.values(sizes).reduce((a, b) => a + b, 0);
for (const [file, size] of Object.entries(sizes)) console.log(`${file}: ${(size / 1e6).toFixed(2)} MB`);
console.log(`total: ${(total / 1e6).toFixed(2)} MB, ${count} cubes, ${districts.length} districts`);
if (total >= MAX_TOTAL_BYTES) {
  console.error(`over ${MAX_TOTAL_BYTES / 1e6} MB: lower --position-bits`);
  process.exit(1);
}

// Positions of one exported layer in three.js axes, its component transform applied. WolvenKit
// exports in glTF axes (game x, z, −y); the component transform is in game axes.
async function readLayer(file, { position: [x, y, z], quaternion: [i, j, k, r] }) {
  const placement = MathUtils.compose([x, z, -y], [i, k, -j, r], [1, 1, 1], new Array(16));
  const source = await io.read(file);
  const positions = [];
  const indices = [];
  for (const node of source.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const matrix = multiply(placement, node.getWorldMatrix());
    for (const primitive of mesh.listPrimitives()) {
      if (primitive.getMode() !== Primitive.Mode.TRIANGLES) throw new Error(`${file}: primitive mode ${primitive.getMode()}`);
      const base = positions.length / 3;
      const attribute = primitive.getAttribute('POSITION');
      const v = [0, 0, 0];
      for (let n = 0; n < attribute.getCount(); n++) {
        attribute.getElement(n, v);
        positions.push(...transform(matrix, v));
      }
      const index = primitive.getIndices();
      const triangles = index ? index.getCount() : attribute.getCount();
      for (let n = 0; n < triangles; n++) indices.push(base + (index ? index.getScalar(n) : n));
    }
  }
  return { positions, indices };
}

function concat(geometries) {
  const positions = new Float32Array(geometries.reduce((n, g) => n + g.positions.length, 0));
  const indices = new Uint32Array(geometries.reduce((n, g) => n + g.indices.length, 0));
  let p = 0;
  let i = 0;
  for (const g of geometries) {
    positions.set(g.positions, p);
    for (const index of g.indices) indices[i++] = index + p / 3;
    p += g.positions.length;
  }
  return { positions, indices };
}

// Column-major 4×4 matrices, as glTF and gl-matrix.
function multiply(a, b) {
  const out = new Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let n = 0; n < 4; n++) s += a[n * 4 + r] * b[c * 4 + n];
      out[c * 4 + r] = s;
    }
  }
  return out;
}

function transform(m, [x, y, z]) {
  return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
}
