// "Ojo en el barrio": the neighbourhood watch sends the player to any of the three incidents, as often as they like.
import type { ActDef, Spot } from '../../acts';
import { LAYER } from '../../../core/types';
import { award } from '../../acts/common';
import { LOOKS } from '../../cast';
import type { Game } from '../../game';
import { Fail, standingMark, type Scr } from '../../script';
import { T, d2, yawTo } from '../../util';
import { Quit, clearFor, count, onFoot, say } from './crew';
import { W } from './lines';
import { findSite, occupied, off, type Site, type SiteOpt } from './site';
import { motoOn } from './moto';
import { lunaScene } from './luna';
import { llantaScene } from './llanta';

export const ID = 'ronda';
LOOKS.dona_charo ??= { model: 'f_adult_14', sex: 'f', age: 'adult', seed: 9270, palette: { upper: 'coral', lower: 'navy', scale: .92 }, idle: 'f_idle_neutral_05' };
export const SPOTS: Spot[] = [
  { id: 'galvez', pos: [-710.9, NaN, -8.16], yaw: 1.567, mark: true }, { id: 'sanmartin', pos: [146.12, NaN, 597.25], yaw: 1.189, mark: true },
];
const WHAT = ['moto', 'luna', 'llanta'] as const, ROOM: SiteOpt[] = [{ before: 42, after: 25, free: 9, ride: 42 }, { before: 22, after: 18, free: 8 }, { before: 24, after: 24, free: 11 }];
const seen = (g: Game) => WHAT.filter(w => g.acts.data.theft?.[w] > 0).length;
/** A clear piece of pavement with an unobstructed view of the scene (and room at the kerb for the bike pass). */
function vantage(g: Game, k: Site, i: number) {
  const c = g.ctx, fs = i === 0 ? [12, 10, 14, 8] : [-10, -8, -12, 9], rs = i === 0 ? [.55, .75, 1.0] : [.75, 1.0, .55, 1.3];
  const sees = (p: number[]) => {
    const ph: any = c.physics; if (!ph?.raycast) return true;
    const dx = k.stand[0] - p[0], dy = (k.stand[1] + 1.3) - (p[1] + 1.45), dz = k.stand[2] - p[2], L = Math.hypot(dx, dy, dz);
    if (L < 2) return true;
    return !ph.raycast([p[0], p[1] + 1.45, p[2]], [dx / L, dy / L, dz / L], L - 1.2, LAYER.world);
  };
  let best = off(g, k, i === 0 ? 12 : -10, i === 0 ? .65 : .9);
  for (const f of fs) for (const r of rs) {
    const p = off(g, k, f, r);
    if (c.buildings?.at?.(p[0], p[2])) continue;
    const m = standingMark(c, p);
    if (d2(m, p) > .25) continue;
    if (i === 0 && occupied(g, off(g, k, f, -.8), 1.0)) continue;
    if (sees(p)) return p;
    best = p;
  }
  return best;
}
async function run(s: Scr, at: Spot) {
  const g = s.g; if (!onFoot(s)) throw new Fail(T('Acércate a pie.', 'Come on foot.')); const host = s.npc('charo', 'dona_charo', at.pos, at.yaw + Math.PI, { name: 'Doña Charo' }); host.a.name = 'Doña Charo'; void host.turnTo(s.pos);
  await say(s, host, 'Doña Charo', W.ronda_hola);
  const i = await s.choice(T('¿Qué aviso atiendes?', 'Which alert do you take?'), [T('Una moto que arrancha celulares', 'A bike that snatches phones'), T('Un tipo que rompe lunas', 'A man who smashes car windows'), T('Dos que desmontan llantas', 'Two who strip wheels'), T('Mejor en otro momento', 'Some other time')], { who: 'Doña Charo', label: 'ronda.what', timeout: 25, fallback: 3 });
  if (i > 2) { await say(s, host, 'Doña Charo', W.ronda_apura); return; }
  const NONE = T('Falsa alarma. Vuelve en un rato.', 'False alarm. Come back in a while.'); const k = await clearFor(s, () => findSite(g, [at.pos[0], 0, at.pos[2]], { min: 24, max: 95, ...ROOM[i] }) ?? findSite(g, [at.pos[0], 0, at.pos[2]], { max: 190, ...ROOM[i] }), 200); if (!k) throw new Fail(NONE);
  await s.black(true, .4); await s.place(vantage(g, k, i), 0, { fade: false }); const y = yawTo(s.pos, k.stand); (s.ctx.player as any).warp?.(s.pos, y); if (s.ctx.camera) s.ctx.camera.yaw = y; s.ctx.camera?.snap?.();
  g.setGoal(i === 0 ? T('Vigila la calle. Si pasan junto a ti, jálalo', 'Watch the street. If they pass you, pull him off') : i === 1 ? T('Ojo con el tipo de la gorra', 'Watch the man with the cap') : T('Dos encapuchados junto a un carro. Acércate', 'Two masked men by a car. Get closer'));
  s.g.after(1.1, () => { if (s.f.alive) void g.hud.fade(s.f, 0, .7).catch(() => { }); });
  const r = await (i === 0 ? motoOn(s, k) : i === 1 ? lunaScene(s, k) : llantaScene(s, k)).catch(e => { throw e instanceof Quit ? new Fail(NONE) : e; }), ok = r === true || r === 'back' || r === 'saved';
  if (!ok) throw new Fail(T('Esta vez se fueron. El barrio sigue mirando.', 'They got away this time. The barrio keeps watching.'));
  if (i) count(s, WHAT[i]); s.sting('passed'); award(g, ID, seen(g), [15, 25, 60], T('Junta de vecinos', 'Neighbourhood watch')); g.hud.toast(T('Aviso atendido. El chat de vecinos está que explota.', 'Alert dealt with. The neighbours\' chat is going wild.'), { kind: 'good', icon: 'people' }); await s.wait(1); void d2;
}
const resolved = new WeakMap<Game, Spot[]>();
/** Snap each watch host spot onto the live city's clear sidewalk kerb (both dev and public surveys). */
function clearProp(g: Game, p: ArrayLike<number>): boolean {
  try {
    const props = (g.ctx.world as any)?.propsNear?.(p, 1.5) ?? [];
    for (const pr of props) {
      if (!pr?.pos) continue;
      if (pr.tree && d2(pr.pos, p) < 1.35) return false;
      const k = String(pr.kind ?? pr.model ?? pr.id ?? '');
      if (/tree|hedge|bush|shrub|planter|fence|gate|barrier|bollard|pole/i.test(k) && d2(pr.pos, p) < 1.2) return false;
    }
  } catch { /* ignore */ }
  return true;
}
function resolveSpots(g: Game): Spot[] {
  const cached = resolved.get(g);
  if (cached) return cached;
  const out = SPOTS.map(s => {
    const k = findSite(g, [s.pos[0], 0, s.pos[2]], { max: 28, before: 12, after: 12, free: 4 });
    if (!k) return s;
    let best = k.stand;
    for (const df of [0, 2.2, -2.2, 4.0, -4.0]) {
      const p = df ? off(g, k, df, .52) : k.stand;
      if (g.ctx.buildings?.at?.(p[0], p[2])) continue;
      const m = standingMark(g.ctx, p);
      if (d2(m, p) > .25) continue;
      if (clearProp(g, m)) { best = [m[0], m[1], m[2]]; break; }
    }
    return { ...s, pos: best, yaw: k.yaw };
  });
  resolved.set(g, out);
  return out;
}
export const ronda: ActDef = {
  id: ID, kind: 'errand', icon: 'people', r: 2.2, mark: true, title: T('Ojo en el barrio', 'Eyes on the barrio'), label: T('Hablar con Doña Charo', 'Talk to Doña Charo'),
  desc: T('Arranchones, lunas rotas y llantas que caminan solas. Atiende los avisos de la junta vecinal.', 'Snatched phones, smashed windows and wheels that walk off on their own. Answer the alerts of the neighbourhood watch.'),
  host: { id: 'dona_charo', clip: 'f_cell_phone_textmessage' }, spots: resolveSpots, run, total: 3, done: seen,
};
