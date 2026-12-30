// Quaternion / vector maths on flat Float32Arrays. All "o,a,b" index arguments are element offsets. No allocation anywhere in this file.
export type F32 = Float32Array;
export function qMul(o: F32, oi: number, a: F32, ai: number, b: F32, bi: number) {
  const ax = a[ai], ay = a[ai + 1], az = a[ai + 2], aw = a[ai + 3], bx = b[bi], by = b[bi + 1], bz = b[bi + 2], bw = b[bi + 3];
  o[oi] = aw * bx + ax * bw + ay * bz - az * by; o[oi + 1] = aw * by - ax * bz + ay * bw + az * bx; o[oi + 2] = aw * bz + ax * by - ay * bx + az * bw; o[oi + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
/** o = conj(a) * b */
export function qMulInvA(o: F32, oi: number, a: F32, ai: number, b: F32, bi: number) {
  const ax = -a[ai], ay = -a[ai + 1], az = -a[ai + 2], aw = a[ai + 3], bx = b[bi], by = b[bi + 1], bz = b[bi + 2], bw = b[bi + 3];
  o[oi] = aw * bx + ax * bw + ay * bz - az * by; o[oi + 1] = aw * by - ax * bz + ay * bw + az * bx; o[oi + 2] = aw * bz + ax * by - ay * bx + az * bw; o[oi + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
/** o = a * conj(b) */
export function qMulInvB(o: F32, oi: number, a: F32, ai: number, b: F32, bi: number) {
  const ax = a[ai], ay = a[ai + 1], az = a[ai + 2], aw = a[ai + 3], bx = -b[bi], by = -b[bi + 1], bz = -b[bi + 2], bw = b[bi + 3];
  o[oi] = aw * bx + ax * bw + ay * bz - az * by; o[oi + 1] = aw * by - ax * bz + ay * bw + az * bx; o[oi + 2] = aw * bz + ax * by - ay * bx + az * bw; o[oi + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
export function qNorm(o: F32, i: number) { const x = o[i], y = o[i + 1], z = o[i + 2], w = o[i + 3], l = x * x + y * y + z * z + w * w; if (l < 1e-12) { o[i] = o[i + 1] = o[i + 2] = 0; o[i + 3] = 1; return; } const k = 1 / Math.sqrt(l); o[i] = x * k; o[i + 1] = y * k; o[i + 2] = z * k; o[i + 3] = w * k; }
export function qCopy(o: F32, oi: number, a: F32, ai: number) { o[oi] = a[ai]; o[oi + 1] = a[ai + 1]; o[oi + 2] = a[ai + 2]; o[oi + 3] = a[ai + 3]; }
export function qSet(o: F32, i: number, x: number, y: number, z: number, w: number) { o[i] = x; o[i + 1] = y; o[i + 2] = z; o[i + 3] = w; }
/** rotate vector (x,y,z) by q */
export function qRot(o: F32, oi: number, q: F32, qi: number, x: number, y: number, z: number) {
  const qx = q[qi], qy = q[qi + 1], qz = q[qi + 2], w = q[qi + 3], tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  o[oi] = x + w * tx + qy * tz - qz * ty; o[oi + 1] = y + w * ty + qz * tx - qx * tz; o[oi + 2] = z + w * tz + qx * ty - qy * tx;
}
/** rotate vector by the inverse of q */
export function qRotInv(o: F32, oi: number, q: F32, qi: number, x: number, y: number, z: number) {
  const qx = -q[qi], qy = -q[qi + 1], qz = -q[qi + 2], w = q[qi + 3], tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  o[oi] = x + w * tx + qy * tz - qz * ty; o[oi + 1] = y + w * ty + qz * tx - qx * tz; o[oi + 2] = z + w * tz + qx * ty - qy * tx;
}
/** unit axis, angle */
export function qAxis(o: F32, i: number, x: number, y: number, z: number, a: number) { const s = Math.sin(a * .5); o[i] = x * s; o[i + 1] = y * s; o[i + 2] = z * s; o[i + 3] = Math.cos(a * .5); }
/** shortest-arc normalised lerp, o may alias a */
export function qNlerp(o: F32, oi: number, a: F32, ai: number, b: F32, bi: number, t: number) {
  const d = a[ai] * b[bi] + a[ai + 1] * b[bi + 1] + a[ai + 2] * b[bi + 2] + a[ai + 3] * b[bi + 3], u = 1 - t, k = d < 0 ? -t : t;
  const x = a[ai] * u + b[bi] * k, y = a[ai + 1] * u + b[bi + 1] * k, z = a[ai + 2] * u + b[bi + 2] * k, w = a[ai + 3] * u + b[bi + 3] * k, l = 1 / Math.sqrt(x * x + y * y + z * z + w * w);
  o[oi] = x * l; o[oi + 1] = y * l; o[oi + 2] = z * l; o[oi + 3] = w * l;
}
/** quaternion rotating unit vector a onto unit vector b */
export function qFromTo(o: F32, i: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
  const d = ax * bx + ay * by + az * bz;
  if (d < -.99999) { let x = 0, y = -az, z = ay; if (x * x + y * y + z * z < 1e-6) { x = az; y = 0; z = -ax; } const l = 1 / Math.hypot(x, y, z); o[i] = x * l; o[i + 1] = y * l; o[i + 2] = z * l; o[i + 3] = 0; return; }
  const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, w = 1 + d, l = 1 / Math.sqrt(x * x + y * y + z * z + w * w); o[i] = x * l; o[i + 1] = y * l; o[i + 2] = z * l; o[i + 3] = w * l;
}
/** quaternion from an orthonormal basis given as column vectors X,Y,Z */
export function qBasis(o: F32, i: number, xx: number, xy: number, xz: number, yx: number, yy: number, yz: number, zx: number, zy: number, zz: number) {
  const t = xx + yy + zz; let x: number, y: number, z: number, w: number;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; w = s / 4; x = (yz - zy) / s; y = (zx - xz) / s; z = (xy - yx) / s; }
  else if (xx > yy && xx > zz) { const s = Math.sqrt(1 + xx - yy - zz) * 2; w = (yz - zy) / s; x = s / 4; y = (yx + xy) / s; z = (zx + xz) / s; }
  else if (yy > zz) { const s = Math.sqrt(1 + yy - xx - zz) * 2; w = (zx - xz) / s; x = (yx + xy) / s; y = s / 4; z = (zy + yz) / s; }
  else { const s = Math.sqrt(1 + zz - xx - yy) * 2; w = (xy - yx) / s; x = (zx + xz) / s; y = (zy + yz) / s; z = s / 4; }
  o[i] = x; o[i + 1] = y; o[i + 2] = z; o[i + 3] = w; qNorm(o, i);
}
/** pre-multiply q at (o,i) by a rotation of angle a about unit axis (world / parent space) */
export function qPreAxis(o: F32, i: number, x: number, y: number, z: number, a: number) {
  const s = Math.sin(a * .5), ax = x * s, ay = y * s, az = z * s, aw = Math.cos(a * .5), bx = o[i], by = o[i + 1], bz = o[i + 2], bw = o[i + 3];
  o[i] = aw * bx + ax * bw + ay * bz - az * by; o[i + 1] = aw * by - ax * bz + ay * bw + az * bx; o[i + 2] = aw * bz + ax * by - ay * bx + az * bw; o[i + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
/** post-multiply by a small rotation given as angles about the local X, Y, Z axes (rotation vector) */
export function qPostRV(o: F32, i: number, x: number, y: number, z: number) {
  const a2 = x * x + y * y + z * z; if (a2 < 1e-14) return; const a = Math.sqrt(a2), s = Math.sin(a * .5) / a, bx = x * s, by = y * s, bz = z * s, bw = Math.cos(a * .5), ax = o[i], ay = o[i + 1], az = o[i + 2], aw = o[i + 3];
  o[i] = aw * bx + ax * bw + ay * bz - az * by; o[i + 1] = aw * by - ax * bz + ay * bw + az * bx; o[i + 2] = aw * bz + ax * by - ay * bx + az * bw; o[i + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
/** signed twist angle of q about its X axis */
export const twistX = (x: number, w: number) => 2 * Math.atan2(w < 0 ? -x : x, w < 0 ? -w : w);
