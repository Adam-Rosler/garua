// Parked cars of the whole city. Which car stands in which slot follows from the slot's position and the time of day only, so every visit finds the same street.
// Far away a parked car is one record of the renderer; close to the player or to a fast vehicle it becomes a real, sleeping vehicle that can be entered, dented and stolen.
import type { V3Like, Vehicle } from '../core/types';
import type { Service } from './index';
import type { Veh } from './vehicle';
import { basisQ } from './vehicle';
import { has } from './models';
import { styleOf, dress, type Style } from './look';
import { MIX } from './catalog';
import { hash32, hash01 } from '../core/rng';
import { loadGBin } from '../core/gbin';
const CELL = 64, clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const NONE = 0, FAR = 1, REAL = 2, PENDING = 3;
interface Slot { id: string; seed: number; yaw: number; x: number; y: number; z: number; style: Style | null; q: number[]; tone: number[] | null }
/** classes of the survey (p_cls): what may stand for a vehicle seen on the aerial photo, by its length */
const SEEN: Record<number, [string, number][]> = {
  1: [['sedan_puquio', 9], ['hatch_chasca', 9], ['city_wawa', 5], ['ev_qori', 1], ['old_sedan', 1.6], ['sports_relampago', .12], ['pickup_runa', 1.5]], 2: [['suv_apu', 9], ['pickup_runa', .6]], 3: [['delivery_van', 3], ['van_rutero', 1.4], ['ambulance', .01]], 4: [['pickup_runa', 1]], 5: [['taxi_puquio', 1], ['taxi_chasca', .8], ['taxi_lucero', .2]],
  6: [['bus_costanero', 1], ['minibus', 1], ['van_rutero', .4]], 7: [['minibus', 1], ['van_rutero', 1]], 8: [['truck_carguero', 1], ['delivery_van', 1], ['van_rutero', .5], ['pickup_runa', .3]], 9: [['moto_125', 5], ['moto_400', 1.6]] };
const lin = (v: number) => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
export class Parking {
  slots = 0; /** x y z per slot, ground */ pos = new Float32Array(0); yaw = new Float32Array(0); len = new Float32Array(0); w = new Float32Array(0); type = new Uint8Array(0); lane = new Int32Array(0); s = new Float32Array(0); road = new Int32Array(0); /** what stood there on the aerial photo: class (0 = nobody looked), sRGB of the roof, length in m */ cls = new Uint8Array(0); col = new Uint8Array(0); clen = new Float32Array(0); private day = new Uint8Array(0); private night = new Uint8Array(0); private key = new Uint32Array(0); private st = new Uint8Array(0); private rec = new Int16Array(0); private veh = new Map<number, Veh>(); private info = new Map<number, Slot>(); private grid = new Map<number, number[]>(); private active = new Map<number, number>(); /** position hash → time (s) until which the slot stays empty */ private gone = new Map<number, number>(); private pend: number[] = []; private t = 0; private scan = 0; private kDay = 1; private focus: { x: number; y: number; z: number; r: number }[] = []; private nearLook = new Map<number, number>(); private table: { id: string; w: number; l: number; wd: number }[] = []; live = 0; drawn = 0; private band = -1;
  constructor(private S: Service) { S.ctx.events?.on?.('explosion', (e: any) => { if (e?.pos) this.wakeNear(e.pos, 22); }); }
  async init() {
    const b = await loadGBin('data/net/parking.gbin', 1).catch(() => null);
    if (!b || this.slots) return;
    // Navigation may already have parked a car while the ambient parking
    // table was loading. Preserve it across the initial slot-table setup.
    const waiting = [...this.veh];
    this.veh.clear();
    const a = b.arr;
    this.use({ pos: a.p_pos, yaw: a.p_yaw, len: a.p_len, w: a.p_w, type: a.p_type, lane: a.p_lane, s: a.p_s, road: a.p_road, day: a.p_day, night: a.p_night, cls: a.p_cls, col: a.p_col, clen: a.p_clen });
    for (const [i, v] of waiting) {
      if (v.removed) continue;
      if (i >= 0 && i < this.slots && Math.hypot(v.pos[0] - this.pos[i * 3], v.pos[2] - this.pos[i * 3 + 2]) < 4)
        this.occupy(i, v as unknown as Vehicle);
      else v.slot = -1;
    }
  }
  /** slot table; also called by scenes with their own list */
  use(a: any) { this.clear(); const n = this.slots = a.yaw.length; this.pos = Float32Array.from(a.pos); this.yaw = Float32Array.from(a.yaw); this.len = Float32Array.from(a.len); this.w = Float32Array.from(a.w); this.type = Uint8Array.from(a.type); this.lane = a.lane ? Int32Array.from(a.lane) : new Int32Array(n).fill(-1); this.s = a.s ? Float32Array.from(a.s) : new Float32Array(n); this.road = a.road ? Int32Array.from(a.road) : new Int32Array(n).fill(-1); this.cls = a.cls ? Uint8Array.from(a.cls) : new Uint8Array(n); this.col = a.col ? Uint8Array.from(a.col) : new Uint8Array(0); this.clen = a.clen ? Float32Array.from(a.clen) : new Float32Array(0); this.day = Uint8Array.from(a.day); this.night = Uint8Array.from(a.night); this.key = new Uint32Array(n); this.st = new Uint8Array(n); this.far2 = new Float32Array(n); this.rec = new Int16Array(n).fill(-1); for (let i = 0; i < n; i++) { const x = this.pos[i * 3], z = this.pos[i * 3 + 2]; this.key[i] = hash32(Math.round(x * 4), Math.round(z * 4), 9) >>> 0; const k = this.cell(x, z); let g = this.grid.get(k); if (!g) this.grid.set(k, g = []); g.push(i); } const ids = Object.entries(MIX).filter(([id]) => has(id)); this.table = (ids.length ? ids : Object.entries(MIX)).map(([id, w]) => { const s = this.S.specs.get(id)!; return { id, w, l: s.dims[2], wd: s.dims[0] }; }); }
  private clear() { for (const [i] of this.info) this.drop(i); for (const v of this.veh.values()) this.S.despawn(v as any); this.veh.clear(); this.info.clear(); this.grid.clear(); this.active.clear(); this.pend.length = 0; this.todo.length = 0; this.slots = 0; }
  private cell(x: number, z: number) { return (Math.floor(x / CELL) + 512) * 1024 + Math.floor(z / CELL) + 512; }
  // ---------------------------------------------------------------- who stands where
  private dayness() { const h = this.S.ctx.env.state.tod; return smooth(6.5, 9.5, h) * (1 - smooth(18.5, 22.5, h)); }
  private wants(i: number, k: number) {
    if (this.gone.size && this.gone.has(this.key[i])) return false;
    const p = (this.night[i] + (this.day[i] - this.night[i]) * k) / 255;
    if (!(hash01(this.key[i], 1) < p)) return false;
    // Time-of-day changes and cell streaming must leave a space empty
    // while a driver is approaching or manoeuvring into it.
    const map = (this.S.ctx.nav as any)?.parking;
    return map?.n !== this.slots || !map.reserved?.(i);
  }
  private slot(i: number): Slot { let s = this.info.get(i); if (s) return s; const k = this.key[i], seed = hash32(k, 3) >>> 0, L = this.len[i], W = this.w[i], par = this.type[i] === 0, c = this.cls[i]; let U = c ? this.seen(i, c) : null; const real = !!U; if (!U) { const T = this.table.filter(t => t.l <= L + (par ? -.35 : .45) && t.wd <= W + (par ? .15 : -.35)); U = T.length ? T : this.table.slice().sort((a, b) => a.l - b.l).slice(0, 2); } let sum = 0; for (const t of U) sum += t.w; let r = hash01(k, 4) * sum, id = U[0].id, l = U[0].l; for (const t of U) { r -= t.w; if (r <= 0) { id = t.id; l = t.l; break; } }
    const back = !real && !par && hash01(k, 5) < .34, yaw = this.yaw[i] + (back ? Math.PI : 0) + (real ? 0 : (hash01(k, 6) - .5) * (par ? .035 : .06)), play = real ? 0 : Math.max(0, L - l) * .5; const a = (hash01(k, 7) - .5) * Math.min(1.1, play * 1.1), b = real ? 0 : (hash01(k, 8) - .5) * (par ? .18 : .22), f = [Math.sin(this.yaw[i]), Math.cos(this.yaw[i])]; const x = this.pos[i * 3] + f[0] * a + f[1] * b, z = this.pos[i * 3 + 2] + f[1] * a - f[0] * b; const w: any = this.S.ctx.world; let y = this.pos[i * 3 + 1]; const q = [0, 0, 0, 1], F = [Math.sin(yaw), Math.cos(yaw)]; let n = [0, 1, 0]; if (w?.normal) { const m = w.normal(x, z); if (m && m[1] > .7) n = [m[0], m[1], m[2]]; y += -(n[0] * (x - this.pos[i * 3]) + n[2] * (z - this.pos[i * 3 + 2])) / n[1]; } basisQ(q, F[0], -(F[0] * n[0] + F[1] * n[2]) / n[1], F[1], n[0], n[1], n[2]); s = { id, seed, yaw, x, y, z, style: null, q, tone: real && this.col.length > i * 3 ? [lin(this.col[i * 3]), lin(this.col[i * 3 + 1]), lin(this.col[i * 3 + 2])] : null }; this.info.set(i, s); return s; }
  /** models that can be the vehicle of the photo: right class, similar length */
  private seen(i: number, c: number) { const L = this.clen.length > i && this.clen[i] > .5 ? this.clen[i] : 0, o: { id: string; w: number; l: number; wd: number }[] = []; for (const [id, w] of SEEN[c] ?? []) { const s = this.S.specs.get(id); if (!s || !has(id)) continue; const d = L ? (s.dims[2] - L) / (c === 1 ? .34 : c === 6 || c === 8 ? 1.3 : .8) : 0; o.push({ id, w: w * (Math.exp(-d * d) + 1e-5), l: s.dims[2], wd: s.dims[0] }); } return o.length ? o : null; }
  near(p: V3Like, r: number, out: number[] = []): number[] { out.length = 0; const a = Math.floor((p[0] - r) / CELL), b = Math.floor((p[0] + r) / CELL), c = Math.floor((p[2] - r) / CELL), d = Math.floor((p[2] + r) / CELL); for (let x = a; x <= b; x++) for (let z = c; z <= d; z++) { const g = this.grid.get((x + 512) * 1024 + z + 512); if (g) for (const i of g) { const dx = this.pos[i * 3] - p[0], dz = this.pos[i * 3 + 2] - p[2]; if (dx * dx + dz * dz <= r * r) out.push(i); } } return out; }
  load(i: number) { if (!this.occupied(i)) return null; const v = this.veh.get(i); if (v) return { id: v.vid, paint: v.paint, seed: v.seed, plate: v.plate }; const s = this.slot(i), y = s.style ?? styleOf(this.S.models.get(s.id), { seed: s.seed, tone: s.tone }); return { id: s.id, paint: y.paint, seed: s.seed, plate: y.plate }; }
  occupied(i: number) {
    const s = this.st[i];
    if (s === undefined) return this.veh.has(i);
    return s === FAR || s === REAL || s === PENDING || s === NONE && !this.active.has(this.cell(this.pos[i * 3], this.pos[i * 3 + 2])) && this.wants(i, this.kDay);
  }
  /** the car in this slot has driven away (the caller goes on with it) */
  vacate(i: number) {
    const v = this.veh.get(i);
    if (v) { v.slot = -1; v.touched = true; this.veh.delete(i); }
    const key = this.key[i];
    if (key === undefined) { this.info.delete(i); return; }
    this.gone.set(key, this.S.now + 1800 + 2400 * hash01(key, 11));
    this.drop(i); this.st[i] = NONE;
  }
  /** real vehicle standing in the slot, now */
  take(i: number): Vehicle | null { const v = this.veh.get(i); if (v) return v as any; if (!this.occupied(i)) return null; return this.real(i) as any; }
  occupy(i: number, x: Vehicle) {
    const v = x as unknown as Veh, key = this.key[i];
    if (key !== undefined) { this.gone.delete(key); this.drop(i); this.st[i] = REAL; }
    this.veh.set(i, v); v.slot = i; v.slotKey = key ?? 0;
    this.info.set(i, { id: v.vid, seed: v.seed, yaw: v.yaw, x: v.pos[0], y: v.pos[1], z: v.pos[2], style: v.style, q: v.quat.slice(), tone: null });
  }
  /** called when a vehicle object disappears */
  forgot(v: Veh) {
    if (v.slot < 0 || this.veh.get(v.slot) !== v) return;
    const key = this.key[v.slot];
    if (key !== undefined) { this.gone.set(key, this.S.now + 3600); this.st[v.slot] = NONE; }
    this.veh.delete(v.slot); this.info.delete(v.slot); v.slot = -1;
  }
  // ---------------------------------------------------------------- near: real objects
  private real(i: number): Veh { const s = this.slot(i); this.drop(i); const r = hash01(this.key[i], 21); const v = this.S.spawn(s.id, [s.x, s.y, s.z], s.yaw, { mode: 'parked', seed: s.seed, locked: r < .94, quat: s.q, tone: s.tone }) as unknown as Veh; v.slot = i; v.slotKey = this.key[i]; this.veh.set(i, v); this.st[i] = REAL; return v; }
  wakeNear(p: V3Like, r: number) { if (!this.slots) return; for (const i of this.near(p, r + 3, this.tmp)) { if (this.st[i] === REAL) continue; if (this.st[i] === FAR || this.st[i] === PENDING || this.occupied(i)) this.real(i); } }
  private tmp: number[] = []; private tmp2: number[] = []; /** slots that shall become real, nearest last */ private todo: number[] = []; private far2 = new Float32Array(0); private phase = 0;
  fixed(dt: number) { void dt; }
  // ---------------------------------------------------------------- frame
  private drop(i: number) { if (this.rec[i] >= 0) { this.S.R.remove(this.rec[i]); this.rec[i] = -1; this.drawn--; } }
  private place(i: number): boolean { const S = this.S, s = this.slot(i), m = S.models.get(s.id); if (!m.looks.length) { if (m.state === 'none') S.models.load(s.id, 2); return m.state === 'failed'; } s.style ??= styleOf(m, { seed: s.seed, tone: s.tone }); const r = S.R.add(m.looks[Math.min(m.looks.length - 1, s.style.livery)], true); if (r < 0) return true; dress(S.R, r, s.style); const hid = S.hidden({ model: m, extra: {}, vid: s.id, spec: m.spec, seed: s.seed } as any); if (hid[0] | hid[1]) S.R.setMask(r, ~hid[0] >>> 0, ~hid[1] >>> 0); const w = S.ctx.env.state.wet; if (w > .02) S.R.setState(r, s.style.dirt, s.style.dust, s.style.wear, w); S.R.setPose(r, [s.x, s.y, s.z], s.q, true); this.rec[i] = r; this.st[i] = FAR; this.drawn++; return true; }
  update(dt: number, near: Map<number, number>) {
    if (!this.slots) return; const S = this.S, cam = S.ctx.view.pos, tier = S.ctx.settings.q.tier, R = tier === 'low' ? 260 : tier === 'medium' ? 420 : tier === 'high' ? 620 : 900; this.t += dt; this.scan -= dt; if (this.scan <= 0) { this.scan = .35; this.phase = 1; } /* one kind of work per frame */ if (this.phase === 1) { this.cells(cam, R); this.phase = 2; } else if (this.phase === 2) { this.objects(cam); this.phase = 3; } else if (this.phase === 3) { this.looks(cam); this.phase = 0; } if (this.todo.length) { const t = performance.now(); let n = 0; do { const i = this.todo.pop()!; if (this.st[i] === FAR) { this.real(i); n++; } } while (this.todo.length && n < 4 && performance.now() - t < .4); }
    // a few new records per frame
    let k = 0; const t0 = performance.now(); while (this.pend.length && k < 90 && performance.now() - t0 < .5) { const i = this.pend.pop()!; k++; if (this.st[i] !== PENDING) continue; if (!this.place(i)) { this.pend.unshift(i); if (k > 20) break; } } for (const [l, d] of this.nearLook) { const e = near.get(l); if (e === undefined || e > d) near.set(l, d); } }
  private cells(cam: ArrayLike<number>, R: number) {
    const k = this.dayness(), band = Math.round(k * 12); const cx = Math.floor(cam[0] / CELL), cz = Math.floor(cam[2] / CELL), n = Math.ceil(R / CELL); this.kDay = k; for (const [t, until] of this.gone) if (until < S0(this.S)) this.gone.delete(t);
    for (const [c, stamp] of this.active) { void stamp; const x = Math.floor(c / 1024) - 512, z = c % 1024 - 512; if (Math.max(Math.abs(x - cx), Math.abs(z - cz)) > n + 1) { this.active.delete(c); for (const i of this.grid.get(c) ?? []) { if (this.st[i] === REAL) continue; this.drop(i); this.st[i] = NONE; this.info.delete(i); } } }
    for (let x = cx - n; x <= cx + n; x++) for (let z = cz - n; z <= cz + n; z++) { const c = (x + 512) * 1024 + z + 512; if (this.active.has(c)) continue; const g = this.grid.get(c); if (!g) continue; const d = Math.hypot((x + .5) * CELL - cam[0], (z + .5) * CELL - cam[2]); if (d > R + CELL * .7) continue; this.active.set(c, band); for (const i of g) if (this.st[i] === NONE && this.wants(i, k)) { this.st[i] = PENDING; if (d < 120) this.pend.push(i); else this.pend.unshift(i); } }
    if (band !== this.band) { this.band = band; const f = this.S.ctx.view.fwd; for (const c of this.active.keys()) for (const i of this.grid.get(c) ?? []) { const w = this.wants(i, k), s = this.st[i]; if (s === REAL || w === (s !== NONE)) continue; const dx = this.pos[i * 3] - cam[0], dz = this.pos[i * 3 + 2] - cam[2], d = Math.hypot(dx, dz); if (d < 150 && (d < 45 || dx * f[0] + dz * f[2] > -.2 * d)) continue; if (w) { this.st[i] = PENDING; this.pend.push(i); } else { this.drop(i); this.st[i] = NONE; this.info.delete(i); } } } }
  /** close to the action parked cars are real, elsewhere they go back to being records */
  private objects(cam: ArrayLike<number>) {
    const F = this.focus; F.length = 0; const S = this.S, p = S.ctx.player?.pos ?? cam; F.push({ x: p[0], y: p[1], z: p[2], r: 46 }); if (Math.hypot(cam[0] - p[0], cam[2] - p[2]) > 60) F.push({ x: cam[0], y: cam[1], z: cam[2], r: 30 }); for (const v of S.cars) { if (v.mode === 'parked') continue; const sp = Math.hypot(v.vel[0], v.vel[2]); if (v.mode === 'rail' ? v === S.focus : sp > 5 || v.onFire) F.push({ x: v.pos[0] + v.vel[0] * .8, y: v.pos[1], z: v.pos[2] + v.vel[2] * .8, r: v.onFire ? 14 : 14 + sp * 1.3 }); }
    const Q = this.todo; Q.length = 0; for (const f of F) { P3[0] = f.x; P3[1] = f.y; P3[2] = f.z; for (const i of this.near(P3, f.r, this.tmp2)) { if (this.st[i] !== FAR || Math.abs(this.pos[i * 3 + 1] - f.y) > 14 || Q.includes(i)) continue; Q.push(i); this.far2[i] = (this.pos[i * 3] - f.x) ** 2 + (this.pos[i * 3 + 2] - f.z) ** 2; } } if (Q.length > 1) Q.sort((a, b) => this.far2[b] - this.far2[a]); /* the nearest is popped first */
    for (const [i, v] of this.veh) { if (v.removed) { this.veh.delete(i); continue; } if (v.mode !== 'parked' || v.seats[0]) { if (Math.hypot(v.pos[0] - this.pos[i * 3], v.pos[2] - this.pos[i * 3 + 2]) > 4) this.vacate(i); continue; } if (v.touched || v.alarm || v.onFire || v.hp < 100) continue; let keep = false; for (const f of F) if (Math.hypot(f.x - v.pos[0], f.z - v.pos[2]) < f.r + 22) { keep = true; break; } if (keep) continue; this.veh.delete(i); v.slot = -1; S.despawn(v as any); this.st[i] = NONE; if (this.active.has(this.cell(this.pos[i * 3], this.pos[i * 3 + 2]))) { this.st[i] = PENDING; if (!this.place(i)) this.pend.push(i); } }
    // wrecks and moved cars nobody looks at any more
    if (this.veh.size + S.cars.length > 260) for (const v of S.cars) if (v.mode === 'parked' && v.touched && v.dist > 260 && !v.seats.some(s => s) && !(v as any).script && !v.extra.keep) { S.despawn(v as any); break; } this.live = this.veh.size; }
  private wetSeen = 0;
  private looks(cam: ArrayLike<number>) { const R = this.S.R, N = this.nearLook; N.clear(); const w = this.S.ctx.env.state.wet, wash = Math.abs(w - this.wetSeen) > .07; if (wash) this.wetSeen = w; for (const c of this.active.keys()) for (const i of this.grid.get(c) ?? []) { const r = this.rec[i]; if (r < 0) continue; const d = Math.hypot(this.pos[i * 3] - cam[0], this.pos[i * 3 + 1] - cam[1], this.pos[i * 3 + 2] - cam[2]), l = R.look[r], e = N.get(l); if (e === undefined || d < e) N.set(l, d); if (wash) { const s = this.info.get(i)?.style; if (s) R.setState(r, s.dirt, s.dust, s.wear, w); } } }
  // ---------------------------------------------------------------- saves: slots by position, never by index
  save() { const n = this.S.now; return { gone: [...this.gone].map(([k, t]) => [k, Math.round(t - n)]).slice(-400) }; }
  restore(d: any) { this.gone.clear(); for (const [k, t] of d?.gone ?? []) this.gone.set(k, this.S.now + t); for (const [i, v] of [...this.veh]) if (this.gone.has(this.key[i])) { this.veh.delete(i); v.slot = -1; this.S.despawn(v as any); this.st[i] = NONE; } for (let i = 0; i < this.slots; i++) if (this.st[i] === FAR && this.gone.has(this.key[i])) { this.drop(i); this.st[i] = NONE; } }
}
const P3 = [0, 0, 0], S0 = (s: Service) => s.now;
