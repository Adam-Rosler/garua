// What the person at the controls (or a script, or the bot) wants. Sampled once per frame; presses stay latched until a fixed step had the chance to see them.
import type { V3Like } from '../core/types';
import type { Action } from '../core/input';
import { clamp, wrapAngle } from '../core/math';
import { rightX, rightZ } from './util';
import type { Player } from './player';

interface Drive { p: number[]; yaw?: number; speed: number; stop: number; t: number; user: boolean; res: (ok: boolean) => void; best: number; stuck: number; fight: number }
const TAPS: Action[] = ['crouch', 'use', 'enter', 'cover', 'lights', 'siren', 'radioNext', 'melee', 'switch', 'whistle', 'jump', 'drop', 'heal'];
export class Intent {
  /** stick: x right, y forward */ x = 0; y = 0; mag = 0; /** wanted heading in the world */ yaw = 0;
  sprint = false; walk = false; aim = 0; /** seconds since the last jump press */ jumpT = 9; jumpHeld = false; useHeld = 0; enterHeld = 0; private taps = new Set<string>(); private walkToggle = false; private capsWas = false; crouchHeld: boolean | null = null; private sprintOn = false; private sprintWas = false;
  private auto: Drive | null = null; /** top speed asked for by a script */ cap = 0; steps = 1;
  constructor(private P: Player) { }
  get scripted() { return !!this.auto; }
  /** movement keys that were down when something was started (F while running up to a car) belong to what came before: they count again after a release or a clear change of direction */
  private old: number | null = null; hold() { this.old = this.mag > .2 ? Math.atan2(this.x, this.y) : null; } get held() { return this.old !== null; }
  /** one-shot press: true once */ take(a: Action) { return this.taps.delete(a); }
  get crouchTap() { return this.taps.has('crouch'); } set crouchTap(v: boolean) { if (!v) this.taps.delete('crouch'); }
  get coverTap() { return this.taps.has('cover'); } set coverTap(v: boolean) { if (!v) this.taps.delete('cover'); }
  get useTap() { return this.taps.has('use'); } set useTap(v: boolean) { if (!v) this.taps.delete('use'); }
  get enterTap() { return this.taps.has('enter'); } set enterTap(v: boolean) { if (!v) this.taps.delete('enter'); }
  sample() {
    const P = this.P, c = P.ctx, I = c.input, off = P.locked || P.vitals.dead; if (this.steps > 0) this.taps.clear(); this.steps = 0; this.cap = 0; const H: any = (c.settings.user as any).holdToggle ?? {}; let raw = 0;
    this.crouchHeld = null;
    if (off) { this.x = this.y = this.mag = 0; this.sprint = this.walk = this.jumpHeld = false; this.aim = 0; this.useHeld = this.enterHeld = 0; this.sprintOn = false; this.jumpT = 9; this.taps.clear(); }
    else {
      let x = I.axis('left', 'right'), y = I.axis('back', 'fwd'); const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } this.x = x; this.y = y; raw = this.mag = Math.min(1, m); if (this.mag > .02) { const cy = P.cam.controlYaw, f = y / this.mag, r = x / this.mag; this.yaw = Math.atan2(Math.sin(cy) * f + rightX(cy) * r, Math.cos(cy) * f + rightZ(cy) * r); }
      const caps = I.down.has('CapsLock'); if (caps && !this.capsWas) this.walkToggle = !this.walkToggle; this.capsWas = caps; this.walk = this.walkToggle || I.down.has('AltLeft'); const sh = I.held('sprint'); if (H.sprint) { if (sh && !this.sprintWas) this.sprintOn = !this.sprintOn; if (this.mag < .2) this.sprintOn = false; } this.sprintWas = sh; this.sprint = (H.sprint ? this.sprintOn : sh) && this.mag > .2; this.jumpHeld = I.held('jump');
      for (const a of TAPS) if (I.pressed(a)) this.taps.add(a); if (this.taps.delete('jump')) {
        // Physics runs before PlayerHands.update. Reserve this same press for a dodge,
        // even if the guard and jump buttons went down on the very same frame.
        const hud = (c.combat as any)?.hud;
        const guarding = P.state === P.foot && hud?.kind === 'melee' && (H.aim ? !!hud.guardHeld !== I.pressed('aim') : I.held('aim'));
        this.jumpT = guarding ? 9 : 0;
      }
      if (!H.crouch && P.state === P.foot && !this.scripted) this.crouchHeld = I.held('crouch');
      this.useHeld = I.held('use') ? this.useHeld + c.time.raw : 0;
      // The first sample can follow a long frame that predates key-down.
      // Only elapsed time between held samples counts toward riding or bailing.
      this.enterHeld = I.held('enter') && !I.pressed('enter') ? this.enterHeld + c.time.raw : 0;
      const hud = (c.combat as any)?.hud; this.aim = hud ? hud.aim ?? 0 : I.get('aim');
    }
    if (this.old !== null && (raw < .2 || Math.abs(wrapAngle(Math.atan2(this.x, this.y) - this.old)) > 1)) this.old = null; if (this.auto) this.follow(raw);
  }
  fixed(dt: number) { this.jumpT += dt; this.steps++; if (this.auto) this.auto.t -= dt; }
  frame(_dt: number) { }
  jump(within = .16) { if (this.jumpT > within) return false; this.jumpT = 9; return true; }
  // ---- scripted walking (cutscenes, walking up to a car door or a bench)
  drive(p: V3Like, o: { yaw?: number; speed?: number; stop?: number; timeout?: number; /** the person at the controls may break it off by moving */ user?: boolean }): Promise<boolean> { this.auto?.res(false); return new Promise(res => { this.auto = { p: [p[0], p[1], p[2]], yaw: o.yaw, speed: o.speed ?? 1.5, stop: o.stop ?? .22, t: o.timeout ?? 20, user: !!o.user, res, best: 1e9, stuck: 0, fight: 0 }; }); }
  cancel(ok = false) { const a = this.auto; this.auto = null; a?.res(ok); }
  private follow(raw: number) {
    const a = this.auto!, P = this.P, dx = a.p[0] - P.p[0], dz = a.p[2] - P.p[2], d = Math.hypot(dx, dz); if (a.t <= 0 || P.vitals.dead) { this.cancel(false); return; }
    if (a.user && raw > .5 && !this.held) { a.fight += P.ctx.time.raw; if (a.fight > .4) { this.cancel(false); P.ride.cancel(); return; } } else a.fight = 0;
    if (d < a.stop) { this.mag = 0; if (a.yaw === undefined || Math.abs(wrapAngle(a.yaw - P.y1)) < .14) { this.cancel(true); return; } P.foot.faceTo = a.yaw; return; }
    this.yaw = Math.atan2(dx, dz); this.mag = 1; this.cap = Math.max(.45, Math.min(a.speed, Math.sqrt(2 * 5 * Math.max(0, d - a.stop * .5)) + .35));
    // Foot steering can turn at most 10 radians/s. Slow the last few centimetres
    // of a precise approach so a sharp turn cannot orbit the target forever.
    if (a.stop <= .15) this.cap = Math.min(this.cap, Math.max(.18, 6 * d));
    this.sprint = a.speed > 4.2; this.walk = false; if (d < a.best - .05) { a.best = d; a.stuck = 0; } else if ((a.stuck += P.ctx.time.dt) > 2.2) this.cancel(false);
  }
}
