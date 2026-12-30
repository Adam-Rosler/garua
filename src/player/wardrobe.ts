// Clothes of the two leads: which body model and colours an outfit means, changing, getting dirty and wet, being recognised by what one wears.
import type { Player } from './player';
import type { Who } from './leads';
import { clamp } from '../core/math';
import { HAIR, Identity, OWN, SKIN, label, outfitOf, ownLabel, ownPalette, type Own, type Persona } from './identity';
import { BODIES, buildOf, scaleOf } from './own';
/** colours '#rrggbb'; a part that is missing keeps the cloth of the body model as it was photographed */
export interface Palette { top?: string; bottom?: string; shoes?: string }
export interface Outfit { id: string; name: { es: string; en: string }; /** other body model of public/chars */ model?: string; palette?: Palette; price?: number; owned?: boolean; tags?: string[]; /** colour words for witnesses (upper, lower); without it they follow from the palette */ say?: [string, string] }
const BASE: Record<Who, Outfit[]> = {
  maca: [
    { id: 'casual', name: { es: 'Casaca deportiva guinda', en: 'Burgundy track jacket' }, owned: true, say: ['red', 'black'], tags: ['casual'] }, { id: 'verano', name: { es: 'Casaca celeste y jean', en: 'Light blue jacket and jeans' }, palette: { top: '#50718a', bottom: '#3d4f66', shoes: '#6b5844' }, owned: true, tags: ['casual', 'light'] },
    { id: 'chofer', name: { es: 'Casaca de chofer, azul noche', en: 'Driver’s jacket, midnight blue' }, palette: { top: '#26334d', bottom: '#1d1f24', shoes: '#1c1a19' }, price: 180, tags: ['work'] }, { id: 'noche', name: { es: 'Negro de noche', en: 'Night black' }, palette: { top: '#1a1b1f', bottom: '#15161a', shoes: '#141414' }, price: 260, tags: ['dark'] },
    { id: 'playa', name: { es: 'Casaca coral de playa', en: 'Coral beach jacket' }, palette: { top: '#96503c', bottom: '#28505c', shoes: '#9a7a5a' }, price: 120, tags: ['beach'] }, { id: 'gala', name: { es: 'Conjunto verde botella', en: 'Bottle green set' }, palette: { top: '#1f4a40', bottom: '#17332d', shoes: '#101010' }, price: 640, tags: ['formal'] },
  ],
  teo: [
    { id: 'casual', name: { es: 'Cortaviento turquesa y naranja', en: 'Teal and orange windbreaker' }, owned: true, say: ['green', 'black'], tags: ['casual'] }, { id: 'vuelo', name: { es: 'Cortaviento rojo de vuelo', en: 'Red flying jacket' }, palette: { top: '#b03a28', bottom: '#2b333f', shoes: '#4b3a2c' }, owned: true, tags: ['sport'] },
    { id: 'surf', name: { es: 'Cortaviento verde mar', en: 'Sea green windbreaker' }, palette: { top: '#6b9f97', bottom: '#5a5548', shoes: '#b98f62' }, price: 110, tags: ['beach', 'light'] }, { id: 'noche', name: { es: 'Negro completo', en: 'All black' }, palette: { top: '#1c1d21', bottom: '#17181c', shoes: '#151515' }, price: 260, tags: ['dark'] },
    { id: 'obra', name: { es: 'Naranja de obra', en: 'Site orange' }, palette: { top: '#c2621c', bottom: '#33456a', shoes: '#5b4327' }, price: 90, tags: ['work'] }, { id: 'gala', name: { es: 'Azul noche', en: 'Midnight blue' }, palette: { top: '#26334d', bottom: '#1c2438', shoes: '#20150f' }, price: 640, tags: ['formal'] },
  ],
};
/** what an own character wears at first: the clothes of the body as they were photographed */
const AS_IS: Outfit = { id: 'casual', name: { es: 'Tu ropa de siempre', en: 'Your usual clothes' }, owned: true, tags: ['casual'] }, WORK: Outfit = { id: 'casual', name: { es: 'Ropa de trabajo', en: 'Work clothes' }, owned: true, tags: ['work'] };
const lin = (h: string) => [1, 3, 5].map(i => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); }), lum = (c: ArrayLike<number>) => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
/** the word a witness would use for a colour (same words as the clothes palettes of public/chars) */
export function colourWord(h: string): string { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), M = Math.max(r, g, b), m = Math.min(r, g, b), s = M ? (M - m) / M : 0; if (M < .2) return 'black'; if (s < .14) return M > .85 ? 'white' : 'grey'; let a = M === r ? ((g - b) / (M - m) + 6) % 6 : M === g ? (b - r) / (M - m) + 2 : (r - g) / (M - m) + 4; a *= 60; if (a < 14 || a > 344) return M < .4 ? 'brown' : 'red'; if (a < 42) return M < .55 ? 'brown' : s < .4 ? 'beige' : 'orange'; if (a < 68) return s < .35 ? 'cream' : M < .5 ? 'olive' : 'yellow'; if (a < 170) return M < .3 ? 'olive' : 'green'; if (a < 262) return M < .42 ? 'navy' : 'blue'; return a < 310 ? 'purple' : 'pink'; }
/** its own seed: another walk and another voice than the lead whose place it takes */ export const seedOf = (body: string) => { let h = 5381; for (let i = 0; i < body.length; i++) h = (h * 33 ^ body.charCodeAt(i)) >>> 0; return 10000 + h % 90000; };
/** the tint that brings cloth of the average colour `a` (`L` = its brightness * 2.2) to the colour `c`. material.wgsl draws (.04 a + .96 L t)(.96 + .04 t): on nearly black cloth the plain c / L came out a third too bright */
export const even = (c: number, a: number, L: number) => { const A = .0384 * L, B = .9216 * L + .0016 * a, D = .0384 * a - c; return Math.max(0, D >= 0 ? 0 : (-B + Math.sqrt(B * B - 4 * A * D)) / (2 * A)); };
/** the row that dyes hair to the colour `c`: the colour itself, and packed into the fourth number three mean brightnesses of the photographs: strips of hair (`avg`), hair painted on the scalp (up to twice as bright on short cuts) and face. Logarithms from .0005 upwards: 9 + 9 bits with 46 steps per doubling, 6 bits with 5.5 (1 + 24 bits is what a float holds exactly). material.wgsl colours every strand by how much lighter or darker than its mean it is, and ends the dye where hair turns into skin */
export const hairDye = (c: ArrayLike<number>, avg: ArrayLike<number>, wet = 0, scalp: ArrayLike<number> = avg, face: ArrayLike<number> = [.35, .16, .08]): number[] => { const h = 1 - .45 * wet, q = (a: ArrayLike<number>, k: number, top: number) => Math.min(top, Math.max(0, Math.round(Math.log2(Math.max(.0005, lum(a)) / .0005) * k))); return [0, 1, 2].map(j => Math.max(1e-4, c[j] * h)).concat(1 + q(avg, 46, 511) + q(scalp, 46, 511) * 512 + q(face, 5.5, 62) * 262144); };
const PARTS: [number, 'top' | 'bottom' | 'shoes', string][] = [[1, 'top', 'upper'], [2, 'bottom', 'lower'], [3, 'shoes', 'shoes']], DUST = [.17, .125, .085];
export class Wardrobe {
  current = 'casual'; owned: Record<Who, Set<string>> = { maca: new Set(BASE.maca.filter(o => o.owned).map(o => o.id)), teo: new Set(BASE.teo.filter(o => o.owned).map(o => o.id)) }; private extra: Record<Who, Outfit[]> = { maca: [], teo: [] }; busy = false; private seen = ''; private drops = 0;
  /** character made in the creator, null for plain Maca and Teo */ readonly identity = new Identity();
  constructor(private P: Player) { P.ctx.events.on('gameStart', () => this.begin()); }
  /** the own character's body: also the one that stands around while the other lead is being played */
  private isOwn(a: any, w: Who): Own | null { const o = this.identity.as(w); return o && a?.av?.name === o.body ? o : null; }
  private mine(p: Pick<Persona, 'top' | 'bottom' | 'shoes'>): Outfit { return { id: OWN, name: { es: 'Mi estilo', en: 'My style' }, palette: ownPalette(p), owned: true, tags: ['casual'] }; }
  all(w: Who = this.P.who): Outfit[] {
    /* an own character has a wardrobe of its own. A uniform is one picture with its cloth, so other clothes are no option there */
    const o = this.identity.as(w); if (o) { const b = BODIES[o.body], cut = b.top && b.bottom; return [cut || b.top ? AS_IS : WORK, ...(cut ? this.extra[w] : []), ...(outfitOf(o) === OWN ? [this.mine(o)] : [])]; }
    const p = this.identity.of(w); return [...BASE[w], ...this.extra[w], ...(p && outfitOf(p) === OWN ? [this.mine(p)] : [])]; }
  /** a game starts with a new character: both bodies wear it before the first picture */
  private begin() {
    const P = this.P, I = this.identity, b = I.begin(); if (!b) return;
    for (const w of b.made) P.leads[w].outfit = outfitOf(I.of(w)!);
    const own = I.own; if (own) P.leads[P.who].outfit = outfitOf(own);
    if (own || b.made.includes(P.who)) this.current = P.leads[P.who].outfit;
    (P.ent as any).dressed = ''; this.frame(0); const o: any = P.leads.other; if (o?.lead) this.paint(o, o.lead, P.leads[o.lead as Who].outfit);
    const lead = I.data.lead ?? P.who, p = own ?? I.of(lead); if (own) (P.ent as any).name = ownLabel(own); P.ctx.events.emit('identity', { lead, ...(own ? { own: true } : {}), origin: p?.origin ?? null, name: p?.name ?? '', nick: p?.nick ?? '', roaming: b.roam });
  }
  /** free roam without a save: the chosen lead takes the place of the one the city was started with */
  async enter(w: Who): Promise<void> {
    const P = this.P; if (w === P.who && this.modelOf(w, this.get(P.leads[w].outfit, w)) === (P.ent as any).av?.name) return; P.who = w; this.current = P.leads[w].outfit; P.inventory.load(P.leads[w].inventory); const shown = (P.ent as any).visible !== false; await P.rebody(); (P.ent as any).setVisible?.(shown); P.makeChar();
  }
  list(w: Who = this.P.who) { return this.all(w).map(o => ({ ...o, owned: o.id === OWN || this.owned[w].has(o.id), worn: w === this.P.who && o.id === this.current })); }
  add(w: Who, o: Outfit) { if (!this.all(w).some(x => x.id === o.id)) this.extra[w].push(o); } own(id: string, w: Who = this.P.who) { this.owned[w].add(id); }
  get(id: string, w: Who = this.P.who) { return this.all(w).find(o => o.id === id) ?? this.all(w)[0]; }
  /** what each of the two wore when they last changed places */ private kept: { own?: string; lead?: string } = {};
  /** the own character steps in for the lead, or makes room for them: the body changes where it stands */
  async guise(on: boolean): Promise<void> {
    const P = this.P, I = this.identity, w = P.who; if (I.lent === !on) return; const was = I.as(w); I.lent = !on; const now = I.as(w); P.leads.recast(); if (!was === !now) return;
    ++this.changeId; this.busy = false; const me = I.of(w), first = now ? outfitOf(now) : me ? outfitOf(me) : 'casual', kept = this.kept[now ? 'own' : 'lead']; this.kept[was ? 'own' : 'lead'] = this.current;
    this.current = P.leads[w].outfit = kept && this.all(w).some(o => o.id === kept) ? kept : first; await P.rebody(); (P.ent as any).dressed = ''; this.frame(0); P.ctx.events.emit('playerSwitch', { who: w });
  }
  private modelOf(w: Who, o: Outfit): string | undefined { const own = this.identity.as(w); if (own) return own.body; const L = (this.P.ctx.actors as any)?.leads?.[w], m = L?.outfits?.[o.id] ?? L; return o.model ?? (typeof m === 'string' ? m : m?.model); }
  /** what the actors service needs to make the body of a lead */
  request(w: Who): { model?: string; outfit: string; lead: Who; look?: any; seed?: number } {
    const own = this.identity.as(w); if (own) return { model: own.body, outfit: this.get(w === this.P.who ? this.current : this.P.leads[w].outfit, w).id, lead: w, seed: seedOf(own.body), look: { scale: scaleOf(own.body, own.size), build: buildOf(own.build), skin: [1, 1, 1], hair: [1, 1, 1] } };
    const o = this.get(w === this.P.who ? this.current : this.P.leads[w].outfit, w); return { model: this.modelOf(w, o), outfit: o.id, lead: w }; }
  /** colours of a body: outfit, darker while wet, brown while dusty. `look.tint` = rows (rgb, amount) for hair, upper, lower, shoes, skin; amount 0 multiplies the photographed cloth */
  paint(a: any = this.P.ent, w: Who = this.P.who, id = this.current, wet = 0, dirt = 0, me: Persona | Own | null = this.isOwn(a, w) ?? this.identity.of(w)) {
    const l = a?.look, t: Float32Array | undefined = l?.tint; if (!t) return; const own = me && 'body' in me ? me : null, o = id === OWN && me ? this.mine(me) : this.get(id, w), avg = a.av?.regionAvg ?? {}, wd = 1 - .42 * wet; a.outfit = l.outfit = o.id;
    for (const [i, key, reg] of PARTS) {
      const c = o.palette?.[key], k = i * 4; if (c) { const C = lin(c), L = Math.max(.006, lum(avg[reg] ?? [.2, .2, .2])) * 2.2, d = dirt * .5; for (let j = 0; j < 3; j++) { const q = (C[j] + (DUST[j] - C[j]) * d) * wd; t[k + j] = own ? even(q, avg[reg]?.[j] ?? .2, L) : q / L; } t[k + 3] = .96; if (l.colors && i < 3) l.colors[reg] = o.say?.[i - 1] ?? colourWord(c); }
      else { t[k] = wd * (1 - .16 * dirt); t[k + 1] = wd * (1 - .29 * dirt); t[k + 2] = wd * (1 - .43 * dirt); t[k + 3] = 0; if (l.colors && i < 3) l.colors[reg] = o.say?.[i - 1] ?? null; }
    }
    const h = 1 - .45 * wet, hc = me && BODIES[a.av?.name]?.hair !== false && HAIR[me.hair]?.c; /* a player with an older version may still send a dye for a man with a cap */ t.set(hc ? hairDye(hc, avg.hairCards ?? avg.hair ?? [.027, .015, .01], wet, avg.hair, avg.face) : [h, h, h, 0], 0);
    const s = 1 - .06 * wet, sk = (me && SKIN[me.skin]?.mul) || [1, 1, 1]; t[16] = s * sk[0] * (1 - .1 * dirt); t[17] = s * sk[1] * (1 - .16 * dirt); t[18] = s * sk[2] * (1 - .22 * dirt); t[19] = 0;
    if (own) { a.name = ownLabel(own); return; } if (me && (me.name || me.nick)) a.name = label(me as Persona, w);
    const H = a.svc?.heroes; H?.setStyle?.(w, me as Persona | null); H?.syncOutfit?.(a, w, o.id);
  }
  /** every frame: water and dust are seen on the clothes, wet clothes drip */
  frame(dt: number) {
    const P = this.P, e: any = P.ent, key = `${this.current}${Math.round(P.wet * 40)}|${Math.round(P.dirt * 40)}`; if (e.dressed !== key) { e.dressed = key; this.paint(e, P.who, this.current, clamp(P.wet, 0, 1), clamp(P.dirt, 0, 1)); }
    if (P.wet > .45 && P.depth < .3 && !P.vehicle && (this.drops -= dt * (P.wet - .35) * (P.speed > 2 ? 2 : 1)) <= 0) { this.drops = .16; const r = Math.random() * 6.283, q = .08 + Math.random() * .2; P.ctx.fx?.burst?.('rain_splash', [P.pos[0] + Math.sin(r) * q, P.pos[1] + .012, P.pos[2] + Math.cos(r) * q], { scale: .75 }); }
  }
  /** change clothes: a short look down the body, the new things are there when the hands come up again */
  private changeId = 0;
  async wear(id: string, o: { quiet?: boolean } = {}): Promise<boolean> {
    const P = this.P, who = P.who;
    if (this.busy || !this.all().some(x => x.id === id)) return false;
    if (id === this.current && !o.quiet) return true;
    this.busy = true;
    const change = ++this.changeId, hud = (P.ctx.game as any)?.hud;
    let dark = false, fade: number | undefined;
    const valid = () => this.changeId === change && who === P.who && (fade === undefined || fade === hud.fadeSerial);
    try {
      const was = this.modelOf(who, this.get(this.current)), now = this.modelOf(who, this.get(id));
      if (!o.quiet && P.state === P.foot) {
        P.play(['adjust_clothes', '$_idle_neutral_02'], { fade: .25 });
        if (hud?.releaseFade) {
          const cover = hud.fade(null, 1, .3);
          fade = hud.fadeSerial;
          await cover;
        } else if (P.ctx.ui?.fade) { dark = true; await P.ctx.ui.fade(1, .3); }
      }
      if (!valid()) return false;
      this.current = id;
      if (was !== now) await P.rebody(valid);
      if (!valid()) return false;
      this.owned[who].add(id);
      P.dirt = 0;
      P.wet = Math.min(P.wet, .2);
      (P.ent as any).dressed = '';
      this.frame(0);
      P.ctx.events.emit('outfit', { who, id });
      return true;
    } finally {
      if (this.changeId === change) this.busy = false;
      if (fade !== undefined) await hud.releaseFade(fade, .35);
      else if (dark && this.changeId === change) await P.ctx.ui?.fade?.(0, .35);
    }
  }
  /** what a witness could tell the police */
  signature() { const P = this.P; return `${P.who}:${this.current}:${P.ent.model ?? ''}`; }
  save() { return { maca: [...this.owned.maca], teo: [...this.owned.teo], me: this.identity.save() }; }
  load(s: any) {
    ++this.changeId;
    this.busy = false;
    this.kept = {};
    this.identity.load(s?.me);
    for (const w of ['maca', 'teo'] as Who[]) {
      this.owned[w] = new Set(BASE[w].filter(o => o.owned).map(o => o.id));
      for (const id of s?.[w] ?? []) this.owned[w].add(id);
    }
  }
}
