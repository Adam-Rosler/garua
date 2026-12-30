// Geometry of getting into vehicles: which door, where its handle is, where one stands to open it, where the clip of sitting down begins, the way through a bus.
// Everything in the space of the vehicle: x to its left, y up from the ground below it, z forward, yaw 0 = its forward.
import type { Vehicle } from '../core/types';
import { clamp, quat, v3, wrapAngle } from '../core/math';

export type Body = 'car' | 'moto' | 'cycle' | 'deck' | 'boat' | 'heli';
export interface Access {
  seat: number; body: Body; /** side one comes from: 1 left, −1 right */ side: number; /** seated root: half a metre below the hip point */ root: number[]; /** where the seat looks */ yaw: number;
  /** there is a door to open; it slides instead of swinging */ door: boolean; slide: boolean; /** outside handle of the closed door */ handle: number[]; pivot: number[]; axis: number[]; /** signed travel of the open door, rad or m */ open: number;
  /** where one stands to open the door / to pull somebody out / where sitting down begins: x, z, yaw */ stand: number[]; pull: number[]; start: number[]; /** side of the seat from which one sits down: 1 = its left */ from: number;
  /** points between the door and the start when the seat is not at the door (bus, van) */ way: number[][]; /** height of the floor inside where the way ends; 0 = the street */ floor: number; /** seated root above that floor */ rise: number; /** 0..1 how much one has to stoop inside */ stoop: number }

const SEAT = .5;
export const bodyOf = (v: Vehicle): Body => { const t = v.type as string, c = String(v.spec?.cls ?? ''); return c === 'scooter' || c === 'board' ? 'deck' : t === 'moto' || c === 'atv' || c === 'trimoto' ? 'moto' : t === 'bicycle' ? 'cycle' : t === 'boat' ? c === 'jetski' ? 'moto' : 'boat' : t === 'heli' ? 'heli' : 'car'; };
export const dimsOf = (v: Vehicle): number[] => v.spec?.dims ?? [1.8, 1.5, 4.4];
export const seatOf = (v: Vehicle, i: number): { pos: number[]; yaw: number; door: string | null; role: string } => v.spec?.seats?.[i] ?? v.spec?.seats?.[0] ?? { pos: [.37, .56, -.1], yaw: 0, door: 'door_fl', role: 'driver' };
/** vehicle space → world at the last fixed tick (or in the frame being drawn) */
export function toWorld(v: Vehicle, l: ArrayLike<number>, o: number[], drawn = false): number[] { const a: any = v, p = drawn && a.rpos ? a.rpos : v.pos, q = drawn && a.rquat ? a.rquat : v.quat; v3.rot(o, l as any, q as any); o[0] += p[0] as number; o[1] += p[1] as number; o[2] += p[2] as number; return o; }
/** horizontal vehicle space of a world point: x left, z forward */
export function toLocal(v: Vehicle, p: ArrayLike<number>, o: number[]): number[] { const y = quat.yawOf(v.quat as any), dx = p[0] - (v.pos[0] as number), dz = p[2] - (v.pos[2] as number), s = Math.sin(y), c = Math.cos(y); o[0] = c * dx - s * dz; o[1] = s * dx + c * dz; return o; }
/** x, z on the horizontal plane through the vehicle → world */
export function flat(v: Vehicle, x: number, z: number, o: number[]): number[] { const y = quat.yawOf(v.quat as any), s = Math.sin(y), c = Math.cos(y); o[0] = (v.pos[0] as number) + c * x + s * z; o[2] = (v.pos[2] as number) - s * x + c * z; return o; }

const partOf = (v: Vehicle, node: string): { min: number[]; max: number[] } | null => (v as any).model?.mesh?.data?.parts?.find?.((p: any) => p.name === node) ?? null;
/** leaves of a door: a bus door has two */
const leaves = (v: Vehicle, node: string): any[] => (v.spec?.doors ?? []).filter((d: any) => d.node === node || d.node.startsWith(node + '_') && /_\d$/.test(d.node));

/** how one gets to seat i, coming from `at` (vehicle space x, z). S = size of the body */
export function access(v: Vehicle, i: number, S: number, at?: ArrayLike<number>): Access {
  const s = seatOf(v, i), D = dimsOf(v), W = D[0] / 2, body = i && v.spec?.cls === 'trimoto' ? 'car' /* onto the bench */ : bodyOf(v), hip = s.pos, deck = body === 'deck' && hip[1] < .45; const root = [hip[0], deck ? hip[1] : hip[1] - SEAT, hip[2]]; const a: Access = { seat: i, body, side: 1, root, yaw: s.yaw ?? 0, door: false, slide: false, handle: [0, 1, 0], pivot: [0, 0, 0], axis: [0, 1, 0], open: 0, stand: [0, 0, 0], pull: [0, 0, 0], start: [0, 0, 0], from: 1, way: [], floor: 0, rise: root[1], stoop: 0 };
  if (body !== 'car') { // two wheels are mounted from the side of the kickstand; a boat from wherever one stands
    const left = body === 'boat' || body === 'heli' ? (at ? at[0] >= hip[0] : hip[0] >= 0) : true; a.side = a.from = left ? 1 : -1; const x = body === 'moto' ? .5 : body === 'cycle' ? .5 : body === 'deck' ? .34 : .86; a.start = [hip[0] + a.side * Math.max(x * S, body === 'boat' ? W * .3 : 0), hip[2] - .02, -a.side * (body === 'moto' ? .7 : body === 'cycle' ? .52 : body === 'deck' ? .1 : .91)]; if (body === 'heli') a.start[0] = a.side * (W + .35); a.stand = a.start.slice(); a.pull = [hip[0] + a.side * .66, hip[2] + .02, -a.side * 1.5]; return a; }
  const L = s.door ? leaves(v, s.door) : []; let cx = hip[0] >= 0 ? W : -W, cz = hip[2] + .3, z0 = cz - .5, z1 = cz + .5, y0 = .3; if (L.length) { a.door = true; let x0 = 1e9, x1 = -1e9; z0 = 1e9; z1 = -1e9; y0 = 1e9; for (const d of L) { const p = partOf(v, d.node); if (p) { x0 = Math.min(x0, p.min[0]); x1 = Math.max(x1, p.max[0]); z0 = Math.min(z0, p.min[2]); z1 = Math.max(z1, p.max[2]); y0 = Math.min(y0, p.min[1]); } else { x0 = Math.min(x0, d.pivot[0]); x1 = Math.max(x1, d.pivot[0]); z0 = Math.min(z0, d.pivot[2] - 1.08); z1 = Math.max(z1, d.pivot[2]); y0 = Math.min(y0, .3); } } cx = (x0 + x1) / 2; cz = (z0 + z1) / 2; const d = L[0]; a.pivot = d.pivot; a.axis = d.axis; a.open = d.open; a.slide = d.type === 'slide'; }
  const back = L.length > 0 && Math.abs(cx) < W * .75 && cz < -D[2] * .3; /* doors at the back */ const side = a.side = back ? (cx >= 0 ? 1 : -1) : cx >= 0 ? 1 : -1; const out = Math.max(Math.abs(cx), W - .06);
  // front-hinged: the handle is at the rear edge; a sliding door has it in front
  const hinge = a.slide ? -1 : a.pivot[2] >= cz ? 1 : -1, hz = a.slide ? z1 - .1 : hinge > 0 ? z0 + .13 : z1 - .13; a.handle = back ? [cx - Math.sign(cx || 1) * .4, 1.05, z0] : [side * out, clamp(y0 + .66, .78, 1.6), hz];
  a.stand = back ? [cx, -D[2] / 2 - .75, 0] : a.slide ? [side * (out + .46), hz + .12, -side * 1.75] : L.length > 1 ? [side * (out + .55), cz, -side * 1.57] : [side * (out + .43), hz - hinge * .36, -side * (hinge > 0 ? 1.12 : 2.0)];
  // seat right behind its door, or a walk inside?
  const near = !back && Math.sign(hip[0] || side) === side && Math.abs(cx - hip[0]) < 1.05 && Math.abs(cz - hip[2] - .3) < .95 && !(s.yaw && Math.abs(s.yaw) > .5) || !L.length;
  if (near || Math.abs(hip[0]) < .3 && !back && Math.abs(cz - hip[2] - .3) < .95 && D[1] < 1.95) { const x = Math.max(.86 * S, out + .31 - side * hip[0]); a.from = side; a.start = [hip[0] + side * x, hip[2] + .12 * S, -side * .91]; a.pull = [hip[0] + side * Math.max(.8, out + .2 - side * hip[0]), hip[2] + .14, 0]; a.pull[2] = Math.atan2(hip[0] - a.pull[0], hip[2] - a.pull[1]); a.rise = root[1]; return a; }
  // inside: floor, aisle, seat
  const seats: any[] = v.spec?.seats ?? [], bench = seats.filter(q => q.role !== 'stand' && q.role !== 'driver'), fl = Math.max(.12, Math.min(...(bench.length ? bench : [s]).map((q: any) => q.pos[1])) - .47); let ax = 0, best = 1e9; for (let x = -W + .35; x <= W - .35; x += .05) { let n = Math.abs(x) * .05; for (const q of bench) if (Math.abs(q.pos[0] - x) < .43 && !(q.yaw && Math.abs(q.yaw) > .5)) n++; if (n < best) { best = n; ax = x; } }
  const head = D[1] - fl - .16; a.stoop = clamp((1.86 - head) / .55, 0, 1); a.floor = fl; a.rise = root[1] - fl; const inx = back ? cx * .4 : side * (out - .42), zd = back ? -D[2] / 2 + .35 : cz; a.way = [[inx, fl, zd]];
  if (s.yaw && Math.abs(s.yaw) > .5) { a.from = 1; const f = [Math.sin(s.yaw), Math.cos(s.yaw)], l = [Math.cos(s.yaw), -Math.sin(s.yaw)]; a.start = [hip[0] + l[0] * .3 + f[0] * .42, hip[2] + l[1] * .3 + f[1] * .42, s.yaw]; a.way.push([ax, fl, a.start[1]]); }
  else { let from = Math.sign(ax - hip[0]) || -side; const reach = Math.min(.86 * S, Math.max(.42, Math.abs(ax - hip[0]))); if (Math.abs(inx - hip[0]) < 1.1 && Math.abs(zd - hip[2]) < .75) from = Math.sign(inx - hip[0]) || from; a.from = from; a.start = [hip[0] + from * reach, hip[2] + .12 * S, -from * .91]; if (Math.hypot(a.start[0] - inx, a.start[1] - zd) > .7) { a.way.push([ax, fl, zd]); a.way.push([ax, fl, a.start[1] + (zd > a.start[1] ? .3 : -.3)]); } }
  a.pull = a.start.slice(); return a;
}
const R = [0, 0, 0], P0 = [0, 0, 0];
/** point of the door that was at `l` when it was shut, now that it is open by k 0..1 */
export function onDoor(a: Access, l: ArrayLike<number>, k: number, o: number[]): number[] {
  if (a.slide) { const t = a.open * k; for (let i = 0; i < 3; i++) o[i] = l[i] + a.axis[i] * t; o[0] += a.side * .06 * Math.min(1, k * 5); return o; } const g = a.open * k, c = Math.cos(g), s = Math.sin(g), n = a.axis; for (let i = 0; i < 3; i++) P0[i] = l[i] - a.pivot[i]; const d = (n[0] * P0[0] + n[1] * P0[1] + n[2] * P0[2]) * (1 - c); R[0] = n[1] * P0[2] - n[2] * P0[1]; R[1] = n[2] * P0[0] - n[0] * P0[2]; R[2] = n[0] * P0[1] - n[1] * P0[0]; for (let i = 0; i < 3; i++) o[i] = a.pivot[i] + P0[i] * c + R[i] * s + n[i] * d; return o;
}
/** way round the outside of the vehicle (world points), the last one is `to` (vehicle space x, z) */
export function around(v: Vehicle, from: ArrayLike<number>, to: ArrayLike<number>, clear?: (p: number[], q: number[]) => boolean): number[][] {
  const d = dimsOf(v), hx = d[0] / 2 + .5, hz = d[2] / 2 + .5, a = toLocal(v, from, [0, 0]), b = [to[0], to[1]], cs = [[hx, hz], [-hx, hz], [-hx, -hz], [hx, -hz]];
  /* standing right against it, or a target close to a slim bike: the box gives way on that face */ let ix = d[0] / 2 + .2, iz = d[2] / 2 + .2; for (const p of [a, b]) { const ox = Math.abs(p[0]), oz = Math.abs(p[1]); if (ox < ix && oz < iz) { if (ix - ox < iz - oz) ix = Math.max(.02, ox - .03); else iz = Math.max(.02, oz - .03); } }
  const hits = (p: number[], q: number[]) => { let t0 = 0, t1 = 1; for (let k = 0; k < 2; k++) { const h = k ? iz : ix, u = q[k] - p[k]; if (Math.abs(u) < 1e-6) { if (Math.abs(p[k]) > h) return false; continue; } let x = (-h - p[k]) / u, y = (h - p[k]) / u; if (x > y) { const z = x; x = y; y = z; } t0 = Math.max(t0, x); t1 = Math.min(t1, y); if (t0 >= t1) return false; } return t1 - t0 > .02; }, L = (p: number[], q: number[]) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  // A fence, workbench or second car can block the nearest corner. Search
  // both ways around the body, including a longer three-corner approach.
  const nodes = [a, b, ...cs], points = nodes.map(p => flat(v, p[0], p[1], [0, v.pos[1] as number, 0]));
  const dist = nodes.map(() => Infinity), prev = nodes.map(() => -1);
  dist[0] = 0;
  let visited = 0;
  for (;;) {
    let i = -1;
    for (let k = 0; k < nodes.length; k++) if (!(visited & (1 << k)) && dist[k] < (i < 0 ? Infinity : dist[i])) i = k;
    if (i < 0 || i === 1) break;
    visited |= 1 << i;
    for (let j = 1; j < nodes.length; j++) {
      if (visited & (1 << j) || hits(nodes[i], nodes[j])) continue;
      const d = dist[i] + L(nodes[i], nodes[j]);
      if (d >= dist[j]) continue;
      // Keep a best effort route when every approach is obstructed. A
      // movable object can clear by the time the walker gets there.
      const cost = d + (clear && !clear(points[i], points[j]) ? 1e4 : 0);
      if (cost < dist[j]) { dist[j] = cost; prev[j] = i; }
    }
  }
  const way: number[][] = [];
  for (let i = 1; i > 0; i = prev[i]) way.push(points[i]);
  return way.reverse();
}
export const relYaw = (v: Vehicle, y: number) => wrapAngle(y - quat.yawOf(v.quat as any));
