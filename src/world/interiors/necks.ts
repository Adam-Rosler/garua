// Outlines that are skewed to the grid, and the thickness of the walls, can pinch a room until nobody gets from one of its doors to the next,
// although the plan says that both are in the same room. Here the finished plan is walked with the player's body. Only a room that falls apart
// is changed: a door moves along its wall, or a neighbour gives up a strip as wide as a passage. Every change is read out as a plan of its own
// and kept only if no door, window or room is lost and more of the storey can be walked. All other plans stay exactly as they were.
import { type P2, type Rect, R, bound, grow } from './geo';
import { type Field, type Floor, fieldOf, floorOf } from './field';
import { type Border, type Mosaic, VOID } from './mosaic';
import { isHall, isWet, rtype } from './rooms';
import type { Lay } from './lay';
import type { Door, Layout, Room } from './types';

/** half the gap the body needs in the game (62 cm), and what a repair must leave */ const BODY = .31, EASY = .335;
/** toilets can do with little floor and no window */ const TOILET = /^(wc|halfbath)/;
interface Marks { F: Field; id: Int32Array }
interface Walk { /** piece of the room every door opens into, by door number; −1 = nobody can stand in front of it */ at: Map<number, number>[]; cuts: number; /** sides of doors nobody gets to */ lost: number; /** 'room,piece' that can be reached */ seen: Set<string> }
const core = (r: Room) => r.type === 'stairs' || r.type === 'elevator', solid = (r: Room) => r.type === 'well' || r.type === 'shaft';

/** what a trial does besides moving walls */ interface How { /** walls to build slimmer */ lean?: string[]; /** room that hands a piece over */ moved?: number; /** one more door */ extra?: boolean; /** tenant who gets the floor */ unit?: number }

class Floors {
  constructor(private body = BODY) { }
  private known = new Map<string, number[]>(); private floors = new Map<Room, Floor>(); private marks_ = new Map<Room, Marks>();
  floor(l: Layout, r: Room): Floor { let f = this.floors.get(r); if (!f) this.floors.set(r, f = { bb: r.bb, clear: r.clear, D: l.D.pts }); return f; }
  /** pieces of the room the body can walk around in */
  marks(l: Layout, r: Room): Marks {
    const had = this.marks_.get(r); if (had) return had;
    const F = fieldOf(this.floor(l, r)), { w, h, d2, c } = F, q = (this.body / c) ** 2, id = new Int32Array(w * h), st: number[] = []; let n = 0;
    for (let s = 0; s < id.length; s++) {
      if (id[s] || d2[s] < q) continue; id[s] = ++n; st.push(s);
      while (st.length) { const k = st.pop()!, x = k % w; for (let e = 0; e < 4; e++) { const o = e === 0 ? (x > 0 ? k - 1 : -1) : e === 1 ? (x < w - 1 ? k + 1 : -1) : e === 2 ? k - w : k + w; if (o >= 0 && o < id.length && !id[o] && d2[o] >= q) { id[o] = n; st.push(o); } } }
    }
    const m = { F, id }; this.marks_.set(r, m); return m;
  }
  /** pieces that begin within a step of a spot */
  near(l: Layout, r: Room, [u, v]: P2): Set<number> {
    const { F: { c, w, h }, id } = this.marks(l, r), a = Math.round((u - r.bb.u0) / c), b = Math.round((v - r.bb.v0) / c), k = Math.ceil(.3 / c), o = new Set<number>();
    for (let j = Math.max(0, b - k); j <= Math.min(h - 1, b + k); j++) for (let i = Math.max(0, a - k); i <= Math.min(w - 1, a + k); i++) if (id[j * w + i]) o.add(id[j * w + i]);
    return o;
  }
  /** doors → group of doors that can be walked between */
  groups(l: Layout, r: Room, ds: Door[]): number[] {
    if (ds.length < 2 || core(r)) return ds.map(() => 0);
    if (this.plain(l, r, ds) || this.open(l, r, ds)) return ds.map(() => 0);
    const key = JSON.stringify([r.clear, ds.map(d => [d.ax, d.pos, d.c, d.t, d.a === r.id])]), had = this.known.get(key); if (had) return had;
    const sets = ds.map(d => this.near(l, r, front(d, r.id))), g = ds.map((_, i) => i), top = (i: number): number => g[i] === i ? i : g[i] = top(g[i]);
    for (let i = 0; i < ds.length; i++) for (let j = 0; j < i; j++) if ([...sets[i]].some(x => sets[j].has(x))) g[top(i)] = top(j);
    const out = ds.map((_, i) => sets[i].size ? top(i) : -1 - i); this.known.set(key, out); return out;
  }
  private hull = new Map<P2[], Rect[]>();
  /** most rooms need no closer look: whole rectangles, wide enough and wide open to each other, with all doors in front of them */
  private plain(l: Layout, r: Room, ds: Door[]): boolean {
    const D = l.D.pts, G = .7; let E = this.hull.get(D); if (!E) this.hull.set(D, E = D.map((a, i) => { const b = D[(i + 1) % D.length]; return R(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])); }));
    const cs = r.clear.filter(c => c.u1 - c.u0 >= G && c.v1 - c.v0 >= G && !E.some((e, i) => e.u0 < c.u1 - .01 && e.u1 > c.u0 + .01 && e.v0 < c.v1 - .01 && e.v1 > c.v0 + .01 && crosses(D[i], D[(i + 1) % D.length], c))); if (!cs.length) return false;
    const on = ds.map(d => { const [u, v] = front(d, r.id); return cs.findIndex(c => u > c.u0 + .1 && u < c.u1 - .1 && v > c.v0 + .1 && v < c.v1 - .1); }); if (on.some(i => i < 0)) return false;
    const seen = new Set([on[0]]); for (const i of seen) cs.forEach((c, j) => { if (seen.has(j)) return; const a = cs[i], x = Math.min(a.u1, c.u1) - Math.max(a.u0, c.u0), y = Math.min(a.v1, c.v1) - Math.max(a.v0, c.v0); if (x > -.002 && y >= G || y > -.002 && x >= G) seen.add(j); });
    return on.every(i => seen.has(i));
  }
  /** a coarse look: squares of 70 cm to 1 m that fit side by side from door to door */
  private open(l: Layout, r: Room, ds: Door[]): boolean {
    const A = (r.bb.u1 - r.bb.u0) * (r.bb.v1 - r.bb.v0), c = A < 900 ? .07 : .1, { w, h, I } = floorOf(this.floor(l, r), c), T = new Int32Array((w + 1) * (h + 1)), z = w + 1, k = Math.ceil(.35 / c), full = (2 * k + 1) ** 2;
    for (let j = 0; j < h; j++) for (let i = 0, s = 0; i < w; i++) { s += I[j * w + i]; T[(j + 1) * z + i + 1] = T[j * z + i + 1] + s; }
    const fits = (i: number, j: number) => i >= k && j >= k && i < w - k && j < h - k && T[(j + k + 1) * z + i + k + 1] - T[(j - k) * z + i + k + 1] - T[(j + k + 1) * z + i - k] + T[(j - k) * z + i - k] === full;
    const e = Math.floor(.28 / c), at = ds.map(d => { const [u, v] = front(d, r.id), a = Math.round((u - r.bb.u0) / c), b = Math.round((v - r.bb.v0) / c), o: number[] = []; for (let j = b - e; j <= b + e; j++) for (let i = a - e; i <= a + e; i++) if (fits(i, j)) o.push(j * w + i); return o; }); if (at.some(o => !o.length)) return false;
    const seen = new Uint8Array(w * h), st = [at[0][0]]; seen[st[0]] = 1; while (st.length) { const s = st.pop()!, i = s % w, j = (s / w) | 0; for (const [a, b] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) { const o = b * w + a; if (a >= 0 && a < w && b >= 0 && b < h && !seen[o] && fits(a, b)) { seen[o] = 1; st.push(o); } } }
    return at.every(o => o.some(s => seen[s]));
  }
  walk(l: Layout, from: (r: Room) => boolean): Walk {
    const at = l.rooms.map(() => new Map<number, number>()); let cuts = 0;
    for (const r of l.rooms) { if (solid(r)) continue; const ds = doorsOf(l, r), g = this.groups(l, r, ds); ds.forEach((d, i) => at[r.id].set(d.id, g[i])); cuts += Math.max(0, new Set(g).size - 1); }
    // from the street or the stairs, through every door that can be walked to
    const seen = new Set<string>(), st: [number, number][] = [], go = (r: number, g: number) => { const k = r + ',' + g; if (!seen.has(k)) { seen.add(k); st.push([r, g]); } };
    if (l.level === 0) {
      // Pedestrians cannot use a garage shutter. If there is a street
      // entrance, the garage side also needs an indoor way to that door.
      const doors = l.doors.filter(d => d.win && d.role !== 'balcony');
      const street = doors.some(d => d.role !== 'garage');
      for (const d of doors) {
        if (street && d.role === 'garage') continue;
        const r = Math.max(d.a, d.b);
        go(r, at[r].get(d.id)!);
      }
    } else for (const r of l.rooms) if (from(r)) go(r.id, 0);
    while (st.length) { const [r, g] = st.pop()!; for (const [i, k] of at[r]) { if (k !== g) continue; const d = l.doors[i], o = d.a === r ? d.b : d.a; if (o >= 0 && at[o].has(i)) go(o, at[o].get(i)!); } }
    let lost = 0; at.forEach((m, r) => { for (const g of m.values()) if (!seen.has(r + ',' + g)) lost++; });
    return { at, cuts, lost, seen };
  }
}
/** does the line run through the inside of the rectangle? */
function crosses(a: P2, b: P2, c: Rect) { let t0 = 0, t1 = 1; for (const [o, d, lo, hi] of [[a[0], b[0] - a[0], c.u0 + .01, c.u1 - .01], [a[1], b[1] - a[1], c.v0 + .01, c.v1 - .01]]) { if (Math.abs(d) < 1e-9) { if (o <= lo || o >= hi) return false; continue; } const x = (lo - o) / d, y = (hi - o) / d; t0 = Math.max(t0, Math.min(x, y)); t1 = Math.min(t1, Math.max(x, y)); } return t0 < t1; }
const doorsOf = (l: Layout, r: Room) => r.doors.map(i => l.doors[i]).filter(d => d.role !== 'balcony');
/** where somebody stands who comes in by this door */
const front = (d: Door, room: number): P2 => { const s = d.pos + (d.a === room ? -1 : 1) * (d.t / 2 + .4); return d.ax === 0 ? [s, d.c] : [d.c, s]; };

/** rooms that the doors of the plan lead to from the street or the stairs */
function linked(l: Layout, up: (r: Room) => boolean) {
  const o = new Set<number>(); if (l.level === 0) { for (const d of l.doors) if (d.win && d.role !== 'balcony') o.add(Math.max(d.a, d.b)); } else for (const r of l.rooms) if (up(r)) o.add(r.id);
  for (const r of o) for (const k of l.rooms[r].doors) { const d = l.doors[k], n = d.a === r ? d.b : d.a; if (n >= 0) o.add(n); } return o;
}

export function openNecks(Y: Lay, l: Layout): Layout {
  if (l.kind === 'roof') return l;
  const F = new Floors(), sure = new Floors(EASY - .01), C = Y.L.cores, up = (r: Room) => r.type === 'stairs' && C[r.core]?.c.from < l.level;
  let W = F.walk(l, up); if (!W.cuts) return l;
  let S = Y.last, V = sure.walk(l, up), spare: (() => void) | null = null, budget = 40, looks = 18, maps = new Map<string, ReturnType<typeof ground>>(); const tried = new Set<string>();
  /** reads the plan out; true = it became the plan, otherwise the room that lost too much (−1: none in particular) */
  const keep = (m: Mosaic, doors: Door[], o: How = {}): true | number => {
    budget--; const n = S.trial(m); n.doors = doors; for (const k of o.lean ?? []) n.lean.add(k); const x = n.read(), bad = worse(S, l, n, x, o, S === Y.last ? .4 : .75); if (bad !== null) return bad;
    const w = F.walk(x, up); if (w.lost > W.lost || w.cuts > W.cuts || w.lost === W.lost && (w.cuts === W.cuts || o.moved !== undefined && S === Y.last || o.extra)) return -1;
    // every room somebody could get into stays open, on the plan as well as for the body; a door that is gone does not count as one that can be reached
    const open = (q: Walk) => new Set([...q.seen].map(k => +k.split(',')[0])), was = open(W), now = open(w), doors1 = linked(x, up); for (const r of was) if (!now.has(r)) return -1; for (const r of linked(l, up)) if (!doors1.has(r)) return -1;
    // a piece changes hands to open a room, or to tidy up what another repair of this storey has left over
    if (o.moved !== undefined && now.size <= was.size && S === Y.last) return -1;
    // what fits by a hair is kept for the case that nothing better turns up
    const v = sure.walk(x, up), take = () => { S = n; l = x; W = w; V = v; maps.clear(); }; if (v.lost > V.lost || v.lost === V.lost && v.cuts >= V.cuts) { spare ??= take; return -1; }
    take(); return true;
  };
  const inner = () => l.doors.filter(d => !d.win).map(d => ({ ...d, a: S.ids[d.a], b: S.ids[d.b] }));
  /** one more door into the part nobody gets to, from a room next to it or through what a third one can spare */
  const way = (r: Room): boolean => {
    const cut = new Set<number>(), open = (q: Room) => new Set([...W.at[q.id].values()].filter(k => W.seen.has(q.id + ',' + k)));
    const todo = [r.id]; for (const z of todo) for (const [i, k] of W.at[z]) if (!W.seen.has(z + ',' + k)) { cut.add(z); const d = l.doors[i], o = d.a === z ? d.b : d.a; if (o >= 0 && !cut.has(o) && !todo.includes(o)) todo.push(o); }
    const pairs: { z: Room; q: Room; s: number }[] = []; for (const z of cut) for (const q of l.rooms) { const Z = l.rooms[z]; if (q === Z || core(q) || solid(q) || core(Z) || solid(Z) || q.unit !== Z.unit || isWet(q.type) || isWet(Z.type) && open(Z).size || !open(q).size || l.doors.some(d => !d.win && (d.a === z && d.b === q.id || d.b === z && d.a === q.id))) continue; pairs.push({ z: Z, q, s: rtype(q.type).pass + (isWet(Z.type) ? 60 : rtype(Z.type).pass) }); }
    pairs.sort((a, b) => a.s - b.s || a.z.id - b.z.id || a.q.id - b.q.id);
    const into = (x: Layout, z: Room, q: Room) => { const good = new Set<number>(); for (const [i, k] of W.at[q.id]) if (W.seen.has(q.id + ',' + k)) { const d = l.doors[i]; for (const p of F.near(x, x.rooms[q.id], front(d, q.id))) good.add(p); } const bad = new Set<number>(); for (const [i, k] of W.at[z.id]) if (!W.seen.has(z.id + ',' + k)) for (const p of F.near(x, x.rooms[z.id], front(l.doors[i], z.id))) bad.add(p);
      return shift(F, x, x.rooms[z.id], { id: -1, wall: -1, ax: 0, pos: (z.bb.u0 + z.bb.u1) / 2, c: (z.bb.v0 + z.bb.v1) / 2, w: .82, h: 2.06, t: .11, kind: isHall(z.type) || isHall(q.type) || !/^(bedroom|master|kids)$/.test(z.type + '|' + q.type) ? 'swing' : 'open', a: z.id, b: q.id, hinge: -1, into: -1, role: isWet(z.type) ? 'wet' : 'inner', open: 0 }, null, bad.size ? bad : null, good); };
    const add = (d: Door) => ({ ...d, a: S.ids[d.a], b: S.ids[d.b] });
    for (const { z, q } of pairs) { if (budget <= 0) return false; const d = into(l, z, q); if (d && keep(S.M.clone(), [...inner(), add(d)], { extra: true }) === true) return true; }
    for (const { z, q } of pairs.slice(0, 8)) for (const half of [.47, .42]) {
      const ds = doorsOf(l, q).filter(d => W.seen.has(q.id + ',' + W.at[q.id].get(d.id))), ban = new Set([S.ids[z.id]]), off: Door[] = []; let any = false;
      for (let k = 0; k < 3; k++) { if (budget <= 0 || looks-- <= 0) return false; const strip = lane(S, F, l, q, ds, z, half, ban, off, maps); if (!strip) break; any = true;
        const m = S.M.clone(), id = S.ids[q.id]; for (const s of strip) m.paint(s, id, o => o === VOID || o !== id && gives(S, q.id, o, ban)); const doors = refit(S.trial(m), inner()); if (!Array.isArray(doors)) { if (!doors || off.some(d => d.id === doors.id)) break; off.push(doors); continue; }
        budget--; const n = S.trial(m); n.doors = doors; const x = n.read(); if (x.rooms.length !== l.rooms.length) break; const d = into(x, z, q); if (d && keep(m, [...doors, add(d)], { extra: true, unit: q.unit }) === true) return true; break; }
      if (!any) break; }
    return false;
  };
  const fix = (r: Room): boolean => { if (!W.lost) looks = Math.min(looks, 8);
    const ds = doorsOf(l, r), g = ds.map(d => W.at[r.id].get(d.id)!), size = new Map<number, number>(); for (const k of g) size.set(k, (size.get(k) ?? 0) + 1);
    const parts = [...size].sort((a, b) => a[1] - b[1] || a[0] - b[0]).map(e => e[0]);
    // a door on the wrong side of the neck moves along the wall between the same two rooms
    for (const p of parts) { const mine = ds.filter((_, i) => g[i] === p); if (mine.length !== 1 || budget <= 0) continue; const to = shift(F, l, r, mine[0], ds.filter((_, i) => g[i] !== p && g[i] >= 0)); if (!to) continue; const all = inner(), i = l.doors.filter(d => !d.win).indexOf(mine[0]); if (i < 0) continue; all[i] = { ...to, a: S.ids[to.a], b: S.ids[to.b] }; if (keep(S.M.clone(), all) === true) return true; }
    // the wall beside a staircase, a shaft or the neighbours is built slimmer
    const id = S.ids[r.id], lean = [...S.M.neighbours(id).keys()].filter(o => o >= 0 && S.thick(id, o) > .121 && !S.glass.has(S.key(id, o)) && !S.low.has(S.key(id, o))).map(o => S.key(id, o));
    if (lean.length && budget > 0 && keep(S.M.clone(), inner(), { lean }) === true) return true;
    // otherwise the neck becomes a passage
    for (const p of parts.length === 2 ? parts.slice(0, 1) : parts) for (const half of [.47, .42, .395]) { const ban = new Set<number>(), off: Door[] = []; for (let k = 0; k < 5 && budget > 0 && looks-- > 0; k++) {
      const strip = lane(S, F, l, r, ds.filter((_, i) => g[i] === p), ds.filter((_, i) => g[i] !== p), half, ban, off, maps); if (!strip) break;
      const m = S.M.clone(); for (const s of strip) m.paint(s, id, o => o === VOID || o !== id && gives(S, r.id, o, ban));
      const doors = refit(S.trial(m), inner()); if (!Array.isArray(doors)) { if (!doors || off.some(d => d.id === doors.id)) break; off.push(doors); continue; }
      const ok = keep(m, doors, { unit: r.unit }); if (ok === true) return true; if (ok < 0 || ban.has(S.ids[ok])) break; ban.add(S.ids[ok]);
    } }
    if (W.lost && way(r)) return true;
    // or the piece that is cut off goes to the room its door leads to, which gets another door if it needs one
    for (const p of parts) { const box = piece(F, l, r, ds.filter((_, i) => g[i] === p)); if (!box) continue;
      const near = new Set<number>(); ds.forEach((d, i) => { const z = d.a === r.id ? d.b : d.a; if (g[i] === p && z >= 0) near.add(S.ids[z]); });
      for (const z of near) { const B = S.rooms[z]; if (budget <= 0 || !gives(S, r.id, z, new Set()) || B.unit !== S.rooms[id].unit || isWet(B.type)) continue;
        const m = S.M.clone(); m.paint(box, z, id); const all: Door[] = [];
        for (const d of l.doors) { if (d.win) continue; const q = { ...d, a: S.ids[d.a], b: S.ids[d.b] }, i = ds.indexOf(d); if (i >= 0 && g[i] === p) { if (q.a === id) q.a = z; else q.b = z; if (q.a === q.b) continue; } all.push(q); }
        const doors = refit(S.trial(m), all); if (Array.isArray(doors) && keep(m, doors, { moved: r.id }) === true) return true; } }
    return false;
  };
  for (let again = true; again && budget > 0;) {
    again = false;
    for (const r of l.rooms) { if (new Set(W.at[r.id].values()).size < 2) continue; const key = r.id + '/' + W.lost + JSON.stringify([r.clear, [...W.at[r.id].values()]]); if (tried.has(key)) continue; tried.add(key); spare = null; const ok = fix(r); if (!ok && spare) (spare as () => void)(); if (ok || spare) { again = true; break; } }
  }
  return l;
}

/** what a trial may not do. null = fine */
function worse(S: Lay, l: Layout, n: Lay, x: Layout, { moved, extra, unit }: How, share: number): number | null {
  if (x.rooms.length !== l.rooms.length || n.ids.some((id, i) => id !== S.ids[i])) return -1;
  const count = (q: Layout) => { const o = new Map<string, number>(); for (const d of q.doors) { const k = Math.min(d.a, d.b) + ',' + Math.max(d.a, d.b) + (d.win ? 'w' + d.role : ''); o.set(k, (o.get(k) ?? 0) + 1); } return o; };
  const had = count(l), has = count(x);
  if (moved === undefined) { for (const [k, c] of had) if ((has.get(k) ?? 0) !== c) return -1; if (has.size !== had.size + (extra ? 1 : 0)) return -1; }
  else {
    // a piece changes hands: street doors, stairs and lifts keep theirs, and nobody has to go through a bathroom that had its own door
    for (const [k, c] of had) if (k.includes('w') && [...has].filter(e => e[0].endsWith(k.slice(k.indexOf('w')))).length < c) return -1;
    if (x.doors.filter(d => d.win).length !== l.doors.filter(d => d.win).length || x.doors.filter(d => d.role === 'core').length < l.doors.filter(d => d.role === 'core').length || x.doors.filter(d => d.role === 'unit').length !== l.doors.filter(d => d.role === 'unit').length) return -1;
    if (l.rooms.some(r => r.doors.length && !x.rooms[r.id].doors.length || isWet(r.type) && x.rooms[r.id].doors.length > r.doors.length)) return -1;
  }
  for (const a of l.rooms) {
    const b = x.rooms[a.id], T = rtype(a.type), B = S.rooms[S.ids[a.id]];
    if (!TOILET.test(a.type) && (a.wins.length && !b.wins.length || Math.min(1.1, a.wins.reduce((s, w) => s + w.w, 0) * .6) > b.wins.reduce((s, w) => s + w.w, 0))) return a.id;
    if (unit !== undefined && b.area < a.area * .9 && apart(S, unit, a.unit)) return a.id;
    if (b.area < a.area - .02 && b.area < Math.max(Math.min(a.area * .92, T.min! ** 2 * .95), isWet(a.type) ? Math.min(a.area * .8, TOILET.test(a.type) ? 2.2 : 3.2) : a.area * (B.fixed ? .86 : a.id === moved ? share : .62))) return a.id;
    if (b.area < a.area - .01 && n.M.parts(n.ids[a.id]).length > S.M.parts(S.ids[a.id]).length) return a.id;
  }
  return null;
}

/** may this room give up floor for a passage through room r? Another tenant only a little (worse) */
function gives(S: Lay, r: number, o: number, ban: Set<number>) {
  const A = S.rooms[S.ids[r]], B = S.rooms[o]; if (!B || B.dead || B.core >= 0 || ban.has(o) || B.type === 'well' || B.type === 'shaft') return false;
  return true;
}
/** two tenants */
const apart = (S: Lay, a: number, b: number) => a !== b && S.units[a]?.kind !== 'common' && S.units[b]?.kind !== 'common';

/** another place for a door in the wall between the same rooms, where both sides can be walked to */
function shift(F: Floors, l: Layout, r: Room, d: Door, others: Door[] | null, good: Set<number> | null = null, there: Set<number> = new Set()): Door | null {
  if (d.win || d.role === 'core' || others && !others.length) return null; const z = l.rooms[d.a === r.id ? d.b : d.a]; if (!z || core(z)) return null;
  if (others) { good = new Set<number>(); for (const o of others) for (const k of F.near(l, r, front(o, r.id))) good.add(k); }
  if (others) for (const o of doorsOf(l, z)) if (o !== d) for (const k of F.near(l, z, front(o, z.id))) there.add(k);
  let best: Door | null = null, bs = 1e9;
  for (const w of l.walls) {
    if (w.kind === 'low' || !(w.a === d.a && w.b === d.b || w.a === d.b && w.b === d.a)) continue;
    for (const width of [d.w, .82, .72, .66]) {
      if (width > d.w || w.to - w.from < width + .08) continue; const n = Math.max(1, Math.ceil((w.to - w.from - width - .08) / .06));
      for (let i = 0; i <= n; i++) {
        const c = w.from + width / 2 + .04 + (w.to - w.from - width - .08) * i / n, turned = w.a !== d.a;
        const q: Door = { ...d, wall: w.i, ax: w.ax, pos: w.pos, t: w.t, a: w.a, b: w.b, c, w: width, into: turned ? -d.into as 1 | -1 : d.into, hinge: c - w.from < w.to - c ? -1 : 1 };
        const s = Math.hypot(...(front(q, r.id).map((x, k) => x - front(d, r.id)[k]) as P2)) + (d.w - width) * 3; if (s >= bs || l.doors.some(o => o !== d && o.ax === w.ax && Math.abs(o.pos - w.pos) < .3 && Math.abs(o.c - c) < (o.w + width) / 2 + .08)) continue;
        if (!stands(F, l, r, q, good) || !stands(F, l, z, q, there.size ? there : null)) continue;
        best = q; bs = s;
      }
    }
  }
  return best;
}
/** there is room to stand right in front of the door */
function stands(F: Floors, l: Layout, r: Room, d: Door, pieces: Set<number> | null) {
  const { F: { c, w, h }, id } = F.marks(l, r), [u, v] = front(d, r.id), i = Math.round((u - r.bb.u0) / c), j = Math.round((v - r.bb.v0) / c);
  if (i < 0 || j < 0 || i >= w || j >= h) return false; const k = id[j * w + i]; return k > 0 && (!pieces || pieces.has(k));
}

/** what lies around a room: where a strip may run and what it costs */
function ground(S: Lay, F: Floors, l: Layout, r: Room, to: Room | null, ban: Set<number>, off: Door[]) {
  const M = S.M, id = S.ids[r.id], D = l.D.pts, goal = to ? S.ids[to.id] : null, box = grow(to ? bound([r.bb, to.bb]) : r.bb, to ? .5 : 1.4), P = fieldOf({ bb: box, D, clear: [box] }), n = Math.max(1, Math.round(.07 / P.c)), c = P.c * n, w = Math.ceil(P.w / n), h = Math.ceil(P.h / n); if (w * h > 160000) return null;
  const { F: X, id: mark } = F.marks(l, r), free = new Uint8Array(w * h), sum = [0, 1, 2].map(() => new Float32Array((w + 1) * (h + 1)));
  const col = Array.from({ length: w }, (_, i) => last(M.us, box.u0 + i * c)), row = Array.from({ length: h }, (_, j) => last(M.vs, box.v0 + j * c));
  // floor in front of the stairs, the lifts and the street doors, and corners with a purpose, stay with their room
  const own: { r: Rect; id: number }[] = []; for (const d of l.doors) if (d.role === 'core' || d.win) for (const s of [d.a, d.b]) if (s >= 0 && s !== r.id && !core(l.rooms[s])) { const k = s === d.a ? -1 : 1, a = d.pos, b = d.pos + k * 1.15, e = d.w / 2 + .1; own.push({ id: S.ids[s], r: d.ax === 0 ? R(Math.min(a, b), d.c - e, Math.max(a, b), d.c + e) : R(d.c - e, Math.min(a, b), d.c + e, Math.max(a, b)) }); }
  for (const d of off) for (const k of [-1, 1]) { const a = d.pos, b = d.pos + k * .9, e = d.w / 2 + .12; own.push({ id: k < 0 ? d.a : d.b, r: d.ax === 0 ? R(Math.min(a, b), d.c - e, Math.max(a, b), d.c + e) : R(d.c - e, Math.min(a, b), d.c + e, Math.max(a, b)) }); }
  for (const q of l.rooms) if (q.id !== r.id && q.wins.length < 3 && !TOILET.test(q.type)) for (const b of q.wins) if (b.kind !== 'door') { const e = b.w / 2, [x, z] = b.mid, [a, y] = b.n; own.push({ id: S.ids[q.id], r: b.side < 2 ? R(Math.min(x, x + a * .6), z - e, Math.max(x, x + a * .6), z + e) : R(x - e, Math.min(z, z + y * .6), x + e, Math.max(z, z + y * .6)) }); }
  for (const q of l.rooms) if (q.id !== r.id) for (const z of q.zones) own.push({ id: S.ids[q.id], r: z.r });
  const price = new Map<number, number>(); const cost = (o: number) => { let p = price.get(o); if (p === undefined) { const B = S.rooms[o]; p = !gives(S, r.id, o, ban) ? -1 : (isWet(B.type) ? 9 : isHall(B.type) ? 6 : 4) + (apart(S, B.unit, S.rooms[id].unit) ? 14 : B.unit !== S.rooms[id].unit ? 5 : 0) + (B.fixed ? 5 : 0); price.set(o, p); } return p; };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i, u = box.u0 + i * c, v = box.v0 + j * c, o = col[i] < 0 || row[j] < 0 ? VOID : M.id[row[j] * M.nu + col[i]], inside = P.d2[j * n * P.w + i * n] > 0;
    let stop = 0, pay = 0; if (inside && o !== id) { if (o === VOID) pay = 3; else if (o !== goal) { const p = cost(o); if (p < 0 || own.some(q => q.id === o && u > q.r.u0 && u < q.r.u1 && v > q.r.v0 && v < q.r.v1)) stop = 1; else pay = p; } }
    const s = (j + 1) * (w + 1) + i + 1; for (const [q, x] of [[0, stop], [1, pay], [2, pay && o !== VOID ? 1 : 0]]) sum[q][s] = x + sum[q][s - 1] + sum[q][s - w - 1] - sum[q][s - w - 2];
    const a = Math.round((u - r.bb.u0) / X.c), b = Math.round((v - r.bb.v0) / X.c); if (a >= 0 && b >= 0 && a < X.w && b < X.h && X.d2[b * X.w + a] >= (EASY / X.c) ** 2) free[k] = 1;
  }
  return { M, goal, box, P, n, c, w, h, X, mark, free, sum, col, row };
}
/** the cheapest way from some doors of a room to the others through what the neighbours can spare, as strips to paint */
function lane(S: Lay, F: Floors, l: Layout, r: Room, from: Door[], to: Door[] | Room, half: number, ban: Set<number>, off: Door[], seen: Map<string, ReturnType<typeof ground>>): Rect[] | null {
  const key = [r.id, Array.isArray(to) ? '' : to.id, ...ban, 'x', ...off.map(d => d.id)].join(); let gr = seen.get(key); if (gr === undefined) seen.set(key, gr = ground(S, F, l, r, Array.isArray(to) ? null : to, ban, off)); if (!gr) return null;
  const { M, goal, box, P, n, c, w, h, X, mark, free, sum, col, row } = gr;
  const k0 = Math.floor(half / c), box2 = (q: number, i: number, j: number, e = k0) => { const i0 = Math.max(0, i - e), i1 = Math.min(w, i + e + 1), j0 = Math.max(0, j - e), j1 = Math.min(h, j + e + 1), T = sum[q], z = w + 1; return T[j1 * z + i1] - T[j0 * z + i1] - T[j1 * z + i0] + T[j0 * z + i0]; };
  const wide = k0 + Math.ceil(.15 / c), cells = (2 * k0 + 1) ** 2, full = (2 * wide + 1) ** 2, /** right through the middle of a room is worse than along one of its walls */ mid = (i: number, j: number) => box2(2, i, j, wide) >= full ? 1.7 : 1, wall = (EASY / P.c) ** 2, step = new Float32Array(w * h).fill(-1);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = j * w + i; if (free[k]) step[k] = c; else if (P.d2[j * n * P.w + i * n] >= wall && box2(0, i, j) < .5) step[k] = c * (1.2 + box2(1, i, j) / cells * 2) * mid(i, j); }
  // where the ways begin and end: the piece of the room behind these doors, or the spot in front of a door nobody can stand at
  const ends = (ds: Door[]) => { const o = new Uint8Array(w * h), mine = new Set<number>(); for (const d of ds) { const s = F.near(l, r, front(d, r.id)); for (const x of s) mine.add(x); if (!s.size) { const [u, v] = front(d, r.id), a = Math.round((u - box.u0) / c), b = Math.round((v - box.v0) / c); const e = Math.round(.28 / c); for (let j = b - e; j <= b + e; j++) for (let i = a - e; i <= a + e; i++) if (i >= 0 && j >= 0 && i < w && j < h) o[j * w + i] = 1; } }
    if (mine.size) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { if (step[j * w + i] < 0) continue; const a = Math.round((box.u0 + i * c - r.bb.u0) / X.c), b = Math.round((box.v0 + j * c - r.bb.v0) / X.c); if (a >= 0 && b >= 0 && a < X.w && b < X.h && mine.has(mark[b * X.w + a])) o[j * w + i] = 1; } return o; };
  const next = (z: number) => { const o = new Uint8Array(w * h), g = k0 - 1; for (let j = g; j < h - g; j++) for (let i = g; i < w - g; i++) if (step[j * w + i] >= 0) for (const [a, b] of [[g, 0], [-g, 0], [0, g], [0, -g]]) { const x = col[i + a], y = row[j + b]; if (x >= 0 && y >= 0 && M.id[y * M.nu + x] === z && P.d2[(j + b) * n * P.w + (i + a) * n] > 0) { o[j * w + i] = 1; break; } } return o; };
  const A = ends(from), B = Array.isArray(to) ? ends(to) : next(goal!), N = w * h;
  // is there any way at all?
  { const seen = new Uint8Array(N), st: number[] = []; let ok = false; for (let k = 0; k < N; k++) if (A[k] && step[k] >= 0) { seen[k] = 1; st.push(k); } while (st.length && !ok) { const k = st.pop()!, x = k % w; if (B[k]) ok = true; if (x > 0 && !seen[k - 1] && step[k - 1] >= 0) { seen[k - 1] = 1; st.push(k - 1); } if (x < w - 1 && !seen[k + 1] && step[k + 1] >= 0) { seen[k + 1] = 1; st.push(k + 1); } if (k >= w && !seen[k - w] && step[k - w] >= 0) { seen[k - w] = 1; st.push(k - w); } if (k + w < N && !seen[k + w] && step[k + w] >= 0) { seen[k + w] = 1; st.push(k + w); } } if (!ok) return null; }
  const dist = new Float64Array(N * 4).fill(1e9), prev = new Int32Array(N * 4).fill(-1), Q = new Heap(); let end = -1;
  for (let k = 0; k < N; k++) if (A[k] && step[k] >= 0) { const x = k % w, rim = x === 0 || x === w - 1 || k < w || k + w >= N || !A[k - 1] || !A[k + 1] || !A[k - w] || !A[k + w]; for (let e = 0; e < 4; e++) { dist[k * 4 + e] = 0; if (rim) Q.add(0, k * 4 + e); } }
  for (let s = Q.pop(); s >= 0; s = Q.pop()) {
    const k = s >> 2, e = s & 3, x = k % w; if (Q.was > dist[s] + 1e-6) continue; if (B[k]) { end = s; break; }
    for (let f = 0; f < 4; f++) { if ((f ^ 1) === e && dist[s] > 0) continue; const o = f === 0 ? (x > 0 ? k - 1 : -1) : f === 1 ? (x < w - 1 ? k + 1 : -1) : f === 2 ? k - w : k + w; if (o < 0 || o >= N || step[o] < 0) continue; const g = dist[s] + step[o] + (f === e ? 0 : .8); if (g < dist[o * 4 + f] - 1e-6) { dist[o * 4 + f] = g; prev[o * 4 + f] = s; Q.add(g, o * 4 + f); } }
  }
  if (end < 0) return null;
  const path: number[] = []; for (let s = end; s >= 0; s = prev[s]) if (path[path.length - 1] !== s >> 2) path.push(s >> 2);
  const out: Rect[] = [], tight = (i: number) => i >= 0 && i < path.length && !free[path[i]];
  for (let i = 0; i < path.length;) {
    if (!tight(i) && !tight(i - 1) && !tight(i + 1)) { i++; continue; } let j = i; const d = i + 1 < path.length ? path[i + 1] - path[i] : 0;
    while (j + 1 < path.length && path[j + 1] - path[j] === d && (tight(j) || tight(j + 1) || tight(j + 2))) j++;
    const p = path[i], q = path[j], u0 = box.u0 + Math.min(p % w, q % w) * c, u1 = box.u0 + Math.max(p % w, q % w) * c, v0 = box.v0 + Math.min((p / w) | 0, (q / w) | 0) * c, v1 = box.v0 + Math.max((p / w) | 0, (q / w) | 0) * c;
    out.push(R(u0 - half, v0 - half, u1 + half, v1 + half)); i = Math.max(j, i + 1);
  }
  return out.length ? out : null;
}
/** rectangle that separates the piece of a room behind these doors from the rest, if there is one that fits well */
function piece(F: Floors, l: Layout, r: Room, ds: Door[]): Rect | null {
  const { F: { w, h, c, d2 }, id } = F.marks(l, r), mine = new Set<number>(); for (const d of ds) for (const k of F.near(l, r, front(d, r.id))) mine.add(k); if (!mine.size) return null;
  // every spot belongs to the piece it is closest to
  const to = id.slice(), st: number[] = []; for (let k = 0; k < to.length; k++) if (to[k]) st.push(k);
  for (let i = 0; i < st.length; i++) { const k = st[i], x = k % w; for (const o of [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, k - w, k + w]) if (o >= 0 && o < to.length && !to[o] && d2[o]) { to[o] = to[k]; st.push(o); } }
  const U = [new Int32Array(w + 1), new Int32Array(w + 1)], V = [new Int32Array(h + 1), new Int32Array(h + 1)], b = R(1e9, 1e9, -1e9, -1e9); let n = 0;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const t = to[j * w + i]; if (!t) continue; const m = mine.has(t) ? 1 : 0; U[m][i + 1]++; V[m][j + 1]++; if (m) { n++; b.u0 = Math.min(b.u0, i); b.u1 = Math.max(b.u1, i); b.v0 = Math.min(b.v0, j); b.v1 = Math.max(b.v1, j); } }
  let best: Rect | null = null, bs = 1e9; const { u0, v0 } = r.bb, far = 99, take = (s: number, q: Rect) => { if (s < bs) { bs = s; best = q; } };
  for (const [T, ax] of [[U, 0], [V, 1]] as const) { const L = T[0].length; for (const t of T) for (let i = 1; i < L; i++) t[i] += t[i - 1]; const all = T[0][L - 1]; for (let i = 1; i < L; i++) { const p = (ax ? v0 : u0) + (i - .5) * c, low = T[0][i] + n - T[1][i], high = all - T[0][i] + T[1][i]; take(low, ax ? R(-far, -far, far, p) : R(-far, -far, p, far)); take(high, ax ? R(-far, p, far, far) : R(p, -far, far, far)); } }
  let other = 0; for (let j = b.v0; j <= b.v1; j++) for (let i = b.u0; i <= b.u1; i++) { const t = to[j * w + i]; if (t && !mine.has(t)) other++; } take(other + 1, R(u0 + (b.u0 - 1) * c, v0 + (b.v0 - 1) * c, u0 + (b.u1 + 1) * c, v0 + (b.v1 + 1) * c));
  return bs * c * c < Math.min(.6, n * c * c * .25) ? best : null;
}
const last = (a: number[], x: number) => { if (x < a[0] || x >= a[a.length - 1]) return -1; let lo = 0, hi = a.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (a[m] <= x) lo = m; else hi = m; } return lo; };

/** doors whose wall has moved go along with it. Otherwise the door that finds no place any more */
function refit(n: Lay, doors: Door[]): Door[] | Door | null {
  const out: Door[] = [];
  for (const d of doors) {
    const lift = n.rooms[d.a].core >= 0 || n.rooms[d.b].core >= 0, B: Border[] = n.coreSide(d.b, n.coreSide(d.a, n.borders(d.a, d.b)));
    if (B.some(b => b.ax === d.ax && Math.abs(b.pos - d.pos) < 1e-3 && b.dir > 0 && b.from < d.c - d.w / 2 + .03 && b.to > d.c + d.w / 2 - .03)) { out.push(d); continue; }
    if (lift) return d;
    let best: Door | null = null, bs = 1e9;
    for (const b of B) { const w = Math.min(d.w, b.to - b.from - .1); if (w < .66) continue; const p = b.ax === d.ax ? d.c : d.pos, c = Math.max(b.from + w / 2 + .05, Math.min(b.to - w / 2 - .05, p)), s = (b.ax === d.ax ? Math.hypot(c - d.c, b.pos - d.pos) : Math.hypot(c - d.pos, b.pos - d.c)) + (d.w - w) * 2; if (s >= bs) continue; const low = b.dir > 0;
      bs = s; best = { ...d, ax: b.ax, pos: b.pos, c, w, a: low ? d.a : d.b, b: low ? d.b : d.a, into: low ? d.into : -d.into as 1 | -1 }; }
    if (!best) return d; out.push(best);
  }
  for (let i = 0; i < out.length; i++) for (let j = 0; j < i; j++) { const a = out[i], b = out[j]; if ((a !== doors[i] || b !== doors[j]) && a.ax === b.ax && Math.abs(a.pos - b.pos) < .2 && Math.abs(a.c - b.c) < (a.w + b.w) / 2 + .04) return null; }
  return out;
}

class Heap { private k: number[] = []; private v: number[] = []; was = 0;
  add(k: number, v: number) { const { k: K, v: V } = this; let i = K.length; K.push(k); V.push(v); while (i) { const p = (i - 1) >> 1; if (K[p] <= k) break; K[i] = K[p]; V[i] = V[p]; i = p; } K[i] = k; V[i] = v; }
  pop(): number { const { k: K, v: V } = this; if (!K.length) return -1; const o = V[0]; this.was = K[0]; const k = K.pop()!, v = V.pop()!, n = K.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; i = c; } K[i] = k; V[i] = v; } return o; }
}
