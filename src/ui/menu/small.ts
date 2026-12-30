/** Smaller screens: list of choices, reading matter, key pad, mission result. */
import type { Ui } from '../index';
import type { ChooseItem, MissionEnd } from '../api';
import { anim, bi, cls, css, fill, h, s, text } from '../core/dom';
import { icon } from '../core/icons';
import { l, soles, tr, type Txt } from '../core/lang';
import { sfx } from '../core/sound';
import { rays, misted, figure, enter } from '../hud/cards';
import { motifFor, stepWave } from '../art/motifs';
import { picture } from '../art/poster';
import { Sheet } from './kit';
/** ui.choose */
export class ChooseSheet extends Sheet {
  private res: (i: number) => void = () => { };
  constructor(ui: Ui, title: Txt, items: ChooseItem[]) {
    super(ui, 'choose', 'choose'); const list = h('div.cl.scroll'); this.scroll = list; let has = false; items.forEach((it, i) => { const b = h('button.ci' + (it.disabled ? '.off' : ''), { 'data-nav': '', onclick: () => { if (it.disabled) { sfx(this.c, 'error'); return; } this.done(i); } }, it.icon ? icon(it.icon) : null, h('div', h('b', bi(l(it.es, it.en))), it.detail ? h('small', bi(it.detail)) : null), it.price != null ? h('em', it.price ? soles(it.price) : bi(l('Gratis', 'Free'))) : null); if (!has && !it.disabled) { b.setAttribute('data-first', ''); has = true; } list.append(b); });
    this.el.append(h('div.shade'), h('div.bx', h('h2', bi(title)), list, h('p.pur', bi(l('Tienes', 'You have')), h('b', soles(ui.hud_.s.money))))); if (!items.some(i => i.price != null)) this.el.classList.add('nomoney'); this.hints([['ok', l('Elegir', 'Select')], ['back', l('Dejarlo', 'Leave it'), () => this.back()]]);
  }
  ask(): Promise<number> { return new Promise(r => { this.res = r; this.open(); void anim(this.el.querySelector('.bx')!, [{ transform: 'translateX(4rem)', opacity: 0 }, { transform: 'none', opacity: 1 }], .26); }); }
  private done(i: number) { sfx(this.c, i < 0 ? 'back' : 'ok'); this.close(); this.res(i); } back() { this.done(-1); }
}
/** little closing mark of a printed page: the stepped wave */
const fin = () => s('svg', { viewBox: '-34 0 200 72', class: 'fin', 'aria-hidden': 'true' }, s('path', { d: stepWave(0, 72, 8.5) + stepWave(98, 72, 8.5) }));
/** books, notes, newspaper pages */
export class ReadSheet extends Sheet {
  solo = false; private page = h('article.paper'); private sc: HTMLElement;
  constructor(ui: Ui, o: { title: Txt; body: Txt; by?: string; kind?: 'book' | 'note' | 'news'; section?: Txt; date?: Txt; photo?: string; motif?: string }) {
    super(ui, 'read', 'read'); const k = o.kind ?? 'note'; this.page.classList.add(k); this.sc = h('div.pg.scroll'); this.scroll = this.sc; const draw = () => { const paras = tr(o.body).split(/\n+/).map(x => x.trim()).filter(Boolean); fill(this.sc, k === 'news' ? h('div.mast', h('b', 'La Neblina'), h('span', o.section ? tr(o.section) : ''), h('span', o.date ? tr(o.date) : '')) : null, h('h2', tr(o.title)), o.by ? h('p.by', o.by) : null, k === 'news' ? h('figure', o.photo ? h('img', { src: o.photo }) : picture(motifFor(o.motif ?? tr(o.title)), 'arena', 1.9)) : null, h('div.tx', paras.map(p => h('p', p))), k === 'note' ? null : fin()); }; draw(); this.page.append(this.sc); this.el.append(h('div.shade'), this.page); this.sc.tabIndex = -1; this.nav = false;
  }
  key(e: KeyboardEvent) { const d = e.code === 'ArrowDown' || e.code === 'KeyS' || e.code === 'PageDown' || e.code === 'Space' ? 1 : e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'PageUp' ? -1 : 0; if (d) { this.sc.scrollBy({ top: d * (e.code.startsWith('Page') || e.code === 'Space' ? .8 : .22) * innerHeight, behavior: 'smooth' }); return true; } if (e.code === 'Enter') { this.back(); return true; } }
  stick(_x: number, y: number, dt: number) { this.sc.scrollTop += y * dt * 1400; }
  open() { super.open(); const long = this.sc.scrollHeight > this.sc.clientHeight + 6; cls(this.page, 'long', long); if (long) this.sc.onscroll = () => cls(this.sc, 'end', this.sc.scrollTop + this.sc.clientHeight > this.sc.scrollHeight - 12); this.hints([...(long ? [['scroll', l('Leer', 'Read')] as any] : []), ['back', l('Cerrar', 'Close'), () => this.back()]]); void anim(this.page, [{ transform: 'translateY(6rem) rotate(-1.4deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], .4); }
}
/** code entry; keyboard digits work as well, the last digit confirms */
export class KeypadSheet extends Sheet {
  solo = false; private code = ''; private ds: HTMLElement[] = []; private res: (s: string | null) => void = () => { };
  constructor(ui: Ui, private o: { es: string; en?: string; len: number }) { super(ui, 'keypad', 'keypad'); const row = h('div.code'); for (let i = 0; i < o.len; i++) { const d = h('b'); this.ds.push(d); row.append(d); } const K = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'OK']; this.el.append(h('div.shade'), h('div.bx', h('h2', bi(l(o.es, o.en))), row, h('div.kp', K.map(k => h('button', { 'data-nav': '', 'data-first': k === '5' ? '' : null, onclick: () => this.press(k) }, k))))); this.hints([['ok', l('Presionar', 'Press')], ['back', l('Dejarlo', 'Leave it'), () => this.back()]]); }
  ask(): Promise<string | null> { return new Promise(r => { this.res = r; this.open(); }); }
  private press(k: string) { if (k === '⌫') this.code = this.code.slice(0, -1); else if (k === 'OK') { if (this.code.length === this.o.len) this.end(this.code); else sfx(this.c, 'error'); return; } else if (this.code.length < this.o.len) { this.code += k; if (this.code.length === this.o.len) setTimeout(() => { if (this.isOpen && this.code.length === this.o.len) this.end(this.code); }, 340); } sfx(this.c, 'key'); this.ds.forEach((d, i) => { text(d, this.code[i] ?? ''); cls(d, 'at', i === this.code.length); }); }
  key(e: KeyboardEvent) { const m = /^(?:Digit|Numpad)(\d)$/.exec(e.code); if (m) { this.press(m[1]); return true; } if (e.code === 'Backspace') { this.press('⌫'); return true; } }
  private end(s: string | null) { this.close(); this.res(s); } back() { sfx(this.c, 'back'); this.end(null); }
}
/** mission passed / failed. The world goes on behind a passed one; a failed one waits for an answer */
/** seconds a finished mission stays on screen when nothing happens */ const HOLD = 8;
export class ResultSheet extends Sheet {
  private step: (t: number) => void; private res: (r: 'ok' | 'retry' | 'quit' | 'skip') => void = () => { }; private left: number; private bar = h('u'); sound = null; get covers() { return true; }
  constructor(ui: Ui, private o: MissionEnd) {
    super(ui, 'result', 'result.' + (o.passed ? 'passed' : 'failed')); this.pauses = !o.passed; this.left = o.passed ? HOLD : 0; if (o.passed) { this.cursor = false; this.walk = this.soft = true; this.mask = () => true; } const m = misted(o.passed ? l('Pasó piola', 'Smooth sailing') : l('Se malogró', 'It all went sideways'), o.passed ? '15rem' : '13rem'); this.step = m.step;
    const stats = o.passed ? h('div.rows', (o.stats ?? []).map(r => h('div', h('span', bi(r.label)), h('b', r.value))), o.reward && !(o.stats ?? []).some(s => /ganaste/i.test(s.label.es)) ? h('div', h('span', bi(l('Ganaste', 'You earned'))), h('b', soles(o.reward))) : null, o.respect ? h('div', h('span', bi(l('Respeto', 'Respect'))), h('b', `+${o.respect}`)) : null) : null;
    const opts: [Txt, 'ok' | 'retry' | 'quit' | 'skip'][] = o.passed ? [[l('Seguir', 'Carry on'), 'ok']] : [[l('Otra vez', 'Try again'), 'retry'], ...(o.canSkip ? [[l('Saltar esta parte', 'Skip this part'), 'skip'] as [Txt, 'skip']] : []), [l('Dejarlo por ahora', 'Leave it for now'), 'quit']];
    const f = figure(this.c, o.title, o.passed ? 'aji' : 'noche'); if (f) this.el.classList.add('pic'); this.el.append(h('div.wash'), h('div.wedge', rays(9)), f ?? '', h('div.tx', m.el, h('div.sup', bi(o.title)), o.passed || !o.reason ? null : h('p', bi(o.reason)), stats, h('div.bs', opts.map(([t, r]) => h('button', { 'data-nav': '', onclick: () => this.end(r) }, bi(t), o.passed ? h('i', this.bar) : null))))); this.el.classList.add('card');
  }
  ask(): Promise<'ok' | 'retry' | 'quit' | 'skip'> { return new Promise(r => { this.res = r; sfx(this.c, this.o.passed ? 'passed' : 'failed'); this.open(); void anim(this.el.querySelector('.wedge')!, [{ transform: 'translateX(-104%)' }, { transform: 'none' }], .62, { easing: 'cubic-bezier(.16,.9,.24,1)' }); const f = this.el.querySelector('.fig'); if (f) enter(f, 420); void anim(this.el.querySelector('.tx')!, [{ opacity: 0, transform: 'translateX(-9rem)' }, { opacity: 1, transform: 'none' }], .6, { delay: 160 }); }); }
  private end(r: 'ok' | 'retry' | 'quit' | 'skip') { if (!this.isOpen) return; sfx(this.c, 'ok'); this.close(); this.res(r); } back() { if (this.o.passed) this.end('ok'); }
  update(dt: number) { super.update(dt); this.step(this.t * 1.6); if (this.left > 0) { this.left -= dt; css(this.bar, 'transform', `scaleX(${Math.max(0, this.left / HOLD).toFixed(3)})`); const I = this.c.input; if (this.left <= 0 || this.t > 2.6 && (Math.abs(I.axis('back', 'fwd')) > .5 || Math.abs(I.axis('left', 'right')) > .5)) this.leave(); } }
  /** goes without a sound: the player walks on, a scene or the next job begins */ leave() { if (!this.isOpen || !this.o.passed) return; this.close(); this.res('ok'); }
}
