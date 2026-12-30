import { clamp } from '../../../core/math';
import type { Player } from '../../../player/player';
import { Cancelled } from '../../flow';
import { el, hasDom, key, style } from '../../minis';
import type { Scr } from '../../script';
import type { P3 } from '../../types';
import { T, ahead, yawTo } from '../../util';

// The tool follows the player. Each stitch drifts with the gusts until
// pinned. Letting go part-way costs progress on that stitch alone.
export class Seam {
  needle = .5;
  time = 0;
  cut = 0;
  held = 0;
  slips = 0;
  private snag = false;
  constructor(readonly motion = true) {}
  get finish() { return this.cut >= 4; }
  get knot() {
    const base = [.2, .71, .38, .8][Math.min(this.cut, 3)];
    return base + (this.motion ? .048 * Math.sin(2.3 * this.time + this.cut) : 0);
  }
  get aligned() { return Math.abs(this.knot - this.needle) <= .077; }
  step(dt: number, axis: number, pull: boolean) {
    if (this.finish || dt <= 0) return;
    if (!(pull && this.aligned)) this.time += dt;
    this.needle = clamp(this.needle + clamp(axis, -1, 1) * dt * .54, .025, .975);
    if (pull && this.aligned) {
      this.held += dt;
      if (this.held >= .64) { this.cut++; this.held = 0; this.snag = true; }
    } else {
      if (pull && !this.snag) { this.slips++; this.snag = true; }
      if (!pull) this.snag = false;
      this.held = Math.max(0, this.held - dt * 1.8);
    }
  }
}

const css = `
.teo-seam{position:absolute;bottom:7.4rem;width:min(62rem,90vw);left:50%;transform:translateX(-50%);color:#f7ead2;font:650 1.7rem/1.3 var(--text,system-ui);text-align:center;pointer-events:none;filter:drop-shadow(0 .3rem 1rem #07181970)}
.teo-seam .work{background:repeating-linear-gradient(35deg,#ffffff06 0 .14rem,transparent .14rem .32rem),#103438f5;border-radius:.6rem .6rem 0 0;padding:1.35rem 2.3rem 1.6rem}
.teo-seam header,.teo-seam footer{display:flex;align-items:center;justify-content:space-between}
.teo-seam strong{font:900 2.7rem/1 var(--poster,system-ui);font-stretch:58%;letter-spacing:.035em;text-transform:uppercase}
.teo-seam header small{color:#ffcb70;font:700 1.75rem/1 var(--text,system-ui)}
.teo-seam footer{padding:.83rem 2rem;background:#081c1ff2;gap:1.5rem;font-size:1.43rem}
.teo-seam footer span{display:flex;align-items:center;gap:.6rem}
.teo-seam .thread{position:relative;height:3.8rem;margin:2.1rem 0 .4rem;background:repeating-linear-gradient(90deg,#f07855 0 1.3rem,transparent 1.3rem 1.74rem) center center/100% .38rem no-repeat}
.teo-seam .knot{position:absolute;top:0;width:15.4%;height:100%;border-radius:.65rem;transform:translateX(-50%);background:#ffbd4d35;outline:.2rem solid #ffbd4d;overflow:hidden}
.teo-seam .knot i{display:block;height:100%;width:0;background:#7fe5cc99}
.teo-seam .needle{position:absolute;top:-.7rem;height:4.4rem;width:.55rem;border-radius:60% .1rem;transform:translateX(-50%);background:linear-gradient(#fff7dc 66%,#ced4b600)}
.teo-seam .needle:before{content:'';position:absolute;top:-.7rem;left:-.3rem;border-left:.56rem solid transparent;border-right:.56rem solid transparent;border-top:.7rem solid #fff7dc}
.teo-seam[data-good="1"] .knot{outline-color:#9ef5d9;background:#56baac66}
.teo-seam[data-good="1"] header small{color:#9ef5d9}
`;

function panel(s: Scr, state: Seam) {
  if (!hasDom()) return () => {};
  style(css, 'teo-seam');
  const hud = s.g.hud, input = s.ctx.input;
  const label = el('strong'), guide = el('small'), fill = el('i');
  const knot = el('div', 'knot', fill), needle = el('div', 'needle');
  const keys = el('footer');
  const root = el('section', 'teo-seam', el('div', 'work', el('header', '', label, guide),
    el('div', 'thread', knot, needle)), keys);
  hud.mini('teo_deuda', root);
  s.f.defer(() => hud.mini(null, root));
  let previous = '';
  return () => {
    if (previous !== input.lastDevice || !keys.children.length) {
      previous = input.lastDevice;
      const move = previous === 'pad' ? el('span', '', hud.t(T('Palanca izq.', 'Left stick'))) :
        el('span', '', key(s.g, 'left'), key(s.g, 'right'), hud.t(T('Mover', 'Move')));
      keys.replaceChildren(move, el('span', '', key(s.g, 'use'), hud.t(T('Mantén para cortar', 'Hold to cut'))),
        el('span', '', key(s.g, 'enter'), hud.t(T('Salir', 'Exit'))));
    }
    root.dataset.good = state.aligned ? '1' : '0';
    label.textContent = hud.t(T('Costura roja', 'Red stitching')) + '   ' + state.cut + ' / 4';
    guide.textContent = hud.t(state.finish ? T('¡Listo!', 'Done!') :
      state.aligned ? T('Corta el hilo', 'Cut the thread') : T('Alinea la punta', 'Line up the tip'));
    needle.style.left = state.needle * 100 + '%';
    knot.style.left = state.knot * 100 + '%';
    fill.style.width = Math.min(100, state.held / .64 * 100) + '%';
  };
}
export async function unpick(s: Scr, pos: P3, snip: (n: number) => void) {
  const input = s.ctx.input, P = s.ctx.player as Player, me = s.me;
  const motion = (s.ctx.settings?.user as { motion?: boolean | number })?.motion;
  const model = new Seam(motion !== false && motion !== 0);
  await s.f.run('red stitching', async f => {
    const q = s.on(f), yaw = yawTo(q.pos, pos);
    P.lock('teo_seam');
    f.defer(() => {
      P.unlock('teo_seam');
      if (P.ent === me) { me.lookAt = null; me.stop?.(undefined, .16); }
      input.clear?.(k => k === 'left' || k === 'right' || k === 'fwd' || k === 'back');
      input.suppressPadUntilUp?.();
    });
    q.crouch();
    me.lookAt = ahead(pos, yaw, 0, 0, .23);
    f.defer(q.cine.take());
    q.shot({ from: ahead(pos, yaw, -.71, 2.5, 1.23), to: ahead(pos, yaw, -.42, 2.13, 1.05),
      look: ahead(pos, yaw, -.47, 0, .48), dur: 12, fov: 38, aperture: .4, hand: .12 });
    const draw = panel(q, model);
    let auto = false;
    await f.step('seam', f.poll(dt => {
      if (!f.alive || s.me !== me || me.ragdoll || P.mode !== 'foot') throw new Cancelled('interrupted');
      if (dt <= 0 || s.g.hud.busy) return;
      if (input.pressed('enter')) throw new Cancelled('left the seam');
      const prev = model.cut;
      model.step(dt, auto ? model.aligned ? 0 : Math.sign(model.knot - model.needle) :
        input.axis('left', 'right'), auto ? model.aligned : input.held('use'));
      auto = false;
      if (prev !== model.cut) {
        snip(model.cut);
        q.sfx('ui_checkpoint', undefined, { bus: 'ui', pitch: .81 + model.cut * .15, gain: .56 });
        me.play({ clip: 'pickup_floor', fade: .15, upper: true });
      }
      draw();
      return model.finish;
    }, 'unpick'), { do: 'script', tick() { auto = true; } });
    await q.wait(.44);
  });
  return Math.max(0, 4 - model.slips);
}
