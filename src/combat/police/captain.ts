// Capitana Rocío Tello, comisaría de Miraflores. Tired, honest, keeps her word. Comes in person when it gets serious, offers one chance before force is used, and is there for the story.
import type { Actor, Ctx, V3Like } from '../types'; import type { Officer } from './officer'; import type { Unit } from './units'; import type { Police } from './index';
type T2 = [string, string];
/** the same person as in the cutscenes (src/game/cast.ts) */
export const TELLO = { role: 'captain', model: 'f_business_03', seed: 7006, name: 'Capitana Tello', title: 'Capitana Tello', look: { sex: 'f', palette: { upper: 'navy', lower: 'black' } } };
const OFFER: T2[] = [['Acá Tello, comisaría de Miraflores. Baje eso, levante las manos y nadie sale lastimado. Tiene mi palabra.', 'This is Captain Tello, Miraflores police. Put it down, hands up, and nobody gets hurt. You have my word.'], ['Soy la capitana Tello. Llevo dieciséis horas de turno. Hágame el favor: ríndase y lo conversamos.', 'Captain Tello here. I\'ve been on shift for sixteen hours. Do me a favour: give up and we talk it over.'], ['Tello. Le doy diez segundos para pensar bien. Después ya no decido yo.', 'Tello speaking. I\'m giving you ten seconds to think. After that it\'s out of my hands.']];
const DEAL: T2[] = [['Buena decisión. Bajen las armas, todos. Lo prometido es deuda.', 'Good decision. Lower your weapons, everybody. A promise is a promise.'], ['Así me gusta. Una noche en la comisaría y café pasado. Peor es nada.', 'That\'s better. One night at the station and filter coffee. Could be worse.']];
const OVER: T2[] = [['Ya. Entonces será a las malas.', 'Fine. The hard way, then.'], ['Le di la oportunidad. Que conste.', 'I gave you the chance. Let the record show it.']];
const SHOT: T2[] = [['¡Disparó! ¡Cúbranse! Se acabó la conversación.', 'Shots! Take cover! We are done talking.']];
export class Captain { unit: Unit | null = null; officer: Officer | null = null; /** seconds left of her offer */ offer = 0; /** the suspect took it */ deal = false; private done = false; private t = 0; private wait = 0; private n = 0;
  constructor(private ctx: Ctx, private hq: Police) { }
  /** her car is on the way: the others keep their distance and nobody forces a decision */
  get coming() { const l = this.hq.level; return !this.done && l >= 3 && l < 5 && this.t > 0 && this.t < 70 && (!!this.unit && !this.unit.removed || this.t < 9); }
  get actor(): Actor | null { return this.officer && !this.officer.gone ? this.officer.a : null; }
  /** her own voice: mouth, subtitle, megaphone from the car */
  say(t: T2, loud = false): number { const a = this.actor, d = 1 + t[0].length * .056; const A: any = this.ctx.audio, who = 'Capitana Tello'; if (A?.line) void A.line(loud ? 'tello_offer' : 'tello', a, { who, es: t[0], en: t[1], dur: d, fx: loud ? 'mega' : undefined, prio: 2 }); else this.ctx.ui?.subtitle?.(who, t[0], t[1], d); if (a && !loud) this.hq.hub.clips.play(a, 'talk', { upper: true, fade: .3 }); return d; }
  /** her car on the way to a place, by road, out of sight at first. For missions and for level 3 and up */
  come(p: V3Like, o: { min?: number; max?: number; visit?: boolean } = {}): Officer | null { if (this.actor && !this.unit?.removed) return this.officer; const u = this.hq.disp.send('car', p, 2, { min: o.min ?? 140, max: o.max ?? 420, captain: true }); if (!u) return null; this.unit = u; this.officer = null; if (o.visit) { u.visit = { pos: [p[0], p[1], p[2]], t: 0 }; } return this.find(); }
  /** she stands somewhere already (inside the station, at a crime scene) */
  stand(p: V3Like, yaw: number): Officer | null { const u = this.hq.disp.post(p, yaw, TELLO); if (!u) return null; this.unit = u; return this.find(); }
  private find() { if (!this.officer) this.officer = this.unit?.officers.find(o => (o.a as any).title === TELLO.title) ?? null; return this.officer; }
  leave() { if (this.unit && !this.unit.removed) this.hq.disp.home(this.unit); this.offer = 0; }
  reset() { this.done = false; this.offer = 0; this.deal = false; this.t = 0; this.n = 0; }
  /** somebody shot at the police while she talked */
  broken() { if (this.offer > 0) { this.offer = 0; this.say(SHOT[0], true); } this.done = true; }
  update(dt: number) { const { hq } = this; if (this.unit?.removed) { this.unit = null; this.officer = null; } if (this.unit && !this.officer) this.find(); if (hq.state === 'clear') { if (this.done || this.t) this.reset(); return; } if (this.offer > 0) { this.offer -= dt; if (hq.surrendered) { this.offer = 0; this.deal = true; this.done = true; this.say(DEAL[this.n++ % DEAL.length]); } else if (this.offer <= 0) { this.say(OVER[this.n++ % OVER.length], true); hq.hardline(); } return; }
    if (this.done || !hq.known || hq.level < 3 || hq.off) return; this.t += hq.seen ? dt : dt * .3; const o = this.officer; if (!this.unit) { if (this.t > 4.5 && (this.wait -= dt) <= 0) { this.wait = 4; if (hq.disp.units.length < 8) this.come(hq.seen && hq.suspect ? hq.suspect.pos : hq.lkp); } return; }
    const s = hq.suspect; if (!o || !o.up || !s || !hq.seen) return; const d = o.dist(s.pos); const slow = Math.hypot(s.vel?.[0] ?? 0, s.vel?.[2] ?? 0) < 7; if (d < 42 && slow) { this.done = true; this.offer = 13; this.say(OFFER[this.n++ % OFFER.length], true); this.ctx.events.emit('telloOffer', { seconds: 13 }); } }
}
