// "La Garza Dorada": José's gaming hall. An invented place; it only exists while somebody is inside.
//
//   const { openGarza } = await import('../casino');
//   const room = await openGarza(scr, { pos, yaw });      // street side of the entrance, yaw points out of the building
//   await room.enter(); … room.at(9, 0) … await room.leave(); room.close();
//
// warmGarza(scr.g) while the player is still on the way works the light out in small bites (3 ms a frame) and fetches models and textures; the door
// then opens in a fraction of the time. Without it, or when it is not finished, openGarza does the rest itself.
//
// The hall floats far above its entrance, closed on all sides, with its own floor, walls, lamps and collision. The city below stays loaded, so
// stepping out is immediate. Nothing here is fetched or built before openGarza is called, and close() takes all of it away again.
import type { V3Like } from '../../../core/types';
import { LAYER, PS } from '../../../core/types';
import { floorIndex } from '../../../world/stream/floor';
import type { Game } from '../../game';
import type { P3 } from '../../types';
import { ahead } from '../../util';
import { box, sheet } from '../../dressing';
import { hall, materials } from './build';
import { LIVE, Solids, UP, bake, lux, share, type Block, type V } from './mesh';
import { CAGE, HALL, LAMPS, MACHINES, OPEN, PLINTH, ROULETTE, SHADE, SMALL_THINGS, RISE, SOLID, TREAD, at, bounce, levelAt, treadAt } from './plan';
import { machines } from './machines';
import * as paint from './paint';

export { HALL, CARDS, MACHINES, ROULETTE, BAR, CAGE } from './plan';
export { NAME } from './paint';
export interface Door { pos: V3Like; yaw: number }
export interface Garza {
  /** hall measures (metres into the hall, to the right, height) → world. Without a height: on the floor, the steps or the gallery there */
  at(f: number, r: number, h?: number): P3;
  /** like at(), but on the tread of the stairs nearest to `f`, where somebody looking down the hall has both feet on it */ onStep(f: number, r?: number): P3;
  /** direction into the hall */ yaw: number;
  /** height of the floor, the stairs or the gallery under a point */ floor(p: V3Like): number;
  inside(p: V3Like): boolean;
  /** the player goes in / back to the street. Black the picture first */ enter(): Promise<void>; leave(): Promise<void>;
  /** the sign over the door in the street */ sign(on: boolean): void;
  /** for checks and pictures */ stats: { corners: number; faces: number; ms: number; pieces: number; took: Record<string, number> };
  close(): void; readonly closed: boolean;
}
interface Owner { g: Game; f?: { alive?: boolean; defer(fn: () => void): any } }
/** how far above its door the hall hangs: above roofs, wires and kites, below the clouds */
const LIFT = 240;
/** lets the page take a breath without the minimum wait of a timer */
const breathe = () => new Promise<void>(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
const frame = () => new Promise<void>(r => { let done = false; const go = () => { if (!done) { done = true; clearTimeout(t); r(); } }, t = setTimeout(go, 60); requestAnimationFrame(go); });
/** stops: how much darker than the meter wants the picture is developed in here. The hall is dim on purpose; without this the camera would open up and make it a bright lobby again */
const DIM = -1.15;
type Baked = { mesh: Awaited<ReturnType<typeof bake>>[]; pieces: number };
interface Work { /** somebody waits at the door */ hurry: boolean; done: Promise<Baked> }
const works = new WeakMap<object, Work>();
/** solids and their light do not depend on the door: worked out once and kept until the hall that took them closes */
function work(g: Game): Work {
  const sc: any = g.ctx.gfx.scene, old = works.get(sc); if (old) return old; const w = { hurry: false } as Work;
  w.done = (async () => {
    // behind a black picture nobody sees a slow frame; on the way there the game goes first
    const slice = () => g.hud?.black ? 90 : w.hurry ? 14 : 3, rest = () => w.hurry || g.hud?.black ? breathe() : frame(); let t = performance.now();
    const m = materials(g), S = new Solids(); for (const _ of hall(S, m)) if (performance.now() - t > slice()) { await rest(); t = performance.now(); }
    // what throws a shadow, and the flat dressing that does not: two meshes, so the lamps' shadow maps only draw the first
    const mood = { lamps: LAMPS, blocks: SHADE, bounce }, mesh: Baked['mesh'] = []; for (const L of [S.list.filter(q => !S.still.has(q)), S.list.filter(q => S.still.has(q))]) mesh.push(await bake(L, mood, rest, undefined, slice));
    return { mesh, pieces: S.list.length };
  })(); works.set(sc, w); w.done.catch(() => works.delete(sc)); return w;
}
const THINGS = ['roulette_table', 'plant_pot_d'];
const readied = new WeakSet<object>();
/** is everything there, so that openGarza takes a moment only? Without a picture there is nothing to wait for */
export const garzaReady = (g: Game): boolean => { const sc: any = g.ctx.gfx?.scene; return !sc || readied.has(sc); };
/** everything that can be done before the player is at the door; safe to call more than once and without a picture. `soon`: somebody is at the door already, work in bigger bites */
export async function warmGarza(g: Game, soon = false): Promise<void> {
  const sc: any = g.ctx.gfx?.scene; if (!sc) return; const box: any = g.props, w = work(g); if (soon) w.hurry = true;
  await Promise.all([w.done, machines(g), ...THINGS.map(id => box.handle?.(id))].map(p => Promise.resolve(p).catch(e => console.warn('[garza] ahead', e))));
  if (works.get(sc) === w) readied.add(sc);
}
const nap = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

/** the sign of the hall over its side door */
export function streetSign(g: Game, door: Door): { remove(): void } {
  const sc: any = g.ctx.gfx.scene, m = materials(g), S = new Solids(), y = door.yaw, w = 1.2, h = .45, p = ahead(door.pos as any, y, .09, 0, 2.95);
  S.slab([w, h, .07], [0, 0, 0], m.green, .02); for (const s of [-1, 1]) { S.slab([w + .035, .03, .1], [0, s * h, .01], m.gold, .012); S.slab([.03, h + .03, .1], [s * w, 0, .01], m.gold, .012); } for (let i = 0; i < 17; i++) for (const s of [-1, 1]) S.ball([-w + i * w / 8, s * h, .12], .017, m.bulb, 6);
  const q = [0, Math.sin(y / 2), 0, Math.cos(y / 2)], chunk = sc.addChunk(S.list, p, { shadow: true, quat: q, maxDist: 160, fadeIn: false }), pic = sheet(g, ahead(p, y, .078, 0, 0), y, w * 2 - .05, h * 2 - .05, paint.outside, { kind: 'lit', res: 300, dist: 70 });
  const lamp = g.ctx.gfx.lights.add({ pos: ahead(p, y, .8, 0, .1), color: [30, 21, 10], range: 6, radius: .3, night: true, importance: 1.5 }, true); let on = true;
  return { remove() { if (!on) return; on = false; sc.removeChunk(chunk); pic.remove(); (g.ctx.gfx.lights as any).remove(lamp); } };
}

export async function openGarza(own: Owner, door: Door): Promise<Garza> {
  const g = own.g, c = g.ctx, gfx: any = c.gfx, sc: any = gfx?.scene, W: any = c.world, P: any = c.physics, t0 = performance.now(), took: Record<string, number> = {}, mark = (k: string) => { took[k] = Math.round(performance.now() - t0); };
  const O: P3 = [Math.round(door.pos[0]), Math.round((W?.groundY?.(door.pos[0], door.pos[2]) ?? door.pos[1]) + LIFT), Math.round(door.pos[2])], undo: (() => void)[] = []; let closed = false, street: { remove(): void } | null = null;
  const close = () => { if (closed) return; closed = true; if (inside(g.pos)) { const q = ahead(door.pos as any, door.yaw, .9); const to = [q[0], door.pos[1], q[2]] as P3, P: any = c.player; if (P?.warp) P.warp(to, door.yaw); else void g.teleport(to, door.yaw); } street?.remove(); street = null; for (const f of undo.reverse()) try { f(); } catch (e) { console.warn('[garza]', e); } undo.length = 0; };
  const loc = (p: V3Like): V => [p[2] - O[2], -(p[0] - O[0]), p[1] - O[1]];
  const inside = (p: V3Like) => { const [f, r, h] = loc(p); return f > -.5 && f < HALL.deep + .5 && Math.abs(r) < HALL.half + .5 && h > -.6 && h < HALL.high + .5; };
  const world = (f: number, r: number, h: number): P3 => { const q = at(f, r, h); return [O[0] + q[0], O[1] + q[1], O[2] + q[2]]; };
  const floor = (p: V3Like) => { const [f, r, h] = loc(p); return O[1] + levelAt(f, r, h); };
  own.f?.defer(close);

  // ---- floors and collision first: whoever is put into the hall must stand
  { const pos: number[] = [], idx: number[] = [], sf: number[] = [], add = (m: { pos: Float32Array; idx: any }, s: number) => { const o = pos.length / 3; pos.push(...m.pos); for (const i of m.idx) idx.push(o + i); for (let i = 0; i < m.idx.length / 3; i++) sf.push(s); }, quad = (P: V[], s: number) => add({ pos: new Float32Array(P.flat()), idx: [0, 1, 2, 0, 2, 3] }, s);
    const { half, deep, gallery, edge, gap, foot } = HALL, ground: number[][] = [], flat = (f0: number, f1: number, r0: number, r1: number, h0: number, h1 = h0) => { const Q = [at(f1, r1, h1), at(f1, r0, h1), at(f0, r0, h0), at(f0, r1, h0)]; const u = Q[1].map((v, i) => v - Q[0][i]), w = Q[2].map((v, i) => v - Q[0][i]); if (u[2] * w[0] - u[0] * w[2] < 0) Q.reverse(); ground.push(Q.flat()); quad(Q, PS.carpet); };
    flat(-.2, deep + .2, -half - .2, half + .2, 0); flat(edge - .02, deep + .2, -half - .2, half + .2, gallery); for (let i = 0; i < HALL.steps - 1; i++) flat(foot + TREAD * i, foot + TREAD * (i + 1), -gap - .06, gap + .06, RISE * (i + 1));
    for (const b of [...SOLID, ...SMALL_THINGS] as Block[]) add(box(b[3], b[4], b[5], 0, [b[0], b[1] - b[4], b[2]]) as any, PS.wood);
    if (P?.addMesh) { const id = P.addMesh(new Float32Array(pos), new Uint32Array(idx), { origin: O, surface: Uint8Array.from(sf), user: { garza: true }, sync: true }); undo.push(() => P.remove(id)); }
    if (W?.floors) { const p = new Float32Array(ground.flat()), n = ground.length, ix = new Uint32Array(n * 6); for (let i = 0; i < n; i++) ix.set([0, 1, 2, 0, 2, 3].map(k => i * 4 + k), i * 6); const F = W.floors.add(floorIndex(p, ix, new Uint8Array(n * 2).fill(PS.carpet)), O, 'garza'); undo.push(() => W.floors.remove(F)); } }

  // ---- the light people and things take on, and the hall as a closed room for exposure, rain and mist
  const glow = (p: V3Like) => { const x = p[0] - O[0], y = p[1] - O[1], z = p[2] - O[2]; return share(lux(LAMPS, SHADE, x, y, z, null) * (1 - LIVE) + bounce(x, y, z, null)); };
  if (W) { const light = W.light, indoors = W.indoors; W.light = (p: V3Like) => inside(p) ? { day: 0, lamp: glow(p), sky: 0 } : light?.(p) ?? null; const E: any = c.env, own0 = E?.expBias ?? 0;
    // the world asks this for the lens in every frame: the right moment to hold the exposure down while the lens is in here, and to let go outside
    W.indoors = (p: V3Like) => { const yes = inside(p); if (E && p === (c as any).view?.pos) E.expBias = yes ? own0 + DIM : own0; return yes ? 1 : indoors?.(p) ?? 0; }; undo.push(() => { W.light = light; W.indoors = indoors; if (E) E.expBias = own0; }); }

  if (!sc) return api(); // no picture (tests on the processor): floors and walls are all there is

  // ---- solids with baked light: ready, half ready or not begun
  const w = work(g); w.hurry = true; const { mesh, pieces } = await w.done; if (closed) return api(); undo.push(() => { works.delete(sc); readied.delete(sc); }); mark('worked');
  for (const [i, q] of mesh.entries()) { const chunk = sc.addChunk([q], O, { shadow: !i, light: [0, 1, 1, 0], maxDist: 90, fadeIn: false, tag: 'garza' }); undo.push(() => sc.removeChunk(chunk)); }

  mark('light');

  // ---- lamps: each only reaches what is in the hall
  const room = { center: world(HALL.deep / 2, 0, HALL.high / 2), half: [HALL.half + .1, HALL.high / 2 + .1, HALL.deep / 2 + .1], yaw: 0 }, lamp = (p: V, color: V, range: number, o: any = {}) => { const h = gfx.lights.add({ pos: [O[0] + p[0], O[1] + p[1], O[2] + p[2]], color, range, box: room, importance: 2, ...o }); undo.push(() => gfx.lights.remove(h)); return h; };
  for (const l of LAMPS) if (!l.bakedOnly) lamp(l.p, l.c.map(v => v * l.cd * LIVE * (l.up === undefined ? 1 : UP)), l.range, { radius: l.radius, shadow: !!l.shadow, ...(l.cone ? { spot: true, dir: [0, -1, 0], inner: l.cone[0], outer: l.cone[1] } : {}) });
  // José's light: from high up on the left of whoever comes in, along the whole way he takes, from the upper stairs to the carpet where he speaks. It fades above his head, so the stairs behind him run into the dark
  { const a = at(1.5, -3, 6.6), b = at(8.6, -.4, 2), d = b.map((v, i) => v - a[i]), l = Math.hypot(...d); lamp(a, [9500, 6700, 4000], 14, { spot: true, dir: d.map(v => v / l), inner: .16, outer: .3, radius: .12 });
    // and a gold edge from behind on the other side, off the gallery, that lifts hair and shoulders from the dark red wall
    const u = at(13.3, 1.6, 6), w = at(8.9, -.5, 2.45), e = w.map((v, i) => v - u[i]), k = Math.hypot(...e); lamp(u, [1400, 840, 330], 9, { spot: true, dir: e.map(v => v / k), inner: .08, outer: .22, radius: .1, shadow: false }); }
  // the coloured breath of the machines, and the work light at the open one
  for (const [f, r, c0] of [[10.2, -3.3, [9, 3.5, 7]], [10.2, 3.3, [9, 3.5, 7]], [3.4, -5.7, [9, 4, 3]], [9.6, -5.8, [3, 4.5, 11]], [6.8, 5.7, [9, 4, 3]]] as [number, number, V][]) lamp(at(f, r, 1.5), c0, 3, { radius: .3, shadow: false, importance: 1 });
  lamp(at(OPEN.f - .1, OPEN.r + .55, 1.5), [15, 13.5, 11], 1.6, { radius: .06, shadow: false });

  // ---- things from the library: one model each, drawn as copies
  const put = (id: string, f: number, r: number, h: number, yaw: number, o: any = {}) => { const q = g.props.place(id, world(f, r, h), yaw, { own: true, solid: false, ...o }); undo.push(() => q.remove()); return q; };
  const all = [...ROULETTE.map(x => put('roulette_table', x.f, x.r, 0, x.r > 0 ? Math.PI / 2 : -Math.PI / 2)), ...[[15.35, 6.45], [15.35, -1.95], [15.35, 1.95], [.6, 2.6], [.6, -2.6]].map(([f, r]) => put('plant_pot_d', f, r, 0, f + r)), ...[-6.4, 6.4].map(r => put('plant_pot_d', 15.4, r, HALL.gallery, r))];

  try { const H = await machines(g); if (closed) return api(); MACHINES.forEach((x, k) => { const p = world(x.f, x.r, PLINTH), y = x.to > 0 ? -Math.PI / 2 : Math.PI / 2, n = sc.addInstance(H[(k * 7 + (k >> 2)) % H.length], { pos: p, quat: [0, Math.sin(y / 2), 0, Math.cos(y / 2)], light: [0, glow(world(x.f, x.r + x.to * .5, 1)), 1, 0] }); undo.push(() => sc.removeInstance(n)); }); } catch (e) { console.warn('[garza] machines', e); }

  mark('machines');

  // ---- painted signs
  const pic = (f: number, r: number, h: number, yaw: number, w: number, hh: number, p: any, res: number, kind = 'screen') => { const q = sheet(g, world(f, r, h), yaw, w, hh, p, { kind, res, dist: 60 }); undo.push(() => q.remove()); };
  pic(HALL.deep - .155, 0, 6.2, Math.PI, 7.2, .86, paint.dim(paint.inside, .4), 140);
  for (const [f0, f1, r, s] of [[.95, 6.04, -6.69, 1], [6.96, 12.06, -6.69, 1], [4.92, 8.66, 6.69, -1]]) pic((f0 + f1) / 2, r, 2.24, s > 0 ? -Math.PI / 2 : Math.PI / 2, f1 - f0 - .04, .46, paint.dim(paint.prize, .5), 170);
  pic((CAGE.f0 + CAGE.f1) / 2, CAGE.r + .05, 2.62, Math.PI / 2, 1.2, .3, paint.dim(paint.word('CAJA'), .4), 260); pic(HALL.deep - .105, -5, 2.54, Math.PI, .6, .2, paint.dim(paint.word('SALIDA', '#06351a', '#c9ffd8'), .5), 320);

  // ready when the things stand there and the floor carries (collision is built in slices)
  const carries = () => !P?.raycast || [[1, 0, 1], [10, 0, 5], [14.5, 3, 5]].every(([f, r, h]) => P.raycast(world(f, r, h), [0, -1, 0], 6, LAYER.world));
  // the felt of the library's roulette carries another invented house: this one's name lies over it
  for (const x of ROULETTE) { const y = x.r > 0 ? Math.PI / 2 : -Math.PI / 2, p = world(x.f, x.r, .8042), s = Math.sin(y), k = Math.cos(y), q = sheet(g, [p[0] + .412 * k + .405 * s, p[1], p[2] - .412 * s + .405 * k], y, .66, .082, paint.house, { kind: 'matte', res: 700, dist: 25, pitch: -Math.PI / 2 }); undo.push(() => q.remove()); }

  mark('signs'); for (let i = 0; i < 120 && !closed && (!carries() || !g.testing && all.some(q => !q.ready)); i++) await nap(i < 40 ? 16 : 50);
  mark('stands'); const stats = { corners: mesh.reduce((n, q) => n + q.pos.length / 3, 0), faces: mesh.reduce((n, q) => n + q.idx.length / 3, 0), ms: Math.round(performance.now() - t0), pieces, took };
  return api(stats);

  function api(st = { corners: 0, faces: 0, ms: 0, pieces: 0, took: {} }): Garza {
    return {
      at: (f, r, h) => world(f, r, h ?? levelAt(f, r)), onStep: (f, r = 0) => { const q = treadAt(f); return world(q, r, levelAt(q, r)); }, yaw: 0, floor, inside, stats: st, close, get closed() { return closed; },
      sign(on) { if (closed || !sc || on === !!street) return; if (on) street = streetSign(g, door); else { street!.remove(); street = null; } },
      async enter() { if (!closed) await g.teleport(world(2.2, 0, 0), 0); /* far enough from the door for the camera behind the player */ },
      async leave() { const q = ahead(door.pos as any, door.yaw, .9); await g.teleport([q[0], door.pos[1], q[2]], door.yaw); },
    };
  }
}
