// Shared scratch buffers and the pose primitives used by every body: palettes, two-bone IK, twist joints, springs.
import { qBasis, qCopy, qFromTo, qMul, qMulInvA, qRot, twistX, type F32 } from './qmath'; import { J, NJ, PAR, fk1, type SkelClass } from './skel';
/** scratch of the body being evaluated: local rotations and translations */
export const LQ = new Float32Array(NJ * 4), LT = new Float32Array(NJ * 3), PEL = new Float32Array(3);
export const T0 = new Float32Array(16), T1 = new Float32Array(16), T2 = new Float32Array(16);
export const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x; export const sat = (x: number) => x < 0 ? 0 : x > 1 ? 1 : x; export const smooth = (a: number, b: number, x: number) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const wrapPi = (a: number) => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; }; export const ease = (x: number) => { x = sat(x); return x * x * x * (x * (x * 6 - 15) + 10); };
/** a push dies away with this time constant (s) */ export const PUSH = .24;
/** exponential approach factor for a half life */ export const hl = (dt: number, half: number) => 1 - Math.exp(-.6931 * dt / Math.max(1e-4, half));
/** model-space joints → skinning rows (row-major 3×4) of joints [0,n). build: per joint thickness (perpendicular to the bone), null = 1 */
export function palette(out: F32, o: number, wp: F32, wq: F32, ib: F32, n: number, build: F32 | null) {
  for (let j = 0; j < n; j++, o += 12) {
    const q = j * 4, p = j * 3, b = j * 12, x = wq[q], y = wq[q + 1], z = wq[q + 2], w = wq[q + 3], x2 = x + x, y2 = y + y, z2 = z + z, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
    let a = 1 - yy - zz, c = xy - wz, d = xz + wy, e = xy + wz, f = 1 - xx - zz, g = yz - wx, h = xz - wy, i = yz + wx, k = 1 - xx - yy; if (build) { const s = build[j * 2], t = build[j * 2 + 1]; c *= s; f *= s; i *= s; d *= t; g *= t; k *= t; }
    const A = ib[b], B = ib[b + 1], C = ib[b + 2], D = ib[b + 3], E = ib[b + 4], F = ib[b + 5], G = ib[b + 6], H = ib[b + 7], I = ib[b + 8], K = ib[b + 9], L = ib[b + 10], M = ib[b + 11];
    out[o] = a * A + c * E + d * I; out[o + 1] = a * B + c * F + d * K; out[o + 2] = a * C + c * G + d * L; out[o + 3] = a * D + c * H + d * M + wp[p]; out[o + 4] = e * A + f * E + g * I; out[o + 5] = e * B + f * F + g * K; out[o + 6] = e * C + f * G + g * L; out[o + 7] = e * D + f * H + g * M + wp[p + 1]; out[o + 8] = h * A + i * E + k * I; out[o + 9] = h * B + i * F + k * K; out[o + 10] = h * C + i * G + k * L; out[o + 11] = h * D + i * H + k * M + wp[p + 2];
  }
}
/** local rotation of joint j from the model-space rotations of itself and its parent */
export const toLocal = (lq: F32, wq: F32, j: number) => qMulInvA(lq, j * 4, wq, PAR[j] * 4, wq, j * 4);
/** Two-bone IK in model space. a→b→c joints; target t for c; pole = direction the middle joint should point to (used with weight pw against the animated bend). Rotates wq[a], wq[b], moves wp[b], wp[c]. soft = metres of soft stop before full extension. hinge: the pole belongs to the animated limb (turns with it) and the joint never bends the other way. Returns the remaining distance. */
export function ik2(wp: F32, wq: F32, a: number, b: number, c: number, tx: number, ty: number, tz: number, w = 1, px = 0, py = 0, pz = 0, pw = 0, soft = .02, hinge = false): number {
  const ax = wp[a * 3], ay = wp[a * 3 + 1], az = wp[a * 3 + 2], bx = wp[b * 3] - ax, by = wp[b * 3 + 1] - ay, bz = wp[b * 3 + 2] - az, cx = wp[c * 3] - ax, cy = wp[c * 3 + 1] - ay, cz = wp[c * 3 + 2] - az;
  const l1 = Math.sqrt(bx * bx + by * by + bz * bz), dx = cx - bx, dy = cy - by, dz = cz - bz, l2 = Math.sqrt(dx * dx + dy * dy + dz * dz); let gx = tx - ax, gy = ty - ay, gz = tz - az; if (w < 1) { gx = cx + (gx - cx) * w; gy = cy + (gy - cy) * w; gz = cz + (gz - cz) * w; }
  let d = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1e-5; const ux = gx / d, uy = gy / d, uz = gz / d, full = l1 + l2; let D = d; const s0 = full - soft; if (D > s0 && soft > 0) D = s0 + soft * (1 - Math.exp(-(D - s0) / soft)); D = Math.min(D, full * .9998); D = Math.max(D, Math.abs(l1 - l2) + .01 * full);
  // bend direction: animated one carried along with the rotation of the chain direction, optionally pulled to the pole
  const cd = Math.sqrt(cx * cx + cy * cy + cz * cz) || 1e-5; const ex = cx / cd, ey = cy / cd, ez = cz / cd; let k = bx * ex + by * ey + bz * ez; let nx = bx - ex * k, ny = by - ey * k, nz = bz - ez * k; const nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
  if (nl > 1e-4) { nx /= nl; ny /= nl; nz /= nl; qFromTo(T0, 0, ex, ey, ez, ux, uy, uz); qRot(T0, 4, T0, 0, nx, ny, nz); nx = T0[4]; ny = T0[5]; nz = T0[6]; if (hinge) { qRot(T0, 4, T0, 0, px, py, pz); px = T0[4]; py = T0[5]; pz = T0[6]; } const st = 1 - smooth(.025, .08, nl / full); if (st > pw && (px !== 0 || py !== 0 || pz !== 0)) pw = st; } else { nx = px; ny = py; nz = pz; pw = 1; }
  if (pw > 0) { k = px * ux + py * uy + pz * uz; let qx = px - ux * k, qy = py - uy * k, qz = pz - uz * k; const ql = Math.sqrt(qx * qx + qy * qy + qz * qz); if (ql > 1e-4) { qx /= ql; qy /= ql; qz /= ql; nx += (qx - nx) * pw; ny += (qy - ny) * pw; nz += (qz - nz) * pw; } }
  k = nx * ux + ny * uy + nz * uz; nx -= ux * k; ny -= uy * k; nz -= uz * k; const n2 = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= n2; ny /= n2; nz /= n2;
  const ca = clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1), sa = Math.sqrt(1 - ca * ca), Bx = ux * ca * l1 + nx * sa * l1, By = uy * ca * l1 + ny * sa * l1, Bz = uz * ca * l1 + nz * sa * l1, Cx = ux * D, Cy = uy * D, Cz = uz * D;
  qFromTo(T0, 0, bx / l1, by / l1, bz / l1, Bx / l1, By / l1, Bz / l1); qMul(T0, 4, T0, 0, wq, a * 4); qCopy(wq, a * 4, T0, 4); qRot(T0, 8, T0, 0, dx / l2, dy / l2, dz / l2); const fx = Cx - Bx, fy = Cy - By, fz = Cz - Bz, fl = Math.sqrt(fx * fx + fy * fy + fz * fz) || 1; qFromTo(T1, 0, T0[8], T0[9], T0[10], fx / fl, fy / fl, fz / fl); qMul(T1, 4, T1, 0, T0, 0); qMul(T1, 8, T1, 4, wq, b * 4); qCopy(wq, b * 4, T1, 8);
  wp[b * 3] = ax + Bx; wp[b * 3 + 1] = ay + By; wp[b * 3 + 2] = az + Bz; wp[c * 3] = ax + Cx; wp[c * 3 + 1] = ay + Cy; wp[c * 3 + 2] = az + Cz; return Math.sqrt((gx - Cx) ** 2 + (gy - Cy) ** 2 + (gz - Cz) ** 2);
}
/** re-derive the twist helper joints from the arm chain so that skin never wrings (rule in skeleton.json) */
export function twist(lq: F32, cls: SkelClass, share: number) {
  const r = cls.r; for (let s = 0; s < 2; s++) { const up = s ? J.upperarm_r : J.upperarm_l, ut = s ? J.uptwist_r : J.uptwist_l, hd = s ? J.hand_r : J.hand_l, ft = s ? J.foretwist_r : J.foretwist_l;
    qMulInvA(T0, 0, r, up * 4, lq, up * 4); let a = twistX(T0[0], T0[3]) * -.5; lq[ut * 4] = Math.sin(a); lq[ut * 4 + 1] = 0; lq[ut * 4 + 2] = 0; lq[ut * 4 + 3] = Math.cos(a);
    const h = hd * 4, x = lq[h], y = lq[h + 1], z = lq[h + 2], w = lq[h + 3], bx = -r[h], by = -r[h + 1], bz = -r[h + 2], bw = r[h + 3]; a = twistX(w * bx + x * bw + y * bz - z * by, w * bw - x * bx - y * by - z * bz) * share * .5; lq[ft * 4] = Math.sin(a); lq[ft * 4 + 1] = 0; lq[ft * 4 + 2] = 0; lq[ft * 4 + 3] = Math.cos(a); }
}
/** exact damped spring towards 0 (Holden): x, v stored at s[i], s[i+1] */
export const springStep = (s: F32, i: number, half: number, dt: number) => { const y = 1.3863 / Math.max(1e-4, half), j1 = s[i + 1] + s[i] * y, e = Math.exp(-y * dt); s[i] = e * (s[i] + j1 * dt); s[i + 1] = e * (s[i + 1] - j1 * y * dt); };
/** underdamped spring towards target: position s[i], velocity s[i+1]; f in Hz, z damping ratio */
export function spring(s: F32, i: number, target: number, f: number, z: number, dt: number) { const w = 6.2832 * f, n = dt > .02 ? 2 : 1, h = dt / n; for (let k = 0; k < n; k++) { s[i + 1] += (w * w * (target - s[i]) - 2 * z * w * s[i + 1]) * h; s[i] += s[i + 1] * h; } }
/** rebuild joints in list order (parents first) */
export const refk = (lq: F32, lt: F32, wp: F32, wq: F32, list: Int16Array) => { for (let i = 0; i < list.length; i++) fk1(lq, lt, wp, wq, list[i]); };
/** rotate a whole chain part about a pivot: joints `list` (wp, wq) by quaternion T at (r,ri) around joint p */
export function rotSub(wp: F32, wq: F32, list: Int16Array, r: F32, ri: number, p: number) { const px = wp[p * 3], py = wp[p * 3 + 1], pz = wp[p * 3 + 2]; for (let i = 0; i < list.length; i++) { const j = list[i], a = j * 3, b = j * 4; qRot(T2, 0, r, ri, wp[a] - px, wp[a + 1] - py, wp[a + 2] - pz); wp[a] = px + T2[0]; wp[a + 1] = py + T2[1]; wp[a + 2] = pz + T2[2]; qMul(T2, 4, r, ri, wq, b); qCopy(wq, b, T2, 4); } }
export { qBasis };
