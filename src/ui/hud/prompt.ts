/** Key hint pinned to the thing itself; falls back to a fixed place when the thing is out of view. */
import type { Ctx, Interaction } from '../../core/types';
import type { Binds } from '../core/binds';
import { glyph } from '../core/binds';
import { cls, css, fill, h, s, setL } from '../core/dom';
import { l } from '../core/lang';
import { posOf, project } from '../state';
import { unit } from '../core/scale';
export class Prompt {
  el = h('div.pr'); private k = h('span.k'); private t = h('span'); private cur: Interaction | null = null; private dev = ''; private ring = s('circle', { cx: 12, cy: 12, r: 10.500, pathLength: 100, 'stroke-dasharray': '0 100' }); private held = 0; private stamp = 0; private sx = 0; private sy = 0; private o = [0, 0, 0]; private fresh = 0;
  constructor(private c: Ctx, private binds: Binds) { this.el.append(this.k, this.t); }
  set(i: Interaction | null) { this.stamp = this.c.time.frame; if (i === this.cur && this.dev === this.c.input.lastDevice) return; const was = this.cur; this.cur = i; if (!i) { cls(this.el, 'on', false); return; } this.dev = this.c.input.lastDevice; const a = i.key === 'enter' ? 'enter' : 'use'; fill(this.k, glyph(this.binds, this.c.input, a), i.hold ? s('svg', { viewBox: '0 0 24 24', class: 'hold' }, this.ring) : null); setL(this.t, l(i.label.es, i.label.en)); if (!was || was !== i) this.fresh = 0; this.asked = ''; this.held = 0; cls(this.el, 'on', true); }
  update(dt: number, visible: boolean) {
    const i = this.cur; if (!i) return; if (i.enabled && !i.enabled()) { this.set(null); return; } const p = posOf(i.pos), q = [p[0], p[1] + .12, p[2]]; const ok = project(this.c, q, this.o); this.measure(); const W = this.bw, H = this.bh, m = 60 * unit; let x = this.o[0] - 23 * unit, y = this.o[1] - H - 20 * unit; const inside = ok && x > m && x < innerWidth - W - m && y > m * 1.4 && y < innerHeight - H - 130 * unit && !(this.over.size && this.behind(x, y, W, H)); if (!inside) { x = innerWidth / 2 - W / 2; y = innerHeight - 250 * unit; } cls(this.el, 'flat', !inside);
    const k = this.fresh ? Math.min(1, dt * 18) : 1; this.fresh = 1; this.sx += (x - this.sx) * k; this.sy += (y - this.sy) * k; css(this.el, 'transform', `translate(${this.sx.toFixed(1)}px, ${this.sy.toFixed(1)}px)`); cls(this.el, 'on', visible);
    if (i.hold) { /* whoever runs the action knows best how far it is */ const own = (i as any).progress; this.held = typeof own === 'number' ? own : this.c.input.held(i.key === 'enter' ? 'enter' : 'use') ? Math.min(1, this.held + dt / i.hold) : Math.max(0, this.held - dt * 4); this.ring.setAttribute('stroke-dasharray', `${(this.held * 100).toFixed(1)} 100`); }
  }
  /** Asking an element for its size makes the browser lay out the page at once. The hint only changes size with its text, the scale of the
   * interface or the window; fonts may arrive late, so look again now and then. */
  private bw = 0; private bh = 0; private asked = ''; private again = 0;
  private measure() {
    const k = `${unit} ${innerWidth} ${innerHeight}`;
    if (k === this.asked && this.again-- > 0) return;
    this.asked = k; this.again = 30; this.bw = this.el.offsetWidth; this.bh = this.el.offsetHeight;
  }
  get current() { return this.cur; }
  private over = new Map<HTMLElement, number[] | null>();
  /** something lies over the picture for a while (message, postcard): a hint that would end up behind it moves to its fixed place */
  cover(e: HTMLElement, on: boolean) { if (on) this.over.set(e, null); else this.over.delete(e); }
  private behind(x: number, y: number, w: number, h: number) { for (const [e, r] of this.over) { if (!r) { this.over.set(e, [e.offsetLeft, e.offsetTop, e.offsetLeft + e.offsetWidth, e.offsetTop + e.offsetHeight]); continue; } if (x < r[2] && x + w > r[0] && y < r[3] && y + h > r[1]) return true; } return false; }
}
