import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('three/examples/jsm/loaders/GLTFLoader.js', async () => {
  const three = await import('three');
  class GLTFLoader {
    setMeshoptDecoder() {
      return this;
    }
    parse(_data: ArrayBuffer, _path: string, ok: (g: { scene: unknown }) => void) {
      ok({ scene: new three.Group() });
    }
  }
  return { GLTFLoader };
});
vi.mock('three/examples/jsm/libs/meshopt_decoder.module.js', () => ({ MeshoptDecoder: {} }));

import { dequantizeCubes, loadHoloMapData, resetHoloMapDataCache } from '../src/components/holo-map/data';

const manifest = {
  version: 1,
  bounds: { min: [-100, -200, -10], max: [300, 200, 90] },
  cubes: { count: 2, file: 'cubes.bin', maxHalf: 50 },
  meshes: 'meshes.glb',
  districts: 'districts.json',
};

function quantize(centre: number[], half: number[], quat: number[]): ArrayBuffer {
  const buf = new ArrayBuffer(16);
  const v = new DataView(buf);
  for (let a = 0; a < 3; a++) {
    const span = manifest.bounds.max[a] - manifest.bounds.min[a];
    v.setUint16(a * 2, Math.round(((centre[a] - manifest.bounds.min[a]) / span) * 65535), true);
    v.setUint16(6 + a * 2, Math.round((half[a] / manifest.cubes.maxHalf) * 65535), true);
  }
  for (let i = 0; i < 4; i++) v.setInt8(12 + i, Math.round(quat[i] * 127));
  return buf;
}

describe('dequantizeCubes', () => {
  it('restores the values within the quantization error', () => {
    const q = [0, 0, Math.SQRT1_2, Math.SQRT1_2];
    const out = dequantizeCubes(quantize([12.5, -80, 40], [3, 20, 1.5], q), manifest as never);
    expect(out).toHaveLength(10);
    expect(out[0]).toBeCloseTo(12.5, 1);
    expect(out[1]).toBeCloseTo(-80, 1);
    expect(out[2]).toBeCloseTo(40, 1);
    expect(out[3]).toBeCloseTo(3, 2);
    expect(out[4]).toBeCloseTo(20, 2);
    expect(out[5]).toBeCloseTo(1.5, 2);
    expect(out[8]).toBeCloseTo(q[2], 1);
    expect(out[9]).toBeCloseTo(q[3], 1);
    const len = Math.hypot(out[6], out[7], out[8], out[9]);
    expect(len).toBeCloseTo(1, 5);
  });

  it('keeps an all zero quaternion finite', () => {
    const out = dequantizeCubes(quantize([0, 0, 0], [1, 1, 1], [0, 0, 0, 0]), manifest as never);
    expect(Number.isFinite(out[9])).toBe(true);
  });
});

describe('loadHoloMapData', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    resetHoloMapDataCache();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  function ok(body: unknown) {
    return {
      ok: true,
      json: async () => body,
      arrayBuffer: async () => body as ArrayBuffer,
    };
  }
  function answerAll() {
    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith('manifest.json')) return ok(manifest);
      if (url.endsWith('cubes.bin')) return ok(quantize([0, 0, 0], [1, 1, 1], [0, 0, 0, 1]));
      if (url.endsWith('districts.json')) return ok([]);
      return ok(new ArrayBuffer(4));
    });
  }

  it('loads once and shares the promise', async () => {
    answerAll();
    const a = loadHoloMapData();
    const b = loadHoloMapData();
    expect(b).toBe(a);
    const data = await a;
    expect(data.cubes).toHaveLength(10);
    expect(data.districts).toEqual([]);
    expect(fetchMock).toHaveBeenCalledWith('./holo-map/manifest.json');
    expect(fetchMock).toHaveBeenCalledTimes(4);
    await loadHoloMapData();
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('clears the cache after a failure so the next call retries', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    await expect(loadHoloMapData()).rejects.toThrow('offline');
    answerAll();
    await expect(loadHoloMapData()).resolves.toBeDefined();
  });
});
