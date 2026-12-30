// Light roofs of Lima: sheets on a frame over roof terraces and patios ("techos de calamina"), lids of the small rooms on the azotea, low sheet gables over halls.
// Where they lie comes from the survey (rsurf, rcol); heights, falls, posts and light walls follow from what they touch. Pure, no GPU imports.
import { segIn } from '../interiors/geo';
import type { Sink } from './compose'; import type { Hut, PlanX } from './plan'; import type { C3, Fin } from './styles'; import { stream } from './styles';
import { area2, boolean, distRings, groups, mainAngle, pip, triangulate, type P2, type Ring } from './poly';

/** coverings that need a frame: they never lie directly on a concrete deck */
export const isSheet = (m: string) => /corrugated|calamina|polycarb|translucent|canvas|awning|estera|reed|plastic|glass|gloss/.test(m);
/** something above the deck on which objects can stand: height above the deck at a point, 0 beside it */
export interface Lid { at(x: number, z: number): number }
const cl = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;
const GALV: Fin = { mat: 'steel_galvanized', c: [.4, .41, .41] }, DARK: Fin = { mat: 'bld/steel', c: [.09, .085, .08] }, WOOD: Fin = { mat: 'wood_planks_weathered', c: [.2, .15, .1] };
/** inclined plane over a polygon of the plan: y = c0 + t[0]·x + t[1]·z */
export const plane = (ring: Ring, c0: number, t: P2, y: number): Lid => ({ at: (x, z) => pip(x, z, [ring]) ? Math.max(0, c0 + t[0] * x + t[1] * z - y) : 0 });

/** one light roof over the ring r on the deck D; `inner` = taller walls beside it. null when the piece is too small to be one */
export function lightRoof(p: PlanX, K: Sink, r0: Ring, D: Ring[], inner: Ring[] | null, y: number, f: Fin, kind: 'roof' | 'terrace', level: number, huts: Hut[]): Lid | null {
  let r = r0; for (const h of huts) { const c = Math.cos(h.yaw), s = Math.sin(h.yaw), q = (u: number, v: number): P2 => [h.x + c * u * (h.w / 2 + .06) + s * v * (h.d / 2 + .06), h.z - s * u * (h.w / 2 + .06) + c * v * (h.d / 2 + .06)]; const H: Ring = [q(-1, -1), q(1, -1), q(1, 1), q(-1, 1)]; if (!H.some(a => pip(a[0], a[1], [r])) && !r.some(a => pip(a[0], a[1], [H]))) continue; const b = boolean([r], [area2(H) > 0 ? H.reverse() : H], 'diff', .01).filter(a => area2(a) < 0).sort((a, b) => area2(a) - area2(b))[0]; if (!b) return null; r = b; }
  const A = -area2(r); if (A < 3.2 || r.length > 40) return null; const R = stream(p.seed, `lid${Math.round(r[0][0] * 8)},${Math.round(r[0][1] * 8)}`);
  const E = r.map((a, i) => { const b = r[(i + 1) % r.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6, m: P2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; const wall = !!inner && distRings(m[0], m[1], inner) < .32; return { a, b, len, m, ux: (b[0] - a[0]) / len, uz: (b[1] - a[1]) / len, wall, rim: !wall && distRings(m[0], m[1], D) < .45 }; });
  // fall: along the short side, away from a taller wall, towards the free edge of the deck
  const th = mainAngle(r), c = Math.cos(th), s = Math.sin(th); let best = -1e9, dx = c, dz = s, t0 = 0, ext = 1;
  for (const [x, z] of [[c, s], [-c, -s], [-s, c], [s, -c]]) { let lo = 1e9, hi = -1e9; for (const q of r) { const t = q[0] * x + q[1] * z; lo = Math.min(lo, t); hi = Math.max(hi, t); } let up = 0, upW = 0, dn = 0, dnW = 0, dnR = 0; for (const e of E) { const k = -e.uz * x + e.ux * z; if (k > .7) { dn += e.len; if (e.wall) dnW += e.len; else if (e.rim) dnR += e.len; } else if (k < -.7) { up += e.len; if (e.wall) upW += e.len; } } const q = 3 * upW / (up || 1) - 2.4 * dnW / (dn || 1) + .6 * dnR / (dn || 1) - .16 * (hi - lo) + R.next() * .05; if (q > best) { best = q; dx = x; dz = z; t0 = lo; ext = Math.max(.5, hi - lo); } }
  let slope = cl(.5 / ext, .045, .13), low = 2.08 + R.next() * .34, high = low + slope * ext; const lim = kind === 'terrace' ? p.levels[level].h - .16 : 3.4; if (high > lim) { high = lim; low = Math.max(1.96, high - slope * ext); slope = Math.max(.01, (high - low) / ext); }
  const c0 = y + high + slope * t0, tilt: P2 = [-slope * dx, -slope * dz], Y = (q: ArrayLike<number>) => c0 + tilt[0] * q[0] + tilt[1] * q[1]; 
  // in a damaged house the strip in front of a missing wall has nothing to lean on and falls, from the wall to the far edge
  const fell: Ring[] = []; for (const e of E) if (e.wall && e.len > .3) for (const [s0, s1] of K.torn?.(e.a, e.b, Y(e.a) - .1, Y(e.b) - .1) ?? []) { /* the end screens go with it */ const u = s0 < .01 ? -.3 : s0, v = s1 > e.len - .01 ? e.len + .3 : s1, q = (s: number, d: number): P2 => [e.a[0] + e.ux * s + e.uz * d, e.a[1] + e.uz * s - e.ux * d], R: Ring = [q(u, -.5), q(v, -.5), q(v, 40), q(u, 40)]; fell.push(area2(R) > 0 ? R.reverse() : R); }
  const down = (x: number, z: number) => fell.some(R => pip(x, z, [R]));
  /** what still stands of the stretch s0…s1 of an edge */
  const rest = (e: typeof E[0], s0: number, s1: number): [number, number][] => { let L: [number, number][] = [[s0, s1]]; for (const R of fell) { let u = -1e9, v = 1e9; for (let i = 0; i < 4; i++) { const a = R[i], b = R[(i + 1) % 4], nx = b[1] - a[1], nz = a[0] - b[0], k = nx * e.ux + nz * e.uz, d = nx * (e.a[0] - a[0]) + nz * (e.a[1] - a[1]); /* inside: d + k·s ≥ 0 */ if (Math.abs(k) < 1e-6) { if (d < 0) v = -1e9; } else if (k > 0) u = Math.max(u, -d / k); else v = Math.min(v, -d / k); } if (v > u) L = L.flatMap(([a, b]) => ([[a, Math.min(b, u)], [Math.max(a, v), b]] as [number, number][]).filter(q => q[1] - q[0] > .06)); } return L; };
  let left: Ring[] = [r]; for (const R of fell) left = boolean(left, [R], 'diff', .01); if (fell.length) left = left.filter(q => Math.abs(area2(q)) > .1); if (left.length) K.deck(p, left, c0, f, 'sheet', level, tilt);
  const home = /house|townhouse|apartments|mixed/.test(p.rec.use), frame = R.weighted([[GALV, 3], [DARK, 3], [WOOD, home ? 2 : .3]] as [Fin, number][]); for (const e of E) if (e.len > .3) for (const [s0, s1] of fell.length ? rest(e, 0, e.len) : [[0, e.len]]) { const q = (s: number): P2 => s === 0 ? e.a : s === e.len ? e.b : [e.a[0] + e.ux * s, e.a[1] + e.uz * s], a = q(s0), b = q(s1); K.tube([[a[0], Y(a) - .06, a[1]], [b[0], Y(b) - .06, b[1]]], .032, frame, 0); }
  // a small one is the lid of a room (laundry, store, service room), a larger one an open shed
  const room = kind === 'roof' && A < 21 && R.bool(home ? .62 : .4); const skin: Fin = R.weighted([[{ mat: p.st.party.mat, c: p.st.party.c }, 4], [{ mat: 'brick_pandereta', c: [.4, .22, .14] }, 2], [{ mat: 'plywood', c: [.38, .27, .16] }, 1], [{ mat: 'metal_corrugated', c: [.38, .38, .36] }, 1.2]] as [Fin, number][]);
  const wall = (e: typeof E[0], s0: number, s1: number, y0: number, y1: number, w: Fin, t = .1, off = .06): void => { if (s1 - s0 < .06 || y1 - y0 < .06) return; if (fell.length) { const L = rest(e, s0, s1); if (L.length !== 1 || L[0][0] !== s0 || L[0][1] !== s1) { for (const q of L) wall(e, q[0], q[1], y0, y1, w, t, off); return; } } const m = (s0 + s1) / 2; const x = e.a[0] + e.ux * m + e.uz * off, z = e.a[1] + e.uz * m - e.ux * off;
    const yaw = Math.atan2(-e.uz, e.ux);
    if (huts.length && y0 - y < 2) roofBlock(p, K, huts, y0, { x, z, w: s1 - s0, l: t, yaw }, y1 - y0, w, w, 1);
    else K.block(p, x, z, s1 - s0, t, yaw, y0, y1, w, w, 1); };
  const door = room ? E.filter(e => !e.wall && e.len > 1.25).sort((a, b) => (a.rim ? 1 : 0) - (b.rim ? 1 : 0) || b.len - a.len)[0] : undefined;
  for (const e of E) { if (e.wall || e.len < .25) continue; const top = Math.min(Y(e.a), Y(e.b)) - .05; if (e === door) { const m = cl(e.len * (.3 + .4 * R.next()), .56, e.len - .56), h = Math.min(top, y + 2.02); wall(e, 0, m - .43, y, top, skin); wall(e, m + .43, e.len, y, top, skin); wall(e, m - .43, m + .43, h, top, skin); wall(e, m - .42, m + .42, y + .02, h, R.weighted([[{ mat: 'metal_painted', c: [.18, .19, .19] }, 2], [{ mat: 'door_painted', c: [.42, .4, .34] }, 2], [{ mat: 'plywood', c: [.34, .23, .13] }, 1]] as [Fin, number][]), .045, .09); }
    else if (room || e.rim && e.len > 1.4 && R.bool(home ? .4 : .2)) wall(e, 0, e.len, y, top, skin); }
  if (!room) { let n = 0; for (const e of E) { if (e.len < .5) continue; const k = Math.max(1, Math.ceil(e.len / 3.3)); for (let j = 0; j < k && n < 18; j++) { const q: P2 = [e.a[0] + (e.b[0] - e.a[0]) * j / k, e.a[1] + (e.b[1] - e.a[1]) * j / k]; if (inner && distRings(q[0], q[1], inner) < .3) continue; n++; const x = q[0] + e.uz * .07, z = q[1] - e.ux * .07; if (down(x, z)) continue; K.tube([[x, y, z], [x, Y(q) - .07, z]], .034, frame, 0); } } }
  // what stands under it
  if (home && A > 7) { const q = E.reduce((o, e) => [o[0] + e.m[0] * e.len, o[1] + e.m[1] * e.len, o[2] + e.len], [0, 0, 0]), x = q[0] / q[2], z = q[1] / q[2]; if (!room && pip(x, z, [r]) && !down(x, z)) { if (R.bool(.55)) K.prop(p, { id: 'clothesline', x, y, z, yaw: -th + (R.bool(.5) ? 0 : Math.PI / 2), lod: 0 }); else if (R.bool(.5)) K.prop(p, { id: 'ph:patio_table', x, y, z, yaw: -th, lod: 0 }); } }
  return plane(r, c0 + .02, tilt, y); }

// Subtract the upright stair hut and its landing from a convex roof
// face. Clip in 3D so a vertical gable, its boards and the tilted tiles
// meet at the same height. Each retained piece is still a convex fan.
export function pitchFaces(face: number[][], stairs: Hut[]): number[][][] {
  let parts = [face];
  for (const h of stairs) {
    const c = Math.cos(h.yaw), s = Math.sin(h.yaw);
    const u = (p: number[]) => (p[0] - h.x) * c - (p[2] - h.z) * s;
    const v = (p: number[]) => (p[0] - h.x) * s + (p[2] - h.z) * c;
    const a = h.w / 2, b = h.d / 2;
    const planes = [(p: number[]) => a + u(p), (p: number[]) => a - u(p),
      (p: number[]) => b + v(p), (p: number[]) => b + 1.65 - v(p)];
    if (planes.some(dist => face.every(p => dist(p) <= 0))) continue;
    parts = parts.flatMap(original => {
      const outside: number[][][] = [];
      let inside = original.filter((p, i) => {
        const q = original[(i + 1) % original.length];
        return p[0] !== q[0] || p[1] !== q[1] || p[2] !== q[2];
      });
      for (const dist of planes) {
        if (inside.every(p => dist(p) <= 0)) return [original];
        if (inside.every(p => dist(p) >= 0)) continue;
        const keep: number[][] = [], next: number[][] = [];
        for (let i = 0; i < inside.length; i++) {
          const p = inside[i], q = inside[(i + 1) % inside.length], d = dist(p), e = dist(q);
          if (d <= 0) keep.push(p);
          if (d >= 0) next.push(p);
          if (d * e < 0) {
            const at = p.map((x, j) => x + (q[j] - x) * d / (d - e));
            keep.push(at);
            next.push(at);
          }
        }
        if (keep.length >= 3) outside.push(keep);
        inside = next;
      }
      return outside;
    });
  }
  return parts;
}

// A surveyed parapet or rooftop room can cross a generated stair
// opening. Keep both sides of the wall, including diagonal pieces.
// Reserve just the shaft and a door-width path onto the roof deck.
export function roofBlock(p: PlanX, K: Sink, huts: Hut[], y: number,
    q: { x: number; z: number; w: number; l: number; yaw: number },
    height: number, side: Fin, cap: Fin, lod: 1 | 2) {
  const at = (o: { x: number; z: number; yaw: number }, u: number, v: number): P2 => {
    const c = Math.cos(o.yaw), s = Math.sin(o.yaw);
    return [o.x + u * c + v * s, o.z - u * s + v * c];
  };
  // Allow the player's full radius at the end of a one-metre step.
  // Clear 1.4 m even after snapping and the 4 mm collision weld.
  const exit = 1.41;
  let kept: Ring[] | undefined;
  for (const h of huts) {
    if (h.kind !== 'stairs' || y >= p.deck + 2.05 ||
        Math.hypot(q.x - h.x, q.z - h.z) > (Math.hypot(q.w, q.l) + Math.hypot(h.w, h.d)) / 2 + exit) continue;
    const c = p.cores[h.core], a = c.w / 2, b = c.d / 2, out = h.d / 2 + exit;
    const path = [at(h, -a, -b), at(h, -a, b), at(h, -.45, b), at(h, -.45, out),
      at(h, .45, out), at(h, .45, b), at(h, a, b), at(h, a, -b)];
    const x = q.w / 2, z = q.l / 2;
    const current = kept ?? [[at(q, -x, -z), at(q, -x, z), at(q, x, z), at(q, x, -z)]];
    // Insert the same intersections on each outline before snapping.
    // On shallow diagonals rounding the cut on just one side can leave
    // an open chain in the polygon difference.
    const split = (r: Ring, cuts: Ring[]): Ring => r.flatMap((a, i) => {
      const b = r[(i + 1) % r.length];
      const ts = cuts.flatMap(g => segIn(g, a, b).flat()).filter(t => t > 0 && t < 1);
      return [a, ...ts.sort((u, v) => u - v).map((t): P2 =>
        [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])];
    });
    // Work in millimetres so the polygon simplifier keeps thin corners.
    const mm = (r: Ring) => r.map(([x, z]): P2 => [1000 * x, 1000 * z]);
    const A = current.map(r => mm(split(r, [path]))), B = [mm(split(path, current))];
    if (!boolean(A, B, 'inter', .00001).length) continue;
    kept = boolean(A, B, 'diff', .00001).map(r => r.map(([x, z]): P2 => [x / 1000, z / 1000]));
    if (!kept.length) break;
  }
  if (!kept) {
    K.block(p, q.x, q.z, q.w, q.l, q.yaw, y, y + height, side, cap, lod);
    return;
  }
  // A taller survey room still supports its old roof and any equipment
  // standing on it. Keep the slab above the full two-metre headroom.
  const roof = lod === 2 && height >= 2.35, top = y + height - (roof ? .12 : 0);
  if (roof) K.block(p, q.x, q.z, q.w, q.l, q.yaw, top, y + height, side, cap, lod);
  for (const rings of groups(kept)) {
    for (const ring of rings) for (let i = 0; i < ring.length; ++i) {
      const [x, z] = ring[i], [u, v] = ring[(i + 1) % ring.length], len = Math.hypot(u - x, v - z);
      if (!len) continue;
      K.slope(p, [[x, y, z], [u, y, v], [u, top, v], [x, top, z]],
        [(z - v) / len, 0, (u - x) / len], side, -1, 'gable');
    }
    if (roof) continue;
    const vertices = rings.flat().map(([x, z]) => [x, top, z]), index = triangulate(rings);
    for (let j = 0; j < index.length; j += 3)
      K.slope(p, [vertices[index[j]], vertices[index[j + 1]], vertices[index[j + 2]]], [0, 1, 0], cap, -1, 'tile');
  }
}
