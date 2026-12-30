// Vehicles without an object: traffic beyond the simulated radius. One record per vehicle, same models, same looks, lamps by bits.
import type { Service } from './index';
import type { Model } from './models';
import { styleOf, dress, type Style, type StyleOpt } from './look';
import { LAMP } from './mesh';

import { FB, strobe, glare, fadeIn, chan } from './lamps';
interface F { id: string; m: Model; opt: StyleOpt; style: Style | null; rec: number; x: number; y: number; z: number; yaw: number; pitch: number; o: number; shown: number; moved: boolean; dist: number; used: boolean; lampO: number; head: number }
const Q = [0, 0, 0, 1], P = [0, 0, 0], L = new Float32Array(20), T = [0, 0, 0], D = [0, 0, 0], GL = [0, 0, 0, .1];
export class Far {
  private h: F[] = []; private free: number[] = []; count = 0; private n = 0;
  constructor(private S: Service) { }
  add(id: string, o: StyleOpt = {}): number { const m = this.S.models.get(this.S.models.key(id, o.variant)); if (m.state === 'none') this.S.models.load(m.id, 2); const f: F = { id, m, opt: { ...o, seed: o.seed ?? (Math.imul(++this.n, 2654435761) >>> 0) }, style: null, rec: -1, x: 0, y: -999, z: 0, yaw: 0, pitch: 0, o: 0, shown: 0, moved: false, dist: 1e9, used: true, lampO: -1, head: 0 }; const i = this.free.pop() ?? this.h.length; this.h[i] = f; this.count++; return i; }
  /** o = bits FB */
  set(i: number, x: number, y: number, z: number, yaw: number, o = 0, pitch = 0) { const f = this.h[i]; if (!f?.used) return; if (f.x !== x || f.z !== z || f.y !== y || f.yaw !== yaw || f.pitch !== pitch) { f.x = x; f.y = y; f.z = z; f.yaw = yaw; f.pitch = pitch; f.moved = true; } f.o = o; }
  remove(i: number) { const f = this.h[i]; if (!f?.used) return; if (f.rec >= 0) this.S.R.remove(f.rec); f.used = false; f.rec = -1; this.free.push(i); this.count--; }
  /** seed and look of a far vehicle, for a hand-over to a real one */
  look(i: number) { const f = this.h[i]; return f?.used ? { id: f.id, ...f.opt } : null; }
  /** poses, lamps, glare and road light in one pass */
  update(dt: number, near: Map<number, number>) {
    void dt; const S = this.S, R = S.R, cam = S.ctx.view.pos, dark = Math.max(0, Math.min(1, S.ctx.env.state.lamps * 1.4)); for (const f of this.h) { if (!f.used) continue; if (f.rec < 0) { if (!f.m.looks.length || f.y < -900) continue; f.style ??= styleOf(f.m, f.opt); const l = f.m.looks[Math.min(f.m.looks.length - 1, f.style.livery)]; f.rec = R.add(l, false); if (f.rec < 0) continue; dress(R, f.rec, f.style); f.moved = true; f.lampO = -1; const hid = S.hidden({ model: f.m, extra: {}, vid: f.id, spec: f.m.spec, seed: f.opt.seed } as any); if (hid[0] | hid[1]) R.setMask(f.rec, ~hid[0] >>> 0, ~hid[1] >>> 0); f.shown = 0; }
      if (f.moved) { f.moved = false; const cy = Math.cos(f.yaw / 2), sy = Math.sin(f.yaw / 2), cx = Math.cos(-f.pitch / 2), sx = Math.sin(-f.pitch / 2); Q[0] = cy * sx; Q[1] = sy * cx; Q[2] = -sy * sx; Q[3] = cy * cx; P[0] = f.x; P[1] = f.y; P[2] = f.z; R.setPose(f.rec, P, Q, f.shown++ < 1); } else R.rest(f.rec);
      const dx = cam[0] - f.x, dy = cam[1] - f.y, dz = cam[2] - f.z; f.dist = Math.sqrt(dx * dx + dy * dy + dz * dz); const k = R.look[f.rec], d = near.get(k); if (d === undefined || d > f.dist) near.set(k, f.dist); const hide = f.o & FB.hidden ? 0 : 1; if (R.on[f.rec] !== hide) R.on[f.rec] = hide;
      // lamps: indicators and strobes need the clock, the rest only changes with the bits
      const lit = f.o & ~FB.hidden, blink = f.o & (FB.left | FB.right | FB.hazard | FB.blue); if (!lit && f.o === f.lampO) continue; this.levels(f); if (f.o !== f.lampO || blink) { f.lampO = f.o; R.setLamps(f.rec, L); }
      if (!lit || !hide || f.dist > 1000) continue; const fx = Math.sin(f.yaw), fz = Math.cos(f.yaw); if (f.o & FB.dipped && dark > .25 && f.dist < 420) S.pool(f.x, f.y, f.z, f.yaw, f.m.spec.dims[2] / 2, Math.sin(f.pitch), dark); if (f.dist < 18) continue; const facing = (fx * dx + fz * dz) / (Math.sqrt(dx * dx + dz * dz) || 1), fade = fadeIn(f.dist), sp = Math.sin(f.pitch);
      for (const q of f.m.spec.lights) { if (!(L[chan(q)] > 0) || !glare(q, L, facing, GL)) continue; const p = q.pos; T[0] = f.x + fx * p[2] + fz * p[0]; T[1] = f.y + p[1] + sp * p[2]; T[2] = f.z + fz * p[2] - fx * p[0]; S.glow(T, GL, fade); } } }
  /** lamp channels from the bits */
  private levels(f: F) { const S = this.S, b = f.o, on = (S.now * 1.48 + f.style!.seed * 7) % 1 < .52 ? 1 : 0; L.fill(0); if (b & FB.dipped) { L[LAMP.head - 1] = L[LAMP.tail - 1] = L[LAMP.plate - 1] = 1; L[LAMP.drl - 1] = .35; } if (b & FB.brake) L[LAMP.brake - 1] = 1; if (b & (FB.left | FB.hazard)) L[LAMP.indL - 1] = on; if (b & (FB.right | FB.hazard)) L[LAMP.indR - 1] = on; if (b & FB.blue) { L[LAMP.blueA - 1] = strobe(S.now, false); L[LAMP.blueB - 1] = strobe(S.now, true); L[LAMP.red - 1] = L[LAMP.blueB - 1]; } if (f.m.spec.type === 'bus' && b & FB.dipped) L[LAMP.cabin - 1] = L[LAMP.taxi - 1] = 1; }
}
