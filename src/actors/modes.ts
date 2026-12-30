// Everything that is not walking: swimming, diving, falling, gliding, ladders, sliding, riding. Loops that run on their own clocks and fill the clip mix.
import type { Human } from './human'; import type { Clip } from './clips'; import { clamp, hl } from './pose'; import { qMul, qRot, qSet, type F32 } from './qmath'; import { seatClip } from './seat';
const T = new Float32Array(16);
/** gait styles without ground contact */ export const AIR = new Set(['fall', 'swim', 'dive', 'ladder', 'glide', 'slide', 'climb']);
/** state of the special loops of one body */
export class Mode { c: Clip | null = null; t = 0; rate = 1; key = ''; pitch = 0; y0 = 0; /** pedals 0..1 */ crank = 0; /** nominal hip point of the seat clip, eased */ sx = 0; sy = 0; sz = 0; sOn = false; /** seat slid forward to reach the wheel */ fwd = 0; /** 0..1 sideways lean of a rider, + = left */ lean = 0; /** feet on pegs, pedals or floor 0..1; feet on the road (left, right); right foot on the brake */ pw = 0; gnd = [0, 0]; brk = 0 }
/** the loop of the present style; false when the person simply stands and walks */
export function special(h: Human, dt: number): boolean {
  const M = h.mode, L = h.lib, st = h.gait.style; let n = '', rate = 1, fade = .3, sync = -1; const z = h.scale; const wantP = st === 'dive' && !h.seat ? clamp(h.swim?.pitch ?? Math.atan2(h.vyVel, Math.max(.35, Math.hypot(h.mv[0], h.mv[1]))), -1.35, 1.35) : 0; if (M.pitch !== wantP) { M.pitch += (wantP - M.pitch) * hl(dt, .12); if (!wantP && Math.abs(M.pitch) < .003) M.pitch = 0; }
  if (h.seat) { n = seatClip(h, dt); rate = M.rate; if (n === 'bike_ride' || n === 'bike_sprint') sync = M.crank; }
  else if (st === 'swim') { const v = Math.hypot(h.mv[0], h.mv[1]), sw = h.swim, cr = M.key === 'swim_crawl', still = M.key === 'swim_idle' || M.key === ''; if (v < (still ? .34 : .2)) n = 'swim_idle'; else if (sw?.fast || v > (cr ? 1.12 : 1.32)) n = 'swim_crawl'; else n = 'swim_breast'; rate = n === 'swim_idle' ? 1 + h.exert * .2 : clamp(v / ((n === 'swim_crawl' ? 1.45 : .95) * z), .62, 1.5); fade = .5; }
  else if (st === 'dive') { n = 'dive_swim'; rate = clamp(Math.hypot(h.mv[0], h.mv[1], h.vyVel) / (1.05 * z), .3, 1.5); fade = .5; }
  else if (st === 'ladder') { n = 'ladder_up'; const c = L.get(n); if (M.key !== n) M.y0 = h.ladderY ?? h.pos[1]; if (c) { const per = c.climb * c.dur || .6; let u = (h.pos[1] - (h.ladderY ?? M.y0)) / per; u -= Math.floor(u); sync = u; } }
  else if (st === 'fall') { n = 'fall_loop'; rate = clamp(.75 - h.vyVel * .05, .8, 1.5); fade = .35; }
  else if (st === 'glide') { n = 'glide_idle'; fade = .5; }
  else if (st === 'slide') { n = 'slide_loop'; fade = .25; }
  else { if (M.key) { M.key = ''; M.c = null; h.blend(.4); } return false; }
  let c = L.get(n) ?? h.svc.resolve(n, h.sex); if (c && !L.open(c)) c = L.get('fall_loop'); if (!c) return false;
  if (M.c !== c) { if (M.c || h.shown) h.blend(fade); M.c = c; M.key = n; M.t = c.loop ? h.rng.next() * c.dur : 0; } M.rate = rate;
  if (sync >= 0) { M.t = sync * c.dur; h.own(c, 1, M.t, 0); } else { M.t += dt * rate; if (c.loop) M.t -= Math.floor(M.t / c.dur) * c.dur; h.own(c, 1, M.t, rate); } return true;
}
/** divers point where they swim: turns the drawn root about the middle of the body (1.1 m above the feet point) */
export function pitchRoot(h: Human, q: F32) { const a = -h.mode.pitch * .5; qSet(T, 0, Math.sin(a), 0, 0, Math.cos(a)); qMul(T, 4, q, 0, T, 0); qRot(T, 8, q, 0, 0, 1.1 * h.scale, 0); qRot(T, 12, T, 4, 0, 1.1 * h.scale, 0); h.rx += T[8] - T[12]; h.ry += T[9] - T[13]; h.rz += T[10] - T[14]; q[0] = T[4]; q[1] = T[5]; q[2] = T[6]; q[3] = T[7]; }
