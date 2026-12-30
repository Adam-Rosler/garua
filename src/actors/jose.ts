// Bespoke desktop styling & animated layered wavy hair for major villain José and his husband Darío.
// Completely independent of heroes.ts; builds surface-conformed couture tailoring, 18k gold jewelry,
// silk accents, and multi-layered wavy dark hair locks with live spring-damped motion from the loaded GMDL.
import type { Ctx } from '../core/types';
import { IF, INST, type MeshData, type ModelHandle } from '../gfx/scene';
import { MF } from '../gfx/materials';
import type { Sign } from '../gfx/signs';
import { J, SK, type SkelClass } from './skel';
import type { Human } from './human';
import type { Attachment } from './index';
import { Kit, type P3 } from '../ai/peds/meshkit';

type Persona = 'jose' | 'dario';

interface BodyGeo {
  pos: Float32Array;
  idx: Uint32Array;
  jnt: Uint8Array;
  wgt: Uint8Array;
  byBone: Map<number, number[]>;
  /** head and neck, for what has to lie on the scalp */
  head?: { pos: Float32Array; idx: Uint32Array };
}

interface PartSpec {
  bone: string;
  model: ModelHandle;
  dyn: boolean;
  hideFP?: boolean;
  /** Optional spring-damped flowing hair pivot in bone-local coords */
  sway?: { pivot: P3; gainY: number; gainP: number; freq: number; phase: number; amp: number; /** hangs behind the shoulders */ back?: boolean };
}

interface ActiveRec {
  persona: Persona;
  items: { att: Attachment; dyn: boolean; sway?: PartSpec['sway']; curY: number; velY: number; curP: number; velP: number }[];
  prevYaw: number;
  prevX: number;
  prevZ: number;
  time: number;
  /** how far the lengths hang away from the head, towards the vertical (rotation about Y and Z of the head) */
  hang: [number, number];
}

const PI = Math.PI, TAU = PI * 2;
const ATLAS_W = 1024, ATLAS_H = 512;

// ---------------------------------------------------------------------------
// 1. High-DPI 1024x512 Canvas2D Atlas:
//    - Left half (0..512, 0..512): four strips of dark hair strands, cut out by alpha
//    - Top-right (512..1024, 0..256): 18k Gold Baroque-Andean silk brocade trim (lapels & cuffs)
//    - Bottom-right (512..768, 256..512): José luxury gold/obsidian dress watch dial
//    - Bottom-far-right (768..1024, 256..512): Darío champagne/gold dress watch dial & medallion
// ---------------------------------------------------------------------------
function paintJoseAtlas(g: OffscreenCanvasRenderingContext2D, w: number, h: number) {
  g.clearRect(0, 0, w, h);

  // =========================================================================
  // TILE HAIR (0, 0, 512, 512): four strips of parallel strands, V = 0 roots -> V = 1 ends.
  //   The waves are in the geometry. A strip is made of bundles that part, thin out and end at different heights;
  //   a dark bed under the strands closes it in the middle of its length only.
  // =========================================================================
  {
    let s = 133791;
    const rnd = () => (s = s * 48271 % 2147483647) / 2147483647;
    g.save();
    g.beginPath(); g.rect(0, 0, 512, 512); g.clip();
    g.lineCap = 'round';
    // [left, right, bundles, strands per bundle, bed]
    for (const [x0, x1, bundles, per, bed] of [[3, 148, 15, 60, 1], [155, 292, 13, 54, 0.9], [298, 420, 9, 46, 0.5], [426, 509, 7, 11, 0]]) {
      const w = x1 - x0;
      for (let layer = 0; layer < 3; layer++) for (let b = 0; b < bundles; b++) {
        const c = x0 + w * (0.5 + 0.42 * Math.sin(((b + 0.5 + (rnd() - 0.5) * 0.8) / bundles - 0.5) * PI)), edge = Math.min(1, Math.min(c - x0, x1 - c) / (w * 0.30));
        const root = (1 - edge) * 60 * rnd(), end = 512 * (0.62 + 0.37 * rnd() * (0.35 + 0.65 * edge)), half = w / bundles * (0.62 + 0.4 * rnd()) * (0.45 + 0.55 * edge), drift = (rnd() - 0.5) * w * 0.14;
        // dark at the bottom, the lit strands last
        const tone = layer === 0 ? 0.6 : 0.88 + 0.26 * rnd();
        if (layer === 0 && bed && edge > 0.7) {
          g.fillStyle = `rgba(15, 10, 7, ${bed})`; g.beginPath(); g.moveTo(c - half, root + 26);
          g.lineTo(c - half * 0.9 + drift * 0.6, end * 0.62); g.lineTo(c + drift, end * 0.93); g.lineTo(c + half * 0.9 + drift * 0.6, end * 0.62); g.lineTo(c + half, root + 26); g.closePath(); g.fill();
        }
        for (let k = 0; k < per * (0.35 + 0.65 * edge) / (layer === 0 ? 2 : 1); k++) {
          const a = Math.max(x0 + 2, Math.min(x1 - 2, c + (rnd() + rnd() - 1) * half * 1.6)), own = tone * (0.70 + 0.60 * rnd()), r0 = root + rnd() ** 1.5 * 34, r1 = Math.min(509, end * (0.80 + 0.22 * rnd())), bow = (rnd() - 0.5) * 8;
          const wide = (layer === 0 ? 2.2 : 1.0) * (0.7 + 0.6 * rnd()), p0 = rnd() * TAU, p1 = 3 + rnd() * 6;
          let px = a, py = r0; const n = 16;
          for (let j = 1; j <= n; j++) {
            const t = j / n, y = r0 + (r1 - r0) * t, x = Math.max(x0 + 1.5, Math.min(x1 - 1.5, mix(a, c, 0.55 * smooth(0.45, 1, t)) + drift * t * t + bow * Math.sin(t * 5 + b)));
            // a strand comes to the light and goes under again
            const lit = own * (1 + 0.30 * Math.sin(p0 + p1 * t));
            g.lineWidth = wide * (0.35 + 0.65 * Math.min(1, t * 9)) * (1 - 0.6 * t ** 3);
            g.strokeStyle = `rgba(${Math.min(120, 44 * lit) | 0}, ${Math.min(92, 29 * lit) | 0}, ${Math.min(70, 20 * lit) | 0}, ${layer === 0 ? 1 : 0.85})`; g.beginPath(); g.moveTo(px, py); g.lineTo(x, y); g.stroke(); px = x; py = y;
          }
        }
      }
    }
    g.restore();
    // single hairs, one texel wide: each runs beside its neighbour, comes to the light and goes under
    const im = g.getImageData(0, 0, 512, 512), px = im.data, hair = Float32Array.from({ length: 640 * 9 }, rnd);
    for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
      const o = (y * 512 + x) * 4; if (!px[o + 3]) continue;
      const c = x + 40 + 5 * Math.sin(y * 0.011 + x * 0.018) + 1.5 * Math.sin(y * 0.031 + x * 0.05), i = Math.floor(c), f = c - i, r = y / 64 + hair[i] , j = Math.floor(r), k = r - j;
      const at = (n: number) => mix(hair[(j % 9) * 640 + n], hair[((j + 1) % 9) * 640 + n], k), m = 0.60 + 0.80 * mix(at(i), at(i + 1), f);
      px[o] = Math.min(255, px[o] * m); px[o + 1] = Math.min(255, px[o + 1] * m); px[o + 2] = Math.min(255, px[o + 2] * m);
    }
    g.putImageData(im, 0, 0);
  }

  // =========================================================================
  // TILE BROCADE (512, 0, 512, 256): Imperial Burgundy Silk + 18k Gold Filigree & Andean Stepped Trim
  // =========================================================================
  {
    const x0 = 512, y0 = 0, W = 512, H = 256;
    g.save();
    g.beginPath(); g.rect(x0, y0, W, H); g.clip();

    // Deep imperial oxblood-burgundy silk-satin ground
    const bg = g.createLinearGradient(x0, y0, x0 + W, y0);
    bg.addColorStop(0.0, '#2a0810');
    bg.addColorStop(0.5, '#4c0f1b');
    bg.addColorStop(1.0, '#2a0810');
    g.fillStyle = bg;
    g.fillRect(x0, y0, W, H);

    // Subtle woven jacquard diagonal silk ribs
    g.strokeStyle = 'rgba(255, 224, 160, 0.05)';
    g.lineWidth = 2;
    for (let i = -H; i < W + H; i += 8) {
      g.beginPath(); g.moveTo(x0 + i, y0); g.lineTo(x0 + i - H, y0 + H); g.stroke();
    }

    // Gleaming 18k gold piping borders along both long edges
    const drawGoldPipe = (py: number, lw: number) => {
      const grd = g.createLinearGradient(0, py - lw, 0, py + lw);
      grd.addColorStop(0, '#8d6219');
      grd.addColorStop(0.45, '#f4d37c');
      grd.addColorStop(0.75, '#c9932e');
      grd.addColorStop(1, '#6f4b10');
      g.fillStyle = grd;
      g.fillRect(x0, py - lw * 0.5, W, lw);
    };
    drawGoldPipe(y0 + 14, 11);
    drawGoldPipe(y0 + 30, 3.5);
    drawGoldPipe(y0 + H - 14, 11);
    drawGoldPipe(y0 + H - 30, 3.5);

    // Intricate baroque-Andean gold embroidery scroll & stepped diamond brocade along the center
    const cy = y0 + H * 0.5;
    const cells = 4;
    const cw = W / cells;
    for (let i = 0; i < cells; i++) {
      const cx = x0 + (i + 0.5) * cw;
      // Stepped gold Chakana-inspired baroque medallion
      g.strokeStyle = '#e7bd58';
      g.lineWidth = 4.5;
      g.beginPath();
      g.moveTo(cx, cy - 66);
      g.lineTo(cx + 50, cy);
      g.lineTo(cx, cy + 66);
      g.lineTo(cx - 50, cy);
      g.closePath();
      g.stroke();

      g.fillStyle = 'rgba(218, 165, 58, 0.22)';
      g.fill();

      // Inner gold filigree S-scrolls radiating from center
      g.strokeStyle = '#f6dc8e';
      g.lineWidth = 3;
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          g.beginPath();
          g.moveTo(cx, cy);
          g.bezierCurveTo(cx + sx * 24, cy + sy * 8, cx + sx * 16, cy + sy * 44, cx + sx * 42, cy + sy * 34);
          g.stroke();
        }
      }
      // Central 18k gold Chakana boss
      const r = 16, s = r / 3;
      const pts: [number, number][] = [
        [-s, -3 * s], [s, -3 * s], [s, -2 * s], [2 * s, -2 * s], [2 * s, -s], [3 * s, -s],
        [3 * s, s], [2 * s, s], [2 * s, 2 * s], [s, 2 * s], [s, 3 * s], [-s, 3 * s],
        [-s, 2 * s], [-2 * s, 2 * s], [-2 * s, s], [-3 * s, s], [-3 * s, -s], [-2 * s, -s],
        [-2 * s, -2 * s], [-s, -2 * s],
      ];
      g.fillStyle = '#f2cc6c';
      g.beginPath();
      pts.forEach(([px, py], k) => k ? g.lineTo(cx + px, cy + py) : g.moveTo(cx + px, cy + py));
      g.closePath();
      g.fill();
      g.fillStyle = '#5c111e';
      g.beginPath(); g.arc(cx, cy, 4.5, 0, TAU); g.fill();
    }
    g.restore();
  }

  // =========================================================================
  // TILE WATCH_JOSE (512, 256, 256, 256): Obsidian & 18k Gold Luxury Dress Watch Dial
  // =========================================================================
  {
    const cx = 640, cy = 384, R = 108;
    g.save();
    g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fillStyle = '#c99532'; g.fill();
    g.beginPath(); g.arc(cx, cy, R - 11, 0, TAU); g.fillStyle = '#120b0f'; g.fill();
    // Sunburst obsidian-burgundy inner ring
    const gr = g.createRadialGradient(cx, cy, 8, cx, cy, R - 16);
    gr.addColorStop(0, '#361019'); gr.addColorStop(1, '#0c080a');
    g.fillStyle = gr;
    g.beginPath(); g.arc(cx, cy, R - 16, 0, TAU); g.fill();
    g.strokeStyle = '#f2cc6c'; g.lineWidth = 4.5;
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * (R - 30), cy + Math.sin(a) * (R - 30));
      g.lineTo(cx + Math.cos(a) * (R - 15), cy + Math.sin(a) * (R - 15));
      g.stroke();
    }
    g.lineCap = 'round';
    g.strokeStyle = '#f6dc8e'; g.lineWidth = 6;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + 36, cy - 34); g.stroke();
    g.lineWidth = 4;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx - 26, cy - 60); g.stroke();
    g.beginPath(); g.arc(cx, cy, 8, 0, TAU); g.fillStyle = '#e7b84d'; g.fill();
    g.restore();
  }

  // =========================================================================
  // TILE WATCH_DARIO (768, 256, 256, 256): Champagne-Ivory & Gold Minimalist Dress Dial
  // =========================================================================
  {
    const cx = 896, cy = 384, R = 108;
    g.save();
    g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fillStyle = '#cba046'; g.fill();
    g.beginPath(); g.arc(cx, cy, R - 10, 0, TAU); g.fillStyle = '#f3ebd8'; g.fill();
    g.strokeStyle = '#2d241e'; g.lineWidth = 3.5;
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * (R - 28), cy + Math.sin(a) * (R - 28));
      g.lineTo(cx + Math.cos(a) * (R - 15), cy + Math.sin(a) * (R - 15));
      g.stroke();
    }
    g.lineCap = 'round';
    g.strokeStyle = '#9c7120'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx - 34, cy - 32); g.stroke();
    g.lineWidth = 3.5;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + 50, cy - 22); g.stroke();
    g.beginPath(); g.arc(cx, cy, 6, 0, TAU); g.fillStyle = '#9c7120'; g.fill();
    g.restore();
  }
}

// ---------------------------------------------------------------------------
// 2. Geometry & Surface Conforming Helpers (Self-contained)
// ---------------------------------------------------------------------------
function toBone(ib: Float32Array, boneIdx: number, p: P3): P3 {
  const o = boneIdx * 12;
  return [
    ib[o] * p[0] + ib[o + 1] * p[1] + ib[o + 2] * p[2] + ib[o + 3],
    ib[o + 4] * p[0] + ib[o + 5] * p[1] + ib[o + 6] * p[2] + ib[o + 7],
    ib[o + 8] * p[0] + ib[o + 9] * p[1] + ib[o + 10] * p[2] + ib[o + 11],
  ];
}
function dirToBone(ib: Float32Array, boneIdx: number, d: P3): P3 {
  const o = boneIdx * 12;
  return [
    ib[o] * d[0] + ib[o + 1] * d[1] + ib[o + 2] * d[2],
    ib[o + 4] * d[0] + ib[o + 5] * d[1] + ib[o + 6] * d[2],
    ib[o + 8] * d[0] + ib[o + 9] * d[1] + ib[o + 10] * d[2],
  ];
}
function fromBone(ib: Float32Array, boneIdx: number, p: P3): P3 {
  const o = boneIdx * 12;
  const x = p[0] - ib[o + 3], y = p[1] - ib[o + 7], z = p[2] - ib[o + 11];
  return [
    ib[o] * x + ib[o + 4] * y + ib[o + 8] * z,
    ib[o + 1] * x + ib[o + 5] * y + ib[o + 9] * z,
    ib[o + 2] * x + ib[o + 6] * y + ib[o + 10] * z,
  ];
}
function dirFromBone(ib: Float32Array, boneIdx: number, d: P3): P3 {
  const o = boneIdx * 12;
  return [
    ib[o] * d[0] + ib[o + 4] * d[1] + ib[o + 8] * d[2],
    ib[o + 1] * d[0] + ib[o + 5] * d[1] + ib[o + 9] * d[2],
    ib[o + 2] * d[0] + ib[o + 6] * d[1] + ib[o + 10] * d[2],
  ];
}
function norm3(v: P3): P3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
function cross3(a: P3, b: P3): P3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function rayBody(geo: BodyGeo, origin: P3, dir: P3, maxT: number, allowBones?: Set<number>): { p: P3; n: P3; t: number } | null {
  const { pos, idx, byBone } = geo;
  let bestT = maxT, hitN: P3 | null = null;
  const check = (i: number) => {
    const ia = idx[i], ib = idx[i + 1], ic = idx[i + 2];
    const ax = pos[ia * 3], ay = pos[ia * 3 + 1], az = pos[ia * 3 + 2];
    const e1x = pos[ib * 3] - ax, e1y = pos[ib * 3 + 1] - ay, e1z = pos[ib * 3 + 2] - az;
    const e2x = pos[ic * 3] - ax, e2y = pos[ic * 3 + 1] - ay, e2z = pos[ic * 3 + 2] - az;
    const px = dir[1] * e2z - dir[2] * e2y, py = dir[2] * e2x - dir[0] * e2z, pz = dir[0] * e2y - dir[1] * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-8) return;
    const inv = 1 / det;
    const tx = origin[0] - ax, ty = origin[1] - ay, tz = origin[2] - az;
    const u = (tx * px + ty * py + tz * pz) * inv;
    if (u < -1e-4 || u > 1 + 1e-4) return;
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
    const v = (dir[0] * qx + dir[1] * qy + dir[2] * qz) * inv;
    if (v < -1e-4 || u + v > 1 + 1e-4) return;
    const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
    if (t > 1e-4 && t < bestT) {
      let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      if (nx * dir[0] + ny * dir[1] + nz * dir[2] > 0) { nx = -nx; ny = -ny; nz = -nz; }
      bestT = t; hitN = [nx, ny, nz];
    }
  };
  if (allowBones) {
    for (const b of allowBones) {
      const list = byBone.get(b);
      if (list) for (let k = 0; k < list.length; k++) check(list[k]);
    }
  } else {
    for (let i = 0; i < idx.length; i += 3) check(i);
  }
  return hitN ? { p: [origin[0] + dir[0] * bestT, origin[1] + dir[1] * bestT, origin[2] + dir[2] * bestT], n: hitN, t: bestT } : null;
}

function orientToBone(cls: SkelClass, boneIdx: number, originM: P3, xM: P3, yM: P3, zM: P3) {
  const o = toBone(cls.ib, boneIdx, originM);
  const bx = norm3(dirToBone(cls.ib, boneIdx, xM));
  const by = norm3(dirToBone(cls.ib, boneIdx, yM));
  const bz = norm3(dirToBone(cls.ib, boneIdx, zM));
  return (p: P3): P3 => [
    o[0] + bx[0] * p[0] + by[0] * p[1] + bz[0] * p[2],
    o[1] + bx[1] * p[0] + by[1] * p[1] + bz[1] * p[2],
    o[2] + bx[2] * p[0] + by[2] * p[1] + bz[2] * p[2],
  ];
}

function transformMesh(m: MeshData, fn: (p: P3) => P3): MeshData {
  const pos = new Float32Array(m.pos.length);
  const srcN = m.nrm as Float32Array;
  const nrm = new Float32Array(srcN.length);
  const o0 = fn([0, 0, 0]);
  const dx = fn([1, 0, 0]).map((v, i) => v - o0[i]) as P3;
  const dy = fn([0, 1, 0]).map((v, i) => v - o0[i]) as P3;
  const dz = fn([0, 0, 1]).map((v, i) => v - o0[i]) as P3;
  for (let i = 0; i < pos.length; i += 3) {
    const p = fn([m.pos[i], m.pos[i + 1], m.pos[i + 2]]);
    pos[i] = p[0]; pos[i + 1] = p[1]; pos[i + 2] = p[2];
    const nn = norm3([
      dx[0] * srcN[i] + dy[0] * srcN[i + 1] + dz[0] * srcN[i + 2],
      dx[1] * srcN[i] + dy[1] * srcN[i + 1] + dz[1] * srcN[i + 2],
      dx[2] * srcN[i] + dy[2] * srcN[i + 1] + dz[2] * srcN[i + 2],
    ]);
    nrm[i] = nn[0]; nrm[i + 1] = nn[1]; nrm[i + 2] = nn[2];
  }
  return { ...m, pos, nrm };
}

function discMesh(radius: number, z: number, uvRect: [number, number, number, number], matId: number, seg = 18): MeshData {
  const [u0, v0, uw, vh] = uvRect;
  const pos = new Float32Array((seg + 1) * 3), nrm = new Float32Array((seg + 1) * 3), uv = new Float32Array((seg + 1) * 2);
  pos[2] = z; nrm[2] = 1; uv[0] = u0 + uw * 0.5; uv[1] = v0 + vh * 0.5;
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * TAU, c = Math.cos(a), s = Math.sin(a), k = i + 1;
    pos[k * 3] = c * radius; pos[k * 3 + 1] = s * radius; pos[k * 3 + 2] = z;
    nrm[k * 3 + 2] = 1;
    uv[k * 2] = u0 + (0.5 + c * 0.48) * uw;
    uv[k * 2 + 1] = v0 + (0.5 - s * 0.48) * vh;
  }
  const idx = new Uint32Array(seg * 3);
  for (let i = 0; i < seg; i++) { idx[i * 3] = 0; idx[i * 3 + 1] = i + 1; idx[i * 3 + 2] = ((i + 1) % seg) + 1; }
  return { pos, nrm, uv, idx, mat: matId };
}

/** Build a surface-conformed strip (e.g. gold-brocade lapel overlay) along a polyline on the jacket front. */
function buildLapelStrip(
  geo: BodyGeo, cls: SkelClass, boneIdx: number,
  spinePts: P3[], halfWidths: number[],
  uvRect: [number, number, number, number], matId: number, allow: Set<number>, proud = 0.0032, /** the ends lie on the cloth as well */ welt = false,
): MeshData {
  const nu = 5, nv = spinePts.length - 1;
  const [u0, v0, uw, vh] = uvRect;
  const pts: P3[] = [], nrms: P3[] = [], uvs: [number, number][] = [];
  for (let j = 0; j <= nv; j++) {
    const fv = j / nv;
    const c = spinePts[j];
    const pPrev = spinePts[Math.max(0, j - 1)], pNext = spinePts[Math.min(nv, j + 1)];
    const tang = norm3([pNext[0] - pPrev[0], pNext[1] - pPrev[1], pNext[2] - pPrev[2]]);
    const side = norm3(cross3([0, 0, 1], tang));
    const hw = halfWidths[j];
    for (let i = 0; i <= nu; i++) {
      const fu = i / nu;
      const sx = (fu - 0.5) * 2 * hw;
      const q: P3 = [c[0] + side[0] * sx, c[1] + side[1] * sx, c[2] + side[2] * sx];
      const hit = rayBody(geo, [q[0], q[1], q[2] + 0.16], [0, -0.06, -1], 0.28, allow);
      const hp = hit ? hit.p : q;
      const hn = hit ? norm3([hit.n[0] * 0.7, hit.n[1] * 0.7, hit.n[2] * 0.7 + 0.3]) : ([0, 0, 1] as P3);
      const edge = Math.min(fu, 1 - fu);
      const lift = edge < 0.08 || (welt && (j === 0 || j === nv)) ? -0.0008 : proud;
      pts.push(toBone(cls.ib, boneIdx, [hp[0] + hn[0] * lift, hp[1] + hn[1] * lift, hp[2] + hn[2] * lift]));
      nrms.push(norm3(dirToBone(cls.ib, boneIdx, hn)));
      uvs.push([u0 + fv * uw, v0 + fu * vh]);
    }
  }
  const pos = new Float32Array(pts.length * 3), nrm = new Float32Array(pts.length * 3), uv = new Float32Array(pts.length * 2);
  for (let k = 0; k < pts.length; k++) {
    pos[k * 3] = pts[k][0]; pos[k * 3 + 1] = pts[k][1]; pos[k * 3 + 2] = pts[k][2];
    nrm[k * 3] = nrms[k][0]; nrm[k * 3 + 1] = nrms[k][1]; nrm[k * 3 + 2] = nrms[k][2];
    uv[k * 2] = uvs[k][0]; uv[k * 2 + 1] = uvs[k][1];
  }
  const idx: number[] = [], W = nu + 1;
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
      const pa = pts[a], pb = pts[b], pc = pts[c];
      const cr = cross3([pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]], [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]]);
      if (cr[0] * nrms[a][0] + cr[1] * nrms[a][1] + cr[2] * nrms[a][2] >= 0) idx.push(a, b, d, a, d, c);
      else idx.push(a, d, b, a, c, d);
    }
  }
  return { pos, nrm, uv, idx: new Uint32Array(idx), mat: matId };
}

/** Middle line of the necklace, a closed ring in model space. In front it hangs in a V from the collar to the medallion (`c`), from there on it lies on the cloth round the neck. */
function necklace(body: BodyGeo, c: P3): P3[] {
  // only the cloth round the neck: the rest of the body would be tested a thousand times for nothing
  const near: number[] = []; for (let i = 0; i < body.idx.length; i += 3) { const y = [0, 1, 2].map(k => body.pos[body.idx[i + k] * 3 + 1]); if (Math.max(...y) > 1.40 && Math.min(...y) < 1.60) near.push(body.idx[i], body.idx[i + 1], body.idx[i + 2]); }
  const geo: BodyGeo = { ...body, idx: new Uint32Array(near) };
  const AX = -0.020, V: P3[] = [], R: P3[] = [];
  for (let i = 0; i <= 14; i++) { const u = (i / 14 - 0.5) * 1.72; V.push([c[0] + u * 0.058, c[1] + 0.062 - (1 - u * u) * 0.088, c[2] - 0.028 * u * u + 0.007 * (1 - u * u)]); }
  /** how far out the middle line has to be here to lie on the cloth */
  const lie = (x: number, y: number, z: number) => { const l = Math.hypot(x, z - AX), d: P3 = [x / l, 0, (z - AX) / l], h = rayBody(geo, [d[0] * 0.16, y, AX + d[2] * 0.16], [-d[0], 0, -d[2]], 0.15); return { d, l, r: h ? 0.16 - h.t + mix(0.0036, 0.0072, smooth(0.35, 0.8, d[2])) : l }; };
  for (let i = 1; i < 34; i++) {
    const a = mix(37, 323, i / 34) * PI / 180, k = Math.min(1, Math.min(i, 34 - i) / 9), y = mix(1.512, 1.549, k * (2 - k)), q = lie(Math.sin(a), y, AX + Math.cos(a));
    R.push([q.d[0] * q.r, y, AX + q.d[2] * q.r]);
  }
  // pulled taut, but never into the cloth
  for (let n = 0; n < 24; n++) for (let i = 0; i < R.length; i++) {
    const A = i ? R[i - 1] : V[V.length - 1], B = i < R.length - 1 ? R[i + 1] : V[0], p = R[i].map((v, k) => v * 0.4 + (A[k] + B[k]) * 0.3) as P3; R[i] = p;
    if (n % 4 === 3) { const q = lie(p[0], p[1], p[2]), r = Math.max(q.l, q.r); p[0] = q.d[0] * r; p[2] = AX + q.d[2] * r; }
  }
  // no corner where the V meets the collar
  for (let n = 0; n < 8; n++) for (const [P, Q, i, B] of [[V, R, 14, 0], [V, R, 0, R.length - 1]] as const) { const d = i ? -1 : 1, g = B ? -1 : 1; const at = (k: number) => k <= 0 ? P[i - k * d] : Q[B + (k - 1) * g]; for (let k = -3; k <= 3; k++) { const A = at(k - 1), C = at(k + 1), p = at(k); for (let x = 0; x < 3; x++) p[x] = p[x] * 0.5 + (A[x] + C[x]) * 0.25; const q = lie(p[0], p[1], p[2]); if (k > 0 && q.r > q.l) { p[0] = q.d[0] * q.r; p[2] = AX + q.d[2] * q.r; } } }
  const all = [...V.slice(7), ...R, ...V.slice(0, 8)], out: P3[] = [], N = all.length - 1;
  for (let i = 0; i < N; i++) for (const f of i > 9 && i < N - 10 ? [0] : [0, 0.5]) {
    const A = all[i ? i - 1 : N - 1], B = all[i], C = all[i + 1], D = all[i + 2 > N ? 1 : i + 2];
    out.push([0, 1, 2].map(k => 0.5 * (2 * B[k] + (C[k] - A[k]) * f + (2 * A[k] - 5 * B[k] + 4 * C[k] - D[k]) * f * f + (3 * B[k] - A[k] - 3 * C[k] + D[k]) * f * f * f)) as P3);
  }
  out.push([...all[N]] as P3);
  return out.map(p => [p[0] - c[0], p[1] - c[1], p[2] - c[2]]);
}

/** Silk square in the breast pocket: two layers of one cloth, each folded to a soft point, the folds run together in the pocket. x along the pocket, y up, z away from the chest, pocket edge at y = 0. */
function pocketSquare(k: Kit, mat: number) {
  /** middle, half width, height, distance from the chest, where its point is (-1..1), phase of the folds */
  const L: [number, number, number, number, number, number][] = [
    [0.0035, 0.0240, 0.0330, 0.0016, -0.30, 0.6],
    [0.0065, 0.0235, 0.0235, 0.0066, 0.34, 2.9],
  ];
  /** folds: broad rolls with narrow creases between them */
  const fold = (q: number) => 1 - 2 * Math.abs(Math.sin(q)) ** 0.8;
  for (const [x0, w, h, z0, tip, ph] of L) k.sheet(60, 9, (u, v) => {
    const a = u * TAU, c = Math.cos(a), s = Math.sin(a), e = Math.sign(c) * Math.abs(c) ** 0.9, d = e - tip, side = d < 0 ? d / (1 + tip) : d / (1 - tip);
    const top = h * (1 - 0.62 * (Math.sqrt(side * side + 0.035) - 0.187) ** 1.15), y = mix(-0.009, top, Math.sin(v * PI / 2) ** 0.9), t = clamp01(y / h);
    const x = x0 + e * w * mix(0.74, 1, smooth(0, 0.7, t)), out = smooth(-0.001, 0.010, y), roll = fold(d * 3.9 + ph + 0.5 * d * d);
    const z = mix(0.0003, z0, out) + s * mix(0.0008, 0.0026, out) * Math.sqrt(Math.max(0, 1 - v ** 8)) + roll * mix(0.0003, 0.0027, out) * (1 - 0.25 * smooth(0.6, 1, v)) + 0.0030 * t * t;
    return [x, y, z - x * x / 0.26];
  }, mat, { flip: true });
}

function buildCylWrap(
  geo: BodyGeo, cls: SkelClass, boneIdx: number,
  xStart: number, xEnd: number, uvRect: [number, number, number, number], matId: number,
  opts: { segU?: number; segV?: number; proud?: number; rim?: number; maxR?: number; allow?: Set<number>; uRepeat?: number } = {},
): MeshData {
  const segU = opts.segU ?? 24, segV = opts.segV ?? 3, proud = opts.proud ?? 0.0028, rim = opts.rim ?? -0.001, maxR = opts.maxR ?? 0.14;
  const [u0, v0, uw, vh] = uvRect, uRep = opts.uRepeat ?? 1;
  const radii: number[][] = [];
  for (let j = 0; j <= segV; j++) {
    const lx = xStart + (xEnd - xStart) * (j / segV);
    const row: number[] = [];
    for (let i = 0; i < segU; i++) {
      const a = (i / segU) * TAU, dy = Math.cos(a), dz = Math.sin(a);
      const hit = rayBody(geo, fromBone(cls.ib, boneIdx, [lx, dy * maxR, dz * maxR]), norm3(dirFromBone(cls.ib, boneIdx, [0, -dy, -dz])), maxR * 1.15, opts.allow);
      if (hit) { const hl = toBone(cls.ib, boneIdx, hit.p); row.push(Math.max(0.018, hl[1] * dy + hl[2] * dz)); }
      else row.push(NaN);
    }
    const valid = row.filter(Number.isFinite);
    const fb = valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : 0.044;
    for (let i = 0; i < segU; i++) if (!Number.isFinite(row[i])) row[i] = fb;
    const sm = row.slice();
    for (let i = 0; i < segU; i++) sm[i] = Math.max(row[i], (row[(i - 1 + segU) % segU] + row[i] * 2 + row[(i + 1) % segU]) * 0.25);
    radii.push(sm);
  }
  const pts: P3[] = [], nrms: P3[] = [], uvs: [number, number][] = [];
  for (let j = 0; j <= segV; j++) {
    const fv = j / segV, lx = xStart + (xEnd - xStart) * fv, lift = (j === 0 || j === segV) ? rim : proud;
    for (let i = 0; i <= segU; i++) {
      const ii = i % segU, a = (ii / segU) * TAU, dy = Math.cos(a), dz = Math.sin(a), r = radii[j][ii] + lift;
      pts.push([lx, dy * r, dz * r]);
      nrms.push([0, dy, dz]);
      const fu = (i / segU) * uRep;
      const uw0 = fu <= 1 ? fu : 1 - Math.abs(((fu % 2) + 2) % 2 - 1);
      uvs.push([u0 + uw0 * uw, v0 + fv * vh]);
    }
  }
  const pos = new Float32Array(pts.length * 3), nrm = new Float32Array(pts.length * 3), uv = new Float32Array(pts.length * 2);
  for (let k = 0; k < pts.length; k++) {
    const nn = norm3(nrms[k]);
    pos[k * 3] = pts[k][0]; pos[k * 3 + 1] = pts[k][1]; pos[k * 3 + 2] = pts[k][2];
    nrm[k * 3] = nn[0]; nrm[k * 3 + 1] = nn[1]; nrm[k * 3 + 2] = nn[2];
    uv[k * 2] = uvs[k][0]; uv[k * 2 + 1] = uvs[k][1];
  }
  const idx: number[] = [], W = segU + 1;
  for (let j = 0; j < segV; j++) {
    for (let i = 0; i < segU; i++) {
      const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
      const pa = pts[a], pb = pts[b], pc = pts[c];
      const cr = cross3([pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]], [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]]);
      if (cr[0] * nrms[a][0] + cr[1] * nrms[a][1] + cr[2] * nrms[a][2] >= 0) idx.push(a, b, d, a, d, c);
      else idx.push(a, d, b, a, c, d);
    }
  }
  return { pos, nrm, uv, idx: new Uint32Array(idx), mat: matId };
}

// ---------------------------------------------------------------------------
// 3. José's long wavy hair
//    Every lock is grown from a root on his real scalp (the head texture already paints the hairline and the
//    stubble, so the roots need no cap): combed away from the part, laid over the skull, then hanging in S-waves.
//    The upper half is rigid on the head; the lengths start under it and swing on the spring.
//    Worked out in model space (+X his left, +Y up, +Z forward) and handed over in head space.
// ---------------------------------------------------------------------------
type Mesh3 = { pos: Float32Array; idx: ArrayLike<number> };
type HairPart = 'crown' | 'back' | 'left' | 'right';
interface HairOut { pos: number[]; nrm: number[]; uv: number[]; col: number[]; idx: number[] }

/** middle of the skull: hair is laid around it, and the lengths swing around it so that they slide along the head instead of into it */
const SKULL: P3 = [0, 1.70, 0.004];
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** What the hair may not enter: the head as a radius per direction, the jacket as a height per (x, z). */
function hairSolid(head: Mesh3, body: Mesh3) {
  const NA = 80, NE = 48, R = new Float32Array(NA * NE);
  const [cx, cy, cz] = SKULL, p = head.pos, ix = head.idx;
  for (let t = 0; t + 2 < ix.length; t += 3) {
    const v: P3[] = [0, 1, 2].map(k => { const i = ix[t + k] * 3; return [p[i] - cx, p[i + 1] - cy, p[i + 2] - cz] as P3; });
    const az = v.map(q => Math.atan2(q[0], q[2])), el = v.map(q => Math.asin(q[1] / Math.hypot(q[0], q[1], q[2])));
    for (let k = 1; k < 3; k++) { while (az[k] - az[0] > PI) az[k] -= TAU; while (az[k] - az[0] < -PI) az[k] += TAU; }
    const e1: P3 = [v[1][0] - v[0][0], v[1][1] - v[0][1], v[1][2] - v[0][2]], e2: P3 = [v[2][0] - v[0][0], v[2][1] - v[0][1], v[2][2] - v[0][2]];
    const n = cross3(e1, e2), nd = n[0] * v[0][0] + n[1] * v[0][1] + n[2] * v[0][2];
    const j0 = Math.max(0, Math.ceil((Math.min(...el) / PI + 0.5) * NE - 0.5)), j1 = Math.min(NE - 1, Math.floor((Math.max(...el) / PI + 0.5) * NE - 0.5));
    const pole = Math.max(...el) > 1.35, i0 = pole ? 0 : Math.ceil(Math.min(...az) / TAU * NA - 0.5), i1 = pole ? NA - 1 : Math.floor(Math.max(...az) / TAU * NA - 0.5);
    for (let j = j0; j <= (pole ? NE - 1 : j1); j++) for (let i = i0; i <= i1; i++) {
      const a = (i + 0.5) / NA * TAU, e = ((j + 0.5) / NE - 0.5) * PI, d: P3 = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
      const nn = n[0] * d[0] + n[1] * d[1] + n[2] * d[2]; if (Math.abs(nn) < 1e-12) continue;
      const r = nd / nn; if (r <= 0) continue;
      let inside = true, sign = 0;
      for (let k = 0; k < 3 && inside; k++) { const c = cross3(v[k], v[(k + 1) % 3]), s = Math.sign(c[0] * d[0] + c[1] * d[1] + c[2] * d[2]); if (s && sign && s !== sign) inside = false; if (s) sign = s; }
      const o = j * NA + ((i % NA) + NA) % NA; if (inside && r > R[o]) R[o] = r;
    }
  }
  for (let pass = 0; pass < 6; pass++) for (let j = 0; j < NE; j++) for (let i = 0; i < NA; i++) if (!R[j * NA + i]) {
    let s = 0, n = 0; for (const [dj, di] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const r = j + dj < 0 || j + dj >= NE ? 0 : R[(j + dj) * NA + (i + di + NA) % NA]; if (r) { s += r; n++; } } if (n) R[j * NA + i] = s / n;
  }
  const G = 0.01, NX = 57, NZ = 45, X0 = -0.28, Z0 = -0.22, FLOOR = 1.15; let H = new Float32Array(NX * NZ).fill(FLOOR);
  const q = body.pos, jx = body.idx;
  for (let t = 0; t + 2 < jx.length; t += 3) {
    const a = jx[t] * 3, b = jx[t + 1] * 3, c = jx[t + 2] * 3; if (Math.max(q[a + 1], q[b + 1], q[c + 1]) < FLOOR) continue;
    const ux = q[b] - q[a], uz = q[b + 2] - q[a + 2], wx = q[c] - q[a], wz = q[c + 2] - q[a + 2], det = ux * wz - uz * wx; if (Math.abs(det) < 1e-9) continue;
    const i0 = Math.max(0, Math.ceil((Math.min(q[a], q[b], q[c]) - X0) / G)), i1 = Math.min(NX - 1, Math.floor((Math.max(q[a], q[b], q[c]) - X0) / G));
    const k0 = Math.max(0, Math.ceil((Math.min(q[a + 2], q[b + 2], q[c + 2]) - Z0) / G)), k1 = Math.min(NZ - 1, Math.floor((Math.max(q[a + 2], q[b + 2], q[c + 2]) - Z0) / G));
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      const x = X0 + i * G - q[a], z = Z0 + k * G - q[a + 2], u = (x * wz - z * wx) / det, w = (ux * z - uz * x) / det;
      if (u < -0.01 || w < -0.01 || u + w > 1.01) continue; const y = q[a + 1] + u * (q[b + 1] - q[a + 1]) + w * (q[c + 1] - q[a + 1]); if (y > H[k * NX + i]) H[k * NX + i] = y;
    }
  }
  const h0 = H; H = h0.slice(); for (let k = 1; k < NZ - 1; k++) for (let i = 1; i < NX - 1; i++) { const o = k * NX + i; H[o] = Math.max(h0[o], (h0[o] * 2 + h0[o - 1] + h0[o + 1] + h0[o - NX] + h0[o + NX]) / 6); }
  const lerp2 = (A: Float32Array, W: number, x: number, y: number, wrap: boolean, M: number) => {
    const i = Math.floor(x), j = Math.max(0, Math.min(M - 2, Math.floor(y))), u = x - i, v = clamp01(y - j), f = (a: number) => wrap ? ((a % W) + W) % W : Math.max(0, Math.min(W - 1, a));
    return mix(mix(A[j * W + f(i)], A[j * W + f(i + 1)], u), mix(A[(j + 1) * W + f(i)], A[(j + 1) * W + f(i + 1)], u), v);
  };
  const radius = (d: P3) => lerp2(R, NA, Math.atan2(d[0], d[2]) / TAU * NA - 0.5, (Math.asin(Math.max(-1, Math.min(1, d[1]))) / PI + 0.5) * NE - 0.5, true, NE);
  const height = (x: number, z: number) => lerp2(H, NX, (x - X0) / G, (z - Z0) / G, false, NZ);
  return {
    radius,
    /** moves q out of the head (kept `skin` away) and out of the jacket (kept `cloth` away) */
    push(q: P3, skin: number, cloth: number) {
      const d: P3 = [q[0] - cx, q[1] - cy, q[2] - cz], l = Math.hypot(d[0], d[1], d[2]) || 1; d[0] /= l; d[1] /= l; d[2] /= l;
      const r = radius(d) + skin; if (l < r) { q[0] = cx + d[0] * r; q[1] = cy + d[1] * r; q[2] = cz + d[2] * r; }
      if (q[1] < 1.62) for (let n = 0; n < 4; n++) {
        const gx = Math.max(-6, Math.min(6, (height(q[0] + G, q[2]) - height(q[0] - G, q[2])) / (2 * G))), gz = Math.max(-6, Math.min(6, (height(q[0], q[2] + G) - height(q[0], q[2] - G)) / (2 * G)));
        const m = 1 / Math.hypot(gx, 1, gz), depth = cloth - (q[1] - height(q[0], q[2])) * m; if (depth <= 0) break;
        q[0] -= gx * m * depth; q[1] += m * depth; q[2] -= gz * m * depth;
      }
      return q;
    },
  };
}

/** the four strips of the strand sheet (u from, u to), see paintJoseAtlas */
const STRANDS: [number, number][] = [[0.006, 0.290], [0.302, 0.570], [0.582, 0.820], [0.832, 0.994]];

function buildJoseHair(matHair: number, parts: Mesh3[], ib: Float32Array) {
  const solid = hairSolid(parts[1], parts[0]);
  const out: Record<HairPart, HairOut> = { crown: mk(), back: mk(), left: mk(), right: mk() };
  function mk(): HairOut { return { pos: [], nrm: [], uv: [], col: [], idx: [] }; }
  let seed = 48271; const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647, spread = (k: number) => (rnd() * 2 - 1) * k;
  const add = (a: P3, b: P3, k: number): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  /** away from the head; below the jaw away from the neck */
  const outward = (p: P3): P3 => norm3([p[0] - SKULL[0], (p[1] - SKULL[1]) * smooth(1.60, 1.70, p[1]), p[2] - SKULL[2] + 0.02 * smooth(1.66, 1.56, p[1])]);
  const pivot = toHead(SKULL);
  function toHead(p: P3): P3 { return [ib[0] * p[0] + ib[1] * p[1] + ib[2] * p[2] + ib[3], ib[4] * p[0] + ib[5] * p[1] + ib[6] * p[2] + ib[7], ib[8] * p[0] + ib[9] * p[1] + ib[10] * p[2] + ib[11]]; }
  const turn = (d: P3): P3 => [ib[0] * d[0] + ib[1] * d[1] + ib[2] * d[2], ib[4] * d[0] + ib[5] * d[1] + ib[6] * d[2], ib[8] * d[0] + ib[9] * d[1] + ib[10] * d[2]];

  interface Lock {
    /** direction of the root from the middle of the skull */ root: P3;
    /** way it is combed at the root, and over how many metres the comb gives way to gravity */ comb: P3; hold: number;
    /** height above the scalp, m */ lift: number; /** height of the ends, m */ tip: number;
    width: number; strip: number; /** quads across */ nu: number; tone: number; /** light that reaches it */ open: number;
    /** strength of the waves */ wave?: number; /** the ends of the rigid half, m; no swinging half when `short` */ top?: number; short?: boolean; /** ends after so many steps */ steps?: number; /** goes under the others on the back, m */ under?: number;
  }
  const STEP = 0.0125;
  /** the waves run together where locks lie side by side: one rhythm for the whole head, a little different on every lock */
  const phase = (a: number, q: P3) =>  1.3 * Math.sin(2 * a + 0.7) + 0.2 * Math.sin(5 * a + 2.1) - q[1] / 0.118 * TAU + 0.4 * Math.sin(q[1] * 19 + 3 * a);
  /** where around the head q is */
  const round = (q: P3) => Math.atan2(q[0], q[2] + 0.01);
  const lock = (L: Lock) => {
    const d0 = norm3(L.root), r0 = solid.radius(d0) - 0.002;
    let p = add(SKULL, d0, r0), v = norm3(L.comb); /* every lock lies at its own height on the jacket */ const rest = 0.005 + L.lift * 0.8 + rnd() * 0.003 - (L.under ?? 0), column = 0.066 + rnd() * 0.022; const path: P3[] = [p]; let fall = 0;
    for (let i = 0; i < (L.steps ?? 64) && p[1] > (fall > 0 ? Math.max(L.tip, 1.455) : L.tip); i++) {
      const s = i * STEP, n = outward(p), over = smooth(1.62, 1.72, p[1]);
      const k = 1 - Math.exp(-(((s + 0.012) / L.hold) ** 1.7));
      // in front of the shoulder or behind it, never on top
      if (!fall && !L.short && p[1] < 1.72) fall = p[2] > 0.010 ? 1 : -1;
      const goal = fall > 0 ? 0.066 : -0.113 - rest * 1.2, by = fall > 0 ? 1.51 : 1.50, side = !fall || p[1] < by ? 0 : Math.max(-1, Math.min(1, (goal - p[2]) * fall / Math.max(0.03, p[1] - by))) * fall;
      const gather = fall < 0 && p[1] > 1.45 ? -Math.sign(p[0]) * Math.min(0.8, Math.max(0, Math.abs(p[0]) - column) / Math.max(0.03, p[1] - 1.52)) * smooth(1.68, 1.60, p[1]) : 0;
      let w: P3 = [mix(L.comb[0], gather, k), mix(L.comb[1], -1, k), mix(L.comb[2], (side * fall > 0 ? side * smooth(1.71, 1.62, p[1]) : 0), k)];
      const o = dot(w, n) * over; w = norm3(add(w, n, -o));
      v = norm3([mix(v[0], w[0], 0.55), mix(v[1], w[1], 0.55), mix(v[2], w[2], 0.55)]);
      // stands up a little from the root, then lies down
      const h = L.lift * (1 - Math.exp(-(s + STEP) / 0.022)) - 0.001;
      p = add(p, v, STEP);
      // lies on the scalp: what stands off is drawn back to its height
      const q = add(p, SKULL, -1), l = Math.hypot(q[0], q[1], q[2]), off = l - solid.radius(norm3(q)) - h; if (off > 0) p = add(p, norm3(q), -off * 0.4 * smooth(1.70, 1.76, p[1]));
      p = solid.push(p, h, rest + 0.002); if (p[1] < 1.56 && p[1] > path[path.length - 1][1] - STEP * 0.35) break; path.push(p);
    }
    if (p[1] > 1.48 && !L.short) return; // caught on the shoulder
    for (let k = 0; k < 4; k++) for (let i = 1; i < path.length - 1; i++) for (let a = 0; a < 3; a++) path[i][a] = path[i][a] * 0.5 + (path[i - 1][a] + path[i + 1][a]) * 0.25;
    const ph = spread(0.32), amp = (L.wave ?? 1) * (0.62 + rnd() * 0.5);
    const tone = spread(0.15), tw0 = spread(0.12), tw1 = spread(0.22);
    const pts = path.map((q, i) => {
      const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], t = norm3([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), n = outward(q), s = norm3(cross3(t, n));
      const f = phase(round(q), q) + ph * smooth(1.70, 1.50, q[1]), on = amp * (0.10 * smooth(0.02, 0.10, i * STEP) + 0.90 * smooth(1.74, 1.65, q[1]));
      return solid.push(add(add(q, s, Math.sin(f) * 0.0105 * on), n, (Math.cos(f) * 0.0075 + 0.004) * on), Math.min(L.lift, 0.004 + i * 0.001), rest);
    });
    const last = pts.length - 1, low = pts.findIndex(q => q[1] < 1.665), cut = low < 0 ? last : low;
    /** rows: far apart over the skull, close together in the waves */
    const rows = (a: number, b: number) => { const r = [a]; for (let x = a; ;) { x += pts[Math.min(last, Math.round(x))][1] > 1.745 ? 1.8 : 1.2; if (x > b - 0.6) break; r.push(x); } r.push(b); return r; };
    const sheet = (o: HairOut, a: number, b: number, w: number, dip: number, off: P3, flow: boolean) => {
      const X = rows(a, b), nv = X.length - 1, nu = L.nu, base = o.pos.length / 3, [u0, u1] = STRANDS[L.strip], flip = rnd() < 0.5;
      const at = (x: number): P3 => { const i = Math.max(0, Math.min(last - 1, Math.floor(x))), f = x - i; const A = pts[Math.max(0, i - 1)], B = pts[i], C = pts[i + 1], D = pts[Math.min(last, i + 2)]; return [0, 1, 2].map(c => 0.5 * (2 * B[c] + (C[c] - A[c]) * f + (2 * A[c] - 5 * B[c] + 4 * C[c] - D[c]) * f * f + (3 * B[c] - A[c] - 3 * C[c] + D[c]) * f * f * f)) as P3; };
      for (let j = 0; j <= nv; j++) {
        const x = X[j], t = (x - a) / (b - a), c = at(x), e = Math.min(last, x + 0.6), g = Math.max(0, x - 0.6), A = at(g), B = at(e), T = norm3([B[0] - A[0], B[1] - A[1], B[2] - A[2]]), n = outward(c);
        let N = norm3(add(n, T, -dot(n, T))), S = norm3(cross3(T, N)); const tw = mix(tw0, tw1, x / last) * smooth(0, 6, x), cs = Math.cos(tw), sn = Math.sin(tw);
        const N1: P3 = [N[0] * cs + S[0] * sn, N[1] * cs + S[1] * sn, N[2] * cs + S[2] * sn]; S = [S[0] * cs - N[0] * sn, S[1] * cs - N[1] * sn, S[2] * cs - N[2] * sn]; N = N1;
        const hw = w * 0.5 * mix(0.72, 1, smooth(0, 0.25, t)) * mix(1, 0.62, smooth(0.6, 1, t)), arch = hw * hw / 0.16 + hw * 0.16;
        for (let i = 0; i <= nu; i++) {
          const f = i / nu * 2 - 1, q = add(add(c, S, f * hw), N, arch * (0.4 - f * f) - dip * (1 - smooth(0, 0.3, t)));
          solid.push(q, x < 1 ? -0.003 : Math.min(0.0025, L.lift * 0.5), rest - 0.002);
          // lit as one body of hair with waves in it, not card by card: otherwise every edge shows
          const m = outward(q); m[1] -= 0.20 * Math.sin(phase(round(q), q) + tone) * smooth(1.74, 1.65, q[1]); for (let a = 0; a < 3; a++) m[a] += N[a] * 0.12 + S[a] * f * 0.14;
          const hq = toHead(q); o.pos.push(hq[0] - off[0], hq[1] - off[1], hq[2] - off[2]); o.nrm.push(...turn(norm3(m)));
          o.uv.push(mix(u0, u1, (flip ? 1 - i / nu : i / nu)) * 512 / ATLAS_W, mix(0.004, 0.996, t) * 512 / ATLAS_H);
          // darker where the hair starts and between the lengths and the neck
          const depth = L.open * mix(0.62, 1, smooth(0, 5, x)) * (flow ? mix(0.7, 1, smooth(0, 0.35, t)) : 1), c8 = Math.round(255 * Math.min(1, L.tone * mix(0.90, 1.04, t)));
          o.col.push(c8, c8, c8, Math.round(255 * clamp01(depth)));
        }
      }
      const W = nu + 1; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = base + j * W + i; o.idx.push(k, k + 1, k + W + 1, k, k + W + 1, k + W); }
    };
    if (L.short || cut >= last - 4) { sheet(out.crown, 0, last, L.width, 0, [0, 0, 0], false); return; }
    const end = Math.min(last, cut + (L.top ?? 0.07) * (fall < 0 ? 0.55 : 1) / STEP), from = Math.max(2, cut - 3.4);
    sheet(out.crown, 0, end, L.width, 0, [0, 0, 0], false);
    const e = pts[last], part = Math.abs(Math.atan2(e[0], e[2] + 0.02)) > 2.05 ? 'back' : e[0] > 0 ? 'left' : 'right';
    sheet(out[part], from, last, L.width * 1.06, 0.003, pivot, true);
  };

  const dir = (x: number, y: number, z: number): P3 => [x - SKULL[0], y - SKULL[1], z - SKULL[2]];
  /** the part: from the hairline over his left eye back to the whorl */
  const part = (t: number): P3 => dir(mix(0.024, 0.006, t * t), mix(1.772, 1.80, Math.sin(t * PI * 0.5)), mix(0.098, -0.050, t));
  // combed away from the part, a full layer and a looser one on top
  for (const top of [0, 1]) for (const s of [1, -1]) {
    const n = 10; for (let i = 0; i < n; i++) {
      const t = 0.07 + 0.93 * (i + (top ? 0.5 : 0) + spread(0.2)) / n, r = part(clamp01(t)); r[0] += s * (top ? 0.001 : 0.007);
      lock({ root: r, comb: [s, 0.25, mix(-0.55, -0.35, t)], hold: s > 0 ? 0.085 : 0.105, lift: mix(0.010, 0.018, top) * (s > 0 ? 0.9 : 1.15), tip: mix(1.470, 1.375, smooth(0.15, 0.6, t)) + spread(0.018), width: 0.040 + rnd() * 0.010, strip: top ? 1 + (i & 1) : 0, nu: 2 + top, tone: 0.90 + spread(0.08), open: top ? 1 : 0.72, under: 0.006, top: 0.05 + rnd() * 0.07 });
    }
  }
  // the front hairline: up and back from the forehead, opening the face
  for (const s of [1, -1]) { const n = s > 0 ? 5 : 8; for (let i = 0; i < n; i++) { const t = (i + 0.35) / n; lock({ root: dir(mix(0.026, s * 0.062, t), mix(1.774, 1.756, t ** 2), mix(0.101, 0.082, t ** 1.5)), comb: [s * mix(0.30, 0.62, t), 0.5, -0.85], hold: 0.10, lift: 0.010 + rnd() * 0.004, tip: 1.475 + spread(0.02), width: 0.026, strip: 1 + (i & 1), nu: 2, tone: 0.93 + spread(0.06), open: 0.95, top: 0.04 + rnd() * 0.06 }); } }
  // the short hairs of the hairline, so that it has no edge
  for (const s of [1, -1]) for (let i = 0; i < 40; i++) {
    const t = (i + rnd() * 0.8) / 40, k = clamp01(t / 0.45), m = clamp01((t - 0.45) / 0.55);
    lock({ root: dir(s * mix(mix(0.012, 0.060, k), 0.079, m), mix(mix(1.768, 1.752, k * k), 1.690, m), mix(mix(0.103, 0.084, k ** 1.5), 0.050, m)), comb: [s * mix(0.30, 0.2, m) + spread(0.15), mix(0.5, 0.15, m), -0.9], hold: 0.2, lift: 0.003 + rnd() * 0.002, tip: 0, steps: 2 + (rnd() * 3 | 0), width: 0.007 + rnd() * 0.006, strip: 3, nu: 1, tone: 0.8 + spread(0.1), open: 0.85, short: true });
  }
  // temples, back over the ears
  for (const s of [1, -1]) for (let i = 0; i < 6; i++) { const t = i / 5; lock({ root: dir(s * mix(0.064, 0.078, t) , mix(1.750, 1.692, t), mix(0.074, 0.042, t) - (i & 1) * 0.005), comb: [s * 0.25, 0.1, -1], hold: 0.045, lift: 0.008, tip: 1.47 + spread(0.02), width: 0.030, strip: i & 1, nu: 2, tone: 0.82 + spread(0.06), open: 0.7 }); }
  // from the whorl down the back
  for (const top of [0, 1]) for (let i = 0; i < 9; i++) { const a = ((i + (top ? 0.5 : 0)) / 8.5 - 0.5) * PI * 1.05; lock({ root: dir(0.006 + Math.sin(a) * 0.012, 1.802, -0.046 - Math.cos(a) * 0.010), comb: [Math.sin(a), 0, -Math.cos(a)], hold: 0.09, lift: top ? 0.017 : 0.009, tip: 1.372 + 0.02 * Math.abs(Math.sin(a)) + spread(0.02), width: 0.044 + rnd() * 0.01, strip: top ? 1 + (i & 1) : 0, nu: 2 + top, tone: 0.90 + spread(0.08), open: top ? 1 : 0.7, top: 0.05 + rnd() * 0.07 }); }
  // the thickness underneath
  for (let i = 0; i < 9; i++) { const a = ((i + 0.5) / 9 - 0.5) * PI * 1.22 + PI; lock({ root: dir(Math.sin(a) * 0.08, 1.70 + (i & 1) * 0.02, Math.cos(a) * 0.08), comb: [Math.sin(a) * 0.3, -1, Math.cos(a) * 0.3], hold: 0.05, lift: 0.004, tip: 1.40 + spread(0.03), width: 0.070, strip: i & 1, nu: 2, tone: 0.72, open: 0.45 }); }
  // behind the ears, down to the collar
  for (const s of [1, -1]) for (let i = 0; i < 4; i++) lock({ root: dir(s * 0.080, 1.705, -0.002 - i * 0.014), comb: [s * 0.2, -1, -0.15], hold: 0.05, lift: 0.005, tip: 1.535 + rnd() * 0.02, width: 0.036, strip: i & 1, nu: 2, tone: 0.74, open: 0.5, short: true });
  // single strands that keep the outline from closing
  for (let i = 0; i < 18; i++) { const t = rnd(), s = rnd() < 0.42 ? 1 : -1, r = part(t); lock({ root: [r[0] + s * rnd() * 0.03, r[1], r[2]], comb: [s, 0.3, -0.5 + spread(0.4)], hold: 0.09 + spread(0.03), lift: 0.016 + rnd() * 0.005, tip: 1.45 + spread(0.03), width: 0.018 + rnd() * 0.01, strip: 3, nu: 1, tone: 1, open: 1, wave: 1.25, top: 0.08 }); }

  const done = (o: HairOut): MeshData[] => [{ pos: new Float32Array(o.pos), nrm: new Float32Array(o.nrm), uv: new Float32Array(o.uv), idx: new Uint32Array(o.idx), col: new Uint8Array(o.col), mat: matHair }];
  return { crown: done(out.crown), backFlow: done(out.back), leftFlow: done(out.left), rightFlow: done(out.right), pivot };
}

const BP = [0, 0, 0], HQ = [0, 0, 0, 1], CQ = [0, 0, 0, 1];
/** v turned by the quaternion q, and back */
const turned = (q: number[], v: P3): P3 => { const u: P3 = [q[0], q[1], q[2]], t = cross3(u, v), c = cross3(u, t); return [v[0] + 2 * (q[3] * t[0] + c[0]), v[1] + 2 * (q[3] * t[1] + c[1]), v[2] + 2 * (q[3] * t[2] + c[2])]; };
const unturn = (q: number[], v: P3) => turned([-q[0], -q[1], -q[2], q[3]], v);

// ---------------------------------------------------------------------------
// 4. JoseStyling Service (Independent hook in ActorService)
// ---------------------------------------------------------------------------
export class JoseStyling {
  private geo = new Map<string, BodyGeo>();
  private built = new Map<Persona, PartSpec[]>();
  private active = new Map<Human, ActiveRec>();
  private sign: Sign | null = null;
  private rectKey = '';
  private mats: Record<string, number> | null = null;

  constructor(private ctx: Ctx, private svc: any) {}

  registerMesh(name: string, g: { meta: any; arr: Record<string, any> }) {
    if (name !== 'm_business_05' && name !== 'm_business_02') return;
    if (this.geo.has(name)) return;
    const p0 = g.meta?.models?.[0]?.lods?.[0]?.prims?.[0];
    if (!p0 || !g.arr?.pos || !g.arr?.idx || !g.arr?.jnt || !g.arr?.wgt) return;
    const bv = p0.baseVertex, nv = p0.vertexCount, fi = p0.firstIndex, ni = p0.indexCount;
    const pos = new Float32Array(nv * 3); pos.set(g.arr.pos.subarray(bv * 3, (bv + nv) * 3));
    const jnt = new Uint8Array(nv * 4); jnt.set(g.arr.jnt.subarray(bv * 4, (bv + nv) * 4));
    const wgt = new Uint8Array(nv * 4); wgt.set(g.arr.wgt.subarray(bv * 4, (bv + nv) * 4));
    const idx = new Uint32Array(ni); for (let i = 0; i < ni; i++) idx[i] = g.arr.idx[fi + i];
    const byBone = new Map<number, number[]>();
    const add = (b: number, tri: number) => { let a = byBone.get(b); if (!a) byBone.set(b, a = []); if (a[a.length - 1] !== tri) a.push(tri); };
    for (let i = 0; i < ni; i += 3) {
      const ia = idx[i], ib = idx[i + 1], ic = idx[i + 2];
      if (wgt[ia * 4] > 60) add(jnt[ia * 4], i);
      if (wgt[ib * 4] > 60) add(jnt[ib * 4], i);
      if (wgt[ic * 4] > 60) add(jnt[ic * 4], i);
    }
    const p1 = g.meta.models[0].lods[0].prims[1], cut = (a: any, from: number, n: number) => a.slice(from, from + n);
    const head = p1 && { pos: Float32Array.from(cut(g.arr.pos, p1.baseVertex * 3, p1.vertexCount * 3)), idx: Uint32Array.from(cut(g.arr.idx, p1.firstIndex, p1.indexCount)) };
    this.geo.set(name, { pos, idx, jnt, wgt, byBone, head });
  }

  private personaOf(h: Human): Persona | null {
    const p = (h as any).persona ?? (h.look as any)?.persona;
    if (p === 'jose' || p === 'dario') return p;
    if (h.name === 'José' && h.av?.name === 'm_business_05') return 'jose';
    if (h.name === 'Darío' && h.av?.name === 'm_business_02') return 'dario';
    return null;
  }

  private ensureAtlas() {
    if (this.sign || !this.ctx.signs || !this.ctx.gfx?.scene) return;
    this.sign = this.ctx.signs.add({
      pos: [0, 0, 0], quat: [0, 0, 0, 1],
      w: ATLAS_W / 1024, h: ATLAS_H / 1024, res: 1024, dist: 1e9, kind: 'cut',
      paint: paintJoseAtlas,
    });
  }

  private ensureMats(): Record<string, number> {
    if (this.mats) return this.mats;
    const M = this.ctx.gfx.mats;
    const def = (name: string, d: any) => M.define({ name: 'jose/' + name, ...d });
    this.mats = {
      hair: def('hair', { baseColor: [1.05, 1.20, 1.45, 1], shading: 'hair', roughness: 0.44, alphaMode: 'mask', alphaCutoff: 0.30, doubleSided: true, flags: MF.DYN }),
      brocade: def('brocade', { shading: 'cloth', roughness: 0.46, metalness: 0.25, clearcoat: 0.3, flags: MF.DYN }),
      dial: def('dial', { roughness: 0.14, clearcoat: 0.9, flags: MF.DYN }),
      gold: def('gold', { baseColor: [0.88, 0.66, 0.22, 1], roughness: 0.20, metalness: 0.96, clearcoat: 0.4 }),
      goldDeep: def('goldDeep', { baseColor: [0.68, 0.46, 0.14, 1], roughness: 0.26, metalness: 0.94 }),
      onyx: def('onyx', { baseColor: [0.015, 0.014, 0.018, 1], roughness: 0.10, clearcoat: 0.95 }),
      silkGold: def('silkGold', { baseColor: [0.47, 0.335, 0.155, 1], shading: 'cloth', roughness: 0.52, clearcoat: 0.06 }),
      silkWine: def('silkWine', { baseColor: [0.28, 0.04, 0.07, 1], shading: 'cloth', roughness: 0.35, clearcoat: 0.2 }),
      leatherBlack: def('leatherBlack', { baseColor: [0.022, 0.020, 0.022, 1], roughness: 0.38, clearcoat: 0.25 }),
      leatherEsp: def('leatherEsp', { baseColor: [0.09, 0.045, 0.024, 1], roughness: 0.42 }),
    };
    return this.mats;
  }

  private buildPersona(persona: Persona): PartSpec[] | null {
    const ex = this.built.get(persona);
    if (ex) return ex;
    const modelName = persona === 'jose' ? 'm_business_05' : 'm_business_02';
    const geo = this.geo.get(modelName);
    if (!geo || !SK?.classes?.m) return null;
    this.ensureAtlas();
    const m = this.ensureMats();
    const S = this.ctx.gfx.scene;
    const cls = SK.classes.m;
    const reg = (name: string, meshes: MeshData[], dist = [56]): ModelHandle =>
      S.registerModel(`jose/${persona}/${name}`, [meshes.filter(x => x.idx.length > 0)], dist);
    const uvOf = (x: number, y: number, w: number, h: number): [number, number, number, number] =>
      [x / ATLAS_W, y / ATLAS_H, w / ATLAS_W, h / ATLAS_H];

    const out: PartSpec[] = [];
    const torsoSet = new Set<number>([J.spine3, J.spine2, J.clavicle_l, J.clavicle_r]);
    const wristLSet = new Set<number>([J.foretwist_l, J.forearm_l, J.hand_l]);
    const wristRSet = new Set<number>([J.foretwist_r, J.forearm_r, J.hand_r]);

    if (persona === 'jose') {
      // ---------------------------------------------------------------------
      // 1) Long wavy dark hair: rigid on the skull, the lengths on springs
      // ---------------------------------------------------------------------
      if (geo.head) {
        const hair = buildJoseHair(m.hair, [geo, geo.head], cls.ib.subarray(J.head * 12, J.head * 12 + 12)), pivot = hair.pivot;
        out.push({ bone: 'head', model: reg('hair_crown', hair.crown), dyn: true, hideFP: true });
        out.push({ bone: 'head', model: reg('hair_back', hair.backFlow), dyn: true, hideFP: true, sway: { pivot, gainY: 0.24, gainP: 0.22, freq: 1.5, phase: 0.0, amp: 0.025, back: true } });
        out.push({ bone: 'head', model: reg('hair_left', hair.leftFlow), dyn: true, hideFP: true, sway: { pivot, gainY: 0.18, gainP: 0.16, freq: 1.85, phase: 1.1, amp: 0.018 } });
        out.push({ bone: 'head', model: reg('hair_right', hair.rightFlow), dyn: true, hideFP: true, sway: { pivot, gainY: 0.18, gainP: 0.16, freq: 1.92, phase: 2.4, amp: 0.018 } });
      }

      // ---------------------------------------------------------------------
      // 2) FLAMBOYANT LUXURY SUIT: 18k Gold-Brocade Lapel Overlays + Lapel Chain Brooch + Champagne Silk Pocket Square
      // ---------------------------------------------------------------------
      {
        const b = J.spine3;
        const uvBrocade = uvOf(512, 0, 512, 256);
        // Left & Right tailored peak lapel gold-brocade silk strips following exact suit lapels
        const lapelL = buildLapelStrip(geo, cls, b,
          [[0.022, 1.315, 0.135], [0.048, 1.372, 0.125], [0.068, 1.430, 0.105], [0.076, 1.482, 0.076], [0.066, 1.518, 0.052]],
          [0.015, 0.023, 0.026, 0.021, 0.015], uvBrocade, m.brocade, torsoSet);
        const lapelR = buildLapelStrip(geo, cls, b,
          [[-0.022, 1.315, 0.135], [-0.048, 1.372, 0.125], [-0.068, 1.430, 0.105], [-0.076, 1.482, 0.076], [-0.066, 1.518, 0.052]],
          [0.015, 0.023, 0.026, 0.021, 0.015], uvBrocade, m.brocade, torsoSet);
        // Welt of the breast pocket, lying on the cloth: the silk square comes out from behind it
        const welt = buildLapelStrip(geo, cls, b,
          [[0.073, 1.3806, 0.12], [0.082, 1.3812, 0.12], [0.091, 1.3819, 0.12], [0.100, 1.3825, 0.12], [0.109, 1.3832, 0.12], [0.118, 1.3838, 0.12], [0.127, 1.3845, 0.12]],
          [0.0055, 0.0055, 0.0055, 0.0055, 0.0055, 0.0055, 0.0055], uvBrocade, m.brocade, torsoSet, 0.0085, true);
        out.push({ bone: 'spine3', model: reg('gold_lapels', [lapelL, lapelR, welt]), dyn: true, hideFP: true });

        // Heavy 18k Peruvian Gold Chain + Hammered Inti-Sun Medallion + Gold Tie Bar + Lapel Chain Brooch + Champagne Silk Pocket Square
        const chestHit = rayBody(geo, [0, 1.445, 0.25], [0, -0.1, -1], 0.30, torsoSet);
        const cM: P3 = chestHit ? [0, 1.445, chestHit.p[2] + 0.008] : [0, 1.445, 0.108];
        const cXform = orientToBone(cls, b, cM, [1, 0, 0], [0, 1, 0], [0, 0, 1]);
        const jk = new Kit();

        // Heavy 18k gold chain: over the tie and the lapels, up over the collar and round the back of the neck, one closed ring
        jk.tube(necklace(geo, cM), t => 0.0038 - 0.0010 * smooth(0.10, 0.24, Math.min(t, 1 - t)), 8, m.gold, false);
        // Sculpted hammered 18k gold Peruvian Inti-Sun medallion at chain apex
        jk.at(0, -0.036, 0.009, PI / 2).lathe([[0, -0.002], [0.0145, -0.002], [0.0155, 0], [0.014, 0.0028], [0, 0.0032]], 18, m.gold);
        jk.at(0, -0.036, 0.012, PI / 2).lathe([[0, 0], [0.0075, 0], [0.0072, 0.0016], [0, 0.0018]], 14, m.onyx);
        jk.at(0, -0.036, 0.0138, PI / 2).lathe([[0, 0], [0.0032, 0], [0, 0.0015]], 10, m.gold);

        // Gleaming 18k gold tie bar below chain
        jk.at();
        jk.box(0.024, 0.0032, 0.0026, m.gold, 0.0008, 0, -0.088, 0.024);

        // Ornate 18k gold lapel brooch & twin draped chains on left lapel (+X)
        const lpHit = rayBody(geo, [0.074, 1.435, 0.25], [0, -0.1, -1], 0.30, torsoSet);
        const lpM: P3 = lpHit ? [lpHit.p[0], lpHit.p[1], lpHit.p[2] + 0.005] : [0.074, 1.435, 0.098];
        const lpXform = orientToBone(cls, b, lpM, [1, 0, 0], [0, 1, 0], [0, 0, 1]);
        const lk = new Kit();
        lk.at(0, 0, 0.002, PI / 2).lathe([[0, 0], [0.0085, 0], [0.0092, 0.0022], [0.0075, 0.0035], [0, 0.0038]], 14, m.gold);
        lk.at(0, 0, 0.0056, PI / 2).lathe([[0, 0], [0.0042, 0], [0, 0.0018]], 10, m.onyx);
        lk.at();
        // Twin draped gold curb-chains sweeping from brooch toward left breast pocket
        for (const sag of [0.018, 0.030]) {
          const pts: P3[] = [];
          for (let i = 0; i <= 10; i++) {
            const t = i / 10;
            pts.push([t * 0.036, -t * 0.022 - Math.sin(t * PI) * sag, 0.002 + Math.sin(t * PI) * 0.003]);
          }
          lk.tube(pts, 0.0013, 5, m.gold, false);
        }

        // Folded champagne-gold silk pocket square rising out of left breast welt pocket
        const pkHit = rayBody(geo, [0.098, 1.385, 0.25], [0, -0.05, -1], 0.30, torsoSet);
        const pkM: P3 = pkHit ? [pkHit.p[0] + pkHit.n[0] * 0.003, pkHit.p[1], pkHit.p[2] + pkHit.n[2] * 0.003] : [0.098, 1.385, 0.118];
        const pkOut = pkHit ? norm3([pkHit.n[0], pkHit.n[1] * 0.3, pkHit.n[2]]) : norm3([0.28, 0.05, 0.96]);
        const pkRx = norm3(cross3([0, 1, 0], pkOut));
        const pkXform = orientToBone(cls, b, pkM, pkRx, [0, 1, 0], pkOut);
        const sk = new Kit();
        pocketSquare(sk, m.silkGold);
        out.push({
          bone: 'spine3',
          model: reg('gold_chest_couture', [
            transformMesh(jk.mesh(), cXform),
            transformMesh(lk.mesh(), lpXform),
            transformMesh(sk.mesh(), pkXform),
          ]),
          dyn: false, hideFP: true,
        });
      }

      // ---------------------------------------------------------------------
      // 3) Gold-Brocade Suit Cuff Trim + 18k Gold Cufflinks + Luxury Gold Dress Watch
      // ---------------------------------------------------------------------
      {
        const uvBrocade = uvOf(512, 0, 512, 256);
        const cuffL = buildCylWrap(geo, cls, J.foretwist_l, 0.068, 0.094, uvBrocade, m.brocade, { segU: 22, segV: 3, proud: 0.0026, maxR: 0.08, allow: wristLSet });
        const cuffR = buildCylWrap(geo, cls, J.foretwist_r, 0.068, 0.094, uvBrocade, m.brocade, { segU: 22, segV: 3, proud: 0.0026, maxR: 0.08, allow: wristRSet });

        // Luxury 18k gold & obsidian watch on left wrist
        const b = J.foretwist_l;
        const wStrap = buildCylWrap(geo, cls, b, 0.098, 0.114, uvBrocade, m.gold, { segU: 20, segV: 2, proud: 0.0022, maxR: 0.08, allow: wristLSet });
        const hit = rayBody(geo, fromBone(cls.ib, b, [0.106, 0, 0.10]), norm3(dirFromBone(cls.ib, b, [0, 0, -1])), 0.14, wristLSet);
        const pL = hit ? toBone(cls.ib, b, hit.p) : ([0.106, 0, 0.036] as P3);
        const wk = new Kit();
        wk.lathe([[0, 0], [0.017, 0], [0.018, 0.0025], [0.0168, 0.0056], [0.014, 0.006], [0, 0.006]], 18, m.gold);
        // Gold cufflink stud on sleeve edge
        wk.at(-0.025, 0.004, 0.002).ball(0.0048, 0.0032, 0.0048, 10, m.gold);
        const bezel = transformMesh(wk.mesh(), p => [pL[0] + p[0], pL[1] + p[2], pL[2] + p[1] + 0.0012]);
        const dial = transformMesh(discMesh(0.0142, 0.0064, uvOf(512, 256, 256, 256), m.dial, 18), p => [pL[0] + p[0], pL[1] + p[1], pL[2] + p[2] + 0.0012]);
        out.push({ bone: 'foretwist_l', model: reg('cuff_watch_l', [cuffL, wStrap, bezel, dial]), dyn: true });

        // Right cufflink stud
        const hitR = rayBody(geo, fromBone(cls.ib, J.foretwist_r, [0.082, 0, -0.10]), norm3(dirFromBone(cls.ib, J.foretwist_r, [0, 0, 1])), 0.14, wristRSet);
        const pR = hitR ? toBone(cls.ib, J.foretwist_r, hitR.p) : ([0.082, 0, -0.038] as P3);
        const rk = new Kit();
        rk.ball(0.0048, 0.0048, 0.0035, 10, m.gold, pR[0], pR[1], pR[2] - 0.0025);
        out.push({ bone: 'foretwist_r', model: reg('cuff_r', [cuffR, rk.mesh()]), dyn: true });
      }

      // ---------------------------------------------------------------------
      // 4) Matching 18k Gold Wedding Band (ring1_l) + Gold & Black Onyx Signet Ring (ring1_r)
      // ---------------------------------------------------------------------
      {
        // On ring1_l/r, bone +X runs along finger from knuckle toward fingertip!
        const wb = new Kit();
        wb.at(0.013, 0, 0, 0, 0, PI / 2).lathe([[0.0085, -0.0032], [0.0108, -0.0032], [0.0112, 0], [0.0108, 0.0032], [0.0085, 0.0032]], 16, m.gold);
        out.push({ bone: 'ring1_l', model: reg('wedding_band', [wb.mesh()]), dyn: false });

        const sr = new Kit();
        sr.at(0.013, 0, 0, 0, 0, PI / 2).lathe([[0.0085, -0.0036], [0.0112, -0.0036], [0.0116, 0], [0.0112, 0.0036], [0.0085, 0.0036]], 16, m.gold);
        sr.at(0.013, 0, -0.0115).box(0.0052, 0.0045, 0.0022, m.gold, 0.001);
        sr.at(0.013, 0, -0.0132).box(0.0036, 0.0030, 0.0012, m.onyx, 0.0005);
        out.push({ bone: 'ring1_r', model: reg('signet_ring', [sr.mesh()]), dyn: false });
      }
      // No belt buckle: his jacket is always buttoned and covers the belt.
    } else {
      // =====================================================================
      // DARÍO (José's Adult Husband — Architectural Lima Luxury, Zero Clichés)
      // Champagne-ivory tailored blazer + charcoal trousers + subtle burgundy-gold couple echoes
      // =====================================================================
      {
        const b = J.spine3;
        // 1) Deep Imperial-Burgundy Silk Pocket Square (quietly echoing José's burgundy suit!)
        const pkHit = rayBody(geo, [0.098, 1.385, 0.25], [0, -0.05, -1], 0.30, torsoSet);
        const pkM: P3 = pkHit ? [pkHit.p[0] + pkHit.n[0] * 0.003, pkHit.p[1], pkHit.p[2] + pkHit.n[2] * 0.003] : [0.098, 1.385, 0.120];
        const pkOut = pkHit ? norm3([pkHit.n[0], pkHit.n[1] * 0.3, pkHit.n[2]]) : norm3([0.28, 0.05, 0.96]);
        const pkRx = norm3(cross3([0, 1, 0], pkOut));
        const pkXform = orientToBone(cls, b, pkM, pkRx, [0, 1, 0], pkOut);
        const sk = new Kit();
        sk.sheet(8, 4, (u, v) => {
          const x = (u - 0.5) * 0.056;
          const y = v * (0.011 + Math.max(0, 1 - Math.abs(u - 0.45) * 2.5) * 0.016);
          const z = 0.002 + Math.sin(u * PI * 2) * 0.003 * v + v * 0.003;
          return [x, y, z];
        }, m.silkWine, { two: true });

        // 2) Minimalist 18k Gold Stepped Bar Lapel Pin (left lapel) + Brushed Gold Tie Bar
        const lpHit = rayBody(geo, [0.072, 1.438, 0.25], [0, -0.1, -1], 0.30, torsoSet);
        const lpM: P3 = lpHit ? [lpHit.p[0], lpHit.p[1], lpHit.p[2] + 0.004] : [0.072, 1.438, 0.094];
        const lpXform = orientToBone(cls, b, lpM, [1, 0, 0], [0, 1, 0], [0, 0, 1]);
        const lk = new Kit();
        lk.box(0.0032, 0.012, 0.0024, m.gold, 0.0008);
        lk.box(0.0068, 0.0036, 0.0026, m.gold, 0.0008, 0, 0.003, 0.0005);

        const tieHit = rayBody(geo, [0, 1.375, 0.25], [0, 0, -1], 0.30, torsoSet);
        const tM: P3 = tieHit ? [0, 1.375, tieHit.p[2] + 0.005] : [0, 1.375, 0.125];
        const tXform = orientToBone(cls, b, tM, [1, 0, 0], [0, 1, 0], [0, 0, 1]);
        const tk = new Kit();
        tk.box(0.022, 0.0028, 0.0022, m.gold, 0.0006);

        out.push({
          bone: 'spine3',
          model: reg('dario_chest', [
            transformMesh(sk.mesh(), pkXform),
            transformMesh(lk.mesh(), lpXform),
            transformMesh(tk.mesh(), tXform),
          ]),
          dyn: false, hideFP: true,
        });
      }

      // 3) Sleek 18k Gold & Espresso-Leather Dress Watch + Gold Cufflinks
      {
        const b = J.foretwist_l;
        const uvB = uvOf(512, 0, 512, 256);
        const strap = buildCylWrap(geo, cls, b, 0.098, 0.114, uvB, m.leatherEsp, { segU: 20, segV: 2, proud: 0.002, maxR: 0.08, allow: wristLSet });
        const hit = rayBody(geo, fromBone(cls.ib, b, [0.106, 0, 0.10]), norm3(dirFromBone(cls.ib, b, [0, 0, -1])), 0.14, wristLSet);
        const pL = hit ? toBone(cls.ib, b, hit.p) : ([0.106, 0, 0.036] as P3);
        const wk = new Kit();
        wk.lathe([[0, 0], [0.016, 0], [0.0168, 0.0022], [0.0156, 0.0050], [0.0132, 0.0054], [0, 0.0054]], 18, m.gold);
        wk.at(-0.024, 0.003, 0.002).ball(0.0040, 0.0028, 0.0040, 10, m.gold);
        const bezel = transformMesh(wk.mesh(), p => [pL[0] + p[0], pL[1] + p[2], pL[2] + p[1] + 0.0012]);
        const dial = transformMesh(discMesh(0.0134, 0.0058, uvOf(768, 256, 256, 256), m.dial, 18), p => [pL[0] + p[0], pL[1] + p[1], pL[2] + p[2] + 0.0012]);
        out.push({ bone: 'foretwist_l', model: reg('watch_l', [strap, bezel, dial]), dyn: true });
      }

      // 4) Matching 18k Gold Wedding Band (ring1_l — matching José's!)
      {
        const wb = new Kit();
        wb.at(0.013, 0, 0, 0, 0, PI / 2).lathe([[0.0085, -0.0032], [0.0108, -0.0032], [0.0112, 0], [0.0108, 0.0032], [0.0085, 0.0032]], 16, m.gold);
        out.push({ bone: 'ring1_l', model: reg('wedding_band', [wb.mesh()]), dyn: false });
      }
    }

    this.built.set(persona, out);
    return out;
  }

  ensure(h: Human) {
    const persona = this.personaOf(h);
    if (!persona || h.removed || this.active.has(h)) return;
    const specs = this.buildPersona(persona);
    if (!specs) return;
    const items: ActiveRec['items'] = [];
    for (const sp of specs) {
      const pos = sp.sway ? [...sp.sway.pivot] : [0, 0, 0];
      const att = this.svc.attach(h, sp.model, sp.bone, pos, [0, 0, 0, 1], h.scale);
      att.hideFP = sp.hideFP;
      items.push({ att, dyn: sp.dyn, sway: sp.sway, curY: 0, velY: 0, curP: 0, velP: 0 });
    }
    const rec: ActiveRec = { persona, items, prevYaw: h.vyaw ?? h.yaw ?? 0, prevX: h.pos[0], prevZ: h.pos[2], time: 0, hang: [0, 0] };
    this.active.set(h, rec);
    this.bindAtlas(rec);
  }

  private bindAtlas(rec: ActiveRec) {
    const r = this.sign?.rect;
    if (!r) return;
    const S = this.ctx.gfx.scene;
    const w0 = r.x | (r.y << 16);
    const w1 = (r.w | (r.h << 13) | (r.l << 26)) >>> 0;
    for (const it of rec.items) {
      if (!it.dyn || it.att.inst < 0) continue;
      S.setFlag(it.att.inst, IF.DYNUV, true);
      const o = it.att.inst * INST.W;
      if (S.inst.u32[o + 26] !== w0 || S.inst.u32[o + 27] !== w1) {
        S.inst.u32[o + 26] = w0;
        S.inst.u32[o + 27] = w1;
        S.inst.touch(it.att.inst);
      }
    }
  }

  /** Every frame: pin SignAtlas rect & update live silky spring-damped wave motion on José's long hair locks. */
  tick(dt: number) {
    if (this.sign) {
      const f = (this.ctx.signs as any)?.frame;
      if (typeof f === 'number') this.sign.last = f;
      if (this.sign.inst >= 0) this.ctx.gfx.scene.setFlag(this.sign.inst, IF.HIDDEN, true);
    }
    const r = this.sign?.rect;
    const key = r ? `${r.x},${r.y},${r.w},${r.h},${r.l}` : '';
    const changed = key !== this.rectKey;
    if (changed) this.rectKey = key;

    const step = Math.min(0.05, Math.max(0.001, dt || 1 / 60));
    for (const [h, rec] of this.active) {
      if (h.removed) { this.active.delete(h); continue; }
      if (r && (changed || rec.items.some(x => x.dyn && x.att.inst >= 0 && !(this.ctx.gfx.scene.inst.u32[x.att.inst * INST.W + 31] & IF.DYNUV)))) {
        this.bindAtlas(rec);
      }
      // Compute head yaw velocity & walking speed for silky trailing hair inertia
      rec.time += step;
      const yaw = h.vyaw ?? h.yaw ?? 0;
      let dyaw = yaw - rec.prevYaw;
      if (dyaw > PI) dyaw -= TAU; else if (dyaw < -PI) dyaw += TAU;
      rec.prevYaw = yaw;
      const yawVel = Math.max(-5, Math.min(5, dyaw / step));
      const moveSpd = Math.min(5, Math.hypot(h.pos[0] - rec.prevX, h.pos[2] - rec.prevZ) / step);
      rec.prevX = h.pos[0]; rec.prevZ = h.pos[2];

      // The lengths hang down whatever the head does, and lie on the shoulders when it turns.
      let lie = 0;
      if (h.shown && rec.items.some(x => x.sway)) {
        const ib = h.cls.ib, H = J.head * 12, C = J.spine3 * 12;
        h.bonePos('head', BP, HQ); h.bonePos('spine3', BP, CQ);
        const down = unturn(HQ, [0, -1, 0]), chest = unturn(HQ, turned(CQ, [ib[C + 2], ib[C + 6], ib[C + 10]]));
        const rest: P3 = [-ib[H + 1], -ib[H + 5], -ib[H + 9]], ax = cross3(rest, down), ease = 1 - Math.exp(-step * 8);
        for (const k of [0, 1] as const) rec.hang[k] += (Math.max(-0.4, Math.min(0.4, ax[k + 1] * 0.8)) - rec.hang[k]) * ease;
        let off = Math.atan2(chest[2], chest[1]) - Math.atan2(ib[H + 10], ib[H + 6]);
        if (off > PI) off -= TAU; else if (off < -PI) off += TAU;
        lie = Math.max(-0.2, Math.min(0.2, off * 0.3));
      }

      for (const it of rec.items) {
        const sw = it.sway;
        if (!sw) continue;
        // Target trail angle: lags opposite head turn + lifts gently back when walking + subtle coastal Lima breeze
        const breeze = Math.sin(rec.time * sw.freq + sw.phase) * sw.amp + Math.sin(rec.time * sw.freq * 1.7 + sw.phase) * sw.amp * 0.45;
        const targetY = Math.max(-0.26, Math.min(0.26, -yawVel * sw.gainY + breeze)) + lie;
        const targetP = Math.max(-0.18, Math.min(0.22, moveSpd * 0.045 * sw.gainP + Math.abs(breeze) * 0.6));
        // Critically-damped spring (k=42, d=9.5) for silky organic settle
        const k = 42, damp = 9.5;
        it.velY += ((targetY - it.curY) * k - it.velY * damp) * step;
        it.curY += it.velY * step;
        it.velP += ((targetP - it.curP) * k - it.velP * damp) * step;
        it.curP += it.velP * step;
        // Head local frame: +X is UP (twist around X = yaw trail), +Z is LEFT (rot around Z = pitch back/forward)
        const hx = it.curY * 0.5, hz = it.curP * 0.5;
        const cx = Math.cos(hx), sx = Math.sin(hx), cz = Math.cos(hz), sz = Math.sin(hz);
        // q = hang * qX(curY) * qZ(curP)
        const qx = sx * cz, qy = -sx * sz, qz = cx * sz, qw = cx * cz;
        // Chin down, the back of the jacket is in the way of the lengths behind.
        const gy = rec.hang[0] * 0.5, gz = rec.hang[1] * (sw.back && rec.hang[1] < 0 ? 0.3 : 0.5), gw = Math.sqrt(1 - gy * gy - gz * gz);
        it.att.quat[0] = gw * qx + gy * qz - gz * qy;
        it.att.quat[1] = gw * qy + gy * qw + gz * qx;
        it.att.quat[2] = gw * qz - gy * qx + gz * qw;
        it.att.quat[3] = gw * qw - gy * qy - gz * qz;
      }
    }
  }
}
