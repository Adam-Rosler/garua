/** Photo mode: the lens lives in ctx.camera.photo (player system), this is its body: values on a ruler, guides, looks, frames, shutter. */
import type { Ui } from '../index';
import { anim, bi, Canvas, clear, cls, css, h, setL, show } from '../core/dom';
import { l, num, tr, type L, type Txt } from '../core/lang';
import { sfx } from '../core/sound';
import { unit } from '../core/scale';
import { getVar } from '../hud/top';
import { FRAMES, LOOKS } from '../phone/photos';
import { Sheet } from './kit';
interface Dial { t: L; stops: number[]; get(): number; set(v: number): void; fmt(v: number): string; free?: boolean }
const MOVES = new Set(['fwd', 'back', 'left', 'right', 'sprint', 'jump', 'crouch']);
const mm = (deg: number) => 12 / Math.tan(deg * Math.PI / 360), deg = (f: number) => Math.atan(12 / f) * 360 / Math.PI;
export class PhotoSheet extends Sheet {
  pauses = false; cursor = false; wrap = true;
  // X is Reset here. A keyboard Space still moves the free camera up.
  mask = (a: string) => MOVES.has(a) && !(a === 'jump' && (this.c.input.pad?.buttons[2]?.value ?? 0) > .5);
  look = true; quiet = false; sound = null; private list = h('div.dials'); private rows: { b: HTMLElement; v: HTMLElement; d: Dial }[] = []; private ruler = new Canvas('ruler'); private grid = new Canvas('gridl'); private flash = h('div.flash'); private print = h('div.print'); private guides = 0; private hidden = false; private busy = false; private pos = 0; private sig = ''; private off = false;
  constructor(ui: Ui) {
    super(ui, 'photo', 'photo'); const P = this.ph; const ph = ui.phone.photos; ph.develop(ui.c, 'none'); ph.frame = 'full'; const E = (a: number[]) => a; const D: Dial[] = [
      { t: l('Lente', 'Lens'), stops: E([12, 14, 16, 18, 21, 24, 28, 35, 40, 50, 65, 85, 105, 135, 180, 220]), get: () => mm(P.fov), set: v => { P.fov = deg(v); }, fmt: v => `${Math.round(v)} mm` },
      { t: l('Enfoque', 'Focus'), stops: [0, .4, .6, .9, 1.3, 1.8, 2.5, 3.5, 5, 7, 10, 15, 22, 35, 60, 120, 300], get: () => P.focus, set: v => { P.focus = v; }, fmt: v => v ? `${num(v, v < 5 ? 1 : 0)} m` : tr(l('Automático', 'Automatic')) },
      { t: l('Diafragma', 'Aperture'), stops: [1.2, 1.4, 1.8, 2, 2.8, 4, 5.6, 8, 11, 16], get: () => P.aperture, set: v => { P.aperture = v; }, fmt: v => `f/${num(v, v % 1 ? 1 : 0)}` },
      { t: l('Exposición', 'Exposure'), stops: Array.from({ length: 19 }, (_, i) => (i - 9) / 3), get: () => P.exposure, set: v => { P.exposure = v; }, fmt: v => `${v > .01 ? '+' : v < -.01 ? '−' : ''}${num(Math.abs(v), 1)}` },
      { t: l('Inclinación', 'Tilt'), stops: Array.from({ length: 61 }, (_, i) => i - 30), get: () => P.roll * 180 / Math.PI, set: v => { P.roll = v * Math.PI / 180; }, fmt: v => `${v > .4 ? '+' : v < -.4 ? '−' : ''}${Math.abs(Math.round(v))}°` },
      { t: l('Revelado', 'Look'), stops: LOOKS.map((_, i) => i), get: () => LOOKS.findIndex(x => x.id === ph.look), set: v => ph.develop(this.c, LOOKS[v].id), fmt: v => tr(LOOKS[v].name) },
      { t: l('Formato', 'Format'), stops: FRAMES.map((_, i) => i), get: () => FRAMES.findIndex(x => x.id === ph.frame), set: v => { ph.frame = FRAMES[v].id; }, fmt: v => tr(FRAMES[v].name) },
      { t: l('Guías', 'Guides'), stops: [0, 1, 2], get: () => this.guides, set: v => { this.guides = v; }, fmt: v => tr([l('No', 'Off'), l('Tercios', 'Thirds'), l('Diagonales', 'Diagonals')][v]) },
      { t: l('Protagonista', 'Lead'), stops: [0, 1], get: () => P.hideLead ? 1 : 0, set: v => { P.hideLead = !!v; }, fmt: v => tr(v ? l('Fuera de foto', 'Out of the picture') : l('En la foto', 'In the picture')) }];
    for (const d of D) { const v = h('b'); const b = h('button.dl', { 'data-nav': '', 'data-adj': '', onclick: () => void this.shoot() }, h('span', bi(d.t)), v); b.addEventListener('adj', (e: any) => this.turn(d, e.detail)); this.rows.push({ b, v, d }); this.list.append(b); }
    this.el.append(this.grid.el, this.list, this.ruler.el, this.flash, this.print); this.hints([['ok', l('Disparar', 'Shoot')], ['nav', l('Elegir valor', 'Pick a value')], ['x', l('Volver a cero', 'Reset'), () => this.reset()], ['hide', l('Ocultar', 'Hide'), () => this.hide()], ['back', l('Salir', 'Leave'), () => this.back()]]);
  }
  private get ph(): any { return (this.c as any).camera.photo; }
  mouse(e: MouseEvent) { if (e.button === 0) { e.preventDefault(); void this.shoot(); } else if (e.button === 2) this.hide(); } private ev0: number | null = null; private get post(): any { return (this.c.gfx as any)?.post; } private zoom = (e: WheelEvent) => { this.turn(this.rows[0].d, -Math.sign(e.deltaY)); };
  open() { super.open(); this.ev0 = this.post?.exposure ?? null; addEventListener('wheel', this.zoom, { passive: true }); }
  protected onClose() { if (this.ev0 !== null) this.post.exposure = this.ev0; removeEventListener('wheel', this.zoom); this.ui.phone.photos.plain(this.c); if (this.ph.active && !this.off) this.leave(); }
  /** the player system ended the mode itself (K, hit, …) */
  ended() { this.off = true; this.close(); }
  private leave() { const cam: any = (this.c as any).camera; if (cam.free?.toggle) cam.free.toggle(false); else this.ph.active = false; }
  private turn(d: Dial, s: number) { const v = d.get(); let i = 0, b = 1e9; d.stops.forEach((x, k) => { const e = Math.abs(x - v); if (e < b) { b = e; i = k; } }); const on = Math.abs(d.stops[i] - v) < 1e-3 + Math.abs(v) * .004; let j = on ? i + s : s > 0 ? (d.stops[i] > v ? i : i + 1) : (d.stops[i] < v ? i : i - 1); j = Math.max(0, Math.min(d.stops.length - 1, j)); if (Math.abs(d.stops[j] - v) < 1e-6) return; d.set(d.stops[j]); sfx(this.c, 'slider'); }
  private reset() { const P = this.ph; P.fov = deg(28); P.focus = 0; P.aperture = 2.8; P.exposure = 0; P.roll = 0; P.hideLead = false; this.guides = 0; this.ui.phone.photos.develop(this.c, 'none'); this.ui.phone.photos.frame = 'full'; sfx(this.c, 'ok'); }
  private hide() { this.hidden = !this.hidden; cls(this.el, 'bare', this.hidden); }
  key(e: KeyboardEvent) { const k = e.code; if (k === 'KeyX') { if (!e.repeat) this.reset(); return true; } if (k === 'KeyC' && e.shiftKey || k === 'KeyH') { if (!e.repeat) this.hide(); return true; } if (k === 'Enter' || k === 'KeyF') { if (!e.repeat) void this.shoot(); return true; } if (k === 'KeyK') { this.close(); return true; } if (/^(Key[WASD]|Space|KeyC|Shift)/.test(k)) { this.c.input.press(k); return true; } }
  pad(b: number) { if (b === 0 || b === 7) { if (b === 7) void this.shoot(); return b === 7; } if (b === 2) { this.reset(); return true; } if (b === 3) { this.hide(); return true; } if (b === 4) { this.turn(this.rows[0].d, -1); return true; } if (b === 5) { this.turn(this.rows[0].d, 1); return true; } if (b === 9) { this.close(); return true; } }
  private async shoot() { if (this.busy) return; this.busy = true; try { css(this.flash, 'opacity', '1'); sfx(this.c, 'shutter'); const p = this.ph.capture?.(); void anim(this.flash, [{ opacity: 1 }, { opacity: 0 }], .5, { easing: 'ease-out' }); const b = await p; if (!b) this.ui.toast('La foto no salió. Prueba otra vez.', 'The picture did not come out. Try again.', { kind: 'bad' }); } finally { this.busy = false; } }
  /** a small print slides in when the picture is stored */
  proof(src: string) { clear(this.print); this.print.append(h('img', { src }), h('span', bi(l('En tu galería', 'In your gallery')))); show(this.print, true); void anim(this.print, [{ transform: 'translateY(120%) rotate(4deg)' }, { transform: 'none' }], .5); clearTimeout(this.pt); this.pt = setTimeout(() => show(this.print, false), 3200) as any; } private pt = 0;
  update(dt: number) {
    super.update(dt); if (!this.ph.active) { this.ended(); return; } if (this.ev0 !== null) this.post.exposure = this.ev0 + (this.ph.exposure ?? 0); for (const r of this.rows) setL(r.v, r.d.fmt(r.d.get())); const foc = this.rows.find(r => r.b.classList.contains('foc')) ?? this.rows[0], d = foc.d; const u = unit, W = Math.min(760 * u, Math.max(1, innerWidth - 520 * u)), H = 74 * u, cv = this.ruler; cv.size(W, H); const g = cv.begin(); const v = d.get(); let f = 0; for (let i = 0; i < d.stops.length - 1; i++) { const a = d.stops[i], b = d.stops[i + 1]; if (v >= a - 1e-6 && v <= b + 1e-6) { f = i + (b > a ? (v - a) / (b - a) : 0); break; } if (i === d.stops.length - 2) f = v < d.stops[0] ? 0 : d.stops.length - 1; } this.pos += (f - this.pos) * Math.min(1, dt * 16); const st = (d.stops.length > 40 ? 26 : 92) * u; g.textAlign = 'center'; g.shadowColor = `rgb(${getVar('--ink')} / .9)`; g.shadowBlur = 8 * u; d.stops.forEach((x, i) => { const q = W / 2 + (i - this.pos) * st, a = Math.max(0, 1 - Math.abs(q - W / 2) / (W / 2)); if (!a) return; g.globalAlpha = a; const big = d.stops.length <= 40 || i % 5 === 0; g.fillStyle = getVar('--sand'); g.fillRect(q - u, H - (big ? 26 : 15) * u, 2 * u, (big ? 26 : 15) * u); if (big) { g.font = `condensed ${Math.abs(i - this.pos) < .5 ? 800 : 600} ${17 * u}px 'Garua Text'`; g.fillText(d.fmt(x).replace(' mm', '').replace(' m', ''), q, H - 36 * u); } }); g.globalAlpha = 1; g.fillStyle = getVar('--aji'); g.beginPath(); g.moveTo(W / 2 - 7 * u, H); g.lineTo(W / 2 + 7 * u, H); g.lineTo(W / 2, H - 15 * u); g.fill(); g.shadowBlur = 0;
    const R = FRAMES.find(x => x.id === this.ui.phone.photos.frame)!.ratio, w = innerWidth, hh = innerHeight, sig = [w, hh, R, this.guides].join(); if (sig !== this.sig) { this.sig = sig; const G = this.grid; G.size(w, hh); const q = G.begin(); let fw = w, fh = hh; if (R) { if (w / hh > R) fw = hh * R; else fh = w / R; } const x = (w - fw) / 2, y = (hh - fh) / 2; if (R) { q.fillStyle = `rgb(${getVar('--ink')} / .78)`; q.fillRect(0, 0, w, y); q.fillRect(0, y + fh, w, y); q.fillRect(0, y, x, fh); q.fillRect(x + fw, y, x, fh); q.strokeStyle = `rgb(${getVar('--sandc')} / .8)`; q.lineWidth = 1; q.strokeRect(x + .5, y + .5, fw - 1, fh - 1); } if (this.guides) { q.strokeStyle = `rgb(${getVar('--sandc')} / .42)`; q.lineWidth = 1; q.beginPath(); if (this.guides === 1) for (const k of [1 / 3, 2 / 3]) { q.moveTo(x + fw * k, y); q.lineTo(x + fw * k, y + fh); q.moveTo(x, y + fh * k); q.lineTo(x + fw, y + fh * k); } else { q.moveTo(x, y); q.lineTo(x + fw, y + fh); q.moveTo(x + fw, y); q.lineTo(x, y + fh); q.moveTo(x + fw / 2, y); q.lineTo(x + fw / 2, y + fh); q.moveTo(x, y + fh / 2); q.lineTo(x + fw, y + fh / 2); } q.stroke(); } }
  }
}
export type { Txt };
