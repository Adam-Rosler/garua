// What missions, fights and other systems may ask of a person: go there, follow, sit, say, run away, enter … Each order is a script on the person's own legs, so they still walk around people and wait at kerbs.
import type { Actor, Entity } from '../../core/types'; import type { Peds } from './hub'; import type { Agent, Gen } from './agent'; import { Path } from './path'; import { A } from './jobs'; import { PK, place } from './city'; import { LV } from './react'; import { act1, arrive, enter, gesture, idleHere, phone, seated, seek, sit, travel, turnTo, walkTo, wayTo } from './acts'; import type { Seat } from './places';
export interface Order {
  goTo?: ArrayLike<number>; run?: boolean; stop?: number; yaw?: number; speed?: number;
  follow?: Entity; dist?: number; sit?: any; stand?: boolean; lookAt?: Entity | ArrayLike<number>; say?: { es: string; en: string }; to?: Entity; flee?: Entity | ArrayLike<number>; enter?: string; clip?: string; loop?: boolean; upper?: boolean; secs?: number; wander?: boolean;
}
const wrap = (a: number) => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; }, NEVER = () => Infinity;
export class Orders {
  stats = { given: 0, done: 0, broken: 0 }; constructor(readonly P: Peds) { }
  /** the agent behind an actor; strangers are taken over */
  agent(h: Actor | null | undefined): Agent | null { const P = this.P; if (!h || h.removed || h.alive === false || h.kind === 'player') return null; let a = P.byActor.get(h) ?? null; if (!a || a.dead) { if ((h as any).seat) return null; const b = h.brain; h.brain = 'peds'; a = P.adopt(h); if (!a) h.brain = b; } if (!a) return null; if (h.brain !== 'peds') { h.brain = 'peds'; } if (a.taken) P.regain(a); return a; }
  give(h: Actor, o: Order): Promise<boolean> {
    const P = this.P, a = this.agent(h); if (!a) return Promise.resolve(false); this.stats.given++; if (o.say) { const s = P.say(a, o.say.es, o.say.en, { far: 16 }); if (o.to) a.watch(o.to, P.now + s + 1); return new Promise(r => P.react.later(() => r(!a.dead), s)); }
    if (a.held) a.held.free(a); if (o.wander) { a.ordered = null; P.react.onward(a); return Promise.resolve(true); }
    if (o.flee) { const q: any = o.flee, p = q.pos ?? q; if (a.react >= LV.flee) return this.until(a, () => a.react < LV.flee, 40); P.react.flee(a, P.react.threat(p, { r: 32, k: 1, kind: 'order' + (q.id ?? ''), by: q.pos ? q : null }), .9); return this.until(a, () => a.react < LV.flee, 40); }
    let res!: (v: boolean) => void; const done = new Promise<boolean>(r => res = r), body = this.body(a, o, res); const me = this, token = {}; a.aside(null); if (a.sitting || !a.mobile) { /* the running script stands up first */ } a.run((function* (): Gen { let ok = false; a.ordered = token; a.busy = true; a.react = 0; try { ok = (yield* body) !== false; if (ok) me.stats.done++; } finally { if (!ok) me.stats.broken++; res(ok); if (a.ordered === token) { a.ordered = null; a.busy = false; a.haste = 1; a.rooted = false; a.watch(null); } } if (a.dead || a.leaving) return; a.want = 0; yield a.rng.range(1.2, 4); P.react.onward(a); })()); return done; }
  private until(a: Agent, f: () => boolean, max: number): Promise<boolean> { const P = this.P, e = P.now + max; return new Promise(r => { const t = () => { if (a.dead) r(!!a.leaving); else if (f()) r(true); else if (P.now > e) r(false); else P.react.later(t, .3); }; P.react.later(t, .3); }); }
  private body(a: Agent, o: Order, res: (v: boolean) => void): Gen { return o.goTo ? this.goTo(a, o) : o.follow ? this.follow(a, o, res) : o.sit ? this.sitAt(a, o, res) : o.enter !== undefined ? this.enterAt(a, o.enter, res) : o.clip ? this.clip(a, o) : this.stand(a, o, res); }
  private *goTo(a: Agent, o: Order): Gen { const P = this.P, t = o.goTo!, x = t[0], z = t[t.length > 2 ? 2 : 1]; const v = o.speed ?? (o.run ? P.react.pace(a, .75) : a.v0); a.haste = v > 2.3 ? 1.75 : 1; for (let n = 0; n < 3; n++) { const ok = yield* wayTo(P, a, x + (n ? a.rng.range(-.8, .8) : 0), z + (n ? a.rng.range(-.8, .8) : 0), { speed: v / a.haste, stop: Math.max(.25, o.stop ?? .35), yaw: o.yaw }); if (Math.hypot(a.x - x, a.z - z) < (o.stop ?? .35) + 1.4) return true; if (!ok) yield .4; } return Math.hypot(a.x - x, a.z - z) < 5; }
  // The short follow path is rebuilt every few tenths of a second. Aiming at
  // the same narrow gap each time can pin the follower between two bystanders.
  private passBy(a: Agent, target: Entity, tx: number, tz: number, distance: number, people: Agent[]) {
    const P = this.P;
    if (a.inside || distance < .9) return null;
    P.sim.near(a.x, a.z, 3.5, people);
    let left = 0, right = 0, ahead = Infinity;
    for (const b of people) {
      if (a === b || b.actor === target || Math.abs(b.y - a.y) > 1.4 || b.speed > .3) continue;
      const x = b.x - a.x, z = b.z - a.z, forward = x * tx + z * tz, offset = z * tx - x * tz;
      const margin = a.r + b.r + .48;
      if (forward < .1 || forward > distance + .35 || Math.abs(offset) > margin + .7) continue;
      left = Math.min(left, offset - margin);
      right = Math.max(right, offset + margin);
      if (Math.abs(offset) < margin) ahead = Math.min(ahead, forward);
    }
    if (!Number.isFinite(ahead)) return null;
    for (const side of (-left < right ? [left, right] : [right, left])) {
      if (Math.abs(side) > 2.1) continue;
      const x = a.x + tx * ahead - tz * side, z = a.z + tz * ahead + tx * side;
      if (P.obst.clear(x, z, a.r + .1)) return { x, z, until: P.now + 2.5 };
    }
    return null;
  }
  /** keeps near somebody until another order comes */
  private *follow(a: Agent, o: Order, res: (v: boolean) => void): Gen {
    const people: Agent[] = [];
    let pass: {x: number; z: number; until: number} | null = null;
    const P = this.P, e: any = o.follow, D = o.dist ?? 1.8; let near = false; a.mobile = true; a.rooted = false; for (; ;) { if (e.removed || e.dead || e.alive === false) return true; const p = e.vehicle?.pos ?? e.pos, dx = p[0] - a.x, dz = p[2] - a.z, d = Math.hypot(dx, dz) || .01, v = Math.hypot(e.vel?.[0] ?? 0, e.vel?.[2] ?? 0);
      if (d > D + .5) { const sp = Math.min(o.run === false ? 1.9 : P.react.pace(a, .9), Math.max(.8, v * 1.05 + (d - D) * .55)); a.haste = sp > 2.3 ? 1.75 : 1; a.watch(null); if (d > 16) { let R: any; P.life.way(a.x, a.z, [p[0], p[2]]).then(r => R = r ?? null, () => R = null); yield () => R !== undefined; if (R?.e?.length) { a.go(Path.route(P.g!, R.e, R.s0, R.s1, [[a.x, a.y, a.z]]), { speed: sp / a.haste, stop: 1 }); const t = P.now, q0 = p[0], q2 = p[2]; yield () => a.done || P.now - t > 4 || Math.hypot(p[0] - a.x, p[2] - a.z) < 9 || Math.hypot(p[0] - q0, p[2] - q2) > 12; continue; } } 
        if (pass && (P.now > pass.until || Math.hypot(pass.x - a.x, pass.z - a.z) < .4 ||
          (pass.x - a.x) * dx + (pass.z - a.z) * dz < -.5 * d)) pass = null;
        pass ??= this.passBy(a, e, dx / d, dz / d, d - D + Math.min(v * 2, D + .6), people);
        if (pass) {
          const x = pass.x - a.x, z = pass.z - a.z;
          // Look through the waypoint so the walker does not brake at it.
          const k = 1 + 1.3 / Math.max(.4, Math.hypot(x, z));
          P.line(a, a.x + x * k, a.z + z * k, { speed: sp / a.haste, stop: .18, hw: .34 });
        }
        else P.line(a, p[0] - dx / d * D, p[2] - dz / d * D, { speed: sp / a.haste, stop: .3, hw: 1.2 });
        yield pass ? .2 : d > 5 ? .5 : .3; }
      else { pass = null; if (!near) { near = true; res(true); } a.haste = 1; if (v < .3) { a.halt(Math.atan2(dx, dz)); a.watch(e, P.now + 2); } else { P.line(a, a.x + (e.vel?.[0] ?? 0) * .8, a.z + (e.vel?.[2] ?? 0) * .8, { speed: v, stop: .1, hw: 1.2 }); } yield .3; } } }
  /** seat = spot of nav or interiors, or a point */
  seat(q: any, yaw?: number): Seat { const P = this.P, p = q.pos ?? q, y = P.y(p[0], p[2], p[1]); const h = q.seatY ?? (p[1] - y > .25 && p[1] - y < .7 ? p[1] - y : .45); return { i: -1, x: p[0], y, z: p[2], yaw: yaw ?? q.yaw ?? 0, h, kind: 0 }; }
  private *sitAt(a: Agent, o: Order, res: (v: boolean) => void): Gen { const P = this.P, s = this.seat(o.sit, o.yaw); const e = P.now + (o.secs ?? 1e9); if (Math.hypot(s.x - a.x, s.z - a.z) > 6) yield* wayTo(P, a, s.x + Math.sin(s.yaw) * .8, s.z + Math.cos(s.yaw) * .8, { stop: .7, speed: o.run ? 2.4 : undefined }); yield* sit(P, a, s, idle => (function* (): Gen { res(true); yield* seated(P, a, A.bench, idle, () => e); })()); return true; }
  private *stand(a: Agent, o: Order, res: (v: boolean) => void): Gen { const P = this.P, l: any = o.lookAt, p = l ? l.pos ?? l : null; a.halt(o.yaw ?? (p ? P.dir(a, p[0], p[2]) : undefined)); if (l) a.watch(l.pos ? l : [p[0], p[1], p[2]], P.now + 1e6); a.rooted = true; res(true); const e = P.now + (o.secs ?? 1e9); while (P.now < e) { if (l?.pos) a.face = P.dir(a, l.pos[0], l.pos[2]); if (l) yield 1; else yield* idleHere(P, a, Math.min(8, e - P.now)); } return true; }
  private *clip(a: Agent, o: Order): Gen { const P = this.P, n = String(o.clip).replace(/^[mf]_/, ''); if (!P.clip(a, n)) return false; if (o.yaw !== undefined) yield* turnTo(P, a, o.yaw); a.want = 0; if (o.loop) { const e = P.now + (o.secs ?? 8); if (o.upper) a.gest(n, { loop: true }); else a.pose(n, { loop: true }); try { yield () => P.now > e; } finally { if (o.upper) a.gest(null); else a.pose(null); } return true; } if (o.upper) yield* gesture(P, a, n, {}); else yield* act1(P, a, n, {}); return true; }
  private *enterAt(a: Agent, id: string, res: (v: boolean) => void): Gen { const P = this.P, i = P.life.bldg(id); if (i < 0) return false; a.place = place(PK.bldg, i); a.arrived = false; a.hint = -1; a.bound = 0; a.left = 40; a.act = A.visit; a.path = null; if (!(yield* seek(P, a))) return false; yield* travel(P, a); res(true); yield* enter(P, a); return true; }
  // ================================================================ telephone
  /** calls somebody from a place that feels safe; false when the call is broken off */
  call(h: Actor, secs: number): Promise<boolean> {
    const P = this.P, a = this.agent(h); if (!a) return Promise.resolve(false); let res!: (v: boolean) => void; const out = new Promise<boolean>(r => res = r), me = this; a.aside(null); if (a.held) a.held.free(a); a.run((function* (): Gen { let ok = false; a.react = LV.gawk; a.busy = true; try { a.want = 0; a.haste = 1; a.path = null; a.done = true; const D = P.react.danger(a.x, a.z, 26); if (D) { /* behind something: a corner, a tree, a kiosk */ const c = me.cover(a, D.x, D.z); if (c) { P.line(a, c[0], c[1], { speed: 2.6, stop: .3, hw: 1.5 }); yield* arrive(P, a, 4); } const q = P.react.danger(a.x, a.z, 40) ?? D; a.face = P.dir(a, q.x, q.z) + (a.rng.bool(.5) ? 1.9 : -1.9); a.crouch = .35; a.watch([q.x, q.y + 1.2, q.z], P.now + 1.5); } a.rooted = true; const t0 = P.now; yield* phone(P, a, 'call', secs); ok = P.now - t0 > secs - .6; } finally { a.rooted = false; a.crouch = 0; a.busy = false; if (a.react === LV.gawk) a.react = 0; res(ok); } if (a.dead) return; yield a.rng.range(.5, 2); P.react.onward(a); })()); return out; }
  /** a spot within a few steps that has something solid between itself and the danger */
  private cover(a: Agent, x: number, z: number): [number, number] | null { const P = this.P; let b: [number, number] | null = null, bs = 1e9; P.obst.near(a.x, a.z, 7, (ox, oz, r) => { if (r < .16) return; const d = Math.hypot(ox - x, oz - z) || 1, px = ox + (ox - x) / d * (r + .45), pz = oz + (oz - z) / d * (r + .45), s = Math.hypot(px - a.x, pz - a.z); if (s < bs && P.obst.clear(px, pz, .22)) { bs = s; b = [px, pz]; } }); return b; }
  // ================================================================ buses
  /** wants to ride along: steps up to the kerb, raises an arm and counts as waiting there. Without a ride the day goes on */
  wave(a: Agent, x: number, z: number, yaw: number, secs: number) {
    const P = this.P;
    a.aside(null);
    a.run((function* (): Gen {
      const until = P.now + secs;
      a.watch([x + Math.sin(yaw) * 4, a.y + 1.5, z + Math.cos(yaw) * 4], until);
      a.waiting = { x, z, i: -1 };
      try {
        yield* walkTo(P, a, x, z, { yaw, stop: .35, speed: a.v0 * 1.15 });
        a.halt(yaw);
        while (P.now < until) { if (a.actor) yield* act1(P, a, 'hail_taxi', {}); yield a.rng.range(.3, 1.4); }
      } finally { a.waiting = null; a.watch(null); }
      if (!a.dead && !a.leaving) P.resume(a);
    })());
  }
  /** gets into a vehicle at its door */
  board(a: Agent, door: ArrayLike<number>, wait: number) { const P = this.P; a.waiting = null; a.run((function* (): Gen { a.react = LV.glance; yield wait; P.line(a, door[0], door[2], { stop: .3, speed: 1.3, hw: 1 }); yield* arrive(P, a, 9); a.react = 0; if (Math.hypot(a.x - door[0], a.z - door[2]) > 1.6) { P.resume(a); return; } if (a.person) P.life.pins.set(a.person, { at: a.place, act: A.away, until: P.life.now().abs + 22 }); a.lift = .12; P.fade(a); yield 9; })()); }
  /** somebody gets out and goes home or on with the day */
  alight(door: ArrayLike<number>, yaw: number, wait: number) { const P = this.P; P.react.later(() => { const s = Math.sin(yaw), c = Math.cos(yaw), a = P.extra([door[0], door[1], door[2]], { yaw, at: door }); if (!a) return; a.role = 'walker'; a.run((function* (): Gen { P.line(a, a.x + s * 1.9 + c * a.rng.range(-.7, .7), a.z + c * 1.9 - s * a.rng.range(-.7, .7), { speed: 1.1, stop: .3 }); yield* arrive(P, a, 4); if (a.rng.bool(.4)) yield* idleHere(P, a, a.rng.range(2, 6)); P.resume(a); })()); }, wait); }
}
void wrap; void NEVER;
/** an area nobody enters on foot: roadblocks, holes, stages, film sets */
export class Zones {
  list: { x: number; z: number; r: number }[] = []; private t = 0; constructor(private P: Peds) { }
  add(o: { x: number; z: number; r: number }) { const q = { x: o.x, z: o.z, r: o.r }, P = this.P; this.list.push(q); if (q.r < 7) P.obst.blocks.push(q); this.t = 0; return { remove: () => { const i = this.list.indexOf(q); if (i >= 0) this.list.splice(i, 1); const j = P.obst.blocks.indexOf(q); if (j >= 0) P.obst.blocks.splice(j, 1); } }; }
  at(x: number, z: number, m = 0) { for (const q of this.list) if ((q.x - x) ** 2 + (q.z - z) ** 2 < (q.r + m) ** 2) return q; return null; }
  update(dt: number) { if (!this.list.length || (this.t -= dt) > 0) return; this.t = .5; const P = this.P; for (const a of P.sim.all) { if (a.dead || a.held || a.keep || a.taken || a.ordered || a.leaving || a.limp || a.talking || a.react >= LV.flee || a.role === 'extra') continue; const q = this.at(a.x, a.z, 2.5); if (!q || q.r < 7 && Math.hypot(a.x - q.x, a.z - q.z) > q.r - .2) continue; const inn = Math.hypot(a.x - q.x, a.z - q.z) < q.r; if (inn && a.dist > 14 && !P.seen(a.x, a.y, a.z)) { P.remove(a); continue; } if (!inn) { const f = (q.x - a.x) * a.vx + (q.z - a.z) * a.vz; if (f <= 0 || a.role === 'post') continue; } if (a.turned === q && P.now - a.turnedT < 25) continue; a.turned = q; a.turnedT = P.now; a.aside(null); a.run(this.away(a, q)); } }
  /** turns round and takes another way */
  private *away(a: Agent, q: { x: number; z: number; r: number }): Gen {
    const P = this.P, r = a.rng; a.want = 0; a.path = null; a.done = true; if (a.role === 'guest') a.role = 'walker'; a.bound = 0; if (a.dist < 40) { a.watch([q.x, a.y + 1.4, q.z], P.now + 2); yield r.range(.2, 1); if (r.bool(.4)) yield* gesture(P, a, 'gestic_shrug_01', {}); a.watch(null); }
    const u = Math.atan2(a.x - q.x, a.z - q.z); for (let t = 0; t < 6; t++) { const an = u + (t ? (t & 1 ? 1 : -1) * (.3 + t * .28) : 0), D = q.r + r.range(45, 90), e = P.g!.nearest(q.x + Math.sin(an) * D, q.z + Math.cos(an) * D, 35); if (!e || Math.hypot(e.x - q.x, e.z - q.z) < q.r + 12) continue; let R: any; P.life.way(a.x, a.z, [e.x, e.z]).then(v => R = v ?? null, () => R = null); yield () => R !== undefined; if (!R?.e?.length) continue; const p = Path.route(P.g!, R.e, R.s0, R.s1, [[a.x, a.y, a.z]]), d0 = Math.hypot(a.x - q.x, a.z - q.z); let ok = true; for (let s = 6; s < p.len && ok; s += 6) { p.at(s, QQ, 0); if (Math.hypot(QQ.x - q.x, QQ.z - q.z) < Math.min(d0 - 4 - s * .1, q.r - 1)) ok = false; } if (!ok) continue; a.go(p, { speed: a.v0 }); a.arrived = false; yield* arrive(P, a, 20 + p.len); break; }
    P.react.onward(a); }
}
const QQ = { x: 0, y: 0, z: 0, tx: 0, tz: 1, hw: .5, i: 0 };
