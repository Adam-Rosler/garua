/** Top left, under the goal: "¿Qué hago ahora?" with its key, and an arrow that shows which way to go. Small, always in the same place. */
import type { Ctx } from '../../core/types';
import type { Binds } from '../core/binds';
import { glyph } from '../core/binds';
import { bi, cls, css, fill, h, setL } from '../core/dom';
import { l } from '../core/lang';
import type { HudState } from '../state';
import { side, turn } from '../../game/ahora/ideas';
import '../css/ahora.css';
const WHAT = l('¿Qué hago ahora?', 'What do I do now?'), OTHER = l('Otra idea', 'Another idea'), AGAIN = l('Ver el camino', 'Show me the way');
export class Ahora {
  el = h('button.ahora', { type: 'button', tabIndex: -1 }); /** the arrow and "behind you", in front of the distance */ way = h('span.rumbo');
  private key = h('i.k'); private word = h('span'); private tip = h('i.fl'); private words = h('span'); private sig = ''; private said = ''; private t = 0; /** the large goal still folds into its corner */ private rest = 0;
  constructor(private c: Ctx, private binds: Binds) {
    this.tip.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 2.5 20 21l-8-4.600L4 21z"/></svg>'; this.way.append(this.tip, this.words); this.el.append(this.key, this.word); setL(this.word, WHAT);
    this.el.addEventListener('click', e => { e.preventDefault(); this.el.blur(); (this.c.game as any)?.ahora?.ask?.(); });
  }
  update(s: HudState, dt: number, vis: boolean) {
    this.rest = vis ? this.rest - dt : .9; const A: any = (this.c.game as any)?.ahora, on = vis && this.rest <= 0 && s.ready && s.alive && !!A?.ready; cls(this.el, 'on', on); if (!on) { cls(this.way, 'on', false); return; }
    const pad = this.c.input.lastDevice === 'pad', sig = pad + this.binds.codes('ahora').join(); if (sig !== this.sig) { this.sig = sig; fill(this.key, pad ? null : glyph(this.binds, this.c.input, 'ahora')); }
    const free = A.aim?.idea ? OTHER : A.aim || (this.c.game as any).goal ? AGAIN : WHAT; if (free.es !== this.said) { this.said = free.es; setL(this.word, free); }
    cls(this.el, 'free', !!this.c.input && !this.c.input.locked); if ((this.t -= dt) > 0) return; this.t = .05;
    const q = A.heading, show = !!q; cls(this.way, 'on', show); if (!q) return;
    const a = turn(s.p[0], s.p[2], s.cam, q.x, q.z), w = side(a); css(this.tip, 'transform', `rotate(${(a * 57.2958).toFixed(0)}deg)`); const key = w[0]; if (this.words.dataset.w !== key) { this.words.dataset.w = key; fill(this.words, bi(l(w[0], w[1]))); }
  }
}
