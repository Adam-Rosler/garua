// Reciprocal collision avoidance (ORCA, van den Berg et al. 2011; own implementation) for people on foot, in the x/z plane. Pure, no allocation.
const ML = 28; const px = new Float64Array(ML), pz = new Float64Array(ML), dx = new Float64Array(ML), dz = new Float64Array(ML), tx = new Float64Array(ML), tz = new Float64Array(ML), sx = new Float64Array(ML), sz = new Float64Array(ML); let nl = 0, hard = 0; let rx = 0, rz = 0; const R = { x: 0, z: 0, /** how much of the wish was lost 0..1 */ block: 0 };
export function begin() { nl = 0; hard = 0; }
/** wall: velocity component along the unit normal n may not exceed b (add all walls before any person) */
export function wall(nx: number, nz: number, b: number) { if (nl >= ML) return; px[nl] = nx * b; pz[nl] = nz * b; dx[nl] = -nz; dz[nl] = nx; nl++; hard = nl; }
/** somebody or something round: relative position p = other − me, relative velocity v = mine − other's, combined radius, share of the avoidance I take (.5 both, 1 only me), look-ahead seconds */
export function disc(rpx: number, rpz: number, vx: number, vz: number, mx: number, mz: number, r: number, share: number, tau: number) {
  if (nl >= ML) return; const d2 = rpx * rpx + rpz * rpz, r2 = r * r; let ux: number, uz: number, lx: number, lz: number;
  if (d2 > r2) { const it = 1 / tau, wx = vx - it * rpx, wz = vz - it * rpz, w2 = wx * wx + wz * wz, dot = wx * rpx + wz * rpz;
    if (dot < 0 && dot * dot > r2 * w2) { const w = Math.sqrt(w2) || 1e-9, nx = wx / w, nz = wz / w; lx = nz; lz = -nx; const k = r * it - w; ux = k * nx; uz = k * nz; }
    else { const leg = Math.sqrt(d2 - r2); if (rpx * wz - rpz * wx > 0) { lx = (rpx * leg - rpz * r) / d2; lz = (rpx * r + rpz * leg) / d2; } else { lx = -(rpx * leg + rpz * r) / d2; lz = -(-rpx * r + rpz * leg) / d2; } const k = vx * lx + vz * lz; ux = k * lx - vx; uz = k * lz - vz; } }
  else { const it = 1 / .35, wx = vx - it * rpx, wz = vz - it * rpz, w = Math.hypot(wx, wz) || 1e-9, nx = wx / w, nz = wz / w; lx = nz; lz = -nx; const k = r * it - w; ux = k * nx; uz = k * nz; }
  px[nl] = mx + share * ux; pz[nl] = mz + share * uz; dx[nl] = lx; dz[nl] = lz; nl++;
}
function lp1(PX: Float64Array, PZ: Float64Array, DX: Float64Array, DZ: Float64Array, k: number, rad: number, ox: number, oz: number, dir: boolean): boolean {
  const dot = PX[k] * DX[k] + PZ[k] * DZ[k], disc = dot * dot + rad * rad - PX[k] * PX[k] - PZ[k] * PZ[k]; if (disc < 0) return false; const q = Math.sqrt(disc); let a = -dot - q, b = -dot + q;
  for (let i = 0; i < k; i++) { const den = DX[k] * DZ[i] - DZ[k] * DX[i], num = DX[i] * (PZ[k] - PZ[i]) - DZ[i] * (PX[k] - PX[i]); if (Math.abs(den) <= 1e-5) { if (num < 0) return false; continue; } const t = num / den; if (den >= 0) { if (t < b) b = t; } else if (t > a) a = t; if (a > b) return false; }
  let t: number; if (dir) t = ox * DX[k] + oz * DZ[k] > 0 ? b : a; else { t = DX[k] * (ox - PX[k]) + DZ[k] * (oz - PZ[k]); if (t < a) t = a; else if (t > b) t = b; } rx = PX[k] + t * DX[k]; rz = PZ[k] + t * DZ[k]; return true;
}
function lp2(PX: Float64Array, PZ: Float64Array, DX: Float64Array, DZ: Float64Array, n: number, rad: number, ox: number, oz: number, dir: boolean): number {
  if (dir) { rx = ox * rad; rz = oz * rad; } else { const m = ox * ox + oz * oz; if (m > rad * rad) { const k = rad / Math.sqrt(m); rx = ox * k; rz = oz * k; } else { rx = ox; rz = oz; } }
  for (let i = 0; i < n; i++) if (DX[i] * (PZ[i] - rz) - DZ[i] * (PX[i] - rx) > 0) { const a = rx, b = rz; if (!lp1(PX, PZ, DX, DZ, i, rad, ox, oz, dir)) { rx = a; rz = b; return i; } } return n;
}
/** velocity closest to the wish (wx, wz) that keeps everybody apart */
export function solve(wx: number, wz: number, vmax: number): typeof R {
  let f = lp2(px, pz, dx, dz, nl, vmax, wx, wz, false);
  if (f < nl) { let dist = 0; for (let i = f; i < nl; i++) { if (dx[i] * (pz[i] - rz) - dz[i] * (px[i] - rx) > dist) { let m = 0; for (let j = 0; j < hard; j++) { tx[m] = px[j]; tz[m] = pz[j]; sx[m] = dx[j]; sz[m] = dz[j]; m++; } for (let j = hard; j < i; j++) { const den = dx[i] * dz[j] - dz[i] * dx[j]; let qx: number, qz: number; if (Math.abs(den) <= 1e-5) { if (dx[i] * dx[j] + dz[i] * dz[j] > 0) continue; qx = .5 * (px[i] + px[j]); qz = .5 * (pz[i] + pz[j]); } else { const t = (dx[j] * (pz[i] - pz[j]) - dz[j] * (px[i] - px[j])) / den; qx = px[i] + t * dx[i]; qz = pz[i] + t * dz[i]; } let ex = dx[j] - dx[i], ez = dz[j] - dz[i]; const l = Math.hypot(ex, ez) || 1e-9; ex /= l; ez /= l; tx[m] = qx; tz[m] = qz; sx[m] = ex; sz[m] = ez; m++; } const a = rx, b = rz; if (lp2(tx, tz, sx, sz, m, vmax, -dz[i], dx[i], true) < m) { rx = a; rz = b; } dist = dx[i] * (pz[i] - rz) - dz[i] * (px[i] - rx); } } }
  R.x = rx; R.z = rz; const w = Math.hypot(wx, wz); R.block = w > .05 ? Math.max(0, Math.min(1, 1 - (rx * wx + rz * wz) / (w * w))) : 0; return R;
}
/** uniform grid over people for neighbour search; rebuilt a few times per second */
export class Grid<T extends { x: number; z: number }> { private C: number; private m = new Map<number, T[]>(); private pool: T[][] = []; constructor(cell = 3) { this.C = cell; }
  clear() { for (const a of this.m.values()) { a.length = 0; this.pool.push(a); } this.m.clear(); } private k(i: number, j: number) { return (i + 32768) * 65536 + j + 32768; }
  add(o: T) { const k = this.k(Math.floor(o.x / this.C), Math.floor(o.z / this.C)); let a = this.m.get(k); if (!a) this.m.set(k, a = this.pool.pop() ?? []); a.push(o); }
  near(x: number, z: number, r: number, f: (o: T) => void) { const C = this.C, i0 = Math.floor((x - r) / C), i1 = Math.floor((x + r) / C), j0 = Math.floor((z - r) / C), j1 = Math.floor((z + r) / C); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const a = this.m.get(this.k(i, j)); if (a) for (let q = 0; q < a.length; q++) f(a[q]); } } }
