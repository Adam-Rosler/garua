/** The last net under the start: whatever hangs, nobody looks at a number that never moves without a way out. It only offers, it stops nothing: a slow computer may really be working. */
import { bi, css, h } from './core/dom';
import { l } from './core/lang';
export const STILL = 45000;
export class Stall {
  readonly el = h('p.stall', { style: { display: 'none', marginTop: '.6em' } });
  private sig = ''; private t = -1; private on = false;
  constructor(again: () => void) {
    this.el.append(bi(l('Esto no avanza hace un rato. Lo que ya bajó no se baja otra vez. ', 'This has not moved for a while. What has already arrived is not downloaded twice. ')),
      h('button', { onclick: again, style: { font: 'inherit', fontWeight: '700', color: 'inherit', background: 'none', border: '0', padding: '.3em 0', textDecoration: 'underline', cursor: 'pointer', pointerEvents: 'auto' } }, bi(l('Intentar otra vez', 'Try again'))));
  }
  /** `what` changes whenever something arrives or gets done */
  look(what: string, now = performance.now()) {
    if (what !== this.sig || this.t < 0) { this.sig = what; this.t = now; }
    const v = now - this.t >= STILL; if (v !== this.on) { this.on = v; css(this.el, 'display', v ? 'block' : 'none'); }
    return v;
  }
}
