// The carts on the pavement: who cooks, who eats, the smoke, the shouting, and the conversation about the price.
import type { V3Like } from '../../../core/types';
import type { Game } from '../../game';
import type { Body } from '../../cast';
import type { L, P3 } from '../../types';
import { Scr } from '../../script';
import { quat } from '../../../core/math';
import { sheet } from '../../dressing';
import { thing, type Thing } from '../../acts/shapes';
import { T, ahead, d2, floorAt, soles, yawTo } from '../../util';
import { Haggle, type Answer } from './haggle';
import { DISH, KINDS, STALLS, YUM, openAt, type StallDef } from './menu';
import { ITEMS } from '../../items';
import { effect } from './food';
import { JOKE } from './vendors';
import { mine, recorded } from '../spoken';
import { GUEST, VENDOR } from './lines';
import { attach, cutlery, eat } from './eat';
import { BOARD, chalkboard } from './chalk';
import { model, paint } from './models';
import { nameplate } from './plate';

const pick = <X>(a: readonly X[]): X => a[Math.floor(Math.random() * a.length)];
interface Guest { b: Body; food: { remove(): void } | null; mode: 'eat' | 'joy' | 'chat'; t: number; sit: boolean; yaw: number }
export interface Mem { loyal?: Record<string, number>; nights?: number; ate?: number; orders?: number; best?: number; told?: number; smelt?: Record<string, number> }
export const mem = (g: Game): Mem => { const D: any = g.acts?.data; return D ? D.sabor ??= {} : {}; };
/** grill of the anticuchos cart, in the cart's own frame */
import { GRILL } from './grill';
export { GRILL };

export class Stall {
  readonly at: P3; up = false; vendor: Body | null = null; guests: Guest[] = []; skewers: Thing[] = []; private own: { remove(): void }[] = []; private fumes: { e: any; s: number; r: number }[] = []; private i: any = null; /** guests with a stool stand until it is really there: the model may still be loading */ private seats: (() => boolean)[] = []; private act = ''; private actT = 0; private cryT = 6; private yumT = 9; private hornT = 2; private said = 0; /** a script has the cook */ taken = false; private tool: { remove(): void } | null = null;
  constructor(readonly g: Game, readonly def: StallDef, private onUse: (s: Stall) => void) { this.at = [def.pos[0], NaN, def.pos[1]]; }
  get spec() { return KINDS[this.def.kind]; }
  get open() { return openAt(this.def, this.g.clock.hour); }
  get late() { return this.def.late !== undefined && this.g.clock.within(this.def.late, this.def.hours[1]); }
  /** point in the frame of the cart: x along it, z towards the guests, h above the ground */
  loc(x: number, z: number, h = 0): P3 { return ahead(this.at, this.def.yaw, z, -x, h); }
  private foot(x: number, z: number): P3 { const p = this.loc(x, z); p[1] = floorAt(this.g.ctx, p[0], p[2], this.at[1] + .8); return p; }
  get counter(): P3 { return this.foot(.55, 1.12); }
  get cook(): P3 { return this.foot(...this.spec.cook); }
  raise() {
    if (this.up) return; const g = this.g, c = g.ctx, d = this.def, y = floorAt(c, d.pos[0], d.pos[1]); if (!Number.isFinite(y)) return; this.up = true; this.at[1] = y; const own = (h: { remove(): void } | null | undefined) => { if (h) this.own.push(h); }, yaw = d.yaw, q = quat.euler([0, 0, 0, 1], yaw, 0, 0), K = this.spec;
    if (d.kind === 'anticucho') { own(g.props.place('cart_anticucho', this.at, yaw, { own: true })); const n = 7; for (let i = 0; i < n; i++) { const p = this.loc(GRILL.x[0] + (GRILL.x[1] - GRILL.x[0]) * (i + .5) / n, GRILL.z, GRILL.y), t = thing(g, model(g, i % 3 === 2 ? 'skewer_raw' : 'skewer_done'), p, quat.euler([0, 0, 0, 1], yaw + Math.PI / 2, 0, 0)); this.skewers.push(t); own(t); } this.board(chalkboard(d), own); }
    else if (K.prop) { own(g.props.place(K.cart, this.at, yaw, { own: true })); if (d.kind === 'emoliente' && !d.mine) own(nameplate(g, this.at, yaw, d.name)); if (K.board) this.board(chalkboard(d), own); }
    else { const h = model(g, K.cart as any, d.coat), gl = K.glass ? model(g, K.glass as any) : null; if (h) own(thing(g, h, this.at, q)); if (gl) own(thing(g, gl, this.at, q)); const P: any = c.physics; if (P?.add) { const id = P.add({ shape: { type: 'box', half: [K.half[0], .5, .42] }, pos: this.loc(0, 0, .5), quat: q, motion: 'static', layer: 1, surface: 7 }); own({ remove: () => P.remove(id) }); }
      const B = K.band, big = d.kind === 'pescado', bx = d.kind === 'helado' || d.kind === 'pan' ? .42 : 0; if (B) for (const s of big ? [1, -1] : [1]) own(sheet(g, this.loc(bx, B.z * s, B.y), yaw + (s > 0 ? 0 : Math.PI), B.w, B.h, d.kind === 'ceviche' ? paint.band(d.sign) : d.coat ? paint.own(d.sign.toUpperCase(), d.coat) : paint.front(B.title, big ? '' : d.sign, B.ink, B.edge, B.paper), { kind: 'matte', res: 520, dist: big ? 130 : 90 }));
      if (d.kind === 'ceviche') { own(g.props.place('ph:cutting_board', this.loc(.36, -.14, .93), yaw + .05, { own: true, solid: false })); own(g.props.place('ph:crate_limes', this.loc(-1.32, .15, 0), yaw + .3, { own: true, solid: false })); } if (K.board) this.board(chalkboard(d), own); }
    // light under the awning after dark
    const Lg: any = (c.gfx as any)?.lights; if (Lg?.add) { const l = Lg.add({ pos: this.loc(0, .2, 1.9), color: K.light, range: 7, radius: .05, shadow: false, night: true }, true); own({ remove: () => Lg.remove(l) }); }
    if (d.kind === 'anticucho' && c.fx?.emitter) for (const [k, p, s, r] of [['smoke_chimney', this.loc(-.4, .04, 1.1), 1, 1.45], ['smoke_chimney', this.loc(-.08, -.04, 1.1), .8, 1.15], ['embers', this.loc(-.28, 0, 1.04), .28, .35], ['steam_food', this.loc(-.1, .02, 1.06), .9, 1.6]] as [string, P3, number, number][]) { const e = c.fx.emitter(k, { pos: p, scale: s, rate: r }); if (k === 'smoke_chimney') this.fumes.push({ e, s, r }); own({ remove: () => { e.stop(); this.fumes = []; } }); }
    if (K.steam && c.fx?.emitter) { const [x, z, up] = K.steam, e = c.fx.emitter('steam_food', { pos: this.loc(x, z, up), scale: .9, rate: 1.4 }); own({ remove: () => e.stop() }); }
    const A: any = c.audio; if (A?.play && K.fire) { const h = A.play('fryer_loop', { pos: this.loc(K.fire[0], 0, 1), gain: d.kind === 'anticucho' ? .35 : .5, loop: true, pitch: d.kind === 'anticucho' ? .85 : 1 }); if (h) own({ remove: () => h.stop?.(.4) }); }
    // people
    const v = d.vendor; if (!d.alone) this.vendor = g.cast.spawn('sabor_' + d.id, this.cook, yaw, { ...v, name: d.name } as any); this.actT = 0; this.act = '';
    for (let i = 0; i < d.guests.length; i++) { const u = d.guests[i], p = this.foot(u.at[0], u.at[1]), inward = yawTo(p, this.loc(u.at[0] * .4, 0)), b = g.cast.spawn(`sabor_${d.id}_${i}`, p, inward, u as any); if (u.sit) { const stool = g.props.place('ph:stool_wood', p, inward, { own: true, solid: false }); own(stool); this.seats.push(() => { if (!stool.ready || !b.alive) return !b.alive; guest.food?.remove(); guest.food = null; guest.mode = 'chat'; guest.t = .2; b.sit(p, inward, undefined, .44); guest.sit = true; return true; }); } const guest: Guest = { b, food: null, mode: 'chat', t: i * 1.3 + .1, sit: false, yaw: inward }; this.guests.push(guest); }
    if (!d.mine) this.i = c.ents.addInteraction({ pos: () => this.counter, radius: 2.1, priority: 1, label: T(`Pedir donde ${d.name}`, `Order from ${d.name}`), key: 'use', enabled: () => g.free && !g.ctx.player?.vehicle && this.up && !this.taken && !!this.vendor?.alive, action: () => this.onUse(this) });
  }
  private board(pic: any, own: (h: any) => void) { const g = this.g, { x, z } = BOARD, yaw = this.def.yaw + BOARD.turn, p = this.foot(x, z), q = quat.euler([0, 0, 0, 1], yaw, 0, 0), h = model(g, 'sign_board'); if (!h) return; own(thing(g, h, p, q)); for (const s of [1, -1]) { const o = ahead(p, yaw, s * .093, 0, .478); own(sheet(g, o, yaw + (s > 0 ? 0 : Math.PI), .5, .74, pic, { kind: 'matte', res: 900, dist: 45, pitch: -.19 })); } }
  lower() { if (!this.up) return; this.up = false; if (this.i) this.g.ctx.ents.removeInteraction(this.i); this.i = null; for (const u of this.guests) { u.food?.remove(); this.g.cast.drop(u.b); } this.guests = []; this.seats = []; this.tool?.remove(); this.tool = null; if (this.vendor) this.g.cast.drop(this.vendor); this.vendor = null; for (const o of this.own.splice(0)) try { o.remove(); } catch { } this.skewers = []; this.taken = false; }
  /** a burst of flame when the fat hits the coals */
  flame(sec = 1.1, x = this.spec.fire?.[0] ?? 0) { const c = this.g.ctx, F = this.spec.fire; if (!F || !c.fx?.emitter) return; const p = this.loc(x, 0, F[1]), e: any = c.fx.emitter('fire_small', { pos: p, scale: .42 }); const o = { remove: () => e.stop() }; this.own.push(o); c.fx.burst?.('embers', p, { n: 10, scale: .5 }); c.audio?.play?.('fire_ignite', { pos: p, gain: .3 }); this.g.after(sec, () => { e.stop(); const i = this.own.indexOf(o); if (i >= 0) this.own.splice(i, 1); }); }
  cookPose(k: 'work' | 'brush' | 'mix' | 'fan') { const v = this.vendor; if (!v?.alive) return; const K = this.spec; if (K.work === 'none') { this.act = k; v.a.expression = undefined; v.a.play({ clip: `${v.a.sex}_idle_${this.loud && k !== 'work' ? 'angry' : 'waiting'}_01`, loop: true, fade: .35 }); return; } const chop = K.work === 'cook_chop', clip = k === 'work' ? K.work : 'cook_stir'; if (this.act !== k) { this.act = k; this.tool?.remove(); this.tool = attach(this.g, v.a, this.def.kind === 'anticucho' ? 'brush' : chop && k === 'work' ? K.tool : 'ph:spoon_wood', 'grip_r'); } v.a.play({ clip, loop: true, fade: .35 }); }
  /** how thick the smoke is, 1 as usual: thinner while somebody has to see the grill */ smoke(k: number) { for (const f of this.fumes) { f.e.scale = f.s * (.4 + .6 * k); f.e.rate = f.r * k; } }
  /** plates down: the guests are about to be moved */ empty() { for (const u of this.guests) { u.food?.remove(); u.food = null; u.mode = 'chat'; u.t = .5; } }
  /** a look at the plate on the ledge of the cart before anybody touches it */
  async admire(q: Scr, id: string, hot: boolean) { const g = this.g, h = model(g, id as any), at = this.loc(.28, .5, .853); if (h) { const t = thing(g, h, at, quat.euler([0, 0, 0, 1], this.def.yaw + .35, 0, 0)); q.f.defer(() => t.remove()); } const e: any = hot ? this.g.ctx.fx?.emitter?.('steam_food', { pos: [at[0], at[1] + .05, at[2]], scale: .3, rate: .8 }) : null; q.f.defer(() => e?.stop?.()); q.cine.shot({ from: this.loc(.44, .92, 1.2), to: this.loc(.36, .82, 1.13), look: this.loc(.28, .5, .865), fov: 30, dur: 3.2, ease: 'io', clear: false, hand: .12 } as any); await q.wait(2.6); }
  idleHands() { this.tool?.remove(); this.tool = null; this.act = ''; this.vendor?.a.stop(undefined, .3); }
  tick(dt: number) {
    if (!this.up) return; const g = this.g, me = g.pos, near = d2(me, this.at), v = this.vendor; if (this.seats.length) this.seats = this.seats.filter(f => !f());
    if (v?.alive && !this.taken && !v.busy) { if ((this.actT -= dt) <= 0) { const flash = !!this.spec.fire && Math.random() < .45; this.actT = 7 + Math.random() * 6; this.cookPose(flash && this.def.kind === 'anticucho' ? 'brush' : Math.random() < .6 ? 'work' : 'mix'); if (flash) this.flame(); } v.gaze(near < 4.5 ? g.ctx.player!.ent : null); if (near < 24 && near > (this.loud ? 3 : 5) && (this.cryT -= dt) <= 0 && g.free && !g.dialog.now) { this.cryT = this.loud ? 11 + Math.random() * 6 : 26 + Math.random() * 22; if (this.loud) this.shout(d => { const L = mine(VENDOR[this.def.id], this.def.lines.cry, t => t.es); return L[d % L.length]; }); else this.line(v, this.def.name, this.hers(this.def.lines.cry), VENDOR[this.def.id]); }
      // the horn carries further than the voice: that is how one finds bread and ice cream in Lima
      const H = this.spec.horn; if (H && near < 70 && (this.hornT -= dt) <= 0) { this.hornT = H.every * (.8 + Math.random() * .5); (g.ctx.audio as any)?.play?.(H.sound, { pos: this.loc(-.05, .3, 1), gain: .8 }); } }
    let k = 0; for (const u of this.guests) { k++; if (!u.b.alive || u.b.a.ragdoll) { u.food?.remove(); u.food = null; continue; } if ((u.t -= dt) > 0) continue; this.next(u, k); }
    if (near < 7 && this.guests.length && (this.yumT -= dt) <= 0 && g.free && !g.dialog.now) { this.yumT = 17 + Math.random() * 12; const u = pick(this.guests), who = GUEST[this.def.guests[this.guests.indexOf(u)]?.seed]; if (u?.b.alive) this.line(u.b, g.hud.t(u.b.a.sex === 'f' ? T('Clienta', 'Customer') : T('Cliente', 'Customer')), pick(mine(who, YUM[this.def.kind], t => t.es)), who); }
  }
  /** the cart with the loudspeaker on the pole */ get loud() { return this.def.kind === 'pescado'; }
  get speaker(): P3 { return this.loc(1.06, .24, 3.2); }
  private shout(of: (n: number) => L) { const t = of(this.said++); this.deny(); this.g.after(2.2, () => { if (this.taken) return; for (const u of this.guests) if (u.b.alive && !u.b.a.ragdoll) { u.b.a.expression = 'happy'; u.food?.remove(); u.food = null; u.mode = 'chat'; u.t = 3; u.b.a.play({ clip: `${u.b.a.sex}_gestic_laugh_${Math.random() < .5 ? 'loud' : 'low'}`, loop: true, upper: true, fade: .3 }); } }); this.g.spawnFlow('sabor line', f => this.aloud(f, t)); }
  /** no, no and no: it has to be clear from across the street, with the sound off */
  deny() { const v = this.vendor; if (!v?.alive) return; this.act = ''; this.actT = 5; v.a.expression = 'disgust' as any; v.a.play({ clip: `${v.a.sex}_gestic_listen_deny_01`, loop: true, fade: .25 }); }
  /** out of the loudspeaker: tinny, and the whole pavement hears it */
  aloud(f: any, t: L): Promise<void> { const g = this.g; const id = recorded(VENDOR[this.def.id], t.es); (g.ctx.audio as any)?.play?.('phone_static', { pos: this.speaker, gain: id ? .1 : .3 }); return g.dialog.speak(f, id ? this.vendor?.a ?? null : null, g.hud.t(T('El parlante', 'The loudspeaker')), t, { id, fx: 'megaphone', gestures: false } as any); }
  /** one of these texts, in the seller's own voice when it can be */ hers(L: L[]): L { return pick(mine(VENDOR[this.def.id], L, t => t.es)); }
  private line(b: Body, name: string, t: L, who?: string) { this.g.spawnFlow('sabor line', f => this.g.dialog.speak(f, b.a, name, t, { gestures: false, id: recorded(who, t.es) } as any)); }
  /** eat, be delighted, talk about it, eat again */
  private next(u: Guest, k: number) { const a = u.b.a, x = a.sex, d = DISH[this.def.menu[k % this.def.menu.length]]; if (u.mode === 'chat' || u.mode === 'joy' && Math.random() < .45) { u.mode = 'eat'; u.t = 7 + Math.random() * 5; u.food ??= cutlery(this.g, a, d, u.sit); a.expression = undefined; a.lookAt = null; a.play({ clip: d.plate === 'cup' ? `${x}_drink_drinking` : u.sit || d.hand ? 'eat' : 'eat_stand', loop: true, upper: true, fade: .35 }); return; } if (u.mode === 'eat') { u.mode = 'joy'; u.t = 2.6 + Math.random(); a.expression = 'happy'; a.play({ clip: pick([`${x}_gestic_laugh_low`, `${x}_gestic_laugh_loud`, `${x}_gestic_talk_excited_01`]), loop: true, upper: true, fade: .35 }); const o = this.guests[k % this.guests.length]?.b; if (o?.alive) a.lookAt = [o.pos[0], o.pos[1] + 1.5, o.pos[2]] as any; return; } u.mode = 'chat'; u.t = 3 + Math.random() * 2; a.expression = 'happy'; a.play({ clip: `${x}_gestic_listen_excited_01`, loop: true, upper: true, fade: .35 }); }
}

export class Stalls {
  readonly list: Stall[]; private t = 0; busy = false; private flow: any = null;
  constructor(readonly g: Game) { this.list = STALLS.map(d => new Stall(g, d, s => this.order(s))); }
  get(id: string) { return this.list.find(s => s.def.id === id) ?? null; }
  update(dt: number) {
    if ((this.t -= dt) <= 0) { this.t = .5; const p = this.g.pos; this.marks(!!this.g.story.active); for (const s of this.list) { const q = d2([s.def.pos[0], 0, s.def.pos[1]], p); if (!s.up && s.open && q < 85 && !this.g.story.active) { s.raise(); break; } if (s.up && !s.taken && !this.busy && (q > 115 || !s.open && q > 45 && !this.g.inView(s.at, 80))) s.lower(); } }
    for (const s of this.list) s.tick(dt);
  }
  /** open carts on the map, and once in a lifetime the smell that leads there */
  private pins = new Map<string, { remove(): void }>(); private marks(quiet: boolean) { const g = this.g; for (const s of this.list) { const id = s.def.id, on = s.open && !quiet, pin = this.pins.get(id); if (on && !pin) { const p: P3 = [s.def.pos[0], g.ctx.world?.groundY?.(s.def.pos[0], s.def.pos[1]) ?? 0, s.def.pos[1]]; this.pins.set(id, g.hud.blip({ pos: p, icon: 'food', label: T(`${s.def.name}: ${ITEMS[DISH[s.def.menu[0]].item].name.es}`, `${s.def.name}: ${ITEMS[DISH[s.def.menu[0]].item].name.en}`), dist: 320 })); } else if (!on && pin) { pin.remove(); this.pins.delete(id); }
      const M = mem(g); if (s.up && !quiet && g.free && !this.busy && !g.ctx.player?.vehicle && !M.smelt?.[id] && d2(s.at, g.pos) < 40) { (M.smelt ??= {})[id] = 1; const e = effect(ITEMS[DISH[s.def.menu[0]].item]), n = DISH[s.def.menu[0]].name; g.hud.toast(T(`Huele bien: ${s.def.name}. ${n.es}, ${e.es}`, `Something smells good: ${s.def.name}. ${n.en}, ${e.en}`), { icon: 'food' }); } } }
  clear() { for (const p of this.pins.values()) p.remove(); this.pins.clear(); this.flow?.end('clear'); this.flow = null; this.busy = false; for (const s of this.list) s.lower(); }
  order(st: Stall): Promise<void> {
    const g = this.g; if (this.busy || !g.free || !st.up) return Promise.resolve(); this.busy = true; st.taken = true; g.holds.add('sabor');
    return new Promise(done => { const f = this.flow = g.spawnFlow('sabor order', async f => { const s = new Scr(g, 'sabor:order', f); f.every(() => { if (g.downReason || g.story.active || !st.vendor?.alive) { f.end('interrupted'); return false; } }); await this.serve(s, st); }); f.defer(() => { g.holds.delete('sabor'); this.busy = false; st.taken = false; this.flow = null; done(); }); });
  }
  private async serve(s: Scr, st: Stall) {
    const g = s.g, P: any = s.ctx.player, d = st.def, v = st.vendor!, M = mem(g), loyal = Math.min(1, (M.loyal?.[d.id] ?? 0) / 6), say = (L: L) => g.dialog.speak(s.f, v.a, d.name, L, { id: recorded(VENDOR[d.id], L.es) }), who = d.name; const spot = st.counter;
    void P.goTo?.(spot, { yaw: d.yaw + Math.PI, stop: .15, speed: 1.4, timeout: 3 }); await s.f.poll(() => d2(P.pos, spot) < .4 || s.f.t > 2.6, 'counter'); P.lock?.('sabor'); s.f.defer(() => P.unlock?.('sabor')); st.idleHands(); v.gaze(P.ent); P.ent.lookAt = [v.pos[0], v.pos[1] + 1.5, v.pos[2]]; s.f.defer(() => { P.ent.lookAt = null; });
    let eatNow = '', yapa = false; if (st.loud) { eatNow = await this.joke(s, st, say); if (eatNow) { M.ate = (M.ate ?? 0) + 1; await eat(s, eatNow); g.addRep(st.at, .5, 'sabor'); } return; }
    await s.f.run('talk', async f => {
      const q = s.on(f), release = q.cine.take(); f.defer(release); q.cine.shot({ from: st.loc(1.75, 2.35, 1.72), to: st.loc(1.5, 2.2, 1.68), look: st.loc(-.02, -.3, 1.22), fov: 42, dur: 14, ease: 'out', clear: false, hand: .25 } as any);
      await say(M.loyal?.[d.id] && d.lines.hello[2] ? d.lines.hello[2] : d.lines.hello[Math.floor(Math.random() * 2)]); if (st.late && d.lines.late) await say(d.lines.late);
      const priceOf = (id: string) => Math.max(1, Math.round(DISH[id].list * (1 - .15 * loyal)));
      const opts = d.menu.map(id => { const e = effect(ITEMS[DISH[id].item]); return { ...T(`${DISH[id].name.es} · ${soles(priceOf(id))} · ${e.es}`, `${DISH[id].name.en} · ${soles(priceOf(id))} · ${e.en}`) }; }), w = await q.choice(T('¿Qué va a ser?', 'What will it be?'), [...opts, T('Solo miraba. Y olía.', 'Just looking. And smelling.')], { who, label: 'sabor:menu', timeout: 30, fallback: opts.length }); if (w >= opts.length) { await say(d.lines.bye); return; }
      const id = d.menu[w], D = DISH[id], price = await this.haggle(q, st, id, loyal, say); if (price === null) return; yapa = price.yapa;
      if (!g.economy.add(-price.n, T(`${d.name}: ${D.name.es}`, `${d.name}: ${D.name.en}`))) { await say(d.lines.broke); return; } P.play?.(['pay_counter', 'give_item'], { upper: true, fade: .25 }); q.sfx('coins', v.pos, { gain: .5 }); s.ctx.events.emit('purchase', { item: D.item, price: price.n, shop: 'sabor:' + d.id, name: d.name, cat: 'food', by: P.ent } as any); (M.loyal ??= {})[d.id] = (M.loyal[d.id] ?? 0) + 1;
      if (yapa) await say(d.lines.yapaYes);
      // cooked in front of you
      if (!D.quick) { q.cine.shot({ from: st.loc(-1.15, 1.25, 1.62), to: st.loc(-.75, 1.05, 1.5), look: st.loc(...st.spec.look), fov: 40, dur: 4, ease: 'io', clear: false, hand: .3 } as any); st.cookPose(d.kind === 'anticucho' ? 'brush' : 'work'); if (st.spec.fire) { st.flame(1.5); q.sfx('fire_ignite', st.at, { gain: .4 }); } else q.sfx('drip', st.at, { gain: .5 }); await q.wait(3.6); st.idleHands(); }
      q.cine.shot({ from: st.loc(1.5, 2.1, 1.66), look: st.loc(.3, .3, 1.2), fov: 40, clear: false, hand: .25 } as any); const plate = attach(g, v.a, D.plate, 'grip_r', [0, .02, .06]); f.defer(() => plate.remove()); v.a.play({ clip: 'give_item', upper: true, fade: .25 }); P.play?.(['give_item'], { upper: true, fade: .3 }); q.sfx('dishes', st.at, { gain: .4 }); quietly(say(st.hers(d.lines.serve))); await q.wait(1.3); plate.remove();
      if (/^plate_/.test(D.plate)) await st.admire(q, D.plate, !!D.hot);
      const e = await q.choice(T('¿Se lo come aquí o es para llevar?', 'Eating here or taking it away?'), [T('Aquí mismo, parado, como se debe', 'Right here, standing up, as it should be'), T('Para llevar', 'To take away')], { who, label: 'sabor:here', timeout: 15, fallback: 0 }); if (e === 1) { P.give?.(D.item, 1); if (yapa) P.heal?.(10); g.hud.toast(T(`${D.name.es}: va en tu mochila. Cúrate cuando quieras.`, `${D.name.en}: in your bag. Heal up whenever you like.`), { icon: 'food', kind: 'good' }); } else eatNow = D.item;
    });
    P.ent.lookAt = null; if (eatNow) { M.ate = (M.ate ?? 0) + 1; await eat(s, eatNow, { yapa }); g.addRep(st.at, .5, 'sabor'); }
  }
  /** the man who is not frying: three questions, one loudspeaker, one point of grammar. '' when nothing was bought */
  private async joke(s: Scr, st: Stall, say: (L: L) => Promise<void>): Promise<string> {
    const g = s.g, P: any = s.ctx.player, d = st.def, v = st.vendor!, M = mem(g), D = DISH[d.menu[0]], who = d.name; let got = '';
    await s.f.run('talk', async f => {
      const q = s.on(f), release = q.cine.take(); f.defer(release); f.defer(() => { v.a.expression = undefined; for (const u of st.guests) u.mode = 'chat'; }); st.empty();
      const near = () => q.cine.shot({ from: st.loc(1.75, 2.35, 1.72), to: st.loc(1.5, 2.2, 1.68), look: st.loc(-.02, -.3, 1.3), fov: 42, dur: 14, ease: 'out', clear: false, hand: .25 } as any);
      const laugh = () => { for (const u of st.guests) if (u.b.alive) { u.b.a.expression = 'happy'; u.b.a.play({ clip: `${u.b.a.sex}_gestic_laugh_loud`, loop: true, upper: true, fade: .25 }); } q.sfx('laugh_group', st.at, { gain: .6 }); };
      const ask = (n: number) => q.choice(T('Tú dices:', 'You say:'), [JOKE.asks[n], JOKE.leave], { who, label: 'sabor:joke' + n, timeout: 25, fallback: 1 }); near(); const old = M.loyal?.[d.id] ?? 0;
      if (!old) {
        await say(d.lines.hello[0]); if (await ask(0)) { await say(d.lines.bye); return; } st.deny(); await say(JOKE.one); v.a.stop(undefined, .3);
        if (await ask(1)) { await say(d.lines.bye); return; }
        // the sign in full, then his finger goes up
        q.cine.shot({ from: st.loc(.2, 4.6, 1.75), to: st.loc(.1, 4.1, 1.8), look: st.loc(0, 0, 2.5), fov: 44, dur: 6, ease: 'io', clear: false, hand: .2 } as any); await say(JOKE.two[0]); /* the sign, and then what it is about: a cold, empty pan */ q.cine.shot({ from: st.loc(-.95, .95, 1.55), to: st.loc(-.8, .8, 1.45), look: st.loc(-.42, .02, .94), fov: 38, dur: 2, ease: 'io', clear: false, hand: .15 } as any); await q.wait(1.6); near(); await say(JOKE.two[1]);
        const horn = attach(g, v.a, 'ph:megaphone', 'grip_r'), talk = `${v.a.sex}_cell_phone_talk_01`; f.defer(() => horn.remove()); v.a.play({ clip: talk, upper: true, loop: true, fade: .25 }); q.cine.shot({ from: st.loc(2.3, 2.6, 1.5), to: st.loc(2.0, 2.3, 1.55), look: st.loc(.75, .2, 2.8), fov: 48, dur: 7, ease: 'io', clear: false, hand: .5 } as any); for (const t of JOKE.shout) await st.aloud(f, t); laugh(); v.a.stop(talk, .3); horn.remove();
        const n = g.clock.day % Math.max(1, st.guests.length), w = st.guests[n], [ux, uz] = st.def.guests[n].at, o = Math.sign(ux); q.cine.shot({ from: st.loc(ux + .75 * o, uz - 1.75, 1.6), look: st.loc(ux - .1 * o, uz, 1.4), fov: 42, dur: 5, clear: false, hand: .3 } as any); if (w?.b.alive) await g.dialog.speak(f, w.b.a, g.hud.t(w.b.a.sex === 'f' ? T('Clienta', 'Customer') : T('Cliente', 'Customer')), JOKE.crowd[g.clock.day % JOKE.crowd.length]); near();
        if (await ask(2)) { await say(d.lines.bye); return; } for (const t of JOKE.three) await say(t);
      } else await say(d.lines.hello[1 + old % 2]);
      const e = effect(ITEMS[D.item]), k = await q.choice(T('¿Lo quieres?', 'Do you want it?'), [{ ...T(`${JOKE.buy.es} · ${soles(D.list)} · ${e.es}`, `${JOKE.buy.en} · ${soles(D.list)} · ${e.en}`), disabled: g.economy.worth < D.list }, JOKE.no], { who, label: 'sabor:joke3', timeout: 25, fallback: 1 }); if (k !== 0) { await say(g.economy.worth < D.list ? d.lines.broke : d.lines.bye); return; }
      if (!g.economy.add(-D.list, T(`${d.name}: ${D.name.es}`, `${d.name}: ${D.name.en}`))) { await say(d.lines.broke); return; } P.play?.(['pay_counter', 'give_item'], { upper: true, fade: .25 }); q.sfx('coins', v.pos, { gain: .5 }); s.ctx.events.emit('purchase', { item: D.item, price: D.list, shop: 'sabor:' + d.id, name: d.name, cat: 'food', by: P.ent } as any); (M.loyal ??= {})[d.id] = old + 1; if (old) await say(JOKE.again);
      const plate = attach(g, v.a, D.plate, 'grip_r', [0, .02, .06]); f.defer(() => plate.remove()); v.a.play({ clip: 'give_item', upper: true, fade: .25 }); q.sfx('dishes', st.at, { gain: .4 }); await q.wait(1.2); plate.remove(); await st.admire(q, D.plate, false); if (!old) { laugh(); await st.aloud(f, JOKE.sold); } await say(d.lines.serve[old % d.lines.serve.length]); got = D.item;
    }); P.ent.lookAt = null; return got;
  }
  /** price on the board, offer, counter-offer, last word. null: no sale */
  async haggle(q: Scr, st: Stall, id: string, loyal: number, say: (l: L) => Promise<void>): Promise<{ n: number; yapa: boolean } | null> {
    const g = this.g, D = DISH[id], d = st.def, v = st.vendor!, H = new Haggle({ list: D.list, floor: D.floor, loyal, late: st.late }); if (D.fixed) { if (g.economy.worth < H.list) { await say(d.lines.broke); return null; } return { n: H.list, yapa: false }; }
    const nice = (n: number) => T(`Te doy ${soles(n)}`, `I’ll give you ${soles(n)}`);
    for (let turn = 0; turn < 9; turn++) {
      const O = H.offers(), opts: any[] = [{ ...T(`Trato: ${soles(H.ask)}`, `Deal: ${soles(H.ask)}`), disabled: g.economy.worth < H.ask }], acts: (() => Answer)[] = [() => H.accept()]; for (const n of O) { opts.push({ ...nice(n), disabled: g.economy.worth < n }); acts.push(() => H.offer(n)); } if (!H.final && !H.rounds) { opts.push({ ...T('¿Y la yapa, casera?', 'And a little extra?'), es: d.vendor.sex === 'f' ? '¿Y la yapa, casera?' : '¿Y la yapa, casero?' }); acts.push(() => H.yapa()); } opts.push(T('Mejor sigo caminando', 'I’d rather keep walking')); acts.push(() => H.walk());
      const mood = H.mood === 'sonriente' ? T('de buen humor', 'in a good mood') : H.mood === 'tranquilo' ? T('pensándolo', 'thinking about it') : T('con el ceño fruncido', 'frowning');
      const k = await q.choice(H.final ? T(`${d.name} se planta en ${soles(H.ask)}.`, `${d.name} won’t go below ${soles(H.ask)}.`) : T(`Pide ${soles(H.ask)}, ${mood.es}. ¿Cuánto ofreces?`, `Asking ${soles(H.ask)}, ${mood.en}. What do you offer?`), opts, { who: d.name, label: 'sabor:haggle', timeout: 25, fallback: 0 }), was = H.patience, r = acts[k](), P: any = g.ctx.player;
      P.play?.(['$_gestic_talk_excited_01', '$_gestic_talk_neutral_01'], { upper: true, fade: .25 });
      if (r.k === 'deal') { v.a.expression = 'happy'; if (r.price < H.list) { const cut = H.list - r.price; await say(st.hers(d.lines.deal)); g.hud.toast(T(`Regateaste ${soles(cut)}.`, `You haggled ${soles(cut)} off.`), { kind: 'good', icon: 'bank' }); g.stat('regateos', 1); } return { n: r.price, yapa: !!r.yapa }; }
      if (r.k === 'gone') { v.a.expression = undefined; await say(d.lines.bye); return null; } if (r.k === 'no') { await say(d.lines.yapaNo); continue; }
      v.a.expression = (H.patience <= 1 ? 'disgust' : 'neutral') as any; if (r.k === 'last') { await say(k === opts.length - 1 ? pick(d.lines.back) : st.hers(d.lines.last)); continue; } await say(was - H.patience > 1 ? pick(d.lines.insult) : pick(d.lines.counter));
    } return null;
  }
}
const quietly = (p: Promise<any>) => { p.catch(() => { }); };
export const near = (a: V3Like, b: V3Like, r: number) => d2(a, b) < r;
