/** Bottom left: the city on its cliff. The panel is the map (its right side is the cliff), beside it lies the sea:
 *  the tide rises along the cliff when the police look for you, health / armour / stamina are strata lines at its foot. */
import { clock } from '../../game/live/sabor/food';
import type { Ctx } from '../../core/types';
import type { HudState } from '../state';
import type { Carto, Turn } from '../map/data';
import type { Gps } from '../map/gps';
import { sprite, type Blips, type Mark } from '../map/blips';
import { Canvas, cls, css, h, onRelight, text } from '../core/dom';
import { drawIcon } from '../core/icons';
import { dist, getLang, hhmm, l, num, soles, tr, type Txt } from '../core/lang';
import { unit } from '../core/scale';
import { fits, wide, write } from '../core/type';
import { getVar } from './top';
import { shortName } from '../map/data';
import { storey, type Floor } from '../map/floor';
const W = 640, H = 330, MH = 208, TOP = 286, FOOT = 362, SL = (FOOT - TOP) / MH, Y0 = H - MH;
/** x of the cliff edge at canvas height y (design units) */
const cliff = (y: number) => TOP + (y - Y0) * SL;
/** height of the tide per level (units above the foot) */
const LV = [0, 44, 82, 120, 158, 196];
export const DEPTH: [string, string][] = [['', ''], ['Al tobillo', 'Ankle-deep'], ['A la rodilla', 'Knee-deep'], ['A la cintura', 'Waist-deep'], ['Al pecho', 'Chest-deep'], ['Al cuello', 'Up to the neck']];
export const TURN_ICON: Record<Turn, string> = { l: 'left', r: 'right', sl: 'left', sr: 'right', u: 'uturn', s: 'straight' };
export const SKY: Record<string, [string, string]> = { clear: ['despejado', 'clear'], haze: ['bruma', 'haze'], cloudy: ['nubes', 'cloudy'], overcast: ['cielo gris', 'grey sky'], garua: ['garúa', 'drizzle'], fog: ['neblina', 'fog'] };
interface Line { v: number; lag: number; seen: number; hold: number; a: number }
export class Console {
  el = h('div.con'); private cv = new Canvas(); private place = h('div.place'); private pn = h('b'); private pz = h('span'); private tide = h('div.tide'); private tb = h('b'); private ts = h('span'); private purse = h('div.purse'); private pm = h('b'); private pd = h('i'); private pw = h('em'); private zest = h('div.zest'); private zn = h('b'); private zt = h('span'); private zesty = false;
  private water = 0; private surge = 0; private t = 0; private ppm = 1.2; private rot = 0; private hp: Line = { v: 1, lag: 1, seen: 0, hold: 0, a: 0 }; private ar: Line = { v: 0, lag: 0, seen: 0, hold: 0, a: 0 }; private st: Line = { v: 1, lag: 1, seen: 0, hold: 0, a: 0 }; private lastStreet = ''; private lastZone = ''; private placeT = 0; private quiet = 3; private money = NaN; private moneyT = 0; private moneyD = 0; private why: Txt | null = null; private lastLevel = 0; private coral = 0; private inA = 0; private mapA = 1; private rev = 0;
  /** forced visible parts (item fan open, pause photo …) */ showAll = false; mode: 'full' | 'min' | 'off' = 'full'; rotate = true; subLine: Txt = '';
  constructor(private c: Ctx, private map: Carto, private blips: Blips, private gps: Gps) { this.place.append(this.pn, this.pz); this.tide.append(this.tb, this.ts); this.purse.append(this.pm, this.pd, this.pw); this.zest.append(this.zt, this.zn); this.el.append(this.cv.el, this.place, this.tide, this.purse, this.zest); onRelight(() => { this.dishK = 0; }); }
  spent(delta: number, why?: Txt | null) { this.moneyD = this.moneyT > 0 ? this.moneyD + delta : delta; this.why = why ?? null; this.moneyT = 4.5; }
  update(s: HudState, dt: number) {
    this.t += dt; const u = unit, fresh = this.cv.size((W + 14) * u, (H + 14) * u); const off = this.mode === 'off'; this.vitals(s, dt); const near = this.mode === 'full' || s.veh || s.air || this.gps.guides.length > 0 || s.wanted.level > 0; this.mapA += ((off || !near ? 0 : 1) - this.mapA) * Math.min(1, dt * 7);
    this.rise(s, dt); const map = this.mapA > .01; if (map) { this.aim(s, dt); this.marked = this.blips.marks(s); }
    if (!this.same(s, dt, u) || fresh) { const g = this.cv.begin(); g.scale(u, u); g.translate(14, 0); this.sea(g, s); if (map) { g.globalAlpha = this.mapA; this.panel(g, s, u); g.globalAlpha = 1; } this.strata(g, s); }
    this.words(s, dt, u, off);
  }
  /* The browser paints the whole canvas again after every change, and that costs far more than the calls made here. On foot the map moves by two
   * pixels a second: it is drawn again when anything on it would lie almost half a pixel elsewhere, while something on it is alive (tide, search, a
   * pulsing mark, a warning), and four times a second for whatever arrives late (sheets of the map, fonts, colours). In the weakest modes at most twenty times a second. */
  private marked: Mark[] = []; private was: number[] = []; private now: number[] = []; private wasA: unknown[] = []; private nowA: unknown[] = []; private drawnT = 1;
  private same(s: HudState, dt: number, u: number): boolean {
    const N = this.now, A = this.nowA, px = this.cv.k * u, map = this.mapA > .01; this.drawnT += dt; if (this.drawnT < .045 && this.c.settings.q.tier === 'low') return true; N.length = A.length = 0;
    let live = this.drawnT > .25 || this.water > 0 || s.hp < .28 || !!this.rev || s.wanted.level > 0;
    N.push(this.mapA * 100, map ? 1 : 0); for (const L of [this.hp, this.ar, this.st]) N.push(L.v * 206 * px, L.lag * 206 * px, L.a * 100);
    if (map) {
      const k = this.ppm * px, co = Math.cos(this.rot) * k, si = Math.sin(this.rot) * k, x0 = s.p[0], z0 = s.p[2], step = (this.indoor ? 8.2 : s.air ? .42 : s.veh ? 1.12 : 1.5) * px; /* not k: far from the origin of the city the slightest zoom would look like a leap */
      N.push(x0 * step, z0 * step, Math.log(this.ppm) * 250 * px, co / k * 250 * px, si / k * 250 * px, Math.cos(s.yaw - this.rot) * 15 * px, Math.sin(s.yaw - this.rot) * 15 * px, this.inA * 100, storey.level);
      A.push(this.indoor, s.room?.room, s.who, this.map.ready, this.dishK);
      for (const m of this.marked) {
        if (Math.hypot(m.x - x0, m.z - z0) > m.dist) continue; if (m.pulse) live = true;
        const x = m.x - x0, z = m.z - z0, y = m.ref?.yaw ?? m.ref?.heading ?? 0; N.push(x * co - z * si, x * si + z * co, m.h && Math.abs(m.y - s.p[1]) > 3.2 ? Math.sign(m.y - s.p[1]) : 0, Math.cos(y) * 9 * px, Math.sin(y) * 9 * px); A.push(m.icon, m.color, m.kind);
      }
      for (const q of this.gps.guides) if (q.route) { N.push(q.i, q.s * step); A.push(q.route, q.key); }
      const t = this.gps.turn; if (t && s.veh) { N.push(Math.round(t.dist / 5)); A.push(t.turn, t.name); } const w = s.air?.wind; if (w) N.push(w[0] * 4, w[1] * 4, (w[2] ?? 0) * 4);
    }
    const O = this.was, B = this.wasA; let ok = !live && N.length === O.length && A.length === B.length;
    for (let i = 0; ok && i < N.length; i++) ok = Math.abs(N[i] - O[i]) < .4; for (let i = 0; ok && i < A.length; i++) ok = A[i] === B[i];
    if (ok) return true; this.was = N; this.now = O; this.wasA = A; this.nowA = B; this.drawnT = 0; return false;
  }
  // ---------------------------------------------------------------- map
  private outline(g: CanvasRenderingContext2D, o = 0) { const r = 7 - o * .4, x0 = o, y0 = Y0 + o, x1 = cliff(Y0 + o) - o * 1.06, x2 = cliff(H - o) - o * 1.06, y1 = H - o; g.beginPath(); g.moveTo(x0 + r, y0); g.lineTo(x1 - 2, y0); g.quadraticCurveTo(x1, y0, x1 + .7, y0 + 2); g.lineTo(x2 - 3, y1 - 8); g.quadraticCurveTo(x2, y1, x2 - 8, y1); g.lineTo(x0 + r, y1); g.arcTo(x0, y1, x0, y1 - r, r); g.lineTo(x0, y0 + r); g.arcTo(x0, y0, x0 + r, y0, r); g.closePath(); }
  /** what never changes: panel with its shadow; dark upper edge (keeps marks readable) and hairline */ private dishes: OffscreenCanvas[] = []; private dishK = 0;
  private dish(): OffscreenCanvas[] { const k = this.cv.k * unit; if (k === this.dishK) return this.dishes; this.dishK = k; const mk = (f: (g: any) => void) => { const c = new OffscreenCanvas(Math.ceil((W + 14) * k), Math.ceil((H + 14) * k)), g = c.getContext('2d')!; g.scale(c.width / (W + 14), c.height / (H + 14)); g.translate(14, 0); f(g); return c; }; return this.dishes = [mk(g => { g.shadowColor = 'rgba(3,10,11,.5)'; g.shadowBlur = 14 * k; this.outline(g); g.fillStyle = 'rgb(12,30,33)'; g.fill(); }), mk(g => { this.outline(g); g.save(); g.clip(); const v = g.createLinearGradient(0, Y0, 0, Y0 + 40); v.addColorStop(0, 'rgba(8,21,23,.5)'); v.addColorStop(1, 'rgba(8,21,23,0)'); g.fillStyle = v; g.fillRect(0, Y0, FOOT, 40); g.restore(); this.outline(g); g.lineWidth = 1; g.strokeStyle = 'rgba(236,226,204,.2)'; g.stroke(); })]; }
  /** storey, scale and heading of the map */ private indoor: Floor | null = null;
  private aim(s: HudState, dt: number) {
    const indoor = this.indoor = storey.follow(this.c, s, dt), v = s.veh ? Math.abs((s.veh as any).speed ?? 0) : s.air ? 26 : 0; this.inA += ((indoor ? 1 : 0) - this.inA) * Math.min(1, dt * 6); const want = indoor ? 8.200 : s.air ? .42 : s.veh ? Math.max(.58, 1.12 - v * .024) : s.speed > 3 ? 1.300 : 1.500; this.ppm *= Math.pow(want / this.ppm, Math.min(1, dt * (indoor ? 5 : 1.800))); const tr0 = this.rotate ? s.cam - Math.PI : 0; let d = tr0 - this.rot; d = Math.atan2(Math.sin(d), Math.cos(d)); this.rot += d * Math.min(1, dt * 16);
  }
  private panel(g: CanvasRenderingContext2D, s: HudState, u: number) {
    const indoor = this.indoor;
    const ox = 152, oy = Y0 + MH * (s.veh || s.air ? .72 : .61), rot = this.rot, k = this.ppm; const [plate, rim] = this.dish(); g.save(); g.drawImage(plate, -14, 0, W + 14, H + 14); this.outline(g); g.clip();
    // sheet; canvas context is already in design units
    if (this.map.ready) { g.save(); g.translate(0, Y0); this.map.draw(g, { x: s.p[0], z: s.p[2], ppm: k, rot, w: FOOT, h: MH, ox, oy: oy - Y0 }, this.cv.k * u); g.restore(); } if (indoor) this.rooms(g, s, indoor, ox, oy, k, rot);
    const co = Math.cos(rot), si = Math.sin(rot), sx = (x: number, z: number) => ox + ((x - s.p[0]) * co - (z - s.p[2]) * si) * k, sy = (x: number, z: number) => oy + ((x - s.p[0]) * si + (z - s.p[2]) * co) * k;
    // where they search: hatched mist
    const w = s.wanted; if (w.level > 0 && w.pos && w.r > 0 && !indoor) { const x = sx(w.pos[0], w.pos[2] ?? w.pos[1]), y = sy(w.pos[0], w.pos[2] ?? w.pos[1]), r = w.r * k; g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = `rgb(${getVar(w.seen ? '--coralc' : '--marc')} / .16)`; g.fill(); g.lineWidth = 1.600; g.strokeStyle = `rgb(${getVar(w.seen ? '--coralc' : '--marc')} / .85)`; g.setLineDash([5, 4]); g.lineDashOffset = -this.t * 9; g.stroke(); g.restore(); }
    const lead = this.gps.guides.find(q => q.key === 'way' && q.route)?.key ?? 'goal'; for (const q of this.gps.guides) if (q.route && !indoor) this.line(g, q.route.pts, q.i, q.s, q.route.cum, sx, sy, getVar('--aji'), s, k, q.key === lead);
    if (s.air?.wind) this.wind(g, s, rot);
    g.drawImage(rim, -14, 0, W + 14, H + 14);
    const marks = this.marked; const dpr = this.cv.k * u; const floorY = s.p[1]; for (const m of marks) this.mark(g, m, s, sx, sy, ox, oy, dpr, floorY); this.me(g, s, ox, oy, rot);
    g.restore(); this.cliffLine(g, s); if (!indoor) this.nextTurn(g, s, u); else this.level(g, s, indoor); this.north(g, rot, ox, oy);
  }
  private line(g: CanvasRenderingContext2D, p: Float32Array, i0: number, s0: number, cum: Float32Array, sx: (x: number, z: number) => number, sy: (x: number, z: number) => number, col: string, s: HudState, k: number, lead: boolean) {
    g.beginPath(); const n = p.length / 2, i = Math.min(i0, n - 2), t = (s0 - cum[i]) / Math.max(.01, cum[i + 1] - cum[i]), x = p[2 * i] + (p[2 * i + 2] - p[2 * i]) * t, z = p[2 * i + 1] + (p[2 * i + 3] - p[2 * i + 1]) * t; g.moveTo(sx(x, z), sy(x, z)); const far = s0 + 420 / k; for (let j = i + 1; j < n; j++) { g.lineTo(sx(p[2 * j], p[2 * j + 1]), sy(p[2 * j], p[2 * j + 1])); if (cum[j] > far) break; } g.lineJoin = 'round'; g.lineCap = 'round'; const ga = g.globalAlpha; if (!lead) g.globalAlpha = ga * .5; g.lineWidth = 9; g.strokeStyle = 'rgba(8,21,23,.85)'; g.stroke(); g.lineWidth = lead ? 5.200 : 3.600; g.strokeStyle = col; g.stroke(); const lx = sx(x, z), ly = sy(x, z), px = sx(s.p[0], s.p[2]), py = sy(s.p[0], s.p[2]), dl = Math.hypot(lx - px, ly - py); if (dl > 22 && lead) { g.beginPath(); g.moveTo(px + (lx - px) * 14 / dl, py + (ly - py) * 14 / dl); g.lineTo(lx, ly); g.setLineDash([.1, 7]); g.lineWidth = 3.600; g.stroke(); g.setLineDash([]); } g.globalAlpha = ga;
  }
  private mark(g: CanvasRenderingContext2D, m: Mark, s: HudState, sx: any, sy: any, ox: number, oy: number, dpr: number, py: number) {
    const D = Math.hypot(m.x - s.p[0], m.z - s.p[2]); if (D > m.dist) return; let x = sx(m.x, m.z), y = sy(m.x, m.z); const pad = 13, inX = x > pad && x < cliff(y) - pad - 2, inY = y > Y0 + pad && y < H - pad; let edge = false; if (!inX || !inY) { if (!m.clamp) { if (x < -8 || y < Y0 - 8 || y > H + 8 || x > cliff(Math.min(H, Math.max(Y0, y))) + 8) return; } else { const c = clampTo(ox, oy, x, y, pad); x = c[0]; y = c[1]; edge = true; } }
    const size = m.kind === 'story' ? 19 : m.kind === 'unit' ? 17 : m.kind === 'person' ? 15 : 16; const im = sprite(m.icon, m.color, m.kind, size, dpr), q = im.width / dpr; if (m.pulse) { const a = (this.t * 1.1 + m.prio * .13) % 1; g.beginPath(); g.arc(x, y, 6 + a * 13, 0, 7); g.strokeStyle = m.color; g.lineWidth = 2; const ga = g.globalAlpha; g.globalAlpha = ga * (1 - a) * .9; g.stroke(); g.globalAlpha = ga; }
    if (m.kind === 'unit' && (m.ref.yaw !== undefined || m.ref.heading !== undefined)) { g.save(); g.translate(x, y); g.rotate(Math.PI - (m.ref.yaw ?? m.ref.heading) + this.rot); g.drawImage(im, -q / 2, -q / 2, q, q); g.restore(); } else { const ga = g.globalAlpha; if (edge) g.globalAlpha = ga * .92; g.drawImage(im, x - q / 2, y - q / 2, q, q); g.globalAlpha = ga; } if (m.h && !edge && Math.abs(m.y - py) > 3.2 && Math.abs(m.y) > .001) { g.fillStyle = m.color; g.beginPath(); const up = m.y > py ? -1 : 1, a = x + size * .72; g.moveTo(a - 3.500, y - up * 2.500); g.lineTo(a, y + up * 3.500); g.lineTo(a + 3.500, y - up * 2.500); g.fill(); }
  }
  /** the player: a small paraglider wing flying in walking direction */
  private me(g: CanvasRenderingContext2D, s: HudState, x: number, y: number, rot: number) { g.save(); g.translate(x, y); g.rotate(Math.PI - s.yaw + rot); g.lineJoin = 'round'; g.beginPath(); g.moveTo(0, -15); g.lineTo(11, 11); g.lineTo(0, 4.600); g.lineTo(-11, 11); g.closePath(); g.lineWidth = 5.500; g.strokeStyle = 'rgba(8,21,23,.92)'; g.stroke(); g.fillStyle = s.who === 'teo' ? '#7fd0c8' : getVar('--aji'); g.fill(); g.restore(); }
  private cliffLine(g: CanvasRenderingContext2D, s: HudState) { const lv = s.wanted.level, a = Math.min(1, this.water / 30); g.beginPath(); g.moveTo(cliff(Y0) + 1, Y0 + 3); g.lineTo(cliff(H) - 3, H - 8); g.lineWidth = 2; g.strokeStyle = 'rgba(236,226,204,.5)'; g.stroke(); if (a < .02) return; const ga = g.globalAlpha; for (let i = 1; i <= 5; i++) { const y = H - LV[i], x = cliff(y), on = lv >= i; g.beginPath(); g.moveTo(x - 1, y); g.lineTo(x - (on ? 13 : 8), y); g.lineWidth = on ? 3 : 2; g.globalAlpha = ga * a * (on ? 1 : .55); g.strokeStyle = on ? (s.wanted.seen ? getVar('--coral') : getVar('--sand')) : getVar('--sand'); g.stroke(); } g.globalAlpha = ga; }
  private north(g: CanvasRenderingContext2D, rot: number, ox: number, oy: number) { const dx = Math.sin(rot), dy = -Math.cos(rot), c = clampTo(ox, oy, ox + dx * 900, oy + dy * 900, 1); g.save(); g.translate(c[0], c[1]); g.beginPath(); g.arc(0, 0, 8.500, 0, 7); g.fillStyle = 'rgb(8,21,23)'; g.fill(); write(g, 'N', `800 12.5px 'Garua Text'`, getVar('--sand'), 0, .8, this.cv.k * unit, .5); g.restore(); }
  /** next turn: only while driving with a route */
  private nextTurn(g: CanvasRenderingContext2D, s: HudState, u: number) { const t = this.gps.turn; if (!t || !s.veh || t.dist > 450) return; const y = Y0 + 1, x = 1, wd = Math.min(TOP - 2, 270); g.save(); this.outline(g, .5); g.clip(); g.fillStyle = 'rgba(8,21,23,.84)'; g.fillRect(x, y, FOOT, 30); g.restore(); drawIcon(g, TURN_ICON[t.turn], 19, y + 15.500, 19, getVar('--aji')); const pk = this.cv.k * u, dx = 36 + write(g, dist(Math.max(5, Math.round(t.dist / 5) * 5)), `condensed 800 18.5px 'Garua Text'`, getVar('--sand'), 36, y + 16.500, pk, 0, 14) + 9, F = `condensed 600 17px 'Garua Text'`; write(g, fits(shortName(t.name), F, wd - dx), F, 'rgba(236,226,204,.86)', dx, y + 16.500, pk, 0, 14); }
  private wind(g: CanvasRenderingContext2D, s: HudState, rot: number) { const w = s.air.wind; if (!w) return; const a = Math.atan2(w[0], w[2] ?? w[1]), sp = Math.hypot(w[0], w[2] ?? w[1]); g.save(); g.translate(30, H - 28); g.rotate(Math.PI - a + rot); g.strokeStyle = getVar('--mar'); g.lineWidth = 3; g.beginPath(); g.moveTo(0, 11); g.lineTo(0, -10); g.moveTo(-6, -3); g.lineTo(0, -11); g.lineTo(6, -3); g.stroke(); g.restore(); write(g, `${num(sp * 3.6)} km/h`, `condensed 700 15.5px 'Garua Text'`, getVar('--sand'), 48, H - 27, this.cv.k * unit, 0, 14); }
  // ---------------------------------------------------------------- inside a building
  private rooms(g: CanvasRenderingContext2D, s: HudState, F: Floor, ox: number, oy: number, k: number, rot: number) { const ga = g.globalAlpha; g.save(); g.globalAlpha = ga * this.inA; g.fillStyle = 'rgba(8,21,23,.72)'; g.fillRect(0, Y0, FOOT, MH); g.translate(ox, oy); g.rotate(rot); g.scale(k, k); g.translate(-s.p[0], -s.p[2]); F.draw(g, k, s.room?.room); g.restore(); }
  private level(g: CanvasRenderingContext2D, s: HudState, F: Floor) { const n = storey.level, t = tr(n === 0 ? l('Planta baja', 'Ground floor') : l(`Piso ${n + 1}`, `Floor ${n + 1}`)), r = F.name(s.room?.room), q = r ? tr(r) : '', A = `condensed 800 16.5px 'Garua Text'`, B = `condensed 600 16.5px 'Garua Text'`, a = wide(t, A), b = q ? wide(q, B) + 9 : 0, pk = this.cv.k * unit; g.fillStyle = 'rgba(8,21,23,.88)'; g.fillRect(1, H - 27, a + b + 20, 26); write(g, t, A, getVar('--sand'), 10, H - 13, pk, 0, 14); if (q) write(g, q, B, 'rgba(236,226,204,.86)', 10 + a + 9, H - 13, pk, 0, 14); }
  // ---------------------------------------------------------------- sea
  private rise(s: HudState, dt: number) {
    const w = s.wanted, lv = Math.max(0, Math.min(5, w.level)); if (lv !== this.lastLevel) { if (lv > this.lastLevel) this.surge = 1; this.lastLevel = lv; } this.surge = Math.max(0, this.surge - dt * .8); let goal = LV[lv]; if (lv > 0 && lv < 5 && w.state !== 'search') goal += (LV[lv + 1] - LV[lv]) * Math.max(0, Math.min(1, w.heat)) * .8; if (w.state === 'search') goal = 12 + (LV[lv] - 12) * Math.pow(Math.max(0, Math.min(1, w.left)), .8); if (w.state === 'called' && lv === 0) goal = 16;
    this.water += (goal + this.surge * 9 - this.water) * Math.min(1, dt * (goal > this.water ? 2.600 : 1.500)); if (this.water < .3 && goal === 0) { this.water = 0; return; } this.coral += ((w.seen || w.state === 'arrest' ? 1 : 0) - this.coral) * Math.min(1, dt * 4);
  }
  private sea(g: CanvasRenderingContext2D, s: HudState) {
    if (!this.water) return; const w = s.wanted;
    const y0 = H - this.water, agit = 2.2 + this.coral * 2.600 + this.surge * 5, t = this.t; const crest = (x: number, o: number, m: number) => y0 + o + (Math.sin(x * .031 - t * (1.5 + this.coral)) * agit * m + Math.sin(x * .071 + t * 1.100 + o) * agit * .42 * m) * (1 + 1.300 * Math.max(0, 1 - (x - cliff(y0)) / 46)); const X1 = 612, a = Math.min(1, this.water / 26);
    const body = g.createLinearGradient(cliff(y0), 0, X1, 0), c1 = this.coral > .5 ? '58,30,30' : '9,38,46'; body.addColorStop(0, `rgba(${c1},${.86 * a})`); body.addColorStop(.45, `rgba(${c1},${.6 * a})`); body.addColorStop(1, `rgba(${c1},0)`); const x0 = cliff(y0) - 20; g.beginPath(); g.moveTo(x0, H); g.lineTo(x0, crest(x0, 0, 1)); for (let x = x0; x <= X1; x += 7) g.lineTo(x, crest(x, 0, 1)); g.lineTo(X1, H); g.closePath(); g.fillStyle = body; g.fill();
    const tone = this.coral > .5 ? getVar('--coralc') : w.state === 'called' ? getVar('--sandc') : getVar('--marc'); const ln = (o: number, lw: number, al: number, m: number, end: number) => { if (y0 + o > H - 3) return; const gr = g.createLinearGradient(cliff(y0), 0, end, 0); gr.addColorStop(0, `rgb(${tone} / ${al * a})`); gr.addColorStop(.6, `rgb(${tone} / ${al * a * .8})`); gr.addColorStop(1, `rgb(${tone} / 0)`); g.beginPath(); for (let x = x0; x <= end; x += 7) { const y = crest(x, o, m); x === x0 ? g.moveTo(x, y) : g.lineTo(x, y); } g.lineWidth = lw; g.strokeStyle = gr; g.stroke(); }; g.lineJoin = 'round'; g.lineCap = 'butt'; ln(0, 3.400, 1, 1, X1); ln(11, 2.200, .5, .8, X1 - 40); ln(23, 1.800, .32, .6, X1 - 90); ln(37, 1.500, .22, .45, X1 - 140); ln(54, 1.200, .15, .35, X1 - 180);
  }
  // ---------------------------------------------------------------- health, armour, stamina
  private vitals(s: HudState, dt: number) { const f = (L: Line, v: number, idle: boolean, keep: number) => { if (Math.abs(v - L.seen) > .004) { L.hold = keep; L.seen = v; } L.v += (v - L.v) * Math.min(1, dt * 14); if (L.lag < v) L.lag = v; else if (L.hold < keep - .6) L.lag += (v - L.lag) * Math.min(1, dt * 3.500); if (L.hold > 0) L.hold -= dt; const on = this.showAll || !idle || L.hold > 0; L.a += ((on ? 1 : 0) - L.a) * Math.min(1, dt * (on ? 9 : 2.500)); }; const tense = s.wanted.level > 0 || s.aiming > .5; f(this.hp, s.hp, s.hp > .985 && !tense, 5); f(this.ar, s.armor, s.armor < .01 || !tense, 5);
    // Guarding, striking and dodging draw on a different reserve than running.
    const w = s.arms, breath = s.breath < .999;
    const fight = s.mode === 'foot' && w?.kind === 'melee' && w.stamina != null &&
      (w.guardHeld || w.guard || w.lock || w.charge > 0 || w.counter || w.stamina < .999);
    const value = breath ? s.breath : fight ? Math.max(0, Math.min(1, w.stamina)) : s.stamina;
    f(this.st, value, !breath && !fight && value > .985 && s.energy <= 0, 1.5); this.zesty = !breath && !fight && s.energy > 0;
    this.rev = breath ? 1 : 0;
  }
  private strata(g: CanvasRenderingContext2D, s: HudState) {
    const bar = (y: number, h0: number, L: Line, col: string, len: number, warn: boolean) => { if (L.a < .02) return; const s0 = this.mapA > .3 ? 1 : 0, x = s0 ? cliff(y) + 15 : 4, sk = h0 * SL; g.globalAlpha = L.a; const shp = (a: number, b: number) => { g.beginPath(); g.moveTo(x + a, y); g.lineTo(x + b, y); g.lineTo(x + b + sk, y + h0); g.lineTo(x + a + sk, y + h0); g.closePath(); }; shp(-2, len + 2); g.lineWidth = 3; g.strokeStyle = 'rgba(8,21,23,.55)'; g.stroke(); g.fillStyle = 'rgba(8,21,23,.72)'; g.fill(); if (L.lag > L.v + .004) { shp(len * L.v, len * L.lag); g.fillStyle = getVar('--coral'); g.fill(); } if (L.v > .002) { shp(0, Math.max(1.500, len * L.v)); g.fillStyle = warn && Math.sin(this.t * 9) > 0 ? getVar('--coral') : col; g.fill(); } g.globalAlpha = 1; };
    bar(H - 11, 8, this.hp, s.hp < .28 ? getVar('--coral') : getVar('--sand'), 206, s.hp < .28); bar(H - 21, 5, this.ar, getVar('--mar'), 206, false); bar(H - (this.ar.a > .05 ? 29 : 19), 4, this.st, this.rev ? getVar('--mar') : this.zesty ? getVar('--hoja') : getVar('--aji'), 206, !!this.rev && s.breath < .3);
  }
  // ---------------------------------------------------------------- words
  private words(s: HudState, dt: number, u: number, off: boolean) {
    // street and quarter: when they change and stay changed for a moment
    this.quiet -= dt; if (s.street !== this.lastStreet || s.zone !== this.lastZone) { const zoneNew = s.zone !== this.lastZone; if (this.quiet <= 0 || zoneNew) { this.lastStreet = s.street; this.lastZone = s.zone; if (s.street || s.zone) { this.placeT = zoneNew ? 6.500 : 4.200; this.quiet = 2.500; } } } if (this.placeT > 0) this.placeT -= dt; const pOn = !off && (this.placeT > 0 || this.showAll) && !s.cutscene; cls(this.place, 'on', pOn); if (pOn) { text(this.pn, s.street || s.zone); const w = SKY[s.weather] ?? SKY.clear; text(this.pz, `${s.street && s.zone ? s.zone + '   ' : ''}${hhmm(s.tod)}   ${num(s.temp)}°, ${tr(l(w[0], w[1]))}`); } css(this.place, 'bottom', `${((this.mapA > .3 ? MH : 0) + 18) * u}px`);
    const zOn = !off && s.energy > 0 && !s.cutscene && !s.wanted.level && s.wanted.state !== 'called'; cls(this.zest, 'on', zOn); if (zOn) { text(this.zt, tr(l('Con energía', 'Energised'))); text(this.zn, clock(s.energy)); }
    const w = s.wanted, lv = Math.max(0, Math.min(5, w.level)), tOn = !off && (lv > 0 || w.state === 'called'); cls(this.tide, 'on', tOn); cls(this.tide, 'seen', w.seen); const y = this.water; if (tOn) { text(this.tb, lv ? tr(l(DEPTH[lv][0], DEPTH[lv][1])) : tr(l('Alguien está llamando', 'Someone is calling it in'))); text(this.ts, tr(this.subLine) || tr(stateLine(s))); css(this.tide, 'transform', `translate(${((cliff(H - y) - 386 + 30) * u).toFixed(1)}px, ${(-(y + 13) * u).toFixed(1)}px)`); }
    if (Number.isNaN(this.money)) this.money = s.money; if (Math.abs(s.money - this.money) > .004) { const d = s.money - this.money; this.money = s.money; if (this.moneyT <= 4.2) this.spent(d, this.moneyT > 0 ? this.why : null); } if (this.moneyT > 0) this.moneyT -= dt; const mOn = !off && (this.moneyT > 0 || this.showAll); cls(this.purse, 'on', mOn); if (mOn) { text(this.pm, soles(s.money)); text(this.pd, this.moneyT > 0 && this.moneyD ? soles(this.moneyD, true) : ''); cls(this.pd, 'neg', this.moneyD < 0); text(this.pw, this.moneyT > 0 ? tr(this.why) : ''); const yy = (tOn ? y + 66 : 36); css(this.purse, 'transform', `translate(${((this.mapA > .3 ? cliff(H - yy) - 394 + 26 : -390) * u).toFixed(1)}px, ${(-(yy - 36) * u).toFixed(1)}px)`); } if (this.moneyT <= 0) { this.moneyD = 0; this.why = null; }
  }
  announce() { this.placeT = 6; } get ppmNow() { return this.ppm; }
}
/** what the police know right now, in plain words */
export function stateLine(s: HudState): { es: string; en: string } {
  const w = s.wanted, n = w.units.length; if (w.state === 'arrest') return l('Quédate quieto', 'Hold still') as any; if (w.state === 'called' && !w.level) return l('La policía todavía no sabe nada', 'The police know nothing yet') as any; if (w.seen) return (n > 1 ? l(`${n} patrullas te ven`, `${n} patrols see you`) : l('Te están viendo', 'They can see you')) as any; if (w.state === 'search') return (w.left > .62 ? l('Te buscan por la zona', 'Searching the area') : w.left > .3 ? l('Te perdieron de vista', 'They lost sight of you') : l('Ya se están cansando', 'They are losing patience')) as any; return l('Patrulla en camino', 'Patrol on its way') as any;
}
/** from the centre towards x, y until the inner outline of the panel */
function clampTo(ox: number, oy: number, x: number, y: number, pad: number): [number, number] { const dx = x - ox, dy = y - oy; let k = 1; const t = (v: number) => { if (v >= 0 && v < k) k = v; }; if (dx < 0) t((pad - ox) / dx); if (dy < 0) t((Y0 + pad - oy) / dy); if (dy > 0) t((H - pad - oy) / dy); const den = dx - dy * SL; if (den > 0) t((cliff(oy) - pad * 1.06 - ox) / den); return [ox + dx * k, oy + dy * k]; }
