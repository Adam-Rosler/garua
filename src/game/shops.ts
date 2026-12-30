import { Scr } from './script'; import { quat } from '../core/math'; import { thing } from './acts/shapes'; import { eat as feed, handle } from './live/sabor/eat'; import { serving } from './live/sabor/menu'; import { effect, good, nourish } from './live/sabor/food';
import { displayName } from '../player/identity';
import { venue } from '../collection/site';
import { browseCollection } from '../collection/venue';
// Every counter of the city: who stands behind it, what it sells, what it remembers. Rooms come from the interiors, people from the life model; the price list, the haggling, the plate on the table and the hold-up are made here.
import type { Poi } from './pois';
import type { Actor, Interaction, V3Like } from '../core/types'; import type { Game } from './game'; import type { L, P3, PanelItem, PanelResult, PanelTab, ShopRef } from './types'; import type { Body } from './cast'; import { Flow } from './flow';
import { ARMS, ITEMS, STOCK } from './items'; import { CUTS, GENERIC, KNOWN, POSTS, TRADES, trade, type Post, type Trade } from './shopdata'; import { Panel, bankPanel, garagePanel, services, settleBet, chargeService, dayIndex, type Service, type Where } from './services'; import { T, ahead, d2, soles, uniq, yawTo } from './util'; import { clamp } from '../core/math';
import { SHOPS as KINDS, STREET0 } from '../ai/peds/city';
/** what a shop remembers about the leads */ interface Memo { n: number; day: number; sum: number; /** S/ that were taken at gunpoint */ owed?: number; /** day of the hold-up */ rob?: number; /** the till is empty until this minute */ till?: number; yapa?: number }
interface Spot { type: string; role?: string; pos: V3Like; yaw: number; room?: any; roomType?: string; unit?: number; seatY?: number; id?: any }
/** a place where one is served: a counter, the member of staff of a shop without counter, or the table one sits at */
export interface Till { key: string; cat: string; name: string; bldg: string; shop: number; level: number; kind: 'counter' | 'staff' | 'table' | 'post'; tr: Trade; /** where the keeper stands, looking at the customer */ c: P3; yaw: number; /** where the customer stands */ q: P3; rooms?: Set<number>; unit?: number; ok: boolean; open: boolean; keeper: Actor | null; alone: number; it: Interaction; post?: Post; agent?: any; /** a business under its own real name: no crime ever happens to it */ real?: boolean }
interface Raid { t: Till; b: Body; v: number; off: number; gun: boolean; brave: boolean; rang: boolean; done: number }
/** lines about shady business are only for the game's own shops */ const clean = (tr: Trade): Trade => tr === TRADES.carwash ? { ...tr, hi: tr.hi.slice(1) } : tr;
/** nobody robs a business that carries its real name; shops that only show their trade are the game's own */ const REAL: L[] = [T('Baje eso, por favor. Aquí solo se compra.', 'Put that down, please. This place only sells.'), T('Con eso en la mano no lo puedo atender.', 'I can’t serve you with that in your hand.')];
const GROCER = /^(convenience|supermarket|market|greengrocer|bakery|butcher|liquor)$/, BOOZE = /^(chilcano|cerveza)$/, WORKSHOP: Record<string, ('fix' | 'parts' | 'paint' | 'papers' | 'sell' | 'extra')[]> = { garage: ['fix', 'parts', 'paint', 'papers', 'sell'], tyres: ['fix', 'parts'], moto: ['fix', 'parts', 'paint', 'sell'], autoparts: ['parts'] };
/** outfits of the player's own wardrobe and who sells them */ const SOLD: Record<string, string[]> = { chofer: ['clothes', 'retail', 'autoparts'], noche: ['clothes', 'retail', 'mall'], playa: ['sports', 'clothes'], surf: ['sports', 'clothes'], gala: ['tailor', 'retail', 'clothes'], obra: ['hardware', 'market'] };
const cents = (x: number) => x < 3 ? Math.round(x * 10) / 10 : x < 60 ? Math.round(x * 2) / 2 : Math.round(x), hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const FEET: L[] = [T('Suela gastada por fuera: usted camina apurado, pero escuchando.', 'Sole worn on the outside: you walk in a hurry, but listening.'), T('Arena de la Costa Verde y polvo de obra. Anda en algo, y ese algo está mal hecho.', 'Sand from the Costa Verde and dust from a building site. You are up to something, and that something is badly built.'), T('Un cordón más nuevo que el otro. Alguien le hizo un favor hace poco.', 'One lace is newer than the other. Somebody did you a favour not long ago.'), T('Pisa parejo. La gente que pisa parejo cree que no debe nada. Revise.', 'You tread evenly. People who tread evenly think they owe nothing. Check.'), T('Estos zapatos ya subieron una torre o la van a subir.', 'These shoes have climbed a tower, or they are about to.'), T('Quedaron como espejo. Mírese. No, más arriba. Ahí.', 'Like a mirror. Look at yourself. No, higher up. There.')];
const FACES: L[] = [T('Carboncillo, 21 × 30. Salió su tío. Dice el artista que es usted «dentro de veinte años y descansado».', 'Charcoal, 21 × 30. It came out as your uncle. The artist says it is you “in twenty years, and rested”.'), T('Carboncillo, 21 × 30. Los ojos son suyos. La nariz es de un cliente anterior que no volvió a recogerla.', 'Charcoal, 21 × 30. The eyes are yours. The nose belongs to an earlier customer who never came back for it.'), T('Carboncillo, 21 × 30. Se parece. Es la primera vez que pasa y el artista pide disculpas.', 'Charcoal, 21 × 30. It looks like you. That has never happened before, and the artist apologises.')];
const EDIBLE = /^(food|drink)$/;
/** what it does, and how many are in the bag */
const tagOf = (d: { kind: string; hp?: number; stamina?: number }, n: number): L | undefined => { const e = EDIBLE.test(d.kind) ? effect(d) : { es: '', en: '' }, es = [e.es, n ? `llevas ${n}` : ''].filter(Boolean).join(' · '), en = [e.en, n ? `you have ${n}` : ''].filter(Boolean).join(' · '); return es ? T(es, en) : undefined; };
export class Shops {
  private session = 0;
  private meal: Flow | null = null;
  memo: Record<string, Memo> = {}; tills: Till[] = []; private outs = new Map<string, Till>(); private own = new Map<string, Body>(); private where = ''; private list: any = null; private t = 0; private t2 = 0; private inside: { bldg: string; level: number; room?: number } | null = null; /** a panel or a meal is going on */ busy = false; private raid: Raid | null = null; private cool = 0; private eating = false; /** last panel that was opened (tests) */ last: Panel | null = null; private seated: { x: number; z: number } | null = null; private dressed = false;
  constructor(private g: Game) { }
  // ================================================================ life cycle
  async init() {
    const g = this.g, E = g.ctx.events;
    const use = (kind: string, action: (e: any) => void) => g.off(E.on('use:' + kind, (e: any) => {
      if (e.handled || !this.free || (e.by && e.by !== g.ctx.player?.ent)) return;
      e.handled = true;
      action(e);
    }));
    use('atm', e => { void this.atm(e.pos); });
    use('wardrobe', () => { void this.wardrobe(); });
    for (const kind of ['counter', 'till']) use(kind, e => {
      this.scan();
      this.state();
      const t = this.tills.filter(t => t.bldg === e.bldg.split('~')[0] && t.level === e.level &&
        t.kind !== 'table' && (!t.rooms || t.rooms.has(e.room)) && (e.shop == null || e.shop < 0 || t.shop === e.shop))
        .sort((a, b) => d2(a.c, e.pos) - d2(b.c, e.pos))[0];
      if (t?.ok && (kind === 'counter' || d2(g.pos, t.q) < d2(g.pos, t.c))) void this.serve(t);
      else if (kind === 'till' && t) this.grab({ ...e, shop: t.shop });
      else g.hud.toast(t && !t.open ? T('Cerrado.', 'Closed.') : T('Un momento, por favor.', 'One moment, please.'));
    });
  }
  reset() {
    ++this.session;
    this.meal?.end('shop reset');
    this.memo = {};
    this.last?.close();
    this.last = null;
    this.clear();
    for (const t of this.outs.values()) this.g.ctx.ents.removeInteraction(t.it);
    this.outs.clear();
    this.inside = null; this.t = this.t2 = this.cool = 0; this.busy = false;
  }
  save(): any { return this.memo; }
  load(d: any) { this.reset(); this.memo = d ?? {}; }
  daily() { const day = this.g.clock.day; for (const k in this.memo) { const m = this.memo[k]; if (m.rob === undefined && day - m.day > 60) delete this.memo[k]; } }
  mem(key: string): Memo { return this.memo[key] ??= { n: 0, day: -9, sum: 0 }; }
  /** nothing stands in the way of a talk over the counter */ get free() { const g = this.g; return g.started && !this.busy && !this.eating && !this.raid && !g.cine.active && !g.holds.size && !g.hud.busy && !g.downReason && !g.acts.active?.def.exclusive && !g.ctx.player?.vehicle; }
  isOpen(bldg: string, shop: number): boolean {
    const B: any = this.g.ctx.buildings;
    if (shop < 0) {
      const use = B?.rec?.(bldg)?.use;
      return /^(hotel|hostel|guesthouse|hospital|police)$/.test(use) || this.g.clock.within(6.5, 21.5);
    }
    return B?.isOpen?.(bldg, shop) ?? true;
  }

  // A venue with its own POI (e.g. a hotel) may also have shops on the ground floor.
  // Never silently turn that venue, or a POI in an unloaded tile, into shop #0.
  private venue(rec: any) {
    if (!rec?.name || !TRADES[rec.use] || rec.shops?.some((s: any) => s.name === rec.name)) return null;
    return { cat: rec.use as string, name: rec.name as string, floor: 0 };
  }
  private index(q: Poi, rec: any) {
    const rows: any[] = rec?.shops ?? [];
    const exact = rows.reduce<number[]>((ids, s, i) => {
      if (s.name === q.name && s.cat === q.cat) ids.push(i);
      return ids;
    }, []);
    if (exact.length < 2) return exact[0] ?? rows.findIndex(s => s.name === q.name);
    // The baked index keeps duplicate POIs in shop order within their building.
    let n = 0;
    for (let i = q.i - 1; i >= 0; --i) {
      const prev = this.g.pois.list[i];
      if (prev?.b !== q.b) break;
      if (prev.name === q.name && prev.cat === q.cat) ++n;
    }
    return exact[n % exact.length];
  }
  near(p: V3Like, r: number): ShopRef[] {
    const g = this.g, B: any = g.ctx.buildings, out: ShopRef[] = [];
    for (const q of g.pois.near(p, r)) {
      if (!q.b || q.cat === 'vacant') continue;
      const rec = B?.rec?.(q.b), i = this.index(q, rec), s = rec?.shops?.[i];
      const venue = !!rec && this.venue(rec)?.name === q.name;
      const key = i >= 0 || venue ? q.b + '#' + i : 'poi:' + q.i;
      out.push({ key, name: q.name, cat: s?.cat ?? q.cat, pos: g.pois.pos(q),
        hours: s?.open ? [s.open] : [], bldg: q.b, open: !rec || this.isOpen(q.b, i) });
    }
    return out;
  }
  /** Open a price list by its stable building/slot or its not-yet-loaded POI. */
  async open(key: string): Promise<void> {
    const g = this.g, B: any = g.ctx.buildings, flags = g.flags;
    if (this.busy || this.eating) return;
    const q = key.startsWith('poi:') ? g.pois.list[+key.slice(4)] : undefined;
    const [id, index] = key.split('#'), bldg = q?.b ?? id;
    const post = this.outs.get(key);
    if (post) { await this.serve(post, true); return; }
    if (!bldg || (!q && !/^-?\d+$/.test(index))) return;
    const rec = B?.rec?.(bldg) ?? await B?.fetch?.(bldg);
    if (!rec || flags !== g.flags || this.busy) return;
    const i = q ? this.index(q, rec) : +index;
    const s = i === -1 ? this.venue(rec) : rec.shops?.[i];
    if (!s || s.cat === 'vacant' || (q && q.name !== s.name)) return;
    if (!this.isOpen(bldg, i)) { g.hud.toast(T('Cerrado.', 'Closed.')); return; }
    key = bldg + '#' + i;
    const t = this.tills.find(t => t.key === key && t.kind !== 'table');
    const pos = q ? g.pois.pos(q) : g.pos;
    const real = i === -1 || !!rec.real || !!(s as any).verified;
    await this.serve(t ?? { key, cat: s.cat, name: s.name, bldg, shop: i, level: s.floor ?? 0,
      kind: 'staff', tr: real ? clean(trade(s.cat)) : trade(s.cat), c: pos, yaw: 0, q: pos, ok: true, open: true, keeper: null, alone: 0, it: null as any, real }, true);
  }
  update(dt: number) {
    const g = this.g; if (!g.ctx.player) return; this.dress(); if (this.cool > 0) this.cool -= dt; this.threat(dt); if ((this.t -= dt) > 0) return; this.t = .3; if (g.flags.bet) settleBet(g); this.scan(); if ((this.t2 -= .3) <= 0) { this.t2 = .75; this.street(); } this.state();
  }
  private clear() { const E = this.g.ctx.ents; for (const t of this.tills) E.removeInteraction(t.it); this.tills = []; for (const [, b] of this.own) if (b.alive) this.g.inView(b.pos, 40) ? this.g.cast.dismiss(b) : this.g.cast.drop(b); this.own.clear(); this.where = ''; this.list = null; if (this.raid) this.endRaid(false); }
  /** the cuts of this game hang in the wardrobes of both leads */ private dress() { if (this.dressed) return; const W: any = (this.g.ctx.player as any)?.wardrobe; if (!W?.add) return; this.dressed = true; for (const c of CUTS) for (const w of ['maca', 'teo']) if (!c.who || c.who === w) W.add(w, { id: c.id, name: c.name, palette: c.palette, price: c.price, tags: ['shop'] }); }

  // ================================================================ where one is served
  private scan() {
    const g = this.g, I: any = g.ctx.interiors, p = g.pos; let at: any = null; try { at = I?.at?.([p[0], p[1] + 1, p[2]]) ?? null; } catch { } this.inside = at; const key = at ? `${at.bldg}/${at.level}` : ''; let L: any = null; if (at) try { L = I.spots?.(at.bldg, at.level) ?? null; } catch { } if (key === this.where && L === this.list) return; if (key !== this.where) this.clear(); this.where = key; this.list = L; if (!at || !L?.length) return; this.build(at.bldg, at.level, L);
  }
  private build(b: string, level: number, spots: Spot[]) {
    const g = this.g, I: any = g.ctx.interiors, main = b.split('~')[0], B: any = g.ctx.buildings;
    const rec = B?.rec?.(main) ?? B?.rec?.(b), shops: any[] = rec?.shops ?? [];
    const units = (I.units?.(b) ?? []).filter((u: any) => u.level === level);
    const venue = level === 0 ? this.venue(rec) : null;
    const idOf = (key: string, kind: Till['kind'], c: V3Like) => key + kind + Math.round(c[0] * 4) + ',' + Math.round(c[2] * 4);
    const old = new Map(this.tills.map(t => [idOf(t.key, t.kind, t.c), t])), out: Till[] = [];
    const claimed = new Set<number>();
    for (let i = -1; i < shops.length; i++) {
      const s = i === -1 ? venue : shops[i];
      if (!s || s.cat === 'vacant' || (s.floor ?? 0) !== level) continue;
      const u = units.find((u: any) => u.shop === i && u.kind === 'shop' && u.rooms?.length);
      // An institutional lobby (hotel, clinic, etc.) is distinct from all the leased shops.
      // Never project a shop onto a flat, a neighbouring business or a different floor.
      const mine = u ? spots.filter(q => q.unit === u.id) : spots.filter(q =>
        !claimed.has(q.room) && !units.some((a: any) => a.id === q.unit && /^(flat|house|shop|parking|service)$/.test(a.kind)) &&
        /^(lobby|reception|waiting|public|shop:|nave|exhibition|openplan|workshop)/.test(q.roomType ?? ''));
      const key = main + '#' + i;
      const put = (kind: Till['kind'], c: Spot, q: V3Like, rooms = new Set<number>([c.room])) => {
        const real = i === -1 || !!rec.real || !!s.verified;
        const id = idOf(key, kind, c.pos), existing = old.get(id);
        claimed.add(c.room);
        if (existing) { old.delete(id); existing.rooms = rooms; out.push(existing); return; }
        const t: Till = { key, cat: s.cat, name: s.name, bldg: main, shop: i, level, kind, tr: real ? clean(trade(s.cat)) : trade(s.cat),
          c: [c.pos[0], c.pos[1], c.pos[2]], yaw: c.yaw, q: [q[0], q[1], q[2]], rooms, unit: u?.id,
          ok: false, open: true, keeper: null, alone: 0, it: null as any, real };
        t.it = this.offer(t); out.push(t);
      };
      const qs = mine.filter(s => s.type === 'queue'), used = new Set<Spot>();
      const clerks = mine.filter(s => s.role === 'clerk').slice(0, 6);
      for (const c of clerks) {
        const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
        let best: Spot | null = null, score = 3.4;
        for (const q of qs) {
          if (used.has(q) || q.room !== c.room) continue;
          const dx = q.pos[0] - c.pos[0], dz = q.pos[2] - c.pos[2];
          const f = dx * fx + dz * fz, l = Math.abs(dx * fz - dz * fx);
          if (f < .5 || l > 1.1 || f + l * 2 >= score) continue;
          score = f + l * 2; best = q;
        }
        if (best) used.add(best);
        put('counter', c, best?.pos ?? ahead(c.pos, c.yaw, 1.45));
      }
      if (!clerks.length) {
        const w = mine.find(s => /^(reception|desk|counter|cook)$/.test(s.type)) ??
          mine.find(s => s.type === 'stand' || s.role === 'worker');
        if (w) put('staff', w, ahead(w.pos, w.yaw, 1.2));
      }
      if (trade(s.cat).mode === 'dish') {
        const seats = mine.filter(q => /^(seat|table|stool)$/.test(q.type) && (q.seatY ?? 0) > .2 &&
          !/^(wc|bath|office|back|storage|shopkitchen)/.test(q.roomType ?? ''));
        if (seats.length) put('table', seats[0], seats[0].pos, new Set(seats.map(s => s.room)));
      }
    }
    for (const t of old.values()) g.ctx.ents.removeInteraction(t.it);
    this.tills = out;
    for (const [key, body] of this.own) if (!out.some(t => t.key === key)) { g.cast.drop(body); this.own.delete(key); }
  }
  private offer(t: Till): Interaction { const g = this.g, me = this; const o: Interaction = { pos: () => t.kind === 'table' ? g.pos : t.kind === 'staff' && t.keeper ? t.keeper.pos : t.q, radius: t.kind === 'table' ? 1.5 : t.kind === 'staff' ? 2 : 1.35, label: t.kind === 'table' ? T('Pedir la carta', 'Ask for the menu') : t.post?.verb ?? t.tr.verb, key: 'use', priority: t.kind === 'table' ? .9 : .6, enabled: () => t.ok && me.free, action: () => { void me.serve(t); } } as any; g.ctx.ents.addInteraction(o); return o; }
  /** three times a second: who is there, is it open */
  private state() {
    const g = this.g, P: any = g.ctx.player, sit = !!P?.state && P.state === P.seat && !this.eating;
    for (const t of this.tills) {
      t.open = this.isOpen(t.bldg, t.shop);
      const here = !t.rooms || t.rooms.has(this.inside?.room ?? -1);
      if (!t.open) {
        const owned = this.own.get(t.key);
        if (owned && this.raid?.b !== owned) { g.cast.drop(owned); this.own.delete(t.key); }
        t.ok = false; t.keeper = null; t.alone = 0; continue;
      }
      if (t.kind === 'table') {
        t.ok = sit && here && this.someone(t);
        continue;
      }
      t.keeper = this.keeperOf(t);
      t.ok = here && !!t.keeper;
      if (here && !t.keeper && !g.story.active && !g.cine.active && d2(t.q, g.pos) < 9) {
        if ((t.alone += .3) > 5 && !this.own.has(t.key) && !this.tills.some(o => o.key === t.key && o.keeper)) this.hire(t);
      } else t.alone = 0;
    }
    for (const [k, t] of this.outs) { const a = t.agent, h = a?.actor; t.keeper = h && h.alive !== false && !h.ragdoll && !a.dead && d2(h.pos, t.c) < 2.2 ? h : null; t.ok = !!t.keeper || t.cat === 'atm'; if (d2(t.q, g.pos) > 16) { g.ctx.ents.removeInteraction(t.it); this.outs.delete(k); } }
  }
  private someone(t: Till) {
    return this.tills.some(o => o.key === t.key && o.keeper) || this.own.get(t.key)?.alive || this.g.testing;
  }
  private keeperOf(t: Till): Actor | null {
    const g = this.g, peds: any = g.ctx.peds, own = this.own.get(t.key);
    const usable = (a?: Actor | null): a is Actor => !!a && !a.removed && !a.ragdoll && a.alive !== false &&
      a !== g.ctx.player?.ent && Math.abs(a.pos[1] - t.c[1]) < 1.2 && d2(a.pos, t.c) < (t.kind === 'staff' ? 3 : 1.5);
    if (own && !own.alive) { this.own.delete(t.key); g.cast.drop(own); }
    const onDuty = (a: Actor) => {
      if (own && this.own.get(t.key) === own && this.raid?.b !== own) {
        this.own.delete(t.key);
        g.cast.drop(own);
      }
      return a;
    };
    const resident = g.residents.at(t);
    if (resident) return onDuty(resident);
    const staff = t.shop >= 0 ? peds?.staffOf?.(t.bldg, t.shop) : null;
    if (usable(staff)) return onDuty(staff);
    for (const e of g.ctx.ents.near(t.c, 1.8, 'ped') as Actor[]) {
      if (!usable(e)) continue;
      const a = peds?.agentOf?.(e);
      if (!a?.duty || a.dead || a.taken || !a.crew || a.crew.F.li !== t.level ||
          a.crew.F.id.split('~')[0] !== t.bldg || (t.unit !== undefined && a.crew.U.id !== t.unit)) continue;
      return onDuty(e);
    }
    return own?.alive && usable(own.a) ? own.a : null;
  }
  /** If no employee clocked in, fill the assigned post. A random spot in
   * the room can be on the wrong side of a wall or a solid counter. */
  private hire(t: Till) {
    const g = this.g;
    if (!g.ctx.actors || this.own.has(t.key) || g.inView(t.c, 40) && t.alone < 11 && !g.testing) return;
    const [role, sex] = t.tr.who, h = hash(t.key + g.clock.day);
    const body = g.cast.spawn('extra_keeper', t.c, t.yaw, {
      role: role || undefined, sex: sex || (h & 1 ? 'f' : 'm'), seed: 4000 + h % 5000,
    });
    this.own.set(t.key, body);
  }

  // ================================================================ carts, kiosks, cash machines in the street
  private street() {
    const g = this.g, p = g.pos; if (this.inside) return; const hub: any = (g.ctx.peds as any)?.hub, c = hub?.life?.c, L: any[] = []; if (c && (g.ctx.peds as any)?.near) { try { (g.ctx.peds as any).near(p[0], p[2], 9, L); } catch { } }
    for (const a of L) { if (a.role !== 'post' || !a.actor) continue; const i = a.place & 0xffffff; let k = -1; for (const j of [i]) if (j < c.sc.length && c.sc[j] >= STREET0) k = j; if (k < 0) continue; const kind = KINDS[c.sc[k]] as string, post = POSTS[kind]; if (!post || kind === 'musician') continue; const key = 'post:' + k; if (this.outs.has(key)) continue; const x = c.sx[k], z = c.sz[k], yaw = c.sa[k], cart = /^cart_/.test(kind); if (g.places.has('wili_cart') && d2(g.places.p('wili_cart'), [x, 0, z]) < 3) continue; const q = ahead([x, p[1], z], yaw, cart ? 1.72 : /^kiosk/.test(kind) ? 2.1 : 1.05), t: Till = { key, cat: kind, name: post.title, bldg: '', shop: -1, level: 0, kind: 'post', tr: { ...GENERIC, verb: post.verb, color: post.color, hi: post.hi, mode: 'bag', cash: [25, 90], who: ['', ''] }, c: [a.actor.pos[0], a.actor.pos[1], a.actor.pos[2]], yaw, q, ok: false, open: true, keeper: a.actor, alone: 0, it: null as any, post, agent: a }; t.it = this.offer(t); this.outs.set(key, t); }
    const W: any = g.ctx.world; if (W?.propsNear) { let R: any[] = []; try { R = W.propsNear(p, 5) ?? []; } catch { } for (const r of R) { if (!/^atm(_outdoor)?$/.test(r.model ?? '')) continue; const key = 'atm:' + r.key; if (this.outs.has(key)) continue; const q = ahead(r.pos, r.yaw ?? 0, .75), t: Till = { key, cat: 'atm', name: 'Banco Tumi', bldg: '', shop: -1, level: 0, kind: 'post', tr: { ...GENERIC, verb: T('Usar el cajero', 'Use the cash machine') }, c: [r.pos[0], r.pos[1], r.pos[2]], yaw: r.yaw ?? 0, q, ok: true, open: true, keeper: null, alone: 0, it: null as any }; t.it = this.offer(t); this.outs.set(key, t); } }
  }

  // ================================================================ at the counter
  price(base: number, p: V3Like): number { const v = this.g.rep.v[this.g.rep.at(p)] ?? 0; return cents(base * (v >= 30 ? .9 : v <= -30 ? 1.15 : 1)); }
  private say(a: Actor | null, name: string, t: L): Promise<void> { const g = this.g; return new Promise(r => { g.spawnFlow('counter', async f => { try { await g.dialog.speak(f, a, name, t); } finally { r(); } }); if (g.testing) r(); }); }
  private one = (L: L[], k = 0) => L[dayIndex(Math.abs(k) + this.g.clock.day, L.length)];
  async serve(t: Till, far = false): Promise<void> {
    const g = this.g, session = this.session;
    if (this.busy || this.eating || !far && (!t.ok || !this.free)) return;
    this.busy = true;
    try {
      if (t.name === venue) {
        g.stat('shopVisits', 1);
        await browseCollection(g);
        return;
      }
      const k = t.keeper, name = k?.name && !/^extra/.test(k.name) ? k.name : t.name; if (t.cat === 'atm') { await this.atm(t.c, true); return; } if ((g.ctx.police?.level ?? 0) >= 2 && !far) { await this.say(k, t.real && name === t.name ? '' : name, KNOWN.siren); return; }
      const M = this.mem(t.key), day = g.clock.day; if (M.rob !== undefined && !(await this.amends(t, M, name))) return; if (M !== this.memo[t.key] || !g.started) return;
      const same = M.day === day, v = g.rep.v[g.rep.at(t.c)] ?? 0, hi = M.n === 0 ? this.one(t.tr.hi, hash(t.key)) : same ? this.one(KNOWN.back, M.n) : v >= 30 && M.n % 2 ? this.one(KNOWN.good, M.n) : v <= -30 ? this.one(KNOWN.bad, M.n) : this.one(t.tr.hi, hash(t.key) + M.n); M.n++; M.day = day; g.stat('shopVisits', 1); if (k && this.own.has(t.key)) (g.ctx.audio as any)?.bark?.('shop_greet', k); (k as any)?.play?.({ clip: `${(k as any).sex}_gestic_talk_relaxed_01`, upper: true, fade: .3 });
      if (!WORKSHOP[t.cat] && t.cat !== 'bank' && t.cat !== 'realestate' && !this.rows(t).length) { await this.say(k, name, hi); return; } await this.sheet(t, hi, M);
    } catch (e) { console.error('[shops]', t.key, e); } finally { if (this.session === session) this.busy = false; }
  }
  private place(t: Till): Where { return { key: t.key, cat: t.cat, name: t.name, pos: t.q, bldg: t.bldg || undefined, shop: t.shop, keeper: t.keeper }; }
  /** after a hold-up: three days nobody forgets, unless the money comes back */
  private async amends(t: Till, M: Memo, name: string): Promise<boolean> { const g = this.g; if (t.real || g.clock.day - M.rob! >= 3) { M.rob = M.owed = undefined; return true; } const n = Math.max(20, Math.round(M.owed ?? 50)); await this.say(t.keeper, name, this.one(KNOWN.thief, M.n)); if (M !== this.memo[t.key]) return false; const i = await new Promise<number>(r => { g.spawnFlow('amends', async q => { q.defer(() => r(1)); r(await g.hud.ask(q, T('¿Y ahora?', 'What now?'), [{ ...T(`Devolver lo que me llevé: ${soles(n)}`, `Give back what I took: ${soles(n)}`), mood: 'warm' }, T('Irme', 'Leave')], { who: name, fallback: 1, label: 'amends' })); }); }); if (i !== 0 || M !== this.memo[t.key]) return false; if (!g.economy.add(-n, T(`Devuelto: ${t.name}`, `Given back: ${t.name}`))) { await this.say(t.keeper, name, this.one(KNOWN.broke, 1)); return false; } M.rob = M.owed = undefined; g.addRep(t.c, 7, 'amends'); g.stat('amends', 1); await this.say(t.keeper, name, KNOWN.paid[0]); return true; }
  /** rows of the price list by tab */
  private rows(t: Till): PanelTab[] {
    const g = this.g, P: any = g.ctx.player, day = g.clock.day; const stock = (t.post?.stock ?? STOCK[t.cat] ?? (t.tr.mode === 'dish' ? STOCK.criollo : undefined) ?? []).filter(id => ITEMS[id]), h = g.clock.hour, M = this.mem(t.key), tabs: PanelTab[] = []; const row = (id: string): PanelItem => { const d = ITEMS[id], n = P?.inventory?.count?.(id) ?? 0; let off: L | undefined; if (id === 'ceviche' && (h >= 16 || h < 10)) off = KNOWN.after4; else if (d.stack === 1 && n > 0) off = T('Ya tienes.', 'You already have one.'); else if ((hash(t.key + id + day) % 23) === 0 && stock.length > 3) off = T('Se acabó. Llega mañana.', 'Sold out. More tomorrow.'); return { id: 'i:' + id, name: d.name, desc: d.desc, price: this.price(d.price, t.c), kind: d.kind, disabled: off, tag: tagOf(d, n > 0 && d.stack !== 1 ? n : 0) }; };
    const goods = stock.filter(id => ITEMS[id].kind !== 'drink' && ITEMS[id].kind !== 'book'), drinks = stock.filter(id => ITEMS[id].kind === 'drink'), books = stock.filter(id => ITEMS[id].kind === 'book'); const split = goods.length > 2 && drinks.length > 1;
    const food = goods.every(id => ITEMS[id].kind === 'food'); const main = split ? goods : [...goods, ...drinks]; if (main.length) tabs.push({ id: 'goods', title: t.tr.mode === 'dish' || food ? T('Para comer', 'To eat') : T('Productos', 'Goods'), items: main.map(row) }); if (split) tabs.push({ id: 'drinks', title: T('Para tomar', 'To drink'), items: drinks.map(row) }); if (books.length) tabs.push({ id: 'books', title: T('Libros', 'Books'), items: books.map(row) });
    if (t.post) { const now = stock.filter(id => EDIBLE.test(ITEMS[id].kind)); if (now.length) { tabs.unshift({ id: 'here', title: T('Comer aquí', 'Eat here'), items: now.map(id => ({ ...row(id), id: 'e:' + id, tag: tagOf(ITEMS[id], 0) })) }); const go = tabs.find(x => x.id === 'goods'); if (go) go.title = T('Para llevar', 'To take away'); } }
    const arms = ARMS[t.cat]; if (arms) { const W: any = (g.ctx.combat as any)?.weapons ?? {}; const L = arms.filter(id => W[id]).map(id => ({ id: 'w:' + id, name: T(W[id].es, W[id].en), desc: W[id].desc, price: this.price(W[id].price ?? 60, t.c), kind: 'weapon' as const, disabled: (g.ctx.combat as any)?.loadout?.(P?.ent)?.items?.some((x: any) => x.id === id) ? T('Ya tienes.', 'You already have one.') : undefined })); if (L.length) tabs.push({ id: 'arms', title: T('Herramientas pesadas', 'Heavy tools'), items: L }); }
    const wear = this.outfits(t.cat, t.c); if (wear.length) tabs.unshift({ id: 'wear', title: T('Ropa', 'Clothes'), items: wear }); const sv = this.jobs(t); if (sv.length) tabs.push({ id: 'serv', title: T('Servicios', 'Services'), items: sv.map(s => ({ id: 's:' + s.id, name: s.name, desc: s.desc, price: s.price, tag: s.tag, disabled: s.off, kind: 'service' as const })) }); return tabs;
  }
  /** things one can have done here */
  private jobs(t: Till): Service[] {
    const g = this.g, P: any = g.ctx.player, w = this.place(t), ok = (l: L, x: Partial<PanelResult> = {}): PanelResult => ({ ok: true, msg: l, ...x }); switch (t.cat) {
      case 'shoeshine': return [{ id: 'lustre', name: T('Lustrada completa', 'The full shine'), desc: T('Betún, cepillo, trapo y lectura de suela.', 'Polish, brush, cloth and a reading of the sole.'), price: 6, run: () => { if (P) P.dirt = Math.min(P.dirt ?? 0, .1); g.stat('shines', 1); g.ctx.audio?.play?.('cloth', { pos: t.c, gain: .5 } as any); return ok(T('Escuche lo que dice su zapato.', 'Listen to what your shoe says.'), { text: FEET[dayIndex(g.clock.day + g.statz.get('shines'), FEET.length)] }); } }];
      case 'painter': return [{ id: 'retrato', name: T('Retrato en cinco minutos', 'Portrait in five minutes'), desc: T('Al carboncillo. El parecido se cobra aparte y no hay.', 'In charcoal. The likeness costs extra, and we are out of it.'), price: 25, run: () => { g.stat('portraits', 1); return ok(T('Listo. No se ría.', 'Done. Don’t laugh.'), { text: FACES[g.statz.get('portraits') % FACES.length] }); } }];
      case 'cambista': return services(g, { ...w, cat: 'exchange' }); case 'kiosk_news': return g.news.slice(0, 4).map((a, i) => ({ id: 'news' + i, name: a.title, desc: T(i ? `${a.by}. Edición de ayer o de hace un rato.` : `${a.by}. Fresca: mancha los dedos.`, i ? `${a.by}. Yesterday’s edition, or a while ago.` : `${a.by}. Fresh: it stains your fingers.`), price: i ? 1.5 : 2.5, run: () => { g.stat('papersRead', 1); return ok(T('No la arrugue mucho, que la vuelvo a vender.', 'Don’t crease it too much, I’ll sell it again.'), { text: a.body }); } }));
      default: {
        const rebate = g.estate.rebate(t.cat, t.key);
        /* the film club shows its films in the back room of the gallery: free for the partner */ const club = g.places.raw.biz_cinema, films = club && t.bldg === club.b && t.cat === club.cat ? services(g, { ...w, cat: 'cinema' }).map(s => rebate === 1 ? s : { ...s, price: 0 }) : [];
        return [...films, ...services(g, w).map(s => rebate === 1 ? s : { ...s, price: cents(s.price * rebate) })];
      }
    }
  }
  /** clothes for the lead who is standing there, tried on while the row is lit */
  private outfits(cat: string, p: V3Like): PanelItem[] { const g = this.g, P: any = g.ctx.player, W = P?.wardrobe; if (!W?.list) return []; const ids = new Set([...CUTS.filter(c => c.at.includes(cat) && (!c.who || c.who === g.who)).map(c => c.id), ...Object.keys(SOLD).filter(k => SOLD[k].includes(cat))]); if (!ids.size) return []; return W.list(g.who).filter((o: any) => ids.has(o.id)).map((o: any): PanelItem => ({ id: 'o:' + o.id, name: o.name, desc: o.worn ? T('Lo que llevas puesto.', 'What you are wearing.') : o.owned ? T('Ya es tuyo. ¿Te lo cambias?', 'It’s yours already. Change into it?') : T('Pruébatelo: el espejo no cobra.', 'Try it on: the mirror is free.'), price: o.owned ? undefined : this.price(o.price ?? 120, p), kind: 'outfit', tag: o.worn ? T('puesto', 'worn') : o.owned ? T('tuyo', 'yours') : undefined, swatch: this.lin(o.palette?.top), disabled: o.worn ? T('Lo llevas puesto.', 'You are wearing it.') : undefined, preview: (on: boolean) => this.tryOn(o.id, on) })); }
  private lin(h?: string): [number, number, number] | undefined { if (!h) return undefined; const f = (i: number) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }; return [f(1), f(3), f(5)]; }
  private tryOn(id: string, on: boolean) { const P: any = this.g.ctx.player, W = P?.wardrobe; if (!W?.paint || !P.ent) return; if (on) W.paint(P.ent, P.who, id, 0, 0); else { P.ent.dressed = ''; W.paint(P.ent, P.who, W.current, clamp(P.wet ?? 0, 0, 1), clamp(P.dirt ?? 0, 0, 1)); } }
  /** the price list; resolves when it is closed again */
  private async sheet(t: Till, hi: L, M: Memo): Promise<void> {
    const g = this.g, P: any = g.ctx.player, color = t.tr.color; if (t.cat === 'bank') { await this.show(bankPanel(g, { name: t.name, greeting: hi, keeper: t.keeper }), t); return; } const chato = t.cat === 'carwash' && t.bldg === g.places.raw.wash?.b && g.story.passed('m03'); if (WORKSHOP[t.cat] || chato) { await this.show(garagePanel(g, this.place(t), { greeting: hi, only: chato ? ['fix', 'parts', 'paint', 'papers'] : WORKSHOP[t.cat], color, cheap: g.estate.rebate(t.cat, t.key) === 1 ? 1 : .5, extra: () => this.shelf(t) }), t); return; }
    if (t.cat === 'realestate') { await this.show(g.estate.panel(this.place(t), hi), t); return; } let bought = 0, value = 0, serial = 0; const eat = t.kind === 'table';
    const act = async (id: string): Promise<PanelResult> => {
      const kind = id[0], q = id.slice(2); if (kind === 's') { const s = this.jobs(t).find(x => x.id === q); if (!s) return { ok: false, msg: T('Eso ya no se puede.', 'That’s no longer possible.') };
        return chargeService(g, s, T(`${t.name}: ${s.name.es}`, `${t.name}: ${s.name.en}`), this.one(KNOWN.broke, serial++),
          () => { M.sum += s.price; this.sold(t, s.id, s.price); });
      }
      if (kind === 'o') { const W = P?.wardrobe, o = W?.list(g.who).find((x: any) => x.id === q); if (!o) return { ok: false, msg: T('No queda en su talla.', 'We’re out of your size.') }; if (!o.owned) { const n = this.price(o.price ?? 120, t.c); if (!g.economy.add(-n, T(`${t.name}: ${o.name.es}`, `${t.name}: ${o.name.en}`))) return { ok: false, msg: this.one(KNOWN.broke, serial++) }; W.own(q, g.who); M.sum += n; this.sold(t, q, n); g.stat('clothes', 1); } await W.wear(q, { quiet: true }); this.tryOn(q, true); return { ok: true, msg: T('Le queda como mandado a hacer.', 'It fits as if it had been made for you.') }; }
      if (kind === 'w') { const D = (g.ctx.combat as any)?.weapons?.[q], n = this.price(D?.price ?? 60, t.c); if (!D || !g.economy.add(-n, T(`${t.name}: ${D.es}`, `${t.name}: ${D.en}`))) return { ok: false, msg: this.one(KNOWN.broke, serial++) }; (g.ctx.combat as any).give?.(P.ent, q); M.sum += n; this.sold(t, q, n); return { ok: true, msg: T('Es para la casa, ¿no? Dígame que es para la casa.', 'It’s for the house, isn’t it? Tell me it’s for the house.') }; }
      const d = ITEMS[q]; if (!d) return { ok: false, msg: T('Eso no hay.', 'We don’t have that.') }; const n = this.price(d.price, t.c); if (!g.economy.add(-n, T(`${t.name}: ${d.name.es}`, `${t.name}: ${d.name.en}`))) return { ok: false, msg: this.one(KNOWN.broke, serial++) }; M.sum += n; value += n; this.sold(t, q, n); if (kind === 'e') { t.keeper && (t.keeper as any).play?.({ clip: 'give_item', mask: 'armR', fade: .2 }); g.after(.1, () => { void this.nibble(q); }); return { ok: true, msg: this.one(KNOWN.sold, serial++), close: true }; } if (eat) { g.after(.1, () => { void this.dine(t, q); }); return { ok: true, msg: this.one(KNOWN.dish, serial++), close: true }; }
      if (P?.give) P.give(q, 1); else P?.inventory?.add?.(q, 1); bought++; const k: any = t.keeper; k?.play?.({ clip: 'give_item', mask: 'armR', fade: .2 }); (g.ctx.audio as any)?.play?.(d.kind === 'book' ? 'paper' : 'bag_rustle', { pos: t.q, gain: .45 });
      if (GROCER.test(t.cat) && M.yapa !== g.clock.day && (bought >= 3 || value >= 14)) { M.yapa = g.clock.day; const y = ['pan', 'platano', 'galletas'][hash(t.key + g.clock.day) % 3]; P?.give?.(y, 1); g.stat('yapa', 1); return { ok: true, msg: T(`Y su yapa: ${ITEMS[y].name.es.toLowerCase()}. No me agradezca, vuelva.`, `And a little extra: ${ITEMS[y].name.en.toLowerCase()}. Don’t thank me, come back.`) }; } if (BOOZE.test(q) && g.lastCar && !g.lastCar.removed && d2(g.lastCar.pos, g.pos) < 40 && serial++ % 2 === 0) return { ok: true, msg: T('Eso con carro afuera, no. Pasajero, sí.', 'Not with a car outside. As a passenger, fine.') }; return { ok: true, msg: this.one(t.tr.mode === 'dish' ? [T('Para llevar. Cuidado, quema.', 'To take away. Careful, it’s hot.'), ...KNOWN.sold] : KNOWN.sold, serial++) };
    };
    const own = t.key === g.estate.shopKey(t.bldg, t.shop); await this.show(new Panel(g, 'shop:' + t.key, 'shop', t.name || t.post?.title || '', own ? T('Tu negocio. Igual pagas.', 'Your business. You still pay.') : g.barrioName(g.barrioAt(t.c)), () => this.rows(t), act, { color, greeting: hi, keeper: t.keeper }), t); if (M !== this.memo[t.key]) return; this.tryOn('', false); if (bought && t.keeper && !g.testing) (g.ctx.audio as any)?.bark?.('shop_thanks', t.keeper);
  }
  /** what a workshop sells over the counter besides its work */ private shelf(t: Till): Service[] { const g = this.g, P: any = g.ctx.player; return [...(STOCK[t.cat] ?? []).filter(id => ITEMS[id]).map((id): Service => ({ id: 'g_' + id, name: ITEMS[id].name, desc: ITEMS[id].desc, price: this.price(ITEMS[id].price, t.c), run: () => { P?.give?.(id, 1); this.sold(t, id, ITEMS[id].price); return { ok: true, msg: this.one(KNOWN.sold, g.clock.day) }; } })), ...this.jobs(t)]; }
  private sold(t: Till, id: string, n: number) { const g = this.g; g.ctx.events.emit('purchase', { item: id, price: n, shop: t.key, name: t.name, cat: t.cat, by: g.ctx.player?.ent }); }
  private async show(p: Panel, t: Till | null) { const g = this.g; this.last = p; const k = t?.keeper; if (k) (k as any).lookAt = null; try { await g.hud.panel(p); } finally { p.close(); } }
  /** cash machine: the lead types, the machine counts */
  async atm(p: V3Like, held = false): Promise<void> { const g = this.g, session = this.session, P: any = g.ctx.player; if (!held) { if (this.busy) return; this.busy = true; } try { P?.play?.([`${P.ent?.sex ?? 'f'}_atm`, 'press_button'], { upper: true, loop: true, fade: .3 }); (g.ctx.audio as any)?.play?.('atm_key', { pos: p, gain: .5 }); await this.show(bankPanel(g, { atm: true }), null); } finally { if (this.session === session) { P?.unplay?.(.3); if (!held) this.busy = false; } } }
  /** what hangs in the lead's own wardrobe */
  async wardrobe(): Promise<void> { const g = this.g, session = this.session, P: any = g.ctx.player, W = P?.wardrobe; if (!W?.list || this.busy) return; this.busy = true; try { const p = new Panel(g, 'wardrobe', 'wardrobe', g.hud.t(T(`Ropero de ${displayName(g.ctx)}`, `${displayName(g.ctx)}’s wardrobe`)), T('Lo que hay limpio', 'Whatever is clean'), () => [{ id: 'own', title: T('Tu ropa', 'Your clothes'), items: W.list(g.who).filter((o: any) => o.owned).map((o: any): PanelItem => ({ id: o.id, name: o.name, kind: 'outfit', tag: o.worn ? T('puesto', 'worn') : undefined, swatch: this.lin(o.palette?.top), disabled: o.worn ? T('Lo llevas puesto.', 'You are wearing it.') : undefined, preview: (on: boolean) => this.tryOn(o.id, on) })) }], async id => { await W.wear(id, { quiet: true }); if (this.session === session) this.tryOn(id, true); return { ok: true, msg: T('Otra persona. La misma, pero planchada.', 'A different person. The same one, but ironed.') }; }, { color: g.who === 'maca' ? [.3, .05, .1] : [.02, .2, .22] }); await this.show(p, null); } finally { if (this.session === session) { this.busy = false; this.tryOn('', false); } } }

  /** bought at a cart or kiosk and eaten on the spot */
  private async nibble(id: string): Promise<void> { const g = this.g; if (this.eating) return; this.eating = true; const f = g.spawnFlow('nibble', async f => { await feed(new Scr(g, 'nibble', f), id); }); this.meal = f; await new Promise<void>(r => f.defer(() => { if (this.meal === f) { this.meal = null; this.eating = false; } r(); })); }
  // ================================================================ a plate at the table
  private async dine(t: Till, id: string): Promise<void> {
    const g = this.g, c: any = g.ctx, P: any = c.player, d = ITEMS[id]; if (this.eating || !d) return; this.eating = true; const f = g.spawnFlow('dine', async f => {
      const seat = [P.pos[0], P.pos[1], P.pos[2]], yaw = P.yaw ?? P.y1 ?? 0, still = () => P.state === P.seat || g.testing; const staff = t.keeper ?? this.tills.find(o => o.key === t.key && o.keeper)?.keeper ?? null; if (staff) (c.audio as any)?.bark?.('restaurant', staff); g.hud.toast(T(`Pediste ${d.name.es.toLowerCase()}. La cocina hace ruido: buena señal.`, `You ordered ${d.name.en.toLowerCase()}. The kitchen is making noise: a good sign.`), { icon: 'food' });
      await f.poll(() => !still() || f.t > (g.testing ? .1 : 5.5), 'kitchen'); const at = ahead(seat, yaw, .46); let y = seat[1] + .75; const h = c.physics?.raycast?.([at[0], seat[1] + 1.35, at[2]], [0, -1, 0], 1.1, 1); if (h && h.point[1] - seat[1] > .55 && h.point[1] - seat[1] < 1.12) y = h.point[1]; const drink = d.kind === 'drink', dish = serving(id, drink), own = !drink && /^(plate_|hand_)/.test(dish.plate) ? handle(g, dish.plate) : null, plate = own ? thing(g, own, [at[0], y + (dish.hand ? .035 : 0), at[2]], quat.euler([0, 0, 0, 1], yaw + Math.PI + .3, 0, 0)) : g.props.place(d.model ?? (drink ? 'cup' : 'ph:plate'), [at[0], y, at[2]], yaw + Math.PI, {}); f.defer(() => plate.remove()); (c.audio as any)?.play?.('dishes', { pos: at, gain: .5 }); if (!drink) c.fx?.burst?.('steam_food', [at[0], y + .05, at[2]], { n: 2, scale: .4 });
      if (!still()) { g.hud.toast(T('El plato llegó. Tú ya no estabas.', 'The plate arrived. You had left.')); P?.give?.(id, 1); return; } const T0 = drink ? 7 : 11; P.play?.(drink ? ['$_drink_drinking', 'eat'] : ['eat'], { upper: true, loop: true, fade: .35, dur: T0 }); (c.audio as any)?.play?.(drink ? 'drink' : 'cutlery', { pos: at, gain: .45 }); f.defer(() => P.unplay?.(.3)); let u = 0, given = 0; const steps = Math.max(1, good(d).hp);
      // the plate first: from the seat, as one looks at it
      const look = own && !g.testing ? new Scr(g, 'dine', f).cine : null; if (look) { const off = look.take(), b = ahead(seat, yaw, -.05, .16), a = ahead(seat, yaw, .02, .22); f.defer(off); look.shot({ from: [b[0], y + .52, b[2]], to: [a[0], y + .4, a[2]], look: [at[0], y + .02, at[2]], fov: 36, dur: 3.4, ease: 'io', clear: false, hand: .1 } as any); g.after(3, off); }
      await f.poll(dt => { u += dt; const k = clamp(u / T0, 0, 1); if ((k - given) * steps > 1 || k >= 1) { nourish(P, d, k - given); given = k; } return u >= T0 || !still(); }, 'eat'); if (u >= T0 * .9) { g.clock.advanceTo((g.clock.hour + .25) % 24); g.stat('meals', 1); c.events.emit('itemUsed', { id, table: true }); { const e = effect(d); g.hud.toast(T(`${d.name.es}: ${e.es}`, `${d.name.en}: ${e.en}`), { kind: 'good', icon: 'food' }); } g.hud.toast(this.one([T('Barriga llena. Lo demás puede esperar un ratito.', 'Full belly. Everything else can wait a while.'), T('El mozo mira el plato vacío con respeto.', 'The waiter looks at the empty plate with respect.'), T('La cuenta ya estaba pagada. La siesta, no.', 'The bill was already paid. The siesta wasn’t.')], hash(id)), { kind: 'good', icon: 'food' }); }
    });
    this.meal = f;
    await new Promise<void>(r => f.defer(() => {
      if (this.meal === f) { this.meal = null; this.eating = false; }
      r();
    }));
  }

  // ================================================================ the other way of asking for money
  private threat(dt: number) {
    const g = this.g, P: any = g.ctx.player, H: any = (g.ctx.combat as any)?.hud, R = this.raid; const on = !!P?.aiming && !!H?.weapon && H.weapon !== 'fists' && !P.vehicle && !g.cine.active; const v = g.ctx.view, sees = (p: V3Like) => { const x = p[0] - v.pos[0], y = p[1] + 1.2 - v.pos[1], z = p[2] - v.pos[2], d = Math.hypot(x, y, z) || 1; return (x * v.fwd[0] + y * v.fwd[1] + z * v.fwd[2]) / d > .93; };
    if (R) { const a = R.b.a; if (R.done > 0) { if ((R.done -= dt) <= 0) this.endRaid(true); return; } if (a.removed || a.ragdoll || a.alive === false || d2(a.pos, g.pos) > 14) { this.endRaid(false); return; } a.lookAt = [g.pos[0], g.pos[1] + 1.5, g.pos[2]]; if (on && sees(a.pos)) { R.off = 0; R.v += dt / (R.gun ? 6 : 8.5); } else if ((R.off += dt) > 2.2) { g.hud.toast(T('Se le pasó el susto. Ya está marcando.', 'The fright has worn off. A number is being dialled.'), { kind: 'bad' }); (g.ctx.police as any)?.crime?.('brandish', R.t.c, 2, P.ent, a); this.endRaid(false); return; } if (R.brave && !R.rang && R.v > .45) { R.rang = true; (g.ctx.police as any)?.crime?.('robbery', R.t.c, 3, P.ent, a); g.hud.toast(T('El pie buscó algo debajo del mostrador. Lo encontró.', 'A foot went looking for something under the counter. It found it.'), { kind: 'bad', icon: 'danger' }); } g.hud.bar({ v: Math.min(1, R.v), danger: true, ...T('Está vaciando la caja', 'Emptying the till') }); if (R.v >= 1) this.payOut(R); return; }
    if (!on || !this.tills.length && !this.outs.size || this.cool > 0 || this.busy || g.story.active || g.acts.active?.def.exclusive || !g.started) return; let real: Actor | null = null; for (const t of [...this.tills, ...this.outs.values()]) { const k = t.keeper; if (!t.ok || !k || t.kind === 'table' || t.cat === 'atm' || d2(k.pos, g.pos) > 6.5 || !sees(k.pos)) continue; if (t.real) { real ??= k; continue; } const M = this.mem(t.key); if (M.rob === g.clock.day || (M.till ?? 0) > g.clock.minutes) continue; this.start(t, k, H.kind === 'gun'); return; }
    if (real) { this.cool = 14; void this.say(real, real.name && !/^extra/.test(real.name) ? real.name : '', this.one(REAL)); }
  }
  private start(t: Till, k: Actor, gun: boolean) {
    const g = this.g, known = g.cast.find('elvira'); if (known && known.a === k) { this.cool = 14; void this.say(k, 'Doña Elvira', T('Baja eso, criatura, que te vas a cortar. ¿Quieres pan?', 'Put that down, dear, you’ll hurt yourself. Do you want some bread?')); g.addRep(t.c, -3, 'elvira'); return; } const card = (() => { try { return (g.ctx.peds as any)?.of?.(k); } catch { return null; } })(), brave = (card?.temper?.brave ?? (hash(t.key) % 100) / 100) > .72; const b = this.own.get(t.key)?.a === k ? this.own.get(t.key)! : g.cast.adopt(k, 'extra_robbed'); b.stop(); k.expression = 'scared'; k.play({ clip: `${k.sex}_hands_up`, loop: true, fade: .15 }); (g.ctx.audio as any)?.bark?.('shop_robbed', k, { force: true }); (g.ctx.peds as any)?.panic?.(t.c, 8, g.ctx.player?.ent); this.raid = { t, b, v: 0, off: 0, gun, brave, rang: false, done: 0 }; }
  private payOut(R: Raid) { const g = this.g, t = R.t, M = this.mem(t.key), a = R.b.a, day = g.clock.day, [lo, hi] = t.tr.cash, n = Math.round(lo + (hi - lo) * ((hash(t.key + ':' + day) % 1000) / 1000)); g.hud.bar(null); a.play({ clip: 'give_item', fade: .2 }); M.till = g.clock.minutes + 1440; M.rob = day; M.owed = n; g.addMoney(n, T('Caja ajena', 'Somebody else’s till')); g.stat('robberies', 1); g.addRep(t.c, -12, 'robbery'); g.addRespect(-1); if (!R.rang) (g.ctx.police as any)?.crime?.('robbery', t.c, undefined, g.ctx.player?.ent, a); const who = (() => { try { return (g.ctx.peds as any)?.of?.(a)?.id; } catch { return null; } })(); if (who != null) (g.ctx.peds as any)?.remember?.(who, 'robbed', 1); g.feed.event('theft', t.c, 60); g.hud.toast(T(`${soles(n)}. En la caja había además una foto de su madre. Esa no.`, `${soles(n)}. There was also a photo of the owner’s mother in the till. Not that.`), { icon: 'bank' }); R.done = 1.6; }
  private endRaid(paid: boolean) { const R = this.raid, g = this.g; this.raid = null; if (!R) return; g.hud.bar(null); this.cool = 8; const a = R.b.a; if (a.removed || a.alive === false) return; a.expression = 'scared'; a.play({ clip: `${a.sex}_cower`, loop: true, fade: .3 }); g.after(paid ? 16 : 7, () => { if (a.removed) return; a.expression = undefined; a.lookAt = null; a.stop?.(undefined as any, .4); if (![...this.own.values()].includes(R.b)) { g.cast.bodies.delete(R.b); R.b.release(); (a as any).brain = 'peds'; } }); }
  /** the till itself, when nobody stands behind it */
  private grab(e: any) { const g = this.g, main = String(e.bldg ?? '').split('~')[0], key = `${main}#${e.shop ?? 0}`, t = this.tills.find(x => x.key === key), M = this.mem(key), P: any = g.ctx.player; if (t?.keeper) { void this.say(t.keeper, t.name, T('Del otro lado, por favor. Ese lado cobra.', 'The other side, please. This side does the charging.')); return; } if (t?.real) { g.hud.toast(T('La caja está con llave. Y la llave tiene dueño.', 'The till is locked. And the key has an owner.')); return; } if ((M.till ?? 0) > g.clock.minutes) { g.hud.toast(T('Vacía. Queda un botón y un recibo de luz.', 'Empty. A button and an electricity bill, that’s all.')); return; } const tr = t?.tr ?? GENERIC, n = Math.round(tr.cash[0] * (this.isOpen(main, e.shop ?? 0) ? .6 : .25)); M.till = g.clock.minutes + 1440; M.rob = g.clock.day; M.owed = n; P?.play?.(['pickup_table', 'press_button'], { upper: true }); (g.ctx.audio as any)?.play?.('till', { pos: e.pos, gain: .7 }); g.addMoney(n, T('Caja ajena', 'Somebody else’s till')); g.addRep(e.pos, -5, 'theft'); g.stat('tills', 1); (g.ctx.police as any)?.crime?.('theft', e.pos, undefined, P?.ent); }
  /** for tests */ get state_() { return { where: this.where, tills: this.tills.map(t => ({ key: t.key, cat: t.cat, name: t.name, kind: t.kind, ok: t.ok, open: t.open, keeper: !!t.keeper })), outs: [...this.outs.values()].map(t => ({ key: t.key, cat: t.cat, ok: t.ok })), raid: !!this.raid, own: this.own.size }; }
}
void Flow; void uniq; void yawTo;
