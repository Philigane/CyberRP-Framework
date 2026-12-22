import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { pickGround } from '../src/components/holo-map/pick';

const plane = (y: number) => {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(100, 100).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  mesh.position.y = y;
  mesh.updateMatrixWorld(true);
  return mesh;
};
const down = () => new THREE.Raycaster(new THREE.Vector3(0, 100, 0), new THREE.Vector3(0, -1, 0));

describe('pickGround', () => {
  it('takes the surface closest to the camera, not the terrain below it', () => {
    const point = pickGround(down(), [plane(0), plane(20), plane(10)]);
    expect(point?.y).toBeCloseTo(20);
  });

  it('works whatever the order of the surfaces', () => {
    expect(pickGround(down(), [plane(20), plane(0)])?.y).toBeCloseTo(20);
  });

  it('gives nothing when no surface is hit', () => {
    expect(pickGround(down(), [])).toBeUndefined();
    const aside = new THREE.Raycaster(new THREE.Vector3(500, 100, 0), new THREE.Vector3(0, -1, 0));
    expect(pickGround(aside, [plane(0)])).toBeUndefined();
  });
});
