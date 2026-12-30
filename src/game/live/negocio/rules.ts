// «Mi negocio»: a second-hand cart of one's own, then a stand, then a second cart. Everything that is arithmetic lives here, once, for the computer and the phone:
// goods, freshness, prices, customers, helpers, the till, trouble. No scene, no clock and no money of its own: whoever calls brings those.
import type { L } from '../../types';

import { cleanName } from '../../../player/clean';
import { badName } from '../../../online/names';
const T = (es: string, en: string): L => ({ es, en });
export type Trade = 'emoliente' | 'sanguche' | 'wok';
export type Level = 0 | 1 | 2;
export type Foot = 'parque' | 'oficina' | 'malecon' | 'noche';
export interface Good { /** item of the shop system */ id: string; name: L; /** «dos emolientes» */ many: L; /** bought in the morning */ cost: number; list: number; /** days before it goes off */ fresh: number }
export interface TradeSpec { name: L; desc: L; price: number; goods: Good[]; /** what sells when: factor for one hour of the day */ when(h: number): number; /** weather that helps */ cold: number }
const bump = (h: number, at: number, wide: number) => Math.max(0, 1 - Math.abs(((h - at + 36) % 24) - 12) / wide);
export const TRADES: Record<Trade, TradeSpec> = {
  emoliente: { name: T('Emoliente y pan', 'Emoliente and rolls'), desc: T('Barata de comprar, barata de llenar. Vive del frío y de los que madrugan.', 'Cheap to buy, cheap to fill. It lives off the cold and the early risers.'), price: 290, cold: 1.45, when: h => .35 + 1.1 * bump(h, 7.5, 3.5) + 1.1 * bump(h, 20, 4),
    goods: [{ id: 'emoliente', name: T('emoliente', 'emoliente'), many: T('emolientes', 'emolientes'), cost: 1.2, list: 4, fresh: 1 }, { id: 'pan_palta', name: T('pan con palta', 'roll with avocado'), many: T('panes con palta', 'rolls with avocado'), cost: 2, list: 5, fresh: 1 }] },
  sanguche: { name: T('Sánguches', 'Sandwiches'), desc: T('El almuerzo del que no tiene almuerzo. Pide más dinero y deja más dinero.', 'Lunch for whoever has no lunch. Costs more, leaves more.'), price: 900, cold: 1, when: h => .4 + 1.3 * bump(h, 13, 3.5) + .8 * bump(h, 19.5, 3),
    goods: [{ id: 'butifarra', name: T('butifarra', 'butifarra'), many: T('butifarras', 'butifarras'), cost: 5, list: 14, fresh: 2 }, { id: 'triple', name: T('triple', 'triple'), many: T('triples', 'triples'), cost: 3.5, list: 10, fresh: 1 }, { id: 'jugo', name: T('jugo', 'juice'), many: T('jugos', 'juices'), cost: 2.8, list: 8, fresh: 1 }] },
  wok: { name: T('Lomo al wok', 'Lomo from the wok'), desc: T('Fuego, humo y cola en la vereda. La carne es cara y no espera.', 'Fire, smoke and a queue on the pavement. The meat is dear and does not wait.'), price: 1600, cold: 1.1, when: h => .3 + 1.2 * bump(h, 13.5, 3) + 1.4 * bump(h, 21, 4),
    goods: [{ id: 'lomo', name: T('lomo saltado', 'lomo saltado'), many: T('lomos saltados', 'lomo saltados'), cost: 11, list: 26, fresh: 1 }, { id: 'chaufa', name: T('chaufa', 'chaufa'), many: T('chaufas', 'chaufas'), cost: 7.5, list: 20, fresh: 1 }, { id: 'chicha', name: T('chicha', 'chicha'), many: T('chichas', 'chichas'), cost: 1.4, list: 5, fresh: 3 }] },
};
export const good = (id: string): Good | undefined => Object.values(TRADES).flatMap(t => t.goods).find(g => g.id === id);
export const LEVELS: { name: L; k: number; want: number }[] = [{ name: T('de amigo', 'friendly'), k: .8, want: 1.3 }, { name: T('normal', 'normal'), k: 1, want: 1 }, { name: T('de turista', 'tourist'), k: 1.3, want: .58 }];
/** what one buys at the market: dearer goods bring people back, cheap ones bring them back to complain */
export type Grade = 0 | 1 | 2;
export const GRADES: { name: L; desc: L; cost: number; want: number; /** reputation it leads to in the long run */ fame: number }[] = [
  { name: T('de oferta', 'on offer'), desc: T('Sale un cuarto más barata. Se nota, y te lo van a decir.', 'A quarter cheaper. It shows, and people will tell you.'), cost: .75, want: .82, fame: 26 },
  { name: T('normal', 'ordinary'), desc: T('La de siempre. Nadie reclama, nadie escribe poemas.', 'The usual. Nobody complains, nobody writes poems.'), cost: 1, want: 1, fame: 58 },
  { name: T('de la buena', 'the good stuff'), desc: T('Cuesta casi un tercio más. La gente vuelve y trae a su prima.', 'Costs almost a third more. People come back and bring their cousin.'), cost: 1.3, want: 1.16, fame: 88 },
];
/** what a portion costs the customer, in whole soles */
export const priced = (id: string, level: Level) => { const g = good(id); return g ? Math.max(1, Math.round(g.list * LEVELS[level].k)) : 0; };
export interface Helper { id: string; name: string; wage: number; skill: number; desc: L; /** portions a day that never reach a customer */ eats: number }
export const HELPERS: Helper[] = [
  { id: 'yoni', name: 'Yoni', wage: 12, skill: .55, eats: 2, desc: T('Buena gente. Se come dos porciones al día «para control de calidad».', 'A good soul. Eats two portions a day “for quality control”.') },
  { id: 'charo', name: 'Señora Charo', wage: 24, skill: .85, eats: 0, desc: T('Vende hasta el cartel. Cobra lo que vale y no fía ni a su hermana.', 'She would sell the sign itself. Costs what she’s worth and gives no credit, not even to her sister.') },
  { id: 'lucho', name: 'Lucho', wage: 17, skill: .7, eats: 0, desc: T('Era cobrador de combi: nadie se le va sin pagar. Grita el menú como si fuera la ruta.', 'He used to collect fares on a combi: nobody leaves without paying. He shouts the menu as if it were the route.') },
];
export const FOOT: Record<Foot, (h: number) => number> = {
  parque: h => .25 + 1.1 * bump(h, 18.5, 6), oficina: h => .15 + 1.1 * bump(h, 8.5, 3) + 1.2 * bump(h, 13.5, 3), malecon: h => .2 + .5 * bump(h, 8, 3) + 1.4 * bump(h, 17.5, 4), noche: h => .15 + 1.6 * bump(h, 22, 5),
};
/** what one pays the city for the square metre of pavement, a week at a time */
export const PERMIT = 45, FINE = 45, CUPO = 60, STAND = 2400, STAND_SOLD = 1000, STAND_FAME = 40, WEEK = 168, AWNING = 140, PLASTIC = 25, TWO_SOLD = 1800, TWO_FAME = 45, /** nobody comes twice within so many hours */ CALM = 10;
/** more than this in the drawer overnight tempts people */
export const SAFE = 250;
export const room = (b: Biz) => b.stage === 2 ? 96 : 40;
export interface Biz {
  stage: 0 | 1 | 2; trade: Trade; spot: string; /** one of our own names, while nothing is written */ name: number; /** what the player had painted on it, already cleaned. Never leaves this device */ label: string; /** colours */ coat: number; /** what one buys */ grade: Grade; /** the helper goes to the market, out of the till */ auto: boolean;
  /** portions and the hour at which the oldest go off */ stock: Record<string, { n: number; off: number; /** 0 to 2, how good they are */ q?: number }>; level: Record<string, Level>;
  till: number; sold: number; served: number; /** 0 to 100 */ fame: number; helper: string;
  /** hour up to which everything is reckoned */ at: number; wageAt: number; permit: number;
  /** unpaid tabs: amount and the hour they come back, or do not */ tabs: { n: number; at: number; honest: boolean }[];
  /** the men with the notebook: when they come next, how often they were paid, whether they were sent away */ cupo: { at: number; paid: number; no: number };
  inspectAt: number; /** closed by the inspector until */ shut: number; /** nobody drops by before */ calm: number;
  /** how often each of the regulars was served well */ regs: Record<string, number>;
  /** a week of drizzle: when the next may come, until when this one lasts, what one did about it */ rain: { at: number; until: number; dry: number }; awning: boolean;
  /** somebody with the same idea across the street */ rival: { at: number; until: number; k: number }; thief: number;
  /** real time at which this was last looked at, ms */ seen: number; /** the second cart: a whole one, run by a helper */ two: Biz | null;
  /** what happened while nobody looked, newest first */ news: L[]; seed: number;
}
export const empty = (): Biz => ({ stage: 0, trade: 'emoliente', spot: '', name: 0, label: '', coat: 0, grade: 1, auto: false, shut: 0, calm: 0, regs: {}, rain: { at: 0, until: 0, dry: 0 }, awning: false, rival: { at: 0, until: 0, k: 1 }, thief: 0, seen: 0, two: null, stock: {}, level: {}, till: 0, sold: 0, served: 0, fame: 20, helper: '', at: 0, wageAt: 0, permit: 0, tabs: [], cupo: { at: 0, paid: 0, no: 0 }, inspectAt: 0, news: [], seed: 1 });
// ---------------------------------------------------------------- the sign
export const SIGN_MAX = 18;
/** What the player writes on the cart. Plain letters, one line, and nothing one could not hang over a pavement: '' when nothing is left of it.
 * It is painted on this device only. Whoever wants to send it to other players one day must still put it through `publicName`. */
export function cleanSign(raw: unknown): string { const s = cleanName(raw, SIGN_MAX); return !s || badName(s) || badName(raw as string) ? '' : s; }
export interface Coat { id: string; name: L; paper: string; ink: string; edge: string; /** cloth of the awning, linear */ cloth: [number, number, number] }
export const COATS: Coat[] = [
  { id: 'crema', name: T('Crema y café', 'Cream and brown'), paper: '#e9cf97', ink: '#5b2d0c', edge: '#fff4d6', cloth: [.62, .40, .16] },
  { id: 'verde', name: T('Verde botella y oro', 'Bottle green and gold'), paper: '#14483f', ink: '#f7e9bf', edge: '#0a2621', cloth: [.03, .19, .14] },
  { id: 'rojo', name: T('Rojo y amarillo', 'Red and yellow'), paper: '#a81e16', ink: '#ffd23c', edge: '#4d0905', cloth: [.46, .03, .02] },
  { id: 'azul', name: T('Azul y blanco', 'Blue and white'), paper: '#17479e', ink: '#ffffff', edge: '#0a2354', cloth: [.03, .10, .40] },
  { id: 'rosa', name: T('Rosado chicha', 'Chicha pink'), paper: '#1a1020', ink: '#ff4fa3', edge: '#ffe14a', cloth: [.62, .06, .26] },
  { id: 'celeste', name: T('Celeste y naranja', 'Sky blue and orange'), paper: '#bfe4ea', ink: '#d8570f', edge: '#ffffff', cloth: [.18, .48, .58] },
];
// ---------------------------------------------------------------- people who come back
/** `g`: which good of the board, `n`: how many. What they say is in text.ts */
export const REGS: { id: string; g: number; n: number }[] = [{ id: 'hilario', g: 0, n: 1 }, { id: 'nieves', g: 1, n: 2 }, { id: 'goyo', g: 0, n: 3 }, { id: 'pilar', g: 1, n: 1 }, { id: 'remo', g: 0, n: 2 }];
/** from this visit on they only say «lo de siempre» */
export const KNOWN = 2;
export const usual = (b: Biz, id: string): Line[] => { const r = REGS.find(x => x.id === id)!, L = TRADES[b.trade].goods; return [{ id: L[r.g % L.length].id, n: r.n }]; };

const num = (v: any, max = 1e9, min = 0) => Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : min;
/** out of a save file, whatever it holds */
export function read(v: any, spots: readonly { id: string }[], second = false): Biz {
  const b = empty(); if (!v || typeof v !== 'object' || !Object.hasOwn(TRADES, String(v.trade)) || ![1, 2].includes(v.stage) || !spots.some(s => s.id === v.spot)) return b;
  b.stage = v.stage; b.trade = v.trade; b.spot = v.spot; b.name = Math.floor(num(v.name, 5)); for (const g of TRADES[b.trade].goods) { const s = v.stock?.[g.id]; if (s && num(s.n) >= 1) b.stock[g.id] = { n: Math.floor(num(s.n, 96)), off: num(s.off), q: s.q === undefined ? 1 : num(s.q, 2) }; const l = v.level?.[g.id]; if (l === 0 || l === 2) b.level[g.id] = l; }
  b.till = Math.round(num(v.till, 1e6)); b.sold = Math.round(num(v.sold)); b.served = Math.floor(num(v.served)); b.fame = num(v.fame, 100); b.helper = HELPERS.some(h => h.id === v.helper) ? v.helper : ''; b.at = num(v.at); b.wageAt = num(v.wageAt); b.permit = num(v.permit); b.inspectAt = num(v.inspectAt); b.seed = Math.floor(num(v.seed, 4294967295));
  b.label = cleanSign(v.label); b.coat = Math.floor(num(v.coat, COATS.length - 1)); b.grade = ([0, 1, 2] as const).find(g => g === v.grade) ?? 1; b.auto = v.auto === true; b.shut = num(v.shut); b.calm = num(v.calm); b.awning = v.awning === true; b.thief = num(v.thief); b.seen = num(v.seen, 1e14);
  for (const r of REGS) { const n = Math.floor(num(v.regs?.[r.id], 99)); if (n) b.regs[r.id] = n; } b.rain = { at: num(v.rain?.at), until: num(v.rain?.until), dry: num(v.rain?.dry, 1) }; b.rival = { at: num(v.rival?.at), until: num(v.rival?.until), k: v.rival ? num(v.rival.k, 2) : 1 };
  if (!second && v.two) { const w = read(v.two, spots, true); if (w.stage && w.spot !== b.spot) b.two = w; }
  if (Array.isArray(v.tabs)) b.tabs = v.tabs.slice(0, 6).filter((t: any) => t && num(t.n, 200) > 0).map((t: any) => ({ n: Math.round(num(t.n, 200)), at: num(t.at), honest: !!t.honest })); b.cupo = { at: num(v.cupo?.at), paid: Math.floor(num(v.cupo?.paid, 999)), no: Math.floor(num(v.cupo?.no, 999)) };
  if (Array.isArray(v.news)) b.news = v.news.slice(0, 5).filter((n: any) => typeof n?.es === 'string' && typeof n?.en === 'string').map((n: any) => T(n.es.slice(0, 200), n.en.slice(0, 200))); return b;
}
const mix = (s: number) => { let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const dice = (seed: number) => { let s = seed >>> 0; return () => mix(s = (s + 0x6d2b79f5) >>> 0); };
const rnd = (b: Biz) => mix(b.seed = (b.seed + 0x6d2b79f5) >>> 0);
const note = (b: Biz, es: string, en: string) => { b.news.unshift(T(es, en)); b.news.length = Math.min(5, b.news.length); };
const S = (n: number) => 'S/ ' + Math.round(n);
const plural = (g: Good, n: number): L => n === 1 ? g.name : g.many;
export const stocked = (b: Biz) => Object.values(b.stock).reduce((a, s) => a + s.n, 0);

/** something lasts until `t`; 0 is never */
export const lasts = (t: number, now: number) => t !== 0 && t > now;
export type Weather = 'clear' | 'grey' | 'wet';
/** the drizzle and what one did about it */
export const roofed = (b: Biz) => b.awning || b.stage === 2;
function sky(b: Biz, w: Weather): number {
  const c = TRADES[b.trade].cold, wet = w === 'wet' || w === 'grey' && lasts(b.rain.until, b.at); if (w === 'clear') return 1 / Math.sqrt(c);
  return !wet ? c : c * (roofed(b) ? .95 : b.rain.dry && lasts(b.rain.until, b.at) ? .8 : .5);
}
/** how much one good tempts: its price and how good it is */
const tempts = (b: Biz, id: string) => LEVELS[b.level[id] ?? 1].want * (.82 + .17 * (b.stock[id]?.q ?? b.grade));
/** how much the whole board tempts: what is there to buy */
export function appeal(b: Biz): number { const L = TRADES[b.trade].goods, have = L.filter(g => b.stock[g.id]); return have.length ? have.reduce((a, g) => a + tempts(b, g.id), 0) / have.length * (.7 + .3 * have.length / L.length) : 0; }
/** people who would stop in one hour, with everything that decides it except the board */
export function demand(b: Biz, foot: Foot, h: number, w: Weather): number {
  return 15 * FOOT[foot](h) * TRADES[b.trade].when(h) * sky(b, w) * (.55 + b.fame / 110) * (b.stage === 2 ? 1.5 : 1) * (lasts(b.rival.until, b.at) ? b.rival.k : 1);
}
/** takes one portion out; false when there is none */
export function take(b: Biz, id: string, n = 1): boolean { const s = b.stock[id]; if (!s || s.n < n) return false; if (!(s.n -= n)) delete b.stock[id]; return true; }
/** portions into the crate: the hour at which they go off and how good they are is that of the mixture */
function put(b: Biz, id: string, n: number, q: number, now: number) { const g = good(id)!, s = b.stock[id], off = now + g.fresh * 24; b.stock[id] = s ? { n: s.n + n, off: Math.round((s.off * s.n + off * n) / (s.n + n)), q: Math.round(((s.q ?? 1) * s.n + q * n) / (s.n + n) * 100) / 100 } : { n, off, q }; }
/** what a crate of eight costs today */
export const crate = (b: Biz, id: string, at = b.at) => Math.round(wholesale(id, at) * GRADES[b.grade].cost * PACK);
/** one customer of the helper's */
function sells(b: Biz): boolean {
  const L = TRADES[b.trade].goods, sum = L.reduce((a, g) => a + tempts(b, g.id), 0); let k = rnd(b) * sum, g = L.find(x => (k -= tempts(b, x.id)) <= 0) ?? L[0];
  if (!b.stock[g.id]) { const have = L.filter(x => b.stock[x.id]); if (!have.length || rnd(b) < .5) return false; g = have[Math.floor(rnd(b) * have.length)]; }
  const p = priced(g.id, b.level[g.id] ?? 1), q = b.stock[g.id].q ?? 1, to = GRADES[0].fame + (GRADES[2].fame - GRADES[0].fame) * q / 2 + [8, 0, -14][b.level[g.id] ?? 1]; if (!take(b, g.id)) return false;
  b.till += p; b.sold += p; b.served++; b.fame = Math.min(100, Math.max(0, b.fame + (to - b.fame) * .004)); return true;
}
/** the hours nobody stands there: the helper sells, food goes off, tabs come in, wages are due. Whole hours only, at most a week at a time */
export function pass(b: Biz, now: number, foot: Foot, w: Weather): void {
  if (!b.stage) { b.at = now; return; } if (now - b.at > WEEK) b.at = now - WEEK; const list = TRADES[b.trade].goods;
  while (b.at + 1 <= now) {
    b.at++; const h = ((Math.floor(b.at) % 24) + 24) % 24, help = HELPERS.find(x => x.id === b.helper);
    for (const [id, s] of Object.entries(b.stock)) if (b.at >= s.off) { const g = good(id)!; note(b, `Se malogró: ${s.n} ${plural(g, s.n).es}.`, `Went off: ${s.n} ${plural(g, s.n).en}.`); delete b.stock[id]; }
    if (help) {
      if (b.at >= b.wageAt) { b.wageAt = b.at + 24; if (b.till >= help.wage) b.till -= help.wage; else { note(b, `${help.name} no cobró y se fue. Con educación, pero se fue.`, `${help.name} wasn’t paid and left. Politely, but left.`); b.helper = ''; b.auto = false; b.fame = Math.max(0, b.fame - 4); continue; } for (let i = 0; i < help.eats; i++) { const id = list.map(g => g.id).find(x => b.stock[x]); if (id) take(b, id); } }
      // to the market before the city wakes up, with what is in the till, and a tenth on top for the bus and the haggling
      if (b.auto && h === 6 && b.permit > b.at) { let short = false; for (const g of list) for (let i = 0; i < 3 && (b.stock[g.id]?.n ?? 0) < (b.stage === 2 ? 18 : 10) && room(b) - stocked(b) >= PACK; i++) { const c = Math.round(crate(b, g.id) * 1.1); if (b.till < c + help.wage) { short = true; break; } b.till -= c; put(b, g.id, PACK, b.grade, b.at); } if (short && !stocked(b)) note(b, `${help.name} fue al mercado y volvió con la bolsa vacía: no había en la caja.`, `${help.name} went to the market and came back with an empty bag: there was nothing in the till.`); }
      if (h >= 6 && h < 24 && b.permit > b.at && !lasts(b.shut, b.at)) { let n = demand(b, foot, h, w) * appeal(b) * help.skill * .5; n = Math.floor(n) + (rnd(b) < n % 1 ? 1 : 0); for (; n > 0; n--) sells(b);
        if (h === 20 && stocked(b) && rnd(b) < .35) { const dear = list.some(g => b.level[g.id] === 2), poor = list.some(g => (b.stock[g.id]?.q ?? 1) < .6); if (poor) { b.fame = Math.max(0, b.fame - 2); note(b, 'Un cliente devolvió la mitad: «Esto ya vio pasar tres alcaldes».', 'A customer brought half of it back: “This has seen three mayors come and go”.'); } else if (dear) { b.fame = Math.max(0, b.fame - 1.5); note(b, 'Preguntaron si el precio incluye el asiento. No hay asiento.', 'Somebody asked whether the price includes the seat. There is no seat.'); } } }
    }
    b.tabs = b.tabs.filter(t => { if (t.at > b.at) return true; if (t.honest) { b.till += t.n + 1; note(b, `Volvió el que te debía: ${S(t.n)}, y un sol «por la confianza».`, `The one who owed you came back: ${S(t.n)}, plus one sol “for trusting me”.`); b.fame = Math.min(100, b.fame + 2); } else note(b, `El que te debía ${S(t.n)} ahora camina por la otra vereda.`, `The one who owed you ${S(t.n)} now uses the other pavement.`); return false; });
    if (h === 3 && b.till > SAFE && b.stage === 1 && rnd(b) < .4) { const n = Math.round(b.till * .35); b.till -= n; note(b, `Anoche abrieron la caja: faltan ${S(n)}. La plata duerme mejor contigo.`, `The till was opened last night: ${S(n)} missing. Money sleeps better with you.`); }
  }
}
/** hours that count while the game was closed, and what an hour is worth then */
export const AWAY = 8;
/** The game was closed for `ms`. A helper goes on selling what is on the cart, for at most AWAY hours and at half speed; nothing goes off, nobody drops by, the clock of the city stands still */
export function away(b: Biz, ms: number, foot: Foot): number {
  const help = HELPERS.find(x => x.id === b.helper), n = Math.min(AWAY, Math.floor(ms / 3.6e6)); if (!b.stage || !help || !(n > 0) || b.permit <= b.at || lasts(b.shut, b.at)) return 0; const was = b.till;
  for (let i = 0; i < n; i++) { let k = demand(b, foot, 10 + i, 'grey') * appeal(b) * help.skill * .25; k = Math.floor(k) + (rnd(b) < k % 1 ? 1 : 0); for (; k > 0; k--) sells(b); }
  b.till = Math.max(was, Math.round(b.till - help.wage * n / 24)); const got = Math.round(b.till - was); if (got > 0) note(b, `Mientras no jugabas, ${help.name} vendió por ${S(got)} limpios.`, `While you weren’t playing, ${help.name} made ${S(got)} after wages.`); return got;
}

// ---------------------------------------------------------------- behind the cart
export interface Line { id: string; n: number }
export interface Customer { lines: Line[]; sum: number; /** the note they pay with */ note: number; /** three plates to choose from, one of them what was asked for */ plates: Line[][]; right: number; changes: number[]; change: number; /** wants to pay tomorrow */ tab: boolean; ask: L; who: number;
  /** one of the regulars, and whether they already say «lo de siempre» */ reg?: string; usual?: boolean; /** thinks it is too dear: what they offer, and what they would pay */ bid?: { offer: number; max: number } }
const ASK: ((o: L) => L)[] = [o => T(`Buenas. ${cap(o.es)}, por favor.`, `Hello. ${cap(o.en)}, please.`), o => T(`${cap(o.es)}. Y rapidito, que se me va el micro.`, `${cap(o.en)}. And quickly, my bus is leaving.`), o => T(`A ver… ${o.es}. No, sí, eso. ${cap(o.es)}.`, `Let’s see… ${o.en}. No, yes, that. ${cap(o.en)}.`), o => T(`Me dijeron que aquí es bueno. ${cap(o.es)}, a ver si es verdad.`, `They told me it’s good here. ${cap(o.en)}, let’s see if it’s true.`), o => T(`${cap(o.es)}. Mi doctor no tiene que enterarse.`, `${cap(o.en)}. My doctor doesn’t need to know.`), o => T(`Lo de siempre. ¿No me conoces? ${cap(o.es)}, pues.`, `The usual. Don’t you know me? ${cap(o.en)}, then.`)];
const TAB = (o: L) => T(`${cap(o.es)}. Te pago mañana, palabra. Pregunta por mí: todos me conocen.`, `${cap(o.en)}. I’ll pay tomorrow, my word. Ask about me: everybody knows me.`);
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const NUM: L[] = [T('un', 'one'), T('dos', 'two'), T('tres', 'three')];
const FEM = /^(butifarra|chicha)$/;
/** «dos emolientes y un pan con palta» */
export function spoken(lines: Line[]): L {
  const f = (k: 'es' | 'en') => lines.map(l => { const g = good(l.id)!, m = k === 'es' && l.n === 1 && FEM.test(l.id) ? 'una' : NUM[l.n - 1][k]; return m + ' ' + plural(g, l.n)[k]; }).join(k === 'es' ? ' y ' : ' and '); return T(f('es'), f('en'));
}
export const same = (a: Line[], b: Line[]) => a.length === b.length && a.every(l => b.some(m => m.id === l.id && m.n === l.n));
const NOTES = [10, 20, 50, 100];
/** note and change for a sum that is agreed */
function cash(c: Customer, r: () => number) {
  const usable = NOTES.filter(n => n >= c.sum); c.note = usable.length ? usable[Math.min(usable.length - 1, r() < .7 ? 0 : 1)] : Math.ceil(c.sum / 100) * 100; const d = c.change = c.note - c.sum;
  const wrong = [d + 10, d - 10, d + 1, d - 1, d + 5].filter(n => n >= 0), L = [...new Set([d, wrong[Math.floor(r() * 2)] ?? d + 2, wrong[2]])]; while (L.length < 3) L.push(d + 1 + L.length); c.changes = L.sort((a, z) => a - z);
}
/** An hour of standing there oneself: up to six people, each with an order to remember, perhaps a price to argue about, and change to give */
export class Shift {
  n = 0; good = 0; earned = 0; tips = 0; /** without a mistake in a row, and the best run */ row = 0; best = 0; private slip = false; readonly total: number; private r: () => number; now: Customer | null = null; private last: { id: string; sum: number; q: number; left: number } | null = null; private seen = new Set<string>();
  constructor(readonly b: Biz, readonly foot: Foot, readonly hour: number, w: Weather) { this.r = dice(Math.floor(rnd(b) * 1e9)); const n = demand(b, foot, hour, w) * appeal(b) * .8; this.total = Math.min(6, Math.floor(n) + (this.r() < n % 1 ? 1 : 0)); }
  private fame(n: number) { this.b.fame = Math.min(100, Math.max(0, this.b.fame + n)); }
  /** the next one in the queue, or null: nobody left, or nothing left to sell */
  next(): Customer | null {
    const { b, r } = this, have = Object.entries(b.stock).filter(([, s]) => s.n > 0).map(([id]) => id); this.now = null; this.last = null; this.slip = false; if (this.n >= this.total || !have.length) return null; this.n++;
    const known = REGS.filter(x => !this.seen.has(x.id) && usual(b, x.id).every(l => (b.stock[l.id]?.n ?? 0) >= l.n)), reg = b.fame >= 15 && known.length && r() < .42 ? known[Math.floor(r() * known.length)] : undefined; let lines: Line[] = [];
    if (reg) { this.seen.add(reg.id); lines = usual(b, reg.id); } else { const pick = () => have.splice(Math.floor(r() * have.length), 1)[0], kinds = have.length > 1 && r() < .55 ? 2 : 1; for (let i = 0; i < kinds; i++) { const id = pick(); lines.push({ id, n: Math.min(b.stock[id].n, 1 + Math.floor(r() * (kinds > 1 ? 2 : 3))) }); } }
    const sum = lines.reduce((a, l) => a + l.n * priced(l.id, b.level[l.id] ?? 1), 0), all = TRADES[b.trade].goods.map(g => g.id), bad: Line[][] = [], add = (q: Line[]) => { if (!same(q, lines) && !bad.some(x => same(x, q)) && q.every(l => l.n > 0 && l.n < 4)) bad.push(q); };
    add(lines.map((l, i) => i ? l : { id: l.id, n: l.n % 3 + 1 })); for (const id of all) if (!lines.some(l => l.id === id)) add(lines.map((l, i) => i ? l : { id, n: l.n })); add(lines.map(l => ({ id: l.id, n: l.n > 1 ? l.n - 1 : 2 }))); add(lines.length > 1 ? [lines[0]] : [...lines, { id: all.find(x => x !== lines[0].id)!, n: 1 }]);
    const plates = [...bad.slice(0, 2)], right = Math.floor(r() * 3); plates.splice(right, 0, lines); const tab = !reg && r() < .1, dear = lines.some(l => b.level[l.id] === 2), cheap = lines.every(l => b.level[l.id] === 0);
    const o = spoken(lines), usual_ = !!reg && (b.regs[reg.id] ?? 0) >= KNOWN, c: Customer = { lines, sum, note: 0, plates, right, changes: [], change: 0, tab, ask: usual_ ? T('Lo de siempre, pues.', 'The usual, then.') : tab ? TAB(o) : ASK[Math.floor(r() * ASK.length)](o), who: Math.floor(r() * 1000), reg: reg?.id, usual: usual_ };
    if (!tab && !reg && sum >= 6 && r() < (dear ? .55 : cheap ? .06 : .24)) { const offer = Math.max(1, Math.floor(sum * (.68 + r() * .14))); c.bid = { offer, max: offer + (sum - offer) * r() }; } cash(c, r); return this.now = c;
  }
  /** «¿Cuánto es lo último?» Holding the price is a gamble, half way is safe, and giving in makes friends. False: they left */
  haggle(a: 'firm' | 'half' | 'yes'): boolean {
    const c = this.now, B = c?.bid; if (!c || !B) return true; c.bid = undefined; if (a === 'firm') { if (B.max >= c.sum * .92 || this.r() < .3 + this.b.fame / 220) return true; this.now = null; this.row = 0; this.fame(-.5); return false; }
    c.sum = a === 'yes' ? B.offer : Math.round((c.sum + B.offer) / 2); if (a === 'yes') this.fame(.8); cash(c, this.r); return true;
  }
  /** the plate is handed over. A wrong one comes back, once, and costs patience */
  serve(k: number): boolean { const c = this.now; if (!c) return false; if (k === c.right) return true; this.slip = true; this.row = 0; this.fame(c.usual ? -2.5 : -1.5); return false; }
  private sold(c: Customer) { const l = c.lines[0], s = this.b.stock[l.id]; this.last = { id: l.id, sum: c.sum, q: s?.q ?? 1, left: (s?.off ?? 1e9) - this.b.at }; for (const x of c.lines) take(this.b, x.id, x.n); this.b.served++; }
  /** «mañana te pago»: yes puts it on the tab, no sends them away */
  tab(yes: boolean): void { const c = this.now, { b } = this; if (!c) return; this.now = null; if (!yes) return; this.sold(c); this.last = null; b.tabs.push({ n: c.sum, at: b.at + 20 + Math.floor(this.r() * 12), honest: this.r() < .7 }); this.fame(1); this.good++; }
  /** the change. Too much is a gift, too little is noticed. `quick`: they hardly had to wait. Returns what stays in the till */
  pay(change: number, quick = false): { kept: number; tip: number; k: 'exact' | 'much' | 'short' } {
    const c = this.now, { b } = this; if (!c) return { kept: 0, tip: 0, k: 'exact' }; this.now = null; this.sold(c); const k = change === c.change ? 'exact' : change > c.change ? 'much' : 'short', clean = k === 'exact' && !this.slip; if (clean) this.best = Math.max(this.best, ++this.row); else this.row = 0;
    const tip = k === 'exact' && this.r() < .22 + .1 * Math.min(4, this.row) + (quick ? .2 : 0) + (c.reg ? .15 : 0) ? 1 + Math.floor(this.r() * (2 + c.sum / 20)) : 0, kept = k === 'much' ? c.note - change : c.sum + tip;
    b.till += Math.max(0, kept); b.sold += c.sum; this.earned += kept; this.tips += tip; if (k === 'short') this.fame(-2.5); else { this.fame(k === 'exact' ? 1.4 : .8); this.good++; } if (c.reg) b.regs[c.reg] = Math.min(99, Math.max(0, (b.regs[c.reg] ?? 0) + (clean ? 1 : -1))); return { kept, tip, k };
  }
  /** they come back with half of it: too old, or too cheap a good. Once per customer, and only when there is something in it */
  complaint(): 'old' | 'cheap' | null { const l = this.last; if (!l) return null; if (l.left < 6 && this.r() < .4) return 'old'; if (l.q < .6 && this.r() < .3) return 'cheap'; this.last = null; return null; }
  settle(a: 'back' | 'again' | 'no'): number {
    const l = this.last, { b } = this; if (!l) return 0; this.last = null; if (a === 'back') { const n = Math.min(l.sum, Math.floor(b.till)); b.till -= n; this.earned -= n; this.fame(1); return n; } if (a === 'again' && take(b, l.id)) { this.fame(.6); return 0; } this.fame(-4); this.row = 0; return 0;
  }
  /** they gave up waiting */ lose(): void { if (this.now) { this.now = null; this.row = 0; this.fame(-2); } }
}

// ---------------------------------------------------------------- the desk: one list of rows, one way to press them
export interface Row { id: string; name: L; desc: L; price?: number; off?: L; icon?: string; /** a colour to show, #rrggbb */ swatch?: string; /** small word on the right */ tag?: L }
export interface Section { id: string; title: L; rows: Row[]; /** the whole drawer in a few words, for a list of drawers */ brief?: L }
export interface Purse { readonly money: number; /** false: not enough, nothing taken */ pay(n: number, why: L): boolean; gain(n: number, why: L): void }
export interface Spot { id: string; name: L; desc: L; pos: [number, number]; yaw: number; foot: Foot }
export interface Result { ok: boolean; msg: L; close?: boolean; go?: Spot; /** the caller opens a line to write on, and calls rename() */ write?: boolean; /** the caller shows the other cart */ turn?: boolean }
const no = (es: string, en: string): Result => ({ ok: false, msg: T(es, en) }), yes = (es: string, en: string, close = false): Result => ({ ok: true, msg: T(es, en), close });
export const NAMES: ((who: string) => L)[] = [w => T(`Lo de ${w}`, `Lo de ${w}`), w => T(`Carretilla ${w}`, `Carretilla ${w}`), () => T('La Última Garúa', 'La Última Garúa'), () => T('Sin Apuro', 'Sin Apuro'), () => T('El Vuelto Exacto', 'El Vuelto Exacto'), () => T('Aquí Nomás', 'Aquí Nomás')];
/** what the sign says */
export const signText = (b: Biz, who: string): L => b.label ? T(b.label, b.label) : NAMES[b.name](who);
export function rename(b: Biz, raw: unknown): Result { const s = cleanSign(raw); if (!s) return no('El pintor dice que eso no lo pinta.', 'The sign painter says he won’t paint that.'); b.label = s; return yes(`«${s}». El pintor ya está mezclando colores.`, `“${s}”. The sign painter is already mixing colours.`); }
/** what the wholesaler asks today: up to a fifth more or less */
export const wholesale = (id: string, at: number) => { const g = good(id)!; return Math.round(g.cost * (1 + .2 * Math.sin(Math.floor(at / 24) * 2.4 + g.list)) * 10) / 10; };
export const PACK = 8;
export function worth(b: Biz): number { return b.stage ? Math.round((TRADES[b.trade].price * .6 + (b.stage === 2 ? STAND * .6 : 0)) / 10) * 10 : 0; }
const days = (n: number): L => { const d = Math.max(1, Math.ceil(n / 24)); return T(d === 1 ? '1 día' : d + ' días', d === 1 ? '1 day' : d + ' days'); };

/** what a bank sees of it in a save, whatever is written there: carts and stands, not the till */
export const assets = (v: any): number => { const one = (x: any) => (x?.stage === 1 || x?.stage === 2) && Object.hasOwn(TRADES, x.trade) ? worth(x) : 0; return one(v) + one(v?.two); };
/** `other`: the player's other cart, if there are two */
export function desk(b: Biz, purse: Purse, spots: readonly Spot[], who: string, other: Biz | null = null): Section[] {
  const poor = (n: number): L | undefined => purse.money < n ? T('No te alcanza.', 'You can’t afford it.') : undefined;
  if (!b.stage) return [{ id: 'buy', title: T('Empezar', 'Get started'), rows: (Object.keys(TRADES) as Trade[]).map(k => { const t = TRADES[k]; return { id: 'buy:' + k, name: T('Carretilla usada: ' + t.name.es, 'Used cart: ' + t.name.en), desc: T(`${t.desc.es} Incluye permiso de una semana y ${PACK} porciones de cada cosa.`, `${t.desc.en} Includes a week’s permit and ${PACK} portions of everything.`), price: t.price, off: poor(t.price), icon: 'food' }; }) }];
  const t = TRADES[b.trade], spot = spots.find(s => s.id === b.spot)!, left = b.permit - b.at, free = room(b) - stocked(b), help = HELPERS.find(h => h.id === b.helper), second = other?.two === b, G = GRADES[b.grade], move = b.stage === 2 ? 160 : b.sold ? 20 : 0;
  const pavement = [lasts(b.rival.until, b.at) && b.rival.k < 1 ? T(`Hay competencia al frente: ${days(b.rival.until - b.at).es} más.`, `Competition across the street: ${days(b.rival.until - b.at).en} more.`) : null, lasts(b.rain.until, b.at) ? T(roofed(b) ? 'Semana de garúa, y tú con toldo.' : 'Semana de garúa: menos gente en la vereda.', roofed(b) ? 'A week of drizzle, and you have an awning.' : 'A week of drizzle: fewer people about.') : null, lasts(b.shut, b.at) ? T('Cerrado hasta mañana por orden de fiscalización.', 'Closed until tomorrow by order of the inspectors.') : null].filter(Boolean) as L[];
  const out: Section[] = [{ id: 'till', title: T('Caja', 'Till'), rows: [
    { id: 'take', name: T(`Recoger la caja: ${S(b.till)}`, `Empty the till: ${S(b.till)}`), desc: T(`Vendido en total: ${S(b.sold)} a ${b.served} clientes. Fama ${Math.round(b.fame)} de 100.`, `Sold in all: ${S(b.sold)} to ${b.served} customers. Reputation ${Math.round(b.fame)} out of 100.`), off: b.till < 1 ? T('Está vacía.', 'It’s empty.') : undefined, icon: 'bank' },
    { id: 'go', name: T(`Ir al puesto: ${spot.name.es}`, `Go to your spot: ${spot.name.en}`), desc: pavement[0] ?? T('Marca la ruta. Ponte detrás para atender tú.', 'Sets the route. Stand behind it to serve customers yourself.'), icon: 'pin' },
    ...(other ? [{ id: 'turn', name: second ? T('Ver tu primer puesto', 'See your first one') : T('Ver tu segunda carretilla', 'See your second cart'), desc: T(`Caja ${S(other.till)}, quedan ${stocked(other)} porciones.`, `Till ${S(other.till)}, ${stocked(other)} portions left.`), icon: 'food' } as Row] : []),
    { id: 'permit', name: left > 0 ? T(`Permiso al día: queda ${days(left).es}`, `Permit in order: ${days(left).en} left`) : T('Permiso vencido', 'Permit expired'), desc: T('Una semana más de vereda. Sin permiso no se vende, y viene fiscalización.', 'Another week of pavement. No permit, no sales, and the inspectors come.'), price: PERMIT, off: left > WEEK ? T('Ya tienes de sobra.', 'You have plenty.') : poor(PERMIT), icon: 'pin' },
    ...pavement.slice(1).map((n, i): Row => ({ id: 'state:' + i, name: n, desc: T('Así está la vereda hoy.', 'That’s how things stand today.'), off: T('Es lo que hay.', 'That’s how it is.') })),
    ...b.news.map((n, i): Row => ({ id: 'news:' + i, name: n, desc: T('Lo que pasó mientras no estabas.', 'What happened while you were away.'), off: T('Ya pasó.', 'It’s done.') })) ] },
  { id: 'goods', title: T('Mercadería', 'Goods'), brief: stocked(b) ? T(`${stocked(b)} porciones en el puesto`, `${stocked(b)} portions at your spot`) : T('No queda nada', 'Nothing left'), rows: [...t.goods.map(g => { const s = b.stock[g.id], c = crate(b, g.id), n = s?.n ?? 0; return { id: 'stock:' + g.id, name: T(`${PACK} ${g.many.es}`, `${PACK} ${g.many.en}`), desc: s ? T(`Quedan ${n}, frescos por ${Math.max(0, Math.ceil(s.off - b.at))} h.`, `${n} left, fresh for ${Math.max(0, Math.ceil(s.off - b.at))} h.`) : T(`No queda nada. Dura ${days(g.fresh * 24).es}.`, `None left. Keeps for ${days(g.fresh * 24).en}.`), price: c, off: free < PACK ? T('No entra más.', 'No more room.') : poor(c), icon: 'food' }; }),
    { id: 'grade', name: T(`Compras ${G.name.es}`, `You buy: ${G.name.en}`), desc: T(G.desc.es + ' Toca para cambiar.', G.desc.en + ' Press to change.'), icon: 'food' },
    ...(help ? [{ id: 'auto', name: b.auto ? T(`${help.name} va al mercado cada mañana`, `${help.name} goes to the market every morning`) : T(`Que ${help.name} vaya al mercado`, `Let ${help.name} go to the market`), desc: T('A las seis, con lo que haya en la caja. Le sale un décimo más caro que a ti.', 'At six, with whatever is in the till. It costs a tenth more than when you buy.'), tag: b.auto ? T('sí', 'on') : T('no', 'off'), icon: 'person' } as Row] : [])] },
  { id: 'price', title: T('Precios', 'Prices'), rows: t.goods.map(g => { const l = b.level[g.id] ?? 1; return { id: 'level:' + g.id, name: T(`${cap(g.name.es)}: ${S(priced(g.id, l))}, precio ${LEVELS[l].name.es}`, `${cap(g.name.en)}: ${S(priced(g.id, l))}, ${LEVELS[l].name.en} price`), desc: T('Toca para cambiar. Barato llena la vereda; caro llena la caja, a veces.', 'Press to change. Cheap fills the pavement; dear fills the till, sometimes.'), icon: 'bank' }; }) },
  { id: 'people', title: T('Gente', 'People'), brief: help ? T(`${help.name} atiende`, `${help.name} is serving`) : T('Nadie te ayuda', 'Nobody helps you'), rows: [...HELPERS.map((h): Row => h.id === b.helper ? { id: 'fire:' + h.id, name: T(`Despedir a ${h.name}`, `Let ${h.name} go`), desc: h.desc, icon: 'person' } : { id: 'hire:' + h.id, name: T(`Contratar a ${h.name}: ${S(h.wage)} al día`, `Hire ${h.name}: ${S(h.wage)} a day`), desc: h.desc, price: h.wage, off: help ? T(`Ya está ${help.name}.`, `${help.name} is already there.`) : other?.helper === h.id ? T('Está en tu otro puesto.', 'At your other stand.') : poor(h.wage), icon: 'person' }),
    ...REGS.filter(r => b.regs[r.id]).map((r): Row => { const o = spoken(usual(b, r.id)); return { id: 'reg:' + r.id, name: T(`${WHO[r.id].es}: ${o.es}`, `${WHO[r.id].en}: ${o.en}`), desc: (b.regs[r.id] ?? 0) >= KNOWN ? T('Casero. Solo va a decir «lo de siempre».', 'A regular. Will only say “the usual”.') : T('Ya vino una vez. Apréndete lo que pide.', 'Has been here once. Learn what they order.'), tag: T(`${b.regs[r.id]}×`, `${b.regs[r.id]}×`), off: T('Apúntatelo en la cabeza.', 'Keep it in your head.'), icon: 'person' }; })] },
  { id: 'sign', title: T('Letrero', 'Sign'), brief: T(`«${signText(b, who).es}»`, `“${signText(b, who).en}”`), rows: [
    { id: 'write', name: T(`Escribir el letrero: «${signText(b, who).es}»`, `Write the sign: “${signText(b, who).en}”`), desc: T(`Hasta ${SIGN_MAX} letras. Solo se ve en tu partida.`, `Up to ${SIGN_MAX} letters. Only seen in your own game.`), icon: 'book' },
    { id: 'name', name: T('Que lo invente el pintor', 'Let the sign painter think of one'), desc: T('Toca hasta que te guste.', 'Press until you like it.'), icon: 'book' },
    ...COATS.map((c, i): Row => ({ id: 'coat:' + i, name: c.name, desc: T('Letrero y toldo.', 'Sign and awning.'), swatch: c.id === 'rosa' ? c.ink : c.paper, tag: i === b.coat ? T('puesto', 'on') : undefined }))] },
  { id: 'place', title: T('Lugar', 'Place'), brief: spot.name, rows: [
    ...(b.stage === 1 ? [{ id: 'stand', name: T('Pasar de carretilla a puesto fijo', 'From a cart to a stand of your own'), desc: T('Techo, mostrador, mesa y candado: entra más, viene más gente y la caja duerme tranquila.', 'Roof, counter, table and padlock: holds more, brings more people, and the till sleeps soundly.'), price: STAND, off: b.sold < STAND_SOLD ? T(`Primero vende ${S(STAND_SOLD)}. Van ${S(b.sold)}.`, `Sell ${S(STAND_SOLD)} first. ${S(b.sold)} so far.`) : b.fame < STAND_FAME ? T(`Primero que te conozcan: fama ${STAND_FAME}.`, `Get known first: reputation ${STAND_FAME}.`) : poor(STAND), icon: 'home' } as Row] : []),
    ...(!second && !b.two ? [{ id: 'two', name: T('Comprar una segunda carretilla', 'Buy a second cart'), desc: T('La misma mercadería en otra esquina. Tiene que atenderla alguien: el primer jornal va incluido.', 'The same goods on another corner. Somebody has to run it: the first day’s wages are included.'), price: t.price, off: !help ? T('Primero alguien que atienda esta.', 'First find somebody to run this one.') : b.sold < TWO_SOLD ? T(`Primero vende ${S(TWO_SOLD)}. Van ${S(b.sold)}.`, `Sell ${S(TWO_SOLD)} first. ${S(b.sold)} so far.`) : b.fame < TWO_FAME ? T(`Primero que te conozcan: fama ${TWO_FAME}.`, `Get known first: reputation ${TWO_FAME}.`) : poor(t.price), icon: 'food' } as Row] : []),
    ...(!roofed(b) ? [{ id: 'awning', name: T('Un toldo de verdad', 'A proper awning'), desc: T('Lona encerada y dos soleras. La garúa deja de ser asunto tuyo.', 'Waxed canvas and two rails. The drizzle stops being your problem.'), price: AWNING, off: poor(AWNING), icon: 'home' } as Row] : []),
    ...spots.filter(s => s.id !== b.spot && s.id !== other?.spot).map((s): Row => ({ id: 'move:' + s.id, name: T(`Mudarse a ${s.name.es}`, `Move to ${s.name.en}`), desc: s.desc, price: move, off: poor(move), icon: 'pin' })),
    { id: 'sell', name: second ? T('Vender la segunda carretilla', 'Sell the second cart') : T('Vender el negocio', 'Sell the business'), desc: T(`Te dan ${S(worth(b))} y lo que haya en la caja.`, `You get ${S(worth(b))} and whatever is in the till.`), icon: 'bank' }] }];
  return out;
}
/** names of the regulars */
export const WHO: Record<string, L> = { hilario: T('Don Hilario', 'Don Hilario'), nieves: T('Señora Nieves', 'Señora Nieves'), goyo: T('Goyo', 'Goyo'), pilar: T('Doctora Pilar', 'Doctora Pilar'), remo: T('Remo', 'Remo') };
/** a new cart: what stands on it, and when the street first takes an interest */
const open = (trade: Trade, spot: string, now: number, seed: number): Biz => { const b: Biz = { ...empty(), stage: 1, trade, spot, at: now, permit: now + WEEK, seed: seed || 1, inspectAt: now + 60, cupo: { at: now + 40, paid: 0, no: 0 }, rain: { at: now + 14, until: 0, dry: 0 }, rival: { at: now + 110, until: 0, k: 1 }, thief: now + 84, calm: now + CALM }; for (const g of TRADES[trade].goods) b.stock[g.id] = { n: PACK, off: now + g.fresh * 24, q: 1 }; return b; };
export function press(b: Biz, id: string, purse: Purse, spots: readonly Spot[], now: number, seed = Math.floor(now * 977) + 7, other: Biz | null = null): Result {
  const [k, x] = id.split(':'); const row = desk(b, purse, spots, '', other).flatMap(s => s.rows).find(r => r.id === id); if (!row) return no('Eso ya no se puede.', 'That’s no longer possible.'); if (row.off) return { ok: false, msg: row.off };
  const pay = (why: L) => !row.price || purse.pay(row.price, why), broke = no('No te alcanza.', 'You can’t afford it.');
  switch (k) {
    case 'buy': { if (!pay(T('Tu carretilla', 'Your cart'))) return broke; Object.assign(b, open(x as Trade, spots[0].id, now, seed)); return { ...yes('Es tuya. La rueda chilla, pero es tuya.', 'It’s yours. The wheel squeaks, but it’s yours.', true), go: spots[0] }; }
    case 'take': { const n = Math.floor(b.till); b.till -= n; purse.gain(n, T('Caja de tu negocio', 'Your business: till')); return yes(`${S(n)} a tu bolsillo. Huelen a trabajo.`, `${S(n)} into your pocket. They smell of work.`); }
    case 'go': return { ...yes('Ruta marcada.', 'Route set.', true), go: spots.find(s => s.id === b.spot) };
    case 'turn': return { ...yes('Un negocio, dos esquinas.', 'One business, two corners.'), turn: true };
    case 'permit': if (!pay(T('Permiso municipal', 'City permit'))) return broke; b.permit = Math.max(b.permit, now) + WEEK; return yes('Sellado, firmado y con tres copias.', 'Stamped, signed, and in triplicate.');
    case 'stock': { if (!pay(T('Mercadería', 'Goods'))) return broke; const g = good(x)!; put(b, x, PACK, b.grade, now); return yes(`Llegaron ${PACK} ${g.many.es}.`, `${PACK} ${g.many.en} delivered.`); }
    case 'grade': b.grade = ((b.grade + 1) % 3) as Grade; return yes(`Desde ahora compras ${GRADES[b.grade].name.es}.`, `From now on you buy: ${GRADES[b.grade].name.en}.`);
    case 'auto': b.auto = !b.auto; return b.auto ? yes('Anotado: a las seis, con bolsa y sin despertarte.', 'Noted: at six, with a bag and without waking you.') : yes('Entonces compras tú.', 'You do the shopping, then.');
    case 'level': b.level[x] = (((b.level[x] ?? 1) + 1) % 3) as Level; if (b.level[x] === 1) delete b.level[x]; return yes(`Nuevo precio: ${S(priced(x, b.level[x] ?? 1))}.`, `New price: ${S(priced(x, b.level[x] ?? 1))}.`);
    case 'hire': { const h = HELPERS.find(q => q.id === x)!; if (!pay(T('Jornal: ' + h.name, 'Wages: ' + h.name))) return broke; b.helper = h.id; b.wageAt = now + 24; return yes(`${h.name} empieza ya. El jornal sale de la caja.`, `${h.name} starts right now. Wages come out of the till.`); }
    case 'fire': { const h = HELPERS.find(q => q.id === x)!; b.helper = ''; b.auto = false; return yes(`${h.name} se va con un abrazo y una bolsita.`, `${h.name} leaves with a hug and a little bag.`); }
    case 'stand': if (!pay(T('Tu puesto fijo', 'Your stand'))) return broke; b.stage = 2; b.fame = Math.min(100, b.fame + 8); return { ...yes('Ya no es una carretilla. Es una dirección.', 'It’s no longer a cart. It’s an address.', true), go: spots.find(s => s.id === b.spot) };
    case 'two': { const spot = spots.find(s => s.id !== b.spot)!, h = HELPERS.find(q => q.id !== b.helper)!; if (!pay(T('Tu segunda carretilla', 'Your second cart'))) return broke; b.two = Object.assign(open(b.trade, spot.id, now, seed + 31), { name: b.name, label: b.label, coat: b.coat, grade: b.grade, fame: Math.round(b.fame * .5), helper: h.id, wageAt: now + 24, auto: true }); b.two.cupo.at = b.cupo.at + 60; return { ...yes(`Comprada. ${h.name} ya la empuja hacia ${spot.name.es}.`, `Bought. ${h.name} is already pushing it to ${spot.name.en}.`), go: spot }; }
    case 'awning': if (!pay(T('Un toldo', 'An awning'))) return broke; b.awning = true; return yes('Puesto. Ya suena distinto cuando garúa.', 'It’s up. The drizzle already sounds different.');
    case 'move': if (!pay(T('Mudanza', 'Moving'))) return broke; b.spot = x; return { ...yes('Mudanza hecha. Nadie rompió nada. Casi.', 'Moved. Nobody broke anything. Almost.', true), go: spots.find(s => s.id === x) };
    case 'write': return { ...yes('¿Qué va a decir?', 'What should it say?'), write: true };
    case 'name': b.name = b.label ? b.name : (b.name + 1) % NAMES.length; b.label = ''; return yes('El pintor ya está mezclando colores.', 'The sign painter is already mixing colours.');
    case 'coat': b.coat = +x; return yes(`${COATS[b.coat].name.es}. Se ve desde la otra cuadra.`, `${COATS[b.coat].name.en}. You can see it a block away.`);
    case 'sell': { const n = worth(b) + Math.floor(b.till), rest = b.two; if (other?.two === b) other.two = null; if (rest) Object.assign(b, rest); else Object.assign(b, empty(), { at: now }); purse.gain(n, T('Venta de tu negocio', 'Sale of your business')); return { ...yes(`Vendido por ${S(n)}. La esquina te va a extrañar.`, `Sold for ${S(n)}. The corner will miss you.`, true), turn: other?.two === null }; }
    default: return no('Eso ya no se puede.', 'That’s no longer possible.');
  }
}

// ---------------------------------------------------------------- trouble
export type Trouble = 'cupo' | 'inspector' | 'thief' | 'rival' | 'rain';
/** who is due at the cart now; the caller stages it when the player is there. Never two in a row: the street leaves one in peace for a while */
export function due(b: Biz, now: number, h: number, w: Weather = 'grey'): Trouble | null {
  if (!b.stage || now < b.calm || h < 9 || h >= 21.5) return null; if (now >= b.cupo.at) return 'cupo'; if (h < 19 && now >= b.inspectAt) return 'inspector';
  if (now >= b.thief && b.till >= 60) return 'thief'; if (now >= b.rival.at && b.fame >= 30) return 'rival'; if (w === 'wet' && !roofed(b) && now >= b.rain.at) return 'rain'; return null;
}
const calm = (b: Biz, now: number) => { b.calm = now + CALM; };
export type Answer = 'pay' | 'film' | 'step' | 'close';
/** Two men with a notebook at the player's own invented business. Paying brings them back every week; a no costs nerves once and then buys peace, and the third no ends it for a long time */
export function cupo(b: Biz, a: Answer, now: number, purse: Purse, won = true): Result {
  calm(b, now); const rest = () => now + WEEK * (++b.cupo.no >= 3 ? 9 : a === 'film' ? 2 : 3);
  if (a === 'pay') { if (!purse.pay(CUPO, T('Cupo', 'Protection money'))) return no('No te alcanza ni para el miedo.', 'You can’t even afford the fear.'); b.cupo.paid++; b.cupo.at = now + WEEK; return yes('Pagado. En una semana vuelven, más puntuales que el micro.', 'Paid. They’ll be back in a week, more punctual than the bus.'); }
  if (a === 'film') { b.cupo.at = rest(); b.fame = Math.min(100, b.fame + 4); return yes('Se taparon la cara con el cuaderno. No van a volver pronto.', 'They hid their faces behind the notebook. They won’t be back soon.'); }
  if (a === 'step' && won) { b.cupo.at = rest(); b.fame = Math.min(100, b.fame + 7); return yes('Se fueron sin cuaderno. La cuadra aplaudió bajito.', 'They left without the notebook. The block applauded, quietly.'); }
  // lost the fight, or shut and ran: they help themselves
  const n = Math.round(b.till * .5); b.till -= n; const id = Object.keys(b.stock)[0]; if (id) delete b.stock[id]; b.cupo.at = now + 72; b.fame = Math.max(0, b.fame - 3); return no(`Se llevaron ${S(n)} de la caja y tiraron la mercadería.`, `They took ${S(n)} from the till and threw your goods about.`);
}
/** With a permit there is nothing to decide. Without: put it right on the spot (fine and a new week), or pack up until tomorrow. She takes no presents */
export function inspector(b: Biz, now: number, purse: Purse, a: 'renew' | 'pack' = 'pack'): Result {
  calm(b, now); b.inspectAt = now + 110; if (b.permit > now) { b.fame = Math.min(100, b.fame + 2); return yes('Todo en regla. Hasta pidió uno para llevar, y lo pagó.', 'All in order. She even ordered one to go, and paid for it.'); }
  if (a === 'renew' && purse.pay(PERMIT + FINE, T('Multa y permiso', 'Fine and permit'))) { b.permit = now + WEEK; return yes(`Multa de ${S(FINE)} y permiso nuevo. Una semana de vereda, con recibo.`, `A ${S(FINE)} fine and a new permit. A week of pavement, with a receipt.`); }
  b.shut = now + 20; b.fame = Math.max(0, b.fame - 2); return no('Cerraste sin multa. Hasta mañana no se vende, y falta el permiso.', 'You closed, no fine. No sales until tomorrow, and you still need the permit.');
}
/** A boy's trick by a grown man: a hand in the till. `won`: caught him */
export function thief(b: Biz, a: 'run' | 'shout' | 'leave', now: number, won = false): Result {
  calm(b, now); b.thief = now + 216; const n = Math.min(160, Math.round(b.till * .4)); if (a === 'run' && won) { b.fame = Math.min(100, b.fame + 4); return yes(`Soltó los ${S(n)}. Y pidió disculpas, corriendo.`, `He dropped the ${S(n)}. And apologised, running.`); }
  if (a === 'shout' && rnd(b) < Math.min(.9, .15 + b.fame / 110)) { b.fame = Math.min(100, b.fame + 2); return yes('Tus caseros le cerraron la vereda. La plata volvió, un poco sudada.', 'Your regulars closed the pavement on him. The money came back, a little sweaty.'); }
  b.till -= n; return a === 'shout' ? no(`Gritaste. Todos miraron. Nadie corrió. Faltan ${S(n)}.`, `You shouted. Everybody looked. Nobody ran. ${S(n)} missing.`) : no(`Se fue con ${S(n)}. Corre bien, hay que reconocerlo.`, `He got away with ${S(n)}. He runs well, you have to admit.`);
}
/** the man across the street with the same idea */
export function rival(b: Biz, a: 'share' | 'cheap' | 'wait', now: number): Result {
  calm(b, now); b.rival = { at: now + 336, until: now + 120, k: .6 }; if (a === 'share') { if (b.fame >= 45) { b.rival.k = 1.12; return yes('Trato: él pone la bulla, tú pones el sabor. Vienen por los dos.', 'Deal: he brings the noise, you bring the flavour. People come for both.'); } b.rival.k = .65; return no('Se rio. «¿Socio? Primero que te conozcan, causa.» Hay competencia cinco días.', 'He laughed. “Partner? Get known first, mate.” Five days of competition.'); }
  if (a === 'cheap') { for (const g of TRADES[b.trade].goods) b.level[g.id] = 0; b.rival.k = .9; return yes('Bajaste todo a precio de amigo. Él también. Gana la vereda.', 'You cut everything to the friendly price. So did he. The pavement wins.'); }
  return yes('Que grite. En cinco días se le acaba la voz, o la plata.', 'Let him shout. In five days he’ll run out of voice, or money.');
}
/** a week of drizzle over the pavement */
export function rain(b: Biz, a: 'awning' | 'plastic' | 'wait', now: number, purse: Purse): Result {
  calm(b, now); b.rain = { at: now + WEEK + 240, until: now + WEEK, dry: 0 }; if (a === 'awning' && purse.pay(AWNING, T('Un toldo', 'An awning'))) { b.awning = true; return yes('Toldo puesto. Debajo se junta gente que ni pensaba comer.', 'The awning is up. People gather under it who weren’t even hungry.'); }
  if (a === 'plastic' && purse.pay(PLASTIC, T('Plástico azul', 'Blue plastic sheet'))) { b.rain.dry = 1; return yes('Plástico azul y dos palos: arquitectura limeña. Aguanta la semana.', 'Blue plastic and two poles: Lima architecture. It will last the week.'); }
  return yes('Una semana mojada, entonces. Los valientes también comen.', 'A wet week, then. The brave eat too.');
}
