import * as THREE from 'three';
import type { HoloPinKind } from '../../../../shared/holo-map';

/** Texture size in pixels (a round badge with a white glyph). */
const SIZE = 128;

type Draw = (c: CanvasRenderingContext2D) => void;

const outline = (path:string): Draw => c => {
  c.lineWidth=7;
  c.lineJoin='round';
  c.lineCap='round';
  c.stroke(new Path2D(path));
};

// Glyphs are drawn white on a 128 px canvas, centred on (64, 64), inside a radius of about 34.
const GLYPHS: Record<HoloPinKind, Draw> = {
  travel: outline('M29 60 L96 29 L64 97 L58 69 Z'),
  home: outline('M32 63 L64 32 L96 63 M43 56 V91 H85 V56 M64 91 V72'),
  contract: outline('M36 49 H92 V88 H36 Z M53 48 V38 H75 V48 M37 65 H91'),
  quest: outline('M64 31 L95 64 L64 97 L33 64 Z M64 48 V68 M64 79 V80'),
  poi: outline('M64 31 L73 53 L97 55 L79 71 L84 94 L64 81 L43 94 L48 71 L31 55 L55 53 Z'),
  vehicle: outline('M35 79 H93 V62 L83 43 H45 L35 62 Z M35 62 H93 M46 81 V88 M82 81 V88'),
  service: outline('M39 87 L72 54 M72 54 L67 40 L79 32 L80 44 L94 45 L86 58 Z'),
  danger: outline('M31 91 L64 32 L97 91 Z M64 53 V69 M64 80 V81'),
  interaction: outline('M35 40 H93 V77 H62 L48 91 V77 H35 Z M50 58 H78'),
  loot: outline('M36 50 L64 36 L92 50 V79 L64 94 L36 79 Z M36 50 L64 64 L92 50 M64 64 V94'),
  // person: head and shoulders
  player: (c) => {
    c.beginPath(); c.arc(64, 50, 12, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(64, 96, 26, Math.PI, 0); c.closePath(); c.fill();
  },
  // dollar sign
  atm: (c) => {
    c.font = 'bold 64px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('$', 64, 68);
  },
  // desk with a person behind it
  counter: (c) => {
    c.beginPath(); c.arc(64, 44, 11, 0, Math.PI * 2); c.fill();
    c.fillRect(34, 66, 60, 10);
    c.fillRect(40, 76, 8, 18); c.fillRect(80, 76, 8, 18);
  },
  // shopping bag
  shop: (c) => {
    c.beginPath(); c.moveTo(42, 56); c.lineTo(86, 56); c.lineTo(92, 94); c.lineTo(36, 94); c.closePath(); c.fill();
    c.lineWidth = 6; c.beginPath(); c.arc(64, 56, 14, Math.PI, 0); c.stroke();
  },
  // car seen from the side
  garage: (c) => {
    c.beginPath(); c.moveTo(34, 76); c.lineTo(40, 58); c.lineTo(54, 50); c.lineTo(76, 50); c.lineTo(88, 62); c.lineTo(96, 66);
    c.lineTo(96, 76); c.closePath(); c.fill();
    c.fillStyle = '#000'; c.globalCompositeOperation = 'destination-out';
    c.beginPath(); c.arc(48, 80, 9, 0, Math.PI * 2); c.arc(82, 80, 9, 0, Math.PI * 2); c.fill();
    c.globalCompositeOperation = 'source-over'; c.fillStyle = '#fff';
    c.beginPath(); c.arc(48, 80, 6, 0, Math.PI * 2); c.arc(82, 80, 6, 0, Math.PI * 2); c.fill();
  },
  // cross
  medical: (c) => {
    c.fillRect(54, 34, 20, 60); c.fillRect(34, 54, 60, 20);
  },
  // shield
  police: (c) => {
    c.beginPath(); c.moveTo(64, 32); c.lineTo(92, 42); c.lineTo(90, 70); c.quadraticCurveTo(84, 90, 64, 98);
    c.quadraticCurveTo(44, 90, 38, 70); c.lineTo(36, 42); c.closePath(); c.fill();
  },
  // cocktail glass
  bar: (c) => {
    c.beginPath(); c.moveTo(36, 40); c.lineTo(92, 40); c.lineTo(64, 72); c.closePath(); c.fill();
    c.fillRect(61, 70, 6, 22); c.fillRect(46, 90, 36, 6);
  },
  // diamond
  custom: (c) => {
    c.beginPath(); c.moveTo(64, 32); c.lineTo(94, 64); c.lineTo(64, 96); c.lineTo(34, 64); c.closePath(); c.fill();
  },
  // dot
  other: (c) => {
    c.beginPath(); c.arc(64, 64, 16, 0, Math.PI * 2); c.fill();
  },
};

function makeCanvas(): { canvas: HTMLCanvasElement; c: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('2d canvas unavailable');
  return { canvas, c };
}

/** A round badge in `color` with the kind's white glyph. */
export function drawPinBadge(kind: HoloPinKind, color: string): THREE.CanvasTexture {
  const { canvas, c } = makeCanvas();
  c.beginPath(); c.arc(64, 64, 58, 0, Math.PI * 2);
  c.fillStyle = color; c.fill();
  c.lineWidth = 6; c.strokeStyle = '#0a1322'; c.stroke();
  c.fillStyle = '#fff'; c.strokeStyle = '#fff';
  GLYPHS[kind](c);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** A white teardrop pin whose tip is the bottom centre of the texture; tinted by the sprite colour. */
export function drawDestinationPin(): THREE.CanvasTexture {
  const { canvas, c } = makeCanvas();
  c.beginPath();
  c.moveTo(64, 124);
  c.bezierCurveTo(30, 80, 18, 62, 18, 46);
  c.arc(64, 46, 46, Math.PI, 0);
  c.bezierCurveTo(110, 62, 98, 80, 64, 124);
  c.closePath();
  c.fillStyle = '#fff'; c.fill();
  c.lineWidth = 5; c.strokeStyle = '#0a1322'; c.stroke();
  c.globalCompositeOperation = 'destination-out';
  c.beginPath(); c.arc(64, 46, 16, 0, Math.PI * 2); c.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
