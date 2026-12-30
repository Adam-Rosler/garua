import { sureWorker } from '../../core/again';
import { publicAliases } from '../../collection/site';
/** Main-thread side of the map: tile cache, names and places, search, routes. All heavy work happens in worker.ts. */
import { assetURL } from '../../core/gbin';
import { addressLayer } from '../../core/addressLayer';
import { streetKey, type DoorRecord } from '../../core/addressforall';
import { numberMatches, warmNumbers } from './doorOverlay';
import { fold } from '../core/lang';
import { SIGHTS, catOf } from '../content/cats';
export interface Poi { id: string; cat: string; name: string; aliases?: string[]; verified?: boolean; markerRadius?: number; ring?: [number, number][]; x: number; z: number; lm?: string | 1; b?: string; fl?: number }
export interface Zone { id: string; name: string; district: string; polys: number[][][]; label: [number, number]; area: number }
export type Turn = 'l' | 'r' | 'sl' | 'sr' | 'u' | 's';
export interface Step { i: number; s: number; turn: Turn; name: string }
export interface Route { pts: Float32Array; cum: Float32Array; len: number; time: number; steps: Step[]; goal: [number, number]; walk: boolean }
/** centre, css px per metre, rotation (radians, applied to the sheet), size and pivot in css px */
export interface View { x: number; z: number; ppm: number; rot: number; w: number; h: number; ox: number; oy: number }
export interface BldInfo extends DoorRecord { id: string; use: string; fl: number; h: number; name?: string; street?: string; num?: number | string; shops?: { cat: string; name: string; floor: number; open: [number, number]; closed?: string; gen?: number }[] }
export interface Near { street: string; d: number; bld: { h: number; area: number; ring: number[]; rec?: BldInfo | null } | null; area: { k: string; n: string } | null; sea: boolean }
export interface Hit { kind: 'street' | 'poi' | 'zone' | 'area' | 'address'; name: string; sub: string; x: number; z: number; cat: string; id: string }
const T = 512, AP = 2, KEEP = 84;
interface Tile { bmp: ImageBitmap | null; used: number; k: number }
const ABBR: [RegExp, string][] = [[/\bgral\.?(?=\s)/g, 'general'], [/^av\.?\s/, 'avenida '], [/^(ca|c|cl)\.?\s/, 'calle '], [/^jr\.?\s/, 'jiron '], [/^(psje|pje|pj)\.?\s/, 'pasaje '], [/^(mal)\.?\s/, 'malecon '], [/^(ov)\.?\s/, 'ovalo '], [/^(pque|pq)\.?\s/, 'parque ']];
/** street names the way a map prints them */
export const shortName = (n: string) => n.replace(/^Avenida /, 'Av. ').replace(/^Calle /, '').replace(/^Jirón /, 'Jr. ').replace(/^Pasaje /, 'Psje. ').replace(/^Prolongación /, 'Prol. ');
export const weight = (p: Poi) => (p.lm ? 9 : 0) + catOf(p.cat)[4];
export class Carto {
  ready = false; failed = ''; box: number[] = [-3600, -2600, 3640, 2680]; names: string[] = []; streetAliases: Record<string, string[]> = {}; labels: [number, number, number, number, number][] = []; zones: Zone[] = []; pois: Poi[] = []; district: number[][][] = []; soundings: [number, number, number][] = []; areas: { k: string; n: string; b: number[] }[] = []; /** places that count as discoveries: named sights inside Miraflores, once per name and neighbourhood */ sights: Poi[] = [];
  private streetSearchPins: [number, number, number][] = [];
  private w: Worker | null = null; private tiles = new Map<string, Tile>(); private n = 0; private seq = 0; private wait = new Map<number, (r: any) => void>(); private subs: (() => void)[] = []; private idx: { f: string; w: string[]; h: Hit; b: number }[] | null = null; private fresh = 0; /** a tile arrived since the last look */ dirty = 0;
  constructor() { try { this.w = sureWorker(() => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'ui-map' })); } catch (e: any) { this.failed = String(e?.message ?? e); return; } const abs = (p: string) => new URL(assetURL(p), location.href).href; this.w.onmessage = e => this.got(e.data); this.w.onerror = e => { this.failed = e.message || 'worker'; console.warn('[ui] map worker', e.message); }; this.w.postMessage({ t: 'init', map: abs('data/map.json'), relief: abs('data/ui/relief.webp'), sea: abs('data/ui/sea.json'), bldg: abs('data/bldg/__TILE__.json') }); }
  onReady(f: () => void) { if (this.ready) f(); else this.subs.push(f); }
  private got(m: any) {
    if (m.t === 'tile') { const t = this.tiles.get(m.key); if (t) { t.bmp = m.bmp; this.dirty++; } else m.bmp.close(); }
    else if (m.t === 'late') { const t = this.tiles.get(m.key); if (t && !t.bmp) this.tiles.delete(m.key); }
    else if (m.t === 'route' || m.t === 'near') { const f = this.wait.get(m.id); this.wait.delete(m.id); f?.(m.r); }
    else if (m.t === 'ready') { Object.assign(this, { box: m.box, names: m.names, streetAliases: m.streetAliases ?? {}, streetSearchPins: m.streetSearchPins ?? [], labels: m.labels, zones: m.zones, pois: m.pois, district: m.district, soundings: m.soundings, areas: m.areas }); this.findSights(); this.ready = true; for (const f of this.subs.splice(0)) f(); this.base('sea'); }
    else if (m.t === 'fail') { console.warn('[ui] map', m.err); if (!this.ready) this.failed = m.err; }
  }
  /** the whole sheet at the coarsest scale stays loaded: there is always something to show while finer tiles are drawn */
  private base(style: string) { for (let x = -2; x <= 1; x++) for (let z = -2; z <= 1; z++) this.get(-2, x, z, style); }
  private get(k: number, x: number, z: number, style: string): Tile { const key = `${style}/${k}/${x}/${z}`; let t = this.tiles.get(key); if (!t) { t = { bmp: null, used: this.n, k }; this.tiles.set(key, t); this.w?.postMessage({ t: 'tile', key, k, x, z, style }); } t.used = this.n; return t; }
  /** draws the sheet; the context is in css px, `dpr` = device px per css px. Returns true when every tile was there */
  draw(g: CanvasRenderingContext2D, v: View, dpr: number, style = 'sea', bias = .3): boolean {
    this.n++; const { k, S, list } = this.sheet(v, dpr, bias), a = AP / 2 ** k; let all = true;
    g.save(); g.translate(v.ox, v.oy); g.rotate(v.rot); g.scale(v.ppm, v.ppm); g.translate(-v.x, -v.z); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'medium';
    for (const [i, j] of list) { const t = this.get(k, i, j, style); if (t.bmp) { g.drawImage(t.bmp, i * S - a, j * S - a, S + 2 * a, S + 2 * a); continue; } all = false; let some = false; for (let q = k - 1; q >= -2; q--) { const f = 2 ** (k - q), pi = Math.floor(i / f), pj = Math.floor(j / f), p = this.tiles.get(`${style}/${q}/${pi}/${pj}`); if (!p?.bmp) continue; p.used = this.n; const w = T / f; g.drawImage(p.bmp, AP + (i - pi * f) * w, AP + (j - pj * f) * w, w, w, i * S, j * S, S, S); some = true; break; } if (!some && k > -2) { const f = 2 ** (k + 2); this.get(-2, Math.floor(i / f), Math.floor(j / f), style); } }
    g.restore(); if (this.tiles.size > KEEP + 40) this.trim(KEEP); return all;
  }
  /** the tiles a view needs: scale, side in metres, positions, the centre last (the worker serves the newest request first) */
  private sheet(v: View, dpr: number, bias: number) {
    const k = Math.max(-2, Math.min(3, Math.ceil(Math.log2(v.ppm * dpr) - bias))), S = T / 2 ** k, co = Math.cos(-v.rot), si = Math.sin(-v.rot); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [px, py] of [[0, 0], [v.w, 0], [0, v.h], [v.w, v.h]]) { const dx = (px - v.ox) / v.ppm, dy = (py - v.oy) / v.ppm, X = v.x + dx * co - dy * si, Z = v.z + dx * si + dy * co; x0 = Math.min(x0, X); x1 = Math.max(x1, X); z0 = Math.min(z0, Z); z1 = Math.max(z1, Z); }
    const list: [number, number, number][] = []; for (let i = Math.floor(x0 / S); i <= Math.floor(x1 / S); i++) for (let j = Math.floor(z0 / S); j <= Math.floor(z1 / S); j++) { if (v.rot && !this.touches(v, i * S, j * S, S)) continue; list.push([i, j, Math.hypot((i + .5) * S - v.x, (j + .5) * S - v.z)]); }
    list.sort((p, q) => q[2] - p[2]); return { k, S, list };
  }
  /** asks for the tiles of a view before it is shown: the exact ones, then the coarse one that covers it all */
  warm(v: View, dpr: number, style: string) { if (!this.ready) return; const { k, list } = this.sheet(v, dpr, .3); for (const [i, j] of list) this.get(k, i, j, style); const B = T * 4; this.get(-2, Math.floor(v.x / B), Math.floor(v.z / B), style); }
  private touches(v: View, x: number, z: number, S: number) { const co = Math.cos(v.rot), si = Math.sin(v.rot); let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const [i, j] of [[0, 0], [S, 0], [0, S], [S, S]]) { const dx = (x + i - v.x) * v.ppm, dz = (z + j - v.z) * v.ppm, X = dx * co - dz * si + v.ox, Y = dx * si + dz * co + v.oy; a = Math.min(a, X); b = Math.max(b, X); c = Math.min(c, Y); d = Math.max(d, Y); } return b > 0 && a < v.w && d > 0 && c < v.h; }
  /** forget the least recently used tiles (the coarse base sheet stays) */
  trim(keep = 30) { const l = [...this.tiles].filter(([, t]) => t.k > -2).sort((a, b) => a[1].used - b[1].used), gone: string[] = []; for (let i = 0; i < l.length - keep; i++) { l[i][1].bmp?.close(); if (!l[i][1].bmp) gone.push(l[i][0]); this.tiles.delete(l[i][0]); } if (gone.length) this.w?.postMessage({ t: 'drop', keys: gone }); }
  private ask<R>(m: any): Promise<R | null> { if (!this.w || this.failed) return Promise.resolve(null); const id = ++this.seq; return new Promise(r => { this.wait.set(id, r); this.w!.postMessage({ ...m, id }); }); }
  async route(from: ArrayLike<number>, to: ArrayLike<number>, walk: boolean): Promise<Route | null> { const f = [from[0], from.length > 2 ? from[2] : from[1]], g = [to[0], to.length > 2 ? to[2] : to[1]]; const r = await this.ask<any>({ t: 'route', from: f, to: g, walk }); if (!r) return null; const n = r.pts.length / 2, cum = new Float32Array(n); for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(r.pts[2 * i] - r.pts[2 * i - 2], r.pts[2 * i + 1] - r.pts[2 * i - 1]); return { ...r, cum, goal: g as [number, number], walk }; }
  async near(x: number, z: number) {
    const result = await this.ask<Near>({ t: 'near', x, z, address: !!addressLayer.active });
    const rec = result?.bld?.rec;
    if (rec && addressLayer.active) {
      // The worker transfers a fresh display record, never a pointer to the source tile.
      if (rec.poly) rec.num = addressLayer.number(rec);
      else if (addressLayer.active.contains(x, z)) delete rec.num;
    }
    return result;
  }
  zoneAt(x: number, z: number): Zone | null { for (const q of this.zones) for (const r of q.polys) if (inside(r[0], x, z)) return q; return null; }
  /** Keep both the base search index and optional overlay off the startup path. */
  warmAddresses() { return warmNumbers(); }
  private addressHits(words: string[], x: number, z: number) {
    return numberMatches(words.join(' '), { x, z }).map(({ name, x, z }) => {
      const f = fold(streetKey(name));
      const h: Hit = { kind: 'address', name, sub: '', x, z, cat: 'house', id: 'addr-' + x + '-' + z };
      return { f, w: f.split(' '), h, b: words.length > 1 ? 2.2 : .6 };
    });
  }
  private index() {
    const I: { f: string; w: string[]; h: Hit; b: number }[] = [];
    const add = (h: Hit, b: number, name = h.name) => {
      let f = fold(name);
      for (const [pattern, expansion] of ABBR) f = f.replace(pattern, expansion);
      I.push({ f, w: f.split(/[\s\-/().,]+/).filter(Boolean), h, b });
    };
    const streets = new Set<string>();
    const addStreet = (i: number, x: number, z: number, rank: number) => {
      const name = this.names[i];
      if (!name || streets.has(name)) return;
      streets.add(name);
      const h: Hit = {kind:'street', name, sub:this.zoneAt(x,z)?.name ?? '', x, z, cat:'street',id:'s'+i};
      add(h,1+rank*.12);
      for (const alias of this.streetAliases[name] ?? []) add(h,.92+rank*.12,alias);
    };
    for (const [i,x,z,,rank] of this.labels) addStreet(i,x,z,rank);
    for (const [i,x,z] of this.streetSearchPins ?? []) addStreet(i,x,z,0);
    for (const q of this.zones) add({kind:'zone', name:q.name, sub:q.district, x:q.label[0], z:q.label[1], cat:'zone', id:q.id},2.4);
    const names = new Set<string>();
    for (const p of this.pois) {
      if (!p.name) continue;
      names.add(p.name);
      const sub = this.zoneAt(p.x,p.z);
      const h: Hit = {kind:'poi', name:p.name, sub:sub?.name ?? '', x:p.x, z:p.z, cat:p.cat, id:p.id};
      const importance = weight(p)*.16 + (p.verified ? .22 : 0);
      add(h,importance);
      for (const alias of publicAliases(p)) add(h,importance-.08,alias);
      // A district or a category can disambiguate multiple branches.
      if (p.verified) add(h,importance-.45,[p.name,sub?.district,catOf(p.cat)[2],catOf(p.cat)[3]].filter(Boolean).join(' '));
    }
    for (const q of this.areas) if (!names.has(q.n)) {
      const x=(q.b[0]+q.b[2])/2, z=(q.b[1]+q.b[3])/2;
      add({kind:'area',name:q.n,sub:this.zoneAt(x,z)?.name ?? '',x,z,cat:q.k,id:'a'+q.n},.6);
    }
    this.idx = I; return I;
  }
  /** words may come in any order and unfinished: "larco av", "parq kenn" */
  search(q: string, at: ArrayLike<number>, max = 24): Hit[] {
    let f = fold(q).trim().replace(/\b(\d+)([a-z])\b/g, '$1 $2').replace(/[,#]/g, ' ').replace(/\s+/g, ' '); if (!f) return []; for (const [r, s] of ABBR) f = f.replace(r, s); const ws = f.split(/[\s\-/().,]+/).filter(Boolean); if (!ws.length) return []; const I = this.idx ?? this.index(), px = at[0], pz = at[at.length - 1]; const out: [number, Hit][] = []; const addresses = this.addressHits(ws, px, pz); for (const e of addresses.length ? [...addresses, ...I] : I) { let s = 0, ok = true; for (const w of ws) { let b = 0; for (let i = 0; i < e.w.length; i++) { const x = e.w[i]; if (x === w) b = Math.max(b, 3 - i * .1); else if (x.startsWith(w)) b = Math.max(b, 2 - i * .1 + w.length / x.length * .6); else if (w.length > 2 && x.includes(w)) b = Math.max(b, .7); } if (!b) { ok = false; break; } s += b; } if (!ok) continue; if (e.f.startsWith(f)) s += 1.2; if (e.f === f) s += 2; const d = Math.hypot(e.h.x - px, e.h.z - pz); out.push([s / ws.length + e.b - Math.min(1.2, d / 2500), e.h]); } out.sort((a, b) => b[0] - a[0]);
    const res: Hit[] = []; for (const [, h] of out) { const n = fold(h.name); /* one entry per place: a park, its entrance and its bus stop share a name; branches of a chain lie further apart */ if (res.some(q => fold(q.name) === n && (h.kind === 'address' ? q.kind === 'address' && h.x === q.x && h.z === q.z : h.kind === q.kind && h.kind !== 'poi' || Math.hypot(q.x - h.x, q.z - h.z) < 140))) continue; if (h.kind === 'street') { const n = this.names.indexOf(h.name); let b = 1e9; for (const l of this.labels) if (l[0] === n) { const d = Math.hypot(l[1] - px, l[2] - pz); if (d < b) { b = d; h.x = l[1]; h.z = l[2]; } } } if (h.kind === 'address') h.sub = this.zoneAt(h.x, h.z)?.name ?? ''; res.push(h); if (res.length >= max) break; } return res;
  }
  private findSights() { const seen: Poi[] = [], D = this.district; for (const p of [...this.pois].sort((a, b) => (b.lm ? 1 : 0) - (a.lm ? 1 : 0))) { if (!p.name || !(p.lm || SIGHTS.has(p.cat)) || !D.some(r => inside(r[0], p.x, p.z))) continue; if (seen.some(q => Math.hypot(q.x - p.x, q.z - p.z) < (q.name === p.name ? 420 : 24))) continue; seen.push(p); } this.sights = seen; }
  /** nearest useful places of the given categories */
  around(x: number, z: number, r: number, ok: (p: Poi) => boolean, max = 12): Poi[] { const o: [number, Poi][] = []; for (const p of this.pois) { const d = Math.hypot(p.x - x, p.z - z); if (d < r && ok(p)) o.push([d, p]); } return o.sort((a, b) => a[0] - b[0]).slice(0, max).map(q => q[1]); }
  get stats() { return { tiles: this.tiles.size, loaded: [...this.tiles.values()].filter(t => t.bmp).length, fresh: this.fresh }; }
}
export const inside = (p: ArrayLike<number>, x: number, z: number) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
/** position on a route: metres done and distance from the line */
export function along(r: Route, x: number, z: number, hint = 0): { s: number; d: number; i: number } { const p = r.pts, n = p.length / 2; let bd = 1e9, bs = 0, bi = 0; const from = Math.max(0, hint - 3), to = Math.min(n - 1, hint + 60); for (let i = from; i < to; i++) { const ax = p[2 * i], az = p[2 * i + 1], dx = p[2 * i + 2] - ax, dz = p[2 * i + 3] - az, L2 = dx * dx + dz * dz || 1e-6, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)), d = Math.hypot(ax + dx * t - x, az + dz * t - z) + (i - hint) * .02; if (d < bd) { bd = d; bs = r.cum[i] + Math.sqrt(L2) * t; bi = i; } } return { s: bs, d: bd, i: bi }; }
