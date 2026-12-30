// Contact events after every step: callbacks, ctx.events 'contact', generic damage routing, impact sound and dust, scrapes, triggers, splashes.
import type { Contact, Entity } from '../core/types';
import { LAYER, PS } from '../core/types';
import type { Phys } from './service';
import { HARD } from './shapes';

export interface ContactX extends Contact { /** a static thing gave way in this contact; `broken` = its body */ broke?: boolean; broken?: number; /** tangential speed m/s */ slide: number; /** masses in kg (Infinity = static or kinematic, characters have their weight) */ ma: number; mb: number }
export interface Scrape { a: number; b: number; ea: Entity | null; eb: Entity | null; sa: number; sb: number; point: number[]; normal: number[]; /** sliding velocity of a over b */ vel: number[]; speed: number; /** N */ force: number }
type Cb = { f: (c: ContactX) => void; min: number };
const W = 20, CAP = 320, S = { SENSOR: 1, BROKE: 2, AGAIN: 4, CCD: 8, TRIGGER: 16, A: 64, B: 128 };
const PEOPLE = new Set(['ped', 'player', 'animal']);

export class Contacts {
  private cbs = new Set<Cb>(); private scr = new Set<(s: Scrape) => void>(); private trg = new Map<number, Set<(o: number, e: Entity | null) => void>>(); private buf = 0; private ask: ((c: ContactX) => number) | null = null; private askMin = 600; private f = new Float32Array(CAP * W); private u = new Uint32Array(this.f.buffer);
  /** entity → last time and strongest amount, so that one crash hurts once */ private hurtAt = new WeakMap<Entity, { t: number; a: number }>(); private quiet = new Float64Array(24576); private now = 0;
  /** contacts seen in the last step */ last = 0; /** switch parts off (tests, cut-scenes) */ damage = true; effects = true;
  /** ctx.events 'contact' is emitted from this impulse on (N·s), at most 24 per step */ eventMin = 40;
  constructor(private P: Phys) { }
  init() { const n = this.P.n; this.buf = n.malloc(CAP * W * 4) >> 2; this.P.J.garuaAsk = (i: number) => { if (!this.ask) return 1e30; try { n.event_peek(i, this.buf * 4); const F = this.P.hv(), U = this.P.U; return this.ask(this.make(F, U, this.buf)) ?? 1e30; } catch (e) { console.error('[physics] breaker', e); return 1e30; } }; this.cfg(); }
  on(f: (c: ContactX) => void, min: number) { const r = { f, min }; this.cbs.add(r); return () => { this.cbs.delete(r); }; }
  onScrape(f: (s: Scrape) => void) { this.scr.add(f); return () => { this.scr.delete(f); }; }
  onTrigger(id: number, f: (o: number, e: Entity | null) => void) { let s = this.trg.get(id); if (!s) this.trg.set(id, s = new Set()); s.add(f); return () => { s!.delete(f); if (!s!.size) this.trg.delete(id); }; }
  setBreaker(f: ((c: ContactX) => number) | null, min: number) { this.ask = f; this.askMin = min; if (this.P.n) this.cfg(); }
  private cfg() { this.P.n.events_cfg(.2, this.ask ? 1 : 0, this.askMin); }

  private make(F: Float32Array, U: Uint32Array, o: number): ContactX {
    const P = this.P, a = U[o], b = U[o + 1], fl = U[o + 15], s = U[o + 4], ents = P.ctx.ents; const st = (id: number, m: number) => { const t = P.n.state(id) >> 1 & 3; return t === 2 || P.layerOf(id) === LAYER.character ? m : Infinity; };
    const c: ContactX = { a, b, ea: ents.ofBody(a), eb: ents.ofBody(b), point: [F[o + 5], F[o + 6], F[o + 7]], normal: [F[o + 8], F[o + 9], F[o + 10]], impulse: F[o + 11], speed: F[o + 12], sa: s & 255, sb: s >> 8 & 255, subA: P.subOf(a, U[o + 2]), subB: P.subOf(b, U[o + 3]), slide: F[o + 13], ma: st(a, F[o + 14]), mb: st(b, F[o + 16]) };
    if (fl & S.BROKE) { c.broke = true; c.broken = fl & S.A ? a : b; } return c;
  }

  flush(nEv: number, nScr: number, dt: number) {
    this.now += dt; this.last = nEv; const P = this.P, n = P.n, ctx = P.ctx; if (nEv) {
      const cnt = n.events(this.buf * 4, CAP); const H = P.hv(); this.f.set(H.subarray(this.buf, this.buf + cnt * W)); const F = this.f, U = this.u; let sent = 0, snd = 0, dst = 0; const cam = ctx.view?.pos;
      for (let i = 0; i < cnt; i++) {
        const o = i * W, a = U[o], b = U[o + 1], fl = U[o + 15]; if (!P.has(a) && !P.has(b)) continue;
        if (fl & S.TRIGGER) { if (this.trg.size) { this.entered(a, b); this.entered(b, a); } continue; }
        const j = F[o + 11], vn = F[o + 12], la = U[o + 18] & 0xffff, lb = U[o + 18] >>> 16; let c: ContactX | null = null;
        for (const r of this.cbs) if (j >= r.min || fl & S.BROKE) { c ??= this.make(F, U, o); try { r.f(c); } catch (e) { console.error('[physics] contact callback', e); } }
        if ((j >= this.eventMin || fl & S.BROKE) && sent < 24) { sent++; ctx.events.emit('contact', c ??= this.make(F, U, o)); }
        if (this.damage && (vn > 1.6 || fl & S.BROKE)) { const ea = ctx.ents.ofBody(a), eb = ctx.ents.ofBody(b); if (ea?.damage || eb?.damage) this.route(c ?? this.make(F, U, o), ea, eb, la, lb); }
        if (!this.effects || fl & S.SENSOR) continue;
        // sound and dust of ordinary things; vehicles and people make their own
        const E = .5 * j * vn; if (E < .02 || (la | lb) & LAYER.character || ((la | lb) & LAYER.vehicle && ctx.vehicles)) continue; const x = F[o + 5], y = F[o + 6], z = F[o + 7], d2 = cam ? (x - cam[0]) ** 2 + (y - cam[1]) ** 2 + (z - cam[2]) ** 2 : 0; if (d2 > 14400 || E < d2 * .00025) continue;
        const da = la !== LAYER.world && la !== LAYER.glass, k = (da ? a : b) & 0x7fffff; if (this.now - this.quiet[k] < (E > 60 ? .05 : .11)) continue; this.quiet[k] = this.now; const s = U[o + 4], sa = s & 255, sb = s >> 8 & 255, own = da ? sa : sb, oth = da ? sb : sa;
        if (snd < 6 && ctx.audio) { snd++; ctx.audio.impact(own || oth, [x, y, z], E, oth || own); } if (dst < 6 && E > 4 && ctx.fx) { dst++; const g = da ? -1 : 1; ctx.fx.impact(oth || own, [x, y, z], [F[o + 8] * g, F[o + 9] * g, F[o + 10] * g], E, { by: own, physics: true }); }
      }
    }
    if (nScr) this.scrapes(nScr);
  }

  private entered(sensor: number, id: number) { const l = this.trg.get(sensor); if (l) for (const f of [...l]) try { f(id, this.P.ctx.ents.ofBody(id)); } catch (e) { console.error('[physics] trigger callback', e); } }

  // Resolving an overlap can move a walking character's collision capsule
  // tens of metres per second for one frame. The person and a stopped car
  // have no such momentum. Measure actual motion before treating it as a hit.
  private walkingIntoStoppedVehicle(e: Entity, o: Entity, c: ContactX, other: number, side: number) {
    if ((e.kind !== 'player' && e.kind !== 'ped') || e.ragdoll || e.seat || !e.vel || !o.vel) return false;
    if (e.kind === 'player' && this.P.ctx.player?.mode !== 'foot') return false;
    if (Math.abs(e.vel[1]) > 3 || Math.hypot(e.vel[0], e.vel[2]) > 8) return false;
    if (Math.abs(o.speed ?? 0) > .5 || Math.hypot(o.vel[0], o.vel[1], o.vel[2]) > .5) return false;
    // A vehicle can turn into somebody even when its centre is at rest.
    // Ignore motion away from them because the solver may already have
    // pushed the car away while resolving the overlap.
    const v = this.P.velAt(other, c.point, this.contactVelocity), n = c.normal;
    return -side * (v[0] * n[0] + v[1] * n[1] + v[2] * n[2]) < .5;
  }
  private contactVelocity = [0, 0, 0];

  /** Furniture that has only just turned solid around somebody presses them out. That is a push, not a blow. */
  private pressedOut(e: Entity, o: any) {
    return o?.kind === 'prop' && this.P.ctx.time.now - (o.solidAt ?? -9) < 1.5 && !!e.vel && Math.hypot(e.vel[0], e.vel[1], e.vel[2]) < 8;
  }

  /** who gets hurt: people hit by cars or flying things, limp bodies that hit something, props that are rammed or fall */
  private route(c: ContactX, ea: Entity | null, eb: Entity | null, la: number, lb: number) {
    if (ea && ea === eb) return; if (ea?.damage && !ea.removed) this.hurt(ea, eb, c, c.ma, c.mb, 1, la, lb, c.b, c.sa, c.sb); if (eb?.damage && !eb.removed) this.hurt(eb, ea, c, c.mb, c.ma, -1, lb, la, c.a, c.sb, c.sa);
  }
  private hurt(e: Entity, o: Entity | null, c: ContactX, me: number, mo: number, side: number, le: number, lo: number, other: number, _se: number, so: number) {
    const v = c.speed, person = PEOPLE.has(e.kind); let amount = 0, type: 'impact' | 'fall' = 'impact';
    if (person) {
      if (le === LAYER.character && lo === LAYER.vehicle && o?.kind === 'vehicle' &&
          this.walkingIntoStoppedVehicle(e, o, c, other, side)) return;
      // Just loaded, and not standing free yet (player/aside.ts).
      if (le === LAYER.character && lo === LAYER.vehicle && e.kind === 'player' && (this.P.ctx.player as any)?.aside?.settling) return;
      if (le === LAYER.character && this.pressedOut(e, o)) return;
      if (e.alive === false && !(le & LAYER.ragdoll)) return; const w = Math.max(5, (e as any).mass ?? (e.kind === 'animal' ? 12 : 75));
      if (le & LAYER.ragdoll && (lo & (LAYER.world | LAYER.glass) || mo === Infinity)) { if (lo & LAYER.vehicle) amount = .5 * v * v; else { type = 'fall'; const soft = so === PS.water || so === PS.sand || so === PS.grass || so === PS.foliage ? .55 : 1; amount = v > 5.2 ? (v - 5.2) ** 2 * 1.9 * soft : 0; } }
      else if (lo & LAYER.character) return; else { const m = mo === Infinity ? 1e5 : mo, me2 = m * w / (m + w), E = .5 * me2 * v * v, heavy = Math.min(1, m / 60); const hard = HARD.has(so) ? 1 : .35; amount = v < 2 ? 0 : E / (8 + 62 * heavy) * hard * (75 / w) ** .5; if (lo & LAYER.debris && m < .15) amount *= .3; }
    } else if (e.kind === 'vehicle') return; // vehicles read the contacts themselves (dents need the point)
    else { const share = mo === Infinity ? 1 : mo / (mo + (me === Infinity ? 40 : me)); amount = 1.5 * v * v * Math.max(.02, share); if (c.broke && c.broken === (side > 0 ? c.a : c.b)) amount = Math.max(amount, 120); if (HARD.has(so) === false) amount *= .6; if (amount < 3) return; }
    if (amount < 1) return;
    const h = this.hurtAt.get(e);
    let a = amount;
    // Jolt can report the same bumper contact after 21 ticks. Include
    // the 350 ms boundary even after rounding in the accumulated clock.
    if (h && this.now - h.t <= .35 + 1e-6) {
      if (amount <= h.a) return;
      a = amount - h.a;
      h.a = amount;
    } else this.hurtAt.set(e, { t: this.now, a: amount });
    const mine = this.P.userOf(side > 0 ? c.a : c.b), bone = mine?.ragdoll ? mine.bone : undefined; const s = -side, owner = this.P.ownerOf(other), veh = o?.kind === 'vehicle'; const src = owner ?? (veh ? (o as any).driver ?? o : o);
    try { e.damage!({ amount: a, type, point: c.point, dir: [c.normal[0] * s, c.normal[1] * s, c.normal[2] * s], impulse: c.impulse, bone, source: src ?? null, weapon: veh ? 'vehicle' : type === 'fall' ? 'fall' : 'object' }); } catch (err) { console.error('[physics] damage of', e.kind, err); }
  }

  private scrapes(n: number) {
    const P = this.P, ctx = P.ctx; if (!this.scr.size && !(ctx.audio as any)?.scrape && !(ctx.fx as any)?.scrape) return; const c = P.n.scrapes(this.buf * 4), F = P.hv().slice(this.buf, this.buf + Math.min(c, n) * 16), U = new Uint32Array(F.buffer);
    for (let i = 0; i < c; i++) { const o = i * 16, force = F[o + 12]; if (force < 15) continue; const v = [F[o + 9], F[o + 10], F[o + 11]]; const s: Scrape = { a: U[o], b: U[o + 1], ea: ctx.ents.ofBody(U[o]), eb: ctx.ents.ofBody(U[o + 1]), sa: U[o + 2] & 255, sb: U[o + 2] >> 8 & 255, point: [F[o + 3], F[o + 4], F[o + 5]], normal: [F[o + 6], F[o + 7], F[o + 8]], vel: v, speed: Math.hypot(v[0], v[1], v[2]), force }; for (const f of this.scr) try { f(s); } catch (e) { console.error('[physics] scrape callback', e); } (ctx.audio as any)?.scrape?.(s); (ctx.fx as any)?.scrape?.(s); }
  }
  /** a body hit the water */
  splash(id: number, p: number[], speed: number, mass: number) { const ctx = this.P.ctx, E = .5 * Math.min(mass, 2000) * speed * speed; if (this.effects) { ctx.audio?.impact(PS.water, p, E); ctx.fx?.impact(PS.water, p, [0, 1, 0], E, { splash: true, mass, speed }); } ctx.events.emit('splash', { body: id, entity: ctx.ents.ofBody(id), pos: p, speed, mass }); }
}
