// ctx.camera: chooses the camera kind of the moment, blends between them, adds life and shocks, and writes ctx.view.
import type { CameraService, Ctx, Entity, V3Like, Vehicle } from '../../core/types';
import { LAYER } from '../../core/types';
import type { RView } from '../../gfx/renderer';
import { clamp, damp, sat, wrapAngle } from '../../core/math';
import { SpringAngle, ease, rightX, rightZ } from '../util';
import type { Player } from '../player';
import { CineCam } from './cinematic';
import { FollowCam } from './follow';
import { FreeCam } from './free';
import { clampPitch, copyPose, dirOf, mixPose, pose, type Pose } from './pose';
import { ScriptCam, type ShotDef } from './script';
import { Shake } from './shake';
import { VehicleCam } from './vehicle';
type FootView = 'near' | 'far' | 'first'; type CarView = 'near' | 'far' | 'bonnet' | 'eye';
export class CameraRig implements CameraService {
  yaw = 0; pitch = -.1; fov = .75; mode: CameraService['mode'] = 'follow'; /** clean picture of this frame (no shake) */ cur = pose(); aimPoint: number[] = [0, 0, 0]; aimHit: Entity | null = null; aimDist = 100; /** 0..1 indoors framing */ inside = 0; t = 0; /** seconds since the view was moved by hand */ fresh = 9; footView: FootView = 'near'; carView: CarView = 'near'; back = false; windK = 0; focus: { dist: number; aperture: number } | null = null;
  follow: FollowCam; veh: VehicleCam; cine: CineCam; free: FreeCam; shots: ScriptCam; private shakes = new Shake(); private old = pose(); private work = pose(); private bT = 0; private bD = 0; private kind = ''; private cutN = 0; private holdYaw: number | null = null; private drift = 0; private snapN = 2; private tgt: Entity | null = null; private fwd = [0, 0, 1]; private up = [0, 1, 0]; private deathT = 0; private wasBack = false; private viewP: number[] = [0, 0, 0]; private phoneCam = false; private wasRide = false; private carWas: CarView | null = null; private wasLen = 9;
  constructor(public ctx: Ctx, public P: Player) { this.follow = new FollowCam(this); this.veh = new VehicleCam(this); this.cine = new CineCam(this); this.free = new FreeCam(this); this.shots = new ScriptCam(this); }
  get photo() { return this.free.photo; } get far() { return this.footView === 'far'; } get firstPerson() { return this.mode === 'first' && this.P.state !== this.P.ride; }
  get motion(): boolean { return (this.ctx.settings.user as any).motion !== false; }
  get baseFov() { return clamp((this.ctx.settings.user.fov || 62) / 1.45, 28, 68) * Math.PI / 180; }
  /** yaw of the picture (look-back turns it round without moving the stick) */ get viewYaw() { return this.back ? wrapAngle(this.yaw + Math.PI) : this.yaw; }
  /** what "forward" on the stick means */ get controlYaw() { if (this.cine.on && this.holdYaw !== null) return this.holdYaw; return this.yaw; }

  // ---- service
  shake(a: number, dur = .4) { this.shakes.trauma(clamp(a, 0, 1), dur * .5); } trauma(a: number) { this.shakes.trauma(a); }
  impulse(d: ArrayLike<number>, a: number) { this.shakes.impulse(d, a, this.yaw); }
  /** recoil: moves the view and stays there */ kick(pitch: number, yaw: number) { this.pitch = clampPitch(this.pitch + pitch); this.yaw = wrapAngle(this.yaw + yaw); }
  script(f: ((t: number, v: RView) => boolean) | null) { this.shots.script(f); } play(s: ShotDef[]) { return this.shots.play(s); } stopShots() { this.shots.stop(true); this.blend(.6); }
  aerial(a: number[], b: number[], yaw: number, fast?: boolean) { return this.shots.aerial(a, b, yaw, fast); }
  cut() { this.cutN = 2; this.bD = 0; } blend(t: number) { copyPose(this.old, this.cur); this.bT = 0; this.bD = t; }
  snap() { this.snapN = 2; this.follow.snap(); this.veh.snap(); this.cut(); } target(e: Entity | null) { this.tgt = e; } reset() { this.shakes.reset(); this.deathT = 0; this.cine.toggle(false); this.snap(); }
  /** crosshair ray before shake */ aimRay(from: V3Like, dir: V3Like) { const o = this.cur; const d = dirOf(o.yaw, o.pitch, this.fwd); for (let i = 0; i < 3; i++) { (from as number[])[i] = o.p[i]; (dir as number[])[i] = d[i]; } return dir; }
  land(v: number) { this.follow.land(v); if (v > 6) this.shakes.trauma(sat((v - 5) / 14) * .5); } roll() { this.shakes.trauma(.12); } wind(k: number, load: number) { this.shakes.gust(k); this.windK = damp(this.windK, k + sat(load - 1.2) * .5, 3, .1); }
  crash(speed: number, pos: number[] | undefined, v: Vehicle) { const k = sat((speed - 1.5) / 18); this.shakes.trauma(.12 + k * .75); const d = pos ? [v.pos[0] - pos[0], .15, v.pos[2] - pos[2]] : [0, 1, 0]; this.shakes.impulse(d, .25 + k * 1.1, this.yaw); }
  blast(p: V3Like, power: number) { const o = this.cur.p, d = [o[0] - p[0], o[1] - p[1], o[2] - p[2]], l = Math.hypot(d[0], d[1], d[2]), k = sat(1.25 * Math.sqrt(power) * 9 / (l + 5)); if (k < .02) return; const go = () => { this.shakes.trauma(k * .85); this.shakes.impulse(d, k * 1.4, this.yaw); }; const delay = l / 340; if (delay < .05) go(); else setTimeout(go, delay * 1000); }
  death() { this.deathT = .001; }

  // ---- input
  /** called when the controls are sampled, before anything uses the yaw */
  look() {
    const c = this.ctx, I = c.input, T = c.time, U: any = c.settings.user, P = this.P; const pad = I.lastDevice === 'pad'; let dx = I.lookX * (pad ? (U.padSens ?? 1) * T.raw * 60 : U.mouse ?? 1), dy = I.lookY * (pad ? (U.padSens ?? 1) * T.raw * 60 : U.mouse ?? 1); if (pad ? U.padInvertY : U.invertY) dy = -dy; if (c.ui?.paused || (c.ui as any)?.busy && !(c.ui as any)?.phone?.isOpen) dx = dy = 0; const z = clamp(this.cur.fov / this.baseFov, .18, 1.05); dx *= z; dy *= z; const moved = Math.abs(dx) + Math.abs(dy) > .0006; this.fresh = moved ? 0 : this.fresh + T.raw; if (!this.free.active && I.pressed('photo') && !P.vitals.dead && !this.shots.active) { this.free.toggle(true); return; } if (this.photo.active) { if (I.pressed('photo') || I.pressed('pause')) this.free.toggle(false); else if (!c.ui && (I.pressed('fire') || I.pressed('enter'))) void this.free.capture(); }
    if (this.free.active) { this.free.look(dx, dy); return; } if (this.shots.active) return; const lock = P.locked; if (!lock) { this.back = I.held('lookBack'); if (I.pressed('camera')) this.nextView(); if (I.pressed('cinematic')) { this.cine.toggle(); if (!this.cine.on) this.cut(); } } else this.back = false; if (P.state === P.ride || P.state === P.glide) { this.veh.steer(-dx, -dy, T.raw); return; }
    this.yaw = wrapAngle(this.yaw - dx); this.pitch = clampPitch(this.pitch - dy); this.assist(T.raw); this.comeRound(T.raw); const go = I.get('fwd') + I.get('back') + I.get('left') + I.get('right') > .1; if (this.cine.on) { if (!go || this.holdYaw === null) this.holdYaw = this.cur.yaw; } else this.holdYaw = null;
  }
  private nextView() { const P = this.P; if (P.state === P.ride) { const l: CarView[] = ['near', 'far', 'bonnet', 'eye']; this.carView = l[(l.indexOf(this.carView) + 1) % l.length]; this.veh.snap(); this.cut(); } else if (P.state === P.glide) { this.carView = this.carView === 'near' ? 'far' : this.carView === 'far' ? 'eye' : 'near'; this.veh.snap(); this.cut(); } else { const l: FootView[] = ['near', 'far', 'first']; this.footView = l[(l.indexOf(this.footView) + 1) % l.length]; if (this.footView !== 'far') this.cut(); } this.ctx.events.emit('cameraView', { foot: this.footView, car: this.carView }); }
  /** seconds since the mouse last turned the view: whoever steers with it keeps the view where it was left */
  private mouseT = 99;
  /** nobody touches the view while walking: it drifts behind the lead and levels out (pad, or keyboard alone) */
  private assist(dt: number) {
    if (this.ctx.input.lastDevice !== 'pad' && this.fresh === 0) this.mouseT = 0; else this.mouseT += dt;
    // Walking without moving the mouse should preserve a first-person sightline.
    if (this.footView === 'first' || this.phoneCam) { this.drift = 0; return; }
    const P = this.P, I = P.intent; const on = this.fresh > (this.ctx.input.lastDevice === 'pad' ? 1 : 3) && (this.ctx.input.lastDevice === 'pad' || this.mouseT > 45) && P.state === P.foot && P.foot.sp > 1 && I.mag > .3 && !P.aiming && !this.tgt; this.drift = damp(this.drift, on ? 1 : 0, 1.6, dt); if (this.drift < .01) return; const d = wrapAngle(P.foot.dir - this.yaw), k = Math.sin(clamp(d, -1.57, 1.57)) * (Math.abs(d) > 2.4 ? 0 : 1); this.yaw = wrapAngle(this.yaw + k * .85 * sat(P.foot.sp / 4) * this.drift * dt); this.pitch += (-.1 - this.pitch) * (1 - Math.exp(-dt * .35 * this.drift)); }

  /** letting yourself down an edge or onto a ladder turns the body round: the view follows, else the lens would end up inside the wall */
  private round = new SpringAngle(); private rounding = false; private roundK = 1;
  private comeRound(dt: number) {
    const P = this.P, y = P.state === P.climb ? P.climb.lookTo : P.state === P.ladderS ? P.ladderS.L.yaw : null; if (y === null || this.fresh < .35) { this.rounding = false; return; } const d = wrapAngle(this.yaw - y); if (!this.rounding) { if (Math.abs(d) < (P.state === P.ladderS ? 1.35 : .9)) return; this.rounding = true; this.round.set(this.yaw); this.roundK = d >= 0 ? 1 : -1; }
    const goal = wrapAngle(y + this.roundK * .5); this.yaw = this.round.to(goal, .5, dt); this.pitch += ((P.state === P.climb ? -.3 : -.16) - this.pitch) * (1 - Math.exp(-dt * 2.2)); if (Math.abs(wrapAngle(this.yaw - goal)) < .02) this.rounding = false;
  }

  // ---- every frame, after all bodies have their final pose
  late(dt: number) {
    const c = this.ctx, P = this.P, T = c.time, raw = Math.min(T.raw, .1), step = c.ui?.paused && !this.photo.active ? 0 : raw; this.t += step; P.timeScale(raw); if (!P.ready) return; const o = this.work; let kind: string; const phone: any = (c.ui as any)?.phone; this.phoneCam = !!phone?.isOpen && phone.app === 'camera' && P.state !== P.ride;
    if (this.tgt && !this.shots.active) { const e = this.tgt, x = e.pos[0] - P.pos[0], z = e.pos[2] - P.pos[2], y = (e.pos[1] + (e.height ?? 1.7) * .8) - (P.pos[1] + 1.5); if (e.removed) this.tgt = null; else if (P.state !== P.ride) { this.yaw = wrapAngle(this.yaw + wrapAngle(Math.atan2(x, z) - this.yaw) * (1 - Math.exp(-raw * 4))); this.pitch += (Math.atan2(y, Math.hypot(x, z)) - this.pitch) * (1 - Math.exp(-raw * 3)); } }
    const foe = P.duel; if (foe && !this.shots.active && !this.free.active && this.fresh > .35 && P.state === P.foot) { const x = foe.pos[0] - P.pos[0], z = foe.pos[2] - P.pos[2]; const l = Math.hypot(x, z); if (l > .4) { /* both in the picture, side by side */ this.yaw = wrapAngle(this.yaw + wrapAngle(Math.atan2(x, z) + .8 * Math.atan(this.follow.shoulder / (3.3 + l)) - this.yaw) * (1 - Math.exp(-raw * 3.2))); this.pitch += (-.12 - this.pitch) * (1 - Math.exp(-raw * 2)); } }
    const ph = P.ride.phase, ride = P.state === P.ride && !!P.ride.v, atDoor = ride && (ph === 'break' || ph === 'pull' || ph === 'open'), moving = atDoor || ph === 'in' || ph === 'out', own = this.footView === 'first' && ride && moving, lead = ride && !own; const fp = this.footView === 'first' || this.phoneCam;
    if (ride !== this.wasRide) { /* whoever looks through the own eyes keeps doing so in the car, and gets the usual view of the car back afterwards */ this.wasRide = ride; if (ride && this.footView === 'first' && (this.carView === 'near' || this.carView === 'far')) { this.carWas = this.carView; this.carView = 'eye'; } else if (!ride && this.carWas) { if (this.carView === 'eye') this.carView = this.carWas; this.carWas = null; } }
    if (this.free.active) { kind = 'free'; this.free.update(raw, o); this.mode = 'free'; }
    else if (this.shots.active && this.shots.update(step, o)) { kind = 'script'; this.mode = 'script'; if (!this.shots.callbackActive) this.focus = this.shots.focus; }
    else if (this.cine.on && !P.vitals.dead && this.cine.update(step, o)) { kind = 'cine'; this.mode = 'cinematic'; }
    else if (lead) { const view: CarView = moving && (this.carView === 'eye' || this.carView === 'bonnet') ? 'near' : this.carView; kind = 'car-' + view; this.mode = 'vehicle'; if (this.kind.slice(0, 3) !== 'car') { if (this.kind === 'follow' && (this.carView === 'near' || this.carView === 'far' || moving)) this.veh.board(P.ride.v!, this.yaw, this.pitch, atDoor ? 1 : 0); else this.veh.snap(); } this.veh.update(step, o, view, atDoor || ph === 'out' ? 1 : 0); }
    else if (P.state === P.glide) { kind = 'glide'; this.mode = 'vehicle'; if (this.kind !== 'glide') this.veh.snap(); this.veh.glide(step, o, this.carView === 'bonnet' ? 'near' : this.carView); }
    else { const first = fp && (own || P.state === P.foot || P.state === P.coverS || P.state === P.climb || P.state === P.swim || P.state === P.seat || P.state === P.ladderS) && !P.vitals.dead; kind = first ? 'first' : 'follow'; this.mode = first ? 'first' : 'follow'; if (this.kind === 'free' || this.kind === 'script' || this.kind === 'cine') this.follow.snap(); if (own && (ph === 'in' || ph === 'out') && this.fresh > .3) { const d = wrapAngle(P.yaw - this.yaw); this.yaw = wrapAngle(this.yaw + d * (1 - Math.exp(-raw * 5))); this.pitch += (-.12 - this.pitch) * (1 - Math.exp(-raw * 3)); } if (!first) this.follow.leaveEyes(); this.follow.update(step, o, first); }
    if (kind !== 'follow') this.follow.unveil();
    if (this.kind !== kind) { const far = Math.hypot(o.p[0] - this.cur.p[0], o.p[1] - this.cur.p[1], o.p[2] - this.cur.p[2]); if (this.kind && this.bD <= 0 && this.cutN === 0 && far < 25 && kind !== 'cine' && kind !== 'script' && kind !== 'free') this.blend(kind.startsWith('car') || kind === 'glide' ? .9 : this.kind.startsWith('car') ? .7 : .35); if (kind !== 'script') this.focus = null; this.kind = kind; }
    this.follow.bare(!c.freeCam && (kind === 'first' || kind === 'car-eye' || kind === 'car-bonnet' && P.ride.two || (kind === 'glide' && this.carView === 'eye')));
    if (this.bD > 0) { this.bT += step; if (this.bT >= this.bD) this.bD = 0; else { const g = { ...o, p: [...o.p] }; mixPose(o, this.old, g, ease.inOut(this.bT / this.bD)); this.safe(o); } }
    if (this.back !== this.wasBack) { this.wasBack = this.back; this.cut(); this.follow.snap(); }
    if (this.phoneCam) o.fov = clamp((phone.fov ?? 58) * Math.PI / 180, .08, 1.4); if (this.deathT > 0 && P.vitals.dead) { this.deathT += raw; const k = sat(this.deathT / 3); if (kind === 'follow') { this.yaw += raw * .09; o.fov *= 1 - .08 * k; } }
    copyPose(this.cur, o); this.aim(raw); const amp = this.motion ? clamp((c.settings.user as any).shake ?? 1, 0, 1.5) * (kind === 'free' ? 0 : kind === 'script' ? .35 : 1) : 0; this.shakes.apply(o, step, amp); this.fov = o.fov; this.write(o); void dt;
  }
  /** while blending between two cameras the lens may not pass through a wall */
  private safe(o: Pose) { const ph = this.ctx.physics, P = this.P; if (!ph) return; const h = [P.pos[0], P.pos[1] + 1.4, P.pos[2]], d = [o.p[0] - h[0], o.p[1] - h[1], o.p[2] - h[2]], l = Math.hypot(d[0], d[1], d[2]); if (l < .3 || l > 30) return; const ig = [P.char?.body ?? 0, P.ride.v?.body ?? 0].filter(Boolean); const q = ph.sphereCast(h, [d[0] / l, d[1] / l, d[2] / l], l, .17, LAYER.world | LAYER.glass, ig); if (q) for (let i = 0; i < 3; i++) o.p[i] = h[i] + d[i] / l * q.dist; }
  private aim(dt: number) { const o = this.cur, ph = this.ctx.physics, P = this.P, f = dirOf(o.yaw, o.pitch, this.fwd); let d = 160; const s = Math.max(0, (P.pos[0] - o.p[0]) * f[0] + (P.pos[1] + 1.3 - o.p[1]) * f[1] + (P.pos[2] - o.p[2]) * f[2]) + .25; this.aimHit = null; if (ph && (P.aiming || this.ctx.time.frame % 3 === 0)) { const h = ph.raycast([o.p[0] + f[0] * s, o.p[1] + f[1] * s, o.p[2] + f[2] * s], f, 300, LAYER.solid | LAYER.character | LAYER.ragdoll, [P.char?.body ?? 0, P.ride.v?.body ?? 0].filter(Boolean)); if (h) { d = h.dist + s; this.aimHit = h.entity; } this.aimDist = P.aiming ? d : damp(this.aimDist, d, 12, dt * 3); } for (let i = 0; i < 3; i++) this.aimPoint[i] = o.p[i] + f[i] * this.aimDist; }
  private write(o: Pose) {
    this.ctx.view.followPlayer = this.mode === 'follow' && !this.ctx.freeCam && !this.phoneCam;
    const c = this.ctx; if (c.freeCam) return; const v = c.view, f = dirOf(o.yaw, o.pitch, [0, 0, 0]); const rx = rightX(o.yaw), rz = rightZ(o.yaw), cr = Math.cos(o.roll), sr = Math.sin(o.roll), ux = -rz * f[1] , uy = rz * f[0] - rx * f[2], uz = rx * f[1]; this.up[0] = ux * cr + rx * sr; this.up[1] = uy * cr; this.up[2] = uz * cr + rz * sr; const jump = Math.hypot(o.p[0] - this.viewP[0], o.p[1] - this.viewP[1], o.p[2] - this.viewP[2]); v.pos = [o.p[0], o.p[1], o.p[2]]; v.fwd = f; v.up = [this.up[0], this.up[1], this.up[2]]; v.fov = o.fov; v.near = o.near; if (this.cutN > 0 || jump > 12) { if (this.cutN > 0) this.cutN--; if (this.cutN === 0 || jump > 12) (c.gfx as any).resetHistory?.(); } this.viewP[0] = o.p[0]; this.viewP[1] = o.p[1]; this.viewP[2] = o.p[2]; void this.snapN; void this.wasLen;
  }
}
