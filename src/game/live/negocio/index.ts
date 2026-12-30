// «Mi negocio»: the cart on the pavement that belongs to the player. The rules are in rules.ts; here it stands in the street, people come,
// one gives change, a helper takes over, and two men with a notebook drop by.
import type { Game } from '../../game';
import type { BarrioModule, BarrioService } from '../barrio';
import type { Body } from '../../cast';
import type { L, P3, PanelTab } from '../../types';
import type { StallDef } from '../sabor/menu';
import { Scr } from '../../script';
import { Panel } from '../../services';
import { sheet } from '../../dressing';
import { thing } from '../../acts/shapes';
import { quat } from '../../../core/math';
import { T, d2, soles, yawTo } from '../../util';
import { displayName } from '../../../player/identity';
import { Stall } from '../sabor/stalls';
import { DISH } from '../sabor/menu';
import { attach } from '../sabor/eat';
import { model, paint } from '../sabor/models';
import { brawl } from '../deuda/kit';
import { person } from '../deuda/people';
import { CHOOSE, HELP_LOOK, INSPECTOR, LOOKS, REG_LOOK, RIVAL, SAY, SPOTS, THIEF } from './text';
import * as R from './rules';

const pick = <X>(a: readonly X[]): X => a[Math.floor(Math.random() * a.length)];
const weather = (g: Game): R.Weather => { const w = String((g.ctx.env as any).weather ?? ''); return /garua|storm|rain/.test(w) ? 'wet' : /clear/.test(w) ? 'clear' : 'grey'; };
/** what the sign says */
export const signOf = (g: Game, b: R.Biz) => g.hud.t(R.signText(b, displayName(g.ctx)));
/** the picture of the front, in the player's own words and colours. It hangs in this world only: nothing of it goes to other players */
const front = (b: R.Biz, sign: string) => paint.own(sign.toUpperCase(), R.COATS[b.coat] ?? R.COATS[0]);
const rgb = (hex: string): [number, number, number] => [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }) as any;

export class Negocio implements BarrioService {
  stall: Stall | null = null; busy = false; private t = 0; private own: { remove(): void }[] = []; private pins = new Map<string, { remove(): void }>(); private key = ''; private flow: any = null; private raw: any = null; private state = R.empty(); private told = 0; private open = false; /** the second cart is the one we are at */ private second = false; /** real time was reckoned for this save */ private woke: any = null;
  constructor(readonly g: Game) { this.purse = { get money() { return g.economy.worth; }, pay: (n: number, why: L) => g.economy.add(-n, why), gain: (n: number, why: L) => { if (n > 0) g.economy.add(n, why); } }; }
  now = () => this.g.clock.minutes / 60;
  /** lives in the save file with the other activity data; read once, whatever it holds */
  get b(): R.Biz { const r = this.root; if (this.second && r.two) return r.two; this.second = false; return r; } private get other(): R.Biz | null { const r = this.root; return this.second && r.two ? r : r.two; }
  get root(): R.Biz { const D: any = this.g.acts?.data; if (!D) return this.state; if (!D.negocio || D.negocio !== this.raw) { this.state = R.read(D.negocio, SPOTS); if (!this.state.at) this.state.at = this.now(); this.raw = D.negocio = this.state; } return this.state; }
  get spot() { return SPOTS.find(s => s.id === this.b.spot) ?? SPOTS[0]; }
  readonly purse: R.Purse;
  private def(): StallDef {
    const { b, spot } = this, goods = R.TRADES[b.trade].goods.map(x => x.id), h = R.HELPERS.find(x => x.id === b.helper), sign = signOf(this.g, b);
    return { id: 'mio', kind: b.trade, name: h?.name ?? sign, sign, menu: goods, pos: spot.pos, yaw: spot.yaw, hours: [0, 24], mine: true, roof: b.stage === 2, coat: R.COATS[b.coat], alone: !h, vendor: h ? HELP_LOOK[h.id] : HELP_LOOK.yoni, prices: Object.fromEntries(goods.map(x => [x, R.priced(x, b.level[x] ?? 1)])),
      guests: h && R.stocked(b) ? [{ ...LOOKS[1], at: [-1.0, 1.5] }, { ...LOOKS[2], at: [2.0, 1.5], sit: b.stage === 2 }] : [], lines: { hello: [], counter: [], last: [], insult: [], deal: [], back: [], serve: [], cry: SAY.helper, bye: SAY.helper[0], broke: SAY.helper[0], yapaYes: SAY.helper[0], yapaNo: SAY.helper[0] } };
  }
  /** anything one can see from the street: when it changes the cart is dressed again */
  private look() { const { b } = this; return [b.stage, b.trade, b.spot, b.name, b.label, b.coat, b.awning, b.rain.dry && R.lasts(b.rain.until, b.at), b.helper, !!R.stocked(b), JSON.stringify(b.level)].join(); }

  private foot(b: R.Biz) { return (SPOTS.find(x => x.id === b.spot) ?? SPOTS[0]).foot; }
  /** where the carts of the player stand, for whoever looks for a free spot */
  stands() { const r = this.root; return !r.stage ? [] : (r.two ? [r, r.two] : [r]).map(b => { const q = SPOTS.find(x => x.id === b.spot) ?? SPOTS[0]; return { x: q.pos[0], z: q.pos[1], yaw: q.yaw }; }); }
  private at(b: R.Biz): P3 { const [x, z] = (SPOTS.find(q => q.id === b.spot) ?? SPOTS[0]).pos; return [x, this.g.ctx.world?.groundY?.(x, z) ?? 0, z]; }
  /** both carts live on, whichever one stands at */
  private pass() { const g = this.g, r = this.root, w = weather(g); for (const b of r.two ? [r, r.two] : [r]) { const n = b.news[0] ?? null; R.pass(b, this.now(), this.foot(b), w); if (b.news[0] && b.news[0] !== n && g.free) g.hud.notify(signOf(g, b), b.news[0], 'food'); } }
  update(dt: number) {
    const g = this.g; if (!g.started) return; this.stall?.tick(dt); if ((this.t -= dt) > 0) return; this.t = .5; const r = this.root; if (!r.stage) { if (this.stall || this.pins.size) this.lower(); return; }
    // the game was closed for a while: a helper went on without us, within reason
    const real = Date.now(); if (this.woke !== r) { this.woke = r; if (r.seen && !g.story.active) { let n = 0; for (const b of r.two ? [r, r.two] : [r]) n += R.away(b, real - r.seen, this.foot(b)); if (n > 0) g.hud.notify(signOf(g, r), T(`Mientras no jugabas entraron ${soles(n)} a la caja.`, `${soles(n)} came into the till while you weren’t playing.`), 'food'); } } r.seen = real;
    if (!this.busy) this.pass(); if (g.story.active) { this.lower(); return; }
    for (const [id, q] of this.pins) if (id !== r.spot + signOf(g, r) && id !== (r.two ? r.two.spot + signOf(g, r.two) : '')) { q.remove(); this.pins.delete(id); }
    for (const b of r.two ? [r, r.two] : [r]) { const id = b.spot + signOf(g, b); if (!this.pins.has(id)) this.pins.set(id, g.hud.blip({ pos: this.at(b), icon: 'food', color: 'green', label: T(`Tu negocio: ${signOf(g, b)}`, `Your business: ${signOf(g, b)}`) } as any)); }
    if (this.busy) return; if (r.two && !this.open) { const near = d2(this.at(r.two), g.pos) < d2(this.at(r), g.pos); if (near !== this.second) { this.lower(true); this.second = near; } }
    const { b } = this, d = d2(this.at(b), g.pos); if (this.stall && (this.key !== this.look() || d > 115)) this.lower(true); if (!this.stall && d < 85) this.raise();
    const T_ = d < 14 && g.free && !this.open && this.stall && !g.ctx.player?.vehicle && !(g.ctx.police?.level ?? 0) && /* with friends in the room the street leaves one alone */ !g.online?.active ? R.due(b, this.now(), g.clock.hour, weather(g)) : null; if (T_) void this.run(T_, s => this[T_](s));
  }
  private raise() {
    const g = this.g, c = g.ctx, { b } = this, s = this.stall = new Stall(g, this.def(), () => { }); s.raise(); if (!s.up) { this.stall = null; return; } this.key = this.look(); const q = quat.euler([0, 0, 0, 1], s.def.yaw, 0, 0);
    if (b.stage === 2) { const h = model(g, 'stand_own'); if (h) this.own.push(thing(g, h, s.at, q)); for (const f of [1, -1]) this.own.push(sheet(g, s.loc(0, f > 0 ? .838 : -1.278, 2.62), s.def.yaw + (f > 0 ? 0 : Math.PI), 2.5, .4, front(b, s.def.sign), { kind: 'matte', res: 420, dist: 120 })); const P: any = c.physics; if (P?.add) { const id = P.add({ shape: { type: 'box', half: [1.42, 1.1, .05] }, pos: s.loc(0, -1.22, 1.1), quat: q, motion: 'static', layer: 1, surface: 7 }); this.own.push({ remove: () => P.remove(id) }); } }
    else if (b.trade === 'emoliente') this.own.push(/* over the whole front panel of the city's own cart, inside its frame */ sheet(g, s.loc(0, .336, .64), s.def.yaw, 1.24, .48, front(b, s.def.sign), { kind: 'matte', res: 420, dist: 80 }));
    // what keeps the drizzle out: side curtains in the player's colours, or a week of blue plastic
    const dry = b.rain.dry && R.lasts(b.rain.until, b.at); if (b.stage === 1 && (b.awning || dry)) { const c = R.COATS[b.coat], [side, top, deep] = /* where the roof ends */ b.trade === 'emoliente' ? [.79, 1.9, .9] : [1, 2.11, 1.1]; for (const x of [1, -1]) for (const f of [0, Math.PI]) this.own.push(sheet(g, s.loc(x * (side + (f ? -.004 : .004)), 0, top - (b.awning ? .25 : .4)), s.def.yaw - x * Math.PI / 2 + f, deep, b.awning ? .5 : .8, (k, w, h) => { const n = 7; for (let i = 0; i < n; i++) { k.fillStyle = b.awning ? i % 2 ? c.ink : c.paper : i % 2 ? '#1d5fc4' : '#2a6fd6'; k.fillRect(w * i / n, 0, w / n + 1, h); } if (!b.awning) { k.strokeStyle = 'rgba(255,255,255,.28)'; k.lineWidth = h * .01; for (let i = 0; i < 9; i++) { k.beginPath(); k.moveTo(w * i / 8, 0); k.lineTo(w * (i / 8 - .1), h); k.stroke(); } } }, { kind: 'matte', res: 200, dist: 70 })); }
    const add = (pos: () => P3, label: () => L, act: () => void, on: () => boolean = () => true, r = 1.3) => { const i: any = c.ents.addInteraction({ pos, radius: r, priority: 1.1, get label() { return label(); }, key: 'use', enabled: () => g.free && !this.busy && !c.player?.vehicle && s.up && on(), action: act } as any); this.own.push({ remove: () => c.ents.removeInteraction(i) }); };
    add(() => s.counter, () => T(b.till >= 1 ? `Tu negocio · caja ${soles(b.till)}` : 'Tu negocio', b.till >= 1 ? `Your business · till ${soles(b.till)}` : 'Your business'), () => { void this.show(); }, undefined, 1.7);
    add(() => s.cook, () => T('Atender una hora', 'Serve for an hour'), () => this.run('shift', q => this.shift(q)), () => R.stocked(b) > 0 && b.permit > this.now() && !R.lasts(b.shut, this.now()), 1.25);
  }
  private lower(keep = false) { this.stall?.lower(); this.stall = null; for (const o of this.own.splice(0)) try { o.remove(); } catch { } if (!keep) { for (const q of this.pins.values()) q.remove(); this.pins.clear(); } }
  clear() { this.flow?.end('clear'); this.flow = null; this.busy = false; this.lower(); } reset() { this.clear(); this.raw = this.woke = null; this.second = false; } dispose() { this.clear(); if (live.get(this.g) === this) live.delete(this.g); }

  // ------------------------------------------------------------ the desk
  async show(): Promise<void> {
    const g = this.g; if (this.open || !g.started || g.downReason || this.busy) return; if (g.cine.active || g.story.active || g.acts.active || g.online?.racing) { g.hud.toast(T('Termina primero lo que estás haciendo.', 'Finish what you are doing first.'), { icon: 'food' }); return; }
    this.open = true; const ph: any = (g.ctx.ui as any)?.phone; if (ph?.isOpen) ph.close?.(); this.pass(); let turn = false;
    const make = (): PanelTab[] => R.desk(this.b, this.purse, SPOTS, displayName(g.ctx), this.other).map(s => ({ id: s.id, title: s.title, items: s.rows.map(r => ({ id: r.id, name: r.name, desc: r.desc, price: r.price, tag: r.tag, disabled: r.off, swatch: r.swatch ? rgb(r.swatch) : undefined, kind: r.swatch ? 'paint' : r.id === 'write' || r.id === 'name' ? 'book' : s.id === 'goods' || s.id === 'buy' ? 'food' : 'action' })) as any }));
    const act = async (id: string) => {
      const { b } = this, was = b.stage; if (id === 'sell' && !await g.hud.confirm(T('¿Vender de verdad?', 'Really sell it?'), undefined, undefined, true)) return { ok: false, msg: T('Bien pensado.', 'Good thinking.') };
      let r = R.press(b, id, this.purse, SPOTS, this.now(), undefined, this.other); if (r.write) { const t = await this.write(b); r = t === null ? { ok: true, msg: T('Se queda como está.', 'It stays as it is.') } : R.rename(b, t); }
      if (r.ok) g.ctx.audio?.play?.(id === 'take' ? 'cash_register' : 'coins', { gain: .4, bus: 'ui' } as any); if (r.go) this.lead(r.go); if (r.turn) { turn = !r.close; this.second = !this.second && !!this.root.two; }
      if (r.ok && !was && b.stage) { this.woke = b; b.seen = Date.now(); g.addRespect(2); g.stat('negocio', 1); void g.hud.card({ title: T(signOf(g, b), signOf(g, b)), sub: T('Tu propio negocio. Cuatro ruedas y ningún jefe.', 'Your own business. Four wheels and no boss.'), kind: 'place', dur: 4.5 } as any); } return { ok: r.ok, msg: r.msg, close: r.close || r.turn };
    };
    try { do { if (turn) this.lower(true); /* the other cart is another cart */ turn = false; const { b } = this; await g.hud.panel(new Panel(g, 'negocio', 'property', b.stage ? signOf(g, b) : g.hud.t(T('Mi negocio', 'My business')), b.stage ? this.spot.name : T('Empieza con una carretilla', 'Start with a cart'), make, act, { color: b.stage ? rgb(R.COATS[b.coat].paper) : [.05, .32, .2], greeting: b.stage ? T(`Caja: ${soles(b.till)}. Fama: ${Math.round(b.fame)} de 100.`, `Till: ${soles(b.till)}. Reputation: ${Math.round(b.fame)} of 100.`) : T('Nadie nace con esquina. Se compra una rueda y se empieza.', 'Nobody is born with a corner. You buy a wheel and start.') })); } while (turn && g.started && !g.downReason); } finally { this.open = false; }
  }
  /** one line to write on; null: thought better of it */
  private async write(b: R.Biz): Promise<string | null> { const u: any = this.g.ctx.ui; if (!u?.layers) return null; const { SignSheet } = await import('./sign'); return await new SignSheet(u, b.label, R.SIGN_MAX).ask(); }
  private lead(s: R.Spot) { const g = this.g, m: any = (g.ctx.ui as any)?.map; if (m?.setWaypoint) m.setWaypoint([...s.pos]); else (g.hud as any).gps?.([s.pos[0], 0, s.pos[1]]); }

  // ------------------------------------------------------------ scenes at the cart
  private run(id: string, f: (s: Scr) => Promise<void>): Promise<void> {
    const g = this.g; if (this.busy || !g.free || !this.stall || g.online?.racing) return Promise.resolve(); this.busy = true; g.holds.add('negocio'); const st = this.stall;
    return new Promise(done => { const w = this.flow = g.spawnFlow('negocio ' + id, async w => { const s = new Scr(g, 'negocio:' + id, w); w.defer(() => { /* broken off: nobody stays rooted to the counter */ if (w.why !== 'done') { let n = 0; for (const b of ((s as any).people as Map<string, Body>).values()) if (b.alive && !b.a.ragdoll && d2(b.pos, st.at) < 12) { b.gaze(null); const k = n++; void b.goTo(st.loc((k % 2 ? -1 : 1) * 40, 4 + k), { speed: 1.5 }); } } s.cleanup(true); }); w.every(() => { if (g.downReason || g.story.active || g.online?.racing) { w.end('interrupted'); return false; } }); await f(s); }); w.defer(() => { g.holds.delete('negocio'); this.busy = false; st.taken = false; if (this.flow === w) this.flow = null; done(); }); });
  }
  private say(s: Scr, b: Body | null, name: string, t: L) { return this.g.dialog.speak(s.f, b?.a ?? null, name, t, {} as any); }

  /** an hour behind the cart: order, plate, note, change */
  private async shift(s: Scr) {
    const g = s.g, c = s.ctx, P: any = c.player, st = this.stall!, { b } = this, spot = this.spot, face = spot.yaw, S = new R.Shift(b, spot.foot, g.clock.hour, weather(g)), at0 = this.now(); if (!S.total) { g.clock.advanceTo((at0 + 1) % 24); b.at = Math.max(b.at, Math.min(this.now(), at0 + 1)); g.hud.toast(T('Una hora entera y no se paró nadie. Prueba otra hora, otro precio u otra esquina.', 'A whole hour and nobody stopped. Try another hour, another price or another corner.'), { icon: 'food', kind: 'bad' }); return; } st.taken = true; const helper = st.vendor; st.idleHands(); if (helper) helper.put(st.loc(-1.35, -.8, 0), face);
    void P.goTo?.(st.cook, { yaw: face, stop: .15, speed: 1.4, timeout: 3 }); await s.f.poll(() => d2(P.pos, st.cook) < .4 || s.f.t > 2.6, 'behind the cart'); if (d2(P.pos, st.cook) > .8) await g.teleport(st.cook, face); /* something stood in the way */ P.lock?.('negocio'); s.f.defer(() => { P.unlock?.('negocio'); g.hud.bar(null); P.ent.lookAt = null; P.unplay?.(.3); }); P.ent.yaw = face;
    const front = st.loc(.1, 1.15), y = st.at[1], fame = b.fame; /* the stand has a back wall */ const back = b.stage === 2 ? -1.1 : -2; let n = 0, cust: Body | null = null, last: Promise<unknown> = Promise.resolve(); /* the last word is said on the way out: the next customer is already coming */
    await s.f.run('shift', async f => {
      const q = s.on(f), off = q.cine.take(); f.defer(off); const wide = () => q.cine.shot({ from: st.loc(-1.5, back, 1.95), to: st.loc(-1.3, back + .12, 1.9), look: st.loc(.15, 1.05, 1.28), fov: 46, dur: 16, ease: 'out', clear: false, hand: .2 } as any), them = () => q.cine.shot({ from: st.loc(.62, -.95, 1.62), look: st.loc(.1, 1.15, 1.5), fov: 38, dur: 14, clear: false, hand: .2 } as any); wide();
      for (let k = S.next(); k; k = S.next()) {
        const L_ = k.reg ? REG_LOOK[k.reg] : LOOKS[(k.who + n) % LOOKS.length], side = n % 2 ? 1 : -1, from = st.loc(side * 6.5, 2.4), w = cust = q.npc('cust' + n, 'negocio_cust' + n, [from[0], y, from[2]], yawTo(from, front), { ...L_, age: 'adult' } as any), name = g.hud.t(k.reg ? R.WHO[k.reg] : L_.sex === 'f' ? T('Clienta', 'Customer') : T('Cliente', 'Customer')); n++; g.hud.bar({ v: n / S.total, ...T(`Cliente ${n} de ${S.total}${S.row > 1 ? ` · ${S.row} perfectos seguidos` : ''}`, `Customer ${n} of ${S.total}${S.row > 1 ? ` · ${S.row} perfect in a row` : ''}`) });
        await q.go(w, front, { speed: 1.7, yaw: face + Math.PI } as any); w.gaze(P.ent); P.ent.lookAt = [w.pos[0], w.pos[1] + 1.5, w.pos[2]]; them(); await last; await this.say(q, w, name, k.ask); const bye = (l: L) => { last = this.say(q, w, name, l).catch(() => { }); }; const leave = () => { w.gaze(null); void w.goTo(st.loc(side * (18 + n * 2.5), 3.4), { speed: 1.5 }); /* well away: nobody stands around next to the cart */ };
        if (k.bid) { const { offer } = k.bid, sum = k.sum; await this.say(q, w, name, pick(SAY.bid)); const a = await q.choice(CHOOSE.bid(sum, offer), CHOOSE.bidOpt(sum, offer), { who: name, label: 'negocio:bid', timeout: 14, fallback: 1 }), stay = S.haggle((['firm', 'half', 'yes'] as const)[a] ?? 'half'); if (!stay) { bye(pick(SAY.firmGo)); leave(); wide(); continue; } await this.say(q, w, name, pick(a === 0 ? SAY.firmOk : a === 2 ? SAY.giveIn : SAY.half)); }
        let given = false, lost = false; const t0 = g.time; const plates = k.plates.map((p, i) => ({ p, i })); while (!given && !lost) { const a = await q.choice(CHOOSE.plate, plates.map(x => { const t = R.spoken(x.p); return T(t.es, t.en); }), { who: name, label: 'negocio:plate', timeout: 16, fallback: -1 as any }); if (a < 0 || a >= plates.length) { lost = true; break; } if (S.serve(plates[a].i)) given = true; else { w.a.expression = 'disgust' as any; plates.splice(a, 1); await this.say(q, w, name, pick(k.usual ? SAY.regBad : SAY.wrong)); w.a.expression = undefined; } }
        if (lost) { S.lose(); bye(SAY.gone[0]); leave(); wide(); continue; }
        const dish = DISH[k.lines[0].id], plate = attach(g, P.ent, dish?.plate ?? 'cup', 'grip_r', [0, .02, .06]); P.play?.(['give_item'], { upper: true, fade: .25 }); q.sfx('dishes', st.at, { gain: .4 }); await q.wait(1); plate.remove();
        if (k.tab) { const a = await q.choice(T('¿Le fías?', 'Give credit?'), CHOOSE.tab, { who: name, label: 'negocio:tab', timeout: 15, fallback: 1 }); S.tab(a === 0); bye((a === 0 ? SAY.tabYes : SAY.tabNo)[0]); leave(); wide(); continue; }
        w.a.play({ clip: 'give_item', upper: true, fade: .25 }); const a = await q.choice(CHOOSE.change(k.sum, k.note), k.changes.map(CHOOSE.back), { who: name, label: 'negocio:change', timeout: 16, fallback: 0 }), r = S.pay(k.changes[a] ?? k.changes[0], g.time - t0 < 11); q.sfx('coins', st.at, { gain: .5 }); w.a.expression = (r.k === 'short' ? 'disgust' : 'happy') as any; bye(pick(r.k !== 'exact' ? SAY[r.k] : k.reg && Math.random() < .7 ? SAY.regOk[k.reg] : r.tip ? SAY.tip : SAY.exact));
        const bad = S.complaint(); if (bad) { await last; w.a.expression = 'disgust' as any; await this.say(q, w, name, pick(SAY[bad])); const x = await q.choice(CHOOSE.sorry, [CHOOSE.sorryOpt[0], { ...CHOOSE.sorryOpt[1], disabled: !b.stock[k.lines[0].id] }, CHOOSE.sorryOpt[2]], { who: name, label: 'negocio:sorry', timeout: 14, fallback: 2 }), how = (['back', 'again', 'no'] as const)[x] ?? 'no'; S.settle(how); bye(pick(how === 'back' ? SAY.back : how === 'again' ? SAY.again : SAY.sorry)); } leave(); wide(); await q.wait(.3);
      }
      await last; await q.wait(.6);
    });
    g.hud.bar(null); void cust; /* one hour in all, whatever part of it the customers took */ if (this.now() < at0 + 1) g.clock.advanceTo((at0 + 1) % 24); b.at = Math.max(b.at, Math.min(this.now(), at0 + 1)); const up = Math.round(b.fame - fame); g.stat('negocio_turnos', 1); if (S.good === S.total && S.total > 2) g.addRep(st.at, 1, 'negocio');
    g.hud.toast(T(`Atendiste a ${S.good} de ${S.n}. ${soles(S.earned)} a la caja${S.tips ? `, ${soles(S.tips)} de propina` : ''}${S.best > 2 ? `, ${S.best} perfectos seguidos` : ''}. Fama ${up >= 0 ? '+' : ''}${up}.`, `You served ${S.good} of ${S.n}. ${soles(S.earned)} into the till${S.tips ? `, ${soles(S.tips)} of it tips` : ''}${S.best > 2 ? `, ${S.best} perfect in a row` : ''}. Reputation ${up >= 0 ? '+' : ''}${up}.`), { icon: 'bank', kind: S.good * 2 >= S.n ? 'good' : 'bad' });
  }

  /** the two of the notebook, this time at the player's own, invented business */
  private async cupo(s: Scr) {
    const g = s.g, st = this.stall!, { b } = this, names = { cobra: 'Cobrador', cobra2: g.hud.t(T('El otro', 'The other one')) }; st.taken = true; const p = (x: number, z: number) => st.loc(x, z, 0), one = person(s, 'cobra', p(-7, 2.6), st.def.yaw + 1), two = person(s, 'cobra2', p(-8.1, 3.2), st.def.yaw + 1);
    await Promise.all([s.go(one, p(.2, 1.35), { speed: 1.5, yaw: st.def.yaw + Math.PI } as any), s.go(two, p(-1.1, 1.8), { speed: 1.45, yaw: st.def.yaw + Math.PI - .4 } as any)]); one.gaze(s.me); two.gaze(s.me); const got: { k: R.Answer } = { k: 'close' };
    await s.f.run('talk', async f => { const q = s.on(f), off = q.cine.take(); f.defer(off); q.cine.shot({ from: st.loc(1.9, b.stage === 2 ? -1.05 : -1.5, 1.7), to: st.loc(1.7, b.stage === 2 ? -.9 : -1.3, 1.66), look: st.loc(-.3, 1.4, 1.4), fov: 44, dur: 12, ease: 'out', clear: false, hand: .3 } as any); await this.say(q, one, names.cobra, SAY.cupo[0]); await this.say(q, two, names.cobra2, SAY.cupo[1]);
      const O = CHOOSE.cupoOpt, ks: R.Answer[] = ['pay', 'film', 'step', 'close'], a = await q.choice(CHOOSE.cupo, ks.map(x => ({ ...O[x], disabled: x === 'pay' && g.economy.worth < R.CUPO })), { who: names.cobra, label: 'negocio:cupo', timeout: 18, fallback: 3 }); const k = got.k = ks[a] ?? 'close';
      if (k === 'film') { const clip = `${s.me.sex}_cell_phone_talk_01`; s.me.play({ clip, upper: true, loop: true, fade: .25 }); await this.say(q, two, names.cobra2, SAY.cupoFilm[0]); s.me.stop(clip, .3); } else await this.say(q, one, names.cobra, (k === 'pay' ? SAY.cupoPay : k === 'step' ? SAY.cupoStep : SAY.cupoRun)[0]); });
    const { k } = got; let won = false; if (k === 'step') { const police: any = s.ctx.police; police?.suspend?.(true); s.f.defer(() => police?.suspend?.(false)); s.f.defer(() => { if (g.goal?.es === 'Defiende tu puesto') g.setGoal(null); /* a mission that broke in keeps its own */ }); /* down, or gone: the other two help themselves */ let settled = false; s.f.defer(() => { if (!settled) this.tell(R.cupo(b, 'step', this.now(), this.purse, false)); }); await brawl(s, [one, two], T('Defiende tu puesto', 'Defend your stand'), { hp: 75 }); settled = won = true; g.addRespect(1); }
    this.tell(R.cupo(b, k, this.now(), this.purse, won)); g.addRep(st.at, k === 'step' ? 5 : k === 'film' ? 3 : -1, 'deuda'); if (k !== 'step') for (const x of [one, two]) { x.gaze(null); void x.goTo(p(-22, x === one ? 3 : 4.2), { speed: k === 'film' ? 3.4 : 1.7 }); } await s.wait(2.4);
  }
  /** somebody walks up to the counter and is looked at from behind the cart */
  private async comes(s: Scr, key: string, look: any, name: string, from: P3, to: P3) { const st = this.stall!; const w = s.npc(key, 'negocio_' + key, from, yawTo(from, st.counter), { ...look, name } as any); await s.go(w, to, { speed: 1.6, yaw: st.def.yaw + Math.PI } as any); w.gaze(s.me); return w; }
  private over(q: Scr) { const st = this.stall!, z = this.b.stage === 2 ? -1.05 : -1.5; q.cine.shot({ from: st.loc(1.9, z, 1.7), to: st.loc(1.7, z + .15, 1.66), look: st.loc(-.1, 1.35, 1.4), fov: 44, dur: 12, ease: 'out', clear: false, hand: .3 } as any); }
  private async inspector(s: Scr) {
    const st = this.stall!, g = s.g, { b } = this, name = g.hud.t(T('Fiscalizadora', 'City inspector')); st.taken = true; const i = await this.comes(s, 'insp', INSPECTOR, name, st.loc(7, 2.6), st.loc(.3, 1.3)); let how: 'renew' | 'pack' = 'pack';
    await s.f.run('talk', async f => { const q = s.on(f), off = q.cine.take(); f.defer(off); this.over(q); await this.say(q, i, name, SAY.insp[0]); if (b.permit > this.now()) { await this.say(q, i, name, SAY.inspOk[0]); return; } await this.say(q, i, name, SAY.inspBad[0]); const a = await q.choice(CHOOSE.insp, [{ ...CHOOSE.inspOpt[0], disabled: g.economy.worth < R.PERMIT + R.FINE }, CHOOSE.inspOpt[1]], { who: name, label: 'negocio:insp', timeout: 18, fallback: 1 }); how = a === 0 ? 'renew' : 'pack'; await this.say(q, i, name, how === 'renew' ? SAY.inspNew : SAY.insp2); });
    this.tell(R.inspector(b, this.now(), this.purse, how)); i.gaze(null); void i.goTo(st.loc(-20, 3), { speed: 1.5 }); await s.wait(2);
  }
  /** a man with the same idea */
  private async rival(s: Scr) {
    const st = this.stall!, g = s.g, { b } = this, name = g.hud.t(T('El colega', 'The colleague')); st.taken = true; const i = await this.comes(s, 'rival', RIVAL, name, st.loc(-7, 2.8), st.loc(-.2, 1.35)); let how: 'share' | 'cheap' | 'wait' = 'wait';
    await s.f.run('talk', async f => { const q = s.on(f), off = q.cine.take(); f.defer(off); this.over(q); await this.say(q, i, name, SAY.rival[0]); how = (['share', 'cheap', 'wait'] as const)[await q.choice(CHOOSE.rival, CHOOSE.rivalOpt, { who: name, label: 'negocio:rival', timeout: 18, fallback: 2 })] ?? 'wait'; await this.say(q, i, name, (how === 'share' ? b.fame >= 45 ? SAY.rivalShare : SAY.rivalNo : how === 'cheap' ? SAY.rivalWar : SAY.rivalWait)[0]); });
    this.tell(R.rival(b, how, this.now())); i.gaze(null); void i.goTo(st.loc(-22, 6), { speed: 1.5 }); await s.wait(2);
  }
  /** the first wet day of a wet week */
  private async rain(s: Scr) {
    const st = this.stall!, g = s.g, { b } = this, me = displayName(g.ctx); st.taken = true; let a = 2;
    await s.f.run('talk', async f => { const q = s.on(f), off = q.cine.take(); f.defer(off); q.cine.shot({ from: st.loc(2.6, 3.6, 1.5), to: st.loc(2.2, 3.2, 1.6), look: st.loc(0, 0, 1.7), fov: 46, dur: 12, ease: 'io', clear: false, hand: .3 } as any); await g.dialog.speak(q.f, s.me, me, SAY.rain[0], { gestures: false } as any); const w = g.economy.worth; a = await q.choice(CHOOSE.rain, [{ ...CHOOSE.rainOpt[0], disabled: w < R.AWNING }, { ...CHOOSE.rainOpt[1], disabled: w < R.PLASTIC }, CHOOSE.rainOpt[2]], { who: me, label: 'negocio:rain', timeout: 20, fallback: 2 }); });
    this.tell(R.rain(b, (['awning', 'plastic', 'wait'] as const)[a] ?? 'wait', this.now(), this.purse));
  }
  /** a hand in the till. Whoever runs has to catch him; whoever leaves in the middle has let him go */
  private async thief(s: Scr) {
    const st = this.stall!, g = s.g, { b } = this, name = g.hud.t(T('Apurado', 'Man in a hurry')), side = Math.random() < .5 ? 1 : -1; st.taken = true; let done = false; const settle = (a: 'run' | 'shout' | 'leave', won = false) => { if (done) return; done = true; this.tell(R.thief(b, a, this.now(), won)); }; s.f.defer(() => settle('leave'));
    const i = await this.comes(s, 'thief', THIEF, name, st.loc(side * 7, 2.2), st.loc(side * .75, 1.05)); let a = 2; s.sfx('cash_register', st.at, { gain: .5 }); this.say(s, i, name, SAY.thief[0]).catch(() => { }); i.gaze(null); /* away from the player, never past them: whoever stands still catches nobody */ const face = this.spot.yaw, out = (i.pos[0] - g.pos[0]) * Math.cos(face) - (i.pos[2] - g.pos[2]) * Math.sin(face) < 0 ? -1 : 1, away = (k: number, speed: number) => i.goTo(st.loc(out * k, 3 + k * .12), { speed }); void away(26, 3.2);
    a = await s.choice(CHOOSE.thief, CHOOSE.thiefOpt, { who: name, label: 'negocio:thief', timeout: 6, fallback: 2 });
    if (a === 1) { await g.dialog.speak(s.f, s.me, displayName(g.ctx), SAY.shout, {} as any); settle('shout'); } else if (a === 0) {
      s.goal('Alcanza al ladrón', 'Catch the thief'); s.f.defer(() => { if (g.goal?.es === 'Alcanza al ladrón') g.setGoal(null); /* a mission that broke in keeps its own */ }); const pin = s.blip({ pos: () => i.pos, icon: 'enemy', color: 'coral' }); void away(75, 4.1); let t = 0, won = false; await s.f.poll(dt => { t += dt; won = t > 1.4 /* he gets his first steps */ && d2(i.pos, g.pos) < 1.7 || !i.alive || !!i.a.ragdoll || (i.a.hp ?? 100) < 80; return won || t > 26 || t > 3 && d2(i.pos, g.pos) > 48; }, 'thief'); s.goal(null); pin.remove();
      if (won && i.alive && !i.a.ragdoll) { i.stop(); i.gaze(s.me); await this.say(s, i, name, SAY.caught[0]); } settle('run', won); } else settle('leave');
    if (i.alive && !i.a.ragdoll) { i.gaze(null); void i.goTo(st.loc(out * 110, 8), { speed: 3.4 }); } await s.wait(1.6);
  }
  private tell(r: R.Result) { this.told++; this.g.hud.toast(r.msg, { icon: 'food', kind: r.ok ? 'good' : 'bad' }); }
}
const live = new WeakMap<Game, Negocio>();
export const service = (g: Game): Negocio => { let s = live.get(g); if (!s) live.set(g, s = new Negocio(g)); return s; };
/** the button on the phone */
/** for the list of what one owns: null without a business */
export function ownBusiness(g: Game): { name: string; where: L; till: number; open(): void } | null { if (!g?.started) return null; const N = service(g), b = N.root; return b.stage ? { name: signOf(g, b), where: (SPOTS.find(s => s.id === b.spot) ?? SPOTS[0]).name, till: Math.floor(b.till + (b.two?.till ?? 0)), open: () => openBusiness(g) } : null; }
export function openBusiness(g: Game): void { void service(g).show(); }
export const negocio: BarrioModule = { mount: g => service(g) };
