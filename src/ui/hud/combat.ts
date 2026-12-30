/** World-space marks for close combat and throws. The centre reticle is a small
 * canvas, so targets and trajectories outside its bounds get their own layer. */
import type { Ctx, Entity } from '../../core/types';
import type { CombatHud } from '../../combat/types';
import type { HudState } from '../state';
import { project } from '../state';
import { cls, css, h, s, setL } from '../core/dom';
import { l, type L } from '../core/lang';

const GUARD = l('Guardia', 'Guard'), PARRY = l('Desvío', 'Parry'), COUNTER = l('Contraataque', 'Counter'), HEAVY = l('Golpe fuerte', 'Heavy strike');

export class CombatHints {
  private lock = s('svg', { class: 'target-lock', viewBox: '-16 -16 32 32', 'aria-hidden': true },
    s('path', { d: 'M-6 -13h-7v7M6 -13h7v7M13 6v7H6M-13 6v7h7' }), s('circle', { r: 2 }));
  private trail = s('path');
  private border = s('path', { class: 'outline' });
  private tip = s('circle', { r: 6 });
  private arc = s('svg', { class: 'throw-arc', 'aria-hidden': true }, this.border, this.trail, this.tip);
  private label = h('b');
  private fill = h('u');
  private cue = h('div.fight', this.label, h('i', this.fill));
  el = h('div.combat-hints', this.lock, this.arc, this.cue);
  private point = [0, 0, 0];
  private screen = [0, 0, 0];
  private last = '';
  private status: L | null = null;
  constructor(private c: Ctx) { }

  update(state: HudState, off: boolean) {
    const w: CombatHud | null = state.arms, melee = !off && w?.kind === 'melee' && state.mode === 'foot';
    const lock = melee && w.lock, charge = melee ? w.charge : 0;
    const cue = !melee ? null : charge > 0 ? HEAVY : w.counter ? COUNTER : w.parry ? PARRY : w.guard ? GUARD : null;
    const arc = !off && w?.kind === 'throw' && w.arcN > 1 && w.arc;
    const active = !!(lock || cue || arc);
    cls(this.el, 'on', active);
    if (!active) return;
    css(this.lock, 'display', lock && this.target(lock) ? 'block' : 'none');
    css(this.arc, 'display', arc ? 'block' : 'none');
    if (arc) this.trajectory(arc, Math.min(w.arcN, Math.floor(arc.length / 3)));
    if (cue !== this.status) {
      this.status = cue;
      if (cue) setL(this.label, cue);
      cls(this.cue, 'on', !!cue);
      cls(this.cue, 'charge', cue === HEAVY);
      cls(this.cue, 'parry', cue === PARRY);
      cls(this.cue, 'counter', cue === COUNTER);
    }
    if (charge > 0) css(this.fill, 'transform', `scaleX(${Math.min(1, charge).toFixed(3)})`);
  }

  private target(e: Entity) {
    if (e.removed || e.alive === false || e.visible === false || e.shown === false) return false;
    const p = this.point, xy = this.screen;
    p[0] = e.pos[0]; p[1] = e.pos[1] + (e.height ?? 1.7) * .7; p[2] = e.pos[2];
    if (!project(this.c, p, xy)) return false;
    css(this.lock, 'transform', `translate(${Math.round(xy[0])}px,${Math.round(xy[1])}px) translate(-50%, -50%)`);
    return true;
  }

  /** Only the prefix through arcN is valid. A point behind the eye breaks the line. */
  private trajectory(points: Float32Array, n: number) {
    const p = this.point, xy = this.screen;
    let d = '', connected = false, x = 0, y = 0;
    for (let i = 0; i < n * 3; i += 3) {
      p[0] = points[i]; p[1] = points[i + 1]; p[2] = points[i + 2];
      if (!project(this.c, p, xy)) { connected = false; continue; }
      x = Math.round(xy[0]); y = Math.round(xy[1]);
      d += (connected ? 'L' : 'M') + x + ' ' + y;
      connected = true;
    }
    if (d !== this.last) {
      this.last = d;
      this.border.setAttribute('d', d);
      this.trail.setAttribute('d', d);
    }
    css(this.tip, 'display', connected ? 'block' : 'none');
    if (connected) css(this.tip, 'transform', `translate(${x}px,${y}px)`);
  }
}
