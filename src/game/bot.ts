// Plays the game by itself. Every waiting step of a script says what the player has to do (Want); this bot does it: with shortcuts (logic mode, for fast tests) or with the keyboard (hands mode, through player.bot).
import { vehicleWillOverlap } from './vehicleSpace';
import { LAYER, type Entity, type V3Like, type Vehicle } from '../core/types'; import type { Game } from './game'; import { quiet, type Step, type Want } from './flow'; import { Path, ahead, d2, d3, floorAt, seaY, yawTo } from './util'; import { quat } from '../core/math';
export interface BotOpt { /** metres per second of the shortcut movement */ speed?: number; /** real input instead of shortcuts */ hands?: boolean; /** how to answer questions */ answer?: (q: string, n: number) => number; /** speed-up of spoken lines */ talk?: number; quietUi?: boolean }
export class LogicBot {
  on = false; o: BotOpt = {}; /** what was done, for reports */ log: string[] = []; private step: Step | null = null; private t = 0; private hit = 0; /** doors tried in vain in this step, and the time spent walking round since */ private tries = 0; private round = 0; /** seconds a vehicle has stood in the way */ private blocked = 0; private task: object | null = null; /** seconds the current step has been pending */ age = 0; oldest = 0; worst = ''; private undo: (() => void)[] = [];
  private walk?: { path: Path; distance: number };
  constructor(private g: Game) { }
  start(o: BotOpt = {}) { if (this.on) this.stop(); this.on = true; this.o = o; this.log = []; this.oldest = 0; this.worst = ''; this.age = 0; this.walk = undefined; const g = this.g, H = g.hud, a = H.answer, f = g.dialog.fast, te = g.testing; g.testing = !o.hands; g.dialog.fast = o.talk ?? (o.hands ? 1 : 24); if (!o.hands || o.answer) H.answer = (q, opt) => o.answer ? o.answer(q, opt.length) : 0; this.undo.push(() => { H.answer = a; g.dialog.fast = f; g.testing = te; }); }
  stop() { this.on = false; for (const u of this.undo.splice(0)) u(); this.step = null; (this.g.ctx.player as any)?.bot?.stop?.(); }
  /** the most specific thing to do right now */
  want(): Step | null { let best: Step | null = null; for (const f of this.g.flows) for (const s of f.pending()) if (s.want.do !== 'wait' && !(s.want.do === 'act' && s.want.ok && !s.want.ok()) && (!best || s.since >= best.since || best.want.do === 'follow')) best = s; return best; }
  update(dt: number) {
    if (!this.on) return; const s = this.want(); if (s !== this.step) { this.step = s; this.walk = undefined; this.t = 0; this.hit = this.tries = this.round = this.blocked = 0; this.task = null; this.age = 0; if (s) this.log.push(`${this.g.time.toFixed(1)} ${s.label}:${s.want.do}`); } if (!s) return; this.t += dt; this.age += dt; if (this.age > this.oldest) { this.oldest = this.age; this.worst = s.label; } if (this.t < .12 || this.g.cine.active && s.want.do !== 'script' && s.want.do !== 'aim') return; if (this.o.hands) this.hands(s.want); else this.logic(s.want, dt);
  }
  private P(): any { return this.g.ctx.player; }
  /** the walk or door in progress; a replaced one ends later and must not free its successor */
  private get busy() { return this.task !== null; }
  private work(p: unknown): Promise<any> {
    const task = this.task = {}, end = () => { if (this.task === task) this.task = null; };
    const done = Promise.resolve(p);
    done.then(end, end);
    return done;
  }
  /** put player (and vehicle) somewhere without physics complaints */
  move(p: V3Like, yaw?: number) { const P = this.P(), v: Vehicle | null = P.vehicle, y = yaw ?? v?.yaw ?? P.yaw ?? 0, c = this.g.ctx; if (v) { // Keep a boat on the water. At a gap between two tunnel slabs,
    // floorY can fall back to the cliff top dozens of metres above us.
    const floor = v.type === 'boat' ? seaY(c, p[0], p[2]) : floorAt(c, p[0], p[2], p[1] + 1);
    const height = v.type !== 'boat' && floor > p[1] + 2 ? p[1] : floor;
    const q = [p[0], height, p[2]], r = quat.euler([0, 0, 0, 1], y, 0, 0); if (v.body !== undefined && c.physics?.has?.(v.body)) { c.physics.setPose(v.body, q, r); c.physics.setVel(v.body, [0, 0, 0], [0, 0, 0]); } for (let i = 0; i < 3; i++) (v.pos as number[])[i] = q[i]; v.yaw = y; for (let i = 0; i < 4; i++) v.quat[i] = r[i]; c.ents.moved(v); if (P.ent !== undefined) { for (let i = 0; i < 3; i++) P.ent.pos[i] = q[i]; c.ents.moved(P.ent); } } else if (P.warp) P.warp([p[0], p[1], p[2]], y); else { for (let i = 0; i < 3; i++) P.ent.pos[i] = p[i]; P.ent.yaw = y; c.ents.moved(P.ent); } }
  private toward(q: V3Like, dt: number, by?: string, course?: Path) {
    const p = this.g.pos, d = d3(p, q), s = (this.o.speed ?? 70) * dt;
    // Underground and other off-network driving has to follow the same
    // centreline as the chase. Chords between goals can cut solid rock.
    const car = this.P().vehicle;
    if (car && course) {
      const a = course.near(car.pos), b = course.near(q);
      const direction = Math.sign(b.s - a.s);
      if (Math.abs(b.s - a.s) > .25) {
        const at = a.s + direction * Math.min(s, Math.abs(b.s - a.s));
        this.move(course.at(at), course.yaw(at, 1.4) + (direction < 0 ? Math.PI : 0));
        return;
      }
    }
    // The shortcut mover still interacts with live physics. Take crossings on long
    // trips instead of repeatedly warping through walls and into moving traffic.
    if (by === 'any' && !this.P().vehicle) {
      if (this.walk && d3(q, this.walk.path.pt(this.walk.path.n - 1)) > 4) this.walk = undefined;
      if (!this.walk && d > 90) {
        const route = this.g.ctx.nav?.walkRoute(p, q);
        if (route?.length) this.walk = { path: new Path([[...p], ...route, [...q]]), distance: 0 };
      }
      if (this.walk && (this.walk.distance += s) < this.walk.path.len) {
        const { path, distance } = this.walk;
        // A moving vehicle can cover an entire crossing in this accelerated
        // mode. Never materialise inside it or an occupied part of the path.
        const next = path.at(distance), [x, y, z] = next;
        const ph = this.g.ctx.physics;
        if (ph?.overlap([x, y + .89, z], 1.6, LAYER.vehicle).length || vehicleWillOverlap(this.g.ctx, next, .55)) return;
        if (ph?.overlap([x, y + .9, z], .5, LAYER.character | LAYER.dynamic).length) return;
        if (this.P().fits?.(x, y + .1, z) === false) return;
        this.move(next, path.yaw(distance));
        return;
      }
    }
    // A flight of stairs in one go: on the straight line between two floors
    // there is nothing to stand on, and it would fall back down for ever.
    const stairs = !car && Math.abs(q[1] - p[1]) > 1.5 && d2(p, q) < 8;
    const k = stairs || d <= s + .4 ? 1 : s / d;
    const next = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
    if (!this.P().vehicle && vehicleWillOverlap(this.g.ctx, next, .25, true)) {
      // A use target (especially a boot or passenger door) may be on the
      // vehicle itself. Approach from a clear side within interaction range.
      for (const radius of [.8, 1.1, 1.4, 1.65, 1.9, 2.1, 2.8, 3.6]) {
        const yaw = yawTo(next, p);
        for (const offset of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6]) {
          const a = yaw + offset * Math.PI / 6;
          const spot = [next[0] + Math.sin(a) * radius, next[1], next[2] + Math.cos(a) * radius];
          if (d3(spot, q) >= d - .01 || vehicleWillOverlap(this.g.ctx, spot, .25, true)) continue;
          if (this.P().fits?.(spot[0], spot[1] + .1, spot[2]) === false) continue;
          this.move(spot, yawTo(spot, q));
          return;
        }
      }
      // Traffic drives on by itself. A parked bus or a queue does not: walk
      // round it to the first free place on the other side.
      if ((this.blocked += dt) < 3) return;
      for (let f = s + .5; f < Math.min(d, 16); f += .5) {
        const spot = [p[0] + (q[0] - p[0]) * f / d, p[1] + (q[1] - p[1]) * f / d, p[2] + (q[2] - p[2]) * f / d];
        if (vehicleWillOverlap(this.g.ctx, spot, .55) || this.P().fits?.(spot[0], spot[1] + .1, spot[2]) === false) continue;
        this.blocked = 0;
        this.move(spot, yawTo(spot, q));
        return;
      }
      return;
    }
    this.blocked = 0;
    this.move(next, k === 1 ? undefined : yawTo(p, q));
  }
  /** From afar it walks to the driver's side. A door that could not be reached
   * from here (a car left against a fence) is tried again from beside the car,
   * one side and then the other, the way a person walks round it. */
  private enter(v: Vehicle, seat: number, dt: number) {
    const P = this.P(), beside = ahead(v.pos, v.yaw ?? 0, 0, this.tries % 2 || !this.tries ? -2.2 : 2.2);
    if (d2(this.g.pos, v.pos) > 4) { this.toward(beside, dt); return; }
    if (this.tries && (this.round += dt) < 1.5 && d2(this.g.pos, beside) > .6) { this.toward(beside, dt); return; }
    const step = this.step;
    quiet(this.work(P.enterVehicle(v, seat)).then(() => { if (step === this.step && P.vehicle !== v) { this.tries++; this.round = 0; } }));
  }
  private logic(w: Want, dt: number) {
    const P = this.P(), c = this.g.ctx; switch (w.do) {
      case 'reach': { if (w.by === 'foot' && P.vehicle) { void P.exitVehicle(); return; } if (w.v && P.vehicle !== w.v) { if (!this.busy) this.enter(w.v, 0, dt); return; } if (w.by === 'car' && !P.vehicle) return; this.toward(w.pos(), dt, w.by, w.course); break; }
      case 'act': { const q = w.pos(); if (d3(this.g.pos, q) > (w.r ?? 1.8) * .94) { if (P.vehicle && this.t > .4) void P.exitVehicle(); this.toward(q, dt); return; } if (P.vehicle) { void P.exitVehicle(); return; } w.act(); this.t = 0; break; }
      case 'enter': { const v = w.v(); if (!v || this.busy || P.vehicle === v) return; this.enter(v, w.seat, dt); break; }
      case 'exit': if (!this.busy) quiet(this.work(P.exitVehicle())); break;
      case 'beat': { const L = w.list(); if (!L.length || (this.hit -= dt) > 0) return; this.hit = .25; const e = L[0]; e.damage?.({ amount: 45, type: 'melee', point: e.pos, dir: [0, 0, 1], impulse: 10, source: P.ent }); if ((e as any).hp <= 0) e.alive = false; break; }
      case 'aim': if ((this.hit -= dt) <= 0) { this.hit = .6; w.shoot(); } break;
      case 'follow': { const e = w.who(); if (!e) return; const d = d2(this.g.pos, e.pos), m = Math.min(w.far, Math.max(w.near, (w.near + w.far) / 2)); if (d > w.far || d < w.near) { const a = yawTo(e.pos, this.g.pos); this.move([e.pos[0] + Math.sin(a) * m, e.pos[1], e.pos[2] + Math.cos(a) * m], yawTo(this.g.pos, e.pos)); } break; }
      case 'script': w.tick(dt); break;
    } void c;
  }
  /** the slow, honest way: keyboard and mouse through the player's own bot */
  private hands(w: Want) {
    const P = this.P(), B = P?.bot, I: any = this.g.ctx.input; if (!B || this.busy) return; const run = (p: Promise<any>) => { this.work(p).then(r => { if (r && r.ok === false) this.log.push(`   ! ${r.why} ${Math.round(r.dist ?? 0)} m`); }, e => this.log.push('   ! ' + e?.message)); }; const tap = (a: string) => { I.synthetic ??= {}; I.synthetic[a] = 1; this.g.after(.12, () => { I.synthetic[a] = 0; }); };
    switch (w.do) {
      case 'reach': { const q = w.pos(); if (w.by === 'foot' && P.vehicle) return run(P.exitVehicle()); if (w.v && P.vehicle !== w.v) return run(d2(this.g.pos, w.v.pos) > 6 ? B.walkTo(w.v.pos[0], w.v.pos[2], { run: true, timeout: 90, stop: 3 }) : P.enterVehicle(w.v, 0)); if (d2(this.g.pos, q) > w.r * .7) run(P.vehicle ? B.driveTo(q[0], q[2], { timeout: 240, stop: w.r * .5 }) : B.walkTo(q[0], q[2], { run: true, timeout: 240 })); break; }
      case 'act': { const q = w.pos(); if (P.vehicle) return run(P.exitVehicle()); if (d2(this.g.pos, q) > 1.1) return run(B.walkTo(q[0], q[2], { run: d2(this.g.pos, q) > 12, timeout: 120 })); if ((this.hit += 1) % 40 === 1) tap('use'); if (this.hit > 400) { this.log.push('   ! had to press by hand'); w.act(); } break; }
      case 'enter': { const v = w.v(); if (v) run(d2(this.g.pos, v.pos) > 6 ? B.walkTo(v.pos[0], v.pos[2], { run: true, timeout: 90, stop: 3 }) : P.enterVehicle(v, w.seat)); break; }
      case 'exit': run(P.exitVehicle()); break; case 'aim': { const L = this.g.lens; if (L.on) { L.aimAt(w.at()); if ((this.hit += 1) % 45 === 40) L.shoot(); if (this.hit > 700) w.shoot(); } break; }
      default: this.logic(w, 1 / 60);
    }
  }
}
export type { Entity };
