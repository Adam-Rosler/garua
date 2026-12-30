// Activity catalogue, sub-filters, hours, and distance helpers shared by the map, phone app, and proximity hints.
import type { Game } from '../game';
import type { ActivityInfo, L, P3 } from '../types';
import type { ActDef } from '../acts';
import { T, d2 } from '../util';

export type ActFilter = 'all' | 'games' | 'sports' | 'tours' | 'work';

export const ACT_FILTERS: { id: ActFilter; es: string; en: string; icon: string }[] = [
  { id: 'all', es: 'Todo', en: 'All', icon: 'games' },
  { id: 'games', es: 'Juegos', en: 'Games', icon: 'chess' },
  { id: 'sports', es: 'Deportes', en: 'Sports', icon: 'football' },
  { id: 'tours', es: 'Tours y música', en: 'Tours & music', icon: 'paraglider' },
  { id: 'work', es: 'Chambas', en: 'Jobs', icon: 'taxi' },
];

export interface CatalogEntry {
  id: string;
  kind: ActivityInfo['kind'];
  group: Exclude<ActFilter, 'all'>;
  title: L;
  desc: L;
  icon: string;
  pos: P3;
  spots: P3[];
  dist: number;
  unlocked: boolean;
  openNow: boolean;
  hours?: [number, number];
  best?: L;
  done: number;
  total: number;
  playable: boolean;
}

const SPORTS = new Set<string>(['football', 'gym', 'surf', 'race', 'glider']);
const TOURS = new Set<string>(['tour', 'photos', 'kites', 'cats']);
const WORK = new Set<string>(['taxi', 'bus', 'delivery', 'emoliente']);

export function actGroup(id: string, kind: string): Exclude<ActFilter, 'all'> {
  if (id === 'pena' || id === 'tributo_rock' || id === 'tour') return 'tours';
  if (id === 'sapo' || id === 'karaoke' || id === 'fulbito' || id === 'fronton' || id === 'kennedy' || kind === 'chess' || kind === 'fishing') return 'games';
  if (SPORTS.has(kind)) return 'sports';
  if (TOURS.has(kind)) return 'tours';
  if (WORK.has(kind)) return 'work';
  return 'games';
}

export function formatHours(g: Game, h?: [number, number]): L | undefined {
  if (!h) return undefined;
  const a = g.clock.hhmm(h[0]), b = g.clock.hhmm(h[1]);
  return T(`${a}–${b}`, `${a}–${b}`);
}

export function isOpenNow(g: Game, h?: [number, number]): boolean {
  return !h || g.clock.within(h[0], h[1]);
}

function fromDef(g: Game, d: ActDef): CatalogEntry | null {
  const S = g.acts.places(d);
  if (!S.length) return null;
  const near = g.acts.nearest(d) ?? S[0];
  return {
    id: d.id,
    kind: d.kind,
    group: actGroup(d.id, d.kind),
    title: d.title,
    desc: d.desc,
    icon: d.icon,
    pos: near.pos,
    spots: S.map(s => s.pos),
    dist: d2(near.pos, g.pos),
    unlocked: g.acts.open(d),
    openNow: isOpenNow(g, d.hours),
    hours: d.hours,
    best: d.best?.(g),
    done: Math.min(d.total, d.done(g)),
    total: d.total,
    playable: true,
  };
}

/** Full directory of all activities (minigames, sports, tours, music, jobs) sorted nearest-first. */
export function listActivities(g: Game, filter: ActFilter = 'all'): CatalogEntry[] {
  const out: CatalogEntry[] = [];
  const seen = new Set<string>();
  for (const d of g.acts.defs) {
    const e = fromDef(g, d);
    if (!e || !e.unlocked) continue;
    seen.add(e.id);
    if (filter === 'all' || e.group === filter) out.push(e);
  }
  for (const a of g.acts.info()) {
    if (seen.has(a.id) || !a.unlocked || !a.pos) continue;
    const grp = actGroup(a.id, a.kind);
    if (filter !== 'all' && grp !== filter) continue;
    out.push({
      id: a.id,
      kind: a.kind,
      group: grp,
      title: a.title,
      desc: a.desc,
      icon: a.icon || a.kind,
      pos: a.pos,
      spots: [a.pos],
      dist: d2(a.pos, g.pos),
      unlocked: a.unlocked,
      openNow: true,
      best: a.best,
      done: a.done,
      total: a.total,
      playable: !!g.acts.def(a.id),
    });
  }
  return out.sort((a, b) => a.dist - b.dist);
}
