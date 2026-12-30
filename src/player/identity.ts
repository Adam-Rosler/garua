// Who the player made of Maca and Teo in the character creator: name, origin, hair, skin, clothes, textile details.
// No DOM and no network: it lives in the `clothes` part of the savegame. A lead without a persona is plain Maca or Teo.
//
//   personaOf(ctx, who?)    Persona | null            displayName(ctx, who?)  text for labels, already cleaned
//   originOf(ctx, who?)     OriginId | null           startLead(ctx)          lead chosen in the creator for this save
//   ownOf(ctx)              Own | null: the player's own character while it is being played (own.ts), null when Maca or Teo is
//   calledAs(ctx)           how people in the street address whoever is being played
//   ctx.events 'identity'   { lead, own?, origin, name, nick, roaming }: a created character starts (never on ordinary loads)
import type { Ctx } from '../core/types';
import type { Who } from './leads';
import CAST from '../game/story/cast.json';
import { NAME_MAX, NICK_MAX, cleanName } from './clean';
import { BODIES, OWN_ORIGINS, STEP, isBody, leadOf, ownOrigins, type OwnOriginId } from './own';
export { NAME_MAX, NICK_MAX, cleanName };

interface Txt2 { es: string; en: string }
const T = (es: string, en: string): Txt2 => ({ es, en });
export type OriginId = 'maca_ruta' | 'maca_turno' | 'maca_azotea' | 'teo_termica' | 'teo_norte' | 'teo_deuda';
export type Detail = 'todo' | 'sobrio' | 'nada';
export type Weave = 'propio' | 'sierra' | 'mar' | 'retama' | 'noche' | 'buganvilla';
export interface Persona {
  /** '' = the lead's own name */ name: string; nick: string; origin: OriginId;
  /** ids of HAIR and SKIN */ hair: string; skin: string;
  /** '#rrggbb', '' = the cloth as it was photographed */ top: string; bottom: string; shoes: string;
  /** patches, belt, watch … */ detail: Detail; /** colours of the woven bands */ weave: Weave;
}
/** a character of the player's own: a body out of the city's adults, played on the record of Maca (women) or Teo (men) */
export interface Own extends Omit<Persona, 'origin' | 'detail' | 'weave'> { body: string; origin: OwnOriginId; /** height and build in steps, −2 … 2 */ size: number; build: number }
/** `own` and `on` are only there when somebody made an own character: older versions and the phone skip them */
export interface Profile { v: 1; lead: Who | null; maca: Persona | null; teo: Persona | null; own?: Own; /** the own character is the one being played */ on?: boolean }
export interface Origin { lead: Who; title: Txt2; text: Txt2; /** what is still open in this life */ hook: Txt2 }

export const ORIGINS: Record<OriginId, Origin> = {
  maca_ruta: { lead: 'maca', title: T('Hoja de ruta', 'Pace notes'),
    text: T('Cantaba curvas en rallies de la sierra hasta el choque. Desde entonces maneja sola.', 'She called corners at highland rallies until the crash. Since then she has driven alone.'),
    hook: T('Alguien arrancó una página de su cuaderno antes de la largada.', 'Someone tore a page out of her notebook before the start.') },
  maca_turno: { lead: 'maca', title: T('Turno noche', 'Night shift'),
    text: T('Aprendió Lima de noche, carrera por carrera. Sabe quién miente por cómo cierra la puerta.', 'She learned Lima by night, fare by fare. She can tell a liar by how they shut the door.'),
    hook: T('Un pasajero olvidó una llave. Cada viernes, a las 4:40, alguien pregunta por ella en la radio.', 'A passenger left a key behind. Every Friday at 4:40 someone asks for it on the radio.') },
  maca_azotea: { lead: 'maca', title: T('Último piso', 'Top floor'),
    text: T('Su mamá limpiaba oficinas. Ella la esperaba arriba, con toda la ciudad encendida.', 'Her mother cleaned offices. She would wait for her upstairs, with the whole city lit up.'),
    hook: T('En el llavero de su mamá sobra una llave. Abre una puerta del último piso.', 'There is one key too many on her mother’s ring. It opens a door on the top floor.') },
  teo_termica: { lead: 'teo', title: T('Primera térmica', 'First thermal'),
    text: T('Doblaba velas en el malecón a cambio de vuelos. No ha vuelto a tener los pies quietos.', 'He folded wings on the malecón in exchange for flights. His feet have not kept still since.'),
    hook: T('En la bitácora de su instructor hay un vuelo que él nunca hizo, con su firma.', 'His instructor’s logbook lists a flight he never made, with his signature.') },
  teo_norte: { lead: 'teo', title: T('Arena del norte', 'Northern sand'),
    text: T('Llegó de la costa norte con una mochila y una dirección de Miraflores escrita en la mano.', 'He came from the north coast with a backpack and a Miraflores address written on his hand.'),
    hook: T('La calle existe. El número, no.', 'The street exists. The number does not.') },
  teo_deuda: { lead: 'teo', title: T('Cuenta pendiente', 'Unfinished business'),
    text: T('Cae bien, debe plata y siempre tiene una explicación mejor que la anterior.', 'People like him, he owes money, and his next excuse is always better than the last.'),
    hook: T('Vendió la misma vela dos veces. El segundo comprador volvió, y no quiere plata.', 'He sold the same wing twice. The second buyer is back, and it is not about the money.') },
};
/** linear albedo; null = as photographed */
export const HAIR: Record<string, { t: Txt2; c: number[] | null; sw: string }> = {
  propio: { t: T('Natural', 'Natural'), c: null, sw: '#2a1f1a' }, negro: { t: T('Negro', 'Black'), c: [.0065, .006, .0065], sw: '#101013' }, castano: { t: T('Castaño', 'Brown'), c: [.052, .024, .012], sw: '#4b2e1f' },
  caoba: { t: T('Caoba', 'Mahogany'), c: [.075, .015, .011], sw: '#5a201b' }, cobre: { t: T('Cobre', 'Copper'), c: [.19, .058, .018], sw: '#8f4722' }, miel: { t: T('Miel', 'Honey'), c: [.25, .14, .055], sw: '#a5793f' },
  canas: { t: T('Canas', 'Silver'), c: [.3, .3, .31], sw: '#a8a8ab' }, azul: { t: T('Azul noche', 'Midnight blue'), c: [.009, .026, .075], sw: '#182d4d' }, vino: { t: T('Vino', 'Wine'), c: [.065, .008, .03], sw: '#4c1530' },
};
/** multiplies the photographed skin: the natural range of the city’s own people (public/chars/manifest.json) */
export const SKIN: Record<string, { mul: number[]; sw: string }> = {
  t1: { mul: [1.08, 1.09, 1.1], sw: '#c59a7d' }, propio: { mul: [1, 1, 1], sw: '#b48768' }, t3: { mul: [.93, .9, .86], sw: '#a4785a' }, t4: { mul: [.8, .75, .69], sw: '#8b6248' }, t5: { mul: [.66, .59, .52], sw: '#714c37' }, t6: { mul: [.5, .43, .37], sw: '#573828' },
};
export const DETAILS: Record<Detail, Txt2> = { todo: T('Completos', 'Full'), sobrio: T('Discretos', 'Understated'), nada: T('Ninguno', 'None') };
export const WEAVES: Record<Weave, { t: Txt2; /** base, selvedge, stripe, diamonds, accent, cream; null = the lead’s own */ c: string[] | null }> = {
  propio: { t: T('Original', 'Original'), c: null }, sierra: { t: T('Sierra', 'Highlands'), c: ['#8a2a1c', '#33180f', '#e3a72f', '#d9532b', '#3f7d4c', '#f2e6cd'] }, mar: { t: T('Mar', 'Sea'), c: ['#1c5f86', '#0d2b45', '#8fd0cf', '#e8eef0', '#2f9c9a', '#f0ede0'] },
  retama: { t: T('Retama', 'Broom flower'), c: ['#c98d12', '#4c3410', '#f3dc86', '#8e3b1f', '#456b35', '#f7edd2'] }, noche: { t: T('Noche', 'Night'), c: ['#202227', '#0c0d10', '#8b8f96', '#b9bcc0', '#54585f', '#dcdcd8'] }, buganvilla: { t: T('Buganvilla', 'Bougainvillea'), c: ['#9c1f63', '#3a1030', '#f0a13c', '#e0508f', '#3c8f86', '#f6e6d8'] },
};
export const CLOTH = { top: ['#7d1f2b', '#b03a28', '#c2621c', '#d19a2a', '#6f7d3b', '#1f4a40', '#28707a', '#50718a', '#26334d', '#5b3a66', '#b98f62', '#e2d8c3', '#7c7f83', '#1a1b1f'],
  bottom: ['#1d1f24', '#26334d', '#3d4f66', '#6f8aa3', '#33456a', '#17332d', '#5a5548', '#8a7350', '#4b3a2c', '#7c7f83', '#d8cfba'], shoes: ['#141414', '#3b2a20', '#6b5844', '#9a7a5a', '#7d1f2b', '#26334d', '#e6e0d2'] };
export const OWN = 'propio', CREATOR_KEY = 'garua.creator';
const REAL: Record<Who, string> = { maca: 'Maca', teo: 'Teo' }, LEADS: Who[] = ['maca', 'teo'];

export const originsOf = (w: Who) => (Object.keys(ORIGINS) as OriginId[]).filter(k => ORIGINS[k].lead === w);
export const plain = (w: Who): Persona => ({ name: '', nick: '', origin: originsOf(w)[0], hair: 'propio', skin: 'propio', top: '', bottom: '', shoes: '', detail: 'todo', weave: 'propio' });
const has = (o: object, k: any): boolean => typeof k === 'string' && Object.hasOwn(o, k);
export function cleanPersona(w: Who, r: any): Persona | null {
  if (!r || typeof r !== 'object') return null; const d = plain(w), hex = (c: any) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : '';
  return { name: cleanName(r.name), nick: cleanName(r.nick, NICK_MAX), origin: has(ORIGINS, r.origin) && ORIGINS[r.origin as OriginId].lead === w ? r.origin : d.origin, hair: has(HAIR, r.hair) ? r.hair : d.hair, skin: has(SKIN, r.skin) ? r.skin : d.skin, top: hex(r.top), bottom: hex(r.bottom), shoes: hex(r.shoes), detail: has(DETAILS, r.detail) ? r.detail : d.detail, weave: has(WEAVES, r.weave) ? r.weave : d.weave };
}
/** whatever was stored, by this version or by hand → something that can be worn */
export function cleanProfile(r: any): Profile {
  const o = r && typeof r === 'object' ? r : {}, own = cleanOwn(o.own), on = !!own && o.on === true;
  return { v: 1, lead: on ? leadOf(own.body) : o.lead === 'maca' || o.lead === 'teo' ? o.lead : null, maca: cleanPersona('maca', o.maca), teo: cleanPersona('teo', o.teo), ...(own ? { own, on } : {}) };
}
export const plainOwn = (body = 'f_adult_01'): Own => ({ body, name: '', nick: '', origin: ownOrigins[0], hair: 'propio', skin: 'propio', top: '', bottom: '', shoes: '', size: 0, build: 0 });
const hexed = (c: any) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : '';
export function cleanOwn(r: any): Own | null {
  if (!r || typeof r !== 'object' || !isBody(r.body)) return null; const b = BODIES[r.body], step = (n: any) => Number.isInteger(n) ? Math.max(-STEP, Math.min(STEP, n)) : 0;
  return { body: r.body, name: cleanName(r.name), nick: cleanName(r.nick, NICK_MAX), origin: has(OWN_ORIGINS, r.origin) ? r.origin : ownOrigins[0], hair: b.hair && has(HAIR, r.hair) ? r.hair : 'propio', skin: has(SKIN, r.skin) ? r.skin : 'propio',
    top: b.top ? hexed(r.top) : '', bottom: b.bottom ? hexed(r.bottom) : '', shoes: b.shoes ? hexed(r.shoes) : '', size: step(r.size), build: step(r.build) };
}
/** a persona with colours of its own wears them as an outfit; otherwise the clothes the lead always wore */
export const outfitOf = (p: Pick<Persona, 'top' | 'bottom' | 'shoes'>) => p.top || p.bottom || p.shoes ? OWN : 'casual';
export const ownPalette = (p: Pick<Persona, 'top' | 'bottom' | 'shoes'>) => ({ ...(p.top ? { top: p.top } : {}), ...(p.bottom ? { bottom: p.bottom } : {}), ...(p.shoes ? { shoes: p.shoes } : {}) });
export const label = (p: Persona | null, w: Who) => p?.nick || p?.name || REAL[w];
export const ownLabel = (o: Own) => o.nick || o.name || (leadOf(o.body) === 'maca' ? 'Vecina' : 'Vecino');
/** A network look that this client can wear on the record of `lead`. Anything unknown falls back to plain Maca or Teo. */
export function wearableLook(l: { body: string; hair: string; skin: string; top: string; bottom: string; shoes: string; size: number; build: number; name: string } | undefined | null, lead: Who): Own | null {
  if (!l) return null;
  if (l.body === lead) {
    const p = cleanPersona(lead, l)!; return { ...plainOwn(), body: lead, hair: p.hair, skin: p.skin, top: p.top, bottom: p.bottom, shoes: p.shoes, name: l.name };
  }
  return isBody(l.body) && leadOf(l.body) === lead ? cleanOwn({ ...l, nick: '' }) : null;
}

/** state of the running game, owned by the wardrobe */
export class Identity {
  data: Profile = cleanProfile(null); /** waits for the game that starts next */ private armed: { p: Profile; roam: boolean } | null = null;
  /** a chapter of the story borrows the player: the own character waits until it is over */ lent = false;
  of(w: Who): Persona | null { return this.data[w]; }
  /** the own character that is being played, or that the game about to start will begin with */
  get own(): Own | null { const p = this.armed?.p ?? this.data; return !this.lent && p.on && p.own ? p.own : null; }
  /** the own character of this game, also while a chapter is running */
  get mine(): Own | null { return this.data.on ? this.data.own ?? null : null; }
  /** the own character stands where this lead would stand */
  as(w: Who): Own | null { const o = this.own; return o && leadOf(o.body) === w ? o : null; }
  /** the creator hands over a character. Nothing changes until a game starts */
  arm(p: Profile, roam: boolean) { this.armed = { p: cleanProfile(p), roam }; }
  /** any other way out of the title menu: older saves stay exactly as they were */
  disarm() { this.armed = null; }
  /** free roam begins as this lead; the story decides by itself whom it starts with */
  get enter(): Who | null { return this.armed?.roam ? this.armed.p.lead : null; }
  load(raw: any) { this.lent = false; this.data = cleanProfile(raw); this.merge(); this.names(); }
  private merge() { const a = this.armed?.p; if (a) this.data = { v: 1, lead: a.lead ?? this.data.lead, maca: a.maca ?? this.data.maca, teo: a.teo ?? this.data.teo, ...(a.own ?? this.data.own ? { own: a.own ?? this.data.own, on: !!a.on } : {}) }; }
  /** the game has begun: hands out the new character once */
  begin(): { roam: boolean; made: Who[] } | null { const a = this.armed; if (!a) return null; this.merge(); this.names(); this.armed = null; return { roam: a.roam, made: LEADS.filter(w => a.p[w]) }; }
  save(): Profile | undefined { return this.data.maca || this.data.teo || this.data.own ? structuredClone(this.data) : undefined; }
  /** the cast list is where subtitles, choices and calls look up a speaker */
  private names() { for (const w of LEADS) (CAST as any)[w].name = label(this.data[w], w); }
}
const of = (c: Ctx): Identity | undefined => (c.player as any)?.wardrobe?.identity, who = (c: Ctx, w?: Who): Who => w ?? (c.player as any)?.who ?? 'maca';
export const personaOf = (c: Ctx, w?: Who): Persona | null => of(c)?.of(who(c, w)) ?? null;
export const ownOf = (c: Ctx): Own | null => { const p: any = c.player; return p ? of(c)?.as(p.who) ?? null : null; };
export const displayName = (c: Ctx, w?: Who): string => { const o = w ? null : ownOf(c); return o ? ownLabel(o) : label(personaOf(c, w), who(c, w)); };
export const calledAs = (c: Ctx): string => { const o = ownOf(c); return o ? ownLabel(o) : REAL[who(c)]; };
export const originOf = (c: Ctx, w?: Who): OriginId | null => personaOf(c, w)?.origin ?? null;
export const startLead = (c: Ctx): Who | null => of(c)?.data.lead ?? null;
/** the own character takes the place of this lead in the running game */
export const standIn = (c: Ctx, w: Who): Own | null => of(c)?.as(w) ?? null;
/** how the address book calls whoever stands in the place of this lead */
export const leadName = (c: Ctx, w: Who): string => { const o = standIn(c, w); return o ? ownLabel(o) : REAL[w]; };
