/** Building blocks of all menus: sheets, rows, sliders, key hints that follow the device, the gliding focus mark. */
import type { Ui } from '../index';
import type { Layer } from '../core/layers';
import { uiGlyph } from '../core/binds';
import { anim, bi, cls, css, fill, h, s, setL, type Kid } from '../core/dom';
import { icon } from '../core/icons';
import { l, tr, type L, type Txt } from '../core/lang';
import { sfx } from '../core/sound';
import { LOGO, mistBand } from '../logo';
import '../css/menu.css';
import '../css/screens.css';
export type HintKey = Parameters<typeof uiGlyph>[1];
export type Hint = [HintKey, Txt, (() => void)?];
/** one screen: element + layer. open() / close() are safe to call twice */
export class Sheet implements Layer {
  el: HTMLElement; pauses = true; cursor = true; nav = true; walk = false; isOpen = false; quiet = false; soft = false; wrap = true; scroll?: Layer['scroll']; mask?: Layer['mask']; protected t = 0; private hs = h('div.hints.foot'); private hset: Hint[] = []; private gone: (() => void)[] = []; sound: 'open' | 'phone' | null = 'open'; /** hides the HUD (default: when it pauses) */ get covers() { return this.pauses; } /** hides the sheets below (small questions and papers lie on top of them) */ solo = true;
  constructor(protected ui: Ui, public id: string, cl = '') { this.el = h('div.scr.sheet' + (cl ? '.' + cl : '')); }
  get c() { return this.ui.c; }
  open() { if (this.isOpen) return; this.isOpen = true; this.t = 0; this.ui.stage.append(this.el); this.ui.layers.push(this); this.ui.sheets.add(this); this.ui.restack(); cls(this.el, 'on', true); void anim(this.el, [{ opacity: 0 }, { opacity: 1 }], .2, { easing: 'linear', fill: 'none' }); if (this.sound) sfx(this.c, this.sound); }
  close() { if (!this.isOpen) return; this.isOpen = false; cls(this.el, 'on', false); this.ui.sheets.delete(this); this.ui.restack(); this.ui.layers.remove(this); this.el.inert = true; const e = this.el; setTimeout(() => { if (!this.isOpen) e.remove(); e.inert = false; }, 240); for (const f of this.gone.splice(0)) f(); this.onClose(); }
  protected onClose() { }
  back() { sfx(this.c, 'back'); this.close(); }
  /** resolves when the sheet closes */
  get closed$() { return new Promise<void>(r => this.gone.push(r)); }
  hints(h0: Hint[]) { this.hset = h0; if (!this.hs.parentElement) this.el.append(this.hs); this.device(); }
  /** key pictures again (keyboard ↔ pad) */
  device() { fill(this.hs, this.hset.map(([k, t, f]) => { const e = h('span', uiGlyph(this.c.input, k), bi(t)); if (f) { e.classList.add('ptr'); e.onclick = f; } return e; })); }
  update(dt: number) { this.t += dt; }
  protected goneWith(f: () => void) { this.gone.push(f); }
}
/** big list with the little paraglider that flies to the chosen line */
export class Fly {
  el = h('div.fly'); private wing = s('svg', { viewBox: '205 -56 108 58', class: 'wing' }, s('path', { d: LOGO.canopy }), s('path', { d: LOGO.lines, class: 'ln' }), s('circle', { cx: LOGO.pilot[0], cy: LOGO.pilot[1], r: 5 })); private y = -1; private v = 0; private to = 0; private on: HTMLElement | null = null; private next = 0; items: HTMLButtonElement[] = [];
  constructor() { this.el.append(this.wing); }
  add(t: Txt, run: () => void, o: { sub?: Txt; first?: boolean; off?: boolean; cl?: string } = {}) { const b = h('button.fi' + (o.cl ? '.' + o.cl : ''), { 'data-nav': '', 'data-first': o.first ? '' : null, 'data-off': o.off ? '' : null, onclick: () => { if (!o.off) run(); } }, h('b', bi(t)), o.sub ? h('small', bi(o.sub)) : null) as HTMLButtonElement; if (o.off) b.classList.add('off'); b.addEventListener('focused', () => { this.on = b; this.next = 0; }); b.addEventListener('blurred', () => { if (this.on === b) this.on = null; }); this.items.push(b); this.el.append(b); return b; }
  update(dt: number, t: number) { const f = this.on; if (f && t >= this.next) { this.next = t + .5; this.to = f.offsetTop + (f.firstChild as HTMLElement).offsetHeight / 2 + 2; if (this.y < 0) this.y = this.to; } const a = (this.to - this.y) * 190 - this.v * 20; this.v += a * Math.min(dt, .03); this.y += this.v * Math.min(dt, .03); css(this.wing, 'opacity', f ? '1' : '0'); css(this.wing, 'transform', `translate(0, ${this.y.toFixed(1)}px) translateY(-58%) rotate(${(-6 + Math.sin(t * 1.3) * 3 - Math.max(-18, Math.min(18, this.v * .05))).toFixed(1)}deg)`); }
}
/** the cliff that carries a menu: right edge with ledges at 70°, swell at its feet */
export function cliff(): { el: SVGElement; step(t: number): void } { const p = s('path', { class: 'swell' }), q = s('path', { class: 'swell b' }); const el = s('svg', { viewBox: '0 0 760 1080', class: 'cliff', preserveAspectRatio: 'none' }, s('path', { d: 'M0 0H738L694 121H706L611 382H626L560 563H576L496 783H512L404 1080H0z' })); const w = s('svg', { viewBox: '0 0 370 60', class: 'swells', preserveAspectRatio: 'none' }, p, q); const g = h('div') as any; g.append(el, w); g.className = 'cliffs'; const step = (t: number) => { p.setAttribute('d', mistBand(t * .5, 14, 60, .9)); q.setAttribute('d', mistBand(t * .38 + 1.4, 26, 60, .8)); }; step(0); return { el: g, step }; }
export const head = (t: Txt, sub?: Txt) => h('header.hd', h('h1.poster', bi(t)), sub ? h('p', bi(sub)) : null);
// ------------------------------------------------------------ option rows
export interface RowBase { label: Txt; note?: Txt; off?: () => boolean }
const row = (o: RowBase, ctl: Kid, cl = '') => { const e = h('div.row' + cl, { 'data-nav': '' }, h('span.lb', bi(o.label)), h('span.ct', ctl)); (e as any).note = o.note ?? ''; return e; };
export function slider(ui: Ui, o: RowBase & { min: number; max: number; step: number; get(): number; set(v: number): void; fmt?(v: number): string }): HTMLElement {
  const u = h('u'), k = h('i.kn'), tr_ = h('span.trk', u, k), v = h('em'); const e = row(o, [tr_, v], '.sl'); e.setAttribute('data-adj', ''); const draw = () => { const x = o.get(), f = (x - o.min) / (o.max - o.min); css(u, 'transform', `scaleX(${f.toFixed(3)})`); css(k, 'left', `${(f * 100).toFixed(1)}%`); setL(v, o.fmt ? o.fmt(x) : String(Math.round(f * 100))); };
  const put = (x: number) => { x = Math.max(o.min, Math.min(o.max, Math.round(x / o.step) * o.step)); if (Math.abs(x - o.get()) < 1e-6) return; o.set(+x.toFixed(4)); draw(); sfx(ui.c, 'slider'); }; e.addEventListener('adj', (ev: any) => put(o.get() + ev.detail * o.step)); const at = (x: number) => { const r = tr_.getBoundingClientRect(); put(o.min + (x - r.left) / r.width * (o.max - o.min)); };
  tr_.addEventListener('pointerdown', ev => { ev.preventDefault(); tr_.setPointerCapture(ev.pointerId); at(ev.clientX); const mv = (q: PointerEvent) => at(q.clientX), up = () => { tr_.removeEventListener('pointermove', mv); tr_.removeEventListener('pointerup', up); }; tr_.addEventListener('pointermove', mv); tr_.addEventListener('pointerup', up); }); draw(); (e as any).draw = draw; return e;
}
export function toggle(ui: Ui, o: RowBase & { get(): boolean; set(v: boolean): void }): HTMLElement { const k = h('span.tg', h('i')), v = h('em'); const e = row(o, [v, k], '.tgl'); const draw = () => { cls(k, 'on', o.get()); setL(v, o.get() ? l('Sí', 'On') : l('No', 'Off')); }; const flip = () => { o.set(!o.get()); draw(); sfx(ui.c, o.get() ? 'on' : 'off'); }; e.setAttribute('data-adj', ''); e.addEventListener('adj', (ev: any) => { if ((ev.detail > 0) !== o.get()) flip(); }); e.onclick = flip; draw(); (e as any).draw = draw; return e; }
export function choice<T>(ui: Ui, o: RowBase & { items: { v: T; t: Txt }[]; get(): T; set(v: T): void }): HTMLElement { const v = h('b'), dots = h('span.dots', o.items.map(() => h('i'))); const a = h('button.ar', '‹'), b = h('button.ar', '›'); const e = row(o, [a, h('span.cv', v, dots), b], '.chc'); e.setAttribute('data-adj', ''); const idx = () => Math.max(0, o.items.findIndex(x => x.v === o.get())); const draw = () => { const i = idx(); setL(v, o.items[i].t); [...dots.children].forEach((d, k) => cls(d, 'on', k === i)); cls(a, 'end', i === 0); cls(b, 'end', i === o.items.length - 1); }; const go = (d: number, loop = false) => { const n = o.items.length, i = idx(), j = loop ? (i + d + n) % n : Math.max(0, Math.min(n - 1, i + d)); if (j === i) return; o.set(o.items[j].v); draw(); sfx(ui.c, 'slider'); }; e.addEventListener('adj', (ev: any) => go(ev.detail)); a.onclick = ev => { ev.stopPropagation(); go(-1); }; b.onclick = ev => { ev.stopPropagation(); go(1); }; e.onclick = () => go(1, true); draw(); (e as any).draw = draw; return e; }
export function button(o: RowBase & { run(): void; value?: () => Txt; cl?: string }): HTMLElement { const v = h('b'); const e = row(o, v, '.btn' + (o.cl ? '.' + o.cl : '')); const draw = () => setL(v, o.value?.() ?? ''); e.onclick = () => o.run(); draw(); (e as any).draw = draw; return e; }
export const section = (t: Txt) => h('h3.sec', bi(t));
/** tab strip with the active device's shoulder keys */
export class Tabs {
  el = h('nav.tabs'); i = 0; private bs: HTMLElement[] = []; private a = h('span.tk'); private b = h('span.tk');
  constructor(private ui: Ui, items: { t: Txt; icon?: string }[], private on: (i: number) => void) { const box = h('div.tl'); items.forEach((x, i) => { const e = h('button.tab', { onclick: () => this.go(i) }, x.icon ? icon(x.icon) : null, h('span', bi(x.t))); this.bs.push(e); box.append(e); }); this.el.append(this.a, box, this.b); this.device(); this.mark(); }
  device() { const pad = this.ui.c.input.lastDevice === 'pad'; const g = uiGlyph(this.ui.c.input, 'tabs'); const k = [...g.children]; void pad; fill(this.a, k[0] as HTMLElement); fill(this.b, k[1] as HTMLElement); }
  private mark() { this.bs.forEach((b, i) => cls(b, 'on', i === this.i)); }
  go(i: number, silent = false) { const n = this.bs.length; i = (i + n) % n; if (i === this.i && !silent) return; this.i = i; this.mark(); if (!silent) sfx(this.ui.c, 'tab'); this.on(i); }
  step(d: 1 | -1) { this.go(this.i + d); }
}
/** small question in the middle; resolves with the index of the button (−1 = back) */
export class Dialog extends Sheet {
  solo = false; private res: (i: number) => void = () => { };
  constructor(ui: Ui, q: Txt, buttons: { t: Txt; danger?: boolean }[], body?: Txt) { super(ui, 'dialog', 'dlg'); const box = h('div.bx', h('h2', bi(q)), body ? h('p', bi(body)) : null, h('div.bs', buttons.map((b, i) => h('button' + (b.danger ? '.danger' : i === 0 ? '.main' : ''), { 'data-nav': '', 'data-first': (buttons.some(x => x.danger) ? !b.danger : i === 0) ? '' : null, onclick: () => this.done(i) }, bi(b.t))))); this.el.append(box); }
  ask(): Promise<number> { return new Promise(r => { this.res = r; this.open(); void anim(this.el.firstChild as Element, [{ transform: 'translate(-50%, -46%)', opacity: 0 }, { transform: 'translate(-50%, -50%)', opacity: 1 }], .22); }); }
  private done(i: number) { sfx(this.c, i < 0 ? 'back' : 'ok'); this.close(); this.res(i); }
  back() { this.done(-1); }
}
export const YES = l('Sí', 'Yes'), NO = l('No', 'No');
export const say = (t: Txt): string => tr(t);
export type { L, Txt };
