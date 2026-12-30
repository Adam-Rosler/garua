/** Top left: the current goal and short notices. */
import type { Ctx } from '../../core/types';
import type { ToastOpt } from '../api';
import { anim, bi, clear, cls, h, motion, setL, wait } from '../core/dom';
import { icon } from '../core/icons';
import { sfx } from '../core/sound';
import { dist, l, type L } from '../core/lang';
const TONE: Record<string, [string, string]> = { info: ['var(--sand)', 'info'], good: ['var(--good)', 'check'], bad: ['var(--coral)', 'danger'], money: ['var(--aji)', 'money'], item: ['var(--sand)', 'misc'], news: ['var(--mar)', 'news'] };
export class Notes {
  el = h('div.tl'); private goalBox = h('div.goal'); private list = h('div.toasts'); goal: L | null = null; private gText = h('span'); private gDist = h('small'); private queue: { t: L; o: ToastOpt }[] = []; private shown = 0; private far = -1; private gen = 0; private goalGen = 0; busy: () => boolean = () => false; /** the goal stands large in the picture */ large = false; onGoal: () => void = () => { };
  constructor(private c: Ctx) { this.goalBox.append(h('i.mk'), h('div', this.gText, this.gDist)); this.goalBox.style.display = 'none'; this.el.append(this.goalBox, this.list); }
  setGoal(es: string | null, en?: string) {
    if (es === (this.goal?.es ?? null) || (!es && !this.goal)) return; const had = !!this.goal; this.goal = es ? l(es, en) : null; this.far = -1; this.gDist.textContent = '';
    const gen = ++this.goalGen; if (!es) { this.large = false; cls(this.el, 'g', false); cls(this.el, 'big', false); void anim(this.goalBox, [{ opacity: 1 }, { opacity: 0, transform: 'translateX(-1.5rem)' }], .35).then(() => { if (!this.goal) this.goalBox.style.display = 'none'; }); return; }
    setL(this.gText, this.goal!); this.goalBox.style.display = ''; const D = had ? 2.6 : 3.2; this.large = true; this.onGoal(); cls(this.el, 'big', motion()); void wait(motion() ? D * .76 : 1).then(() => { if (gen !== this.goalGen) return; this.large = false; cls(this.el, 'big', false); cls(this.el, 'g', true); }); sfx(this.c, 'objective');
    // arrives large in the left third, then docks in the corner
    void anim(this.goalBox, [{ opacity: 0, transform: `translate(3rem, 30vh) scale(1.75)`, clipPath: 'polygon(0 -20%, 0 -20%, 0 120%, 0 120%)' }, { opacity: 1, transform: 'translate(3rem, 30vh) scale(1.75)', clipPath: 'polygon(0 -20%, 110% -20%, 110% 120%, 0 120%)', offset: .16, easing: 'linear' }, { opacity: 1, transform: 'translate(3rem, 30vh) scale(1.75)', clipPath: 'polygon(0 -20%, 110% -20%, 110% 120%, 0 120%)', offset: .74, easing: 'cubic-bezier(.6,0,.2,1)' }, { opacity: 1, transform: 'none', clipPath: 'polygon(0 -20%, 110% -20%, 110% 120%, 0 120%)' }], D, { easing: 'linear' });
  }
  /** the goal once more, large, for somebody who asks */
  again() { const g = this.goal; if (!g || this.large) return; this.goal = l(''); this.setGoal(g.es, g.en); }
  /** hangs something under the goal, and something in front of its distance */
  hang(under: HTMLElement, before: HTMLElement) { this.goalBox.after(under); this.gDist.before(before); }
  /** metres to the goal, −1 hides */
  distance(m: number) { const r = m < 0 ? -1 : m < 100 ? Math.round(m) : Math.round(m / 10) * 10; if (r === this.far) return; this.far = r; this.gDist.textContent = r < 0 ? '' : dist(r); }
  toast(es: string, en?: string, o: ToastOpt = {}) { if (this.queue.length > 6) this.queue.shift(); this.queue.push({ t: l(es, en), o }); this.pump(); }
  pump() {
    while (this.queue.length && this.shown < 3 && !this.busy()) { const { t, o } = this.queue.shift()!; this.shown++; const [col, ic] = TONE[o.kind ?? 'info'] ?? TONE.info; const e = h('div.toast', { style: { '--tc': col } }, o.pic ? h('img', { src: o.pic }) : icon(o.icon ?? ic), h('div', o.title ? h('b', bi(o.title)) : null, bi(t))); this.list.append(e); sfx(this.c, o.kind === 'money' ? 'cashIn' : o.kind === 'good' || o.kind === 'bad' ? o.kind : 'toast');
      const gen = this.gen; void (async () => { await anim(e, [{ opacity: 0, transform: 'translateX(-4rem)', clipPath: 'inset(0 100% 0 0)' }, { opacity: 1, transform: 'none', clipPath: 'inset(0 0 0 0)' }], .42); await wait(o.dur ?? Math.min(7, 2.6 + (t.es.length + (o.title?.es.length ?? 0)) * .045)); await anim(e, [{ opacity: 1, height: e.offsetHeight + 'px' }, { opacity: 0, height: e.offsetHeight + 'px', offset: .5 }, { opacity: 0, height: '0px', minHeight: '0px', paddingTop: '0px', paddingBottom: '0px', marginTop: '-.8rem' }], .4); e.remove(); if (gen !== this.gen) return; this.shown--; this.pump(); })(); }
  }
  /** forget everything that is shown or waiting */
  clear() { this.gen++; this.queue.length = 0; clear(this.list); this.shown = 0; }
}
