// Walking body: Jolt CharacterVirtual (or a light capsule for crowds) in WASM plus a kinematic capsule in the world, so rays, cars and debris meet it.
import type { CharBody, Entity, V3Like } from '../core/types';
import { LAYER } from '../core/types';
import { objLayer } from './jolt';
import type { Phys } from './service';

export interface CharDesc { radius: number; height: number; pos: V3Like; mass?: number; entity?: Entity;
  /** light version for crowds: a shape cast instead of CharacterVirtual, same behaviour, half the cost (3 instead of 6 µs per move) */ simple?: boolean; /** LAYER bits that block it */ mask?: number; /** m */ stepUp?: number }
export interface Wall { body: number; entity: Entity | null; normal: number[]; point: number[]; surface: number; /** how fast it runs into it, m/s */ speed: number }

export class Character implements CharBody {
  body = 0; /** feet */ pos = [0, 0, 0]; /** relative to the ground it stands on */ vel = [0, 0, 0]; grounded = false; groundNormal = [0, 1, 0]; groundSurface = 0; groundBody = 0; groundSub = 0; groundEntity: Entity | null = null; push = 1;
  /** velocity of the platform (bus, elevator) under the feet and its turn rate (rad/s, + = left): add it to your own yaw */ groundVel = [0, 0, 0]; groundTurn = 0;
  /** what it is running into right now */ wall: Wall | null = null; /** seconds in the air, and the vertical speed of the last landing in the tick it happens (else 0) */ air = 0; landed = 0;
  /** feet height with stairs and kerbs ironed out, for camera and body */ smoothY = 0; height: number; radius: number; enabled = true; dead = false; private w: number; private smooth0 = 0; private wl: Wall = { body: 0, entity: null, normal: [0, 0, 0], point: [0, 0, 0], surface: 0, speed: 0 }; private stepUp: number; private mask: number; private p0 = [0, 0, 0]; private light = 8;
  constructor(private P: Phys, o: CharDesc) {
    if (!(o.radius > 0 && o.height > o.radius)) { console.warn('[physics] character needs radius and height', o); o = { ...o, radius: o.radius > 0 ? o.radius : .3, height: 1.75 }; } if (!P.sane(o.pos, 'character')) o = { ...o, pos: [0, 0, 0] }; this.radius = o.radius; this.height = o.height; this.stepUp = o.stepUp ?? .38; const L = LAYER; this.mask = o.mask ?? (o.simple ? L.world | L.glass | L.vehicle | L.dynamic : L.world | L.dynamic | L.vehicle | L.glass | L.debris | L.character);
    this.w = P.n.walk_new(o.pos[0], o.pos[1], o.pos[2], o.radius, o.height, o.mass ?? 75, this.mask, objLayer(L.character), o.simple ? 1 : 0); this.set(); const id = P.n.walk_body(this.w) >>> 0; this.body = id; P.adoptProxy(id, L.character); if (o.entity) P.ctx.ents.bind(id, o.entity); for (let i = 0; i < 3; i++) this.pos[i] = this.p0[i] = o.pos[i]; this.smoothY = this.smooth0 = o.pos[1];
  }
  private set() { this.P.n.walk_set(this.w, this.push, this.stepUp, .42, this.light, this.mask); }
  private lastPush = 1;
  /** v = desired horizontal velocity + own vertical velocity (integrate gravity yourself while !grounded, jump = positive v[1]). Call once per fixedUpdate */
  move(v: V3Like, dt: number) {
    const P = this.P; if (this.dead || !P.sane(v, 'character.move', 1e5) || !(dt > 0)) return; if (this.push !== this.lastPush) { this.lastPush = this.push; this.set(); } this.p0[0] = this.pos[0]; this.p0[1] = this.pos[1]; this.p0[2] = this.pos[2]; const was = this.grounded, y0 = this.pos[1], incomingY = v[1], previousBody = this.groundBody;
    P.n.walk(this.w, v[0], v[1], v[2], dt); const F = P.hv(), U = P.U, o = P.io + 1024; this.pos[0] = F[o]; this.pos[1] = F[o + 1]; this.pos[2] = F[o + 2]; this.vel[0] = F[o + 3]; this.vel[1] = F[o + 4]; this.vel[2] = F[o + 5]; this.grounded = U[o + 6] !== 0; this.groundNormal[0] = F[o + 7]; this.groundNormal[1] = F[o + 8]; this.groundNormal[2] = F[o + 9]; const gb = U[o + 10]; this.groundVel[0] = F[o + 12]; this.groundVel[1] = F[o + 13]; this.groundVel[2] = F[o + 14]; this.groundTurn = F[o + 15];
    if (gb && P.has(gb)) { this.groundBody = gb; this.groundSurface = U[o + 11]; this.groundEntity = P.ctx.ents.ofBody(gb); this.groundSub = P.subOf(gb, U[o + 28]); } else { this.groundBody = 0; this.groundEntity = null; this.groundSub = 0; }
    const wb = U[o + 16]; if (wb && P.has(wb)) { const w = this.wl; w.body = wb; w.entity = P.ctx.ents.ofBody(wb); w.surface = U[o + 17]; for (let i = 0; i < 3; i++) { w.normal[i] = F[o + 18 + i]; w.point[i] = F[o + 21 + i]; } w.speed = F[o + 24]; this.wall = w; } else this.wall = null;
    // The walker treats upward motion above 0.1 m/s as a jump, even if
    // an ascending floor has already caught the character from below.
    const rising = !was && !this.grounded && incomingY > .1 && this.groundBody && this.groundNormal[1] > .999;
    // The walker reports the velocity used for this move. A fresh contact
    // still has the previous floor's velocity until the native grounded step.
    if (rising || this.grounded && (!was || previousBody !== this.groundBody || this.landed > 0)) {
      if (this.groundBody && P.motionOf(this.groundBody) !== 'static') {
        P.velAt(this.groundBody, this.pos, this.groundVel);
        this.groundTurn = P.angVel(this.groundBody, LO)[1];
        if (rising && this.groundVel[1] > incomingY) { this.grounded = true; this.vel[1] = 0; }
      } else this.groundVel[0] = this.groundVel[1] = this.groundVel[2] = this.groundTurn = 0;
    }
    this.landed = this.grounded && !was ? Math.max(0, this.groundVel[1] - incomingY) : 0;
    this.air = this.grounded ? 0 : this.air + dt;
    // stairs: the body glides over the steps, falling and lifts are followed at once
    this.smooth0 = this.smoothY; const dy = this.pos[1] - y0; if (this.grounded && was) { const plat = this.groundVel[1] * dt; this.smoothY += plat; const e = this.pos[1] - this.smoothY, sp = Math.hypot(this.vel[0], this.vel[2]); this.smoothY += e * Math.min(1, dt * (9 + sp * 3.2)); if (Math.abs(this.pos[1] - this.smoothY) > .45) this.smoothY = this.pos[1] - Math.sign(e) * .45; } else if (!this.grounded) this.smoothY += dy + (this.pos[1] - dy - this.smoothY) * Math.min(1, dt * 14); else this.smoothY = this.pos[1];
  }
  /** interpolated feet position for this frame; smooth = without the bumps of stairs and kerbs */
  render(out: number[], smooth = true): number[] { const t = this.P.ctx.time.alpha, a = this.p0, b = this.pos; out[0] = a[0] + (b[0] - a[0]) * t; out[2] = a[2] + (b[2] - a[2]) * t; out[1] = smooth ? this.smooth0 + (this.smoothY - this.smooth0) * t : a[1] + (b[1] - a[1]) * t; return out; }
  private cg = 0; private cp = [0, 0, 0]; private cq = [0, 0, 0, 1]; private cf = [0, 0, 0];
  /** how far the ground under the feet (lift, bus, raft, plank) has moved since the last call, as it is drawn: [x, y, z, turn about Y in rad]; null = it stands still. Call it once per frame in update() and pass it on to the animation, whose feet are pinned to places in the world */
  carried(o: number[] = [0, 0, 0, 0]): number[] | null {
    const P = this.P, g = this.enabled && this.grounded ? this.groundBody : 0, was = this.cg; if (!g || P.motionOf(g) === 'static') { this.cg = 0; return null; } const p = this.cp, q = this.cq, f = this.cf; P.pose(g, NP, NQ);
    if (was === g) { spin(q, -1, f[0] - p[0], f[1] - p[1], f[2] - p[2], LO); spin(NQ, 1, LO[0], LO[1], LO[2], LO); for (let i = 0; i < 3; i++) o[i] = NP[i] + LO[i] - f[i]; o[3] = 2 * Math.atan2(NQ[1] * q[3] - NQ[3] * q[1] - NQ[2] * q[0] + NQ[0] * q[2], NQ[3] * q[3] + NQ[0] * q[0] + NQ[1] * q[1] + NQ[2] * q[2]); if (o[3] > Math.PI) o[3] -= 2 * Math.PI; else if (o[3] < -Math.PI) o[3] += 2 * Math.PI; }
    this.cg = g; for (let i = 0; i < 3; i++) p[i] = NP[i]; for (let i = 0; i < 4; i++) q[i] = NQ[i]; this.render(f, false); return was === g && Math.abs(o[0]) + Math.abs(o[1]) + Math.abs(o[2]) + Math.abs(o[3]) > 1e-6 ? o : null;
  }
  teleport(p: V3Like) {
    if (this.dead || !this.P.sane(p, 'character.teleport')) return;
    this.P.n.walk_place(this.w, p[0], p[1], p[2]);
    for (let i = 0; i < 3; i++) {
      this.pos[i] = this.p0[i] = p[i];
      this.vel[i] = this.groundVel[i] = 0;
      this.groundNormal[i] = i === 1 ? 1 : 0;
    }
    this.smoothY = this.smooth0 = p[1];
    this.grounded = false;
    this.air = this.landed = this.groundTurn = this.groundBody = this.groundSub = this.groundSurface = this.cg = 0;
    this.wall = this.groundEntity = null;
  }
  /** crouch / stand up; false when there is no head room */
  setHeight(h: number): boolean { if (this.dead) return false; if (!this.P.n.walk_height(this.w, h)) return false; this.height = h; return true; }
  /** inside a vehicle, ragdoll or cut-scene: no collision and no body in the world */
  enable(on: boolean) { if (this.dead || on === this.enabled) return; this.enabled = on; this.P.n.walk_enable(this.w, on ? 1 : 0); }
  remove() { if (this.dead) return; this.dead = true; this.P.chars.delete(this); this.P.disown(this.body); this.P.n.walk_free(this.w); }
}
const NP = [0, 0, 0], NQ = [0, 0, 0, 1], LO = [0, 0, 0];
/** o = q·v (dir 1) or q⁻¹·v (dir −1) */
function spin(q: number[], dir: 1 | -1, x: number, y: number, z: number, o: number[]) { const a = q[0] * dir, b = q[1] * dir, c = q[2] * dir, w = q[3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); o[0] = x + w * tx + b * tz - c * ty; o[1] = y + w * ty + c * tx - a * tz; o[2] = z + w * tz + a * ty - b * tx; }
