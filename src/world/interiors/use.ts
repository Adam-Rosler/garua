// Things people can do in a room: doors, light switches, taps, fridges, screens, beds, lifts. One prompt for the best door, one for the best thing, refreshed ten times a second.
import type { Game } from '../../game/game';
import type { Ctx, Interaction, V3Like } from '../../core/types'; import type { LevelRT, RoomRT } from './runtime'; import type { IntStream } from './stream'; import type { Doors, DoorRT } from './doors'; import type { Power } from './power'; import type { Lifts, Lift } from './lift'; import { NodeLib, Opened } from './nodes'; import type { Act } from './items'; import { hash32, hashStr } from '../../core/rng';
type L10 = { es: string; en: string }; const T = (es: string, en: string): L10 => ({ es, en });
interface Hit { L: LevelRT; r: RoomRT; a: Act; i: number; pos: number[] }
export class Use { door: DoorRT | null = null; act: Hit | null = null; lift: { l: Lift; li: number } | null = null; private t = 0; private di: Interaction & Record<string, any>; private ai: Interaction & Record<string, any>; private li: Interaction & Record<string, any>; opened = new Map<string, Opened>(); private jets = new Map<string, { e: any; until: number }>(); private flames = new Map<string, any[]>(); nodes: NodeLib; private bound = false; private sleeping = false;
  constructor(private ctx: Ctx, private S: IntStream, private D: Doors, private P: Power, private F: Lifts, nodes: NodeLib) { this.nodes = nodes; const me = this; this.di = { pos: () => me.dp, radius: 2.1, label: T('Abrir', 'Open'), action: () => me.doDoor(), enabled: () => !!me.door, priority: -.25 }; this.ai = { pos: () => me.act!.pos, radius: 2, label: T('Usar', 'Use'), action: () => { void me.doAct(); }, enabled: () => !!me.act && !me.sleeping, priority: .1 }; this.li = { pos: () => me.lift!.l.inside(me.pp(), .05) ? me.lift!.l.panel() : me.lift!.l.callPos(me.lift!.li), radius: 1.7, label: T('Llamar el ascensor', 'Call the lift'), action: () => me.doLift(), enabled: () => !!me.lift, priority: .25 }; }
  private dp = [0, 0, 0]; private pp(): V3Like { return this.ctx.player?.pos ?? this.ctx.view.pos; }
  private bind() { this.bound = true; for (const i of [this.di, this.ai, this.li]) this.ctx.ents.addInteraction(i as Interaction); }
  /** the prompt on the screen is renewed only when another object is offered: new text or new target = new object */
  private renew(n: 'di' | 'ai' | 'li', label: L10, hold?: number, tid = '') { const o = this[n]; if (o.label.es === label.es && o.hold === hold && o.tid === tid) return; const q = this[n] = { ...o, label, hold, tid }; if (this.bound) { this.ctx.ents.removeInteraction(o as unknown as Interaction); this.ctx.ents.addInteraction(q as unknown as Interaction); } }
  update(dt: number) { for (const [k, o] of this.opened) if (!o.frame(dt)) this.opened.delete(k); const now = this.ctx.time.now; for (const [k, j] of this.jets) if (now > j.until) { j.e?.stop?.(); this.jets.delete(k); } if (!this.ctx.player) return; if (!this.bound) this.bind(); if ((this.t -= dt) > 0) return; this.t = .1; this.scan(); }
  private scan() { const c = this.ctx, p = this.pp(), yaw = c.player!.yaw ?? 0, fx = Math.sin(yaw), fz = Math.cos(yaw); this.door = null; let bs = 1e9; for (const d of this.D.near(p, 2.6)) { if (!d.set || (d.auto && !d.locked) || d.kind === 'elevator' || d.kind === 'open' || d.broken || d.gone || d.kind === 'saloon') continue; const q = d.pos, w = (d.w ?? .9) / 2; const ax = d.nz ?? Math.cos(d.yaw ?? 0), az = -(d.nx ?? Math.sin(d.yaw ?? 0)); let t = (p[0] - q[0]) * ax + (p[2] - q[2]) * az; t = Math.max(-w, Math.min(w, t)); const x = q[0] + ax * t * .6 - p[0], z = q[2] + az * t * .6 - p[2], l = Math.hypot(x, z); if (l > 1.75 || Math.abs(q[1] - p[1]) > 1.3) continue; const f = l > .2 ? (x * fx + z * fz) / l : 1; if (f < .1) continue; const s = l * (1.7 - f); if (s < bs) { bs = s; this.door = d; this.dp = [p[0] + x, p[1], p[2] + z]; } }
    if (this.door) { const d = this.door, i: { label: L10; hold?: number } = { label: T('Abrir', 'Open') }; const shut = !(d.open > .35); if (shut && d.locked && !d.canExit?.(p)) { const k = c.time.now - (d.knocked ?? -99) < 25; const home = d.role === 'unit' || d.role === 'main'; if (k || !home) { i.label = T('Forzar la puerta', 'Force the door'); i.hold = .55; } else i.label = d.role === 'main' && d.exterior ? T('Tocar el timbre', 'Ring the bell') : T('Tocar la puerta', 'Knock'); } else i.label = d.kind === 'roll' ? (shut ? T('Subir la puerta', 'Raise the door') : T('Bajar la puerta', 'Lower the door')) : d.kind === 'curtain' ? (shut ? T('Abrir la cortina', 'Open the curtain') : T('Cerrar la cortina', 'Close the curtain')) : shut ? T('Abrir', 'Open') : T('Cerrar', 'Close'); if (d.number && shut) i.label = T(`${i.label.es} · ${d.number}`, `${i.label.en} · ${d.number}`); this.renew('di', i.label, i.hold, String(d.id)); }
    // lifts
    // An adjacent call button must never steal the cabin's floor
    // selector. On the landing prefer the closest available button.
    this.lift = null;
    let nearest = 1.7, inside = false;
    for (const l of this.F.all.values()) {
      if (!l.power || l.s.dead) continue;
      if (l.inside(p, .05)) {
        this.lift = { l, li: l.at };
        inside = true;
        break;
      }
      for (const li of l.land.keys()) {
        if (Math.abs(l.ys[li] - p[1]) >= 1.2 || l.at === li && l.state !== 'run' && l.k > .5) continue;
        const q = l.callPos(li), d = Math.hypot(q[0] - p[0], q[2] - p[2]);
        if (d < nearest) { nearest = d; this.lift = { l, li }; }
      }
    }
    if (this.lift) {
      const { l, li } = this.lift;
      if (inside) this.renew('li', l.moving ? T('Cambiar de piso', 'Change floor') : T('Elegir piso', 'Choose a floor'), undefined, l.key);
      else this.renew('li', T('Llamar el ascensor', 'Call the lift'), undefined, l.key + '/' + li);
    }
    // things in the room
    this.act = null; const at = this.S.siteAt([p[0], p[1] + .3, p[2]]); if (!at) return; const L = at.s.lv.get(at.li); if (!L) return; const [u, v] = L.uv(p[0], p[2]), room = L.roomAt(u, v); let b = 1e9; for (const r of L.rooms) { if (room !== r.id) continue; const bb = r.o.bb; if (u < bb.u0 - .6 || u > bb.u1 + .6 || v < bb.v0 - .6 || v > bb.v1 + .6) continue; r.o.acts.forEach((a, i) => { const x = a.p[0] - u, z = a.p[2] - v, l = Math.hypot(x, z); if (l > Math.max(.9, a.r) + .15) return; const w = L.w(a.p[0], a.p[1], a.p[2]); const dx = w[0] - p[0], dz = w[2] - p[2]; const f = l > .25 ? (dx * fx + dz * fz) / l : 1; if (f < .2) return; if (a.item !== undefined && r.inst[a.item] === -1) return; const s = l * (1.7 - f) - (a.type === 'switch' ? -.15 : 0); if (s < b) { b = s; this.act = { L, r, a, i, pos: w }; } }); }
    if (this.act) { const h = this.act as Hit; this.renew('ai', this.labelOf(h.a, h.r, h.L), undefined, this.key(h)); } }
  private key(h: Hit) { return `${h.L.key}/${h.r.id}/${h.i}`; }
  private labelOf(a: Act, r: RoomRT, L: LevelRT): L10 { const k = `${L.key}/${r.id}/${r.o.acts.indexOf(a)}`; switch (a.type) { case 'switch': return r.goal > .5 ? T('Apagar la luz', 'Lights off') : T('Prender la luz', 'Lights on'); case 'lamp': return (r.sw.get(a.item ?? -1) ?? r.side) > .5 ? T('Apagar la lámpara', 'Lamp off') : T('Prender la lámpara', 'Lamp on'); case 'tv': return (r.sw.get(a.item ?? -1) ?? 0) > .5 ? T('Apagar la tele', 'TV off') : T('Prender la tele', 'TV on'); case 'tap': return this.jets.has(k) ? T('Cerrar el caño', 'Turn the tap off') : T(a.es, a.en); case 'fridge': return this.opened.get(k)?.goal ? T('Cerrar el refrigerador', 'Close the fridge') : T('Abrir el refrigerador', 'Open the fridge'); case 'stove': return this.flames.has(k) ? T('Apagar la hornilla', 'Turn the hob off') : T('Prender la hornilla', 'Light the hob'); } return T(a.es, a.en); }
  private doDoor() { const d = this.door as any, me = this.ctx.player?.ent; if (!d) return; if (d.open > .35) d.set(0, me); else if (d.locked && !d.canExit?.(this.pp())) { if (this.ctx.time.now - (d.knocked ?? -99) < 25 || !(d.role === 'unit' || d.role === 'main')) d.kick?.(me); else { d.knock?.(me); if (d.role === 'main' && d.exterior) this.ctx.events.emit('use', { type: 'bell', id: d.id, pos: [d.pos[0], d.pos[1] + 1.3, d.pos[2]], by: me }); } } else d.set(1, me); this.t = 0; }
  private doLift() { const q = this.lift; if (!q) return; if (q.l.inside(this.pp(), .05)) { void this.F.choose(q.l); return; } if (!q.l.land.has(q.li) || !q.l.call(q.li)) return; this.ctx.events.emit('use', { type: 'call', id: q.l.key, pos: q.l.callPos(q.li), level: q.li, bldg: q.l.s.id, by: this.ctx.player?.ent ?? null }); }
  private async doAct() { const h = this.act; if (!h || this.sleeping || h.L.dead || h.L.byId.get(h.r.id) !== h.r) return; const { L, r, a } = h, c = this.ctx, k = this.key(h), me = c.player?.ent ?? null; const e: any = { type: a.type, id: hash32(hashStr(k)) >>> 0, key: k, pos: h.pos, by: me, bldg: L.o.id, level: L.o.li, room: r.id, roomType: r.o.type, item: a.item, model: a.item !== undefined ? r.o.items[a.item]?.m : undefined, data: a.data, unit: r.at.unit, shop: L.o.units[r.o.unit]?.shop, on: true, handled: false };
    switch (a.type) {
      case 'switch': e.on = r.goal < .5; this.P.flip(L, r, e.on); break;
      case 'lamp': case 'tv': case 'pc': { const i = a.item ?? r.o.items.findIndex(q => q.use === a.type); if (i >= 0) { const now = a.type === 'lamp' ? r.sw.get(i) ?? r.side : r.sw.get(i) ?? 0; e.on = now < .5; (r as any).own ??= new Set(); (r as any).own.add(i); L.setItem(r, i, e.on ? 1 : 0); } break; }
      case 'tap': case 'sink': case 'shower': case 'bath': { const j = this.jets.get(k); if (j) { j.e?.stop?.(); this.jets.delete(k); e.on = false; } else { const sh = a.type === 'shower'; const y = sh ? 2 : h.pos[1] + .12; const em = c.fx?.emitter?.('water_splash_s', { pos: [h.pos[0], sh ? L.origin[1] + .06 : y - .16, h.pos[2]], scale: sh ? .7 : .28, rate: sh ? 9 : 5 }); this.jets.set(k, { e: em, until: c.time.now + (sh ? 14 : a.type === 'bath' ? 24 : 7) }); } (me as any)?.washUp?.(); break; }
      case 'fridge': case 'oven': { let o = this.opened.get(k); if (o) { o.goal = o.goal ? 0 : 1; e.on = !!o.goal; } else if (a.item !== undefined) { const it = r.o.items[a.item], set = await this.nodes.get(it.m); if (set && r.mounted) { const f = L.o.f.r; const pos = L.w(it.p[0], it.p[1], it.p[2]), q = [0, Math.sin((f + it.yaw) / 2), 0, Math.cos((f + it.yaw) / 2)]; o = new Opened(c, L, r, a.item, set, n => /top|oven|^door$|door_bottom/.test(n) ? (n === 'door_bottom' && set.nodes.length > 1 ? .0 : .82) : 0, pos, q); o.goal = 1; if (a.type === 'fridge') { const s = Math.sin(f + it.yaw), z = Math.cos(f + it.yaw); o.light = c.gfx.lights.add({ pos: [pos[0] + s * .42, pos[1] + 1.35, pos[2] + z * .42], color: [9, 9.6, 10], range: 2.2, radius: .12, importance: .6, shadow: false } as any); } this.opened.set(k, o); } } break; }
      case 'stove': { const f = this.flames.get(k); if (f) { for (const q of f) q?.stop?.(); this.flames.delete(k); e.on = false; } else { const it = a.item !== undefined ? r.o.items[a.item] : null; const L0: any[] = []; if (it) { const y = L.o.f.r + it.yaw, s = Math.sin(y), z = Math.cos(y), o = L.w(it.p[0], it.p[1], it.p[2]); const b = [.145, .13]; L0.push(c.gfx.lights.add({ pos: [o[0] + z * b[0] + s * b[1], o[1] + 1.02, o[2] - s * b[0] + z * b[1]], color: [.6, 1.1, 3.4], range: 1.6, radius: .05, flicker: true, importance: .3, shadow: false } as any)); const lh = L0[0]; L0[0] = { stop: () => c.gfx.lights.remove(lh) }; L0.push(c.fx?.emitter?.('steam_food', { pos: [o[0] + z * b[0] + s * b[1], o[1] + 1.1, o[2] - s * b[0] + z * b[1]], scale: .5, rate: 3 })); } this.flames.set(k, L0); } break; }
      case 'toilet': { if (a.item === undefined || this.opened.has(k)) break; const it = r.o.items[a.item], set = await this.nodes.get(it.m); if (!set || !r.mounted) break; const f = L.o.f.r, y = f + it.yaw, o = new Opened(c, L, r, a.item, set, n => /lid/.test(n) ? 1 : 0, L.w(it.p[0], it.p[1], it.p[2]), [0, Math.sin(y / 2), 0, Math.cos(y / 2)]); o.goal = 1; this.opened.set(k, o); setTimeout(() => { o.goal = 0; }, 4200); break; }
      case 'washer': { const o0 = this.opened.get(k); if (o0) { o0.goal = o0.goal ? 0 : 1; e.on = !o0.goal; break; } if (a.item === undefined) break; const it = r.o.items[a.item], set = await this.nodes.get(it.m); if (!set || !r.mounted) break; const y = L.o.f.r + it.yaw, o = new Opened(c, L, r, a.item, set, n => /door/.test(n) ? .8 : 0, L.w(it.p[0], it.p[1], it.p[2]), [0, Math.sin(y / 2), 0, Math.cos(y / 2)]); o.goal = 1; this.opened.set(k, o); break; }
      default: break; }
    c.events.emit('use', e); c.events.emit(`use:${a.type}`, e); if (a.type === 'bed' && !e.handled) await this.sleep(h); this.t = 0; }
  /** The game owns the fade and clock, including cancellation on load, death or a new scene. */
  private async sleep(h: Hit) {
    const c = this.ctx, g = c.game as unknown as Game | undefined, player: any = c.player, lead = player?.ent;
    if (this.sleeping || !player || h.L.dead || player.vehicle || player.vitals?.dead) return;
    if (g && (!g.free || g.hud.busy || g.shops.busy)) {
      g.hud.toast(T('Ahora no es momento de dormir.', 'No time to sleep now.'));
      return;
    }
    const t = c.env.tod, to = t > 19 || t < 6 ? 7.5 : t + 2;
    this.sleeping = true;
    try {
      if (g) {
        const flags = g.flags;
        if (!await g.passTime(to) || flags !== g.flags || !g.started || g.downReason) return;
      } else {
        // Standalone interior scenes have no cancellable HUD. Advance their clock synchronously.
        if (to < t) c.env.setDate?.(c.env.day + 1);
        c.env.setTime(to);
      }
      if (c.player !== player || player.ent !== lead || player.vitals?.dead) return;
      player.heal?.(100);
      player.stamina = 1;
    } catch (e) { console.warn('[interiors] sleep interrupted', e); }
    finally { this.sleeping = false; }
  }
}
