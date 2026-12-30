/** Bottom right: what is in the hands, the vehicle, the wing. Everything appears only while it says something. */
import type { Ctx } from '../../core/types';
import type { HudState } from '../state';
import { Canvas, bi, cls, css, fill, h, setL, show, text } from '../core/dom';
import { armIcon, icon } from '../core/icons';
import { glyph, type Binds } from '../core/binds';
import { l, num, tr } from '../core/lang';
import { unit } from '../core/scale';
import { ammoAdvice } from '../../combat/magazine';
import { getVar } from './top';
export class Cluster {
  el = h('div.br');
  // weapon
  private gun = h('div.stat.gun'); private ga = h('div'); private gb = h('b'); private gr = h('span'); private gm = h('div.am', this.gb, this.gr); private gn = h('div.nm'); private gk = h('div.do'); private gks = ''; private wid = ''; private gT = 0; private mag = -1;
  // vehicle
  private rv = h('div.rv', h('u'), icon('left'), bi(l('Reversa', 'Reverse')));
  private car = h('div.stat.car'); private cv = new Canvas(); private sp = h('b'); private gear = h('span.gr'); private cn = h('div.nm'); private lamps: Record<string, SVGElement> = {}; private vid = -1; private nT = 0; private kmh = 0; private rpm = 0; private blink = 0; private red = 6500; private idle = 800;
  // wing
  private fly = h('div.stat.fly'); private fa = h('b'); private fl = h('div.ln'); private fs = h('div.ln'); private fw = h('div.ln.warn'); private fc = new Canvas(); private trace: number[] = []; private vs: number[] = []; private tT = 0;
  constructor(private c: Ctx, private binds: Binds) {
    this.gun.append(this.ga, this.gm, this.gn, this.gk); const lp = h('div.lamps'); for (const [k, ic, cl] of [['left', 'left', 'g'], ['low', 'beam', 'g'], ['high', 'beam', 'b'], ['siren', 'siren', 'b'], ['engine', 'engine', 'r'], ['brake', 'handbrake', 'r'], ['lock', 'lock', 'a'], ['right', 'right', 'g']] as const) { const e = icon(ic, cl); this.lamps[k] = e; lp.append(e); }
    this.car.append(this.rv, lp, this.cv.el, h('div.sp', this.gear, this.sp, h('span', 'km/h')), this.cn); this.fly.append(this.fc.el, h('div.al', this.fa, h('span', 'm')), this.fl, this.fs, this.fw); setL(this.fw, l('Pierde sustentación', 'Losing lift')); this.el.append(this.gun, this.car, this.fly);
  }
  update(s: HudState, dt: number, off: boolean) { this.weapon(s, dt, off); this.vehicle(s, dt, off); this.wing(s, dt, off); }
  private weapon(s: HudState, dt: number, off: boolean) {
    const w = s.arms; if (!w) { show(this.gun, false); return; } const id = w.weapon ?? '', bare = !id || id === 'fists' || id === 'unarmed'; if (id !== this.wid || w.mag !== this.mag) { if (id !== this.wid && !bare) { fill(this.ga, armIcon(w.icon ?? id)); this.gT = 3.500; } else if (w.mag !== this.mag) this.gT = 3.500; this.wid = id; this.mag = w.mag; } if (this.gT > 0) this.gT -= dt; const on = !off && !bare && (this.gT > 0 || w.show || w.aim > .1 || w.reload > 0) && !s.air; show(this.gun, on); if (!on) return; setL(this.gn, l(w.es ?? id, w.en ?? w.es ?? id));
    const gun = w.kind === 'gun' || (!w.kind && (w.aimStyle === 'pistol' || w.aimStyle === 'long'));
    const count = (gun || w.kind === 'throw') && w.mag != null && w.mag >= 0;
    css(this.gm, 'display', count ? 'flex' : 'none');
    text(this.gb, count ? w.mag : '');
    text(this.gr, count && gun && !w.infinite ? num(w.reserve ?? 0) : '');
    cls(this.gm, 'low', count && w.mag === 0);
    cls(this.gun, 're', gun && w.reload > 0 && w.reload < 1);
    this.advice(w, gun);
    css(this.gun, 'right', s.veh ? `${27 * unit * 10}px` : '0px');
  }
  /** under the weapon: what to do about a magazine that is running out */
  private advice(w: any, gun: boolean) {
    const reloading = w.reload > 0 && w.reload < 1, left = w.reserve ?? 0;
    const k = !gun ? '' : ammoAdvice(w.mag ?? 0, w.magSize ?? 0, left, reloading, !!w.infinite);
    const sig = k && k + this.c.input.lastDevice + this.binds.codes('reload')[0];
    if (sig === this.gks) return;
    this.gks = sig;
    cls(this.gk, 'none', k === 'none');
    fill(this.gk, k === 'reload' ? glyph(this.binds, this.c.input, 'reload') : null,
      k ? bi(k === 'reload' ? l('Recarga', 'Reload') : k === 'busy' ? l('Recargando', 'Reloading') : l('Sin munición', 'No ammunition')) : null);
  }
  /** Braking and reversing are the same key. While the car slows down the sign fills up, and lights as soon as reverse is in. */
  private reversing(v: any, dt: number) {
    const I = this.c.input, sp = v.speed ?? 0, back = I.held(I.lastDevice === 'pad' ? 'aim' : 'back');
    const inR = v.type !== 'heli' && (v.gear < 0 || sp < -.3);
    const near = !inR && back && sp < 5 && sp > -.3 && v.type !== 'heli';
    this.rk += ((inR ? 1 : near ? Math.max(.06, 1 - Math.max(0, sp) / 5) : 0) - this.rk) * Math.min(1, dt * 14);
    cls(this.rv, 'near', near); cls(this.rv, 'in', inR);
    css(this.rv.firstElementChild as HTMLElement, 'transform', `scaleX(${(inR ? 1 : this.rk).toFixed(2)})`);
  }
  private rk = 0;
  private vehicle(s: HudState, dt: number, off: boolean) {
    const v: any = s.veh; if (!v || off || s.seat > 0) { show(this.car, false); this.vid = -1; return; } const S = v.spec ?? {}, bike = S.cls === 'bicycle' || S.type === 'bicycle'; if (v.id !== this.vid) { this.vid = v.id; this.nT = 5; const e = S.engine ?? {}; this.red = e.redline ?? e.maxRpm ?? e.rpmMax ?? 6500; this.idle = e.idle ?? e.idleRpm ?? 800; text(this.cn, [S.make, S.model ?? S.name].filter(Boolean).join(' ') || S.name || ''); css(this.cv.el, 'display', bike || S.type === 'boat' ? 'none' : 'block'); } if (this.nT > 0) this.nT -= dt; css(this.cn, 'opacity', String(Math.max(0, Math.min(1, this.nT))));
    show(this.car, true); this.reversing(v, dt); this.kmh += (Math.abs(v.speed ?? 0) * 3.6 - this.kmh) * Math.min(1, dt * 12); text(this.sp, Math.round(this.kmh)); const g = v.gear; text(this.gear, bike || g === undefined ? '' : g < 0 ? 'R' : g === 0 ? 'N' : g); this.blink = (this.blink + dt * 1.500) % 1; const bl = this.blink < .55, ind = v.indicators ?? 0, L = this.lamps, set = (k: string, on: boolean) => cls(L[k], 'on', !!on); set('left', (ind === -1 || ind === 2) && bl); set('right', (ind === 1 || ind === 2) && bl); set('low', v.headlights === 1); set('high', v.headlights === 2); set('siren', v.siren); set('brake', v.ctrl?.handbrake > .5 || v.handbrake); set('engine', (v.hp ?? 100) < 45); set('lock', v.locked && !v.engineOn);
    if (this.cv.el.style.display !== 'none') { const u = unit, W = 244, H = 34, cv = this.cv; cv.size(W * u, H * u); const x = cv.begin(); x.scale(u, u); const f = Math.max(0, Math.min(1.040, ((v.rpm ?? 0) - this.idle * .6) / (this.red - this.idle * .6))); this.rpm += (f - this.rpm) * Math.min(1, dt * 18); const N = 30, fuel = v.fuel; for (let i = 0; i < N; i++) { const q = (i + .5) / N, h0 = 8 + 24 * Math.pow(q, 1.700), px = 10 + i * 7.700, on = q <= this.rpm, hot = q > .86; x.beginPath(); x.moveTo(px + h0 * .364, H - h0); x.lineTo(px + h0 * .364 + 4.600, H - h0); x.lineTo(px + 4.600, H); x.lineTo(px, H); x.closePath(); x.fillStyle = on ? (hot ? getVar('--coral') : getVar('--sand')) : hot ? 'rgba(234,90,67,.4)' : 'rgba(8,21,23,.55)'; x.fill(); } void fuel; }
  }
  private wing(s: HudState, dt: number, off: boolean) {
    const a = s.air; if (!a || off) { show(this.fly, false); this.trace.length = 0; this.vs.length = 0; return; } show(this.fly, true); const alt = a.alt ?? s.p[1], vz = a.vario ?? 0; text(this.fa, Math.round(alt)); text(this.fl, `${tr(l('Sobre el suelo', 'Above ground'))} ${Math.max(0, Math.round(a.agl ?? 0))} m`); text(this.fs, `${vz >= 0 ? '+' : '−'}${Math.abs(vz).toFixed(1)} m/s     ${Math.round((a.airspeed ?? 0) * 3.6)} km/h`); css(this.fs, 'color', vz > .15 ? getVar('--good') : vz < -2.200 ? getVar('--coral') : ''); css(this.fw, 'display', a.state === 'stall' || a.state === 'collapse' ? 'block' : 'none');
    if ((this.tT -= dt) <= 0) { this.tT = .25; this.trace.push(alt); this.vs.push(vz); if (this.trace.length > 120) { this.trace.shift(); this.vs.shift(); } } const u = unit, W = 250, H = 74, cv = this.fc; cv.size(W * u, H * u); const g = cv.begin(); g.scale(u, u); const T = this.trace; if (T.length < 2) return; let lo = Math.min(...T), hi = Math.max(...T); const mid = (lo + hi) / 2, sp = Math.max(24, hi - lo) * .6; lo = mid - sp; hi = mid + sp; const x = (i: number) => W - 9 - (T.length - 1 - i) * 1.980, y = (v: number) => H - 6 - (v - lo) / (hi - lo) * (H - 14); g.lineWidth = 3.200; g.lineCap = 'round'; for (let i = 1; i < T.length; i++) { const up = this.vs[i] > .15; g.beginPath(); g.moveTo(x(i - 1), y(T[i - 1])); g.lineTo(x(i), y(T[i])); g.globalAlpha = Math.min(1, .15 + i / 50 + (120 - T.length) / 200); g.strokeStyle = up ? getVar('--good') : getVar('--sand'); g.stroke(); } g.globalAlpha = 1; const X = x(T.length - 1), Y = y(alt); g.save(); g.translate(X, Y); g.scale(.62, .62); g.beginPath(); g.moveTo(-13, 3); g.quadraticCurveTo(0, -15, 13, 3); g.quadraticCurveTo(0, -5, -13, 3); g.fillStyle = getVar('--aji'); g.fill(); g.restore();
  }
}
