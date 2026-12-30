/** Loading picture. Works before anything else exists (main.ts calls Loading.show()); everything that moves is driven by the compositor, so it stays smooth while the main thread is busy. */
import { onPages } from '../core/distribution';
import { bi, clear, css, h, s, setL, setMotion, text } from './core/dom';
import { getLang, l, setLang, tr, urlLang, type L } from './core/lang';
import { fonts } from './core/scale';
import { LOGO, LOGO_D } from './logo';
import { Stall } from './stall';
import { poster } from './art/poster';
import { keyNames, TIPS } from './content/tips';
import './css/load.css';
const mask = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 370 120"><path fill-rule="evenodd" d="${LOGO_D}"/></svg>`)}")`;
/** one period of the swell as a repeating strip */
const wave = (() => { let d = 'M0 14'; for (let x = 0; x <= 200; x += 8) d += `L${x} ${(7 + Math.sin(x / 200 * Math.PI * 2) * 4 + Math.sin(x / 100 * Math.PI * 2 + 1) * 1.6).toFixed(2)}`; return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 14" preserveAspectRatio="none"><path d="${d}L200 14z" fill="#ece2cc"/></svg>`)}")`; })();
class Screen {
  private el: HTMLElement | null = null; private water!: HTMLElement; private pct!: HTMLElement; private lab!: HTMLElement; private wall!: HTMLElement; private tip!: HTMLElement; private mb!: HTMLElement; private p = 0; private timer: any = 0; private order: number[] = []; private n = 0; private bytes = 0; private seen = 0; private last: L = l('Encendiendo la ciudad', 'Switching the city on'); private t0 = 0; private stall: Stall | null = null;
  get visible() { return !!this.el; }
  show() {
    if (this.el) return; void fonts(); try { const u = JSON.parse(localStorage.getItem('garua.settings') ?? '{}')?.user; if (!urlLang && u?.lang && u.lang !== getLang()) setLang(u.lang); if (u?.motion === false) setMotion(false); } catch { } const host = document.getElementById('ui') ?? document.body; this.t0 = performance.now(); this.p = 0; this.water = h('div.water', { style: { '--wave': wave } }); this.pct = h('b'); this.lab = h('span'); this.wall = h('div.wall'); this.tip = h('p'); this.mb = h('small');
    const em = (d: string, cl = '') => s('path', { d, class: cl }); const wing = s('svg', { viewBox: '195 -62 130 66', class: 'wg' }, em(LOGO.canopy), em(LOGO.lines, 'ln'), s('circle', { cx: LOGO.pilot[0], cy: LOGO.pilot[1], r: LOGO.pilot[2] })); this.el = h('div.load', h('div.lgo', { style: { '--mask': mask } }, h('div.ghost'), h('div.sea', this.water), wing), h('div.st', this.pct, h('div', this.lab, this.mb)), this.wall, this.tip);
    if (onPages) this.el.append(h('div.download-note', bi(l(
      'La primera carga puede tardar unos minutos. El resto de la ciudad se descarga mientras juegas.',
      'The first load can take a few minutes. More of the city downloads as you play.'
    ))));
    this.stall = new Stall(() => location.reload()); const note = this.el.querySelector('.download-note'); if (note) note.append(this.stall.el);
    host.append(this.el);
    this.order = TIPS.map((_, i) => i); for (let i = this.order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [this.order[i], this.order[j]] = [this.order[j], this.order[i]]; } this.n = 0; this.paste(); this.timer = setInterval(() => { this.tick(); if (performance.now() - this.t0 > 7500 * (this.n + 0)) this.paste(); }, 250); this.put();
  }
  /** a new poster is pasted over the old ones, slightly crooked, as in the street */
  private paste() { const T = TIPS[this.order[this.n++ % TIPS.length]], a = [-1.6, 1.1, -.5, 1.9, -2.3, .7][this.n % 6], e = h('div.sheet_', { style: { transform: `rotate(${a}deg)` } }, poster({ title: T.t, motif: T.m, tone: T.k })); this.wall.append(e); e.animate([{ transform: `translateY(-7%) scale(1.09) rotate(${a + 4}deg)`, opacity: 0 }, { opacity: 1, offset: .35 }, { transform: `rotate(${a}deg)`, opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.9,.2,1)' }); while (this.wall.children.length > 5) this.wall.firstElementChild!.remove(); this.tip.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: 200, fill: 'both' }); setL(this.tip, l(keyNames(T.b.es, 'es'), keyNames(T.b.en!, 'en'))); }
  /** how much of the city has arrived so far */
  private tick() { this.stall?.look(this.seen + ' ' + this.p); const E = performance.getEntriesByType('resource') as PerformanceResourceTiming[]; for (; this.seen < E.length; this.seen++) this.bytes += E[this.seen].decodedBodySize || E[this.seen].encodedBodySize || 0; const m = Math.round(this.bytes / 1048576); if (onPages) {
      const sec = Math.floor((performance.now() - this.t0) / 1000);
      const time = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
      setL(this.mb, l(`${m} MB cargados · ${time}`, `${m} MB loaded · ${time}`));
    } else if (m > 8) setL(this.mb, l(`${m} MB de Miraflores`, `${m} MB of Miraflores`)); }
  private put() { if (!this.el) return; css(this.water, 'transform', `translateY(${((1 - Math.max(.04, this.p)) * 100).toFixed(1)}%)`); text(this.pct, `${Math.round(this.p * 100)}`); setL(this.lab, this.last); }
  /** p 0..1 of the work that is really done; 1 closes the screen */
  step(p: number, t?: L) { if (!this.el && p < 1) this.show(); if (!this.el) return; this.p = Math.max(this.p, Math.min(1, p)); if (t && tr(t)) this.last = t; this.put(); if (p >= 1) void this.done(); }
  /** follows a list of promises; resolves when all are settled */
  async track(jobs: { p: Promise<any>; t: L; w?: number }[], from = 0, to = .98) { const sum = jobs.reduce((a, j) => a + (j.w ?? 1), 0); let got = 0; await Promise.all(jobs.map(j => j.p.then(() => { }, e => console.warn('[loading]', e)).then(() => { got += j.w ?? 1; const next = jobs.find(q => q !== j); this.step(from + (to - from) * got / sum, next?.t); }))); }
  async done() { const e = this.el; if (!e) return; this.el = null; clearInterval(this.timer); e.classList.add('out'); await new Promise(r => setTimeout(r, 750)); e.remove(); }
  clear() { if (!this.el) return; clearInterval(this.timer); clear(this.el); this.el.remove(); this.el = null; }
}
export const Loading = new Screen();
void bi;
