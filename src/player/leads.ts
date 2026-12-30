// Maca and Teo: who they are, what each of them owns, and the change from one to the other over the roofs of the city.
import { MAX_ENERGY } from '../game/live/sabor/food';
import { LAYER, type Actor, type V3Like } from '../core/types';
import { clamp } from '../core/math';
import type { Player } from './player';
import { ownLabel, type Own } from './identity';
import { OWN_ORIGINS } from './own';
export type Who = 'maca' | 'teo';
export interface Move { walk: number; brisk: number; jog: number; sprint: number; /** seconds of sprint */ stamina: number; /** jumps, climbs, falls */ agility: number }
export interface LeadSpec { who: Who; name: string; sex: 'm' | 'f'; seed: number; move: Move; skill: 'focus' | 'agile'; home: { x: number; z: number; yaw: number }; outfit: string }
export const SPEC: Record<Who, LeadSpec> = {
  maca: { who: 'maca', name: 'Maca Huamán', sex: 'f', seed: 4101, move: { walk: 1.36, brisk: 1.9, jog: 3, sprint: 6, stamina: 14, agility: 1 }, skill: 'focus', home: { x: -18, z: 32, yaw: .35 }, outfit: 'casual' },
  teo: { who: 'teo', name: 'Teo Zárate', sex: 'm', seed: 4102, move: { walk: 1.42, brisk: 2, jog: 3.15, sprint: 6.45, stamina: 18, agility: 1.12 }, skill: 'agile', home: { x: -912, z: 488, yaw: -.9 }, outfit: 'casual' },
};
export interface LeadState { pos: number[]; yaw: number; hp: number; armor: number; outfit: string; inventory: any; loadout: any; stamina: number; energy?: number; car: any; seen: boolean; /** the place comes from a saved game and has not been checked against the city yet */ saved?: boolean }
export class Leads {
  maca: LeadState = this.fresh('maca'); teo: LeadState = this.fresh('teo'); /** body of the lead who is not being played */ other: Actor | null = null; private otherWho: Who | null = null; busy = false; private spawning: object | null = null; private t = 0; unlocked = true;
  private loading = false;
  private generation = 0;
  private interrupt: (() => void) | null = null;
  constructor(private P: Player) { }
  private fresh(w: Who): LeadState { const h = SPEC[w].home; return { pos: [h.x, NaN, h.z], yaw: h.yaw, hp: 100, armor: 0, outfit: SPEC[w].outfit, inventory: { items: w === 'maca' ? { agua: 1, botiquin: 1 } : { agua: 2, butifarra: 1 } }, loadout: null, stamina: 1, car: null, seen: false }; }
  /** an own character moves on the values of the lead whose place it takes; name and talent are its own */
  spec(w: Who): LeadSpec {
    const o = this.P.wardrobe?.identity?.as(w); if (!o) return SPEC[w]; const c = this.guised; if (c?.o === o) return c.s;
    const skill = OWN_ORIGINS[o.origin].skill, s: LeadSpec = { ...SPEC[w], name: ownLabel(o), skill, move: { ...SPEC[w].move, agility: skill === 'agile' ? SPEC.teo.move.agility : SPEC.maca.move.agility } }; this.guised = { o, s }; return s;
  }
  private guised: { o: Own; s: LeadSpec } | null = null;
  async init() { const P = this.P, q = P.ctx.params.get('who'); if (q === 'teo') P.who = 'teo'; P.wardrobe.current = this[P.who].outfit; P.inventory.load(this[P.who].inventory); }
  /** write the live values of the active lead into the record */
  store(keepActor = false) {
    const P = this.P, s = this[P.who];
    s.pos = [...P.pos]; s.saved = false;
    // A freshly streamed landmark may have its cabin on a different floor.
    for (const lift of P.ctx.world?.lifts ?? []) {
      const landing = lift.safeLanding(P.pos);
      if (!landing) continue;
      s.pos = landing;
      // A short switch keeps this actor alive, and switching back reads
      // its current position ahead of the record. Leave both at the stop.
      if (keepActor) for (let i = 0; i < 3; i++) P.ent.pos[i] = landing[i];
      break;
    }
    s.yaw = P.yaw; s.hp = P.ent.hp; s.armor = P.ent.armor; s.outfit = P.wardrobe.current; s.inventory = P.inventory.save(); s.stamina = P.stamina; s.energy = P.energy; s.seen = true; const v = P.vehicle; if (v) s.car = { id: v.spec?.id, pos: [...v.pos], yaw: v.yaw ?? 0, paint: (v as any).paint ? [...(v as any).paint] : undefined, plate: (v as any).plate }; const C: any = P.ctx.combat; if (C?.loadout) try { s.loadout = JSON.parse(JSON.stringify(C.loadout(P.ent))); } catch { s.loadout = null; } }
  private discardOther() {
    const a = this.other;
    this.other = this.otherWho = null;
    if (a && !a.removed && a !== this.P.ent) this.P.removeBody(a);
  }
  /** the own character and a lead changed places: a body standing around as somebody else has to go */
  recast() {
    this.spawning = null;
    const a: any = this.other, w = this.otherWho, m = w && this.P.wardrobe.request(w).model;
    if (a && m && a.av?.name !== m) this.discardOther();
  }
  /** Cancel work begun in the previous world, even if body assets are still streaming. */
  cancelPending() {
    this.generation++;
    this.interrupt?.();
    this.spawning = null;
    this.loading = false;
    this.discardOther();
    this.t = 0;
  }
  /** a free place to stand near the player, on the same ground and with nothing in between; first to the sides, then behind */
  private beside(): number[] | null {
    const P = this.P, [x, , z] = P.pos, y = P.floorAt(x, P.pos[1] + .3, z);
    for (const r of [2.2, 1.6, 3]) for (const a of [1.4, -1.4, 2, -2, 2.7, -2.7, .8, -.8]) {
      const w = P.yaw + a, dx = Math.sin(w), dz = Math.cos(w), q = [x + dx * r, y, z + dz * r]; q[1] = P.floorAt(q[0], y + .3, q[2], 1.2);
      if (Math.abs(q[1] - y) < .35 && P.fits?.(q[0], q[1] + .02, q[2]) !== false && !P.ctx.physics?.raycast?.([x, y + 1, z], [dx, 0, dz], r, LAYER.world | LAYER.vehicle | LAYER.glass)) return q;
    }
    return null;
  }
  private scripted(who: Who): Actor | undefined {
    return (this.P.ctx.game as any)?.cast?.find?.(who)?.a;
  }
  /** the other one goes on living: a body near the place where we left them */
  frame(dt: number) {
    const P = this.P;
    if ((this.t -= dt) > 0) return;
    this.t = .5;
    if (!P.ctx.actors || this.spawning || this.busy || this.loading || (P.ctx.game as any)?.loading) return;
    const w: Who = P.who === 'maca' ? 'teo' : 'maca', s = this[w];
    if (!s.seen && !(P.ctx.game as any)?.started) return;
    // Somebody of the player's own begins where Maca and Teo begin: whoever was never played does not stand in the same place.
    if (!s.seen && P.wardrobe?.identity?.own) return;
    // A mission may have moved the companion far from the last saved
    // position, or supplied its own actor while this one was streaming.
    const cast = this.scripted(w);
    if (cast) {
      if (this.other && this.other !== cast) this.discardOther();
      return;
    }
    const d = Math.hypot(s.pos[0] - P.pos[0], s.pos[2] - P.pos[2]);
    if (this.other && (d > 190 || this.otherWho !== w || this.other.removed)) this.discardOther();
    if (!this.other && d < 150) {
      // The roof or wall of the saved place may be gone or new: look at it from near by, before a body stands there.
      if (s.saved) {
        if (d > 40 || (P.ctx.buildings as any)?.ready?.(s.pos, 1) === false) return;
        if (P.under(s.pos) || !P.ctx.interiors?.at?.([s.pos[0], s.pos[1] + 1, s.pos[2]])) s.pos = P.landing(s.pos);
        s.saved = false;
      }
      if (!Number.isFinite(s.pos[1])) s.pos[1] = P.floorAt(s.pos[0], 1e4, s.pos[2]);
      // A free roam with Teo begins on the spot that is Maca's: nobody stands inside the player.
      if (Math.hypot(s.pos[0] - P.pos[0], s.pos[2] - P.pos[2]) < 1 && Math.abs(s.pos[1] - P.pos[1]) < 1.8) {
        const side = P.vehicle ? null : this.beside();
        if (!side) return;
        s.pos = side; s.yaw = Math.atan2(P.pos[0] - side[0], P.pos[2] - side[2]);
      }
      const token = this.spawning = {}, mark = s.pos;
      void P.makeBody(w, mark, s.yaw).then(a => {
        if (this.spawning !== token || this.busy || w === P.who || this.other || mark !== s.pos || this.scripted(w)) {
          P.removeBody(a);
          return;
        }
        const e: any = a;
        e.kind = 'ped'; e.lead = w; e.name = this.spec(w).name; e.brain = 'lead'; e.faction = 'player';
        this.other = a; this.otherWho = w;
        a.gait.speed = 0;
        P.ctx.events.emit('leadPresent', { who: w, actor: a });
      }, () => {}).finally(() => { if (this.spawning === token) this.spawning = null; });
    }
    if (this.other && (this.other as any).brain === 'lead') {
      this.other.lookAt = d < 9 ? [P.ent.pos[0], P.ent.pos[1] + 1.55, P.ent.pos[2]] : null;
    }
  }
  async switchTo(who: Who, o: { fast?: boolean } = {}): Promise<void> {
    const P = this.P, c = P.ctx;
    if (who === P.who || this.busy || this.loading || P.vitals.dead) return;
    this.spawning = null;
    this.busy = true;
    P.lock('switch');
    P.intent.cancel();
    let seq: ReturnType<Player['cam']['aerial']> | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let unblock!: () => void;
    const stopped = new Promise<void>(resolve => { unblock = resolve; });
    const finish = () => {
      if (this.interrupt !== finish) return;
      this.interrupt = null;
      clearTimeout(timer);
      unblock();
      seq?.cancel();
      (c.world as any)?.focus?.(null);
      if (P.state === P.hold) P.go(P.foot, { speed: 0 });
      this.busy = false;
      P.unlock('switch');
    };
    this.interrupt = finish;
    try {
      const from = P.pos.slice(), away = this[who];
      const other = this.other && this.otherWho === who && !this.other.removed ? this.other : null;
      if (other) { away.pos = [...other.pos]; away.yaw = other.yaw ?? away.yaw; }
      if (!Number.isFinite(away.pos[1])) away.pos[1] = c.world?.groundY?.(away.pos[0], away.pos[2]) ?? 0;
      const to = away.pos.slice(), keep = Math.hypot(to[0] - from[0], to[2] - from[2]) < 150;
      // The story already cuts or fades for an instant switch. Waiting for a
      // drone flight under that fade held the screen black for several seconds.
      if (!o.fast && !P.cam.free.active) seq = P.cam.aerial(from, to, away.yaw);
      (c.world as any)?.focus?.(to);
      if (seq) await Promise.race([seq.top, stopped]);
      if (this.interrupt !== finish) return;
      const mine = other && !other.removed ? other : await Promise.race([
        P.makeBody(who, to, away.yaw).then(a => {
          if (this.interrupt === finish) return a;
          P.removeBody(a);
          return null;
        }),
        stopped.then(() => null)
      ]);
      if (!mine) return;
      if (this.interrupt !== finish) {
        if (mine !== other) P.removeBody(mine);
        return;
      }
      this.store(keep);
      const old = P.who, leave = P.ent;
      if (P.state === P.ride) P.ride.drop();
      P.go(P.hold);
      P.who = who;
      this.other = this.otherWho = null;
      if (P.char) c.ents.bind(P.char.body, null);
      if (keep && !(leave as any).stub) {
        const L: any = leave;
        L.kind = 'ped'; L.brain = 'lead'; L.lead = old;
        L.body = undefined; L.lookAt = L.aimAt = L.ikL = L.ikR = null;
        L.gait.speed = L.gait.strafe = 0;
        delete L.damage;
        this.other = leave;
        this.otherWho = old;
      } else P.removeBody(leave);
      mine.hp = away.hp; mine.armor = away.armor;
      P.adopt(mine);
      P.wardrobe.current = away.outfit;
      P.inventory.load(away.inventory);
      P.stamina = away.stamina;
      P.energy = away.energy ?? 0;
      P.warp(to, away.yaw);
      P.makeChar();
      const C: any = c.combat;
      if (away.loadout && C?.setLoadout) C.setLoadout(P.ent, away.loadout);
      c.events.emit('playerSwitch', { who });
      await Promise.race([
        Promise.all([c.world?.whenReady?.(to, 40), c.buildings?.whenReady?.(to, 60)]),
        new Promise<void>(resolve => { timer = setTimeout(resolve, 14000); }),
        stopped
      ]);
      if (this.interrupt !== finish || P.ent !== mine) return;
      const room = c.interiors?.at?.(to);
      if (away.saved && room) {
        clearTimeout(timer);
        await Promise.race([
          c.interiors!.ensure(room.bldg, [room.level]).catch(() => {}),
          new Promise<void>(resolve => { timer = setTimeout(resolve, 8000); }),
          stopped
        ]);
        if (this.interrupt !== finish || P.ent !== mine) return;
      }
      if (room) c.interiors!.prepareLanding?.(to);
      if (away.saved) {
        const stand = P.landing(to);
        for (let i = 0; i < 3; i++) to[i] = stand[i];
        away.saved = false;
      } else {
        const y = P.floorAt(to[0], to[1] + 1.5, to[2]);
        if (Math.abs(y - to[1]) < 60) to[1] = y;
      }
      P.warp(to, away.yaw);
      away.seen = true;
      P.cam.yaw = away.yaw;
      P.cam.pitch = -.1;
      P.cam.snap();
      if (seq) { seq.dive(to); await Promise.race([seq.done, stopped]); }
    } finally { finish(); }
  }
  /** story: put a lead somewhere without switching */
  place(who: Who, p: V3Like, yaw = 0) { const s = this[who]; s.pos = [p[0], p[1], p[2]]; s.saved = false; s.yaw = yaw; s.seen = true; if (this.other && this.otherWho === who) this.discardOther(); if (who === this.P.who) void this.P.teleport(p, yaw); }
  save() {
    this.store();
    return structuredClone({ maca: this.maca, teo: this.teo });
  }
  private restore(who: Who, raw: any): LeadState {
    const home = this.fresh(who);
    if (!raw) return home;
    const r: LeadState = { ...home, ...structuredClone(raw), saved: true };
    const q = r.pos;
    if (!Number.isFinite(q?.[0]) || !Number.isFinite(q?.[2])) r.pos = home.pos;
    // JSON represents an unknown elevation (NaN) as null. It must be
    // resolved from the local terrain before spawning, never as sea level.
    else r.pos = [q[0], Number.isFinite(q[1]) ? q[1] : NaN, q[2]];
    if (!Number.isFinite(r.yaw)) r.yaw = home.yaw;
    return r;
  }
  async load(s: any): Promise<boolean> {
    this.cancelPending();
    this.loading = true;
    const token = this.generation, valid = () => this.generation === token;
    const P = this.P, who: Who = P.wardrobe.identity?.enter ?? (s?.who === 'teo' ? 'teo' : 'maca');
    try {
      this.maca = this.restore('maca', s?.leads?.maca);
      this.teo = this.restore('teo', s?.leads?.teo);
      const r = this[who];
      P.who = who;
      P.wardrobe.current = r.outfit;
      P.inventory.load(r.inventory);
      await P.rebody(valid);
      if (!valid()) return false;
      P.ent.hp = clamp(r.hp || 100, 1, 100);
      P.ent.armor = r.armor ?? 0;
      P.stamina = clamp(s?.stamina ?? r.stamina ?? 1, 0, 1);
      P.energy = clamp(+(r.energy ?? 0) || 0, 0, MAX_ENERGY);
      const C: any = P.ctx.combat;
      if (r.loadout && C?.setLoadout) C.setLoadout(P.ent, r.loadout);
      P.makeChar();
      await P.aside.expect(r.pos);
      if (!valid()) return false;
      if (!Number.isFinite(r.pos[1])) r.pos[1] = P.ctx.world?.groundY?.(r.pos[0], r.pos[2]) ?? P.floorAt(r.pos[0], 1e4, r.pos[2]);
      await P.teleport(r.pos, r.yaw, { valid, saved: true });
      if (valid()) r.saved = false;
      if (valid()) await P.escapeShaft(valid);
      if (valid()) await P.vitals.leaveWard(valid);
      return valid();
    } finally {
      if (valid()) this.loading = false;
    }
  }
}
