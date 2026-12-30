// Rays against the bodies as they are drawn: bullets, punches, interaction. Exact capsules around the posed bones, also for limp bodies and animals.
import { J, SK } from './skel'; import { qRot, qRotInv, type F32 } from './qmath';
export interface BodyHit { actor: any; bone: string; point: number[]; normal: number[]; dist: number }
/** capsules of a rig: joint, other end (joint or −1 = offset in the frame of the joint), radius */
export interface Caps { a: Int16Array; b: Int16Array; off: Float32Array; r: Float32Array; name: string[] }
const human = new Map<string, Caps>();
export function humanCaps(cls: any): Caps { let c = human.get(cls.name); if (c) return c; const L = cls.capsules as any[], n = L.length; c = { a: new Int16Array(n), b: new Int16Array(n).fill(-1), off: new Float32Array(n * 3), r: new Float32Array(n), name: [] }; L.forEach((k, i) => { c!.a[i] = SK.ix[k.joint]; if (k.to && k.joint !== 'foot_l' && k.joint !== 'foot_r') c!.b[i] = SK.ix[k.to]; const o = k.center ?? (k.joint.startsWith('foot') ? cls.ball : [k.length ?? 0, 0, 0]); c!.off.set(o, i * 3); c!.r[i] = k.radius; c!.name.push(k.joint); }); human.set(cls.name, c); return c; }
const T = new Float32Array(16), R = { t: 0, x: 0, y: 0, z: 0 };
/** ray (o + d·t, |d| = 1) against a capsule: nearest t ≥ 0 or −1; R = point on the axis nearest to the hit */
function capsule(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number): number {
  const ux = bx - ax, uy = by - ay, uz = bz - az, l2 = ux * ux + uy * uy + uz * uz, wx = ox - ax, wy = oy - ay, wz = oz - az; let best = -1;
  if (l2 > 1e-8) {
    const ud = ux * dx + uy * dy + uz * dz, uw = ux * wx + uy * wy + uz * wz;
    const a = l2 - ud * ud, b = l2 * (wx * dx + wy * dy + wz * dz) - uw * ud;
    const c = l2 * (wx * wx + wy * wy + wz * wz) - uw * uw - r * r * l2;
    // An overlapping ray starts in contact, including one parallel to the
    // bone. Its closest point is under the origin, not at a backwards root.
    if (c <= 0 && uw >= 0 && uw <= l2) {
      const s = uw / l2;
      R.x = ax + ux * s; R.y = ay + uy * s; R.z = az + uz * s;
      return 0;
    }
    if (a > 1e-9) {
      const h = b * b - a * c;
      if (h >= 0) {
        const t = (-b - Math.sqrt(h)) / a, s = (uw + t * ud) / l2;
        if (t >= 0 && s >= 0 && s <= 1) {
          R.x = ax + ux * s; R.y = ay + uy * s; R.z = az + uz * s;
          return t;
        }
      }
    }
  }
  for (let e = 0; e < 2; e++) { const cx = e ? bx : ax, cy = e ? by : ay, cz = e ? bz : az, px = ox - cx, py = oy - cy, pz = oz - cz, b = px * dx + py * dy + pz * dz, c = px * px + py * py + pz * pz - r * r, h = b * b - c; if (h < 0) continue; let t = -b - Math.sqrt(h); if (t < 0) { if (c > 0) continue; t = 0; } if (best < 0 || t < best) { best = t; R.x = cx; R.y = cy; R.z = cz; } } return best;
}
/** nearest body on the ray. The pose is the one on screen */
export function hitTest(all: Iterable<any>, from: ArrayLike<number>, dir: ArrayLike<number>, max: number, o: { ignore?: any; only?: any; radius?: number } = {}): BodyHit | null {
  const l = Math.hypot(dir[0], dir[1], dir[2]) || 1, dx = dir[0] / l, dy = dir[1] / l, dz = dir[2] / l, extra = o.radius ?? 0; let best = max, hit: BodyHit | null = null; const list = o.only ? [o.only] : all;
  for (const a of list) {
    if (a.removed || a === o.ignore || Array.isArray(o.ignore) && o.ignore.includes(a) || a.visible === false || !a.caps) continue;
    const S = a.scale ?? 1, rr = (a.reach ?? 1.35) * S + extra;
    // A ragdoll's navigation position stays on the floor while its posed
    // root follows the pelvis, sometimes several metres above it.
    const cx = (a.rag ? a.rx : a.pos[0]) - from[0], cy = (a.rag ? a.ry : a.pos[1] + (a.mid ?? .85) * S) - from[1], cz = (a.rag ? a.rz : a.pos[2]) - from[2];
    const tc = cx * dx + cy * dy + cz * dz; if (tc < -rr || tc > best + rr) continue; const e2 = cx * cx + cy * cy + cz * cz - tc * tc; if (e2 > rr * rr) continue;
    const C = a.caps as Caps, wp = a.wp as F32, wq = a.wq as F32; a.posed(); const q = a.rootQ as F32;
    qRotInv(T, 0, q, 0, from[0] - a.rx, from[1] - a.ry, from[2] - a.rz);
    const ox = T[0] / S, oy = T[1] / S, oz = T[2] / S;
    // Rotation through float32 scratch loses unit length. The quadratic
    // amplifies that error with the square of the cast distance.
    qRotInv(T, 0, q, 0, dx, dy, dz);
    const inv = 1 / (Math.sqrt(T[0] * T[0] + T[1] * T[1] + T[2] * T[2]) || 1);
    const ex = T[0] * inv, ey = T[1] * inv, ez = T[2] * inv;
    for (let i = 0; i < C.a.length; i++) { const j = C.a[i], p = j * 3, k = C.b[i]; if (j >= a.nEval) continue; let bx: number, by: number, bz: number; if (k >= 0 && k < a.nEval) { bx = wp[k * 3]; by = wp[k * 3 + 1]; bz = wp[k * 3 + 2]; } else { qRot(T, 4, wq, j * 4, C.off[i * 3], C.off[i * 3 + 1], C.off[i * 3 + 2]); bx = wp[p] + T[4]; by = wp[p + 1] + T[5]; bz = wp[p + 2] + T[6]; } const ball = k < 0 && j === J.head && a.cls; const t = capsule(ox, oy, oz, ex, ey, ez, ball ? bx : wp[p], ball ? by : wp[p + 1], ball ? bz : wp[p + 2], bx, by, bz, C.r[i] + extra / S); if (t < 0 || t * S >= best) continue;
      best = t * S; const hx = ox + ex * t, hy = oy + ey * t, hz = oz + ez * t; let nx = hx - R.x, ny = hy - R.y, nz = hz - R.z; const n = Math.hypot(nx, ny, nz); if (n < 1e-5) { nx = -ex; ny = -ey; nz = -ez; } else { nx /= n; ny /= n; nz /= n; } qRot(T, 8, q, 0, nx, ny, nz); hit = { actor: a, bone: C.name[i], point: [from[0] + dx * best, from[1] + dy * best, from[2] + dz * best], normal: [T[8], T[9], T[10]], dist: best }; }
  } return hit;
}
