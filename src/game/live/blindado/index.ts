// "Tumi Cuatro": an armoured truck, a coast road at night and three ways home.
import type { ActDef, Spot } from '../../acts';
import type { Game } from '../../game';
import type { Scr } from '../../script';
import { T } from '../../util';
import type { BarrioModule } from '../barrio';
import { counting, dinner, pay } from './finale';
import { getaway } from './getaway';
import { learn } from './lines';
import { opening } from './opening';
import { pursuit } from './pursuit';
import { rescue } from './rescue';
import { coast } from './road';
import { attempt, Heist, type Saved } from './set';
import { parkTaxi, stop } from './stop';

export const ID = 'blindado';
const title = T('Tumi Cuatro', 'Tumi Four');
const saved = (g: Game): Saved => g.acts?.data?.blindado ?? {};

/** The seaward pavement of the lay-by, and the start of the coast road. */
function spots(g: Game): Spot[] {
  const C = coast(g), L: Spot[] = [];
  for (const [id, x, z, r] of [['playa', -812, 868, 0], ['norte', -2057, -356, 1.6]] as const) {
    const s = C.find([x, 0, z]).s, o = C.ground(g, s, id === 'playa' ? C.width(s) + 3 : C.width(s) + r);
    L.push({ id, pos: o.p, yaw: o.yaw });
  }
  return L;
}

async function run(s: Scr) {
  const { g } = s, old = saved(g).at;
  let from = old && old !== 'chase' ? await s.choice(T('El blindado se quedó a medias.', 'You left the armoured truck half done.'), [
    T('Seguir desde ahí', 'Pick it up from there'), T('Empezar de nuevo', 'Start again'),
  ], { who: 'maca', label: 'seguir', timeout: 20, fallback: 0 }) === 0 ? old : 'chase' : 'chase';
  const S = new Heist(s);
  S.shield = saved(g).armour ?? 1;
  await s.black(true, .5);
  s.hour(22.5);
  S.weather();
  S.hush();
  S.meter();
  S.close();
  S.shelter();
  const start = S.C.ground(g, from === 'chase' ? S.A : S.STOP - 60, 1.2);
  S.cab = await s.cab({ pos: start.p, yaw: start.yaw }, false);
  s.f.defer(() => (S.cab as any).repair?.(1));

  if (from === 'chase') {
    await opening(S);
    await attempt(S, 'chase', title, (k, miss, n) => pursuit(S, k, miss, n === 0));
    S.saved.armour = S.shield;
    from = 'stop';
  } else await parkTaxi(S);
  if (from === 'stop') from = await stop(S);
  if (from === 'rescue') await pay(S, await dinner(S, await attempt(S, 'rescue', title, (k, miss, n) => rescue(S, k, miss, n === 0))));
  else await pay(S, await counting(S, await attempt(S, 'getaway', title, (k, miss, n) => getaway(S, k, miss, n === 0))));
  // Back in the taxi or beside it, the road opens again behind black.
  S.wipe();
  await s.black(false, .8);
}

const act: ActDef = {
  id: ID, kind: 'errand', icon: 'target', title,
  desc: T('Diez y media, garúa y un blindado con mala compañía. Persecución por la Costa Verde, una decisión y tres finales.', 'Half past ten, drizzle, and an armoured truck in bad company. A chase along the Costa Verde, one decision and three endings.'),
  label: T('Seguir al blindado', 'Follow the armoured truck'), who: 'maca', mark: true, r: 2.4,
  spots, run,
  done: g => saved(g).ends?.length ?? 0, total: 3,
};

export const blindado: BarrioModule = { activities: () => { learn(); return [act]; } };
