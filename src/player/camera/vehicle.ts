// Cameras for everything one can sit in, and for the paraglider: chase (near / far), bonnet, driver's eyes.
import type { Vehicle } from '../../core/types';
import { clamp, damp, quat, sat, v3, wrapAngle } from '../../core/math';
import { Kick, Spring, SpringAngle, fbm1 } from '../util';
import { Boom } from './boom';
import type { CameraRig } from './index';
import { dirOf, type Pose } from './pose';
export class VehicleCam {
  private yaw = new SpringAngle(); private ox = 0; private oy = 0; private idle = 0; private dist = new Spring(6); private lag = new Spring(0); private fov = new Spring(0); private rollS = new Spring(0); private slope = new Spring(0); private py = new Spring(0); boom: Boom; private snapped = true; private lastV = 0; private acc = 0; private piv = [0, 0, 0]; private hd = [0, 0, 0]; private tmp = [0, 0, 0]; private q = [0, 0, 0, 1]; private bump = new Kick(3.2, .5); private lastY = 0; private eye = [0, 0, 0]; private rev = 0; private e0 = [0, 0, 0]; private look = new Spring(0); private cl = new Spring(0); private homing = 0;
  constructor(private R: CameraRig) { this.boom = new Boom(R.ctx); }
  snap() { this.snapped = true; this.boom.reset(); this.ox = this.oy = 0; this.idle = 9; this.homing = 0; }
  /** takes over from the camera on foot without turning the picture: the view swings behind the vehicle only once it is driven */
  board(v: Vehicle, yaw: number, pitch: number, close: number) { this.snap(); const f = v3.rot([0, 0, 0], [0, 0, 1], ((v as any).rquat ?? v.quat) as any) as number[]; this.ox = wrapAngle(yaw - Math.atan2(f[0], f[2])); this.oy = clamp(pitch + .125, -.6, .5); this.idle = 0; this.homing = 1; this.cl.set(close); }
  /** mouse / stick: orbit around the vehicle, swings back when the hand rests */
  steer(dx: number, dy: number, dt: number) { if (Math.abs(dx) + Math.abs(dy) > .0004) this.idle = 0; else this.idle += dt; this.ox = wrapAngle(this.ox + dx); this.oy = clamp(this.oy + dy, -.95, .75); }
  /** interpolated pose of the vehicle */
  private at(v: Vehicle, p: number[], q: number[]) { const a: any = v, r = a.rpos ?? v.pos, s = a.rquat ?? v.quat; for (let i = 0; i < 3; i++) p[i] = r[i]; for (let i = 0; i < 4; i++) q[i] = s[i]; }
  update(dt: number, o: Pose, view: 'near' | 'far' | 'bonnet' | 'eye', /** 1 = somebody is at the door, framed like a person */ close = 0) {
    const R = this.R, P = R.P, v = P.ride.v!, S = v.spec ?? {}, D: number[] = S.dims ?? [1.8, 1.5, 4.4], c = this.tmp, q = this.q; this.at(v, c, q); const sp = v.speed, as = Math.abs(sp), sn = this.snapped, f = v3.rot([0, 0, 0], [0, 0, 1], q) as number[], u = v3.rot([0, 0, 0], [0, 1, 0], q) as number[]; const head = Math.atan2(f[0], f[2]); const two = P.ride.two, heli = v.type === 'heli', motion = R.motion;
    this.acc = damp(this.acc, dt > 0 ? clamp((sp - this.lastV) / dt, -14, 14) : 0, 6, dt); this.lastV = sp;
    if (view === 'bonnet' || view === 'eye') { this.inner(v, dt, o, view, c, q, D, f, u, head, sp); this.snapped = false; return; }
    // yaw: heading, pulled towards where it really goes (slides), smoothed more when slow
    const vel = v.vel ?? [0, 0, 0], vs = Math.hypot(vel[0], vel[2]); let base = head; if (vs > 3 && sp > 0 && !heli) base = head + clamp(wrapAngle(Math.atan2(vel[0], vel[2]) - head), -.9, .9) * .55 * sat((vs - 3) / 6); this.rev = damp(this.rev, sp < -1.2 && P.ctx.input.lastDevice === 'pad' ? 1 : 0, 3, dt); if (this.idle > 1.5 && as > 3) { const k = 1 - Math.exp(-dt * (this.idle > 2.2 ? 2.6 : 1.2)); this.ox -= this.ox * k; this.oy -= this.oy * k; } if (P.ride.driving && as < 3 && this.homing > 0 && this.idle > 1.1) { /* first moments at the wheel: come round to the road ahead */ const k = 1 - Math.exp(-dt * 1.7); this.ox -= this.ox * k; this.oy -= this.oy * k; if (Math.abs(this.ox) < .06) this.homing = 0; } else if (as > 6) this.homing = 0; const cl = this.cl.to(close, close > this.cl.x ? .28 : .42, dt); if (cl > .3 && P.ride.a) this.doorSide(v, head, dt);
    // Follow keyboard corrections promptly, still tracking the actual heading and slide.
    const follow = P.ride.keyboardDrive && P.ride.driving ? .7 : 1;
    if (sn) this.yaw.set(base); else this.yaw.to(base, as < 1 ? .55 : clamp(.36 - as * .0045, .17, .36) * follow, dt);
    const yaw = wrapAngle(this.yaw.x + this.ox + (R.back ? Math.PI : 0)), sl = Math.asin(clamp(f[1], -.6, .6)); sn ? this.slope.set(sl) : this.slope.to(sl * (v.wheelsOnGround === 0 ? .2 : .75), .4, dt); const pitch = clamp((two ? -.14 : -.125) - Math.max(0, D[1] - 1.7) * .035 + this.slope.x * (R.back ? -1 : 1) * Math.cos(this.ox) + this.oy, -1.2, .7);
    const L = D[2], H = D[1], far = view === 'far' ? 1.42 : 1, tall = Math.max(0, H - 1.7);
    const road = two || v.type === 'car' || v.type === 'truck' || v.type === 'bus';
    const lift = (road ? .18 : .42) + (view === 'far' ? .3 : 0), pivot = H * (two ? .9 : .82);
    let want = (L * .62 + (two ? 2.75 : 3.15) + (heli ? 4 : 0) + tall * 2.3) * far;
    if (road) {
      // Fit the rear tyres and bumper in the default chase view. Project the
      // bottom of the vehicle from the pivot using the user's vertical FOV.
      // Use the resting angles so orbiting and road bumps never pump the zoom.
      const angle = (two ? .14 : .125) + tall * .035, sin = Math.sin(angle), cos = Math.cos(angle);
      const rear = L * .5 + .2, height = pivot + lift, half = Math.tan((R.baseFov + 3 * Math.PI / 180) * .5);
      const fit = rear * cos - height * sin + (height * cos + rear * sin) / (.82 * half);
      want = Math.max(want, fit * (view === 'far' ? 1.12 : 1));
    }
    want += sat(as / 48) * (motion ? .95 : .3);
    if (cl > .001) want += (3.5 * far - want) * cl; sn ? this.lag.set(0) : this.lag.to(motion ? clamp(this.acc * .05, -.4, .5) : 0, .22, dt); want += this.lag.x; const d = sn ? this.dist.set(want) : this.dist.to(want, .3, dt);
    // pivot rides on the body but filters the suspension
    const up = Math.max(u[1], .2); const py = c[1] + pivot * up + lift; if (sn) { this.py.set(py); } else { this.py.to(py, .07, dt); if (Math.abs(this.py.x - py) > .5) this.py.x = py - Math.sign(py - this.py.x) * .5; } const V = this.piv, h = this.hd; h[0] = c[0]; h[1] = c[1] + H * .75; h[2] = c[2]; V[0] = c[0] + f[0] * .2; V[1] = this.py.x; V[2] = c[2] + f[2] * .2; if (cl > .001) { const p = P.pos; h[0] += (p[0] - h[0]) * cl; h[1] += (p[1] + 1.45 - h[1]) * cl; h[2] += (p[2] - h[2]) * cl; V[0] += (p[0] - V[0]) * cl; V[1] += (p[1] + 1.62 - V[1]) * cl; V[2] += (p[2] - V[2]) * cl; }
    this.boom.solve(h, V, yaw, pitch, d, [P.char?.body ?? 0, v.body ?? 0], dt, o.p, as); o.yaw = yaw + this.boom.sway; o.pitch = pitch; const fk = motion ? 1 : .35; const ft = Math.pow(sat(as / 52), 1.15) * 12.5 * fk + (P.ride.focusing ? -5 : 0); const fv = sn ? this.fov.set(ft) : this.fov.to(ft, .35, dt); o.fov = R.baseFov + (3 + fv) * Math.PI / 180; o.near = .1;
    // life: road buzz, wind, a hint of lean into the corner
    const lat = as * (v.spec?.wheelbase ? Math.tan((v as any).steer ? (v as any).steer * .55 : P.ride.steer * .4) / v.spec.wheelbase * as : 0); this.rollS.to(motion ? clamp(lat * .0016, -.02, .02) : 0, .35, dt); const n = motion ? sat(as / 40) : 0, t = R.t; o.roll = this.rollS.x + n * .0022 * fbm1(t * 1.9, 51); o.yaw += n * .0024 * fbm1(t * 1.5, 52) + (motion ? .0012 * fbm1(t * .3, 55) : 0); o.pitch += n * .0026 * fbm1(t * 2.3, 53) + this.bump.step(dt) * .01; const vy = v.vel?.[1] ?? 0; if (Math.abs(vy - this.lastY) > 1.1 && motion) this.bump.hit(clamp((vy - this.lastY) * .5, -3, 3)); this.lastY = vy; this.snapped = false; R.yaw = yaw; R.pitch = pitch;
  }
  /** a tall vehicle must not stand between us and the person at its door */
  private doorSide(v: Vehicle, head: number, dt: number) { const P = this.R.P, a = P.ride.a, D = v.spec?.dims ?? [1.8, 1.5, 4.4]; if (D[1] < 1.68 || this.idle < .5) return; const out = a.side > 0 ? head + Math.PI / 2 : head - Math.PI / 2, d = wrapAngle(this.yaw.x + this.ox + Math.PI - out), lim = 1.05; if (Math.abs(d) > lim) this.ox = wrapAngle(this.ox + (Math.sign(d) * lim - d) * (1 - Math.exp(-dt * 3.4))); }
  private inner(v: Vehicle, dt: number, o: Pose, view: 'bonnet' | 'eye', c: number[], q: number[], D: number[], f: number[], u: number[], head: number, sp: number) {
    const R = this.R, P = R.P, as = Math.abs(sp), S = v.spec ?? {}; if (this.idle > 1.6 && as > 4) { const k = 1 - Math.exp(-dt * 2.4); this.ox -= this.ox * k; this.oy -= this.oy * k; } const steer = this.look.to(view === 'eye' && as > 2 ? -P.ride.steer * .28 : 0, .35, dt); const ox = clamp(this.ox, -2.6, 2.6) + steer + (R.back ? Math.PI : 0), oy = clamp(this.oy, -1, .8);
    if (view === 'bonnet') { const van = D[1] > 1.85 || v.type === 'bus' || v.type === 'truck', l = S.camera?.bonnet ?? (P.ride.two ? [0, D[1] + .13, D[2] * .09] : van ? [0, D[1] * .6, D[2] / 2 - .1] : [0, D[1] * .8, D[2] * .13]); v3.rot(this.eye, l, q); for (let i = 0; i < 3; i++) o.p[i] = c[i] + this.eye[i]; const V: any = v; if (P.ride.two && V.grip) { /* over the handlebar, dials in the lower part of the picture */ const a = V.grip(-1, this.e0), x = [a[0], a[1], a[2]], b = V.grip(1, this.e0); if (isFinite(x[0]) && isFinite(b[0]) && Math.hypot(x[0] - c[0], x[2] - c[2]) < 2.5) for (let i = 0; i < 3; i++) o.p[i] = (x[i] + b[i]) / 2 + u[i] * .19 - f[i] * .36; } }
    else { const e = this.e0; P.ent.bonePos('head', e); const s = S.seats?.[P.ride.seat]?.pos ?? [.4, .6, 0]; const bad = !isFinite(e[0]) || Math.hypot(e[0] - c[0], e[2] - c[2]) > D[2]; if (bad || (P.ent as any).stub) { v3.rot(e, [s[0], s[1] + .66, s[2] + .06], q); for (let i = 0; i < 3; i++) e[i] += c[i]; } else { for (let i = 0; i < 3; i++) e[i] += u[i] * .085 + f[i] * (P.ride.two ? .03 : .1); } // the neck absorbs the small stuff, in the frame of the car
      const inv = quat.conj([0, 0, 0, 1], q), l = v3.rot([0, 0, 0], [e[0] - c[0], e[1] - c[1], e[2] - c[2]], inv) as number[]; if (this.snapped) for (let i = 0; i < 3; i++) this.eye[i] = l[i]; else for (let i = 0; i < 3; i++) this.eye[i] = damp(this.eye[i], l[i], 9, dt); v3.rot(o.p, this.eye, q); for (let i = 0; i < 3; i++) o.p[i] += c[i]; }
    // look direction in the frame of the car; horizon keeps a little of its own
    /* the eyes rest on the road a little ahead: wheel, hands and dials are in the lower third of the picture */ const rest = P.ride.two ? view === 'eye' ? S.cls === 'trimoto' ? -.4 : -.32 : -.13 : view === 'bonnet' ? 0 : D[1] > 1.85 ? -.12 : -.155; const lq = quat.euler([0, 0, 0, 1], ox, -(oy + rest * Math.max(0, Math.cos(ox))), 0), w = quat.mul([0, 0, 0, 1], q, lq), d = v3.rot([0, 0, 0], [0, 0, 1], w) as number[], x = v3.rot([0, 0, 0], [1, 0, 0], w) as number[]; o.yaw = Math.atan2(d[0], d[2]); o.pitch = Math.asin(clamp(d[1], -1, 1)); const flat = [Math.cos(o.yaw), 0, -Math.sin(o.yaw)]; const roll = Math.asin(clamp(x[1], -1, 1)); void flat; o.roll = roll * (P.ride.two ? .55 : .7); const k = R.motion ? sat(as / 45) : 0; o.fov = R.baseFov + (view === 'eye' ? (P.ride.two ? 19 : 12) + 3 * k : 6 + 9 * k) * Math.PI / 180; o.near = view === 'eye' ? .035 : .06; const t = R.t; o.pitch += k * .0022 * fbm1(t * 3.1, 61); o.yaw += k * .0016 * fbm1(t * 2.4, 62); this.yaw.set(head); R.yaw = o.yaw; R.pitch = o.pitch;
  }

  // ---- paraglider: behind and a little below the wing, so one sees the canopy, the coast and where the lift is
  private gy = new SpringAngle(); private gd = new Spring(8); private gh = new Spring(1);
  glide(dt: number, o: Pose, view: 'near' | 'far' | 'eye') {
    const R = this.R, P = R.P, g = P.glide, sn = this.snapped, p = P.pos, fly = g.phase === 'fly' || g.phase === 'stall'; if (this.idle > 2.6 && fly) { const k = 1 - Math.exp(-dt * .9); this.ox -= this.ox * k; this.oy -= this.oy * k; } if (sn) this.gy.set(g.psi); else this.gy.to(g.psi, fly ? .75 : .5, dt); const yaw = wrapAngle(this.gy.x + this.ox + (R.back ? Math.PI : 0));
    if (view === 'eye') { P.ent.bonePos('head', this.e0); const e = this.e0; if (!isFinite(e[0]) || (P.ent as any).stub) { e[0] = p[0]; e[1] = p[1] + 1.5; e[2] = p[2]; } const y = wrapAngle(g.psi + this.ox); o.p[0] = e[0] + Math.sin(y) * .12; o.p[1] = e[1] + .09; o.p[2] = e[2] + Math.cos(y) * .12; o.yaw = y; o.pitch = clamp(this.oy - .08, -1.3, 1.25); o.roll = g.phi * .8; o.fov = R.baseFov + 14 * Math.PI / 180; o.near = .05; this.snapped = false; R.yaw = y; R.pitch = o.pitch; return; }
    /* far enough that the whole wing is in the picture: on the grass it lies up to 9 m behind the pilot and swings up through an arc of that length */ const want = (fly ? 11.6 : 12.4) * (view === 'far' ? 1.45 : 1); const d = sn ? this.gd.set(want) : this.gd.to(want, .9, dt), hw = fly ? 2.3 : 1.9, h = sn ? this.gh.set(hw) : this.gh.to(hw, .8, dt); const pitch = clamp((fly ? .045 : -.04) + this.oy, -1.25, .9); const V = this.piv, H = this.hd; H[0] = p[0]; H[1] = p[1] + 1.2; H[2] = p[2]; V[0] = p[0]; V[1] = p[1] + h + 1.1; V[2] = p[2]; this.boom.solve(H, V, yaw, pitch, d, [P.char?.body ?? 0], dt, o.p, 8); o.yaw = yaw + this.boom.sway; o.pitch = pitch; o.roll = R.motion ? this.rollS.to(g.phi * .16, .6, dt) : 0; o.fov = R.baseFov + (fly ? 13 : 7) * Math.PI / 180; o.near = .1; const n = R.motion ? .5 + R.windK : 0, t = R.t; o.yaw += n * .003 * fbm1(t * .9, 71); o.pitch += n * .003 * fbm1(t * 1.1, 72); this.snapped = false; R.yaw = yaw; R.pitch = pitch;
  }
}
void dirOf;
