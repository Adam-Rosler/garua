// Everything the stages share: the closed road, the cars and who sits in
// them, gunfire that is only light and sound, and a taxi that forgives.
import { clamp } from '../../../core/math';
import type { V3Like, Vehicle } from '../../../core/types';
import type { RoadGraph } from '../../../ai/nav/graph';
import type { Body } from '../../cast';
import { LOOKS, type LookDef } from '../../cast';
import { Fail, type CarOpt, type Scr } from '../../script';
import type { L, P3 } from '../../types';
import { T, d2 } from '../../util';
import { BOSS, GUARD, line } from './lines';
import { coast, type Coast } from './road';
import { Runner, type Wish } from './runner';
import { Armour, TRUCK_PAINT } from './truck';
import type { Load } from './stop';

export const COLOR = { gang: [.012, .013, .015], grey: [.09, .095, .1] };
const thug = (seed: number): Partial<LookDef> => ({ ...LOOKS.guard1, seed, palette: { upper: 'black', lower: 'black' } });
const CIVIL = ['sedan_puquio', 'hatch_chasca', 'taxi_chasca', 'van_rutero', 'old_sedan', 'sedan_puquio'];

export type Stage = 'chase' | 'stop' | 'rescue' | 'getaway';
/** What the player may keep between nights. */
export interface Saved { at?: Stage; armour?: number; ends?: string[] }

export class Heist {
  readonly C: Coast;
  readonly runners = new Set<Runner>();
  cab!: Vehicle; truck!: Vehicle; armour!: Armour;
  /** fire under the bonnet, strongboxes on the pickup */
  flames: { off(): void; grow(n: number): void } | null = null; load: Load | null = null;
  /** how the truck came out of the chase, 0…1 */
  shield = 1;
  /** metres along the coast */
  readonly A: number; readonly B: number; readonly GO: number; readonly STOP: number; readonly END: number;

  constructor(readonly s: Scr) {
    const C = this.C = coast(s.g), at = (x: number, z: number) => C.find([x, 0, z]).s;
    this.A = at(-2057, -356);      // four lanes, first shots
    this.B = at(-1700, 80) + 30;   // three lanes, the ambush
    this.GO = at(-1390, 270);      // the player takes the wheel
    this.STOP = at(-803, 860);     // wide lay-by at the beach
    this.END = at(30, 1725);       // last exit before the tunnel
  }
  get g() { return this.s.g; }
  get saved(): Saved { return this.g.acts.data.blindado ??= {}; }

  // ---------------------------------------------------------------- the road
  /** No through traffic on this side. The other carriageway stays alive. */
  close() {
    const { s, g } = this, X: any = s.ctx.traffic, nav = s.ctx.nav as unknown as { graph: RoadGraph };
    if (X) {
      const was = X.density;
      X.density = .45;
      s.f.defer(() => { X.density = was ?? 1; });
      const shut = new Set<number>();
      for (let m = 0; m <= this.C.len; m += 12) {
        const o = this.C.at(m), G = nav.graph;
        for (const l of G.around(o.p[0], o.p[2], 9)) {
          if (shut.has(l) || G.kind[l]) continue;
          const q = G.project(l, o.p[0], o.p[2]);
          if (q.d > this.C.width(m) + 1 || Math.abs(q.y - o.p[1]) > 2 || q.tx * Math.sin(o.yaw) + q.tz * Math.cos(o.yaw) < .7) continue;
          shut.add(l);
        }
      }
      for (const lane of shut) {
        const h = X.block?.({ lane });
        if (h) s.f.defer(() => h.remove());
      }
    }
    const police: any = s.ctx.police;
    police?.suspend?.(true);
    s.f.defer(() => police?.suspend?.(false));
    this.sweep();
    // Late arrivals from before the closure.
    let t = 0;
    s.f.every(dt => { if ((t += dt) > 1.5) { t = 0; this.sweep(true); } });
    void g;
  }
  /** Drizzle you can still see through: the wet road and the low deck stay,
   * the haze that turns every headlight into a wall of light goes. */
  weather() {
    const { s } = this, env = s.ctx.env as any;
    s.weather('garua', 2);
    const full = env.target;
    if (!full || typeof full.fog !== 'number') return;
    const mine = env.target = { ...full, fog: .00026, bank: .02, mie: 1.8, wet: .92, puddles: .34 };
    s.f.defer(() => { if (env.target === mine) { env.target = full; env.rate = .1; } });
  }
  /** The car radio is quiet while people talk to each other over gunfire. */
  hush() {
    const { s } = this, r = (s.ctx.audio as any)?.radio;
    if (!r?.set) return;
    let keep: Record<string, unknown> | null = null, back = -1;
    s.f.every(() => {
      if (s.car !== this.cab || !(r.station >= 0)) return;
      keep = { chosen: r.chosen, fav: r.fav, offByHand: r.offByHand }; back = r.station;
      r.set(-1);
      return false;
    });
    s.f.defer(() => { if (keep && r.station < 0) { if (s.car === this.cab) r.set(back); Object.assign(r, keep); } });
  }
  /** Take strangers off this carriageway. */
  private sweep(hidden = false) {
    const { s, g } = this, P = s.ctx.player;
    for (const v of [...(s.ctx.vehicles as any)?.all ?? []] as Vehicle[]) {
      if (v === P?.vehicle || (v as any).script || g.garage?.owns(v) || g.later.includes(v) || v.type === 'boat' || v.type === 'heli') continue;
      const q = this.C.find(v.pos), o = this.C.at(q.s);
      if (d2(o.p, v.pos) > this.C.width(q.s) + .6 || Math.abs(o.p[1] - v.pos[1]) > 3) continue;
      if (hidden && g.inView(v.pos, 90)) continue;
      s.ctx.vehicles?.despawn(v);
    }
  }

  // ---------------------------------------------------------------- cars
  async car(key: string, spec: string, at: number, r: number, o: CarOpt & { crew?: number; wish?: () => Wish; speed?: number } = {}): Promise<Runner> {
    const { s } = this, q = this.C.ground(this.g, at, r);
    const v = await s.car2(key, spec, q.p, q.yaw, { mode: 'rail', locked: true, engine: true, ...o });
    v.headlights = 1;
    // These belong to the story: nobody is invited to pull the driver out.
    (v as any).enterable = () => 'wreck';
    for (let i = 0; i < (o.crew ?? 0); i++) this.seat(key + i, v, i, i === 0 && key === 'pickup' ? BOSS : 'blindado_' + key + i, thug(8800 + key.length * 31 + i));
    const run = new Runner(this.g, this.C, v as any, o.wish ?? (() => ({ speed: 0, r })), this.runners);
    s.f.defer(() => run.stop());
    run.place(at, r, o.speed ?? 0);
    return run;
  }
  seat(key: string, v: Vehicle, i: number, id: string, look: Partial<LookDef> = {}): Body {
    const b = this.s.npc(key, id, v.pos, v.yaw ?? 0, { ...look, name: /^blindado/.test(id) ? undefined : id, seat: [v, i] });
    b.keepUp = false;
    return b;
  }
  async convoy(at: number, r: number, speed = 0): Promise<Runner> {
    const run = await this.car('truck', 'truck_carguero', at, r, { paint: TRUCK_PAINT, plate: 'BTU-004', seed: 4, speed });
    this.truck = run.v;
    this.armour = new Armour(this.s, run.v);
    this.seat('wilmer', run.v, 0, GUARD, { ...LOOKS.guard2 });
    return run;
  }
  /** Ordinary people on their way home, in the outer lanes. */
  async civils(list: [at: number, side: number, speed: number][]) {
    for (let i = 0; i < list.length; i++) {
      const [at, side, speed] = list[i], r = (m: number) => side * (this.C.width(m) - 1.75), key = 'civil' + i;
      const run: Runner = await this.car(key, CIVIL[i % CIVIL.length], at, r(at), { seed: 60 + i * 7, speed, wish: () => ({ speed: run?.s > this.C.len - 30 ? 0 : speed, r: r(run?.s ?? at) }) });
      this.seat(key + 'd', run.v, 0, 'blindado_' + key, { model: undefined, sex: i % 2 ? 'f' : 'm', seed: 7600 + i * 13 });
      run.loose();
    }
  }
  /** Where the taxi is on this road, however far it has fallen behind. */
  me(): { s: number; r: number } {
    const p = this.cab.pos, C = this.C;
    let q = C.find(p, this.last);
    if (this.last < 0 || d2(C.at(q.s, q.r).p, p) > 3) q = C.find(p);
    this.last = q.s;
    return q;
  }
  private last = -1; private wet = 0;
  /** over the edge: down on the beach or in the sea, and no way back up */
  sunk(dt: number) {
    const q = this.me(), o = this.C.at(q.s), low = o.p[1] - this.cab.pos[1];
    this.wet = low > 1.6 || Math.abs(q.r) > this.C.width(q.s) + 9 ? this.wet + dt : 0;
    return this.wet > 1.4;
  }
  /** The light meter reads the picture before the cut. Look again right after
   * it, so no scene begins white or black. */
  meter() {
    const { s, g } = this, gfx = s.ctx.gfx as any, view = s.ctx.view;
    if (!gfx?.resetHistory) return;
    const was = [view.pos[0], view.pos[1], view.pos[2]];
    let again = 0;
    s.f.every(() => {
      const p = view.pos, far = Math.hypot(p[0] - was[0], p[1] - was[1], p[2] - was[2]);
      for (let i = 0; i < 3; i++) was[i] = p[i];
      if (!g.cine.active) { again = 0; return; }
      if (g.hud.black) again = 6;
      else if (far > 1.6) again = 3;
      else if (again > 0 && --again !== 1) gfx.resetHistory();
    });
  }
  runner(v: Vehicle | undefined) { for (const r of this.runners) if (r.v === v) return r; return null; }
  get(key: string) { const v = this.s.cars.get(key); return v ? this.runner(v) : null; }
  /** One car leaves the story: first the people in it, then the car. */
  gone(key: string) {
    const { s, g } = this, v = s.cars.get(key);
    if (!v) return;
    this.runner(v)?.stop();
    for (const [name, b] of [...s.people]) if (v.seats.includes(b.a)) { s.people.delete(name); g.cast.drop(b); }
    s.cars.delete(key);
    if (!v.removed) s.ctx.vehicles?.despawn(v);
  }
  /** Everything but the taxi goes away, behind black. */
  wipe() {
    const { s, g } = this, c = s.ctx;
    for (const r of [...this.runners]) r.stop();
    this.flames?.off(); this.flames = this.load = null;
    for (const b of s.people.values()) g.cast.drop(b);
    s.people.clear();
    for (const [key, v] of [...s.cars]) {
      if (key === 'cab') continue;
      s.cars.delete(key);
      if (!v.removed) c.vehicles?.despawn(v);
    }
  }
  /** Taxi with the player at the wheel, on the road and rolling. */
  async wheel(at: number, r: number, speed: number) {
    const { s } = this, v = this.cab as any;
    v.repair?.(1);
    v.hp = Math.max(v.hp, 100);
    if (s.car !== v) {
      const q = this.C.ground(this.g, at, r);
      v.teleport?.(q.p, q.yaw);
      await s.place(this.C.ground(this.g, at, r + 2.4).p, q.yaw, { fade: false });
      await s.takeWheel(v);
    }
    this.runner(v)?.stop();
    const run = new Runner(this.g, this.C, v, () => ({ speed, r }), this.runners);
    s.f.defer(() => run.stop());
    run.place(at, r, speed);
    // Load the road under the first seconds of driving before it is shown.
    try { await Promise.race([s.ctx.world?.whenReady?.(this.C.at(at + 60).p, 140), new Promise(r => setTimeout(r, s.g.testing ? 10 : 6000))]); } catch { }
    return run;
  }
  /** The player's own hands from here on. */
  hands() {
    const run = this.runner(this.cab), v = this.cab as any;
    v.toSim?.();
    if (run) { run.stopped = true; this.runners.delete(run); this.g.wheels.delete(run as any); }
    v.ctrl.brake = v.ctrl.handbrake = 0;
  }

  // ---------------------------------------------------------------- noise
  /** One round: flash at the window, a line of light, sparks on the armour.
   * No bullet, no crime and nobody to hit behind the plate. */
  shot(from: Vehicle, at: Vehicle, o: { gain?: number; high?: boolean } = {}) {
    const c = this.s.ctx, fx: any = c.fx, F = from as any, V = at as any;
    if (!F.toWorld || !V.toWorld || !V.toLocal) return;
    const d = V.toLocal([0, 0, 0], from.pos), side = Math.sign(d[0]) || 1, dims = at.spec?.dims ?? [1.8, 1.5, 4.4];
    const mine = F.toLocal([0, 0, 0], at.pos), door = Math.sign(mine[0]) || 1;
    const a = F.toWorld([0, 0, 0], door * ((from.spec?.dims?.[0] ?? 1.9) / 2 + .12), 1.24, -.1);
    const end = Math.abs(d[0]) < dims[0] * .8;
    const box = at === this.truck ? [1.15, o.high ? 2.7 : 1.9, 2.7] : [.9, .85, 1.7];
    const hit = end
      ? [(Math.random() - .5) * box[0] * 1.7, .8 + Math.random() * (box[1] - .5), Math.sign(d[2]) * dims[2] / 2]
      : [side * box[0], .95 + Math.random() * (box[1] - .75), clamp(d[2] + (Math.random() - .5) * 3.4, -box[2], 1.2)];
    const b = V.toWorld([0, 0, 0], hit[0], hit[1], hit[2]) as number[];
    const n = V.toWorld([0, 0, 0], hit[0] + (end ? 0 : side), hit[1], hit[2] + (end ? Math.sign(d[2]) : 0)).map((x: number, i: number) => x - b[i]);
    const dir = b.map((x, i) => x - a[i]), l = Math.hypot(dir[0], dir[1], dir[2]) || 1, u = dir.map(x => x / l), vel = [...at.vel];
    fx?.muzzle?.(a, u, { vel: [...from.vel], scale: 1.7 });
    fx?.tracer?.(a, b);
    fx?.burst?.('sparks_metal', b, { dir: n, n: 34 + Math.random() * 30, scale: 1.15, vel });
    this.s.sfx('gun_smg', a, { gain: o.gain ?? .8, pitch: .94 + Math.random() * .1 });
    this.s.sfx('bullet_hit_metal', b, { gain: .8, pitch: .85 + Math.random() * .3 });
    if (Math.random() < .3) this.s.sfx('ricochet', b, { gain: .5, pitch: .9 + Math.random() * .25 });
  }
  /** Bursts of three to six rounds, for as long as `when` says so. */
  fire(from: Vehicle, at: Vehicle, when: () => boolean, s = this.s) {
    let left = 0, t = .2 + Math.random() * .5;
    return s.every(dt => {
      if (from.removed || at.removed) return false;
      if (!when()) { left = 0; t = .3; return; }
      if ((t -= dt) > 0) return;
      if (left <= 0) left = 3 + Math.floor(Math.random() * 4);
      this.shot(from, at);
      t = --left > 0 ? .085 : .35 + Math.random() * .55;
    });
  }
  /** Metal on metal: a shower for a moment. */
  grind(v: Vehicle, side: number, secs: number, s = this.s) {
    let t = 0, tick = 0;
    const snd = s.sfx('scrape_metal_loop', v.pos, { follow: v, loop: true, gain: .7 });
    s.f.defer(() => snd?.stop(.1));
    s.every(dt => {
      if ((t += dt) > secs || v.removed) { snd?.stop(.2); return false; }
      if ((tick -= dt) > 0) return;
      tick = .035;
      const p = (v as any).toWorld?.([0, 0, 0], side * 1.12, .7 + Math.random() * .5, -1.5 + Math.random() * 2.6);
      if (p) s.ctx.fx?.burst('sparks_metal', p, { dir: [0, .5, 0], n: 9, scale: .7, vel: v.vel.map((x: number) => x * .72) });
    });
  }

  // ---------------------------------------------------------------- mercy
  /** Nobody ends up in hospital over this. A hard crash costs the attempt, not
   * the evening: the blow is clamped and the stage offers a retry instead. */
  shelter() {
    const { s } = this, me: any = s.me, was = me.damage;
    if (!was) return;
    const own = Object.prototype.hasOwnProperty.call(me, 'damage');
    const soft = (d: any) => {
      const hp = me.hp ?? 100, n = typeof d === 'number' ? d : d.amount;
      const amount = Math.min(n * .35, 14, Math.max(0, hp - 32));
      if (amount > .2) was.call(me, typeof d === 'number' ? amount : { ...d, amount, impulse: Math.min(d.impulse ?? 0, 120) });
    };
    me.damage = soft;
    s.f.defer(() => { if (me.damage === soft) { if (own) me.damage = was; else delete me.damage; } });
  }

  say(id: string, s = this.s) { return s.say(line(id)); }
  bark(id: string, every = 14, s = this.s) { return s.bark(line(id), every); }
}

/** This attempt is over; the stage begins again if the player wants to. */
export class Miss extends Error { constructor(readonly why: L) { super(why.es); this.name = 'Miss'; } }

/** Play one stage until it works. The player may stop after any attempt. */
export async function attempt<R>(S: Heist, stage: Stage, title: L, body: (s: Scr, miss: (why: L) => void, tries: number) => Promise<R>): Promise<R> {
  const { s, g } = S;
  S.saved.at = stage;
  for (let tries = 0; ; tries++) {
    let why: L | null = null, out!: R;
    const won = await s.any(
      async k => { out = await body(k, w => { why ??= w; }, tries); },
      k => k.until(() => why, 'miss'),
    ) === 0;
    if (won) return out;
    g.hud.bar(null); g.hud.timer(null); g.setGoal(null); g.hud.hush();
    s.sting('failed');
    const P: any = s.ctx.player, slow = 'blindado';
    P.setSlow?.(slow, .35);
    const free = () => P.setSlow?.(slow, null);
    s.f.defer(free);
    await s.wait(.5);
    free();
    if (P.lock) { P.lock('blindado'); s.f.defer(() => P.unlock('blindado')); }
    const answer = await g.hud.missionEnd({ passed: false, title, reason: why! });
    if (!s.f.alive) await s.frame();
    if (answer !== 'retry') throw new Fail(T('El blindado puede esperar. Se retoma desde aquí.', 'The truck can wait. You can pick it up from here.'));
    await s.black(true, .3);
    P.unlock?.('blindado');
    S.wipe();
  }
}

export const near = (S: Heist, p: P3 | V3Like, r: number) => d2(S.s.pos, p as V3Like) < r;
