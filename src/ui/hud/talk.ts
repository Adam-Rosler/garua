/** Bottom centre: subtitles with speaker colours, conversation choices, radio line. */
import type { Ctx } from '../../core/types';
import type { AskOpt } from '../api';
import type { Layers, Layer } from '../core/layers';
import { anim, bi, clear, cls, h, s } from '../core/dom';
import { getLang, l } from '../core/lang';
import { sfx } from '../core/sound';
/** fixed colours of the cast, everybody else gets a stable tint by name */
const VOICE: Record<string, string> = { maca: '#f6b95b', teo: '#7fd0c8', beto: '#c9d489', elvira: '#e9a3b4', renzo: '#c7bfb2', balarezo: '#c7bfb2', tello: '#9db9ea', chato: '#e4c06d', medina: '#e4c06d', milka: '#d9d9d9' };
const TINTS = ['#e8d3a0', '#b9d7c4', '#e5b9a1', '#b7c9e2', '#d8c0dd', '#cfd6a1', '#a9d6d9', '#e6c7c0'];
export const voiceColor = (who: string) => { const k = who.toLowerCase(); for (const n in VOICE) if (k.includes(n)) return VOICE[n]; let s = 0; for (let i = 0; i < k.length; i++) s = s * 31 + k.charCodeAt(i) >>> 0; return TINTS[s % TINTS.length]; };
/** a balanced text of several lines gets a box as wide as its longest line */
const hug = (el: HTMLElement) => { const r = document.createRange(); r.selectNodeContents(el); const w = r.getBoundingClientRect().width, s = getComputedStyle(el), q = Math.ceil(w + parseFloat(s.paddingLeft) + parseFloat(s.paddingRight)) + 1; if (w && q < el.offsetWidth - 2) el.style.width = q + 'px'; };
/** the tone of an answer, as the sea would draw it */
const TONE: Record<string, string> = { calm: 'M1 8.500C6 8.500 7 5 12 5s6 3.500 11 3.500S28 5 33 5', tense: 'M1 9L7 3.500l4.500 8L18 2l5 9.500L28.500 4 33 9', funny: 'M1 11h13c7 0 9.500-9 4-9s-3 9 4 9h11', warm: 'M1 11.500h32M10 11a7 7 0 0 1 14 0M17 1v1M7.500 4.500l1 1M26.500 4.500l-1 1' };
interface Sub { who: string; el: HTMLElement; until: number; key: string }
export class Talk {
  el = h('div.bc'); private box = h('div.bx'); private rad = h('div.rad'); private subs: Sub[] = []; private t = 0; private radT = 0; asking: Layer | null = null;
  constructor(private c: Ctx, private layers: Layers) { this.el.append(this.rad, this.box); }
  subtitle(who: string, es: string, en: string, dur: number, color?: string) {
    const u = this.c.settings.user as any; if (u.subtitles === false || !es) return; const en1 = getLang() === 'en' && en, tx = en1 ? en : es, two = u.subtitles === 'both' && en && en !== es ? (en1 ? es : en) : ''; const life = dur > 0 ? dur + .25 : Math.min(9, 1.3 + tx.length * .062); const key = who + '|' + es;
    const old = this.subs.find(s => s.key === key); if (old) { old.until = this.t + life; return; } for (const s of this.subs) if (s.who === who) s.until = Math.min(s.until, this.t);
    while (this.subs.length > 1) this.drop(this.subs[0]); const el = h('div.sub', who ? h('b', { style: { color: color ?? voiceColor(who) } }, who) : null, tx, two ? h('small', two) : null); this.box.append(el); hug(el); void anim(el, [{ opacity: 0, transform: 'translateY(.5rem)' }, { opacity: 1, transform: 'none' }], .16); this.subs.push({ who, el, until: this.t + life, key });
  }
  private drop(s: Sub) { const i = this.subs.indexOf(s); if (i >= 0) this.subs.splice(i, 1); s.el.remove(); }
  radio(station: string, text: string) { clear(this.rad); this.rad.append(h('b', station), text); cls(this.rad, 'on', true); this.radT = 4.5; }
  /** somebody is speaking */ get talking() { return this.subs.length > 0; }
  silence() { for (const s of [...this.subs]) this.drop(s); }
  /** the conversation is over without an answer (a save was loaded) */
  drop_() { const a = this.asking; if (!a) return; this.asking = null; this.layers.remove(a); a.el.remove(); }
  update(dt: number) { this.t += dt; for (let i = this.subs.length - 1; i >= 0; i--) if (this.subs[i].until <= this.t) this.drop(this.subs[i]); if (this.radT > 0 && (this.radT -= dt) <= 0) cls(this.rad, 'on', false); }
  /** choice inside a conversation; the world keeps moving */
  ask(o: AskOpt): Promise<number> {
    this.asking && this.layers.remove(this.asking); return new Promise(res => { const el = h('div.ask'); let done = false, left = o.timeout ?? 0, raf = 0; const bar = h('u'); const finish = (i: number) => { if (done) return; done = true; cancelAnimationFrame(raf); this.layers.remove(layer); this.asking = null; sfx(this.c, 'ok'); void anim(el, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(1rem)' }], .18).then(() => el.remove()); res(i); };
      if (o.es) { /* the question stays until it is answered, also without subtitles */ const who = o.who ?? '', twin = this.subs.find(s => s.key === who + '|' + o.es), en = o.en ?? o.es; if (twin) this.drop(twin); el.append(h('div.qs', who ? h('b', { style: { color: voiceColor(who) } }, who) : null, h('span', bi(l(o.es, en))), (this.c.settings.user as any).subtitles === 'both' && en !== o.es ? h('small', bi(l(en, o.es))) : null)); }
      o.options.forEach((q, i) => el.append(h('button.op', { 'data-nav': q.disabled ? null : '', 'data-off': q.disabled ? '' : null, onclick: () => { if (!q.disabled) finish(i); } }, h('i', String(i + 1)), h('span', bi(q)), q.mood && TONE[q.mood] ? s('svg', { viewBox: '0 0 34 14', class: 'tn_ ' + q.mood }, s('path', { d: TONE[q.mood] })) : null))); if (left > 0) el.append(h('div.tb', bar));
      const layer: Layer = this.asking = { id: 'ask', el, cursor: true, quiet: false, key: e => { const n = /^(?:Digit|Numpad)(\d)$/.exec(e.code); if (n && o.options[+n[1] - 1] && !o.options[+n[1] - 1].disabled) { finish(+n[1] - 1); return true; } }, back: () => { if (o.fallback !== undefined && !o.timeout) finish(o.fallback); } }; this.el.insertBefore(el, this.box); this.layers.push(layer); void anim(el, [{ opacity: 0, transform: 'translateY(1.4rem)' }, { opacity: 1, transform: 'none' }], .26);
      if (left > 0) { let last = performance.now(); const tick = () => { const n = performance.now(); if (!this.layers.paused) left -= (n - last) / 1000; last = n; bar.style.transform = `scaleX(${Math.max(0, left / o.timeout!)})`; if (left <= 0) finish(o.fallback ?? o.options.findIndex(x => !x.disabled)); else raf = requestAnimationFrame(tick); }; raf = requestAnimationFrame(tick); } });
  }
}
