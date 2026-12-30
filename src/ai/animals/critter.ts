// Mind and legs of one four-legged animal: runs its script, walks to goals around trees, people and cars, keeps its paws on the ground, leaps onto benches and walls.
// The body (src/actors/animal.ts) finds gait and paw places by itself from the way `pos` and `yaw` move.
import { Rng, hash32 } from '../../core/rng'; import type { Yard } from './yard';
/** scripts yield seconds to wait or a condition to wait for */ export type Gen = Generator<number | (() => boolean), any, any>;
export type P3 = ArrayLike<number>;
/** m/s of the gaits */ export interface Gaits { slow: number; walk: number; trot: number; run: number; sprint: number }
export const GAITS: Record<string, Gaits> = { cat: { slow: .33, walk: .58, trot: 1.32, run: 2.77, sprint: 4.6 }, kitten: { slow: .23, walk: .41, trot: .93, run: 1.92, sprint: 3.1 }, dog_beagle: { slow: .42, walk: .73, trot: 1.66, run: 3.49, sprint: 5.5 }, dog_shepherd: { slow: .53, walk: .94, trot: 2.08, run: 4.51, sprint: 6.9 }, dog_mestizo: { slow: .47, walk: .83, trot: 1.85, run: 3.96, sprint: 6.1 }, dog_viringo: { slow: .48, walk: .84, trot: 1.88, run: 4.03, sprint: 6.2 }, dog_terrier: { slow: .35, walk: .61, trot: 1.36, run: 2.96, sprint: 4.5 } };
export const wrap = (a: number) => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; };
export const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x;
const DX = new Float32Array(28), DZ = new Float32Array(28), DR = new Float32Array(28), DW = new Float32Array(28); let DN = 0; const TRY = [0, .32, -.32, .66, -.66, 1.05, -1.05, 1.5, -1.5, 2.1, -2.1];
let next = 1;
export class Critter {
  readonly id = next++; kind: 'cat' | 'dog'; /** body, null = nobody sees it */ a: any = null; name = ''; readonly rng: Rng; x = 0; y = 0; z = 0; yaw = 0; v = 0; vx = 0; vz = 0; r = .13; readonly G: Gaits; model: string; coat: string | undefined; scale: number | undefined;
  // where to
  going = false; private gx = 0; private gy = NaN; private gz = 0; private stopR = .15; want = 0; /** heading while standing */ face: number | null = null; private hd = 0; private think = 0; /** seconds without getting nearer */ stuck = 0; private best = 1e9; /** in the middle of a leap */ leaping = false; /** stands on something: height, null = on the ground */ perch: number | null = null; /** walks through solid things (door of the shelter) */ ghost = false; style: string | undefined; crouch = 0; /** not bothered by people closer than this (m) */ near = .34; private gT = 0; private gY = NaN;
  // Briefly pause a free animal's current route while it inspects the offered hand.
  // Keep the goal intact so a cancelled interaction can resume it.
  greeting: any = null;
  // script
  scr: Gen | null = null; private wake = 0; private cond: (() => boolean) | null = null; private exec: Gen | null = null; /** short name of what it does, for tests, saves and debugging */ doing = ''; fear = 0; calmT = 0; dist = 1e9; seen = false; /** who strokes or feeds it right now */ fan: any = null; dead = false; lastNoise = -99;[k: string]: any;
  constructor(readonly Y: Yard, kind: 'cat' | 'dog', readonly seed: number, model: string, coat?: string, scale?: number) { this.kind = kind; this.rng = new Rng(hash32(seed, 4711)); this.model = model; this.coat = coat; this.scale = scale; const g = GAITS[model] ?? GAITS.cat, k = Math.sqrt(scale ?? 1); this.G = { slow: g.slow * k, walk: g.walk * k, trot: g.trot * k, run: g.run * k, sprint: g.sprint * k }; this.r = kind === 'cat' ? .12 : model === 'dog_shepherd' ? .26 : model === 'dog_terrier' ? .15 : .2; }
  get pos(): number[] { return this.a ? this.a.pos : [this.x, this.y, this.z]; }

  // ---------------------------------------------------------------- body
  embody(): boolean {
    if (this.a) return true; const S: any = this.Y.ctx.actors; if (!S?.spawnAnimal) return false; let a: any; try { a = S.spawnAnimal(this.kind, { pos: [this.x, this.y, this.z], yaw: this.yaw, seed: this.seed, coat: this.coat, scale: this.scale, name: this.name || undefined, model: this.model }); } catch (e) { this.Y.warn(e); return false; } if (!a) return false; this.a = a; a.brain = 'animals'; a.critter = this; if (this.name) a.name = this.name; a.title = this.name || undefined; a.fan = null; this.Y.all.add(a);
    const hurt = a.damage?.bind(a); a.damage = (d: any) => this.hit(d, hurt); this.onBody?.(a); if (this.clip) { const c = this.clip; this.clip = null; this.play(c.name, { ...c.o, from: c.o.loop === false ? undefined : this.rng.next() * 2 }); } return true;
  }
  disembody() { const a = this.a; if (!a) return; this.x = a.pos[0]; this.y = a.pos[1]; this.z = a.pos[2]; this.yaw = a.yaw; this.a = null; a.critter = null; this.Y.all.delete(a); if (!a.removed) this.Y.ctx.actors?.remove(a); this.leaping = false; }
  /** what it was hit by */ onBody?: (a: any) => void; onHit?: (d: any) => number;
  private hit(d: any, plain?: (d: any) => void) { const k = this.onHit ? this.onHit(d) : 1; if (k > 0 && plain) plain({ ...d, amount: (d.amount ?? 10) * k }); this.Y.hurt(this, d); }

  // ---------------------------------------------------------------- clips
  private clip: { name: string; o: any } | null = null;
  /** plays an action; returns its length in seconds (3 when unknown) */
  play(name: string, o: { loop?: boolean; hold?: boolean; next?: string; onEnd?: () => void; from?: number; fade?: number; speed?: number } = {}): number { const a = this.a; this.clip = o.loop === false ? null : { name, o }; if (!a) return this.Y.dur(this.model, name); a.play({ clip: name, loop: o.loop ?? true, hold: o.hold, next: o.next, onEnd: o.onEnd, from: o.from, fade: o.fade, speed: o.speed }); return this.Y.dur(this.model, name); }
  rest(name?: string) { this.clip = null; this.a?.stop(name); }
  mood(m: string) { if (this.a) this.a.mood = m; this.feels = m; }
  look(p: P3 | null) { if (this.a) this.a.lookAt = p as any; }
  sound(id: string, o: any = {}) { const A: any = this.Y.ctx.audio; if (!A?.play || this.dist > 60) return; this.lastNoise = this.Y.now; try { A.play(id, { follow: this.a ?? undefined, pos: this.a ? undefined : this.pos, ...o }); } catch (e) { this.Y.warn(e); } }

  // ---------------------------------------------------------------- script
  run(g: Gen | null, doing?: string) { const o = this.scr; this.scr = g; this.cond = null; this.wake = 0; if (doing !== undefined) this.doing = doing; if (o && o !== this.exec) try { o.return(undefined); } catch (e) { this.Y.warn(e); } }
  private step1() { const g = this.scr!; if (this.cond) { if (!this.cond()) return; this.cond = null; } else if (this.Y.now < this.wake) return; const ex = this.exec; this.exec = g; let r: IteratorResult<any>; try { r = g.next(); } catch (e) { this.exec = ex; console.error('[animals] script of', this.name || this.model, e); if (this.scr === g) this.scr = null; return; } this.exec = ex; if (this.scr !== g) { if (!r.done) try { g.return(undefined); } catch (e) { this.Y.warn(e); } return; } if (r.done) { this.scr = null; return; } if (typeof r.value === 'function') this.cond = r.value; else this.wake = this.Y.now + Math.max(.02, +r.value || 0); }

  // ---------------------------------------------------------------- goals
  go(x: number, z: number, speed: number, stop = .15, y = NaN) { this.gx = x; this.gz = z; this.gy = y; this.want = speed; this.stopR = stop; this.going = true; this.face = null; this.stuck = 0; this.best = 1e9; this.think = 0; }
  /** the goal moves (heel, chase): no new start */ aim(x: number, z: number, speed: number, stop = .15) { this.gx = x; this.gz = z; this.want = speed; this.stopR = stop; if (!this.going) { this.going = true; this.stuck = 0; this.best = 1e9; } this.face = null; }
  halt(face?: number) { this.going = false; this.want = 0; if (face !== undefined) this.face = face; }
  get left() { return Math.hypot(this.gx - this.x, this.gz - this.z); }
  put(x: number, y: number, z: number, yaw: number) { this.x = x; this.y = y; this.z = z; this.yaw = this.hd = yaw; this.v = this.vx = this.vz = 0; this.going = false; this.face = null; this.leaping = false; this.gY = NaN; const a = this.a; if (a) { a.pos[0] = x; a.pos[1] = y; a.pos[2] = z; a.yaw = yaw; a.vel[0] = a.vel[2] = 0; a.gait.speed = 0; a.reset?.(); this.Y.ctx.ents.moved(a); } }
  /** goes there; result: arrived. Gives up when it gets no nearer */
  *to(x: number, z: number, speed: number, stop = .15, max = 40): Gen { const t0 = this.Y.now; if (this.perch !== null) yield* this.down(x, z); this.go(x, z, speed, stop); yield () => !this.going || this.stuck > 3.5 || this.Y.now - t0 > max; const ok = !this.going; if (!ok) this.halt(); return ok || this.left < stop + .3; }
  /** leaps to a point (bench, wall, ground) */
  *leap(p: P3, land: number | null): Gen {
    const dx = p[0] - this.x, dz = p[2] - this.z;
    const yaw = Math.hypot(dx, dz) > .1 ? Math.atan2(dx, dz) : this.yaw;
    this.halt(yaw);
    // Resting animals cannot turn until they have stood up.
    if (this.a) yield Math.min(2, Math.max(.02, this.a.stand?.() ?? 0));
    const turnBy = this.Y.now + 2;
    yield () => Math.abs(wrap(yaw - this.yaw)) < .35 || this.Y.now > turnBy;
    const a = this.a;
    if (a) {
      const t0 = this.Y.now;
      let end = false;
      this.leaping = true;
      try {
        a.jumpTo([p[0], p[1], p[2]], () => { end = true; });
        yield () => end || this.a !== a || this.Y.now - t0 > 2.5;
      } catch (e) {
        this.Y.warn(e);
      } finally {
        // Fear, injury and streaming can all interrupt the animation.
        this.leaping = false;
        if (this.a === a) {
          this.x = a.pos[0]; this.y = a.pos[1]; this.z = a.pos[2]; this.yaw = this.hd = a.yaw;
        }
      }
    }
    if (!this.a) { this.x = p[0]; this.y = p[1]; this.z = p[2]; }
    this.perch = land; this.gY = NaN;
    if (land !== null) this.y = land;
  }
  /** from the bench or wall to the ground, in the direction of x, z */
  *down(x: number, z: number): Gen { if (this.perch === null) return; const d = Math.hypot(x - this.x, z - this.z) || 1, k = .55 + Math.max(0, this.y - this.Y.ground(x, z, this.y)) * .35; const px = this.x + (x - this.x) / d * k, pz = this.z + (z - this.z) / d * k; yield* this.leap([px, this.Y.ground(px, pz, this.y), pz], null); }

  // ---------------------------------------------------------------- every frame
  update(dt: number) {
    const a = this.a, Y = this.Y; if (a) { if (a.removed || a.alive === false) { this.dead = true; Y.all.delete(a); this.a = null; return; } if (a.brain !== 'animals') { /* a scene or mission has it */ this.x = a.pos[0]; this.y = a.pos[1]; this.z = a.pos[2]; this.yaw = this.hd = a.yaw; this.lent = true; return; } if (this.lent) { this.lent = false; this.halt(); this.perch = null; this.gY = NaN; this.back?.(); } if (a.ragdoll) { this.x = a.pos[0]; this.y = a.pos[1]; this.z = a.pos[2]; return; } }
    if (this.greeting && (this.fear > 0 || this.greeting !== Y.player ||
        Math.hypot(this.x - this.greeting.pos[0], this.z - this.greeting.pos[2]) > 2.15)) this.greeting = null;
    if (this.scr && !this.greeting) this.step1(); if (this.dead) return; if (this.leaping && a) { this.x = a.pos[0]; this.y = a.pos[1]; this.z = a.pos[2]; this.yaw = this.hd = a.yaw; return; }
    let sp = 0, turn = 0; const up = a && this.going && !this.greeting ? a.stand?.() ?? 0 : 0;
    if (this.going && !this.greeting && up <= .02) { const dx = this.gx - this.x, dz = this.gz - this.z, d = Math.hypot(dx, dz); if (d < this.stopR) { this.going = false; this.want = 0; } else { if ((this.think -= dt) <= 0) { this.think = this.dist < 40 ? .1 : .25; this.steer(dx / d, dz / d, d); } if (d < this.best - .05) { this.best = d; this.stuck = 0; } else this.stuck += dt; const e = wrap(this.hd - this.yaw), t = Math.abs(e); sp = Math.min(this.want, Math.sqrt(2 * 5 * Math.max(0, d - this.stopR * .6)) + .12); if (t > 1.1) sp = Math.min(sp, this.G.walk * .55); else if (t > .5) sp = Math.min(sp, Math.max(this.G.walk, this.want * .55)); turn = clamp(e * 6, -1, 1) * Math.min(6.5, Math.max(2.2, 7 / Math.max(.7, this.v))); if (Math.abs(turn * dt) > t) turn = e / dt; } }
    else if (this.face !== null && !this.going) { const e = wrap(this.face - this.yaw); turn = Math.abs(e) < .05 ? 0 : clamp(e * 5, -2.6, 2.6); if (Math.abs(turn * dt) > Math.abs(e)) turn = e / dt; if (a && Math.abs(e) > .3 && a.posture !== 'stand') turn = 0; }
    const acc = sp > this.v ? (this.want > this.G.trot ? 9 : 3.2) : 7; this.v += clamp(sp - this.v, -acc * dt, acc * dt); if (this.v < .01 && sp === 0) this.v = 0; this.yaw = wrap(this.yaw + turn * dt); const s = Math.sin(this.yaw), c = Math.cos(this.yaw); let nx = this.x + s * this.v * dt, nz = this.z + c * this.v * dt; if (this.pull) { const q = this.pull(nx, nz); nx = q[0]; nz = q[1]; } this.vx = dt > 0 ? (nx - this.x) / dt : 0; this.vz = dt > 0 ? (nz - this.z) / dt : 0; this.x = nx; this.z = nz;
    if (this.perch !== null) this.y = this.perch;
    else {
      // Resting paws still settle after braking or when a sidewalk streams in.
      const moving = this.vx !== 0 || this.vz !== 0 || this.v > 0;
      const period = moving ? (this.dist < 30 ? .05 : .15) : (a && this.dist < 30 ? .35 : 1);
      if (!Number.isFinite(this.gY) || (this.gT -= dt) <= 0 || this.gT > period) {
        this.gT = period;
        this.gY = Y.ground(this.x, this.z, this.y);
      }
      const dy = this.gY - this.y;
      this.y = Math.abs(dy) > .5 || Math.abs(dy) < .0001 ? this.gY : this.y + dy * Math.min(1, dt * 14);
    }
    if (a) { const p = a.pos; const moved = p[0] !== this.x || p[1] !== this.y || p[2] !== this.z; p[0] = this.x; p[1] = this.y; p[2] = this.z; a.yaw = this.yaw; a.vel[0] = this.vx; a.vel[2] = this.vz; const g = a.gait; g.speed = this.v; g.turn = turn; g.style = this.style; g.crouch = this.crouch; if (moved) Y.ctx.ents.moved(a); }
  }
  /** corrects the next position (leash) */ pull?: (x: number, z: number) => number[]; /** somebody gave the body back */ back?: () => void; lent = false; feels = 'calm';
  /** heading that gets nearer without running into something */
  private steer(ux: number, uz: number, d: number) {
    const wish = Math.atan2(ux, uz); if (this.ghost) { this.hd = wish; return; } const Y = this.Y, L = Math.min(d, clamp(this.v * .75 + .5, .55, 2.6)), R = this.r + .05; DN = 0; const put = (x: number, z: number, r: number, w: number) => { if (DN >= 28) return; /* the goal itself may stand in or beside a thing */ if (Math.hypot(x - this.gx, z - this.gz) < r + R) { if (d < r + 1) return; r = Math.max(.02, Math.hypot(x - this.gx, z - this.gz) - R); } DX[DN] = x - this.x; DZ[DN] = z - this.z; DR[DN] = r + R; DW[DN++] = w; };
    Y.solids(this.x, this.z, L + .6, (x, z, r) => put(x, z, r, 3)); Y.movers(this, this.x, this.z, L + 1.2, (x, z, vx, vz, r, w) => put(x + vx * .35, z + vz * .35, r, w)); if (!DN) { this.hd = wish; return; }
    let best = 1e9, at = wish; for (const o of TRY) { const q = wish + o, sx = Math.sin(q), sz = Math.cos(q); let c = Math.abs(o) * .55 + Math.abs(wrap(q - this.yaw)) * .12; for (let i = 0; i < DN; i++) { const x = DX[i], z = DZ[i], R1 = DR[i], in0 = Math.hypot(x, z); if (in0 < R1) { /* already touching: get out */ c += DW[i] * (1 + (x * sx + z * sz) / Math.max(.05, in0)); continue; } const t = clamp(x * sx + z * sz, 0, L), e = Math.hypot(x - sx * t, z - sz * t); if (e < R1) c += DW[i] * (1.4 - e / R1) * (1.25 - t / (L * 2)); else if (e < R1 + .12) c += DW[i] * .12; } if (c < best) { best = c; at = q; } } this.hd = wrap(at);
  }
}
