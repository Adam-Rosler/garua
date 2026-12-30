// Shared pieces of «La deuda»: what the leads carry from one chapter to the next, the stage, the choice shot,
// and fights that end with somebody sitting on the kerb instead of somebody dead.
import type { Actor, V3Like } from '../../../core/types';
import type { Body } from '../../cast';
import type { Game } from '../../game';
import type { AskOption } from '../../hud';
import type { Scr } from '../../script';
import type { L, Who } from '../../types';
import { hold } from '../../story/stagecraft';
import { ahead, d2, floorAt, yawTo } from '../../util';
import { NAMES } from './people';
import { at } from './shore';

export type Cupo = 'puno' | 'plata' | 'labia';
export type Trato = 'firma' | 'limpio' | 'vuelo' | 'soplo';
export type Fin = 'firmado' | 'arrepentido' | 'limpio' | 'soplo';
export interface Memo { cupo?: Cupo; trato?: Trato; fin?: Fin }
export interface Book { maca: Memo; teo: Memo; /** endings seen */ fins: Fin[]; tratos: Trato[]; cupos: Cupo[] }

/** Lives in the savegame with the other activity data. */
export function book(g: Game): Book {
  // `activities()` runs while the agenda is still being built.
  const data = g.acts?.data;
  const b = data ? data.deuda ??= {} : {};
  b.maca ??= {}; b.teo ??= {}; b.fins ??= []; b.tratos ??= []; b.cupos ??= [];
  return b as Book;
}
export const memo = (g: Game): Memo => book(g)[(g.ctx.player?.who ?? 'maca') as Who];
export const note = <X>(list: X[], v: X) => { if (!list.includes(v)) list.push(v); };

/** The lead's own version of a block when there is one. */
export const ref = (s: Scr, id: string) => {
  const own = `deuda_${id}_${s.who}`;
  return s.g.dialog.has(own) ? own : 'deuda_' + id;
};
export const say = (s: Scr, id: string) => s.say(ref(s, id));

/** Keep children off the set. The scenes are staged away from schools; this covers whoever strolls by. */
export function adultsOnly(s: Scr, r = 70) {
  const sweep = () => {
    for (const a of [...(s.ctx.actors?.all ?? [])] as Actor[]) {
      if (a.age !== 'child' || a.removed || d2(a.pos, s.pos) > r) continue;
      (s.ctx.peds as any)?.remove?.(a);
    }
  };
  let t = 0;
  sweep();
  s.every(dt => { if ((t -= dt) <= 0) { t = 1; sweep(); } });
}
export const childNear = (g: Game, p: V3Like, r: number) =>
  [...(g.ctx.actors?.all ?? [])].some((a: any) => a.age === 'child' && !a.removed && d2(a.pos, p) < r);

/** The lead who is not being played stays where they were last seen, which can be the first mark of this very scene.
 * They have gone for a walk up the beach. */
function otherLead(s: Scr) {
  const L: any = (s.ctx.player as any)?.leads, who: Who = s.who === 'maca' ? 'teo' : 'maca', rec = L?.[who];
  if (!rec?.pos || d2(rec.pos, s.pos) > 130) return;
  const p = at(s, -100, -2), a: Actor | undefined = L.other;
  rec.pos = [...p];
  if (a && !a.removed && (a as any).lead === who) { for (let i = 0; i < 3; i++) (a.pos as number[])[i] = p[i]; s.ctx.ents.moved(a); }
}
/** Fade, clock, weather and everybody else out of the way. Leaves the screen black: the next scene opens it. */
export async function stage(s: Scr, o: { hour: number; weather: string; pos: V3Like; yaw: number; name?: string }) {
  s.vars.names = NAMES;
  const env = s.ctx.env, speed = env.timeScale;
  await s.black(true, .5);
  s.hour(o.hour);
  env.setWeather(o.weather, 1, 3);
  env.timeScale = 6;
  s.f.defer(() => { env.timeScale = speed; env.setWeather('auto'); });
  const police: any = s.ctx.police;
  police?.suspend?.(true);
  s.f.defer(() => police?.suspend?.(false));
  await s.place(o.pos, o.yaw, { fade: false });
  s.f.defer(s.g.hush(o.pos, 60));
  otherLead(s);
  adultsOnly(s);
}

/** Ask for a body model before its owner walks on. */
export function expect(s: Scr, model: string) {
  const cast: any = (s.ctx.actors as any)?.cast, a = cast?.by?.get(model);
  if (a) cast.need?.(a);
}
/** Bodies stream in. Nobody opens a scene, or a cut, as an empty chair: hold the black until they are all here. */
export async function present(s: Scr, ...cast: Body[]) {
  const by: Map<string, any> | undefined = (s.ctx.actors as any)?.cast?.by;
  if (!by) return;
  let t = 0;
  // 2 = loaded, 3 = failed: waiting would not help
  await s.f.poll(dt => (t += dt) > 12 || cast.every(b => { const a = by.get(b.a.model); return !a || a.state >= 2; }), 'cast');
}

/** Hold the frame that is up and let the player answer. */
export async function ask(s: Scr, q: L, options: AskOption[], o: { who: string; label: string }): Promise<number> {
  let n = 0;
  await s.scene(o.label, async t => { n = await t.choice(q, options, { who: NAMES[o.who] ?? '', label: o.label }); }, { skip: false });
  return n;
}
/** Lines shouted while the player is busy. Whatever comes next waits for `end()`: it lets the sentence that is
 * being said finish and drops the rest, so nobody is cut off and no two people of the story talk at once. */
export function aside(s: Scr, id: string, o: { when?: () => boolean; gap?: number } = {}): { end(): Promise<void> } {
  let over = false, talking = false;
  s.side('aside ' + id, async t => {
    if (o.when) await t.until(() => over || o.when!());
    for (const line of s.g.dialog.ids(ref(s, id))) {
      if (over) return;
      talking = true;
      try { await t.say(line); } finally { talking = false; }
      let rest = o.gap ?? .16;
      await t.until(() => over || (rest -= s.ctx.time.dt) <= 0);
    }
  });
  return { async end() { over = true; await s.until(() => !talking); } };
}
/** Dialogue with automatic framing. The faces decide the cuts. */
export async function talk(s: Scr, id: string, who: (Body | Actor)[], o: { side?: number; wide?: boolean; /** silence between lines */ gap?: number } = {}) {
  s.cine.cover(who.map(b => (b as Body).a ?? b as Actor), { wideFirst: o.wide ?? false, side: o.side });
  await s.say(ref(s, id), o.gap === undefined ? {} : { gap: o.gap });
}

/** Fists. At a quarter of their strength they sit down and stay down. */
export async function brawl(s: Scr, men: Body[], goal: L, o: { hp?: number; skill?: number } = {}) {
  const c: any = s.ctx.combat, out = new Set<Body>(), knelt = new Set<Body>();
  let over = false;
  const free = (b: Body) => { try { c?.release?.(b.a); } catch { } (b.a as any).brain = 'game'; };
  for (const b of men) {
    b.stop();
    b.a.hp = o.hp ?? 90;
    (b.a as any).surrendered = false;
    if (c?.makeFighter) c.makeFighter(b.a, { squad: s.id + ':riña', weapon: 'fists', faction: 'gang', hostileTo: ['player'], skill: o.skill ?? .35, nerve: 1 });
    else s.g.brawl.add(b, 'fists');
  }
  const yield_ = (b: Body) => {
    if (out.has(b)) return;
    out.add(b);
    (b.a as any).surrendered = true;
    free(b);
    b.a.faction = 'neutral';
    if (b.a.ragdoll) b.a.setRagdoll(false);
    b.a.hp = 60;
  };
  // somebody knocked flat gets up first, then sits back on his heels
  const settle = (b: Body) => { if (!knelt.has(b) && !b.a.ragdoll && !(b.a as any).gettingUp) { knelt.add(b); b.a.play({ clip: 'kneel', loop: true, fade: .35 }); } };
  s.every(() => {
    for (const b of men) if (!out.has(b) && ((b.a.hp ?? 100) <= 32 || (b.a as any).surrendered || !b.alive)) yield_(b);
    for (const b of out) settle(b);
    if (over || knelt.size === men.length) return false;
  });
  s.f.defer(() => { for (const b of men) if (!out.has(b)) { free(b); b.a.faction = 'neutral'; } });
  await s.beat(men.map(b => b.a), goal);
  over = true;
}

/** Off the set at once. Only behind a black screen or a cut: nobody may see it. */
export const gone = (s: Scr, ...keys: string[]) => {
  for (const k of keys) { const b = s.people.get(k); if (b) { s.people.delete(k); s.g.cast.drop(b); } }
};
/** On their knees where the scene wants them, whatever the fight did to them. */
export function beaten(b: Body, at: V3Like, to: V3Like) {
  if (b.a.ragdoll || (b.a as any).gettingUp) { const all: any = (b as any).g?.ctx?.actors; if (all?.revive) all.revive(b.a); else b.a.setRagdoll(false); }
  b.stop();
  b.a.stop(undefined, 0);
  b.put(at, yawTo(at, to));
  b.a.play({ clip: 'kneel', loop: true, fade: 0 });
}
/** A lamp of the set; `cd` in candela. */
export function lamp(s: Scr, pos: ArrayLike<number>, cd: number[], range: number): () => void {
  const lights: any = s.ctx.gfx?.lights;
  let h = lights?.add?.({ pos: [pos[0], pos[1], pos[2]], color: cd, range, radius: .04, importance: 2 }, true);
  const off = () => { if (h !== undefined) lights?.remove?.(h); h = undefined; };
  s.f.defer(off);
  return off;
}
export const inHand = (s: Scr, b: Body, model: any, o: Parameters<typeof hold>[3] = {}) => hold(s, b, model, o);
export const face = (b: Body, at: V3Like) => { b.a.yaw = yawTo(b.pos, at); b.put(b.pos, b.a.yaw); };
/** Within arm's reach of the lead, wherever the chase ended. Only on a cut. */
export function within(s: Scr, b: Body, d = 1.7) {
  if (d2(b.pos, s.pos) > d + .3) {
    const p = ahead(s.pos, yawTo(s.pos, b.pos), d);
    p[1] = floorAt(s.ctx, p[0], p[2], s.pos[1] + .6);
    b.put(p);
  }
  face(b, s.pos);
}
/** Money that has to be there: a story never lends. */
export const pay = (s: Scr, n: number, es: string, en: string) => s.g.addMoney(-n, { es, en });
export const flat = (p: V3Like, h: number) => [p[0], p[1] + h, p[2]];
