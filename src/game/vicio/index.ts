// Entry point registering all 4 Lima minigames (Sapo, Karaoke, Fulbito, Paleta Frontón) into Acts.
// Lazy-loads each game's 3D scene, simulation core, and HUD CSS on demand so desktop first load stays tiny.
import type { Game } from '../game';
import type { ActDef, Spot } from '../acts';
import type { Scr } from '../script';
import { LOOKS } from '../cast';
import { T, floorAt } from '../util';
import { MEDAL, medalOf } from '../acts/common';
import { VICIO_LIST, VICIO_VENUES, type VicioGameId } from './venues';

/** Register the 4 adult minigame hosts into LOOKS without editing cast.ts. */
export function registerVicioLooks() {
  for (const v of VICIO_LIST) {
    const h = v.host;
    if (!LOOKS[h.id]) {
      LOOKS[h.id] = {
        model: h.model,
        sex: h.sex,
        age: h.age,
        seed: h.seed,
        palette: h.palette,
        idle: h.idle,
      };
    }
  }
}

const SPOT_ID: Record<VicioGameId, string> = {
  sapo: 'figari',
  karaoke: 'san_ramon',
  fulbito: 'chino_vasquez_turf',
  fronton: 'chino_vasquez_fronton',
};

const HOST_AT: Record<VicioGameId, [number, number]> = {
  sapo: [0.35, 0.9],
  karaoke: [0.35, 0.9],
  fulbito: [1.6, 0.9],
  fronton: [1.5, 0.8],
};

const RADIUS: Record<VicioGameId, number> = {
  sapo: 2.3,
  karaoke: 2.3,
  fulbito: 2.5,
  fronton: 2.5,
};

async function runLazy(id: VicioGameId, s: Scr, at: Spot) {
  if (id === 'sapo') return (await import('./sapo.act')).runSapo(s, at);
  if (id === 'karaoke') return (await import('./karaoke.act')).runKaraoke(s, at);
  if (id === 'fulbito') return (await import('./fulbito.act')).runFulbito(s, at);
  return (await import('./fronton.act')).runFronton(s, at);
}

function bestOf(g: Game, id: VicioGameId) {
  const m = medalOf(g, id);
  if (id === 'sapo') {
    const b = g.acts.best[id];
    if (b === undefined) return undefined;
    return m ? T(`${MEDAL[m].es} · ${b} pts`, `${MEDAL[m].en} · ${b} pts`) : T(`${b} pts`, `${b} pts`);
  }
  if (id === 'karaoke') {
    const b = g.acts.best[id];
    if (b === undefined) return undefined;
    return m ? T(`${MEDAL[m].es} · ${b}%`, `${MEDAL[m].en} · ${b}%`) : T(`${b}%`, `${b}%`);
  }
  const st = g.acts.data.vicio?.[id];
  if (!st?.played) return undefined;
  return m
    ? T(`${MEDAL[m].es} · ${st.wins} ganadas`, `${MEDAL[m].en} · ${st.wins} won`)
    : T(`${st.wins} ganadas`, `${st.wins} won`);
}

function makeDef(id: VicioGameId): ActDef {
  const v = VICIO_VENUES[id];
  return {
    id: v.id,
    kind: v.kind,
    title: v.title,
    desc: v.desc,
    icon: v.icon,
    label: v.label,
    mark: true,
    r: RADIUS[id],
    total: 3,
    hours: v.hours,
    closed: v.closed,
    host: { id: v.host.id, at: HOST_AT[id], turn: Math.PI, clip: v.host.idle },
    spots: g => [{ id: SPOT_ID[id], pos: [v.pos[0], floorAt(g.ctx, v.pos[0], v.pos[2], 60), v.pos[2]], yaw: v.yaw, mark: true }],
    done: g => medalOf(g, v.id),
    best: g => bestOf(g, v.id),
    run: (s, at) => runLazy(id, s, at),
  };
}

export function vicioActs(_g: Game): ActDef[] {
  registerVicioLooks();
  return [makeDef('sapo'), makeDef('karaoke'), makeDef('fulbito'), makeDef('fronton')];
}
