// Food to wherever you are: the order on the phone, a courier with an orange box who really rides there, a bag handed over, a tip or not.
import type { V3Like, Vehicle } from '../../../core/types';
import type { Game } from '../../game';
import type { Body } from '../../cast';
import type { L, P3, PanelItem, PanelTab } from '../../types';
import { Scr } from '../../script';
import { ITEMS } from '../../items';
import { Panel } from '../../services';
import { helmet } from '../../../ai/traffic/gear';
import { T, ahead, d2, soles, yawTo } from '../../util';
import { CARTA, DISH, FEE, MAX_UNITS, STALLS, hoursOf, openAt, total } from './menu';
import { effect } from './food';
import { recorded } from '../spoken';
import { HELLO, NOTIP, THANKS } from './lines';
import { attach, eat } from './eat';
import { mem } from './stalls';

export type OrderState = 'idle' | 'cooking' | 'riding' | 'walking' | 'handing' | 'leaving';
export interface Order { items: Map<string, number>; paid: number }
const COURIERS: { name: string; sex: 'm' | 'f'; model: string; seed: number; palette: any; hat: number }[] = [
  { name: 'Yerson', sex: 'm', model: 'm_adult_17', seed: 9401, palette: { upper: 'orange', lower: 'black_denim' }, hat: 1 },
  { name: 'Marisol', sex: 'f', model: 'f_adult_07', seed: 9402, palette: { upper: 'orange', lower: 'black_denim' }, hat: 3 },
  { name: 'Wilmer', sex: 'm', model: 'm_adult_11', seed: 9403, palette: { upper: 'orange', lower: 'charcoal' }, hat: 2 },
];

const far = (d: number) => d < 1000 ? Math.max(10, Math.round(d / 10) * 10) + ' m' : (d / 1000).toFixed(1) + ' km';
/** every cart of the street, open ones first, nearest first */
export const nearby = (g: Game) => STALLS.map(def => ({ def, open: openAt(def, g.clock.hour), d: d2([def.pos[0], 0, def.pos[1]], g.pos) })).sort((a, b) => +b.open - +a.open || a.d - b.d);

export class Delivery {
  state: OrderState = 'idle'; order_: Order | null = null; rider: Body | null = null; bike: Vehicle | null = null; private flow: any = null; private cart = new Map<string, number>(); private open = false; private paidOut = false; private n = 0; private hail = false;
  constructor(readonly g: Game) { }
  get busy() { return this.state !== 'idle' && this.state !== 'leaving'; }
  price = (id: string) => ITEMS[id]?.price ?? 0;
  /** metres between the courier and the lead, null when nobody is on the way */
  get left(): number | null { const p = this.state === 'riding' && this.bike && !this.bike.removed ? this.bike.pos : this.rider?.pos; return p && this.busy ? d2(p, this.g.pos) : null; }
  status(): L { const m = this.left; switch (this.state) { case 'cooking': return T('En la cocina', 'In the kitchen'); case 'riding': return m === null ? T('En camino', 'On the way') : T(`En camino, a ${Math.round(m / 10) * 10} m`, `On the way, ${Math.round(m / 10) * 10} m away`); case 'walking': case 'handing': return T('Ya llegó. Búscalo.', 'Here already. Look around.'); default: return T('Sin pedidos', 'No orders'); } }

  // ------------------------------------------------------------ the app
  /** opens the ordering screen; the button on the phone calls this */
  async show(): Promise<void> {
    const g = this.g, H = g.hud; if (this.open || !g.started || g.downReason) return; if (!this.busy && (g.cine.active || g.story.active || g.acts.active)) { H.toast(T('Termina primero lo que estás haciendo. El hambre espera.', 'Finish what you are doing first. Hunger can wait.'), { icon: 'food' }); return; }
    this.open = true; const ph: any = (g.ctx.ui as any)?.phone; if (ph?.isOpen) ph.close?.(); const units = () => [...this.cart.values()].reduce((a, b) => a + b, 0), full = T(`Máximo ${MAX_UNITS} por pedido. La caja es una caja, no un baúl.`, `${MAX_UNITS} per order at most. The box is a box, not a trunk.`);
    const dish = (id: string): PanelItem => { const d = ITEMS[id], n = this.cart.get(id) ?? 0; return { id: 'add:' + id, name: d.name, desc: d.desc, price: d.price, kind: 'food' as any, tag: n ? T(`${n} en tu pedido`, `${n} in your order`) : T(effect(d).es, effect(d).en), disabled: units() >= MAX_UNITS ? full : undefined }; };
    const make = (): PanelTab[] => {
      if (this.busy) return [{ id: 'now', title: T('Tu pedido', 'Your order'), items: [{ id: 'state', name: this.status(), desc: this.rider ? T(`Lo trae ${this.who.name} en moto, con la caja naranja atrás.`, `${this.who.name} is bringing it by motorbike, orange box on the back.`) : T('Todavía suena la sartén.', 'The pan is still sizzling.'), kind: 'action' }, { id: 'here', name: T('Estoy en otro sitio: que venga aquí', 'I’ve moved: come here instead'), kind: 'action', disabled: this.state === 'riding' ? undefined : T('Todavía no hace falta.', 'No need yet.') }, { id: 'cancel', name: T('Cancelar y recuperar el dinero', 'Cancel and get your money back'), kind: 'action', disabled: this.state === 'cooking' ? undefined : T('Ya salió. Lo que sale, llega.', 'It has left. What leaves, arrives.') }] }];
      const sum = total(this.cart, this.price), mine: PanelItem[] = [...this.cart].map(([id, n]) => ({ id: 'del:' + id, name: T(`Quitar 1 · ${ITEMS[id].name.es}`, `Remove 1 · ${ITEMS[id].name.en}`), desc: T(`Llevas ${n}.`, `You have ${n}.`), price: this.price(id) * n, kind: 'action' as any })); mine.push({ id: 'pay', name: T('Pedir ahora', 'Order now'), desc: T(`Incluye ${soles(FEE)} de envío. Llega hasta donde estés.`, `Includes ${soles(FEE)} delivery. It comes to wherever you are.`), price: sum || undefined, kind: 'action', disabled: !units() ? T('Primero elige algo rico.', 'Pick something tasty first.') : g.economy.worth < sum ? T('No te alcanza.', 'You can’t afford it.') : undefined });
      return [{ id: 'calle', title: T('En la calle', 'On the street'), items: nearby(g).map(({ def, open, d }): PanelItem => ({ id: 'go:' + def.id, name: T(`${def.name} · ${def.sign.replace(def.name, '').replace(/^ · | · $/g, '').trim() || ITEMS[DISH[def.menu[0]].item].name.es}`, `${def.name} · ${ITEMS[DISH[def.menu[0]].item].name.en}`), desc: T(def.menu.map(x => ITEMS[DISH[x].item].name.es).join(', ') + '. ' + hoursOf(def).es, def.menu.map(x => ITEMS[DISH[x].item].name.en).join(', ') + '. ' + hoursOf(def).en), kind: 'action', tag: open ? T(`abierto, a ${far(d)}`, `open, ${far(d)}`) : T('cerrado', 'closed') })) }, { id: 'plato', title: T('Platos', 'Dishes'), items: CARTA.filter(c => c.tab === 'plato' && ITEMS[c.id]).map(c => dish(c.id)) }, { id: 'antojo', title: T('Antojos', 'Cravings'), items: CARTA.filter(c => c.tab === 'antojo' && ITEMS[c.id]).map(c => dish(c.id)) }, { id: 'mio', title: T('Tu pedido', 'Your order'), items: mine }];
    };
    const act = (id: string) => { const [k, x] = id.split(':'); if (k === 'go') { const s = STALLS.find(q => q.id === x); if (!s) return { ok: false, msg: T('Ya no está.', 'It’s gone.') }; const m: any = (g.ctx.ui as any)?.map, y = g.ctx.world?.groundY?.(s.pos[0], s.pos[1]) ?? 0; if (m?.setWaypoint) m.setWaypoint([s.pos[0], s.pos[1]]); else g.hud.gps?.([s.pos[0], y, s.pos[1]]); return { ok: true, msg: T(`Ruta marcada: ${s.name}. Atiende ${hoursOf(s).es}.`, `Route set: ${s.name}. Open ${hoursOf(s).en}.`), close: true }; } if (k === 'add' && ITEMS[x]) { this.cart.set(x, (this.cart.get(x) ?? 0) + 1); return { ok: true, msg: T(`${ITEMS[x].name.es}: al pedido. Van ${soles(total(this.cart, this.price))} con envío.`, `${ITEMS[x].name.en}: added. ${soles(total(this.cart, this.price))} so far, delivery included.`) }; } if (k === 'del') { const n = (this.cart.get(x) ?? 0) - 1; if (n > 0) this.cart.set(x, n); else this.cart.delete(x); return { ok: true, msg: T('Quitado.', 'Removed.') }; } if (k === 'pay') { const ok = this.place(this.cart); return ok ? { ok: true, msg: T('Pedido confirmado. Quédate por ahí.', 'Order confirmed. Stay around.'), close: true } : { ok: false, msg: T('No se pudo cobrar.', 'The payment didn’t go through.') }; } if (k === 'here') { this.hail = true; return { ok: true, msg: T('Avisado. Cambia de rumbo.', 'Told. Changing course.'), close: true }; } if (k === 'cancel') return this.cancel() ? { ok: true, msg: T('Cancelado. Te devolvimos todo.', 'Cancelled. Fully refunded.'), close: true } : { ok: false, msg: T('Ya salió.', 'It has already left.') }; return { ok: true, msg: this.status() }; };
    const greet = () => units() ? T(`Van ${soles(total(this.cart, this.price))} con envío. Se paga en «Tu pedido».`, `${soles(total(this.cart, this.price))} so far, delivery included. Pay under “Your order”.`) : T('¿Qué se te antoja?', 'What are you craving?'); const panel: Panel = new Panel(g, 'sabor_pedido', 'property', 'Vuela Vuela Sabor', T('Del fogón a donde estés', 'From the stove to wherever you are'), make, id => { const r = act(id); if (!this.busy) panel.greeting = greet(); return r; }, { color: [.86, .2, .02], greeting: this.busy ? this.status() : greet() }); try { await g.hud.panel(panel); } finally { this.open = false; }
  }
  /** takes the money and sends somebody. false: not enough, or one is already on the way */
  place(cart: Map<string, number>): boolean {
    const g = this.g, items = new Map([...cart].filter(([id, n]) => ITEMS[id] && n > 0)); if (!items.size || this.busy) return false; const sum = total(items, this.price); if (!g.economy.add(-sum, T('Vuela Vuela: comida', 'Vuela Vuela: food'))) return false; this.stop(); g.ctx.audio?.play?.('coins', { gain: .4, bus: 'ui' }); this.order_ = { items, paid: sum }; this.paidOut = false; this.hail = false; this.cart.clear(); this.state = 'cooking'; const M = mem(g); M.orders = (M.orders ?? 0) + 1; this.n = M.orders;
    this.flow = g.spawnFlow('sabor delivery', async f => { f.defer(() => { if (this.flow === null || this.flow === f) this.over(); }); const s = new Scr(g, 'sabor:courier', f); f.defer(() => s.cleanup(true)); const ok = await this.ride(s); if (!ok) this.refund(T('No hubo cómo llegar. Te devolvimos el dinero.', 'There was no way to reach you. Your money is back.')); }); return true;
  }
  get who() { return COURIERS[this.n % COURIERS.length]; }
  cancel(): boolean { if (this.state !== 'cooking') return false; this.refund(null); this.stop(); return true; }
  private refund(why: L | null) { const o = this.order_; if (!o || this.paidOut) return; this.paidOut = true; this.g.economy.add(o.paid, T('Vuela Vuela: devolución', 'Vuela Vuela: refund')); if (why) this.g.hud.notify('Vuela Vuela', why, 'delivery', 'delivery'); }
  private over() { this.state = 'idle'; this.order_ = null; this.rider = null; this.bike = null; }
  stop() { const f = this.flow; this.flow = null; f?.end('stopped'); if (f) this.over(); }

  // ------------------------------------------------------------ the ride
  /** a stretch of road out of sight from which the way to p is not a day trip */
  private origin(p: V3Like): { pos: P3; yaw: number } | null {
    const g = this.g, nav: any = g.ctx.nav; let best: { pos: P3; yaw: number } | null = null, bs = 1e9; for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2 + this.n, r = 110 + (i % 3) * 32, k = g.kerb([p[0] + Math.sin(a) * r, p[1], p[2] + Math.cos(a) * r]), d = d2(k.pos, g.pos); if (d < 70 || d > 260 || g.inView(k.pos, 170)) continue; let len = d * 1.6; try { const R = nav?.roadRoute?.(k.pos, p); if (!R || R.length < 2) continue; len = 0; for (let j = 1; j < R.length; j++) len += d2(R[j - 1], R[j]); } catch { continue; } const score = Math.abs(len - 190); if (len < 900 && score < bs) { bs = score; best = k; } } return best;
  }
  private async ride(s: Scr): Promise<boolean> {
    const g = this.g, c = s.ctx, W = this.who, name = W.name, spec = 'moto_125_delivery'; g.hud.notify('Vuela Vuela', T(`Pedido recibido. ${name} lo recoge apenas salga del fuego.`, `Order received. ${name} will pick it up the moment it’s off the heat.`), 'delivery', 'delivery'); const T0 = s.f.t; try { await Promise.race([c.vehicles?.preload?.([spec]), new Promise(r => setTimeout(r, 6000))]); } catch { } await s.f.poll(() => s.f.t - T0 > (g.testing ? .2 : 7), 'kitchen');
    let to = g.kerb(g.pos), goal = [...g.pos], from = this.origin(to.pos); for (let i = 0; !from && i < 12; i++) { await s.wait(2); to = g.kerb(g.pos); from = this.origin(to.pos); } if (!from || d2(to.pos, g.pos) > 260) return false;
    this.state = 'riding'; const v = this.bike = s.vehicle('moto', spec, from.pos, from.yaw, { seed: 940 + this.n, engine: true } as any); (v as any).script = 'sabor'; const b = this.rider = s.npc('rider', 'sabor_courier', from.pos, from.yaw, { model: W.model, sex: W.sex, age: 'adult', seed: W.seed, palette: W.palette, name, seat: [v, 0] } as any);
    try { const h = c.gfx ? helmet(c, 'open' as any, W.hat) : null; if (h) { const r = (b.a as any).attach?.(h, 'hat'); s.f.defer(() => r?.remove?.()); } } catch (e) { console.warn('[sabor] helmet', e); }
    let blip = g.hud.blip({ pos: () => v.removed ? b.pos : (b.a.seat ? v.pos : b.pos), icon: 'delivery', color: 'orange', label: T(`${name}, con tu comida`, `${name}, with your food`) } as any); s.f.defer(() => blip.remove()); g.hud.notify('Vuela Vuela', T(`${name} va en camino con tu comida. Busca la caja naranja.`, `${name} is on the way with your food. Look for the orange box.`), 'delivery', 'delivery');
    const lost = () => !b.alive || v.removed || v.wreck, t1 = s.f.t; let wheel = s.drive(v, { target: to.pos, style: 'normal', stopDist: 1 }), bad = 0, still = 0, horn = false;
    // the way there; the courier follows you when you move on
    const got = await s.f.step('courier', s.f.poll(dt => {
      if (lost()) return 'lost'; if (s.f.t - t1 > 240) return 'late'; const d = d2(v.pos, to.pos), me = d2(v.pos, g.pos), sp = Math.hypot(v.vel?.[0] ?? 0, v.vel?.[2] ?? 0);
      if (!b.a.seat) { bad += dt; if (bad > 2.5) { (v as any).repair?.(1); const k = g.kerb(v.pos); (v as any).teleport?.(k.pos, k.yaw); b.sitIn(v, 0); wheel.set(wheel.o); bad = 0; } }
      if (this.hail || d2(goal, g.pos) > 45 && !g.ctx.player?.vehicle) { this.hail = false; goal = [...g.pos]; to = g.kerb(g.pos); wheel.set({ ...wheel.o, target: to.pos }); }
      if (!horn && me < 26) { horn = true; s.sfx('horn_moto', v.pos, { gain: .5 }); } if (d < 7 || me < 9 || wheel.done && me < 40) return 'here'; still = sp < .4 ? still + dt : 0; if ((still > 14 || wheel.stuck > 12) && !g.inView(v.pos, 90)) { still = 0; const R = c.nav?.roadRoute?.(v.pos, to.pos); if (R && R.length > 2) { let p = R[R.length - 1], L = 0; for (let i = R.length - 1; i > 0 && L < 38; i--) { L += d2(R[i], R[i - 1]); p = R[i - 1]; } const k = g.kerb(p); if (!g.inView(k.pos, 90)) { (v as any).teleport?.(k.pos, k.yaw); wheel.set({ ...wheel.o, target: to.pos }); } } } if (still > 4 && d < 18 || still > 30 && me < 60) return 'here'; return false;
    }, 'ride'), { do: 'wait' }); if (got === 'lost' || got === 'late') { console.warn('[sabor] courier', got, Math.round(d2(v.pos, to.pos))); return false; }
    s.halt(v); v.ctrl.throttle = 0; v.ctrl.brake = 1; await s.f.poll(() => Math.hypot(v.vel?.[0] ?? 0, v.vel?.[2] ?? 0) < .5 || s.f.t - t1 > 260, 'stop'); this.state = 'walking'; await b.alight(); v.engineOn = false; const bag = attach(g, b.a, 'takeaway', 'grip_r', BAG.pos, BAG.q); s.f.defer(() => bag.remove()); s.sfx('bag_rustle', b.pos, { gain: .4 });
    // on foot to where you stand; to the kerb when you are somewhere a courier does not go
    const P: any = c.player, level = () => Math.abs(P.pos[1] - b.pos[1]) < 2.2 && !P.vehicle && !P.inside; let told = false, follow = false; const t2 = s.f.t; let taken = false; const I = c.ents.addInteraction({ /* also when the courier comes up from behind */ pos: () => { const p = P.pos, d = d2(b.pos, p); return d < 2.6 && d > .3 ? [p[0] + (b.pos[0] - p[0]) / d * .2, b.pos[1], p[2] + (b.pos[2] - p[2]) / d * .2] : b.pos; }, radius: 2.6, priority: 3, key: 'use', label: T('Recibir el pedido', 'Take your order'), enabled: () => (this.state === 'walking' || this.state === 'handing') && !P.vehicle && !g.cine.active && !g.downReason, action: () => { taken = true; } }); s.f.defer(() => c.ents.removeInteraction(I));
    const end = await s.f.step('hand over', s.f.poll(() => {
      if (!b.alive) return 'lost'; if (taken) return 'taken'; const d = d2(b.pos, P.pos); if (level() && d < 90) { if (d > (follow ? 1.8 : 2.5)) { if (!follow) { follow = true; b.follow(P.ent, 1.3, true); } } else if (follow) { follow = false; b.stop(); void b.turnTo(P.pos); b.gaze(P.ent); this.state = 'handing'; } } else if (follow) { follow = false; b.stop(); } if (!told && (s.f.t - t2 > 6 && !level() || d < 6)) { told = true; g.hud.toast(level() ? T(`${name} te trae el pedido.`, `${name} has your order.`) : T(`${name} te espera abajo, junto a la moto.`, `${name} is waiting for you down by the bike.`), { icon: 'delivery', dur: 6 }); } return s.f.t - t2 > 150 ? 'late' : false;
    }, 'hand over'), { do: 'act', pos: () => b.pos, act: () => { taken = true; }, r: 2.4 }); if (end === 'lost') return false; if (end === 'late') { this.refund(T(`${name} esperó y se fue. Te devolvimos el dinero.`, `${name} waited and left. Your money is back.`)); await this.leave(s, b, v); return true; }
    blip.remove(); await this.hand(s, b, name, bag); await this.leave(s, b, v); return true;
  }
  private async hand(s: Scr, b: Body, name: string, bag: { remove(): void }) {
    const g = this.g, P: any = s.ctx.player, o = this.order_!; this.state = 'handing'; let now = ''; b.stop(); g.holds.add('sabor_courier');
    await s.f.run('hand', async f => {
      const q = s.on(f); f.defer(() => g.holds.delete('sabor_courier')); P.lock?.('sabor_courier'); f.defer(() => P.unlock?.('sabor_courier')); const y = yawTo(P.pos, b.pos); void P.goTo?.([...P.pos], { yaw: y, timeout: 1 }); void b.turnTo(P.pos); b.gaze(P.ent); P.ent.lookAt = [b.pos[0], b.pos[1] + 1.55, b.pos[2]]; f.defer(() => { P.ent.lookAt = null; });
      f.defer(q.cine.take()); const mid = [(P.pos[0] + b.pos[0]) / 2, P.pos[1], (P.pos[2] + b.pos[2]) / 2], side = ahead(mid, y, -.55, 2.5, 1.62); q.cine.shot({ from: side, to: ahead(mid, y, -.35, 2.3, 1.58), look: [mid[0], mid[1] + 1.22, mid[2]], fov: 40, dur: 9, ease: 'out', hand: .25, subjects: [b.a, P.ent] } as any);
      const say = (t: L) => g.dialog.speak(f, b.a, name, t, { id: recorded(name.toLowerCase(), t.es) }); await say(HELLO[this.n % HELLO.length]); b.a.play({ clip: 'give_item', upper: true, fade: .25 }); P.play?.(['give_item'], { upper: true, fade: .3 }); q.sfx('bag_rustle', b.pos, { gain: .5 }); await q.wait(.9); bag.remove(); const mine = attach(g, P.ent, 'takeaway', 'grip_r', BAG.pos, BAG.q); f.defer(() => mine.remove()); this.paidOut = true; for (const [id, n] of o.items) P.give?.(id, n); g.stat('pedidos', 1);
      const cash = g.money, tip = [3, 8], t = await q.choice(T('¿Le dejas propina?', 'Leave a tip?'), [...tip.map(n => ({ ...T(soles(n), soles(n)), disabled: cash < n })), T('Solo las gracias', 'Just a thank you')], { who: name, label: 'sabor:tip', timeout: 14, fallback: 2 }); if (t < 2 && g.economy.add(-tip[t], T('Propina', 'Tip'))) { q.sfx('coins', b.pos, { gain: .5 }); g.addRep(P.pos, 1 + t, 'sabor_tip'); b.a.expression = 'happy'; await say(THANKS[t]); } else await say(NOTIP);
      const first = [...o.items.keys()].sort((x, y) => (ITEMS[y].hp ?? 0) - (ITEMS[x].hp ?? 0))[0], e = await q.choice(T('Está calientito.', 'It’s still warm.'), [T(`Comer ahora: ${ITEMS[first].name.es}`, `Eat now: ${ITEMS[first].name.en}`), T('Guardarlo en la mochila', 'Put it in your bag')], { label: 'sabor:now', timeout: 14, fallback: 1 }); if (e === 0 && P.inventory?.take?.(first, 1) !== false) now = first; else g.hud.toast(T('Todo en la mochila. Come cuando lo necesites.', 'All in your bag. Eat when you need it.'), { icon: 'food', kind: 'good' });
    });
    if (now) s.side('meal', q => eat(q, now)); this.state = 'leaving'; this.eatT = now ? 12 : 0;
  }
  private eatT = 0;
  private async leave(s: Scr, b: Body, v: Vehicle) {
    const g = this.g; this.state = 'leaving'; const t = s.f.t; b.gaze(null); if (b.alive && !v.removed && !v.wreck && await b.board(v, 0, () => s.f.alive)) { v.engineOn = true; v.ctrl.brake = 0; const a = v.yaw ?? 0, far = g.kerb([v.pos[0] + Math.sin(a) * 320, v.pos[1], v.pos[2] + Math.cos(a) * 320]); s.drive(v, { target: far.pos, style: 'normal' }); await s.f.poll(() => v.removed || (s.f.t - t > Math.max(8, this.eatT) && (d2(v.pos, g.pos) > 130 || d2(v.pos, g.pos) > 55 && !g.inView(v.pos, 160))) || s.f.t - t > 75, 'rides off'); if (!v.removed && !g.inView(v.pos, 120)) { s.cars.delete('moto'); s.people.delete('rider'); g.cast.drop(b); g.ctx.vehicles?.despawn(v); } } else await s.wait(this.eatT);
  }
}
/** where the box sits on the back and the bag hangs from the hand, in the frame of the bone */
export const BOX: { pos: number[]; q?: number[] } = { pos: [0, 0, 0] };
export const BAG: { pos: number[]; q?: number[] } = { pos: [0, -.2, 0] };
