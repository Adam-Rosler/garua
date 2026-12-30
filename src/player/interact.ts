// One key does the sensible thing: finds the best thing to do here, shows it, runs it. Also benches, doors opening in front of us, whistling.
import type { Interaction, Vehicle } from '../core/types';
import { sat, wrapAngle } from '../core/math';
import type { Player } from './player';
interface Offer extends Interaction { progress?: number }
interface CarOffer extends Offer { v: Vehicle; noLook: true; passenger: boolean }
export class Interact {
  current: Offer | null = null; /** thing the eyes turn to */ focus: number[] | null = null; private scanT = 0; private bench: Offer | null = null; private car: CarOffer | null = null; private held = 0; private fired = false; private doorT = 0; private shown: Offer | null = null; private pending: CarOffer | null = null; private kindT = 0; hint: Offer | null = null; private benches: { pos: number[]; yaw: number; h: number; id: any }[] = [];
  constructor(private P: Player) { }
  frame(dt: number) {
    const P = this.P, c = P.ctx, I = P.intent; const foot = P.state === P.foot, driving = P.state === P.ride; this.kindT -= dt; if (P.locked || P.vitals.dead || !(foot || driving || P.state === P.swim || P.state === P.seat) || c.ui?.paused || P.ride.busy || driving && P.ride.phase !== 'drive') {
      this.offer(null); this.hint = this.pending = null; this.held = this.scanT = 0;
      if (P.ride.busy || driving) I.enterTap = false;
      return;
    }
    if (foot && (this.doorT -= dt) <= 0) { this.doorT = .08; this.doors(); } if ((this.scanT -= dt) <= 0 || I.enterTap || I.useTap) { this.scanT = .1; this.scan(foot, driving); }
    // press / hold on E
    const cur = this.current && this.current.key !== 'enter' && (!this.current.enabled || this.current.enabled()) ? this.current : null; if (I.useHeld > 0) { if (cur?.hold && !this.fired) { this.held += c.time.raw; cur.progress = sat(this.held / cur.hold); if (this.held >= cur.hold) { this.fired = true; this.run(cur); } } } else { this.held = 0; this.fired = false; if (cur) cur.progress = 0; }
    if (I.useTap && cur && !cur.hold) { I.useTap = false; this.run(cur); }
    // Keep the vehicle under the prompt at key-down. Walking past another
    // car during a press must not change which one gets entered on release.
    if (driving) this.pending = null;
    else {
      if (I.enterTap) {
        I.enterTap = false;
        I.hold();
        this.pending = null;
        if (this.hint && this.hint !== this.car) this.run(this.hint);
        else this.pending = this.car;
      }
      if (this.pending && (I.enterHeld > .42 || (I.enterHeld <= 0 && !c.input.held('enter')))) {
        const target = this.pending;
        this.pending = null;
        this.board(target.v, target.passenger || I.enterHeld > .42);
      }
    }
    if (I.take('whistle')) { c.events.emit('whistle', { pos: [...P.pos], who: P.ent }); c.audio?.play?.('whistle', { follow: P.ent }); P.play(['whistle', '$_g_attention'], { upper: true, fade: .2 }); } if (I.take('switch') && !P.leads.busy && P.leads.unlocked && !(c.game as any)?.mission && !P.leads.busy) void P.leads.switchTo(P.who === 'maca' ? 'teo' : 'maca');
  }
  private run(i: Offer) { const P = this.P; if (this.kindT > 0) return; this.kindT = .25; try { i.action(); } catch (e) { console.warn('[player] interaction failed', e); } P.ctx.events.emit('interact', { label: i.label, pos: typeof i.pos === 'function' ? i.pos() : i.pos }); this.scanT = 0; }
  private offer(i: Offer | null) { this.current = i; if (i !== this.shown) { this.shown = i; this.P.ctx.ui?.prompt?.(i); } if (!i) { this.focus = null; } else { const q = typeof i.pos === 'function' ? i.pos() : i.pos; this.focus = (i as any).noLook ? null : [q[0], q[1] + (i.key === 'enter' ? .4 : .9), q[2]]; } }
  private scan(foot: boolean, driving: boolean) {
    const P = this.P, E = P.ctx.ents, p = P.p; const yaw = Math.abs(wrapAngle(P.cam.yaw - P.y1)) < 1.4 ? P.y1 + wrapAngle(P.cam.yaw - P.y1) * .5 : P.y1; let use: Offer | null = this.best(E.interactions, p, yaw); if (use?.key === 'enter') { this.hint = use; } else this.hint = null; if (driving) { this.car = null; this.offer(use); return; } if (P.state === P.seat) { this.car = null; this.offer(use && use !== this.bench ? use : null); return; }
    if (foot && !use) use = this.findToppled() ?? this.findBench();
    const v = foot || P.state === P.swim ? P.ride.nearest() : null;
    if (v) {
      const taxi = P.ride.taxi(v), passenger = taxi && !P.aiming && this.taxiAvailable(v);
      const canRide = !taxi && v.driver && v.seats.some((r, i) => i > 0 && !r && v.spec?.seats?.[i]?.role !== 'stand');
      const label = passenger ? { es: 'Tomar el taxi', en: 'Take the taxi' }
        : v.type === 'bicycle' || v.type === 'moto' ? { es: 'Subir', en: 'Get on' }
        : v.type === 'boat' ? { es: 'Tomar el bote', en: 'Take the boat' }
        : canRide ? { es: 'Sacar al conductor · Mantén para subir', en: 'Pull driver out · Hold to ride' }
        : v.driver ? { es: 'Sacar al conductor', en: 'Pull the driver out' }
        : (v as any).locked && !P.ride.mine(v) ? { es: 'Forzar la puerta', en: 'Break in' }
        : { es: 'Subir al vehículo', en: 'Get in' };
      if (this.car?.v !== v || this.car.label.en !== label.en) {
        this.car = { pos: () => [v.pos[0], v.pos[1] + .6, v.pos[2]], radius: 5, key: 'enter', label,
          action: () => this.board(v, passenger), v, noLook: true, passenger };
      }
    } else this.car = null;
    this.offer(use ?? this.car);
    this.hint ??= this.car;
  }
  private taxiAvailable(v: Vehicle) {
    const P = this.P;
    return P.ctx.traffic?.taxis?.canBoard?.(v, P.ent) ?? (!!v.driver && !v.seats.slice(1).some(Boolean));
  }
  private board(v: Vehicle, passenger: boolean) {
    const P = this.P;
    if (v.removed || P.ride.gap(v, P.p) > 6 || Math.abs(v.pos[1] - P.p[1]) > 3) return;
    const taxi = passenger && P.ride.taxi(v), ride = taxi && this.taxiAvailable(v);
    if (taxi && v.driver && !ride) {
      P.ctx.ui?.toast?.('Este taxi está ocupado.', 'This taxi is occupied.');
      return;
    }
    // Holding F on an empty car should still leave the player able to drive.
    const seat = passenger && (v.driver || ride) ? P.ride.pick(v, true) : 0;
    if (seat < 0) { P.ctx.ui?.toast?.('No hay asientos libres.', 'No free passenger seats.'); return; }
    void P.ride.enter(v, seat);
  }
  /** same choice as ents.bestInteraction, but one broken entry does not take the keys away from everybody else */
  private best(L: Iterable<Interaction>, p: ArrayLike<number>, yaw: number): Offer | null {
    let b: Interaction | null = null, bs = 1e9; for (const i of L) { if (this.bad.has(i)) continue; try { if (i.enabled && !i.enabled()) continue; const q = typeof i.pos === 'function' ? i.pos() : i.pos, dx = (q[0] as number) - p[0], dz = (q[2] as number) - p[2], d = Math.hypot(dx, dz); if (!(d <= i.radius) || Math.abs((q[1] as number) - p[1]) > 2.2) continue; const f = d > .25 ? (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d : 1; if (f < -.2) continue; const s = d * (1.6 - f) - (i.priority ?? 0); if (s < bs) { bs = s; b = i; } } catch (e) { const n = (this.fails.get(i) ?? 0) + 1; this.fails.set(i, n); if (n === 1) console.warn('[player] interaction without a place', i.label?.en, e); if (n > 50) this.bad.add(i); } } return b as Offer | null;
  }
  private fails = new WeakMap<object, number>(); private bad = new WeakSet<object>();
  // ---- benches and chairs (world props, landmark data, room furniture)
  private heave: (Offer & { v: Vehicle }) | null = null;
  /** three wheels in the air: hands under it and up */
  private findToppled(): Offer | null {
    const P = this.P, v = P.ride.toppled(); if (!v) return this.heave = null; if (this.heave?.v === v) return this.heave;
    const o: Offer & { v: Vehicle } = { v, pos: () => [v.pos[0], v.pos[1] + .3, v.pos[2]], radius: 3.4, hold: .7, label: { es: 'Enderezar', en: 'Put it back on its wheels' }, action: () => { P.play(['lift_box', 'shove'], { fade: .12, speed: 1.2 } as any); if ((v as any).upright()) P.ctx.audio?.play?.('hit_metal', { pos: v.pos, gain: .5, pitch: .7 }); } };
    return this.heave = o;
  }
  private findBench(): Offer | null {
    const P = this.P, c = P.ctx, p = P.p; if (P.foot.sp > 2.4 || !P.grounded) return null; let best: { pos: number[]; yaw: number; h: number; id: any } | null = null, bd = 1.25; const see = (x: number, y: number, z: number, yaw: number, h: number, id: any) => { const d = Math.hypot(x - p[0], z - p[2]); if (d < bd && Math.abs(y - p[1]) < 1) { bd = d; best = { pos: [x, y, z], yaw, h, id }; } };
    for (const o of c.world?.propsNear?.(p, 2.2) ?? []) {
      const n = String(o.model ?? '');
      if (!/bench|banca|chair|silla|stool|seat/.test(n) || o.state === 'down' || o.state === 'gone') continue;
      const yaw = o.yaw ?? 0, co = Math.cos(yaw), si = Math.sin(yaw), scale = o.scale ?? 1;
      const place = (u: number, v: number, h: number, angle = 0) => {
        const x = o.pos[0] + (co * u + si * v) * scale, z = o.pos[2] + (co * v - si * u) * scale;
        if (!c.ents.near([x, o.pos[1], z], .4, 'ped').length) see(x, o.pos[1], z, yaw + angle, h * scale, o);
      };
      const seats = o.def?.seats;
      if (seats?.length) {
        for (const seat of seats) {
          const [u, h, v] = seat.pos;
          place(u, v, h, seat.yaw);
        }
      } else {
        const count = Math.max(1, Math.round((o.def?.size?.[0] ?? .6) / .62));
        for (let i = 0; i < count; i++) place((i - (count - 1) / 2) * .6, 0, o.def?.seatY ?? .45);
      }
    }
    const at = c.interiors?.at?.([p[0], p[1] + 1, p[2]]); if (at) { const L = (c.interiors as any).spots?.(at.bldg, at.level); if (Array.isArray(L)) for (const s of L) if (s.seatY && !s.taken) see(s.pos[0], s.pos[1], s.pos[2], s.yaw, s.seatY, s); }
    for (const s of this.benches) see(s.pos[0], s.pos[1], s.pos[2], s.yaw, s.h, s.id); if (!best) { this.bench = null; return null; } const b = best as { pos: number[]; yaw: number; h: number; id: any }; if (!this.bench || (this.bench as any).at?.[0] !== b.pos[0] || (this.bench as any).at?.[2] !== b.pos[2]) this.bench = { pos: [b.pos[0], b.pos[1] - .1, b.pos[2]], radius: 1.3, label: { es: 'Sentarse', en: 'Sit down' }, action: () => { void P.seat.sit({ pos: b.pos, yaw: b.yaw, h: b.h, body: b.id?.body }); }, at: b.pos, noLook: true } as any; return this.bench;
  }
  addSeat(pos: number[], yaw: number, h = .45) { const s = { pos, yaw, h, id: null }; this.benches.push(s); return { remove: () => { const i = this.benches.indexOf(s); if (i >= 0) this.benches.splice(i, 1); } }; }
  // ---- doors give way when we walk at them: hand on the leaf, a runner takes them with the shoulder
  private gateT = 0; private opened = new Map<any, number>();
  /** a door is asked once; again only when it did not move */
  private once(id: any, wait: number): boolean { const now = this.P.ctx.time.now, t = this.opened.get(id); if (t !== undefined && now - t < wait && now >= t) return false; if (this.opened.size > 24) this.opened.clear(); this.opened.set(id, now); return true; }
  /** doors of rooms and of landmarks */ leaves(p: ArrayLike<number>, r: number): any[] { const c = this.P.ctx, a: any[] = (c.interiors as any)?.doorsNear?.(p, r) ?? [], b: any[] = (c.world as any)?.doorsNear?.(p, r) ?? []; return b.length ? a.concat(b.filter(d => !a.includes(d))) : a; }
  /** a closed door or garden gate that opens when somebody walks at it. One that stands open is an obstacle like any other, and driveway gates open only by hand */
  gives(body: number): boolean {
    const c = this.P.ctx, ph: any = c.physics, u: any = ph?.userOf?.(body); if (!u) return false; const d = u.door; if (d) return !d.locked && d.kind !== 'roll' && d.kind !== 'elevator' && !(d.open > .5 && d.kind === 'swing'); if (u.leaf === undefined || u.leaf === null || u.locked) return false; const id = typeof u.leaf === 'object' ? u.leaf.id : u.leaf, p = [0, 0, 0]; ph.pose(body, p, [0, 0, 0, 1]);
    if (!(id <= -100)) /* panes of windows are leaves of the façade too: only where a real door hangs */ return this.leaves(p, 2.6).some(d => !d.locked && !(d.open > .5) && Math.abs(d.pos[1] - p[1]) < 1.8 && Math.hypot(d.pos[0] - p[0], d.pos[2] - p[2]) < .7); const g = (c.buildings as any)?.gatesNear?.(p, 6)?.find((q: any) => q.id === id && q.bldg === u.bldg); return !!g && g.kind === 'ped' && !g.open && !g.locked;
  }
  private doors() {
    const P = this.P, B: any = P.ctx.buildings, F = P.foot; if (P.intent.mag < .1 || F.sp < .1 && P.intent.mag < .25) return; const p = P.p, hx = Math.sin(P.intent.yaw), hz = Math.cos(P.intent.yaw);
    if (B?.gatesNear && --this.gateT < 0) { this.gateT = 2; for (const g of B.gatesNear(p, 1.7) ?? []) { if (g.kind !== 'ped' || g.locked || g.open > .3 || g.open === true) continue; const dx = g.pos[0] - p[0], dz = g.pos[2] - p[2], l = Math.hypot(dx, dz) || 1; if ((dx * hx + dz * hz) / l < .55 || l > 1.15 + F.sp * .2) continue; F.ease(1.5); if (this.once(g.bldg + g.id, 1.6) && B.gate(g.bldg, g.id, true, P.ent) !== false) this.push(dx, dz, g.id); } }
    for (const d of this.leaves(p, 1.9 + F.sp * .25)) { if (d.open > .62 || d.locked || d.kind === 'roll' || d.kind === 'open' || d.kind === 'elevator' || d.auto) continue; const dx = d.pos[0] - p[0], dz = d.pos[2] - p[2], l = Math.hypot(dx, dz) || 1, f = (dx * hx + dz * hz) / l; if (f < .55 && l > .45 || l > .95 + F.sp * .28) continue;
      const ram = F.sp > 4.6 && P.intent.sprint && l < 1.3 && !!d.push && d.kind === 'swing'; if (!ram && l < .75 + F.sp * .2) F.ease(1.1 + d.open * 3.4); if (d.open > .4) continue; if (ram ? !this.once(d.id + '!', 1.2) : !this.once(d.id, 1.8)) continue; if (ram) { d.push(p, 4.6 + F.sp * .4); this.opened.set(d.id, P.ctx.time.now); P.ctx.events.emit('doorPush', { id: d.id, who: P.ent, hard: true }); P.play(dx * Math.cos(P.y1) - dz * Math.sin(P.y1) > 0 ? ['shoulder_l', 'push_l', 'shove'] : ['shoulder_r', 'push_r', 'shove'], { upper: true, fade: .08, dur: .5 }); P.cam.trauma(.12); F.slow(.72, .1); continue; } d.set?.(1, P.ent); this.push(dx, dz, d.id); }
  }
  private push(dx: number, dz: number, id: any) { const P = this.P; P.ctx.events.emit('doorPush', { id, who: P.ent }); const side = dx * Math.cos(P.y1) - dz * Math.sin(P.y1) > 0 ? 'l' : 'r'; P.play([`open_door_${side}`, 'open_door', 'push_door'], { upper: true, fade: .12, dur: .8 }); }
}
