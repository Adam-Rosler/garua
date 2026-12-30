// Runs the real solver on flat ground until a vehicle does what its data sheet says: sprint, top speed, braking distance. Pure code, used by the loader worker.
import type { Spec } from './types';
import { Dyn, type DynCtrl, type Ground } from './dyn';
import { torqueAt } from './spec';
class Flat implements Ground { nx = 0; ny = 1; nz = 0; surf = 1; body = 0; vx = 0; vy = 0; vz = 0; grip = 1; bump = 0; cast(_x: number, oy: number, _z: number, _dx: number, dy: number, _dz: number, max: number) { const t = -oy / dy; return t >= 0 && t <= max ? t : -1; } normal() { } }
const ctl = (): DynCtrl => ({ throttle: 0, brake: 0, steer: 0, handbrake: 0 }); const G = 9.81, RHO = 1.2, DT = 1 / 60;
function start(s: Spec, v: number) { const d = new Dyn(s); d.quality = 1; d.sub = 6; d.p.set([0, s.cg[1], 0]); d.reset(); d.v[2] = v; if (v > 0) d.roll(v); return d; }
function tick(d: Dyn, g: Ground, c: DynCtrl) { const px = d.p[0], py = d.p[1], pz = d.p[2]; d.step(DT, g, c); d.p[0] = px + d.v[0] * DT; d.p[1] = py + d.v[1] * DT; d.p[2] = pz + d.v[2] * DT; }
/** seconds from standstill to v1 (99 = never) */
export function sprint(s: Spec, v1: number, tMax = 40) { const d = start(s, 0), g = new Flat(), c = ctl(); for (let i = 0; i < 40; i++) tick(d, g, c); c.throttle = 1; let t = 0, last = 0; while (t < tMax) { tick(d, g, c); if (d.speed >= v1) return t + DT * (v1 - last) / Math.max(1e-6, d.speed - last); last = d.speed; t += DT; } return 99; }
/** metres from v0 to standstill */
export function stopFrom(s: Spec, v0: number) { const d = start(s, v0), g = new Flat(), c = ctl(); for (let i = 0; i < 20; i++) { d.v[2] = v0; tick(d, g, c); } const z = d.p[2]; c.brake = 1; for (let i = 0; i < 1500 && d.speed > .15; i++) tick(d, g, c); return d.p[2] - z; }
const pull = (s: Spec, v: number) => { const rd = s.wheels.find(w => w.drive > 0)?.r ?? s.wheels[0].r; let F = 0; for (const g of s.gears) { const rpm = v / rd * g * s.final * 9.5493; if (rpm <= s.engine.redline * 1.01) F = Math.max(F, torqueAt(s.engine.curve, rpm) * g * s.final * s.eff / rd); } return F; };
/** drag area that ends the acceleration at topSpeed */
function drag(s: Spec, lo: number, hi: number) { const v = s.topSpeed, c = 2 * (pull(s, v) - s.mass * G * .0135) / (RHO * v * v); s.govern = c > hi * 1.03 ? v : 1e9; s.cdA = Math.max(lo, Math.min(hi, c)); }
export function calibrateDyn(s: Spec): { t: number; want: number; d: number; wantD: number; v1: number } {
  const out = { t: 0, want: 0, d: 0, wantD: 0, v1: 0 }; if (['boat', 'heli', 'glider'].includes(s.type)) return out; const top = s.topSpeed, a50 = +s.raw?.accel50 || 0, lo = s.cdA * .55, hi = s.cdA * 1.7;
  const v1 = top > 31.4 ? 27.78 : a50 && top > 15 ? 13.89 : 0, want = top > 31.4 ? s.accel : a50; if (v1 && want > 2 && want < 90) { let k = 1; for (let i = 0; i < 6; i++) { const t = sprint(s, v1, Math.max(40, want * 1.35)); out.t = t; if (Math.abs(t / want - 1) < .025) break; let f = t > 90 ? 1.25 : (t / want) ** .9; const tot = Math.max(.72, Math.min(1.32, k * f)); f = tot / k; if (Math.abs(f - 1) < .004) break; k = tot; for (const p of s.engine.curve) p[1] *= f; drag(s, lo, hi); }
    /* heavy lorries whose limiter cuts in before the air does: the air takes the rest */ if (s.govern < 1e8) for (let i = 0; i < 6 && out.t < want * .975; i++) { const cap = 2 * (pull(s, top) - s.mass * G * .0135) / (RHO * top * top) * .985; if (s.cdA >= cap) break; s.cdA = Math.min(cap, s.cdA * Math.min(1.3, (want / out.t) ** 1.2)); out.t = sprint(s, v1, Math.max(40, want * 1.35)); }
    out.want = want; out.v1 = v1; }
  // braking: published distance from 100 km/h (or the equal deceleration from what the vehicle can do)
  if (s.brakeDist > 25 && s.brakeDist < 90) { const v0 = Math.min(27.78, top * .85), wantD = s.brakeDist * (v0 / 27.78) ** 2; let k = 1; for (let i = 0; i < 6; i++) { const d = stopFrom(s, v0); out.d = d; if (Math.abs(d / wantD - 1) < .02) break; const tot = Math.max(.62, Math.min(1.6, k * (d / wantD))), f = tot / k; if (Math.abs(f - 1) < .003) break; k = tot; s.tyre.mu *= f; s.tyre.muy /= f; s.brakeF *= f; s.brakeR *= f; } out.wantD = wantD; }
  return out; }
