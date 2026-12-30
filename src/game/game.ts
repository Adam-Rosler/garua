// ctx.game: story, work, money, shops, the city's own events and the savegame. Contract: docs/runtime/game.md
import { Ahora } from './ahora/index';
import { alignStreetSave } from '../world/stream/prop-keys';
import { connectCity } from './connect';
import type { OnlineController } from '../online/api';
import { Travel } from './travel';
import { Guise } from './guise';
import { displayName, ownOf } from '../player/identity';
import { LAYER, type Ctx, type Entity, type V3Like, type Vehicle } from '../core/types'; import type { ActivityInfo, Article, Bank, Barrio, DeliveryJob, GameApi, ItemDef, L, MissionInfo, OwnedVehicle, P3, PhoneData, Postal, Property, SaveInfo, ShopRef, StatDef, TaxiJob, Who } from './types';
import { Flow, isCancel, quiet } from './flow'; import { Clock, START_DAY, START_HOUR } from './clock'; import { Economy } from './economy'; import { BARRIOS, Rep } from './rep'; import { Hud } from './hud'; import { Cine } from './cine'; import { Dialog, lines } from './dialog'; import { Cast, LOOKS } from './cast'; import { Marks } from './marks'; import { Lens } from './lens'; import { Phone } from './phone'; import { Places } from './places'; import { Pois } from './pois'; import { PropBox } from './props'; import { Fixtures } from './fixtures'; import { Garage } from './garage'; import { Brawl } from './brawl'; import type { Wheel } from './drive'; import { Missions } from './mission'; import { Stats } from './stats'; import { News } from './news'; import { ITEMS } from './items'; import { BOOKS } from './books'; import { ROAM_SLOT, SAVE_VERSION, Store } from './save'; import { STORY } from './story'; import { Acts } from './acts'; import { Taxi } from './acts/taxi'; import { Delivery } from './acts/delivery'; import { Shops } from './shops'; import { Estate } from './estate'; import { Director } from './live/director'; import { Residents } from './residents'; import { LogicBot } from './bot'; import { Milka } from './milka'; import { T, copy3, d2, d3, floorAt } from './util';
interface Timer { at: number; f(): void; off: boolean }
interface Check { pos: P3; yaw: number; who: Who }
const WHY: Record<string, L> = { clinic: T('Clínica: curaciones', 'Clinic: treatment'), fine: T('Comisaría: multa', 'Police station: fine') };
export class Game implements GameApi {
  clock: Clock; economy: Economy; rep: Rep & Record<Barrio, number>; hud: Hud; cine: Cine; dialog: Dialog; cast: Cast; marks: Marks; lens: Lens; phone: Phone & PhoneData; places: Places; pois: Pois; props: PropBox; fix: Fixtures; garage: Garage; brawl: Brawl; story: Missions; statz: Stats; feed: News; acts: Acts; taxi: Taxi & TaxiJob; delivery: Delivery & DeliveryJob; shops: Shops; estate: Estate; live: Director; residents: Residents; milka: Milka; bot: LogicBot;
  readonly wheels = new Set<Wheel>(); readonly flows = new Set<Flow>(); /** cars of finished scripts, removed when nobody looks */ later: Vehicle[] = []; readonly errors: string[] = [];
  /** the player's own character makes room for Maca and Teo in chapters */ readonly guise = new Guise(this); readonly travel: Travel; /** seconds of play (stops while paused) */ time = 0; /** a test is running: no cutscene waits, no autosave */ testing = false; started = false; flags: Record<string, any> = {}; respect = 0; goal: L | null = null; downReason: L | null = null; lastCar: Vehicle | null = null; /** scripts that must not be disturbed hold a key here (minigames, long fades) */ readonly holds = new Set<string>();
  private timers: Timer[] = []; private offs: (() => void)[] = []; private hourSeen = -1; private slowT = 0; private saveT = 0; private cp: Check | null = null; private holdOut: ((v: any) => void) | null = null; private fresh: any = null; private writes = Promise.resolve(); private roaming = false; private loading = false; private lastFail = 0; slot = 0;
  constructor(readonly ctx: Ctx) {
    this.clock = new Clock(ctx); this.places = new Places(this); this.pois = new Pois(this); this.economy = new Economy(this); this.rep = new Rep(this) as any; this.hud = new Hud(this); this.cine = new Cine(this); this.travel = new Travel(this); this.dialog = new Dialog(this); this.cast = new Cast(this); this.marks = new Marks(this); this.lens = new Lens(this); this.props = new PropBox(this); this.fix = new Fixtures(this); this.ahora = new Ahora(this); this.garage = new Garage(this); this.brawl = new Brawl(this); this.statz = new Stats(this); this.feed = new News(this); this.phone = new Phone(this) as any; this.acts = new Acts(this); this.taxi = new Taxi(this) as any; this.delivery = new Delivery(this) as any; this.shops = new Shops(this); this.estate = new Estate(this); this.live = new Director(this); this.residents = new Residents(this); this.milka = new Milka(this); this.story = new Missions(this, STORY); this.bot = new LogicBot(this);
  }

  // ---------------------------------------------------------------- GameService / GameApi views
  get money() { return this.economy?.cash ?? 0; } set money(n: number) { this.economy.cash = n; }
  addMoney(n: number, why?: string | L): boolean { return this.economy.add(n, typeof why === 'string' ? WHY[why] ?? why : why); }
  get mission(): any { const a = this.story?.active; return a ? { id: a.def.id, title: a.def.title, stage: a.def.stages[a.stage].id } : null; }
  get missions(): MissionInfo[] { return this.story.info(); } get activities(): ActivityInfo[] { return this.acts.info(); } get activity(): string | null { return this.acts.active?.id ?? null; }
  get bank(): Bank { return this.economy; } get properties(): Property[] { return this.estate?.list ?? []; } buyProperty(id: string) { return this.estate.buy(id); }
  get news(): Article[] { return this.feed.list; } get postales(): Postal[] { return this.statz.list(); } get stats(): Record<string, number> { return this.statz.v; } statList(): StatDef[] { return this.statz.rows(); }
  get items(): Record<string, ItemDef> { return ITEMS; } get vehicles(): OwnedVehicle[] { return this.garage.list; } ownsVehicle(v: Vehicle) { return this.garage.owns(v); }
  addRep(b: Barrio | V3Like, n: number, why = '') { this.rep.add(b, n, why); } barrioAt(p: V3Like): Barrio { return this.rep.at(p); } barrioName(b: Barrio) { return BARRIOS[b]; }
  shopsNear(p: V3Like, r: number): ShopRef[] { return this.shops.near(p, r); } openShop(key: string) { return this.shops.open(key); } wardrobe() { return this.shops.wardrobe(); }
  startMission(id: string, stage?: string) { return this.story.start(id, stage); } abandonMission() { this.story.abandon(); } retryMission() { this.story.retry(); } skipStage() { this.story.skip(); }
  get bus() { return this.acts.bus; } startActivity(id: string) { return this.acts.start(id); } stopActivity() { this.acts.stop(); }
  async say(line: string, e?: Entity | null) { const f = new Flow('say ' + line, null); this.flows.add(f); try { await this.dialog.say(f, line, { body: w => e ?? this.cast.entity(w) }); } catch (x) { if (!isCancel(x)) throw x; } finally { f.end('said'); this.flows.delete(f); } }
  useItem(id: string): boolean {
    const d = ITEMS[id], I: any = this.ctx.player?.inventory; if (!d || !I?.has?.(id)) return false;
    if (d.kind === 'book') { const b = BOOKS.find(x => 'libro_' + x.id === id); if (b) { void this.hud.read(b.title, b.text, b.by, 'book').then(() => { const seen = this.flags.books ??= {}; if (!seen[b.id]) { seen[b.id] = 1; this.stat('books'); } }); return true; } }
    if (id === 'kit_auto') { const v = this.ctx.player?.vehicle ?? this.lastCar; if (!v || v.removed || d2(v.pos, this.pos) > 6 || v.hp > 92) { this.hud.toast(T('Aquí no hay nada que remendar.', 'Nothing to patch up here.')); return false; } I.take(id, 1); const u: any = v; if (u.repair) u.repair(.5); else v.hp = Math.min(100, v.hp + 45); this.hud.toast(T('Alambre, cinta y una oración. Camina.', 'Wire, tape and a prayer. It runs.'), { kind: 'good', icon: 'car' }); return true; }
    if (id === 'recuerdo' || id === 'postal_huaca' || id === 'retablo' || d.kind === 'quest') { void this.hud.read(d.name, d.desc); return true; } return !!I.use?.(id);
  }

  // ---------------------------------------------------------------- state shortcuts
  get who(): Who { return this.ctx.player?.who ?? 'maca'; } get pos(): P3 { const p = this.ctx.player?.ent?.pos; return p ? [p[0], p[1], p[2]] : [0, 0, 0]; }
  /** nothing scripted is going on: markers show, the city may start its own events */ get free() { return this.started && !this.loading && !this.story.active && !this.acts.active && !this.cine.active && !this.downReason && !this.holds.size; }
  /** "¿Qué hago ahora?" */ readonly ahora: Ahora;
  get isLoading() { return this.loading; }
  /** A shared visit link must never overwrite the player's existing free roam. */
  visiting = false;
  temporaryRoom = false;
  online?: OnlineController;
  openOnline(room?: string) {
    if (!this.roaming || this.visiting || this.testing || !this.started || !this.ctx.ui) return;
    (this.online ??= connectCity(this)).open(room);
  }
  get autoSlot() { return this.roaming ? ROAM_SLOT : 0; }
  get canSave() { const P: any = this.ctx.player; if (!this.started || this.loading || this.downReason || this.cine.active || this.holds.size || !P?.ent || P.vitals?.dead || P.leads?.busy || P.wardrobe?.busy || this.travel?.busy) return false; if (this.acts.active) return false; const a = this.story.active; if (a && a.def.stages[a.stage].nosave) return false; return !['glide', 'climb', 'swim', 'dead', 'cutscene'].includes(P.mode) && (P.grounded !== false || !!P.vehicle); }
  near(p: V3Like, r: number) { return d3(this.pos, p) < r; }
  /** could the player see something at p? (frustum, distance, one ray) */
  inView(p: V3Like, max = 80): boolean { const v = this.ctx.view, dx = p[0] - v.pos[0], dy = p[1] + 1 - v.pos[1], dz = p[2] - v.pos[2], d = Math.hypot(dx, dy, dz); if (d > max) return false; if (d < 3) return true; const c = (dx * v.fwd[0] + dy * v.fwd[1] + dz * v.fwd[2]) / d; if (c < Math.cos(Math.min(1.5, v.fov * 1.05 + 1.2 / d))) return false; const h = this.ctx.physics?.raycast(v.pos, [dx / d, dy / d, dz / d], d - .5, 1); return !h; }
  look(id: string) { return LOOKS[id]; }
  stat(k: string, n = 1) { this.statz?.add(k, n); } addRespect(n: number) { this.respect = Math.max(0, this.respect + n); this.ctx.events.emit('respect', { delta: n, total: this.respect }); }
  setGoal(g: L | null) { this.goal = g; this.hud.goal(g); }
  gpsTo(id: string) { const x = this.places.gps(id); if (!x) return; const m: any = (this.ctx.ui as any)?.map; if (m?.setWaypoint) m.setWaypoint([x.p[0], x.p[2]]); else this.hud.gps(x.p); this.hud.toast(T(`Ruta marcada: ${x.label.es}`, `Route set: ${x.label.en}`), { icon: 'waypoint' }); }

  // ---------------------------------------------------------------- time
  after(s: number, f: () => void): () => void { const t: Timer = { at: this.time + s, f, off: false }; this.timers.push(t); return () => { t.off = true; }; }
  wait(s: number): Promise<void> { return new Promise(r => { this.after(s, r); }); }
  off(u: () => void) { this.offs.push(u); }
  /** a script that runs on its own (city events, small scenes) */ spawnFlow(name: string, body: (f: Flow) => Promise<any>): Flow { const f = new Flow(name, null); this.flows.add(f); f.defer(() => { this.flows.delete(f); }); body(f).catch(e => { if (!isCancel(e)) { console.error(`[flow ${name}]`, e); this.errors.push(`${name}: ${e?.message ?? e}`); } }).finally(() => f.end('done')); return f; }
  private timeTransition = 0;
  /** The caller may give a reward only if the same lead returned from the wait. */
  async passTime(h: number, note?: L): Promise<boolean> {
    if (!Number.isFinite(h) || !this.started || this.loading || this.holds.has('time') || this.downReason || this.hud.black) return false;
    const lead = this.ctx.player?.ent, transition = ++this.timeTransition;
    const valid = () => transition === this.timeTransition && this.started && !this.loading &&
      !this.downReason && this.ctx.player?.ent === lead;
    this.holds.add('time');
    const toBlack = this.hud.fade(null, 1, .35), serial = this.hud.fadeSerial;
    try {
      await toBlack;
      if (!valid() || serial !== this.hud.fadeSerial) return false;
      this.clock.advanceTo((h % 24 + 24) % 24);
      (this.ctx.env as any).update?.(0);
      if (!this.testing) await new Promise(r => setTimeout(r, 180));
      if (!valid() || serial !== this.hud.fadeSerial) return false;
      await this.hud.releaseFade(serial, .5);
      if (!valid() || serial + 1 !== this.hud.fadeSerial) return false;
      if (note) this.hud.toast(note);
      return true;
    } finally {
      if (transition === this.timeTransition) this.holds.delete('time');
      await this.hud.releaseFade(serial);
    }
  }

  // ---------------------------------------------------------------- moving the leads
  private moveId = 0;
  async teleport(p: V3Like, yaw?: number, valid: () => boolean = () => true): Promise<void> {
    const P: any = this.ctx.player;
    if (!P || !valid()) return;
    const move = ++this.moveId;
    const current = () => move === this.moveId && P === this.ctx.player && valid();
    const q = [p[0], Number.isFinite(p[1]) ? p[1] : floorAt(this.ctx, p[0], p[2]), p[2]];
    const w = this.ctx.world;
    const far = Math.hypot(q[0] - P.pos[0], q[2] - P.pos[2]);
    const here = far < 60 && (w?.ready?.(q, 20) ?? true) &&
      (!this.ctx.physics || !!this.ctx.physics.raycast([q[0], q[1] + 1, q[2]], [0, -1, 0], 4, LAYER.world));
    const cover = !here && !this.hud.black && !this.travel?.busy;
    let serial = -1;
    if (cover) {
      const toBlack = this.hud.fade(null, 1, 0);
      serial = this.hud.fadeSerial;
      await toBlack;
      if (!current()) { void this.hud.releaseFade(serial, .25); return; }
    }
    try {
      if (P.vehicle && !P.ride?.drop) await P.exitVehicle?.();
      if (!current()) return;
      await P.teleport(q, yaw, { valid: current });
      if (current()) this.ctx.camera?.snap?.();
    } finally {
      if (cover) void this.hud.releaseFade(serial, .35);
    }
  }
  private leadGeneration = 0;
  /** Play as this lead. A manual switch includes a flight over the city. */
  async asLead(who: Who, pos?: V3Like, yaw?: number, fly = false): Promise<void> {
    const P: any = this.ctx.player;
    if (!P) return;
    const generation = this.leadGeneration;
    const current = () => generation === this.leadGeneration && this.ctx.player === P;
    // Two marks on the same staircase or elevator may share x and z.
    const offLevel = () => pos && Math.abs(P.pos[1] - pos[1]) > 1.8;
    if (P.who === who) {
      if (pos && (d2(P.pos, pos) > 2.5 || offLevel())) await this.teleport(pos, yaw, current);
      return;
    }
    this.holds.add('switch');
    const cover = !fly && !this.hud.black && !this.cine.active;
    let serial = -1;
    try {
      if (cover) {
        const toBlack = this.hud.fade(null, 1, .2);
        serial = this.hud.fadeSerial;
        await toBlack;
        if (!current()) return;
      }
      if (P.vehicle && P.ride?.drop && !fly) P.ride.drop();
      for (const b of [...this.cast.bodies]) if (b.id === who) this.cast.drop(b);
      if (pos) P.leads?.place?.(who, [pos[0], Number.isFinite(pos[1]) ? pos[1] : floorAt(this.ctx, pos[0], pos[2]), pos[2]], yaw ?? 0);
      for (let k = 0; k < 6 && P.who !== who && current(); k++) {
        try { await (P.leads?.switchTo ? P.leads.switchTo(who, { fast: !fly }) : P.switchTo(who)); }
        catch (e) { if (current()) console.warn('[game] switch', e); }
        if (!current() || P.who === who) break;
        await new Promise(r => setTimeout(r, this.testing ? 0 : 350));
      }
      // A load or new game can interrupt both a flight and its retry delay.
      if (!current()) return;
      if (P.who !== who) this.errors.push('switch to ' + who + ' failed');
      else if (pos && (d2(P.pos, pos) > 4 || offLevel())) await this.teleport(pos, yaw, current);
    } finally {
      if (generation === this.leadGeneration) this.holds.delete('switch');
      if (cover && serial >= 0) void this.hud.releaseFade(serial, .35);
    }
  }
  /** where a car can stop near p: right-hand edge of the carriageway, heading along the lane */
  kerb(p: V3Like, yaw?: number): { pos: P3; yaw: number } { const n: any = this.ctx.nav; try { const h = n?.lane?.(p, yaw); if (h) { const G = n.graph; let l = h.id, s = h.s, w = h.width; if (G?.right) for (let i = 0; i < 4 && G.right[l] >= 0; i++) { l = G.right[l]; const q = G.project(l, p[0], p[2]); s = q.s; w = G.w[l]; } const q = n.pose ? n.pose(l, s, Math.max(0, w / 2 - 1.05)) : { pos: h.pos, yaw: h.yaw }; return { pos: [q.pos[0], q.pos[1], q.pos[2]], yaw: q.yaw }; } } catch (e) { console.warn('[game] kerb', e); } return { pos: [p[0], floorAt(this.ctx, p[0], p[2], p[1]), p[2]], yaw: yaw ?? 0 }; }
  /** passers-by and traffic keep out of a scene */
  hush(p: V3Like, r: number): () => void { const o: any[] = []; try { const a = (this.ctx.peds as any)?.block?.({ x: p[0], z: p[2], r: r * .32 }); if (a) o.push(a); } catch { } return () => { for (const x of o) try { x.remove?.(); } catch { } }; }

  // ---------------------------------------------------------------- mission hooks
  beforeMission() { this.acts.stop(); this.taxi.pause(); this.delivery.pause(); this.live.quiet(true); (this.ctx.ui as any)?.phone?.close?.(); const P: any = this.ctx.player; if (P?.leads) P.leads.unlocked = false; this.downReason = null; }
  afterMission(ok: boolean) { const P: any = this.ctx.player; if (P?.leads) P.leads.unlocked = this.roaming || !!this.flags.duo; this.live.quiet(false); const e = this.ctx.env; e.setWeather('auto'); e.timeScale = 30; (this.ctx.police as any)?.suspend?.(false); if (this.holdOut) this.holdOutFree(); else if (!P?.vitals?.dead) this.downReason = null; if (ok) this.saveT = 0; }
  /** an activity is over: the ordinary way back from the clinic goes on */ holdOutFree() { if (this.holdOut) { this.holdOut(undefined); this.holdOut = null; } }
  /** the failed card waits until the fall, the arrest or the crash has been seen */ async waitUp(f: Flow) { await f.sleep(this.testing ? 0 : this.downReason ? 3.4 : 1.1); }
  checkpoint() { const P: any = this.ctx.player; if (!P?.ent) return; this.cp = { pos: this.pos, yaw: P.yaw ?? 0, who: this.who }; if (!this.testing) return this.save(0); }
  /** bring the player back on their feet before a stage starts again */
  async freshen() {
    const P: any = this.ctx.player, V = P?.vitals; if (this.holdOut || V?.dead || V?.busted) { this.holdOut = null; const q = this.cp?.pos ?? this.pos; if (V) { V.holdRespawn = undefined; await Promise.race([Promise.resolve(V.respawn(q, this.cp?.yaw)), new Promise(r => setTimeout(r, 25000))]); } else P?.respawn?.(q); }
    this.downReason = null; if (P?.ent) { P.ent.hp = 100; P.heal?.(100); } this.ctx.police?.clear?.(); (this.ctx as any).destruct?.extinguish?.(this.pos, 40); while (P && [...(P.locks?.keys?.() ?? [])].some((k: string) => k === 'scene' || k === 'lens')) { P.unlock('scene'); P.unlock('lens'); if (++this.lastFail > 1e6) break; }
  }

  // ---------------------------------------------------------------- life cycle
  bind() {
    const E = this.ctx.events, on = (n: string, f: (e: any) => void) => this.off(E.on(n, f)); this.statz.bind(); this.feed.bind(); this.acts.bind(); this.live.bind();
    const fell = (why: L) => { if (!this.started) return; this.downReason = why; const V = (this.ctx.player as any)?.vitals; if (V && (this.story.active || this.acts.active?.def.exclusive)) V.holdRespawn = new Promise(r => { this.holdOut = r; }); };
    on('wasted', () => { const n = displayName(this.ctx); fell(T(`${n} terminó en la clínica.`, `${n} ended up in the clinic.`)); }); on('busted', () => fell(T('La policía te detuvo.', 'The police arrested you.')));
    on('respawn', () => { this.downReason = null; this.holdOut = null; const V = (this.ctx.player as any)?.vitals; if (V) V.holdRespawn = undefined; }); on('vehicleEnter', e => { if (e.who !== this.ctx.player?.ent) return; this.lastCar = e.v; if (e.seat === 0) this.keepCar(e.v); });
    on('money', () => { this.saveT = Math.min(this.saveT, 60); }); on('playerSwitch', () => { this.cast.bodies.forEach(b => { if (b.id === this.who && b.a === this.ctx.player?.ent) this.cast.bodies.delete(b); }); });
  }
  async init() { await Promise.all([this.places.load(), this.pois.load()]); await this.estate.init(); await this.shops.init(); void this.props.manifest(); const l: any = this.ctx.player; if (l?.leads) l.leads.unlocked = false; }
  /** remember what a new game looks like, before anything was touched */ snapshot() { this.fresh ??= this.collect(); }
  /** Sandbox sessions have their own autosave and both leads from the start. */
  beginRoam() { this.roaming = true; this.begin(); }
  /** from now on the world is the player's */ begin() { this.started = true;
    if (this.roaming && !this.visiting && !this.testing && this.ctx.canvas?.ownerDocument?.defaultView && (this.ctx.ui as any)?.layers)
      this.online ??= connectCity(this);
    const P: any = this.ctx.player; if (P?.leads) P.leads.unlocked = this.roaming || !!this.flags.duo; const u: any = this.ctx.ui; if (u) u.started = true; this.hourSeen = Math.floor(this.clock.minutes / 60); this.ctx.events.emit('gameStart', {}); }
  update(dt: number) {
    if (dt>0 && this.started && !this.loading && !this.hud.waiting && !this.hud.black && !this.cine.active && !this.downReason && !this.ctx.ui?.paused && (this.ctx.player as any)?.control && !(this.ctx.player as any).locked)
      (globalThis as any).cuenta?.(this.temporaryRoom || this.online?.active ? 3 : this.roaming ? 2 : 1);
    if (this.hud.waiting) dt = 0; /* the picture has not opened yet: scripts, shots and their clock wait with it */
    this.time += dt; if (dt > 0) { if (this.timers.length) { const due = this.timers.filter(t => !t.off && t.at <= this.time); if (due.length || this.timers.some(t => t.off)) this.timers = this.timers.filter(t => !t.off && t.at > this.time); for (const t of due) try { t.f(); } catch (e) { console.error('[game] timer', e); } } for (const f of [...this.flows]) f.tick(dt); }
    this.cast.update(dt); this.marks.update(dt); this.cine.update(dt); this.lens.update(dt); this.fix.update(dt); this.props.lit.tick(); if (!this.started) return; this.online?.frame(dt); this.phone.update(); this.story.update(); this.acts.update(dt); this.ahora.update(dt); this.taxi.update(dt); this.delivery.update(dt); this.shops.update(dt); this.live.update(dt); this.residents.update(dt); this.garage.update(dt); this.estate.update(dt); this.statz.tick(dt); if ((this.slowT -= dt) <= 0) { this.slowT = .5; this.slow(); }
  }
  fixed(dt: number) { for (const w of this.wheels) { if (w.stopped || w.v.removed) { this.wheels.delete(w); continue; } w.fixed(dt); } this.brawl.fixed(dt); this.acts.fixed(dt); this.live.fixed(dt); }
  private slow() {
    this.guise.update(.5); this.statz.slow(); const h = Math.floor(this.clock.minutes / 60); if (h !== this.hourSeen) { const n = Math.min(48, h - this.hourSeen); for (let i = 0; i < n; i++) { const at = this.hourSeen + 1 + i; this.economy.hourly(); this.estate.hourly(at); this.garage.hourly(); this.feed.hourly(at); this.live.hourly(at); if (((at % 24) + 24) % 24 === 0) { this.rep.daily(); this.shops.daily(); } } this.hourSeen = h; }
    if (this.later.length) for (const v of [...this.later]) { if (v.removed || this.garage.owns(v) || v === this.ctx.player?.vehicle) { (v as any).script = undefined; this.later.splice(this.later.indexOf(v), 1); if (v === this.ctx.player?.vehicle && !v.removed) this.keepCar(v); } else if (!this.inView(v.pos, 160) && d2(v.pos, this.pos) > 40) { this.ctx.vehicles?.despawn(v); this.later.splice(this.later.indexOf(v), 1); } }
    this.saveT += .5; if (this.saveT > 180 && this.canSave && !this.testing && !this.hud.busy && !this.story.active && !((this.ctx.police?.level ?? 0) > 0)) { this.saveT = 0; void this.save(0); }
  }

  // ---------------------------------------------------------------- savegame
  private collect(): any {
    const c: any = this.ctx, get = (f: () => any) => { try { return f() ?? null; } catch (e) { console.warn('[save] part', e); return null; } }; const plain = (x: any) => { try { return JSON.parse(JSON.stringify(x ?? null)); } catch (e) { console.warn('[save] not plain', e); return null; } };
    return plain({ v: SAVE_VERSION, roaming: this.roaming, env: get(() => c.env.save?.() ?? { day: c.env.day, tod: c.env.tod }), player: get(() => c.player?.save?.()), clothes: get(() => c.player?.wardrobe?.save?.()), combat: get(() => c.combat?.save?.()), economy: this.economy.save(), rep: this.rep.save(), respect: this.respect, story: this.story.save(), phone: this.phone.save(), stats: this.statz.save(), flags: this.flags, garage: this.garage.save(), estate: this.estate.save(), news: this.feed.save(), acts: this.acts.save(), taxi: this.taxi.save(), delivery: this.delivery.save(), live: this.live.save(), shops: this.shops.save(), world: get(() => c.world?.save?.()), destruct: get(() => c.destruct?.save?.()), vehicles: get(() => c.vehicles?.save?.()), traffic: get(() => c.traffic?.save?.()), peds: get(() => c.peds?.save?.()), animals: get(() => c.animals?.save?.()), ui: get(() => c.ui?.save?.()), cp: this.cp });
  }
  private title(): L { if (this.roaming) { const b = BARRIOS[this.barrioAt(this.pos)]; return T(`Modo libre · ${b.es}`, `Free roam · ${b.en}`); } const a = this.story.active; if (a) return a.def.title; const n = this.story.open()[0]; const b = BARRIOS[this.barrioAt(this.pos)]; return this.story.passed('m19') ? T(`Después de la garúa. ${b.es}`, `After the mist. ${b.en}`) : n ? T(`Antes de «${n.title.es}»`, `Before “${n.title.en}”`) : b; }
  async save(slot = 0): Promise<void> { await this.writeSave(slot); }
  /** Snapshot at the moment of the request and serialize commits. A manual
   * save made during a checkpoint must not be dropped or record a later state. */
  async writeSave(slot = 0): Promise<boolean> {
    if (!this.started || this.loading || this.testing || !Number.isInteger(slot) || slot < 0 || slot >= ROAM_SLOT) return false;
    const auto = slot === 0;
    if (auto && (this.visiting || this.temporaryRoom)) return false;
    if (!this.canSave && !(auto && this.story.active && !this.downReason)) {
      if (!auto) this.hud.toast(T('Ahora no se puede guardar.', 'You cannot save right now.'), { kind: 'bad' });
      return false;
    }
    if (auto && this.roaming) slot = ROAM_SLOT;
    try {
      const data = this.collect();
      if (!data) throw new Error('Empty save');
      const info: SaveInfo = { slot, auto, roaming: this.roaming, when: Date.now(), day: this.clock.day + 1,
        hour: this.clock.hour, who: this.who, ...(ownOf(this.ctx) ? { name: displayName(this.ctx) } : {}), money: this.money, title: this.title(),
        progress: this.progress(), playtime: Math.round(this.statz.get('playtime')) };
      const write = this.writes.then(() => Store.write(slot, info, data));
      this.writes = write.then(() => {}, () => {});
      const saved = await write;
      if (!saved) {
        this.hud.toast(T('Guardado solo en esta pestaña. Se pierde al cerrarla o recargar.', 'Saved only in this tab. Closing or reloading it will lose this save.'), { kind: 'bad' });
        return false;
      }
      this.ctx.events.emit('saved', { slot, auto });
      if (!auto) {
        this.slot = slot;
        this.hud.toast(T('Partida guardada.', 'Game saved.'), { kind: 'good', icon: 'star' });
      }
      return true;
    } catch (e) {
      console.error('[save]', e);
      this.hud.toast(T('No se pudo guardar.', 'Saving failed.'), { kind: 'bad' });
      return false;
    }
  }
  async saves() { await this.writes; return Store.list(); }
  deleteSave(slot: number) {
    const remove = this.writes.then(() => Store.remove(slot));
    this.writes = remove.catch(() => {});
    return remove;
  }
  async load(slot = this.autoSlot): Promise<boolean> {
    if (this.loading) return false;
    this.loading = true;
    try {
      await this.writes;
      const d = await Store.read(slot);
      if (!d) return false;
      if (slot === ROAM_SLOT) d.roaming = true;
      await this.apply(d);
      this.slot = slot;
      return true;
    } finally { this.loading = false; }
  }
  /** A car the player drives belongs to the save from now on. Cars out of the traffic are marked as temporary and would be gone after a reload. Cars of a mission stay with the mission. */
  private keepCar(v: any) { if (v.script) return; v.touched = true; if (v.extra) v.extra.volatile = false; }
  /** stop everything that is going on */
  private async halt() {
    this.visiting = this.temporaryRoom = false;
    this.online?.dispose(); this.online = undefined;
    ++this.leadGeneration;
    (this.ctx.player as any)?.leads?.cancelPending?.(); this.travel.cancel(); ++this.moveId; ++this.timeTransition; this.acts.stop(); this.taxi.reset(); this.delivery.reset(); this.live.clear(); this.residents.clear(); this.downReason = null; this.holdOutFree(); if (this.story.active) { this.story.abandon(); this.story.active.flow.end('world changes'); for (let i = 0; i < 200 && this.story.active; i++) { for (const f of [...this.flows]) f.tick(.05); await new Promise(r => setTimeout(r, 5)); } } for (const f of [...this.flows]) f.end('world changes'); this.flows.clear(); this.timers = []; for (const b of [...this.cast.bodies]) this.cast.drop(b); this.fix.clear(); this.props.clear(); this.lastCar = null; this.cp = null; for (const v of this.later) this.ctx.vehicles?.despawn(v); this.later = []; this.lens.close(); this.holds.clear(); this.downReason = null; this.holdOutFree(); this.setGoal(null); this.hud.timer(null); this.hud.bar(null); this.ctx.police?.clear?.(); }
  private async apply(d: any) {
    const c: any = this.ctx; c.player?.vitals?.cancelRespawn?.(); const put = async (n: string, f: () => any) => { try { await f(); } catch (e) { console.error('[load]', n, e); this.errors.push('load ' + n); } };
    d = await alignStreetSave(c.world?.props, d);
    const was = this.started, curtain = this.hud.fade(null, 1, this.hud.black ? 0 : .4), serial = this.hud.fadeSerial;
    try {
      await curtain; this.started = false; await this.halt(); this.roaming = !!d.roaming; this.saveT = 0; this.flags = d.flags ?? {}; this.respect = d.respect ?? 0; this.economy.load(d.economy); this.rep.load(d.rep); this.statz.load(d.stats); this.phone.load(d.phone); this.feed.load(d.news); this.estate.load(d.estate); this.acts.load(d.acts); this.taxi.load(d.taxi); this.delivery.load(d.delivery); this.live.load(d.live); this.shops.load(d.shops); this.cp = d.cp ?? null; const go = this.story.load(d.story);
      await put('env', () => c.env.load ? c.env.load(d.env) : (c.env.day = d.env?.day ?? START_DAY, c.env.setTime(d.env?.tod ?? START_HOUR))); await put('world', () => d.world && c.world?.load?.(d.world)); await put('destruct', () => c.destruct?.load?.(d.destruct)); await put('vehicles', () => c.vehicles?.load?.(d.vehicles)); await put('traffic', () => d.traffic && c.traffic?.load?.(d.traffic)); await put('peds', () => d.peds && c.peds?.load?.(d.peds)); await put('animals', () => d.animals && c.animals?.load?.(d.animals)); await put('garage', () => this.garage.load(d.garage)); await put('clothes', () => c.player?.wardrobe?.load?.(d.clothes)); await put('player', () => d.player && c.player?.load?.(d.player)); await put('combat', () => d.combat && c.combat?.load?.(d.combat)); await put('ui', () => d.ui && c.ui?.load?.(d.ui)); this.begin();
      if (go) quiet(this.story.start(go.id, go.stage, go.vars, true));
    } finally {
      if (was && !this.started) this.begin();
      await this.hud.releaseFade(serial, .65);
    }
  }
  async newGame(): Promise<void> {
    if (this.loading) return;
    this.loading = true;
    const serial = this.hud.fadeSerial;
    try { await this.writes; await this.resetWorld(); }
    finally {
      this.loading = false;
      // The intro normally reveals its first shot. Also uncover if setup
      // failed or the player skipped before that first shot was scheduled.
      // On a slow computer the walk to the first mark takes longer than that:
      // opening then would show the street before the scene has its camera.
      let tries = 40;
      const open = () => { if ((this.ctx.player as any)?.moving && tries-- > 0) this.after(.25, open); else void this.hud.releaseFade(serial, .5); };
      if (this.story.active) this.after(1.5, open);
      else await this.hud.releaseFade(serial, .5);
    }
  }
  private async resetWorld() {
    const c = this.ctx; (c.player as any)?.vitals?.cancelRespawn?.(); const f = this.fresh; this.started = false; await this.halt(); this.roaming = false; this.flags = {}; this.respect = 0; this.slot = 0; this.saveT = 0; for (const x of [this.economy, this.rep, this.statz, this.phone, this.feed, this.estate, this.acts, this.taxi, this.delivery, this.live, this.shops, this.story, this.garage]) x.reset(); if (f) { const k: any = c; for (const [n, d] of [['world', f.world], ['destruct', f.destruct], ['vehicles', f.vehicles], ['traffic', f.traffic], ['peds', f.peds], ['animals', f.animals], ['ui', f.ui]] as const) try { await k[n]?.load?.(d); } catch (e) { console.warn('[new]', n, e); } try { await k.player?.wardrobe?.load?.(f.clothes); if (f.player) await k.player?.load?.(f.player); if (f.combat) await k.combat?.load?.(f.combat); } catch (e) { console.warn('[new] player', e); } }
    if (c.env.setDate) c.env.setDate(START_DAY); else c.env.day = START_DAY; c.env.setTime(START_HOUR); c.env.setWeather('haze', 0, 3); this.begin(); this.phone.chat('banco_tarjeta', 900); quiet(this.story.start('m01'));
  }
  progress(): number { const s = this.story.count / Math.max(1, this.story.defs.length), a = this.acts.share(), p = Object.keys(this.statz.got).length / 40, e = this.properties.filter(x => x.owned).length / Math.max(1, this.properties.length); return Math.min(1, s * .55 + a * .25 + p * .12 + e * .08); }

  // ---------------------------------------------------------------- for tests and the console
  debug = {
    tp: (x: number, z: number, yaw = 0) => this.teleport([x, NaN, z], yaw), place: (id: string) => this.teleport(this.places.p(id), this.places.yaw(id)), start: (id: string, stage?: string) => this.story.start(id, stage), pass: (id: string) => { for (const d of this.story.defs) { this.story.state[d.id] = 'passed'; this.story.passedAt[d.id] ??= this.clock.minutes; if (d.id === id) break; } this.story.refresh(); this.flags.duo = this.story.passed('m03'); }, tree: () => [...this.flows].map(f => f.tree()).join('\n'), lines, flags: () => this.flags, checkpoint: () => copy3(this.cp?.pos ?? [0, 0, 0]),
  };
  dispose() { this.online?.dispose(); this.online = undefined; for (const o of this.offs.splice(0)) o(); }
}
