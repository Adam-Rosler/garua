// (a) Two on a motorcycle: the one behind grabs, the one in front never stops.
// The ride past the victim is choreographed to the centimetre, everything after it belongs to the traffic drivers and the player.
import type { V3Like, Vehicle } from '../../../core/types';
import type { Body } from '../../cast';
import type { Scr } from '../../script';
import type { L, P3 } from '../../types';
import { clamp } from '../../../core/math';
import { T, ahead, d2, yawTo } from '../../util';
import { Loot } from './loot';
import { Rail } from './rail';
import { awayFromSchools, blocked, findSite, kerbAt, off, pass, type Site } from './site';
import { own, Quit, close, count, face, gesture, incident, neighbour, onFoot, pick, player, reach, recover, reward, robbed, say, shout, slink, soles, thief, wheels, type Escape, type Thief, type Words } from './crew';
import { W } from './lines';

export interface Gang { moto: Vehicle; driver: Thief; hand: Thief; rail: Rail; /** arc length beside the victim */ at: number }
export type Grab = 'taken' | 'dodged' | 'pulled' | 'spoiled';
const CRY: Words[] = [W.moto_grito_0, W.moto_grito_1, W.moto_grito_2];
const NERVES: Words[] = [W.moto_nervio_0, W.moto_nervio_1];

/** a clean street: no new traffic in this lane, nobody walks into the ride */
export function quietStreet(s: Scr, k: Site) { const h = s.ctx.traffic?.block?.({ lane: k.lane, soft: true }); if (h) s.f.defer(() => h.remove()); s.f.defer(s.g.hush(k.stand, 16)); }
/** is anybody standing or driving on the line of the ride? */
export function lineFree(s: Scr, r: Rail | { path: Rail['path'] }, own: Vehicle | null, upTo: number): boolean {
  return !blocked(s.g, r.path, v => v !== own, upTo);
}
export async function gang(s: Scr, k: Site, o: { before?: number; after?: number; speed?: number; spec?: string } = {}): Promise<Gang> {
  const { path, at } = pass(s.g, k, o.before ?? 42, o.after ?? 25), p = path.at(0), yaw = path.yaw(1), n = Math.floor(Math.random() * 4);
  const moto = await s.car2('choros', o.spec ?? 'moto_125', p, yaw, { mode: 'rail', engine: true, paint: pick([[.03, .03, .035], [.34, .02, .02], [.02, .05, .16]]), seed: 700 + n });
  const driver = thief(s, 'piloto', p, yaw, n, 'helmet', [moto, 0]), hand = thief(s, 'mano', p, yaw, n + 1, 'helmet', [moto, 1]);
  const rail = new Rail(s.g, moto, path, 0, o.speed ?? 9.5);
  s.f.defer(() => rail.stop());
  return { moto, driver, hand, at, rail };
}
const VH = [0, 0, 0];
/** where the thing is that they want */
const handOf = (a: any): P3 => { try { a.bonePos?.('hand_r', VH); if (Number.isFinite(VH[0]) && d2(VH, a.pos) < 1.4) return [VH[0], VH[1], VH[2]]; } catch { } return [a.pos[0], a.pos[1] + 1.15, a.pos[2]]; };

/** the two come off: bike on its side, riders on the asphalt, loot in the air */
export function spill(s: Scr, g: Gang, loot: Loot | null) {
  const y = g.moto.yaw ?? 0, sp = Math.max(3, Math.hypot(g.moto.vel?.[0] ?? 0, g.moto.vel?.[2] ?? 0)), v = [Math.sin(y) * sp, 0, Math.cos(y) * sp];
  if (loot?.where === 'hand' && loot.who === g.hand.b.a) { const p = handOf(g.hand.b.a); loot.toss([p[0], p[1] + .15, p[2]], [v[0] * .55, 2.2, v[2] * .55]); }
  g.rail.stop(); s.halt(g.moto); const m = 44;
  for (const t of [g.hand, g.driver]) if (t.b.a.seat) t.fall([v[0] * m * .8 - Math.cos(y) * 40, 75, v[2] * m * .8 + Math.sin(y) * 40]);
  g.moto.driver = null as any; (g.moto as any).toSim?.(); g.moto.engineOn = false; g.moto.ctrl.throttle = 0; g.moto.ctrl.brake = .6;
  // Pulled over towards the kerb: it goes down on its side and slides to a stop instead of rolling on without anybody.
  const P: any = s.ctx.physics, b = (g.moto as any).body; if (b !== undefined && P?.has?.(b)) P.setVel?.(b, [v[0] * .5, .4, v[2] * .5], [Math.sin(y) * 3.6, .8, Math.cos(y) * 3.6]);
  s.sfx('scrape_metal', g.moto.pos, { gain: .9 }); s.sfx('crash_light', g.moto.pos, { gain: .7 });
}

export interface SnatchOpt { loot: Loot; prey: Body | null; /** the player is the victim */ onMe?: boolean; /** ask the player to jump aside */ dodge?: boolean; pull?: boolean; after?: (how: Grab) => void }
/** the ride past the victim. Resolves when they have what they wanted, or do not */
export async function snatch(s: Scr, G: Gang, o: SnatchOpt): Promise<Grab> {
  const prey: any = o.prey?.a ?? s.me, r = G.rail, P = player(s); let pulled = false, dodged = false;
  const gap = () => G.at - r.s; // metres until they are alongside
  if (o.dodge) reach(s, T('¡Esquivar!', 'Dodge!'), () => !dodged && onFoot(s) && gap() < 15 && gap() > 1, () => {
    dodged = true; const y = r.path.yaw(G.at); P.stagger?.([-Math.cos(y), 0, Math.sin(y)], 1.1); s.sfx('whoosh', s.pos, { gain: .6 });
  });
  else if (o.pull !== false) reach(s, T('¡Jalarlo de la moto!', 'Pull him off the bike!'), () => { const d = d2(G.moto.pos, s.pos); return !pulled && !r.stopped && onFoot(s) && d < 8 && ((G.moto.pos[0] - s.pos[0]) * (G.moto.vel?.[0] ?? 0) + (G.moto.pos[2] - s.pos[2]) * (G.moto.vel?.[2] ?? 0) < 0 || d < 2.4); }, () => { pulled = true; gesture(s, 'shove'); });
  let done: Grab | null = null, swiped = false;
  return await s.f.poll<Grab>(dt => {
    if (r.stopped || G.hand.out || G.driver.out) { if (!done) spill(s, G, o.loot); return done === 'taken' ? 'pulled' : 'spoiled'; }
    const g = gap(); r.want = g > 17 ? 10.5 : g > -.6 ? 6.6 : 15; r.acc = g < 0 ? 6.5 : 5;
    if (pulled && d2(G.moto.pos, s.pos) < 2.3) { const y = yawTo(G.moto.pos, s.pos); P.stagger?.([Math.sin(y), 0, Math.cos(y)], .7); s.sfx('cloth', s.pos, { gain: 1.2 }); spill(s, G, o.loot); return 'pulled'; }
    // The arm goes out early, follows the hand of the victim and comes back with the loot.
    const a: any = G.hand.b.a, t = handOf(prey), q = 1.15 - Math.abs(g + .45) / 3.6;
    if (!swiped && q > 0) {
      const s0 = [0, 0, 0]; try { a.bonePos?.('upperarm_r', s0); } catch { } const L = Math.hypot(t[0] - s0[0], t[1] - s0[1], t[2] - s0[2]) || 1, k = Math.min(1, .68 / L), e = clamp(q * 1.3, 0, 1);
      const rest = G.moto.toWorld ? (G.moto as any).toWorld([0, 0, 0], -.42, 1.12, -.25) : s0; a.ikR = [0, 1, 2].map(i => rest[i] + (s0[i] + (t[i] - s0[i]) * k - rest[i]) * e); a.lookAt = [t[0], t[1] + .1, t[2]];
    }
    if (!swiped && g < -.42) {
      swiped = true; const near = d2(G.moto.pos, prey.pos) < 1.95 && Math.abs(G.moto.pos[1] - prey.pos[1]) < 1.6; s.sfx('punch_whoosh', a.pos, { gain: .7 });
      const y = r.path.yaw(r.s);
      if (o.onMe) {
        if (dodged || !near || !onFoot(s)) done = 'dodged'; else { done = 'taken'; o.loot.hold(a, 'r'); P.stagger?.([Math.sin(y) * .7 - Math.cos(y) * .4, 0, Math.cos(y) * .7 + Math.sin(y) * .4], 1); P.setSlow?.('robado', .55); s.g.after(.9, () => P.setSlow?.('robado', null)); (s.ctx.camera as any)?.shake?.(.35, .35); }
      } else if (o.prey && near && !(prey.ragdoll) && prey.alive !== false) {
        done = 'taken'; o.loot.hold(a, 'r'); prey.stop?.(undefined, .06); prey.stumble?.([Math.sin(y), 0, Math.cos(y)], .85); prey.flinch?.('hand_r', [Math.sin(y), 0, Math.cos(y)], .8); prey.expression = 'surprised';
      } else done = 'spoiled';
      s.sfx(done === 'taken' ? 'cloth' : 'whoosh', prey.pos, { gain: 1.1 }); o.after?.(done);
    }
    if (swiped && a.ikR) { const h = (G.moto as any).toWorld?.([0, 0, 0], -.24, 1.02, -.12); a.ikR = g < -5 || !h ? null : a.ikR.map((x: number, i: number) => x + (h[i] - x) * Math.min(1, dt * 9)); if (!a.ikR) a.lookAt = null; }
    return done && r.left < 2.5 ? done : null;
  }, 'snatch');
}
/** from the snatch to the moment the loot lies on the ground, or is gone */
export async function hunt(s: Scr, G: Gang, loot: Loot, o: { goal?: L; patience?: number; /** the loot stays with them when their nerves go */ keep?: boolean } = {}): Promise<Escape> {
  G.rail.stop(); const crew = [G.driver, G.hand];
  const r = await wheels(s, G.moto, crew, why => {
    if (why === 'crash') { if (G.moto.seats[0] || G.moto.seats[1]) spill(s, G, loot); if (loot.where === 'hand') { const p = handOf(G.hand.b.a); loot.toss(p, [0, 1.2, 0]); } return; }
    if (o.keep) return;
    const p = handOf(G.hand.b.a), y = G.moto.yaw ?? 0; loot.toss([p[0], p[1] + .3, p[2]], [(G.moto.vel?.[0] ?? 0) * .35 - Math.cos(y) * 1.4, 2.6, (G.moto.vel?.[2] ?? 0) * .35 + Math.sin(y) * 1.4]);
    shout(s, G.hand, 'Choro', pick<Words>([W.moto_toma_0, W.moto_toma_1]));
  }, { goal: o.goal, patience: o.patience, bark: NERVES });
  if (r === 'dropped' && !o.keep) { s.drive(G.moto, { flee: s.me, style: 'race' }); s.g.later.push(G.moto); s.cars.delete('choros'); }
  if (r === 'down') { slink(s, G.driver); slink(s, G.hand, W.moto_pierna); }
  return r;
}
/** text to the player who stands in their way */
const ALERT = () => T('¡Vienen hacia ti! Jálalo de la moto', 'They are coming your way! Pull him off the bike');

async function witness(s: Scr, k: Site, o: { armed?: boolean } = {}): Promise<'back' | 'lost' | 'kept'> {
  const g = s.g, kind = Math.random() < .55 ? 'phone' : 'purse', loot = new Loot(s, kind, pick(['black', 'red', 'tan']));
  const b = neighbour(s, 'victima', k.stand, k.yaw + .95, kind === 'purse' ? { sex: 'f' } : {}); quietStreet(s, k); loot.hold(b.a, 'r');
  const text = `${b.a.sex}_cell_phone_textmessage`; b.a.play(kind === 'phone' ? { clip: text, upper: true, loop: true, fade: .2 } : { clip: 'hold_bag_idle', upper: true, loop: true, fade: .2 });
  if (!o.armed) { // wait until the player can see it happen
    let t = 0; const seen = await s.f.poll<string>(dt => { t += dt; const d = d2(b.pos, s.pos); return !b.alive || b.a.ragdoll || t > 75 || d > 95 ? 'no' : d < 13 || d < 40 && g.inView(b.pos, 45) ? 'yes' : null; }, 'audience'); if (seen === 'no') throw new Quit('nobody watched');
  }
  const G = await gang(s, k); let t = 0; const rail = G.rail; rail.want = rail.speed = 0;
  if (!await s.f.poll<any>(dt => (t += dt) > 28 ? { no: 1 } : lineFree(s, rail, G.moto, rail.path.len) ? { ok: 1 } : null, 'line free').then(x => x.ok)) throw new Quit('street busy');
  rail.speed = 9;
  const how = await snatch(s, G, { loot, prey: b, after: x => { if (x !== 'taken') return; shout(s, b, b.a.name ?? '', own(b, kind === 'phone' ? CRY : CRY.slice(1)), 'scream'); g.setGoal(d2(s.pos, rail.path.at(rail.path.len)) < 40 ? ALERT() : T('¡Persíguelos!', 'After them!')); s.ctx.police?.crime('theft', k.stand, 2, G.hand.b.a); s.ctx.peds?.panic?.(k.stand, 7, G.moto); s.side('run', async q => { await q.wait(.8); b.a.stop?.(undefined, .3); face(b, 'angry'); void b.goTo(ahead(k.stand, k.yaw, 9), { speed: 4 }).then(() => { b.a.play({ clip: 'point', upper: true, fade: .2 }); }); }); } });
  if (how === 'spoiled') { await say(s, b, b.a.name ?? '', W.moto_salvo); reward(s, 0, 2, T('Buen ojo', 'Good eye')); return 'back'; }
  if (how === 'pulled') { slink(s, G.driver, W.moto_corre); slink(s, G.hand); }
  else { s.music('chase', .7); const r = await hunt(s, G, loot, { goal: T(`Persigue a la moto y recupera ${kind === 'phone' ? 'el celular' : 'la cartera'}`, `Chase the bike and get the ${kind} back`), patience: 130 }); if (r === 'lost') { g.hud.toast(T('Se te fueron por la siguiente cuadra.', 'They got away round the next block.'), { icon: 'phone' }); return 'lost'; } }
  const r = await recover(s, loot, b);
  if (r !== 'back') { if (r === 'kept') { g.addRep(s.pos, -3, 'vecino'); g.hud.toast(T('Te quedaste con algo que no era tuyo. En el barrio ya se comenta.', 'You kept something that was not yours. The barrio is already talking.'), { kind: 'bad' }); } return 'kept'; }
  await close(s, b, own(b, [W.moto_gracias_0, W.moto_gracias_1]));
  reward(s, 25 + Math.round(Math.random() * 4) * 5, 6, T('Propina por un rescate', 'Tip for a rescue')); return 'back';
}
/** the player at the kerb with money in the pocket is a customer too */
async function onMe(s: Scr, k: Site): Promise<void> {
  const g = s.g, G = await gang(s, k), loot = new Loot(s, 'wallet'); quietStreet(s, k); if (!lineFree(s, G.rail, G.moto, G.rail.path.len)) throw new Quit('street busy');
  s.side('cue', async q => { await q.until(() => G.at - G.rail.s < 27, 'cue'); shout(q, null, T('Una señora', 'A woman').es, W.moto_aviso); s.sfx('whistle_call', ahead(k.stand, k.yaw, 8), { gain: .8 }); });
  let toll: ReturnType<typeof robbed> | null = null;
  const how = await snatch(s, G, { loot, prey: null, onMe: true, dodge: true, after: x => { if (x === 'taken') { toll = robbed(s); g.setGoal(T('¡Te arrancharon la billetera! Alcánzalos', 'They snatched your wallet! Catch them')); s.ctx.police?.crime('theft', s.pos, 2, G.hand.b.a); } else shout(s, G.hand, 'Choro', W.moto_nada); } });
  if (how === 'dodged' || how === 'spoiled') { reward(s, 0, 1, T('Buenos reflejos', 'Good reflexes')); g.hud.toast(T('Se fueron con las manos vacías.', 'They left empty-handed.'), { kind: 'good' }); G.rail.stop(); s.drive(G.moto, { flee: s.me, style: 'race' }); await s.wait(2); return; }
  const bill = toll as ReturnType<typeof robbed> | null; s.music('chase', .7);
  const r = how === 'pulled' ? 'down' : await hunt(s, G, loot, { goal: T('Recupera tu billetera', 'Get your wallet back'), patience: 130 });
  if (r === 'lost' || await recover(s, loot, null, { mine: true }) !== 'back') { const n = bill?.gone() ?? 0; g.hud.toast(T(`Perdiste ${soles(n)}. En la próxima, lejos de la pista.`, `You lost ${soles(n)}. Next time, stay away from the kerb.`), { kind: 'bad' }); return; }
  bill?.back(); reward(s, 0, 3, T('Recuperaste lo tuyo', 'You got it back')); g.hud.toast(T('Billetera completa. Hasta el carné está.', 'Wallet intact. Even the ID is there.'), { kind: 'good' });
}
/** the place beside the player, when they stand close enough to the road */
export function mySite(s: { g: Scr['g']; pos: V3Like }): Site | null {
  const k = findSite(s.g, s.pos, { max: 9, before: 44, after: 27, free: 8 }); if (!k) return null; const n: any = s.g.ctx.nav, q = n.graph.project(k.lane, s.pos[0], s.pos[2]);
  if (q.s < 44 || q.s > n.graph.len[k.lane] - 27) return null; const y = n.pose(k.lane, q.s, 0), kerb = kerbAt(s.g, y.pos, y.yaw, k.width), side = q.lat - kerb; if (side < -.2 || side > 1.25) return null;
  const me: Site = { ...k, s: q.s, kerb, yaw: y.yaw, stand: [s.pos[0], s.pos[1], s.pos[2]] }; me.berth = off(s.g, me, 0, -1.12); return awayFromSchools(s.g, me.stand) ? me : null;
}
export async function arrebato(s: Scr) {
  await incident(s, async q => {
    const me = onFoot(q) && q.speed < 2.2 && q.g.money >= 20 && Math.random() < .4 ? mySite(q) : null;
    if (me && !q.g.inView(pass(q.g, me, 42, 25).path.at(0), 60)) return onMe(q, me);
    const k = findSite(q.g, q.pos, { min: 15, max: 62, hidden: true, ride: 42, ahead: q.pos }) ; if (!k) throw new Quit('no kerb');
    if (await witness(q, k) === 'back') count(q, 'moto');
  });
}
/** the same scene on request, everybody already in place */
export async function motoOn(s: Scr, k: Site) { const r = await witness(s, k, { armed: true }); if (r === 'back') count(s, 'moto'); return r === 'back'; }
/** the player is robbed on request (tests, film) */
export const motoOnMe = (s: Scr) => { const k = mySite(s); if (!k) throw new Quit('not at the kerb'); return onMe(s, k); };
