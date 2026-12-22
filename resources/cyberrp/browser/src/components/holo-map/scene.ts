import { groupPins } from './groups';
import { pickText } from '../../../../shared/locale';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { HoloDestination, HoloPin, HoloPinKind, HoloPose } from '../../../../shared/holo-map';
import type { District, HoloMapData } from './data';
import { distanceToPinMiddle, nearestPin } from './geo';
import { drawDestinationPin, drawPinBadge } from './pin-icons';
import { GROUND_LAYERS, pickGround } from './pick';

/** A point in game space (z up). */
export interface GamePoint { x: number; y: number; z: number }

/** The three.js map, kept free of React so the view test can replace it whole. */
export interface HoloScene {
  /** puts the canvas and the labels in `host` and starts the render loop */
  attach(host: HTMLElement): void;
  /** stops the render loop and takes the canvas out; the scene stays in memory */
  detach(): void;
  /** top view, north up, centred on V */
  focus(pose: HoloPose): void;
  setPose(pose: HoloPose | null): void;
  setPins(pins: readonly HoloPin[]): void;
  setDestination(destination: HoloDestination): void;
  setLocale(locale: string, defaultLocale?: string): void;
  /** the terrain point under a screen position (V's height where the terrain is missed) */
  pick(clientX: number, clientY: number): GamePoint;
  /** screen distance in pixels from a screen position to the middle of the destination pin (drawn above its anchor), infinite without one */
  destinationDistance(clientX: number, clientY: number): number;
  /** the pin whose icon is under a screen position (the nearest one), null when none is */
  pinAt(clientX: number, clientY: number): HoloPin | null;
}

// atlas-like flat layers (spike colours). Only the terrain is drawn without a depth offset: every other
// layer gets the same small one, so what lies on the terrain shows and the depth between them stays honest.
// The roads have their own height shaded material; the metro is dim and see-through.
const LAYERS: [name: string, color: string][] = [
  ['terrain', '#0a1322'],
  ['metro', '#3a2a8a'],
  ['cliffs', '#0c1828'],
  ['water', '#0c2440'],
];
const ROAD_LOW = '#0f3652';
const ROAD_HIGH = '#78cdf7';
/** world heights (m) the road shade runs between: streets stay dark, elevated decks get bright */
const ROAD_MIN_Y = -10;
const ROAD_MAX_Y = 110;

const PIN_COLORS: Record<HoloPinKind, string> = {
  player: '#9ff3d0',
  atm: '#ffd23f',
  counter: '#ffb347',
  shop: '#5ad1ff',
  garage: '#b28dff',
  medical: '#4dff88',
  police: '#4f7dff',
  bar: '#ff7ad9',
  custom: '#ffffff',
  other: '#a0a8b8',
  travel:'#009dab', home:'#936dea', contract:'#dd8143', quest:'#d4ae22', poi:'#248ec7',
  vehicle:'#6750c5', service:'#ad518a', danger:'#df3759', interaction:'#248e88', loot:'#bd7920',
};

const V_COLOR = '#7fe8ff';
const MY_DESTINATION = '#ffd23f';
const FOREIGN_DESTINATION = '#ff8a3d';
/** height of the destination beam, in metres */
const BEAM = 400;
/** markers keep about the same size on screen: world size = camera distance × this */
const MARKER_SCALE = 0.012;
/** pin badge and destination pin sizes on screen, in pixels (sprites do not shrink with distance) */
const PIN_PX = 30;
const DESTINATION_PX = 46;
const OUTLINE_HEIGHT = 6;
/** height of V's beam in metres, and the length of one pulse of the ring around V in ms */
const V_BEAM = 150;
const V_PULSE_MS = 1500;
const METRO_OPACITY = 0.4;
const OPEN_DISTANCE = 1500;

const toThree = (p: GamePoint) => new THREE.Vector3(p.x, p.z, -p.y);

// Hologram texture shared by the map layers: thin screen-space scanlines scrolling slowly plus a light flicker.
// `holoFx()` is a brightness factor around 1 (about +-8 %), cheap enough for 255k cubes. One uniform, set per frame.
const uTime = { value: 0 };
const HOLO_FX_GLSL = `uniform float uTime;
  float holoFx(){
    float line = 0.5 + 0.5 * sin(gl_FragCoord.y * 1.9 - uTime * 0.9);
    float flick = 0.5 + 0.5 * sin(uTime * 23.0 + floor(gl_FragCoord.y * 0.06) * 1.7);
    return 1.0 - 0.07 * line + 0.03 * flick;
  }`;

/** Adds the scanline factor to a built-in material's colour. */
function withHoloFx<T extends THREE.Material>(material: T): T {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.fragmentShader = HOLO_FX_GLSL + shader.fragmentShader.replace(
      '#include <dithering_fragment>', `#include <dithering_fragment>
  gl_FragColor.rgb *= holoFx();`,
    );
  };
  return material;
}

function flat(color: string, offset: boolean, opacity = 1): THREE.Material {
  return withHoloFx(new THREE.MeshBasicMaterial({
    color,
    polygonOffset: offset, polygonOffsetFactor: offset ? -1 : 0, polygonOffsetUnits: offset ? -2 : 0,
    side: THREE.DoubleSide,
    transparent: opacity < 1, opacity, depthWrite: opacity >= 1,
  }));
}

// roads: one flat colour per height, the higher the road surface the brighter, so a highway over a street reads apart
function roadMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime,
      uLow: { value: new THREE.Color(ROAD_LOW) },
      uHigh: { value: new THREE.Color(ROAD_HIGH) },
      uRange: { value: new THREE.Vector2(ROAD_MIN_Y, ROAD_MAX_Y) },
    },
    vertexShader: `varying float vH;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vH = w.y; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${HOLO_FX_GLSL}
      uniform vec3 uLow; uniform vec3 uHigh; uniform vec2 uRange; varying float vH;
      void main(){
        float t = clamp((vH - uRange.x) / (uRange.y - uRange.x), 0.0, 1.0);
        gl_FragColor = vec4(mix(uLow, uHigh, t) * holoFx(), 1.0);
        #include <colorspace_fragment>
      }`,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, side: THREE.DoubleSide,
  });
}

// buildings as projected light: translucent, faces faint, silhouettes and a soft rim glowing (fresnel), no crisp edges
function buildingMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color('#c41c24') }, uTime },
    transparent: true,
    vertexShader: `varying vec3 vL; varying vec3 vN; varying float vH; varying vec3 vV;
      void main(){ vL = position; mat4 mm = modelMatrix * instanceMatrix; vec4 w = mm * vec4(position,1.0);
        vH = w.y; vN = normalize(mat3(mm) * normal); vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${HOLO_FX_GLSL}
      uniform vec3 uColor; varying vec3 vL; varying vec3 vN; varying float vH; varying vec3 vV;
      void main(){
        vec3 n = normalize(vN);
        // soft rim along the cube edges: strongest on the edge, gone about 4 px away
        vec3 d = (1.0 - abs(vL)) / max(fwidth(vL), vec3(1e-5));
        vec3 r = 1.0 - smoothstep(0.0, 4.0, vec3(max(d.x, d.y), max(d.x, d.z), max(d.y, d.z)));
        float rim = max(r.x, max(r.y, r.z));
        float fres = pow(1.0 - abs(dot(n, normalize(vV))), 2.2);
        float g = 0.35 + 0.65 * clamp((vH + 20.0) / 220.0, 0.0, 1.0);
        vec3 L = normalize(vec3(-0.4, 0.8, 0.45));
        float face = 0.55 + 0.45 * max(dot(n, L), 0.0);
        float top = step(0.7, n.y);
        vec3 col = uColor * g * face * (1.0 + 0.25 * top);
        col += uColor * (0.9 * fres + 0.35 * rim);
        float a = clamp(0.42 + 0.4 * fres + 0.2 * rim + 0.1 * top, 0.0, 0.92);
        gl_FragColor = vec4(col * holoFx(), a); }`,
  });
}

/** Cubes are game space: centre (x, z, -y), quaternion (i, k, -j, r), half extents (hx, hz, hy) on a 2 m box. */
function buildCubes(cubes: Float32Array): THREE.InstancedMesh {
  const count = cubes.length / 10;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 2, 2), buildingMaterial(), count);
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const o = i * 10;
    p.set(cubes[o], cubes[o + 2], -cubes[o + 1]);
    q.set(cubes[o + 6], cubes[o + 8], -cubes[o + 7], cubes[o + 9]);
    s.set(cubes[o + 3], cubes[o + 5], cubes[o + 4]);
    mesh.setMatrixAt(i, m.compose(p, q, s));
  }
  mesh.frustumCulled = false;
  return mesh;
}

interface Label { el: HTMLDivElement; pos: THREE.Vector3; major: boolean; district: District }

function areaCentroid(points: [number, number][]): [number, number] {
  let a = 0, cx = 0, cy = 0;
  points.forEach(([x0, y0], i) => {
    const [x1, y1] = points[(i + 1) % points.length];
    const f = x0 * y1 - x1 * y0;
    a += f; cx += (x0 + x1) * f; cy += (y0 + y1) * f;
  });
  return [cx / (3 * a), cy / (3 * a)];
}

/** District outlines (always on top) and their HTML labels: major ones seen from far, sub-districts from near. */
function buildDistricts(districts: District[], layer: HTMLElement): { group: THREE.Group; labels: Label[]; flicker(time: number): void } {
  const group = new THREE.Group();
  // not crisp strokes: dim lines with a fainter ghost copy slightly above, both breathing in time
  const lineMaterials: [THREE.LineBasicMaterial, number][] = [];
  const lineMaterial = (color: string, opacity: number) => {
    const material = new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthTest: false, blending: THREE.AdditiveBlending });
    lineMaterials.push([material, opacity]);
    return material;
  };
  const majorLine = lineMaterial('#ff4f9a', 0.6);
  const minorLine = lineMaterial('#38d39f', 0.4);
  const majorGhost = lineMaterial('#ff4f9a', 0.2);
  const minorGhost = lineMaterial('#38d39f', 0.14);
  const labels: Label[] = [];
  for (const d of districts) {
    const major = d.parent === null;
    const pts = d.points.map(([x, y]) => new THREE.Vector3(x, OUTLINE_HEIGHT + (major ? 1 : 0), -y));
    const geometry = new THREE.BufferGeometry().setFromPoints(pts);
    const line = new THREE.LineLoop(geometry, major ? majorLine : minorLine);
    line.renderOrder = major ? 3 : 2;
    const ghost = new THREE.LineLoop(geometry, major ? majorGhost : minorGhost);
    ghost.position.y = 4;
    ghost.renderOrder = line.renderOrder;
    group.add(line, ghost);
    const [cx, cy] = areaCentroid(d.points);
    const el = document.createElement('div');
    el.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;white-space:nowrap;text-transform:uppercase;'
      + 'text-shadow:0 0 4px #000,0 0 2px #000;'
      + (major
        ? 'color:#ffd1e4;font:600 15px system-ui,sans-serif;letter-spacing:.18em;'
        : 'color:#9ff3d0;font:600 11px system-ui,sans-serif;letter-spacing:.08em;');
    layer.appendChild(el);
    labels.push({ el, pos: new THREE.Vector3(cx, major ? 260 : 120, -cy), major, district: d });
  }
  return {
    group,
    labels,
    flicker(time) {
      const k = 0.85 + 0.15 * Math.sin(time * 0.0031) + 0.05 * Math.sin(time * 0.037);
      for (const [material, base] of lineMaterials) material.opacity = base * k;
    },
  };
}

/** A flat arrow pointing to -z (north) before its yaw turn. */
function buildVMarker(): THREE.Mesh {
  const geometry = new THREE.ConeGeometry(1, 2.5, 3);
  geometry.rotateX(-Math.PI / 2);
  geometry.scale(1, 0.3, 1);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: V_COLOR, depthTest: false, transparent: true }));
  mesh.renderOrder = 10;
  mesh.visible = false;
  // white border: a slightly larger copy drawn just behind the arrow
  const outline = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false, transparent: true }));
  outline.scale.set(1.35, 1.35, 1.35);
  outline.renderOrder = 9;
  mesh.add(outline);
  return mesh;
}

export function createHoloScene(data: HoloMapData): HoloScene {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement;
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;';
  const labelLayer = document.createElement('div');
  labelLayer.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none;';

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 40, 60000);
  const controls = new OrbitControls(camera, canvas);
  controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
  controls.screenSpacePanning = false;
  controls.maxPolarAngle = Math.PI * 0.48;
  controls.minDistance = 80;
  controls.maxDistance = 15000;

  // the glb nodes keep their own transforms (cliffs are placed by theirs)
  const paint = (name: string, material: THREE.Material) => {
    data.meshes.getObjectByName(name)?.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = material;
    });
  };
  for (const [name, color] of LAYERS) paint(name, flat(color, name !== 'terrain', name === 'metro' ? METRO_OPACITY : 1));
  paint('roads', roadMaterial());
  scene.add(data.meshes);
  // the surfaces the user sees and can click, buildings left out
  const ground = GROUND_LAYERS.flatMap((name) => data.meshes.getObjectByName(name) ?? []);
  scene.add(buildCubes(data.cubes));
  const districts = buildDistricts(data.districts, labelLayer);
  scene.add(districts.group);

  const vMarker = buildVMarker();
  scene.add(vMarker);
  // V's beam and pulse ring stand apart from the arrow: the beam keeps its world height, the ring is sized per frame
  const vBeamMaterial = new THREE.LineBasicMaterial({ color: V_COLOR, transparent: true, opacity: 0.8, depthTest: false });
  const vBeam = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, V_BEAM, 0)]), vBeamMaterial);
  vBeam.renderOrder = 10;
  const vPulseMaterial = new THREE.MeshBasicMaterial({ color: V_COLOR, transparent: true, depthTest: false, side: THREE.DoubleSide });
  const vPulse = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48).rotateX(-Math.PI / 2), vPulseMaterial);
  vPulse.renderOrder = 10;
  vBeam.visible = false;
  vPulse.visible = false;
  scene.add(vBeam, vPulse);

  // one material (and texture) per kind, one sprite per shown pin, both reused by every setPins
  const pinMaterials = new Map<HoloPinKind, THREE.SpriteMaterial>();
  const pinSprites: THREE.Sprite[] = [];
  let shownPins: HoloPin[] = [];
  const pinGroup = new THREE.Group();
  scene.add(pinGroup);
  const pinMaterial = (kind: HoloPinKind): THREE.SpriteMaterial => {
    let material = pinMaterials.get(kind);
    if (!material) {
      material = new THREE.SpriteMaterial({
        map: drawPinBadge(kind, PIN_COLORS[kind]), depthTest: false, transparent: true, sizeAttenuation: false,
      });
      pinMaterials.set(kind, material);
    }
    return material;
  };

  const destination = new THREE.Group();
  const beamMaterial = new THREE.LineBasicMaterial({ color: MY_DESTINATION, transparent: true, depthTest: false });
  const beam = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, BEAM, 0)]), beamMaterial);
  beam.renderOrder = 9;
  const ringMaterial = new THREE.MeshBasicMaterial({ color: MY_DESTINATION, transparent: true, depthTest: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.4, 32).rotateX(-Math.PI / 2), ringMaterial);
  ring.renderOrder = 9;
  // the pin icon stands on the point: its tip is the anchor, whatever the camera angle
  const pinSpriteMaterial = new THREE.SpriteMaterial({
    map: drawDestinationPin(), color: MY_DESTINATION, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false,
  });
  const destinationPin = new THREE.Sprite(pinSpriteMaterial);
  destinationPin.center.set(0.5, 0);
  destinationPin.renderOrder = 12;
  destination.add(beam, ring, destinationPin);
  destination.visible = false;
  scene.add(destination);

  let pose: HoloPose | null = null;
  let locale = 'fr';
  let fallback = 'fr';
  let host: HTMLElement | null = null;
  const resizer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => resize());
  const tmp = new THREE.Vector3();

  function size(): { width: number; height: number } {
    return { width: canvas.clientWidth || 1, height: canvas.clientHeight || 1 };
  }

  function resize() {
    const { width, height } = size();
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    sizeSprites();
  }

  /** the sprite scale that gives `px` pixels on screen (sizeAttenuation off: the scale is a share of the view height) */
  function spriteScale(px: number): number {
    return (2 * px * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / size().height;
  }

  function sizeSprites() {
    const pin = spriteScale(PIN_PX);
    for (const sprite of pinSprites) sprite.scale.set(pin, pin, 1);
    const dest = spriteScale(DESTINATION_PX);
    destinationPin.scale.set(dest, dest, 1);
  }

  function screenScale(object: THREE.Object3D) {
    object.scale.setScalar(camera.position.distanceTo(object.position) * MARKER_SCALE);
  }

  function placeLabels() {
    const dist = camera.position.distanceTo(controls.target);
    const { width, height } = size();
    for (const l of districts.labels) {
      tmp.copy(l.pos).project(camera);
      const show = tmp.z < 1 && (l.major ? dist > 900 : dist < 4500);
      l.el.style.display = show ? '' : 'none';
      if (show) l.el.style.transform = `translate(-50%, -50%) translate(${(tmp.x * 0.5 + 0.5) * width}px, ${(-tmp.y * 0.5 + 0.5) * height}px)`;
    }
  }

  let sourcePins: readonly HoloPin[] = [];
  let previousCell = -1;
  function refreshGroups(force=false) {
    const dist = camera.position.distanceTo(controls.target);
    const cell = dist > 8000 ? 400 : dist > 4000 ? 200 : dist > 1800 ? 90 : dist > 800 ? 40 : 0;
    if (!force && previousCell === cell) return;
    previousCell=cell;
    const pins=groupPins(sourcePins,cell);
    shownPins=pins;
    while (pinSprites.length < pins.length) {
      const sprite = new THREE.Sprite(pinMaterial('other'));
      sprite.renderOrder = 8;
      pinSprites.push(sprite);
      pinGroup.add(sprite);
    }
    sizeSprites();
    pinSprites.forEach((sprite, i) => {
      const pin = pins[i];
      sprite.visible = pin !== undefined;
      if (!pin) return;
      sprite.material = pinMaterial(pin.kind);
      sprite.position.copy(toThree(pin));
    });
  }

  function frame(time = 0) {
    uTime.value = time / 1000;
    districts.flicker(time);
    controls.update();
    if (vMarker.visible) {
      screenScale(vMarker);
      // the ring grows from the arrow's size to about five times that while it fades out
      const phase = (time % V_PULSE_MS) / V_PULSE_MS;
      vPulse.scale.setScalar(camera.position.distanceTo(vMarker.position) * MARKER_SCALE * (1 + 4 * phase));
      vPulseMaterial.opacity = 0.8 * (1 - phase);
    }
    if (destination.visible) {
      const s = camera.position.distanceTo(destination.position) * MARKER_SCALE;
      ring.scale.setScalar(s);
    }
    refreshGroups();
    renderer.render(scene, camera);
    placeLabels();
  }

  function localPoint(clientX: number, clientY: number): { x: number; y: number; ndc: THREE.Vector2 } {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    return { x, y, ndc: new THREE.Vector2((x / (rect.width || 1)) * 2 - 1, -(y / (rect.height || 1)) * 2 + 1) };
  }

  function setLabelsText() {
    for (const l of districts.labels) l.el.textContent = pickText(l.district.name, locale, fallback);
  }
  setLabelsText();

  return {
    attach(target) {
      host = target;
      target.appendChild(canvas);
      target.appendChild(labelLayer);
      resizer?.observe(canvas);
      resize();
      renderer.setAnimationLoop(frame);
    },
    detach() {
      renderer.setAnimationLoop(null);
      resizer?.disconnect();
      if (host) {
        canvas.remove();
        labelLayer.remove();
        host = null;
      }
    },
    focus(p) {
      const target = toThree(p);
      controls.target.copy(target);
      // a hair south of the target, so north (-z) is up on screen
      camera.position.set(target.x, target.y + OPEN_DISTANCE, target.z + 0.01);
      controls.update();
    },
    setPose(p) {
      pose = p;
      vMarker.visible = p !== null;
      vBeam.visible = p !== null;
      vPulse.visible = p !== null;
      if (!p) return;
      vMarker.position.copy(toThree(p));
      vBeam.position.copy(vMarker.position);
      vPulse.position.copy(vMarker.position);
      vMarker.rotation.y = THREE.MathUtils.degToRad(p.yaw);
    },
    setPins(pins) {
      sourcePins = pins;
      refreshGroups(true);
    },
    setDestination(d) {
      destination.visible = d !== null;
      if (!d) return;
      destination.position.copy(toThree(d));
      const color = d.mine ? MY_DESTINATION : FOREIGN_DESTINATION;
      const opacity = d.state === 'pending' ? 0.45 : 1;
      for (const material of [beamMaterial, ringMaterial, pinSpriteMaterial]) {
        material.color.set(color);
        material.opacity = opacity;
      }
    },
    setLocale(l, d) {
      locale = l;
      if (d) fallback = d;
      setLabelsText();
    },
    pick(clientX, clientY) {
      const { ndc } = localPoint(clientX, clientY);
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(ndc, camera);
      let point = pickGround(raycaster, ground);
      if (!point) {
        const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(pose?.z ?? 0));
        point = raycaster.ray.intersectPlane(plane, new THREE.Vector3()) ?? controls.target.clone();
      }
      return { x: point.x, y: -point.z, z: point.y };
    },
    destinationDistance(clientX, clientY) {
      if (!destination.visible) return Number.POSITIVE_INFINITY;
      const { x, y } = localPoint(clientX, clientY);
      const { width, height } = size();
      tmp.copy(destination.position).project(camera);
      if (tmp.z >= 1) return Number.POSITIVE_INFINITY;
      return distanceToPinMiddle((tmp.x * 0.5 + 0.5) * width, (-tmp.y * 0.5 + 0.5) * height, DESTINATION_PX, x, y);
    },
    pinAt(clientX, clientY) {
      const { x, y } = localPoint(clientX, clientY);
      const { width, height } = size();
      const candidates = shownPins.flatMap((pin) => {
        tmp.copy(toThree(pin)).project(camera);
        if (tmp.z >= 1) return [];
        return [{ item: pin, x: (tmp.x * 0.5 + 0.5) * width, y: (-tmp.y * 0.5 + 0.5) * height, radius: PIN_PX / 2 }];
      });
      return nearestPin(candidates, x, y);
    },
  };
}
