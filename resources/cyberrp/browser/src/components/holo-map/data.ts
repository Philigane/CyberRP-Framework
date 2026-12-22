import type { Group } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export interface District {
  id: string;
  parent: string | null;
  name: { fr: string; en: string };
  points: [number, number][];
}

export interface Manifest {
  version: number;
  bounds: { min: [number, number, number]; max: [number, number, number] };
  cubes: { count: number; file: string; maxHalf: number };
  meshes: string;
  districts: string;
}

export interface HoloMapData {
  manifest: Manifest;
  /** 10 floats per cube in game space: x, y, z, hx, hy, hz, qx, qy, qz, qw. */
  cubes: Float32Array;
  meshes: Group;
  districts: District[];
}

const CUBE_BYTES = 16;

/** u16 x3 centre, u16 x3 half extent, i8 x4 quaternion (xyzw), little endian, no header. */
export function dequantizeCubes(buffer: ArrayBuffer, manifest: Manifest): Float32Array {
  const count = Math.floor(buffer.byteLength / CUBE_BYTES);
  const view = new DataView(buffer);
  const { min, max } = manifest.bounds;
  const span = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  const out = new Float32Array(count * 10);
  for (let i = 0; i < count; i++) {
    const at = i * CUBE_BYTES;
    const o = i * 10;
    for (let a = 0; a < 3; a++) {
      out[o + a] = min[a] + (view.getUint16(at + a * 2, true) / 65535) * span[a];
      out[o + 3 + a] = (view.getUint16(at + 6 + a * 2, true) / 65535) * manifest.cubes.maxHalf;
    }
    const qx = view.getInt8(at + 12) / 127;
    const qy = view.getInt8(at + 13) / 127;
    const qz = view.getInt8(at + 14) / 127;
    const qw = view.getInt8(at + 15) / 127;
    const len = Math.hypot(qx, qy, qz, qw);
    if (len === 0) {
      out[o + 9] = 1;
    } else {
      out[o + 6] = qx / len;
      out[o + 7] = qy / len;
      out[o + 8] = qz / len;
      out[o + 9] = qw / len;
    }
  }
  return out;
}

async function get(url: string): Promise<Response> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`holo map: ${url} failed (${res.status})`);
  return res;
}

function parseMeshes(buffer: ArrayBuffer): Promise<Group> {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  return new Promise((resolve, reject) => {
    loader.parse(buffer, '', (gltf) => resolve(gltf.scene), reject);
  });
}

async function load(base: string): Promise<HoloMapData> {
  const manifest = (await (await get(`${base}manifest.json`)).json()) as Manifest;
  const [cubeBuffer, glb, districts] = await Promise.all([
    get(`${base}${manifest.cubes.file}`).then((r) => r.arrayBuffer()),
    get(`${base}${manifest.meshes}`).then((r) => r.arrayBuffer()),
    get(`${base}${manifest.districts}`).then((r) => r.json() as Promise<District[]>),
  ]);
  return {
    manifest,
    cubes: dequantizeCubes(cubeBuffer, manifest),
    meshes: await parseMeshes(glb),
    districts,
  };
}

let cached: Promise<HoloMapData> | null = null;

/** Loads the shipped map once; a failure clears the cache so the next open retries. */
export function loadHoloMapData(base = './holo-map/'): Promise<HoloMapData> {
  if (!cached) {
    const pending = load(base);
    cached = pending;
    pending.catch(() => {
      if (cached === pending) cached = null;
    });
  }
  return cached;
}

/** Test hook: forgets the cached load. */
export function resetHoloMapDataCache(): void {
  cached = null;
}
