// A mototaxi in Miraflores. Yordy typed the wrong Miraflores and wants to go home: drive him, ride along, or just take the thing for a spin.
import type { Actor, Vehicle } from '../../../core/types';
import type { Body } from '../../cast';
import { CONTACTS } from '../../chats';
import { quiet } from '../../flow';
import type { Scr } from '../../script';
import { T, d2, yawTo } from '../../util';
import { recorded } from '../spoken';
import { occupied } from '../theft/site';
import { LATER, TAKEN, VOICE, W, type Line } from './lines';
import { BEYOND, EDGE, behind, onAvenue, type Spot } from './place';
import { PERDIDO_ASK, PERDIDO_CHOICES, PERDIDO_GOALS, PERDIDO_PROMPT, YORDY_META, perdidoLostKey, perdidoReward, type Book, type End } from './rules';

export type { Book, End };
const FACE = { model: YORDY_META.model, sex: YORDY_META.sex, age: YORDY_META.age, seed: YORDY_META.seed, palette: { upper: 'red', lower: 'mid_denim', scale: .96 } };
CONTACTS.yordy ??= { name: YORDY_META.name, role: T(YORDY_META.role[0], YORDY_META.role[1]), seed: FACE.seed };

type Moto = Vehicle & { toppled?: () => boolean; wreck?: boolean; aloft?: number; siren?: boolean; lightbar?: boolean; owner?: string };
const dead = (v: Moto) => v.removed || !!v.wreck || v.hp <= 0;
const pace = (v: Vehicle) => Math.hypot(v.vel?.[0] ?? 0, v.vel?.[2] ?? 0);
const speaks = (s: Scr, b: Body | null, name: string, k: Line, fx?: 'megaphone' | 'radio') => s.g.dialog.speak(s.f, (b?.a as Actor | undefined) ?? null, name, T(W[k][0], W[k][1]), { id: recorded(VOICE[name], W[k][0]), fx });
/** once a second is enough for everything that only watches */
const watch = async (s: Scr, ok: () => boolean, step = .5) => { while (!ok()) await s.wait(step); };

export async function perdido(s: Scr, k: Spot, book: Book, far = 240): Promise<End> {
  const g = s.g, me = () => s.pos, afoot = () => !s.car && !s.me.seat && !s.me.ragdoll;
  const car = await s.car2('mototaxi', 'trimoto', k.berth, k.yaw, { mode: 'parked', variant: 'tal_vez', seed: 150, wear: .5, dirt: .5 }) as Moto;
  car.owner = s.who; // he hands over the key himself: no theft, no police
  const yo = s.npc('yordy', 'yordy', k.stand, yawTo(k.berth, k.stand), { ...FACE, name: 'Yordy' });
  s.f.defer(() => { if (yo.a.seat && d2(car.pos, me()) < 60 && pace(car) < 3) yo.leaveSeat(); });
  const talk = (l: Line) => speaks(s, yo, 'Yordy', l), mine = (l: Line) => speaks(s, null, s.who === 'maca' ? 'Maca' : 'Teo', l), aside = (l: Line) => quiet(talk(l));
  yo.play(yo.clip('cell_phone_talk_01'), { upper: true, loop: true });

  // ---- he waves at whoever comes by
  let busy = false, hails = 0, told = false;
  const hail = s.side('hail', async q => { for (;;) { await watch(q, () => !busy && g.free && !g.dialog.now && d2(yo.pos, me()) < 17 && pace(s.me as any) < 9); yo.gaze(s.me); void yo.turnTo(me()); await speaks(q, yo, 'Yordy', (['hail_0', 'hail_1', 'hail_2'] as const)[hails++ % 3]); await q.wait(24); } });
  let plan: 'drive' | 'ride' | 'taken' | null = null;
  while (!plan) {
    const how = await s.any(q => q.talk(yo, T(PERDIDO_PROMPT[0], PERDIDO_PROMPT[1]), { mark: false, enabled: () => afoot() && g.free && !g.taxi.on }), q => q.f.until(() => s.car === car), q => watch(q, () => dead(car) || !yo.alive || d2(me(), k.berth) > far, 1));
    if (how === 2) return dead(car) ? 'wreck' : 'left';
    if (how === 1) { plan = 'taken'; break; }
    busy = true; yo.a.stop?.(undefined, .3); void yo.turnTo(me());
    if (!told) { told = true; await talk(perdidoLostKey(book.home)); if (!book.home) { await mine('where'); await talk('why'); } await talk('stares'); }
    const a = await s.choice(T(PERDIDO_ASK[0], PERDIDO_ASK[1]), [{ ...T(PERDIDO_CHOICES[0][0], PERDIDO_CHOICES[0][1]), mood: 'funny' }, { ...T(PERDIDO_CHOICES[1][0], PERDIDO_CHOICES[1][1]), mood: 'warm' }, { ...T(PERDIDO_CHOICES[2][0], PERDIDO_CHOICES[2][1]), mood: 'calm' }], { label: 'perdido.ayuda', timeout: 20, fallback: 2 });
    if (a === 0) plan = 'drive'; else if (a === 1) plan = 'ride'; else { await talk('no'); busy = false; }
  }
  hail.end('hired'); book.met++; yo.gaze(null); yo.a.stop?.(undefined, .3); car.locked = false;
  await quietly(s, () => plan === 'taken' ? talk('taken') : talk(plan === 'drive' ? 'you_drive' : 'i_drive'), plan === 'taken');

  // ---- both on board
  const seat = plan === 'ride' ? 0 : 1; let aboard = false;
  const climb = s.side('climb', async q => { aboard = await yo.board(car, seat, () => q.f.alive && d2(yo.pos, car.pos) < 30); });
  const why = await s.any(async q => {
    if (plan === 'taken') { await q.any(w => w.f.until(() => aboard), w => w.wait(14), w => watch(w, () => d2(yo.pos, car.pos) > 30)); climb.end('driving off'); return; }
    await q.getIn(car, plan === 'ride' ? 1 : 0, plan === 'ride' ? T('Sube atrás', 'Get in the back') : T('Súbete a la mototaxi', 'Get on the mototaxi')); await q.f.until(() => aboard);
  }, q => watch(q, () => dead(car) || !yo.alive || d2(me(), car.pos) > 120, 1));
  if (why === 1) { g.setGoal(null); return dead(car) ? 'wreck' : 'parted'; }
  if (!aboard && plan === 'taken') { g.phone.later('yordy', TAKEN, 6); s.leave('yordy'); }

  // ---- the way home
  const seen = s.side('patrol', q => patrol(q, car, yo, book)), chat = aboard ? s.side('chat', q => chatter(q, car, yo)) : null;
  const goal = T('Lleva la mototaxi al límite del distrito, por Benavides', 'Take the mototaxi to the district line on Benavides');
  if (plan === 'ride') { if (car.mode === 'parked') car.toSim?.(); car.engineOn = true; s.drive(car, { target: EDGE, style: 'normal', speed: 11.5 }); g.setGoal(T('Disfruta el paseo', 'Enjoy the ride')); }
  let away = 0;
  const way = await s.any(
    async q => { if (plan === 'ride') await q.f.until(() => d2(car.pos, EDGE) < 14 || !!s.wheels.get(car)?.done && d2(car.pos, EDGE) < 40); else await q.goTo(EDGE, { car, r: 13, h: 9, stop: true, goal, label: T('Fin de Miraflores', 'End of Miraflores'), carGoal: T('Vuelve a la mototaxi', 'Get back on the mototaxi') }); },
    async q => { for (;;) { await q.wait(1); if (dead(car) || !car.seats) return; } },
    async q => { for (;;) { await q.wait(1); away = s.car === car ? 0 : away + 1; if (away && (d2(me(), car.pos) > 130 || away > (plan === 'ride' ? 12 : 240))) return; } });
  chat?.end('there');
  if (way === 1) { seen.end('wreck'); g.setGoal(null); if (aboard && yo.alive && d2(yo.pos, me()) < 40) await talk('wreck'); return 'wreck'; }
  if (way === 2) { seen.end('parted'); g.setGoal(null); if (aboard && yo.alive && d2(yo.pos, me()) < 30) await talk('hop_off'); return 'parted'; }

  // ---- Miraflores ends here
  if (plan === 'ride') s.halt(car); else await s.brake();
  if (!aboard) { const p = s.road(car.pos, car.yaw).pos, q = standBy(p, car.yaw ?? 0); s.npc('yordy', 'yordy', q, yawTo(q, car.pos), { ...FACE, name: 'Yordy' }); }
  const he = s.people.get('yordy')!, his = (l: Line) => speaks(s, he, 'Yordy', l);
  if (!aboard) { void he.goTo([car.pos[0], he.pos[1], car.pos[2]], { stop: 2, speed: 1.6 }); await his('combi'); }
  await his('home'); g.addMoney(perdidoReward(book.home), T(PERDIDO_GOALS.payReason[0], PERDIDO_GOALS.payReason[1])); g.addRep(me(), 6, 'vecino'); s.sfx('ui_good');
  await s.getOut(T('Bájate', 'Get out')); g.setGoal(null); car.owner = undefined;
  if (he.alive && he.a.seat?.i !== 0) { if (he.a.seat) await he.alight(); await s.any(q => he.board(car, 0, () => q.f.alive), q => q.wait(12)); }
  if (he.alive && he.a.seat?.i !== 0 && !car.driver) he.sitIn(car, 0);
  await quietly(s, () => his('bye'), true);
  g.phone.meet('yordy'); g.phone.later('yordy', LATER[Math.min(book.home, LATER.length - 1)], 75); book.home++;
  if (he.a.seat?.i === 0 && !dead(car)) { if (car.mode === 'parked') car.toSim?.(); car.engineOn = true; s.drive(car, { target: BEYOND, style: 'normal', speed: 11 }); /* he stays in the saddle for as long as somebody can see him, also at a red light */ await s.any(q => q.wait(240), q => watch(q, () => dead(car) || d2(car.pos, me()) > 165 || d2(car.pos, me()) > 45 && !g.inView(car.pos, 165))); }
  return 'home';
}
/** a line nobody has to wait for when it would hold up the game */
async function quietly(s: Scr, say: () => Promise<void>, soon: boolean) { if (soon) { quiet(say()); await s.wait(.2); } else await say(); }
const standBy = (p: ArrayLike<number>, yaw: number): [number, number, number] => [p[0] - Math.cos(yaw) * 2.6 + Math.sin(yaw) * 5, NaN, p[2] + Math.sin(yaw) * 2.6 + Math.cos(yaw) * 5];

/** what goes through his head on the bench or in the saddle */
async function chatter(s: Scr, car: Moto, yo: Body) {
  const small = (['ride_0', 'ride_1', 'ride_2', 'ride_3', 'ride_4'] as const).slice().sort(() => Math.random() - .5), told = new Set<Line>(); let t = 9;
  const once = async (l: Line, on: boolean) => { if (on && !told.has(l) && !s.g.dialog.now) { told.add(l); await speaks(s, yo, 'Yordy', l); t = Math.max(t, 7); return true; } return false; };
  for (;;) {
    await s.wait(.25); t -= .25; if (!yo.alive) return;
    if (await once('fly', (car.aloft ?? 0) > .4) || await once('tip', !!car.toppled?.() && pace(car) < 1.5) || await once('fast', !!yo.a.seat && pace(car) > 15.5)) continue;
    if (t <= 0 && yo.a.seat && s.car === car && !s.g.dialog.now && small.length) { await speaks(s, yo, 'Yordy', small.pop()!); t = 17; }
  }
}

/** A serenazgo van with nothing better to do. Lights and a loudspeaker, nothing else: it follows, jokes and says goodbye. */
async function patrol(s: Scr, car: Moto, yo: Body, book: Book) {
  if (book.home && Math.random() < .45) return;
  const g = s.g, on = () => s.car === car && !dead(car); let seen = 0;
  while (seen < 4) { await s.wait(1); seen = on() && pace(car) > 3 && onAvenue(g, car.pos) && (g.ctx.police?.level ?? 0) === 0 ? seen + 1 : 0; }
  let at: ReturnType<typeof behind> = null; while (!at) { await s.wait(1.5); if (on() && d2(car.pos, EDGE) > 160) at = behind(g, car.pos, car.yaw ?? 0); }
  const van = await s.car2('patrulla', 'police_van', at.pos, at.yaw, { variant: 'serenazgo', engine: true, locked: true, seed: 61 }) as Moto;
  const he = s.npc('sereno', 'sereno_ronda', at.pos, at.yaw, { role: 'serenazgo', sex: 'm', age: 'adult', seed: 9151, name: 'Serenazgo', seat: [van, 0] } as any);
  (van as any).enterable = () => 'wreck'; // nobody is invited to pull him out
  const say = (l: Line) => speaks(s, he, 'Serenazgo', l, 'megaphone');
  s.f.defer(() => { if (!van.removed) { van.siren = van.lightbar = false; } });
  van.lightbar = true; s.drive(van, { follow: car, dist: 13, style: 'hurry' });
  const talk = ['patrol_0', 'patrol_1', 'patrol_2', 'patrol_3'] as Line[], told = new Set<Line>(); let t = 0, gone = 0;
  const once = async (l: Line, ok: boolean) => { if (!ok || told.has(l) || g.dialog.now) return false; told.add(l); await say(l); t = Math.max(t, 8); return true; };
  for (;;) {
    await s.wait(.5); t -= .5; if (dead(van) || dead(car) || !he.alive) break; const d = d2(van.pos, car.pos);
    if (d2(car.pos, EDGE) < 60 && d < 60) { await watch(s, () => pace(car) < 2 && !g.dialog.now); await once('patrol_bye', true); break; }
    gone = d > 150 ? gone + .5 : 0; if (gone > 9) { await watch(s, () => !g.dialog.now); await speaks(s, null, 'Serenazgo', 'patrol_lost', 'radio'); break; }
    if (d > 38) continue;
    if (await once('patrol_tip', !!car.toppled?.()) || await once('patrol_fast', told.has('patrol_0') && pace(car) > 15)) continue;
    if (t <= 0 && talk.length && !g.dialog.now) { const l = talk.shift()!; if (l === 'patrol_0') { van.siren = true; await s.wait(1.1); van.siren = false; van.lightbar = true; await s.wait(.3); } told.add(l); await say(l); t = 13; }
  }
  if (!van.removed) { van.lightbar = false; van.siren = false; if (!dead(van)) s.drive(van, { cruise: true, style: 'normal' }); }
}
/** a berth with nothing on it; the parked cars of the street are asked to leave as long as nobody looks */
export function room(s: Scr, k: Spot): boolean { if (!occupied(s.g, k.berth, 1.2)) return true; if (!s.g.inView(k.berth, 90)) s.clear(k.berth, 3.6); return !occupied(s.g, k.berth, 1.2); }
