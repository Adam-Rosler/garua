// Things to do between missions. Each activity is a script with a place in the city; the manager offers it there, runs it alone and keeps the records.
import type { Game } from '../game'; import type { ActivityInfo, L, P3, Who } from '../types'; import { Flow, isCancel } from '../flow'; import { Fail, Scr } from '../script'; import type { Mark } from '../marks'; import type { Body } from '../cast'; import { T, ahead, d2, d3, floorAt } from '../util';
import { races } from './races'; import { surf } from './surf'; import { fishing } from './fishing'; import { football } from './football'; import { chess } from './chess'; import { fitness, gym } from './gym'; import { emoliente } from './emoliente'; import { tours } from './tours'; import { Press } from './press'; import { errands } from './errands'; import { Cats, cats } from './cats'; import { Kites } from './kites'; import { BusShift, buses } from './bus';
import { kennedy } from './kennedy';
import { barrios } from '../live/catalog';
import { Discovery } from '../vicio/discover';
import { vicioActs } from '../vicio';
export interface Spot { id: string; pos: P3; yaw: number; /** paper kite over this one only */ mark?: boolean }
export interface ActDef {
  id: string; kind: ActivityInfo['kind']; title: L; desc: L; icon: string; /** where it can be started; several tables, goals, … */ spots(g: Game): Spot[]; r?: number; /** the button */ label: L; unlocked?(g: Game): boolean; /** [from, to) and what to say outside */ hours?: [number, number]; closed?: L; who?: Who;
  /** nothing else can happen meanwhile (default) */ exclusive?: boolean; /** paper kite over the start */ mark?: boolean; run(s: Scr, at: Spot): Promise<void>; best?(g: Game): L | undefined; done(g: Game): number; total: number; /** right now not on offer (does not hide it from the map) */ off?(g: Game): boolean;
  /** somebody who waits at the place and starts it: look id, what they do meanwhile, where they stand from the spot (ahead, right) and which way they turn from the spot's yaw */ host?: { id: string; clip?: string; /** sits: height of the seat */ sit?: number; at?: [number, number]; turn?: number; prop?: (g: Game, b: Body) => ({ remove(): void } | null) };
}
export interface Running { id: string; def: ActDef & { exclusive: boolean }; flow: Flow; scr: Scr; at: Spot }
interface Offer { off(): void; mark: Mark | null; pos: P3 }
export class Acts {
  readonly defs: ActDef[]; active: Running | null = null; /** records: best lap, points … */ best: Record<string, number> = {}; /** how often finished */ times: Record<string, number> = {}; /** free data of single activities */ data: Record<string, any> = {}; readonly cats: Cats; readonly kites: Kites; readonly press: Press; readonly bus: BusShift; readonly discover: Discovery; private offers = new Map<string, Offer>(); private hosts = new Map<string, { b: Body; prop: { remove(): void } | null; id: string }>(); private t = 0; private spots = new Map<string, Spot[]>();
  constructor(private g: Game) { this.cats = new Cats(g); this.kites = new Kites(g); this.press = new Press(g); this.bus = new BusShift(g); this.discover = new Discovery(g); this.defs = [...races(g), ...tours(g), ...surf(g), ...fishing(g), ...football(g), ...chess(g), ...gym(g), ...emoliente(g), ...errands(g), ...cats(g), buses(this.bus), kennedy, ...vicioActs(g), ...barrios.flatMap(m => m.activities?.(g) ?? [])]; }
  reset() { this.stop(); this.away(); this.best = {}; this.times = {}; this.data = {}; this.cats?.reset(); this.kites?.reset(); this.press?.reset(); this.bus?.reset(); this.discover?.reset(); this.spots.clear(); this.clear(); }
  bind() { this.cats.bind(); this.kites.bind(); this.press.bind(); this.discover.bind(); }
  def(id: string) { return this.defs.find(d => d.id === id) ?? null; }
  places(d: ActDef): Spot[] { let s = this.spots.get(d.id); if (!s) { try { s = d.spots(this.g); } catch (e) { console.warn('[acts]', d.id, e); s = []; } if (this.g.places.loaded) this.spots.set(d.id, s); } return s; }
  forget(id: string) { this.spots.delete(id); }
  nearest(d: ActDef): Spot | null { let b: Spot | null = null, bd = 1e18; for (const s of this.places(d)) { const q = d2(s.pos, this.g.pos); if (q < bd) { bd = q; b = s; } } return b; }
  open(d: ActDef) { return !d.unlocked || d.unlocked(this.g); }
  info(): ActivityInfo[] { return [...this.defs.filter(d => this.places(d).length).map(d => ({ id: d.id, kind: d.kind, title: d.title, desc: d.desc, pos: this.nearest(d)!.pos, icon: d.icon, unlocked: this.open(d), best: d.best?.(this.g), done: Math.min(d.total, d.done(this.g)), total: d.total })), ...this.g.taxi.info(), ...this.g.delivery.info(), ...this.kites.info(), ...this.press.info()]; }
  /** 0..1 of everything there is to finish */ share() { const L = this.info(); if (!L.length) return 0; let s = 0; for (const a of L) s += Math.min(1, a.done / Math.max(1, a.total)); return s / L.length; }
  record(id: string, v: number, higher = true): boolean { const o = this.best[id]; if (o !== undefined && (higher ? v <= o : v >= o)) return false; this.best[id] = v; return true; }
  /** Launch from a playbill. Street prompts keep their own time and approach. */
  blocked(d: ActDef): L | null {
    const g = this.g;
    if (this.active || g.story.active) return T('Ya estás en una historia.', 'A story is already underway.');
    if (g.online?.racing) return T('Primero termina el reto de la sala.', 'Finish the room challenge first.');
    if (!g.free || g.travel?.busy) return T('Espera a que termine la escena.', 'Wait for the scene to finish.');
    if ((g.ctx.police?.level ?? 0) > 0 && !g.testing) return T('Primero pierde a la policía.', 'Lose the police first.');
    if (!this.open(d) || d.off?.(g)) return d.id === 'deuda_amanecer'
      ? T('Juega El Notario con este personaje.', 'Play The Notary with this character.')
      : T('Completa el capítulo anterior.', 'Finish the previous chapter.');
    if (d.who && d.who !== g.who && !g.flags.duo && !(g.ctx.player as any)?.leads?.unlocked)
      return T('Desbloquea al otro personaje o entra al modo libre.', 'Unlock the other character or enter free roam.');
    if (!this.places(d).length) return T('Este lugar aún no está disponible.', 'This location isn’t available yet.');
    return null;
  }
  async visit(id: string): Promise<boolean> {
    const d = this.def(id), g = this.g;
    if (!d) return false;
    const blocked = this.blocked(d);
    if (blocked) { g.hud.toast(blocked); return false; }
    const spot = this.nearest(d);
    if (!spot) return false;
    if (d.hours && !g.clock.within(...d.hours)) {
      if (!await g.passTime(d.hours[0] + .08) || this.blocked(d)) return false;
    }
    return this.start(id, spot, true);
  }
  async start(id: string, at?: Spot, travel = false): Promise<boolean> {
    const g = this.g, d = this.def(id); if (!d || this.active || g.story.active || !g.started || g.cine.active || g.online?.racing) return false; const spot = at ?? this.nearest(d); if (!spot) return false; if (!this.open(d)) return false; if ((g.ctx.police?.level ?? 0) > 0 && !g.testing) { g.hud.toast(T('Primero que se vaya la policía.', 'Not until the police leave.'), { kind: 'bad' }); return false; }
    if (d.who) { if (!await g.guise.ask(d.who) || this.active || g.story.active || !g.started || g.cine.active || g.online?.racing) return false; await g.guise.lend(d.who, true); if (this.active || g.story.active || !g.started) return false; }
    if (d.who && g.who !== d.who) { if (!g.flags.duo && !(g.ctx.player as any)?.leads?.unlocked) { g.hud.toast(T('Primero desbloquea a Teo en la historia o entra al modo libre.', 'Unlock Teo in the story or play in free roam.')); return false; } await g.asLead(d.who, spot.pos, spot.yaw, !travel); if (this.active || g.story.active || g.who !== d.who || !g.started || g.online?.racing) return false; } if (d.hours && !g.clock.within(d.hours[0], d.hours[1])) { g.hud.toast(d.closed ?? T(`Solo de ${g.clock.hhmm(d.hours[0])} a ${g.clock.hhmm(d.hours[1])}.`, `Only from ${g.clock.hhmm(d.hours[0])} to ${g.clock.hhmm(d.hours[1])}.`), { kind: 'info' }); return false; }
    g.live.interrupt(); this.clear(); g.taxi.pause(); g.delivery.pause(); const flow = new Flow('act ' + id, null); g.flows.add(flow); const scr = new Scr(g, 'act:' + id, flow); this.active = { id, def: { ...d, exclusive: d.exclusive !== false }, flow, scr, at: spot }; if (d.exclusive !== false) g.live.quiet(true); g.ctx.events.emit('activity', { id, on: true }); let ok = false;
    try { await flow.race(async f => {
      const stage = scr.on(f);
      if (travel && (d3(g.pos, spot.pos) > 2 || g.ctx.player?.vehicle || g.ctx.player?.inside)) {
        await stage.place(spot.pos, spot.yaw);
        if (!f.alive) return;
      }
      await d.run(stage, spot);
    }, f => f.until(() => g.downReason || scr.st.failed, 'watch').then(() => { throw new Fail(scr.st.failed ?? g.downReason ?? T('Se acabó.', 'It is over.')); })); ok = true; this.times[id] = (this.times[id] ?? 0) + 1; } catch (e) { if (e instanceof Fail) { if (!g.downReason) g.hud.toast(e.reason, { kind: 'bad' }); } else if (!isCancel(e)) { console.error('[activity]', id, e); g.errors.push(`${id}: ${(e as any)?.message ?? e}`); g.hud.toast(T('Se enredó la pita. Prueba otra vez.', 'The string got tangled. Try again.'), { kind: 'bad' }); } }
    finally { flow.end('activity over'); g.flows.delete(flow); scr.cleanup(true); g.setGoal(null); g.hud.timer(null); g.hud.bar(null); g.hud.race(null); g.hud.mini(null); const x = this.active; this.active = null; if (x?.def.exclusive) g.live.quiet(false); g.holdOutFree(); g.ctx.events.emit('activity', { id, on: false, ok }); this.t = 1; } return ok;
  }
  stop() { const a = this.active; if (a) a.flow.end('stopped'); }
  private clear() { for (const o of this.offers.values()) { o.off(); o.mark?.remove(); } this.offers.clear(); }
  update(dt: number) {
    this.cats.update(dt); this.kites.update(dt); this.press.update(dt); this.bus.update(dt); this.discover.update(dt); if ((this.t -= dt) > 0) return; this.t = .5; const g = this.g; fitness(g); if (!g.free) { if (this.offers.size) this.clear(); return; } const seen = new Set<string>();
    for (const d of this.defs) { if (!this.open(d) || d.off?.(g)) continue; for (const s of this.places(d)) { const kite = s.mark ?? d.mark, q = d3(s.pos, g.pos); if (q > (kite ? 110 : 45)) continue; const k = d.id + '#' + s.id; seen.add(k); if (this.offers.has(k)) continue; const c = g.ctx, i = c.ents.addInteraction({ pos: s.pos, radius: d.r ?? 1.9, label: d.label, key: 'use', priority: 1, enabled: () => g.free, action: () => { void this.start(d.id, s); } }); this.offers.set(k, { pos: s.pos, off: () => c.ents.removeInteraction(i), mark: (kite || q <= 45) ? g.marks.add({ pos: s.pos, r: 1.5, kind: 'start', icon: d.icon, label: d.title, blip: false }) : null }); } }
    for (const [k, o] of this.offers) if (!seen.has(k)) { o.off(); o.mark?.remove(); this.offers.delete(k); }
    this.crowd();
  }
  /** the people who run these things stand at their places while the player is near */
  private crowd() {
    const g = this.g, near = new Set<string>(); for (const d of this.defs) { const h = d.host; if (!h || !this.open(d) || d.hours && !g.clock.within(d.hours[0], d.hours[1])) continue; const s = this.nearest(d); if (!s) continue; const q = d3(s.pos, g.pos), have = this.hosts.get(h.id); if (q > (have ? 95 : 70)) continue; near.add(h.id); if (have) { if (have.b.alive) continue; have.prop?.remove(); this.hosts.delete(h.id); } if (this.active || g.cast.find(h.id)) continue; const y = s.yaw + (h.turn ?? 0), p = h.at ? ahead(s.pos, s.yaw, h.at[0], h.at[1]) : s.pos; if (q < 30 && g.inView(p, 40) && !g.testing) continue; const b = g.cast.spawn(h.id, [p[0], floorAt(g.ctx, p[0], p[2], s.pos[1] + .5), p[2]], y); if (h.sit) b.sit(b.pos, y, h.clip, h.sit); else if (h.clip) b.a.play({ clip: h.clip, loop: true, fade: .3 }); this.hosts.set(h.id, { b, prop: h.prop?.(g, b) ?? null, id: h.id }); }
    for (const [id, h] of this.hosts) if (!near.has(id) && !(this.active && [...this.active.scr.people.values()].includes(h.b))) { h.prop?.remove(); this.hosts.delete(id); g.cast.dismiss(h.b); }
  }
  /** the person at the place, if there is one (scripts take them over) */ host(id: string): Body | null { const h = this.hosts.get(id); return h?.b.alive ? h.b : null; } private away() { for (const h of this.hosts.values()) { h.prop?.remove(); this.g.cast.drop(h.b); } this.hosts.clear(); }
  fixed(dt: number) { this.bus.fixed(dt); }
  save() { return { best: this.best, times: this.times, data: this.data, cats: this.cats.save(), kites: this.kites.save(), press: this.press.save() }; }
  load(d: any) { this.reset(); if (!d) return; this.best = d.best ?? {}; this.times = d.times ?? {}; this.data = d.data ?? {}; this.cats.load(d.cats); this.kites.load(d.kites); this.press.load(d.press); }
}
