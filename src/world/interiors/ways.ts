// Can the player's body still walk between the doors of a furnished room? Fit.walk is a quick test with a slimmer figure
// (a passage counts from about 36 cm), good for arranging things but not proof that anybody gets through.
import type { Fit, Ob } from './place'; import type { RoomG } from './roomgeo';
import type { Item } from './items'; import { isLoose } from './items'; import { info } from './lib'; import { fieldOf } from './field';
/** the player's capsule: src/player/player.ts */ export const BODY = .28;

/** chairs, stools and other light things are pushed aside */
export const pushed = (it: Pick<Item, 'm' | 'k' | 's' | 'fix'>) => { const I = info(it.m); return !!I && isLoose(it as Item, I.mass, I.anchored); };
/** in the way of somebody standing: not on a wall shelf above, not low enough to step on */
const stands = (o: Ob) => !o.k && o.y < 1.6 && o.y + o.h > .3;

/** outline on the floor; r rounds it (a pot: just a radius) */ interface Foot { u: number; v: number; hw: number; hd: number; yaw: number; r?: number }

export class Ways {
  private w: number; private h: number; private c: number; private near: number[][]; private free: Uint8Array; private G: Uint8Array; private gap: number; private done = 0; private hung = 0;
  /** ways of the empty room, by number of the door */ private all: Set<string>;
  /** exact: fine cells and just the gap the body needs in the game (63 cm, tried with the real physics), to decide whether a room is blocked at all; otherwise coarse with a little to spare, to arrange things by */
  constructor(private f: Fit, exact = false, /** the comfortable way of a home: 90 cm beside furniture */ roomy = false) {
    const F = fieldOf(f.g), { u0, v0 } = f.g.bb, n = exact ? 1 : 2, c = this.c = F.c * n, w = this.w = Math.ceil(F.w / n), h = this.h = Math.ceil(F.h / n);
    this.gap = exact ? .33 : .34;
    /** cells at least r from the walls */ const off = (r: number) => { const G = new Uint8Array(w * h), q = (r / F.c) ** 2; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (F.d2[j * n * F.w + i * n] >= q) G[j * w + i] = 1; return G; };
    const R = Math.ceil(.3 / c); this.near = f.doorPts.map(([u, v]) => { const a = Math.round((u - u0) / c), b = Math.round((v - v0) / c), S: number[] = []; for (let j = Math.max(0, b - R); j <= Math.min(h - 1, b + R); j++) for (let i = Math.max(0, a - R); i <= Math.min(w - 1, a + R); i++) S.push(j * w + i); return S; });
    // Which ways there are is judged generously at the walls, the room to pass as strictly as the empty room allows.
    this.free = off(BODY - .02); this.all = this.joined(this.free);
    if (this.all.size) for (const r of [...(roomy ? [.38, .36, .34, .32] : []), .3, .29, .28, .27, .26, .25]) { const E = off(r + F.c / 2); if (this.joined(E).size >= this.all.size) { this.free = E; if (roomy) this.gap = .9 - r; break; } }
    this.G = this.free.slice();
  }
  /** what the game's physics put there: the boxes of a built-in piece, the pot of a plant without its leaves (things.ts, runtime.ts bodies) */
  private bodies(o: Ob): Foot[] {
    const at = (y: number, h: number) => y - h < 1.6 && y + h > .3;
    const job = o.id.startsWith('own:') ? this.f.jobs.find(j => j.q === o) : null; if (job?.sol) return this.f.solids.slice(job.sol[0], job.sol[1]).filter(s => at(s.c[1], s.h[1])).map(s => ({ u: s.c[0], v: s.c[2], hw: s.h[0], hd: s.h[2], yaw: s.yaw }));
    const C = o.it >= 0 ? info(o.id)?.col : null, P: any[] = C?.parts ?? (C ? [C] : []); if (!P.length || P.some(p => p.type !== 'box' && (p.type !== 'cyl' || p.axis !== 'y'))) return [o];
    return P.filter(p => at(o.y + p.c[1] * o.sc, (p.type === 'box' ? p.h[1] : p.hh) * o.sc)).map(p => { const [u, v] = this.f.at(o, p.c[0] * o.sc - o.ox, p.c[2] * o.sc - o.oz); return p.type === 'box' ? { u, v, hw: p.h[0] * o.sc, hd: p.h[2] * o.sc, yaw: o.yaw } : { u, v, hw: 0, hd: 0, yaw: 0, r: p.r * o.sc }; });
  }
  private mark(G: Uint8Array, o: Ob) { for (const b of this.bodies(o)) this.spread(G, b); }
  private spread(G: Uint8Array, o: Foot) { const FREE = this.gap + (o.r ?? 0);
    const { c, w, h } = this, { u0, v0 } = this.f.g.bb, r = Math.hypot(o.hw, o.hd) + FREE, C = Math.cos(o.yaw), S = Math.sin(o.yaw);
    for (let j = Math.max(0, Math.floor((o.v - r - v0) / c)); j <= Math.min(h - 1, (o.v + r - v0) / c); j++) for (let i = Math.max(0, Math.floor((o.u - r - u0) / c)); i <= Math.min(w - 1, (o.u + r - u0) / c); i++) {
      const x = u0 + i * c - o.u, z = v0 + j * c - o.v, a = Math.abs(x * C - z * S) - o.hw, b = Math.abs(x * S + z * C) - o.hd;
      if (a < FREE && b < FREE && (a <= 0 || b <= 0 || a * a + b * b < FREE * FREE)) G[j * w + i] = 0;
    }
  }
  /** pairs of doors with a way between them */
  private joined(G: Uint8Array): Set<string> {
    const { w, near } = this, id = new Int32Array(G.length), st: number[] = []; let n = 0; const out = new Set<string>();
    const D = near.map(S => { const q = new Set<number>(); for (const s of S) { if (!G[s]) continue; if (!id[s]) { id[s] = ++n; st.push(s); while (st.length) { const k = st.pop()!, x = k % w; if (x > 0 && G[k - 1] && !id[k - 1]) { id[k - 1] = n; st.push(k - 1); } if (x < w - 1 && G[k + 1] && !id[k + 1]) { id[k + 1] = n; st.push(k + 1); } if (k >= w && G[k - w] && !id[k - w]) { id[k - w] = n; st.push(k - w); } if (k + w < G.length && G[k + w] && !id[k + w]) { id[k + w] = n; st.push(k + w); } } } q.add(id[s]); } return q; });
    D.forEach((A, i) => { for (let j = i + 1; j < D.length; j++) for (const q of A) if (D[j].has(q)) { out.add(i + '-' + j); break; } }); return out;
  }
  private solid(o: Ob) { const it = o.it >= 0 ? this.f.items[o.it] : null; return stands(o) && !(it && pushed(it)); }
  /** raster with everything that stands there now; `but` is being moved */
  private now(but: Ob | null): Uint8Array {
    if (but) { const G = this.free.slice(); for (const o of this.f.obs) if (o !== but && this.solid(o)) this.mark(G, o); for (const o of this.f.deep) this.mark(G, o); return G; }
    for (; this.done < this.f.obs.length; this.done++) { const o = this.f.obs[this.done]; if (this.solid(o)) this.mark(this.G, o); }
    for (; this.hung < this.f.deep.length; this.hung++) this.mark(this.G, this.f.deep[this.hung]); return this.G.slice();
  }
  /** something was turned or taken away */ again() { this.G = this.free.slice(); this.done = this.hung = 0; this.last = null; }
  private last: { n: number; S: Set<string> } | null = null;
  /** would all doors that are joined now still be joined with these things as well? */
  keeps(extra: Ob[], but: Ob | null = null): boolean {
    if (this.near.length < 2) return true; const E = extra.filter(stands); if (!E.length) return true;
    const G = this.now(but); let S = !but && this.last?.n === this.f.obs.length + this.f.deep.length ? this.last.S : null; if (!S) { S = this.joined(G); if (!but) this.last = { n: this.f.obs.length + this.f.deep.length, S }; }
    if (!S.size) return true; for (const o of E) this.mark(G, o); const N = this.joined(G); for (const p of S) if (!N.has(p)) return false; return true;
  }
  /** number of ways between doors that the furniture has cut */
  cut(): number { if (this.near.length < 2 || !this.all.size) return 0; this.again(); const S = this.joined(this.now(null)); let n = 0; for (const p of this.all) if (!S.has(p)) n++; return n; }
}

/** A room that had to be furnished again keeps the numbers of its things: saved games remember by number what is broken. `was` are the items of
 *  the first attempt; what no longer stands in its place leaves an empty number (off 1), what is new or elsewhere comes after them */
export function keepNumbers(f: Fit, was: Item[]): void {
  const at = new Map<number, number>(), key = (i: Item) => i.m + i.k, free = new Map<string, number[]>(); was.forEach((i, n) => { const k = key(i), L = free.get(k); if (L) L.push(n); else free.set(k, [n]); });
  const out: Item[] = was.map(i => ({ m: i.m, p: i.p, yaw: i.yaw, k: 'f', room: i.room, hw: .01, hd: .01, h: .01, off: 1 })), more: Item[] = [];
  f.items.forEach((it, j) => { const L = free.get(key(it)) ?? [], q = L.findIndex(n => { const o = was[n]; return Math.hypot(o.p[0] - it.p[0], o.p[1] - it.p[1], o.p[2] - it.p[2]) < .02; }); if (q < 0) { at.set(j, was.length + more.length); more.push(it); } else { at.set(j, L[q]); out[L[q]] = it; L.splice(q, 1); } });
  for (const S of [f.lamps, f.acts, f.spots]) for (const q of S) if (q.item !== undefined) q.item = at.get(q.item) ?? q.item;
  for (const b of f.boxes) if (b.tag >= 0) b.tag = at.get(b.tag) ?? b.tag; for (const o of f.obs) if (o.it >= 0) o.it = at.get(o.it) ?? o.it;
  f.items.splice(0, f.items.length, ...out, ...more);
}
