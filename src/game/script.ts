// The toolkit missions, activities and city events are written with. Every waiting function is cancellable, shows its own marker, survives player chaos and declares what a bot has to do.
import { LAYER, type Actor, type Ctx, type Entity, type V3Like, type Vehicle } from '../core/types'; import type { Game } from './game'; import type { L, P3, Who } from './types'; import { Cancelled, Flow, quiet, type Want } from './flow'; import type { SayOpt } from './dialog'; import type { AskOption, Blip } from './hud'; import type { Body, GoOpt, LookDef } from './cast'; import type { Mark, MarkOpt } from './marks'; import { Wheel, type DriveOpt } from './drive'; import type { PhotoTarget } from './lens'; import { Path, T, ahead, d2, d3, floorAt, mmss, yawTo } from './util'; import { clamp } from '../core/math'; import { item, sheet, tape, wingOnGround } from './dressing';
import { vehicleSpace } from './vehicleSpace';
import { beside, LEVEL, standingMark } from './standing';
import type { Player } from '../player/player';
export class Fail extends Error { constructor(public reason: L) { super('[mission failed] ' + reason.es); this.name = 'Fail'; } }
export interface CarOpt { paint?: V3Like; plate?: string; mode?: 'sim' | 'rail' | 'parked'; locked?: boolean; seed?: number; speed?: number; /** mission fails with this text when it is destroyed */ vital?: L; name?: L; wear?: number; dirt?: number; variant?: string; engine?: boolean }
export interface NpcOpt extends Partial<LookDef> { name?: string; /** mission fails with this text when this person dies */ vital?: L; /** cannot be killed, only knocked down */ tough?: boolean; gaze?: boolean; follow?: boolean; seat?: [Vehicle, number] }
export interface GoToOpt { r?: number; /** Authored route through turns outside the road network. */ course?: Path; by?: 'foot' | 'car' | 'any' | 'glide'; /** this very vehicle has to come along */ car?: Vehicle; goal?: L; icon?: string; label?: L; route?: boolean; /** allowed height difference */ h?: number; /** vehicle must be (almost) stopped */ stop?: boolean; /** not while the police is looking for the player */ calm?: boolean; /** companions that must be near */ with?: Body[]; plain?: boolean; carGoal?: L; tick?(d: number): void }
export interface UseOpt { r?: number; hold?: number; goal?: L; mark?: boolean; icon?: string; clip?: string; key?: 'use' | 'enter'; enabled?(): boolean; plain?: boolean; label?: L; priority?: number }
const PI2 = Math.PI * 2;
export { standingMark } from './standing';

export class Scr {
  cars = new Map<string, Vehicle>(); people = new Map<string, Body>(); wheels = new Map<Vehicle, Wheel>(); vars: Record<string, any> = {}; /** state shared by every branch of the script (branches are derived objects) */ readonly st = { scene: 0, failed: null as L | null, resumed: false }; private props = new Set<{ remove(): void }>();
  constructor(readonly g: Game, readonly id: string, public f: Flow) { }
  /** started from a checkpoint: put everybody in place first */ get resumed() { return this.st.resumed; } get inScene() { return this.st.scene > 0; }
  get ctx() { return this.g.ctx; } get me(): Actor { return this.ctx.player!.ent; } get pos(): V3Like { return this.ctx.player!.ent.pos; } get car(): Vehicle | null { return this.ctx.player?.vehicle ?? null; } get cine() { return this.g.cine; } get who(): Who { return this.ctx.player?.who ?? 'maca'; } get speed() { const v = this.car; return v ? Math.hypot(v.vel?.[0] ?? 0, v.vel?.[2] ?? 0) : Math.hypot(this.me.vel?.[0] ?? 0, this.me.vel?.[2] ?? 0); }

  // ------------------------------------------------------------ time and flow
  wait(s: number) { return this.f.sleep(s); } until(c: () => any, label?: string, want?: Want) { return this.f.step(label ?? 'until', this.f.until(c, label), want); } frame() { return this.f.frame(); } every(c: (dt: number) => void | boolean) { return this.f.every(c); }
  /** run something next to the script; ends with the stage */ side(name: string, body: (s: Scr) => Promise<any> | any) { const k = this.f.fork(name, async kf => { await body(this.on(kf)); }); return k; }
  /** the same toolkit working on another flow */ on(f: Flow): Scr { const s: Scr = Object.create(this); s.f = f; return s; }
  async any(...b: ((s: Scr) => Promise<any> | any)[]): Promise<number> { const [i] = await this.f.race(...b.map(x => (kf: Flow) => x(this.on(kf)))); return i; }
  async all(...b: ((s: Scr) => Promise<any> | any)[]) { await this.f.all(...b.map(x => (kf: Flow) => x(this.on(kf)))); }
  /** sets the hour. Never travels back: tomorrow when it is already later */ hour(h: number) { const c = this.g.clock; if (Math.abs(((c.hour - h + 36) % 24) - 12) > .02) c.advanceTo(h); }
  /** let time run towards hour h so that it is reached after about `s` seconds (never jumps) */ drift(h: number, s: number) { const e = this.ctx.env, left = ((h - e.tod + 24) % 24); if (left > 12) return; const o = e.timeScale, k = clamp(left * 3600 / Math.max(5, s), 1, 900); e.timeScale = k; let t = 0; this.f.every(dt => { t += dt; if (t >= s || ((h - e.tod + 24) % 24) > 12) { e.timeScale = o; return false; } }); this.f.defer(() => { if (e.timeScale === k) e.timeScale = o; }); }
  weather(w: string, seconds = 30) { this.ctx.env.setWeather(w, seconds, 3); }

  // ------------------------------------------------------------ people, cars, things
  /** is the person of this key here and alive? then keep them; else put them on their mark */
  npc(key: string, id: string, pos: V3Like, yaw = 0, o: NpcOpt = {}): Body {
    let b = this.people.get(key);
    if (b?.alive) return b;
    if (!o.seat) pos = standingMark(this.ctx, pos);
    b = this.g.cast.find(id) ?? undefined;
    if (b && [...this.people.values()].includes(b)) b = undefined;
    if (b) {
      // A previous scene may have left this same person walking away.
      // Reclaim them before Cast.update removes them on the next camera cut.
      const prior = b as Body & { leaving?: number };
      const dismissed = prior.leaving !== undefined;
      if (dismissed) {
        delete prior.leaving;
        b.stop();
      }
      if (d3(b.pos, pos) > 60 || (dismissed && this.resumed)) b.put(pos, yaw);
    } else b = this.g.cast.spawn(id, pos, yaw, o);
    this.people.set(key, b);
    b.gone = false;
    (b.a as any).brain = 'game';
    if (o.tough !== false) this.shield(b);
    const me = b;
    if (o.vital) this.failIf(() => !me.alive && !me.gone, o.vital);
    if (o.seat) b.sitIn(o.seat[0], o.seat[1]);
    if (o.gaze) b.gaze(this.me);
    if (o.follow) b.follow(this.me);
    return b;
  }
  /** story people stagger, fall and curse, but they do not die by accident */
  private shield(b: Body) { const a: any = b.a; if (a._shield) return; a._shield = true; const f = a.damage?.bind(a); a.damage = (d: any) => { const hp = a.hp ?? 100; if (f) f({ ...d, amount: Math.min(d.amount, Math.max(0, hp - 12)) }); if (a.hp !== undefined && a.hp < 12) a.hp = 12; }; }
  async car2(key: string, spec: string, pos: V3Like, yaw: number, o: CarOpt = {}): Promise<Vehicle> { try { await Promise.race([this.ctx.vehicles?.preload?.([spec]), new Promise(r => setTimeout(r, 4000))]); } catch { } if (!this.f.alive) throw new Cancelled(this.f.why || 'flow over'); return this.vehicle(key, spec, pos, yaw, o); }
  /** a vehicle that belongs to this script; kept over stages while it exists */
  vehicle(key: string, spec: string, pos: V3Like, yaw: number, o: CarOpt = {}): Vehicle {
    let v = this.cars.get(key); if (v && !v.removed && !v.wreck && v.hp > 0) return v; const p: P3 = [pos[0], Number.isFinite(pos[1]) ? pos[1] : floorAt(this.ctx, pos[0], pos[2]), pos[2]]; const site = vehicleSpace(this.ctx,spec,p,yaw); v = this.ctx.vehicles!.spawn(spec, site, yaw, { mode: o.mode ?? 'sim', paint: o.paint, plate: o.plate, locked: o.locked, seed: o.seed ?? 11, variant: o.variant, ...(o as any).extra }); this.cars.set(key, v); (v as any).script = this.id; if (o.engine) v.engineOn = true; const me = v; if (o.vital) this.failIf(() => me.wreck || me.hp <= 0, o.vital); return v;
  }
  /** mission fails when this happens */
  failIf(c: () => any, reason: L) { this.f.every(() => { if (this.st.failed) return false; if (c()) { this.fail(reason); return false; } }); }
  fail(reason: L) { this.st.failed ??= reason; }
  /** somebody on two wheels the player has to stay behind: knocking him off fails the mission; when he comes off with nobody near (a dog, a kerb) he gets up and rides on */
  rider(b: Body, v: Vehicle, reason: L, near = 15) {
    let off = 0; this.f.every(dt => { if (v.removed) return false; const a: any = b.a, on = a.seat?.v === v && !a.ragdoll && !v.wreck; if (on) { off = 0; return; } if (d2(v.pos, this.pos) < near || d2(b.pos, this.pos) < near) { this.fail(reason); return false; } if ((off += dt) < 1.8) return; off = 0; if (a.ragdoll) a.setRagdoll(false); a.hp = 100; const R = this.road(v.pos, v.yaw ?? 0); (v as any).repair?.(1); (v as any).teleport?.(R.pos, R.yaw); b.sitIn(v, 0); v.engineOn = true; const w = this.wheels.get(v); if (w) w.set(w.o); console.warn('[story] rider back in the saddle'); });
  }
  /** static or dynamic prop from the prop library */
  prop(model: string, pos: V3Like, yaw = 0, o: any = {}): { pos: V3Like; remove(): void; ref: any } { const p = [pos[0], Number.isFinite(pos[1]) ? pos[1] : floorAt(this.ctx, pos[0], pos[2]), pos[2]]; const ref = this.g.props.place(model, p, yaw, o); const h = { pos: p, ref, remove: () => { ref?.remove?.(); this.props.delete(h); } }; this.props.add(h); this.f.defer(() => { if (!o.keep) h.remove(); }); return h; }
  /** take parked or passing cars off a spot nobody is looking at closely */ clear(p: V3Like, r: number) { const c = this.ctx; for (const e of c.ents.near(p, r, 'vehicle')) { const v = e as Vehicle; if (v === c.player?.vehicle || (v as any).script || this.g.garage?.owns(v)) continue; if (d2(v.pos, p) < r) c.vehicles?.despawn(v); } }
  leave(key: string) { const b = this.people.get(key); if (b) { this.people.delete(key); this.g.cast.dismiss(b); } } forget(key: string) { this.people.delete(key); }
  /** everything this script created goes away; used by retry and at the end */
  cleanup(soft: boolean) { for (const w of this.wheels.values()) w.stop(); this.wheels.clear(); for (const [, b] of this.people) { if (soft) this.g.cast.dismiss(b); else this.g.cast.drop(b); } this.people.clear(); for (const [, v] of this.cars) { if (v.removed || this.g.garage?.owns(v)) continue; if (soft) this.g.later.push(v); else { if (this.car === v) { try { this.me.seat = null; } catch { } void this.ctx.player!.exitVehicle?.(); } this.ctx.vehicles?.despawn(v); } } this.cars.clear(); for (const p of [...this.props]) p.remove(); }

  // ------------------------------------------------------------ words
  body = (who: string): Entity | null => { for (const b of this.people.values()) if (b.id === who && b.alive) return this.near(b.a) ? b.a : null; const e = this.g.cast.entity(who); return e && this.near(e) ? e : null; };
  private near(e: Entity) { return this.inScene || d3(e.pos, this.pos) < 38 || d3(e.pos, this.ctx.view.pos) < 30; }
  say(ref: string, o: SayOpt = {}) { const base = o.onLine; return this.g.dialog.say(this.f, ref, { body: this.body, skippable: this.inScene, names: this.vars.names, ...o, onLine: (l, e, d) => { if (this.inScene) this.cine.onLine(l, e, d); this.gaze(e, l.mood); base?.(l, e, d); } }); }
  /** say it while other things go on */ talkOver(ref: string, o: SayOpt = {}) { quiet(this.say(ref, o)); }
  bark(ref: string, every = 14, o: SayOpt = {}) { return this.g.dialog.bark(this.f, ref, { body: this.body, every, names: this.vars.names, ...o }); }
  /** near on the map and on the same floor: nobody looks up through the ceiling at a voice from the roof */ private hears(p: V3Like, q: V3Like, r: number) { return d2(p, q) < r && Math.abs(p[1] - q[1]) < 2.4; }
  /** listeners look at whoever speaks */ private gaze(e: Entity | null, mood: string) { if (!e) return; for (const b of this.people.values()) { if (b.a === e) { const o = this.partner(e); if (o) b.gaze(o); continue; } if (this.hears(b.pos, e.pos, 7) && !b.a.ragdoll) { b.gaze(e); if (this.inScene && !b.busy && !b.a.seat && !(b.a as any).sitting) b.a.play({ clip: this.g.dialog.listenClip(b.a, mood), upper: true, loop: true, fade: .5 }); } } if (e !== this.me && this.hears(e.pos, this.pos, 7) && this.inScene) this.me.lookAt = [e.pos[0], e.pos[1] + 1.55, e.pos[2]]; }
  private partner(e: Entity): Entity | null { let best: Entity | null = null, bd = 6; const chk = (x: Entity) => { const d = d2(x.pos, e.pos); if (x !== e && this.hears(x.pos, e.pos, bd)) { bd = d; best = x; } }; chk(this.me); for (const b of this.people.values()) chk(b.a); return best; }
  choice(q: L, options: AskOption[], o: { who?: string; timeout?: number; fallback?: number; label?: string } = {}) { return this.g.hud.ask(this.f, q, options, o); }
  goal(es: string | null, en?: string) { this.g.setGoal(es ? T(es, en ?? es) : null); }
  toast(es: string, en: string, o?: any) { this.g.hud.toast(T(es, en), o); }

  // ------------------------------------------------------------ goals
  mark(o: MarkOpt): Mark { const m = this.g.marks.add(o); this.f.defer(() => m.remove()); return m; }
  blip(o: Parameters<Game['hud']['blip']>[0]): Blip { const b = this.g.hud.blip(o); this.f.defer(() => b.remove()); return b; }
  /** go somewhere. Takes care of the right vehicle, companions, police and the marker */
  async goTo(p: V3Like | (() => V3Like), o: GoToOpt = {}): Promise<void> {
    await this.f.run('goTo', async f => {
      const s = this.on(f), at = () => typeof p === 'function' ? p() : p, car = o.car, r = o.r ?? (o.by === 'car' || car ? 7 : 2.2), H = o.h ?? (o.by === 'glide' ? r : 4); if (o.goal) this.g.setGoal(o.goal); let m: Mark | null = null, mode = ''; const own = this.g.goal;
      const set = (k: string) => { if (k === mode) return; mode = k; m?.remove(); m = null; if (k === 'go') { m = this.g.marks.add({ pos: p, r: Math.min(r, 5), kind: o.by === 'glide' ? 'air' : car || o.by === 'car' || r >= 5 ? 'car' : 'foot', icon: o.icon, label: o.label, route: o.route ?? true, plain: o.plain }); if (own) this.g.setGoal(o.goal ?? own); } else if (k === 'car') { m = this.g.marks.add({ pos: () => car!.pos, kind: 'car', r: 2.6, icon: 'car', label: T('Tu vehículo', 'Your vehicle') }); this.g.setGoal(o.carGoal ?? T('Vuelve al vehículo', 'Get back in the vehicle')); } else if (k === 'police') this.g.setGoal(T('Pierde primero a la policía', 'Lose the police first')); else if (k === 'crew') this.g.setGoal(T('Espera a los demás', 'Wait for the others')); };
      f.defer(() => m?.remove()); const inside = () => { const q = at(), me = car && this.car === car ? car.pos : this.pos; return d2(me, q) <= r && Math.abs(me[1] - q[1]) <= H; };
      await s.f.step('goTo', f.until(() => { const crew = o.with?.find(b => b.alive && !b.a.seat && d2(b.pos, this.pos) > 22); o.tick?.(d2(this.pos, at())); if (car && this.car !== car) { set('car'); return false; } if (o.calm && (this.ctx.police?.level ?? 0) > 0) { set('police'); return false; } if (crew && inside()) { set('crew'); return false; } set('go'); return inside() && (!o.stop || this.speed < 1.3); }, 'goTo'), { do: 'reach', pos: at, r, by: car ? 'car' : o.by, h: H, v: car, course: o.course });
      if (own && this.g.goal !== own && !o.goal) this.g.setGoal(own);
    });
  }
  /** press the use key at a place */
  async use(p: V3Like | (() => V3Like), label: L, o: UseOpt = {}): Promise<void> {
    await this.f.run('use', async f => { const c = this.ctx, at = () => typeof p === 'function' ? p() : p; let hit = false; if (o.goal) this.g.setGoal(o.goal); const i = c.ents.addInteraction({ pos: p, radius: o.r ?? 1.8, label, key: o.key ?? 'use', hold: o.hold, priority: o.priority ?? 2, enabled: () => !hit && (o.enabled?.() ?? true), action: () => { hit = true; } }); f.defer(() => c.ents.removeInteraction(i)); let m: Mark | null = null; if (o.mark !== false) { m = this.g.marks.add({ pos: p, r: 1, kind: 'item', icon: o.icon, label: o.label ?? label, plain: o.plain }); f.defer(() => m!.remove()); } await f.step('use', f.until(() => hit, 'use'), { do: 'act', pos: at, r: o.r ?? 1.8, ok: o.enabled ? () => !!o.enabled!() : undefined, act: () => { if (o.enabled?.() ?? true) hit = true; } }); if (o.clip) { this.me.play({ clip: o.clip, loop: false, fade: .2 }); await f.sleep(Math.min(1.4, .9)); } });
  }
  /** several places in any order; cb per item; resolves when `need` are done */
  async collect(items: { id: string; pos: V3Like | (() => V3Like); label: L; model?: string; yaw?: number; clip?: string; hold?: number; r?: number; icon?: string; enabled?(): boolean }[], cb: (id: string, s: Scr) => Promise<any> | any, o: { need?: number; mark?: boolean } = {}): Promise<string[]> {
    const got: string[] = []; await this.f.run('collect', async f => { const s = this.on(f); const need = o.need ?? items.length; let busy = 0; for (const it of items) f.fork('item ' + it.id, async k => { const q = this.on(k), h = it.model ? q.prop(it.model, typeof it.pos === 'function' ? it.pos() : it.pos, it.yaw ?? 0) : null; await q.use(it.pos, it.label, { mark: o.mark !== false, clip: it.clip, hold: it.hold, r: it.r, icon: it.icon, enabled: () => busy === 0 && got.length < need && (it.enabled?.() ?? true) }); busy++; try { h?.remove(); got.push(it.id); await cb(it.id, s); } finally { busy--; } }); await f.until(() => got.length >= need && busy === 0, 'collect'); }); return got;
  }
  talk(b: Body, label: L = T('Hablar', 'Talk'), o: UseOpt = {}) { return this.use(() => b.pos, label, { r: 2.4, priority: 3, ...o, mark: o.mark ?? true }); }
  private cannotBoard(v: Vehicle) {
    const status = (v as Vehicle & { enterable?: (who: Entity) => string }).enterable?.(this.me);
    return v.removed || v.hp <= 0 || ('wreck' in v && v.wreck) || v.onFire ||
      status === 'wreck' || status === 'flipped';
  }
  /** Checkpoint or cut directly to driving. Never launch a moving car while
   * the player is outside it, or walk them to the door behind a black frame. */
  async takeWheel(v: Vehicle) {
    const { f, g } = this, P = this.ctx.player as Player, serial = g.hud.fadeSerial;
    const current = () => {
      if (!f.alive || P !== this.ctx.player) throw new Cancelled(f.why);
    };
    const ready = () => P.vehicle === v && v.seats[0] === P.ent && (!P.ride || P.ride.phase === 'drive');
    current();
    if (ready()) return;
    if (P.vehicle !== v) {
      if (P.ride?.enter) await P.ride.enter(v, 0, { instant:true });
      else await P.enterVehicle(v, 0);
      current();
    }
    if (ready()) return;
    // An occupied seat can refuse an instant placement. Offer the normal
    // door interaction in gameplay, and a retry for an unusable vehicle.
    if (g.hud.black) void g.hud.releaseFade(serial, .25);
    const unavailable = T('No se puede conducir este vehículo.', 'This vehicle cannot be driven.');
    if (this.inScene || this.cannotBoard(v)) throw new Fail(unavailable);
    if (P.vehicle !== v) await this.getIn(v, 0, T('Ponte al volante', 'Take the wheel'));
    current();
    let t = 0;
    if (!ready()) await f.poll(dt => ready() || P.vehicle !== v || (t += dt) > 5, 'driver seated');
    current();
    if (!ready()) throw new Fail(unavailable);
  }
  /** player gets into this car (seat 0 = at the wheel) */
  async getIn(v: Vehicle, seat = 0, goal?: L): Promise<void> { if (this.car === v) return; if (goal) this.g.setGoal(goal); await this.f.run('getIn', async f => { const m = this.g.marks.add({ pos: () => v.pos, kind: 'car', r: 2.4, icon: 'car', label: goal }); f.defer(() => m.remove()); v.locked = false; if (seat > 0) { const dp = [0, 0, 0]; const i = this.ctx.ents.addInteraction({ pos: () => { v.doorPos(seat, dp); return dp; }, radius: 2.2, key: 'enter', label: T('Subir', 'Get in'), priority: 6, action: () => { void this.ctx.player!.enterVehicle(v, seat); } }); f.defer(() => this.ctx.ents.removeInteraction(i)); } // Give a rolling vehicle time to settle. If the objective is lost,
      // let the mission retry instead of leaving an impossible marker up.
      let blocked = 0;
      await f.step('getIn', f.poll(dt => {
        if (this.car === v) return true;
        blocked = this.cannotBoard(v) ? blocked + dt : 0;
        if (blocked > 3) throw new Fail(T('No se puede conducir este vehículo.', 'This vehicle cannot be driven.'));
        return false;
      }, 'getIn'), { do: 'enter', v: () => v, seat });
    });
  }
  async getOut(goal?: L): Promise<void> { if (!this.car) return; if (goal) this.g.setGoal(goal); await this.f.step('getOut', this.f.until(() => !this.car, 'getOut'), { do: 'exit' }); }
  /** stop the car the player is driving, without a jolt */ async brake(): Promise<void> { const v = this.car; if (!v) return; let t = 0; await this.f.until(() => { t += this.ctx.time.dt; v.ctrl.throttle = 0; v.ctrl.brake = 1; v.ctrl.handbrake = this.speed < 2 ? 1 : 0; return this.speed < .4 || t > 5; }, 'brake'); }

  // ------------------------------------------------------------ cutscenes
  /** controls off, bars on, camera free. `end` is always applied, also when the player skips */
  async scene(id: string, body: (s: Scr) => Promise<any>, o: { end?(): void | Promise<void>; skip?: boolean; fade?: boolean; stay?: boolean } = {}): Promise<void> {
    const c = this.ctx, P: any = c.player, g = this.g, hud = g.hud;
    const serial = hud.fadeSerial, reveal = hud.black && !o.stay;
    await this.f.run('scene ' + id, async sf => {
      let skipped = false, unquiet: (() => void) | undefined;
      this.st.scene++;
      const give = this.cine.take();
      sf.defer(() => {
        this.st.scene--;
        give();
        if (!this.inScene) {
          if (P?.unlock) P.unlock('scene'); else if (P) P.control = true;
          if (sf.why !== 'done') hud.hush();
          hud.cinema(false);
        }
        if (reveal) void hud.releaseFade(serial, .4);
        c.events.emit('cutscene', { on: false, id });
        unquiet?.();
        this.me.lookAt = null;
        for (const b of this.people.values()) if (!b.busy) { b.gaze(null); /* whoever sits in a chair stays in it */ if (b.task.k !== 'sit') b.a.stop?.(undefined, .5); }
      });
      if (P?.lock) P.lock('scene'); else if (P) P.control = false;
      if (this.st.scene === 1 && !g.dialog.now) hud.hush();
      hud.cinema(true, o.skip === false ? undefined : () => { skipped = true; });
      c.events.emit('cutscene', { on: true, id });
      (c.combat as any)?.holster?.(this.me, true);
      unquiet = g.hush(this.pos, 26);
      if (reveal) sf.fork('reveal', async f => {
        await f.sleep(.25);
        if (!skipped) void hud.releaseFade(serial, 1.2);
      });
      const [winner] = await sf.race(f => body(this.on(f)), f => f.until(() => skipped && !g.testing, 'skip'));
      if (winner === 1) {
        hud.hush();
        if (reveal) void hud.releaseFade(serial, .1);
        const down = hud.fade(sf, 1, .22), curtain = hud.fadeSerial;
        await down;
        await o.end?.();
        if (sf.alive) void hud.releaseFade(curtain, .4);
      } else await o.end?.();
    });
  }
  shot(s: Parameters<Game['cine']['shot']>[0]) { this.cine.shot(s); }
  /** stage two people face to face and cover the block */
  async converse(ref: string, who: (Body | Actor)[], o: { wide?: boolean; side?: number; before?: (s: Scr) => Promise<any> } = {}): Promise<void> { const E = who.map(w => (w as Body).a ?? (w as Actor)); await this.scene(ref, async s => { if (o.before) await o.before(s); s.cine.cover(E, { wideFirst: o.wide, side: o.side }); await s.wait(.35); await s.say(ref); await s.wait(.25); }); }
  /** Cancel only this walk on a skip. A later command may already own the controls. */
  private direct(p: V3Like, yaw: number | undefined, timeout: number) {
    const P: any = this.ctx.player;
    const task = Promise.resolve(P.goTo(p, { yaw, timeout }));
    const move = P.intent?.auto;
    if (move) this.f.defer(() => { if (P.intent.auto === move) P.intent.cancel(); });
    return task;
  }
  /** lead walks to a mark inside a scene */
  async walkMe(p: V3Like, yaw?: number, max = 6): Promise<void> {
    const P: any = this.ctx.player;
    p = standingMark(this.ctx, p);
    if (!P?.goTo || this.g.testing) {
      let y = floorAt(this.ctx, p[0], p[2], p[1]);
      // The bot teleports instead of walking. A street height query can
      // miss an upper floor or roof, even when the set is fully loaded.
      if (this.g.testing && Math.abs(y - p[1]) > 1.2) {
        const h = this.ctx.physics?.raycast?.([p[0], p[1] + .45, p[2]], [0, -1, 0], .9, LAYER.world);
        if (h && h.normal[1] > .65 && Math.abs(h.point[1] - p[1]) <= .45) y = h.point[1];
      }
      await P?.teleport?.([p[0], y, p[2]], yaw);
      return;
    }
    let ok = false;
    this.direct(p, yaw, max).then(() => { ok = true; }, () => { ok = true; });
    const start = this.f.t;
    await this.f.until(() => ok || this.f.t - start >= max, 'walkMe');
  }
  faceMe(at: V3Like) {
    const P: any = this.ctx.player, y = yawTo(this.pos, at);
    if (P?.goTo) quiet(this.direct(this.pos, y, 1.5)); else if (P?.ent) P.ent.yaw = y;
  }
  /** Keep the animated posture and the physical capsule together. Restore
   * the previous stance even when the player skips or cancels the scene. */
  crouch() {
    const P = this.ctx.player as Player | undefined;
    if (!P?.foot?.crouch || P.state !== P.foot || P.crouching) return;
    const actor = P.ent;
    P.foot.crouch(true);
    this.f.defer(() => {
      if (P.ent === actor && P.state === P.foot) P.foot.crouch(false);
    });
  }
  /** put the active lead somewhere (streaming included) */
  async place(p: V3Like, yaw?: number, o: { fade?: boolean } = {}): Promise<void> {
    const { f, g } = this, { hud } = g;
    if (!f.alive) throw new Cancelled(f.why);
    const cover = o.fade !== false && !hud.black ? hud.fade(f, 1, .35) : null;
    const serial = hud.fadeSerial;
    try {
      if (cover) await cover;
      if (!f.alive) throw new Cancelled(f.why);
      // Check a streamed landing before the physics character is moved.
      // A car parked here since the scene was authored can knock it down
      // before the post-teleport correction gets its first frame.
      const site = this.ctx.world?.ready?.(p, 8) ? standingMark(this.ctx, p) : p;
      await g.teleport(site, yaw, () => f.alive);
      if (!f.alive) throw new Cancelled(f.why);
      const P = this.ctx.player;
      if (P && !P.vehicle && d2(P.pos, site) < .6) {
        const at = P.pos, clear = standingMark(this.ctx, at);
        if (clear !== at) { (P as any).warp?.(clear, yaw); this.ctx.camera?.snap?.(); }
      }
    } finally { if (o.fade !== false) void hud.releaseFade(serial, .6); }
  }
  /** only when the stage starts from a checkpoint */ async restart(p: V3Like, yaw?: number, who?: Who): Promise<void> { if (!this.resumed) { if (who && this.who !== who) await this.lead(who); return; } if (who && this.who !== who) await this.g.asLead(who, p, yaw); else await this.place(p, yaw, { fade: false }); }
  /** switch to the other lead with the big aerial move */ async lead(who: Who, at?: { pos: V3Like; yaw: number }): Promise<void> { if (this.who === who) return; await this.g.asLead(who, at?.pos, at?.yaw, true); }
  black(on: boolean, s = .5) { return this.g.hud.fade(this.f, on ? 1 : 0, s); }

  // ------------------------------------------------------------ cars
  drive(v: Vehicle, o: DriveOpt): Wheel { let w = this.wheels.get(v); if (w && !w.stopped) { w.set(o); return w; } w = new Wheel(this.g, v, o); this.wheels.set(v, w); this.g.wheels.add(w); return w; }
  halt(v: Vehicle) { const w = this.wheels.get(v); w?.stop(); if (w) { this.g.wheels.delete(w); this.wheels.delete(v); } }
  /** keep behind somebody without being noticed. Ends when `until` is true */
  async tail(t: Entity, o: { min?: number; max?: number; until(): boolean; barks?: { close?: string; far?: string; mid?: string }; lost?: L; seen?: L }): Promise<void> {
    const min = o.min ?? 14, max = o.max ?? 85; await this.f.run('tail', async f => { const s = this.on(f); s.blip({ pos: () => t.pos, icon: 'target', route: false, label: T('Objetivo', 'Target') }); let far = 0, close = 0, mid = 0; f.defer(() => this.g.hud.bar(null)); f.every(dt => { const d = d2(t.pos, this.pos), fast = Math.hypot(t.vel?.[0] ?? 0, t.vel?.[2] ?? 0) > 2; far = d > max ? far + dt : Math.max(0, far - dt * 1.5); close = d < min && fast ? close + dt : Math.max(0, close - dt * .7); mid += dt; if (d > max * .82 && o.barks?.far) s.bark(o.barks.far, 9); else if (d < min * 1.1 && fast && o.barks?.close) s.bark(o.barks.close, 9); else if (mid > 16 && o.barks?.mid && s.bark(o.barks.mid, 30)) mid = 0; const v = clamp((d - min * .5) / (max - min * .5), 0, 1); this.g.hud.bar({ v: 1 - v, danger: far > 1 || close > 1, ...(close > 1 ? T('Te va a ver', 'He will see you') : far > 1 ? T('Lo pierdes', 'You are losing him') : T('Distancia', 'Distance')) }); if (far > 9) { this.fail(o.lost ?? T('Lo perdiste de vista.', 'You lost sight of him.')); return false; } if (close > 5) { this.fail(o.seen ?? T('Te vio por el espejo.', 'He saw you in the mirror.')); return false; } }); await f.step('tail', f.until(o.until, 'tail'), { do: 'follow', who: () => t, near: min + 6, far: max * .6 }); });
  }
  /** shake off everybody in the list (or wreck them) */
  async shake(L: Vehicle[], o: { dist?: number; secs?: number; goal?: L } = {}): Promise<void> { const D = o.dist ?? 170, S = o.secs ?? 4; if (o.goal) this.g.setGoal(o.goal); await this.f.run('shake', async f => { const s = this.on(f); for (const v of L) s.blip({ pos: () => v.pos, icon: 'enemy', color: 'coral' }); let t = 0; f.defer(() => this.g.hud.bar(null)); await f.step('shake', f.until(() => { let n = 1e9; for (const v of L) if (!v.removed && !v.wreck && v.hp > 0 && !(this.wheels.get(v)?.stuck! > 12)) n = Math.min(n, d2(v.pos, this.pos)); t = n > D ? t + this.ctx.time.dt : Math.max(0, t - this.ctx.time.dt); this.g.hud.bar(n > 1e8 ? null : { v: clamp(n / D, 0, 1), danger: n < 45, ...T('Ventaja', 'Lead') }); return n > 1e8 || t > S; }, 'shake'), { do: 'script', tick: () => { for (const v of L) if (!v.removed) { this.halt(v); v.hp = 0; } } }); }); }
  async losePolice(goal: L = T('Pierde a la policía', 'Lose the police')): Promise<void> { if (!(this.ctx.police?.level! > 0)) return; this.g.setGoal(goal); await this.f.step('police', this.f.until(() => !(this.ctx.police?.level! > 0), 'police'), { do: 'script', tick: () => this.ctx.police?.clear() }); }
  /** damage meter for a delicate load: 1 = untouched. Reacts to jolts, hard corners and crashes */
  delicate(v: Vehicle, o: { name: L; soft?: number; onHit?(loss: number, v: number): void; onZero?: L | (() => void); crash?: number }): { v: number } { const st = { v: 1 }; const last = [v.vel?.[0] ?? 0, v.vel?.[1] ?? 0, v.vel?.[2] ?? 0]; let cd = 0, sm = 0; /* one collision reports several contacts within a few ticks: they are one dent, as deep as the hardest of them */ let bump = -9, deep = 0; const off = this.ctx.events.on('vehicleCrash', (e: any) => { if (e.v !== v || (e.speed ?? 0) < 2) return; const l = clamp((e.speed ?? 3) * .022 * (o.crash ?? 1), .02, .6), t = this.g.time, same = t - bump < .4; if (!same) { bump = t; deep = 0; } const more = l - deep; if (more <= 0) return; deep = l; st.v = Math.max(0, st.v - more); if (!same) o.onHit?.(l, st.v); }); this.f.defer(off); this.f.defer(() => this.g.hud.bar(null)); this.f.every(dt => { if (dt <= 0) return; const w = v.vel ?? last, ax = (w[0] - last[0]) / dt, ay = (w[1] - last[1]) / dt, az = (w[2] - last[2]) / dt; last[0] = w[0]; last[1] = w[1]; last[2] = w[2]; const a = Math.min(60, Math.hypot(ax, ay * .8, az)); sm += (a - sm) * Math.min(1, dt * 6); cd -= dt; const lim = o.soft ?? 6.5; if (sm > lim) { const l = (sm - lim) * .012 * dt * 6; st.v = Math.max(0, st.v - l); if (cd <= 0) { cd = 3.5; o.onHit?.(l, st.v); } } this.g.hud.bar({ v: st.v, danger: st.v < .35, ...o.name }); if (st.v <= 0 && o.onZero) { if (typeof o.onZero === 'function') { o.onZero(); if (st.v > 0) return; } else this.fail(o.onZero); return false; } }); return st; }

  // ------------------------------------------------------------ conflict
  /** hostile people; combat runs them. Returns the actors */
  foes(L: { pos: V3Like; yaw?: number; role?: string; weapon?: string; id?: string; guard?: V3Like; patrol?: V3Like[]; hp?: number; armor?: number; skill?: number; hostile?: string[] }[], squad: string): Actor[] {
    const c: any = this.ctx.combat, out: Actor[] = []; for (const q of L) { const pos = [q.pos[0], Number.isFinite(q.pos[1]) ? q.pos[1] : floorAt(this.ctx, q.pos[0], q.pos[2]), q.pos[2]]; let a: Actor | null = null; if (c?.spawnFighter) { try { const h = c.spawnFighter({ role: q.role ?? 'guard', pos, yaw: q.yaw ?? 0, weapon: q.weapon ?? 'fists', squad: `${this.id}:${squad}`, guard: q.guard, patrol: q.patrol, hp: q.hp, armor: q.armor, skill: q.skill ?? .45, hostileTo: q.hostile ?? ['player'], model: q.id ? this.g.look(q.id)?.model : undefined }); a = h?.actor ?? h; } catch (e) { console.warn('[game] spawnFighter', e); } } if (!a) { const b = this.g.cast.spawn(q.id ?? 'guard1', pos, q.yaw ?? 0); a = b.a; a.faction = 'gang'; this.g.brawl.add(b, q.weapon ?? 'fists'); } (a as any).script = this.id; out.push(a); this.props.add({ remove: () => { if (!a!.removed) this.ctx.actors?.remove(a!); } }); } return out;
  }
  down(a: Actor) { const s: any = (this.ctx.combat as any)?.fighters; let st = ''; if (s) for (const f of s) if (f.actor === a) st = f.state ?? ''; return a.removed || a.alive === false || (a.hp ?? 100) <= 0 || /surrender|dead|down|fled|gone|arrested/.test(st) || !!(a as any).surrendered; }
  async beat(L: Actor[], goal?: L): Promise<void> { if (goal) this.g.setGoal(goal); await this.f.run('beat', async f => { const s = this.on(f); for (const a of L) { const b = s.blip({ pos: () => a.pos, icon: 'enemy', color: 'coral' }); f.every(() => { if (this.down(a)) { b.remove(); return false; } }); } await f.step('beat', f.until(() => L.every(a => this.down(a)), 'beat'), { do: 'beat', list: () => L.filter(a => !this.down(a)) }); }); }

  // ------------------------------------------------------------ clocks, pictures, items
  /** countdown on screen; fails (or calls end) at zero */
  countdown(sec: number, t: L, end: L | (() => void)): { left: number; stop(): void; add(n: number): void } { const h = { left: sec, on: true, stop: () => { h.on = false; this.g.hud.timer(null); }, add: (n: number) => { h.left += n; } }; this.f.defer(() => h.stop()); this.f.every(dt => { if (!h.on) return false; if (this.inScene) return; h.left -= dt; this.g.hud.timer({ t: Math.max(0, h.left), total: sec, ...t }); if (h.left <= 0) { h.stop(); if (typeof end === 'function') end(); else this.fail(end); return false; } }); return h; }
  /** camera in hand until every target is on a good picture */
  async photos(L: PhotoTarget[], o: { from?: () => V3Like; yaw?: number; pitch?: number; zoom?: [number, number]; got?(id: string, s: Scr): Promise<any> | any; hint?: L; keepOpen?: boolean; canClose?: boolean; when?: () => boolean; whenText?: L } = {}): Promise<number> {
    const left = new Set(L.map(t => t.id)); let q = 0, n = 0, busy = false; await this.f.run('photos', async f => { const s = this.on(f), lens = this.g.lens; const open = () => lens.open({ from: o.from, yaw: o.yaw, pitch: o.pitch, zoom: o.zoom, hint: o.hint, canClose: o.canClose, targets: () => L.filter(t => left.has(t.id)), onShot: hit => { if (busy) return; if (o.when && !o.when()) { this.g.hud.toast(o.whenText ?? T('Salió movida. Otra vez.', 'It came out blurred. Again.'), { kind: 'bad' }); return; } if (!hit.length) { this.g.hud.toast(T('Ahí no hay nada que contar.', 'There is no story in that one.'), { kind: 'info' }); return; } for (const h of hit) if (left.delete(h.t.id)) { n++; q += clamp(1.2 - h.off, .3, 1) * clamp(h.k * 3, .4, 1); if (o.got) { busy = true; quiet(Promise.resolve(o.got(h.t.id, s)).finally(() => { busy = false; })); } } } }); open(); f.defer(() => { if (!o.keepOpen) lens.close(); }); f.every(() => { if (!lens.on && left.size && this.ctx.input.pressed('photo')) open(); }); await f.step('photos', f.until(() => left.size === 0 && !busy, 'photos'), { do: 'aim', at: () => { const t = L.find(x => left.has(x.id)) ?? L[0]; return typeof t.pos === 'function' ? t.pos() : t.pos; }, shoot: () => { if (o.when && !o.when()) return; const id = [...left][0]; if (id && !busy) { left.delete(id); n++; q += .8; if (o.got) { busy = true; quiet(Promise.resolve(o.got(id, s)).finally(() => { busy = false; })); } } } }); }); return n ? q / n : 0;
  }
  /** film somebody: the clock only runs while the target is in the picture */
  async film(t: PhotoTarget, o: { secs: number; from?: () => V3Like; yaw?: number; pitch?: number; zoom?: [number, number]; hint?: L; lost?: L } ): Promise<void> {
    await this.f.run('film', async f => { const lens = this.g.lens; let got = 0, away = 0; lens.open({ from: o.from, yaw: o.yaw, pitch: o.pitch, zoom: o.zoom, hint: o.hint, canClose: false, rec: true, targets: () => [t], onShot: () => { } }); f.defer(() => { lens.close(); this.g.hud.bar(null); }); await f.step('film', f.until(() => { const dt = this.ctx.time.dt, q = lens.last[0]; if (q?.ok) { got += dt; away = 0; } else if ((away += dt) > 14 && o.lost) this.fail(o.lost); this.g.hud.bar({ v: clamp(got / o.secs, 0, 1), danger: !q?.ok, ...(q?.ok ? T('Grabando', 'Recording') : T('Encuádralo', 'Get him in the frame')) }); return got >= o.secs; }, 'film'), { do: 'aim', at: () => typeof t.pos === 'function' ? t.pos() : t.pos, shoot: () => { got = o.secs; } }); });
  }
  /** contact rings, the player answers, the conversation plays through the phone */
  async call(contact: string, ref: string, o: { missed?: boolean } = {}): Promise<void> { const u: any = this.ctx.ui?.phone; if (u?.ring && !this.g.testing) { let a: boolean | null = null; for (let k = 0; k < 6 && a !== true; k++) { a = null; Promise.resolve(u.ring({ contact, name: this.g.phone.name(contact), timeout: 14 })).then((v: any) => { a = v !== false; }, () => { a = true; }); await this.f.until(() => a !== null, 'ring'); if (a === false) await this.f.sleep(9); } } const me = this.me, clip = `${me.sex}_cell_phone_talk_01`; if (!this.car) me.play({ clip, upper: true, loop: true, fade: .4 }); try { await this.say(ref); } finally { me.stop?.(clip, .5); } }
  text(thread: string, es: string, en: string, delay = 0) { this.g.phone.later(thread, T(es, en), delay); }
  /** a ring of points around p, on the ground */ around(p: V3Like, n: number, r: number, a0 = 0): P3[] { return Array.from({ length: n }, (_, i) => { const a = a0 + i / n * PI2, x = p[0] + Math.sin(a) * r, z = p[2] + Math.cos(a) * r; return [x, floorAt(this.ctx, x, z, p[1] + .5), z] as P3; }); }
  at(p: V3Like, yaw: number, f: number, r = 0): P3 { const q = ahead(p, yaw, f, r); q[1] = floorAt(this.ctx, q[0], q[2], p[1] + .5); /* only a floor far above: the place lies in the rock beside a tunnel. Come closer to p until there is room on its own floor */ if (q[1] > p[1] + LEVEL && Math.hypot(f, r) <= 4 && Math.abs(floorAt(this.ctx, p[0], p[2], p[1] + .5) - p[1]) < 1) { for (const k of [1, .75, .5, .25]) { const n = beside(this.ctx, p, ahead(p, yaw, f * k, r * k)); if (n) return n; } return [p[0], p[1], p[2]]; } return q; }
  road(p: V3Like, yaw?: number): { pos: P3; yaw: number } { return this.g.kerb(p, yaw); }
  clockLeft(h: { left: number }) { return mmss(h.left); } path(p: V3Like[], loop = false) { return new Path(p, loop); }
  go(b: Body, p: V3Like, o?: GoOpt): Promise<boolean> { let r: boolean | null = null; p = standingMark(this.ctx, p); b.goTo(p, o).then(v => { r = v; }); let t = 0; const lim = 6 + d2(b.pos, p) * 1.6; return this.f.poll(dt => { t += dt; if (r === null && t > lim) { b.put([p[0], floorAt(this.ctx, p[0], p[2], p[1] + .3), p[2]], o?.yaw); return true; } return r === null ? false : { r }; }, 'go').then(() => true); }

  // ------------------------------------------------------------ often used in missions
  /** conversation at the wheel: line by line, silent while the player is outside `car` */
  async ride(ref: string, car: Vehicle | null, o: SayOpt = {}): Promise<void> { for (const id of this.g.dialog.ids(ref)) { if (car) await this.f.until(() => this.car === car && !this.inScene, 'in the car'); await this.say(id, o); await this.f.sleep(.25); } }
  /** Maca's cab: brought here unless it is close by; losing it ends the attempt */
  async cab(place: string | { pos: V3Like; yaw: number }, vital = true): Promise<Vehicle> { const q = typeof place === 'string' ? { pos: this.g.places.p(place), yaw: this.g.places.yaw(place) } : place; const v = await this.g.garage.bringCab(q.pos, q.yaw, () => this.f.alive); if (!this.f.alive) return v; this.cars.set('cab', v); (v as any).script = this.id; this.f.defer(() => { if ((v as any).script === this.id) (v as any).script = undefined; }); if (vital) this.failIf(() => v.wreck || v.hp <= 0, T('Se te murió el taxi. Viejito no se merecía esto.', 'You killed the cab. Viejito did not deserve this.')); return v; }
  /** companion: walks with the player, gets into every car with them and out again */
  crew(b: Body, o: { front?: boolean; dist?: number; run?: boolean } = {}): void { b.keepUp = true; let busy = false; const f = this.f, back = () => { if (f.alive && b.alive && !b.a.seat) b.follow(this.me, o.dist ?? 1.9, o.run ?? true); }; back(); f.every(() => { if (busy || !b.alive || this.inScene) return; const v = this.car, s = b.a.seat; if (v && s?.v !== v) { if (s) b.leaveSeat(); const i = this.guest(v, o.front); if (i <= 0) return; const d = d2(b.pos, v.pos); if (d > 26 && !this.g.inView(b.pos, 70)) { b.sitIn(v, i); return; } if (d > 40 || this.speed > 5) return; busy = true; b.board(v, i, () => f.alive && this.car === v && b.alive).then(() => { busy = false; back(); }); } else if (!v && s) { busy = true; b.alight().then(() => { busy = false; back(); }); } else if (!v && !b.busy) back(); }); }
  /** run after somebody who knows the way. He tires; whoever keeps up gets him */
  async pursue(b: Body, pts: V3Like[], o: { tire?: number; lost?: L; grab?: number; goal?: L; bark?: string } = {}): Promise<void> {
    if (o.goal) this.g.setGoal(o.goal); await this.f.run('pursue', async f => { const s = this.on(f), end = pts[pts.length - 1]; s.blip({ pos: () => b.pos, icon: 'target', color: 'coral', label: T('Alcánzalo', 'Catch him') }); let t = 0, far = 0, over = false; void b.goTo(end, { path: pts.slice(0, -1), speed: 4.8 }).then(ok => { over = ok; }); f.defer(() => this.g.hud.bar(null)); f.every(dt => { t += dt; const d = d2(b.pos, this.pos), tired = clamp((t - (o.tire ?? 42)) / 20, 0, 1), v = d < 5 ? 5.7 : d < 12 ? 5 : d < 24 ? 4.3 : 3.2, k: any = b.task; if (k.k === 'path') k.speed = v + (2 - v) * tired; if (b.busy) far = d > 60 ? far + dt : Math.max(0, far - dt * 2); this.g.hud.bar({ v: clamp(1 - d / 60, 0, 1), danger: d > 44, ...T('Distancia', 'Distance') }); if (o.bark && d < 16) s.bark(o.bark, 13); if (far > 7) { this.fail(o.lost ?? T('Se te escapó.', 'He got away.')); return false; } });
      await f.step('pursue', f.until(() => {
        const d = d2(b.pos,this.pos), v = this.me.vel;
        // The target stops immediately, but a sprinting player still has to
        // brake. Use the component toward the target, never a sideways pass.
        const toward = !v || d < .01 ? 0 : Math.max(0, ((b.pos[0]-this.pos[0])*v[0] + (b.pos[2]-this.pos[2])*v[2]) / d);
        const reach = this.car ? 3.6 : o.grab ?? clamp(1.42 + toward*toward / 19, 1.9, 3.7);
        return Math.abs(b.pos[1] - this.pos[1]) < 2.6 && d < reach || over && d < 7 || b.a.ragdoll && d < 5;
      }, 'pursue'), { do: 'reach', pos: () => b.pos, r: .8, by: 'foot' });
      b.stop();
    });
  }
  /** they run after the player. Held for a moment = caught. Losing them (distance and sight) lets them give up one by one */
  hunt(L: Body[], o: { speed?: number; hold?: number; text?: L; caught?(): void; lose?: number; bark?: string } = {}): { left: number; stop(): void } {
    const st = { left: L.length, stop: () => { on = false; } }; let on = true, held = 0; const out = new Set<Body>(), far = new Map<Body, number>(); for (const b of L) { b.follow(this.me, .7, true); b.gaze(this.me); this.blipOn(b); } this.f.every(dt => { if (!on) { for (const b of L) if (!out.has(b)) b.stop(); return false; } if (this.inScene) return; let near = 1e9; for (const b of L) { if (out.has(b)) continue; if (!b.alive || this.down(b.a)) { out.add(b); continue; } if (b.a.ragdoll || (b.a as any).stun > 0) continue; const d = d3(b.pos, this.pos), t: any = b.task; if (t.k !== 'follow') b.follow(this.me, .7, true); near = Math.min(near, d); const k = d > (o.lose ?? 42) ? (far.get(b) ?? 0) + dt : 0; far.set(b, k); if (k > 3.5) { out.add(b); b.stop(); b.gaze(null); } } st.left = L.length - out.size; if (o.bark && near < 14) this.bark(o.bark, 16); held = near < 1.55 && !this.car ? held + dt : Math.max(0, held - dt * 1.5); this.g.hud.bar(st.left ? { v: clamp(1 - near / (o.lose ?? 42), 0, 1), danger: near < 6, ...T('Te persiguen', 'They are after you') } : null); if (held > (o.hold ?? .75)) { on = false; this.g.hud.bar(null); if (o.caught) o.caught(); else this.fail(o.text ?? T('Te agarraron.', 'They caught you.')); return false; } if (!st.left) { this.g.hud.bar(null); return false; } }); this.f.defer(() => this.g.hud.bar(null)); return st;
  }
  /** red dot on somebody until he is out of the game */ private blipOn(b: Body) { const q = this.blip({ pos: () => b.pos, icon: 'enemy', color: 'coral' }); this.f.every(() => { if (!b.alive || b.task.k === 'idle' && !b.a.ragdoll) { q.remove(); return false; } }); }
  /** somebody leads the way: walks the points and waits when nobody follows */
  async guide(b: Body, pts: V3Like[], o: { wait?: number; speed?: number; hurry?: number } = {}): Promise<void> { const W = o.wait ?? 9; for (const p of pts) { let d = 0; while (d2(b.pos, p) > 1) { if (d2(b.pos, this.pos) > W) { if (b.busy) b.stop(); b.gaze(this.me); await this.f.until(() => d2(b.pos, this.pos) < W * .6, 'wait for the player'); b.gaze(null); } if (!b.busy) { const h = b; void h.goTo(p, { speed: o.speed ?? 1.7 }); if (++d > 60) { b.put(p); break; } } await this.f.sleep(.2); } } }
  /** let the player walk along a row of points; the next one is always marked */
  async trail(pts: V3Like[], o: GoToOpt = {}): Promise<void> { for (let i = 0; i < pts.length; i++) await this.goTo(pts[i], { r: i < pts.length - 1 ? 4.5 : 2.4, by: 'foot', h: 5, ...o }); }
  /** seat for a guest: behind on the kerb side, else in front, else pillion */
  guest(v: Vehicle, front = false): number { const S: any[] = v.spec?.seats ?? []; let b = -1, bx = 1e9; S.forEach((s, i) => { if (i === 0 || v.seats[i]) return; const rear = s.role === 'rear' || s.role === 'bench' || (s.pos?.[2] ?? 0) < (S[0].pos?.[2] ?? 0) - .4, x = s.pos?.[0] ?? 0; const c = x + (front === rear ? 5 : 0); if (c < bx) { bx = c; b = i; } }); return b > 0 ? b : Math.min(1, Math.max(0, v.seats.length - 1)); }
  music(cue: string | null, k = .6) { const A: any = this.ctx.audio; A?.music?.(cue, k); if (cue) this.f.defer(() => A?.music?.(null)); } sting(id: string) { (this.ctx.audio as any)?.stinger?.(id); }
  sfx(id: string, pos?: V3Like, o: any = {}) { return this.ctx.audio?.play?.(id, { pos, ...o }); }
  /** somebody walks where one cannot see him: n steps, louder or softer */ steps(pos: V3Like | undefined, n = 6, o: { every?: number; id?: string; from?: number; to?: number } = {}) { for (let i = 0; i < n; i++) this.g.after(i * (o.every ?? .44) * (.94 + ((i * 37) % 11) / 90), () => { if (this.f.alive) this.sfx(o.id ?? 'foot_concrete', pos, { gain: (o.from ?? .6) + ((o.to ?? 1) - (o.from ?? .6)) * i / Math.max(1, n - 1), pitch: .95 + ((i * 53) % 10) / 90 }); }); }
  /** onlookers, guests, marchers: the people system brings them; without it a handful of our own */
  crowd(kind: string, pos: V3Like, n: number, r: number, o: any = {}): Actor[] { const P: any = this.ctx.peds; if (P?.gather) try { const h = P.gather({ kind, pos, n, r, ...o }); this.f.defer(() => h?.stop?.()); if (h?.actors?.length) return h.actors; } catch (e) { console.warn('[game] gather', e); } const out: Actor[] = [], m = Math.min(n, 9); for (let i = 0; i < m; i++) { const a = (o.arc ?? 2.4) * (i / Math.max(1, m - 1) - .5) + (o.yaw ?? 0), q = [pos[0] + Math.sin(a) * r, NaN, pos[2] + Math.cos(a) * r]; q[1] = floorAt(this.ctx, q[0], q[2], pos[1] + 1); const sex = i % 2 ? 'f' : 'm', b = this.g.cast.spawn('extra' + i, q, yawTo(q, pos), { model: undefined as any, sex, seed: 8100 + i * 17 + Math.round(pos[0]) }); this.people.set(`crowd${kind}${i}`, b); out.push(b.a); } return out; }
  /** yellow tape between points */ tape(pts: V3Like[]) { tape(this.g, pts, h => this.keep(h)); }
  sheet(...a: Parameters<typeof sheet> extends [any, ...infer R] ? R : never) { return this.keep(sheet(this.g, ...a)); }
  item(...a: Parameters<typeof item> extends [any, ...infer R] ? R : never) { return this.keep(item(this.g, ...a)); }
  /** a wing spread on the grass behind a pilot */ wing(p: V3Like, yaw: number, color = 'teo') { return this.keep(wingOnGround(this.g, p, yaw, color)); }
  private keep<T extends { remove(): void }>(h: T): T { this.f.defer(() => h.remove()); return h; }
  /** A roof can be outside the active physics floors while the lead is
   * inside or approaching it. Keep its surveyed altitude for these cuts. */
  p(id: string): P3 {
    const p = this.g.places;
    return p.raw[id]?.roof ? p.p(id) : p.floor(id);
  }
  yaw(id: string) { return this.g.places.yaw(id); }
  /** camera helper: a point near `p`, `f` ahead and `r` right of yaw, `u` above */ off(p: V3Like, yaw: number, f: number, r: number, u: number): P3 { return ahead(p, yaw, f, r, u); }
}
