// Who lives here, told by things: after a room of a flat is furnished (homes.ts, fhome.ts) this
// second pass adds the tools of one occupation or pastime to it. It never changes what stands
// already: own random numbers, only free floor and free wall, doors stay connected (Fit.walk).
// The household style and the pastime are drawn independently of each other.
import type { Ways } from './ways'; import type { Fit, Ob, Cand } from './place';
import type { Layout, Unit } from './types';
import type { Tint, V3 } from './mesh';
import type { Piece } from './pieces';
import * as P from './pieces';
import { FN, linen } from './pieces';
import * as C from './crafts';
import { houseOf, type House } from './homes';
import { hangArt, lampOn } from './fhome';
import { has } from './lib';
import { dressOf } from './shell';
import { Rng, hash32 } from '../../core/rng';

const PI = Math.PI;
export type Zone = 'social' | 'work' | 'sleep' | 'cook' | 'pass';
const ZONE: Record<string, Zone> = {
  living: 'social', family: 'social', studio: 'social', study: 'work',
  master: 'sleep', bedroom: 'sleep', service_bed: 'sleep',
  kitchen: 'cook', dining: 'cook', hall: 'pass', foyer: 'pass', gallery: 'pass',
};
export const zoneOf = (type: string): Zone | null => ZONE[type] ?? null;

/** Homes with a part in the story mode or that belong to the player: people walk set paths there,
 *  so these only get things on walls and tables, nothing new on the floor. */
const STAGED = new Set(('bxrvzgml bvovhnmz bwmt6bh2 bzy3qhy3 bp3x6qkx bdmw8vy7 b3livau2 b5k2slxn bh65cgum b7x5vb1i ' +
  'b9fko7eo bzvvkrf3 bhuj3bbp bedgnoeu bte41b7k bdzibmky bcr3d5y5 baipetn0 bj74e7jv b5t8i3iw bmdn2guc bc5j8q8r ' +
  'bb5qiso7 b4aov23m bjk48776 bpisq6ok bnnt5ry7 bau3r37z b56l92d9').split(' '));
/** Leave the optional hand-built interior alone when working locally. */

export interface Ctx { f: Fit; h: House; r: Rng; zone: Zone; quiet: boolean; seed: number }
interface Story { id: string; /** what the neighbours would say */ es: string; room: (x: Ctx) => void }

// ------------------------------------------------------------------ helpers
/** stands against a wall; the first size that fits wins. Likes a free wall above it */
function stand(x: Ctx, sizes: Piece[], o: { front?: number; win?: number; up?: [number, number, number]; end?: number; free?: boolean } = {}): Ob | null {
  if (x.quiet) return null;
  const { f } = x;
  // the last try takes a tight place rather than none
  for (const [p, tight] of [...sizes.map(p => [p, false] as const), [sizes[sizes.length - 1], true] as const]) {
    const up = o.up;
    const score = (c: Cand) => Math.min(1.6, c.door) * .5 - c.end * (o.end ?? .15) - c.win * (o.win ?? 0) + Math.min(3, c.front) * .25 +
      (up && f.wallFree(c.F, c.s, up[2], up[0], up[1]) ? 1.6 : 0);
    const q = f.wallPiece(p, { front: Math.min(o.front ?? .6, tight ? .42 : 9), gap: tight ? .02 : .03, step: tight ? .08 : undefined, score, tries: tight ? 10 : 6 });
    if (q) return q;
  }
  return o.free ? free(x, sizes[sizes.length - 1]) : null;
}
/** in the open, back towards the nearest wall; only in rooms with space to spare */
function free(x: Ctx, p: Piece): Ob | null {
  const { f, r } = x;
  if (x.quiet || f.g.area < 15) return null;
  const F = f.g.faces.slice().sort((a, b) => b.L - a.L)[0], to = (u: number, v: number) => Math.min(...f.g.faces.map(F => { const s = (u - F.a[0]) * F.d[0] + (v - F.a[1]) * F.d[1]; return s < 0 || s > F.L ? 9 : (u - F.a[0]) * F.n[0] + (v - F.a[1]) * F.n[1]; }).filter(d => d > 0));
  const q = f.spot(p.w, p.d, p.h, { yaw: [0, 1, 2, 3].map(i => F.yaw + i * PI / 2), clear: .08, score: (u, v) => -to(u, v) });
  return q ? f.piece(p, q.u, q.v, q.yaw + r.range(-.06, .06)) : null;
}
/** next to another piece, otherwise in a corner */
function beside(x: Ctx, a: Ob | null, p: Piece, win = 0): Ob | null {
  if (x.quiet) return null;
  const { f, r } = x;
  if (a) for (const s of r.next() < .5 ? [-1, 1] : [1, -1]) {
    const [u, v] = f.at(a, s * (a.hw + .07 + p.w / 2), -a.hd + p.d / 2 + .02);
    const q = f.tryPiece(p, u, v, a.yaw, { walk: true });
    if (q) return q;
  }
  return f.wallPiece(p, { gap: .05, score: c => -c.end - (a ? Math.hypot(c.u - a.u, c.v - a.v) * .4 : 0) - c.win * win, tries: 6 }) ?? (win ? free(x, p) : null);
}
/** a chair pulled up to a table, facing it */
function chairAt(x: Ctx, a: Ob | null, off = 0, turn = .2): Ob | null {
  if (!a || x.quiet) return null;
  const { f, r, h } = x;
  const c = P.chair({ kind: r.pick(['shell', 'metal', 'uph'] as const), f: linen(r.pick(h.acc)), leg: h.leg });
  for (const d of [.2, .3, .42]) {
    const [u, v] = f.at(a, off, a.hd + d);
    f.skip = a;
    const q = f.tryPiece(c, u, v, a.yaw + PI + r.range(-turn, turn), { soft: true, walk: true });
    f.skip = null;
    if (q) return q;
  }
  return null;
}
/** hangs something: over the given piece if there is room, else on the best free wall near it */
function hang(x: Ctx, w: number, h: number, y: number, make: C.Draw, a: Ob | null = null): boolean {
  const { f } = x, top = Math.min(y, f.g.H - h / 2 - .12);
  if (a?.F && a.at !== undefined) for (const s of [0, -.12, .12, -.3, .3]) if (f.hangOwn(a.F, a.at + s, Math.max(top, a.y + a.h + h / 2 + .06), w, h, make)) return true;
  const c = f.wallSpots(w, h, top, c => {
    if (!a) return -c.mid * .15 + Math.min(1.5, c.door) * .3;
    const u = c.F.a[0] + c.F.d[0] * c.s, v = c.F.a[1] + c.F.d[1] * c.s;
    return -Math.hypot(u - a.u, v - a.v) * .5;
  })[0];
  return c ? f.hangOwn(c.F, c.s, top, w, h, make) : false;
}
/** a framed picture of the atlas */
function pic(x: Ctx, ids: string[], big: number, y = 1.52, a: Ob | null = null): boolean {
  const { f, h, r } = x, id = r.pick(ids);
  const c = f.wallSpots(big, big, y, c => {
    if (!a) return -c.mid * .2;
    return -Math.hypot(c.F.a[0] + c.F.d[0] * c.s - a.u, c.F.a[1] + c.F.d[1] * c.s - a.v) * .5;
  })[0];
  return c ? hangArt(f, h, id, c.F, c.s, y, big) : false;
}
const SOFT = /sofa|bed|seat|chair|toilet|sink|basin|stove|fridge|oven|washer|vanity|kitchen|counter|shower|bath/;
/** surfaces of the room that can take something of radius r; built = only pieces that cannot be pushed */
function tops(f: Fit, r: number, built: boolean): { o: Ob; l: number }[] {
  const out: { o: Ob; l: number; q: number }[] = [];
  for (const o of f.obs) {
    if (o.k || SOFT.test(o.id) || !o.sup.length || (built && !o.id.startsWith('own:'))) continue;
    const l = o.sup.length - 1, s = o.sup[l];
    if (s.y < .3 || s.y > 1.15 || s.x1 - s.x0 < r * 2 || s.z1 - s.z0 < r * 1.5) continue;
    out.push({ o, l, q: (s.x1 - s.x0) * (s.z1 - s.z0) - s.used.length * .15 });
  }
  return out.sort((a, b) => b.q - a.q);
}
/** something of ours laid out on a table */
function lay(x: Ctx, r: number, make: Parameters<Fit['onOwn']>[2], h = .15): boolean {
  for (const t of tops(x.f, r, true)) if (x.f.onOwn(t.o, r, make, { lvl: t.l, h })) return true;
  return false;
}
/** small props of the trade on whatever surface there is */
function props(x: Ctx, ids: string[], n: number, first: Ob | null = null): number {
  const { f, r } = x, L = r.shuffle(ids.filter(has));
  let k = 0;
  for (const id of L) {
    if (k >= n) break;
    if (first?.sup.length && f.on(first, id)) { k++; continue; }
    for (const t of tops(f, .06, false)) if (f.on(t.o, id, { lvl: t.l })) { k++; break; }
  }
  return k;
}
/** light of a piece that brings its own lamp; o = its place in the frame of a */
function glow(x: Ctx, a: Ob | null, p: V3, cd: number, tint: Tint = [1, .78, .52]) {
  if (!a) return;
  const [u, v] = x.f.at(a, p[0], p[2]);
  x.f.lamp([u, a.y + p[1], v], cd, tint, { range: 3, r: .08, imp: .5 });
}
/** hung with a lower edge of its own, near a */
const note = (x: Ctx, title: string, lines: string[], a: Ob | null = null, paper?: number) =>
  hang(x, .22, .27, 1.5 + x.r.range(-.05, .08), C.note(.2, .25, title, lines, paper, x.r.int(1, 1e6)), a);

// ------------------------------------------------------------------ the residents
const CLOTH = [0x2f5d7c, 0xb8442c, 0x4f7a5a, 0xd1a14b, 0x7a3f56, 0x35507d];
const COVERS = ['abstracto_sol', 'abstracto_cerros', 'abstracto_olas', 'abstracto_peces', 'afiche_vuelo', 'afiche_feria', 'afiche_cafe',
  'afiche_cine', 'afiche_criolla', 'foto_cielo', 'foto_cerros', 'foto_laguna', 'textile:kilim', 'textile:t_ola'];
const VIEWS = ['foto:v1', 'foto:v2', 'foto:v3', 'foto:v4', 'foto:v5', 'foto:v6', 'foto:v7', 'foto:v8'];

export const STORIES: Story[] = [
  { id: 'costura', es: 'Cose por encargo en casa', room: x => {
    const { r, seed, zone, h } = x, c = CLOTH[seed % CLOTH.length];
    if (zone === 'social' || zone === 'work') {
      const t = stand(x, [1.35, 1.1, .9].map(w => C.sewing(w, h.wood, c, seed)), { front: .75, up: [.66, .46, 1.62], win: .15 });
      chairAt(x, t, -.05);
      beside(x, t, C.dressForm(c, seed), .1);
      hang(x, .66, .46, 1.6, C.threadRack(.62, .42, h.wood), t);
      note(x, 'Entregas', ['falda azul: viernes', 'terno: 2.a prueba', 'cierre casaca roja', 'comprar hilo'], t);
      if (zone === 'social') hang(x, .5, 1.2, 1.35, C.onHanger(linen(c), .95, .44), t);
    } else if (zone === 'sleep') { hang(x, .46, 1.2, 1.32, C.onHanger(linen(c), .95, .42)); props(x, ['ph:basket_handle'], 1); }
    else if (zone === 'cook') note(x, 'Medidas', ['cintura 74', 'cadera 98', 'largo 61', 'basta 3 cm']);
    else { hang(x, .46, 1.2, 1.32, C.onHanger(linen(r.pick(CLOTH)), .95, .42)); hang(x, .5, .34, 1.5, C.threadRack(.44, .28, h.wood)); }
  } },
  { id: 'musica', es: 'Ensaya antes de tocar', room: x => {
    const { r, seed, zone } = x, tops = [{ m: 'wood_light' }, { ...FN.light }, { ...FN.oak }], t = tops[seed % 3 ? 1 : 2], s = FN.walnut;
    if (zone === 'social' || zone === 'work') {
      const a = stand(x, [C.musicCorner(FN.walnut, seed), C.musicCorner(FN.walnut, seed, false)], { front: .55, free: true, up: [.44, 1.04, 1.45] });
      hang(x, .42, 1.04, 1.45, C.guitar(t, s), a); hang(x, .32, .72, 1.5, C.guitar(FN.walnut, FN.dark, .66), a);
      pic(x, ['press:sheetmusic'], .42, 1.55, a); pic(x, ['int:banda', 'int:baile', 'afiche_criolla'], .6, 1.55);
      note(x, 'Repertorio', ['1. vals en la menor', '2. festejo', '3. bolero', 'bis: la de siempre'], a);
      props(x, ['headphones', 'ph:cassette_player'], 1);
    } else if (zone === 'sleep') { hang(x, .42, 1.04, 1.45, C.guitar(t, s)); pic(x, ['press:sheetmusic'], .4); props(x, ['headphones'], 1); }
    else pic(x, ['int:banda', 'int:baile', 'afiche_criolla'], .55); void r;
  } },
  { id: 'vinilos', es: 'Colecciona discos', room: x => {
    const { r, seed, zone, h } = x, L = r.shuffle(COVERS.slice());
    if (zone === 'social' || zone === 'work') {
      const a = stand(x, [1.7, 1.3, 1, .74].map(w => C.recordUnit(w, h.wood, L, seed)), { front: .7, free: true, up: [1.08, .74, 1.75] });
      if (!(a && hang(x, 1.1, .74, 1.62, C.sleeves(3, 2, L, seed), a))) hang(x, 1.1, .36, 1.6, C.sleeves(3, 1, L, seed), a) || hang(x, .36, 1.1, 1.5, C.sleeves(1, 3, L, seed), a);
      if (a) props(x, ['headphones', 'ph:spectacles'], 1, a);
      note(x, 'Domingo de discos', ['lado A: criollos', 'lado B: boleros', 'no prestar el 7'], a); props(x, ['headphones', 'ph:cassette_player'], 1);
    } else if (zone === 'cook') { pic(x, ['int:baile', 'afiche_criolla'], .5); props(x, ['ph:boombox'], 1); }
    else hang(x, 1.1, .36, 1.58, C.sleeves(3, 1, L, seed)) || hang(x, .74, .36, 1.58, C.sleeves(2, 1, L, seed));
  } },
  { id: 'cafe', es: 'Tuesta y prueba café', room: x => {
    const { seed, zone, h } = x;
    if (zone === 'social' || zone === 'work') {
      const a = stand(x, [1.3, 1, .8, .62].map(w => C.coffeeBar(w, h.wood, seed)), { front: .7, free: true, up: [.9, .3, 1.55] });
      if (a) props(x, ['coffee_grinder'], 1, a);
      hang(x, .9, .28, 1.55, C.cupShelf(.86, h.wood, seed), a);
      note(x, 'Cata del sábado', ['Cusco: panela, naranja', 'Jaén: cacao', 'Satipo: floral', '15 g / 250 ml / 3 min'], a); pic(x, ['afiche_cafe'], .6, 1.55, a);
    } else if (zone === 'cook') { hang(x, .74, .28, 1.6, C.cupShelf(.7, h.wood, seed)); props(x, ['coffee_grinder', 'coffee_machine', 'ph:thermos_a'], 2); note(x, 'Molienda', ['prensa: gruesa', 'filtro: media', 'moka: fina']); }
    else pic(x, ['afiche_cafe', 'press:map'], .5);
  } },
  { id: 'ceramica', es: 'Trabaja la arcilla', room: x => {
    const { seed, zone, r } = x;
    if (zone === 'social' || zone === 'work') {
      const s = stand(x, [[1.1, 1.75], [.8, 1.75], [.6, 1.5]].map(([w, h]) => C.potteryShelf(w, h, seed)), { front: .6, end: .6 });
      if (!x.quiet) { const q = beside(x, s, C.potterWheel(seed), .3); if (!s && q) hang(x, .7, .3, 1.55, shelfOfPots(.66, seed), q); }
      hang(x, .7, .3, 1.55, shelfOfPots(.66, seed + 3), s);
      note(x, 'Horno', ['bizcocho: 980 grados', 'esmalte: 1220 grados', 'abrir recién mañana'], s); lay(x, .1, (mb, u, z) => C.pot(mb, new Rng(seed), u, 0, z, .075, .19), .2);
    } else { hang(x, .7, .3, 1.58, shelfOfPots(.66, seed + r.int(1, 9))); lay(x, .09, (mb, u, z) => C.pot(mb, new Rng(seed + 5), u, 0, z, .07, .16), .17); }
  } },
  { id: 'fotografia', es: 'Fotografía la costa', room: x => {
    const { seed, zone } = x;
    const line = (a: Ob | null) => [1.9, 1.3, .9].some(w => hang(x, w, .32, 1.62, C.printLine(w - .06, VIEWS, seed), a));
    if (zone === 'social' || zone === 'work') {
      const a = beside(x, null, C.cameraTripod(seed), .5); const b = beside(x, a, C.softbox()); glow(x, b, [0, 1.42, .3], 34, [1, .93, .84]);
      line(a); if (zone === 'social') line(null); pic(x, VIEWS, .85, 1.55); props(x, ['camera_dslr', 'ph:camera_film'], 2);
      note(x, 'Luz', ['malecón 6:05 a. m.', 'neblina: mejor', 'llevar trípode'], a);
    } else { line(null); if (zone === 'sleep') props(x, ['ph:camera_film', 'camera_dslr'], 1); }
  } },
  { id: 'arquitectura', es: 'Dibuja casas', room: x => {
    const { seed, zone, h } = x;
    if (zone === 'social' || zone === 'work') {
      const a = stand(x, [1.4, 1.15, .95].map(w => C.drafting(w, h.wood, seed)), { front: .8, up: [.8, .55, 1.85], win: .3 });
      if (a) { glow(x, a, [a.hw - .33, 1.4, -.05], 30); chairAt(x, a); }
      beside(x, a, C.planTubes(seed)); const m = C.cityModel(.62, .42, seed);
      if (!lay(x, .24, m, .3) && !x.quiet) beside(x, a, { ...P.table({ w: .74, d: .5, h: .72, top: FN.white, leg: h.metal, kind: 'frame' }), id: 'maqueta', make: mb => { P.table({ w: .74, d: .5, h: .72, top: FN.white, leg: h.metal, kind: 'frame' }).make(mb); mb.shift(0, .72, 0, () => m(mb, 0, 0)); } });
      pic(x, ['mapa_miraflores'], .8, 1.6, a); pic(x, ['screens:cad'], .55, 1.55, a); note(x, 'Entrega', ['corte A-A', 'cambiar escalera', 'maqueta 1:200', 'dormir'], a);
    } else if (zone === 'cook') note(x, 'Obra', ['llamar al maestro', 'revisar nivel', 'piso: martes']); else pic(x, ['mapa_miraflores', 'screens:cad'], .6);
  } },
  { id: 'plantas', es: 'Reproduce plantas', room: x => {
    const { seed, zone, h, r } = x;
    if (zone === 'social' || zone === 'work') {
      const a = stand(x, [[1.1, 1.75], [.85, 1.75], [.6, 1.45]].map(([w, H]) => C.cuttings(w, H, seed)), { front: .6, win: .5, end: .4 });
      glow(x, a, [0, 1.15, .1], 16, [1, .8, .9]);
      if (!x.quiet) for (const id of ['ph:watering_can', 'ph:seed_tray']) { if (!has(id)) continue; const c = x.f.spot(.3, .3, .3, { walk: true, score: (u, v) => a ? -Math.hypot(u - a.u, v - a.v) : 0 }); if (c) x.f.put(id, c.u, c.v, r.range(0, 6), { k: 's' }); }
      for (const id of ['lamina_calatea', 'lamina_helecho', 'lamina_anturio']) pic(x, [id], .42, 1.55, a); hang(x, .72, .42, 1.6, shelfOfCuttings(.68, h, seed), a); note(x, 'Riego', ['calatea: lunes', 'helecho: a diario', 'cactus: ¡no tocar!'], a);
    } else if (zone === 'pass') pic(x, ['lamina_calatea', 'lamina_helecho', 'lamina_anturio'], .5);
    else { hang(x, .72, .42, 1.6, shelfOfCuttings(.68, h, seed)); pic(x, ['lamina_calatea', 'lamina_helecho', 'lamina_anturio'], .42); }
  } },
  { id: 'mar', es: 'Entra al mar antes del trabajo', room: x => {
    const { seed, zone } = x, c = [[0xe9e2cf, 0xc4512e], [0xd9e4e2, 0x2f6f83], [0xe6c56a, 0x24405e]][seed % 3];
    if (zone === 'social' || zone === 'work') {
      if (!hang(x, 2.05, .56, 1.75, C.boardOnWall(1.95, c[0], c[1]))) hang(x, 1.65, .56, 1.75, C.boardOnWall(1.58, c[0], c[1])) || !x.quiet && x.f.wall('surfboard_b', { gap: .04, score: q => -q.end });
      hang(x, .6, 1.4, 1.2, C.wetsuit(0x1b1f24, c[1])); pic(x, ['int:surf', 'foto_orilla', 'foto_marina', 'abstracto_olas'], .75);
      note(x, 'Mareas', ['lun 5:40 baja', 'mar 6:25 baja', 'mié 7:10 media', 'oficina 9:00']); props(x, ['ph:shell_lambis', 'ph:thermos_a'], 2);
    } else if (zone === 'cook') note(x, 'Mareas', ['lun 5:40 baja', 'mar 6:25 baja', 'mié 7:10 media', 'oficina 9:00']);
    else { hang(x, .6, 1.4, 1.2, C.wetsuit(0x1b1f24, c[1])); pic(x, ['int:surf', 'foto_pozas', 'foto_rocas'], .5); }
  } },
  { id: 'turno', es: 'Trabaja de noche en una clínica', room: x => {
    const { seed, zone, h } = x, t = [0x2f7f86, 0x3f6f9a, 0x6a4f86][seed % 3];
    const wall = () => hang(x, 1.02, 1.2, 1.42, C.uniform(h.wood, t));
    if (zone === 'social' || zone === 'work') { wall(); hang(x, .54, .46, 1.55, C.rota(seed)); pic(x, ['int:cuerpo', 'int:corazon', 'int:sistema'], .62); note(x, 'Por favor', ['llego 8 a. m.', 'duermo hasta las 2', 'hay sopa. ¡Gracias!'], null, 0xf6e07a); props(x, ['ph:thermos_a', 'ph:clock_alarm'], 2); }
    else if (zone === 'sleep') { wall(); hang(x, .54, .46, 1.55, C.rota(seed)); props(x, ['ph:clock_alarm', 'ph:thermos_a'], 2); }
    else if (zone === 'cook') { hang(x, .54, .46, 1.55, C.rota(seed)); note(x, 'Guardia', ['llevar termo', 'fruta', 'cargar el celular'], null, 0xf6e07a); } else wall();
  } },
  { id: 'cocina', es: 'Cocina para todo el edificio', room: x => {
    const { seed, zone } = x;
    if (zone === 'cook' || zone === 'social') {
      const a = stand(x, [1.2, .95, .8].map(w => C.cookBlock(w, seed)), { front: .65, free: true, up: [1, .5, 1.6] });
      hang(x, 1, .5, 1.62, C.panRail(.96, seed), a) || hang(x, .54, .5, 1.62, C.panRail(.5, seed), a);
      hang(x, .68, .66, 1.6, C.ajies(4, .62, seed), a) || hang(x, .38, .66, 1.6, C.ajies(2, .62, seed), a);
      note(x, 'Para el domingo', ['ají amarillo 1 kg', 'limones', 'culantro', 'pescado del día'], a); pic(x, ['press:chalkmenu'], .6, 1.55, a);
    } else if (zone === 'work') { pic(x, ['press:chalkmenu'], .6); note(x, 'Pedidos', ['3.o: 2 menús', '5.o: sin picante', '8.o: postre']); } else hang(x, .38, .66, 1.6, C.ajies(2, .62, seed));
  } },
  { id: 'reuniones', es: 'Junta a los amigos los viernes', room: x => {
    const { r, seed, zone, h } = x;
    if (zone === 'social' || zone === 'work') {
      const a = stand(x, [C.sapo(h.id === 'minimal' ? FN.walnut : FN.dark, seed)], { front: 1.5, end: -.1 }) ?? stand(x, [C.sapo(FN.dark, seed)], { front: .8, free: true });
      hang(x, .46, .58, 1.6, C.scoreboard(r.int(5, 13), r.int(6, 14)), a); if (!lay(x, .2, C.tableGame(seed), .05)) props(x, ['ph:chess_set'], 1);
      note(x, 'Viernes', ['hielo', 'canchita', 'traer sillas', 'pierde: lava platos'], a); pic(x, ['int:baile', 'afiche_criolla', 'int:banda'], .6);
    } else if (zone === 'cook') { lay(x, .2, C.tableGame(seed), .05); hang(x, .46, .58, 1.55, C.scoreboard(r.int(5, 13), r.int(6, 14))); } else pic(x, ['afiche_criolla', 'int:baile', 'games:chess'], .5);
  } },
  { id: 'telar', es: 'Teje en telar', room: x => {
    const { seed, zone, r } = x, cl = ['textile:manta_a', 'textile:manta_b', 'textile:kilim'][seed % 3];
    if (zone === 'social' || zone === 'work') {
      const a = stand(x, [1.15, .9, .7].map(w => C.loom(w, cl, seed)), { front: .7, end: .3, free: true }); hang(x, .86, .5, 1.6, C.skeins(8, seed), a) || hang(x, .56, .5, 1.6, C.skeins(5, seed), a);
      pic(x, ['textile:t_ola', 'textile:t_llama', 'textil_tapiz'], .8, 1.5, a); note(x, 'Trama', ['24 hilos rojo', '12 hilos crudo', 'repetir 5 veces'], a); props(x, ['ph:basket_handle'], 1);
    } else if (zone === 'cook') pic(x, ['textile:t_llama'], .45); else { pic(x, [cl, 'textile:t_ola'], .85, 1.45); hang(x, .56, .5, 1.6, C.skeins(5, seed + r.int(1, 5))); }
  } },
  { id: 'astronomia', es: 'Mira el cielo cuando se despeja', room: x => {
    const { seed, zone } = x;
    if (zone === 'social' || zone === 'work') {
      const a = beside(x, null, C.telescope(seed), 1.4); hang(x, .86, .94, 1.58, C.starChart(.36, seed), a); note(x, 'Esta noche', ['si abre el cielo:', 'Júpiter 9:40', 'Cruz del Sur 11:15', 'llevar casaca'], a, 0xdfe6ea);
      pic(x, ['foto_cielo', 'foto:v5', 'foto_cerros'], .7); props(x, ['ph:binoculars', 'ph:compass', 'ph:thermos_a'], 2);
    } else if (zone === 'cook') note(x, 'Luna', ['nueva: día 18', 'llena: día 3'], null, 0xdfe6ea); else { hang(x, .86, .94, 1.58, C.starChart(.36, seed + 1)); if (zone === 'sleep') props(x, ['ph:binoculars'], 1); }
  } },
  { id: 'radio', es: 'Graba un programa de madrugada', room: x => {
    const { seed, zone, h, r } = x;
    if (zone === 'social' || zone === 'work') {
      const a = stand(x, [1.45, 1.2, 1, .86].map(w => C.radioDesk(w, h.wood, seed)), { front: .8, free: true, up: [1.2, .6, 1.5] });
      if (a) { lampOn(x.f, a, h); props(x, ['headphones', 'laptop'], 2, a); chairAt(x, a, -.1); }
      const c = r.pick([0x8a3b34, 0x2f5f66, 0x6d5a86]); hang(x, 1.22, .62, 1.5, C.foam(4, 2, c), a) || hang(x, .62, .62, 1.5, C.foam(2, 2, c), a); hang(x, .44, .17, 2.02, C.onAir(), a);
      note(x, 'Programa 48', ['saludo', 'historias del barrio', 'tema: la garúa', 'despedida'], a); props(x, ['headphones', 'ph:cassette_player'], 1);
    } else if (zone === 'pass' || zone === 'sleep') { hang(x, .44, .17, 2, C.onAir(zone === 'sleep' ? 'SILENCIO' : 'AL AIRE')); note(x, 'Grabando', ['no tocar el timbre', 'termino a la 1']); } else note(x, 'Invitados', ['mar: la panadera', 'jue: el guardián', 'vie: vecinos']);
  } },
];

/** little wall shelves used by two of them */
function shelfOfPots(w: number, seed: number): C.Draw {
  return mb => { const r = new Rng(seed); mb.box({ ...FN.light, turn: 1 }, -w / 2, -.13, 0, w / 2, -.108, .17, 63, { bevel: .003 }); for (const s of [-1, 1]) mb.box(FN.iron, s * w * .36 - .01, -.15, 0, s * w * .36 + .01, -.13, .15, 63); let x = -w / 2 + .08; while (x < w / 2 - .06) { const R = r.range(.035, .06); C.pot(mb, r, x, -.108, .085, R, Math.min(.21, R * r.range(1.3, 3))); x += R * 2 + .035; } };
}
function shelfOfCuttings(w: number, h: House, seed: number): C.Draw {
  return mb => { const r = new Rng(seed); mb.box({ ...h.wood, turn: 1 }, -w / 2, -.2, 0, w / 2, -.178, .15, 63, { bevel: .003 }); for (const s of [-1, 1]) mb.box(FN.brass, s * w * .36 - .01, -.22, 0, s * w * .36 + .01, -.2, .13, 63); const n = Math.floor(w / .11); for (let i = 0; i < n; i++) C.jarCutting(mb, r, -w / 2 + (i + .5) * w / n, -.178, .075, r.range(.08, .13)); };
}

// ------------------------------------------------------------------ company and habits that go with anybody
const HABITS: Story[] = [
  { id: 'gato', es: 'Vive con un gato', room: x => { if (x.zone === 'social') { beside(x, null, C.catTree(x.r.pick(x.h.acc)), .5); } else if (x.zone === 'cook') bowls(x); else if (x.zone === 'sleep' && x.r.next() < .4) beside(x, null, C.petBed(x.r.pick(x.h.acc))); } },
  { id: 'perro', es: 'Vive con un perro', room: x => { if (x.zone === 'social') beside(x, null, C.petBed(x.r.pick(x.h.acc))); else if (x.zone === 'cook') bowls(x); else if (x.zone === 'pass') note(x, 'Paseo', ['7 a. m. parque', '6 p. m. malecón', 'llevar bolsitas']); } },
  { id: 'rompecabezas', es: 'Arma rompecabezas', room: x => { if (x.zone === 'social' || x.zone === 'cook') lay(x, .25, C.jigsaw(x.r.pick(['mapa_miraflores', 'foto_marina', 'foto:v3', 'oleo_bahia']), x.seed), .05); } },
];
function bowls(x: Ctx) { if (x.quiet) return; x.f.wallPiece(C.petBowls(x.r.pick([0x2f6f83, 0xb8442c, 0x4f7a5a]), ''), { gap: .03, score: c => -c.end + Math.min(1, c.door), tries: 4 }); }

/** who lives in this flat: the same for all of its rooms */
export function residentOf(U: Unit): { story: Story; habit: Story | null } {
  const r = new Rng(hash32(U.seed, 0x57a, 9));
  return { story: r.pick(STORIES), habit: r.next() < .45 ? r.pick(HABITS) : null };
}
/** off = the room without its resident (tests compare both) */
export const CFG: { on: boolean; log: Placed[] | null } = { on: true, log: null };
/** what was added and where (building frame), only recorded for tests and previews */
export interface Placed { bldg: string; level: number; room: number; story: string; habit?: string; how: 'floor' | 'wall' | 'table'; what: string; u: number; y: number; v: number; yaw: number }

export function tell(f: Fit, L: Layout, type: string, ways: Ways | null): void {
  const U = f.U, zone = zoneOf(type);
  if (!CFG.on || !U || !zone || (U.kind !== 'flat' && U.kind !== 'house') || f.g.outdoor || f.g.area < 2.5) return;
  const { story, habit } = residentOf(U), seed = hash32(U.seed, 0x3c1) % 100000;
  const was = f.r; f.r = new Rng(hash32(L.seed, f.g.id, 0x7e11));
  // whoever stands, sits or reaches for something here keeps the place for it
  for (const s of f.spots) {
    if (s.type === 'stand') f.zones.push(f.ob(s.p[0], s.p[2], .36, .36, s.yaw, 1.9, 0, 1));
    else f.zones.push(f.ob(s.p[0] + Math.sin(s.yaw) * .5, s.p[2] + Math.cos(s.yaw) * .5, .27, .26, s.yaw, 1.9, 0, 1));
  }
  for (const a of f.acts) if (a.type !== 'lamp') f.zones.push(f.ob(a.p[0], a.p[2], .32, .32, 0, 1.9, 0, 1));
  const x: Ctx = { f, h: houseOf(U.style), r: f.r, zone, quiet: STAGED.has(L.bldg), seed };
  // archways stay open over their whole width
  for (const F of f.g.faces) for (const o of F.ops) if (o.kind === 'pass' && o.y0 < .5) {
    const m = (o.c0 + o.c1) / 2, z = f.ob(F.a[0] + F.d[0] * m + F.n[0] * .4, F.a[1] + F.d[1] * m + F.n[1] * .4, (o.c1 - o.c0) / 2 + .05, .4, F.yaw, 2.1, 0, 1);
    z.id = 'door'; f.zones.push(z);
  }
  // nothing stands in or hangs behind a curtain (shell.ts: 20 cm wider than the window)
  for (const F of f.g.faces) for (const o of F.ops) if (/sheer|drape|both/.test(dressOf(f.g, o).kind)) {
    const m = (o.s0 + o.s1) / 2, w = o.s1 - o.s0 + .46;
    f.zones.push(f.ob(F.a[0] + F.d[0] * m + F.n[0] * .08, F.a[1] + F.d[1] * m + F.n[1] * .08, w / 2, .08, F.yaw, 1.9, 0, 1));
    f.hung.push({ F, s0: m - w / 2, s1: m + w / 2, y0: 0, y1: 9 });
  }
  ways?.again(); const strict = f.strict; f.strict = ways;
  const j0 = f.jobs.length, i0 = f.items.length;
  try { story.room(x); habit?.room(x); } finally { f.skip = null; f.r = was; f.strict = strict; }
  if (!CFG.log) return;
  const base = { bldg: L.bldg, level: L.level, room: f.g.id, story: story.id, habit: habit?.id };
  for (const j of f.jobs.slice(j0)) {
    if (j.q) CFG.log.push({ ...base, how: 'floor', what: j.q.id, u: j.q.u, y: j.q.h / 2, v: j.q.v, yaw: j.q.yaw });
    else if (j.w) { const [u, v, y] = j.w; const F = f.g.faces.find(F => Math.abs((u - F.a[0]) * F.n[0] + (v - F.a[1]) * F.n[1]) < .01 && (u - F.a[0]) * F.d[0] + (v - F.a[1]) * F.d[1] > 0 && (u - F.a[0]) * F.d[0] + (v - F.a[1]) * F.d[1] < F.L); CFG.log.push({ ...base, how: 'wall', what: '', u, y, v, yaw: F?.yaw ?? 0 }); }
    else CFG.log.push({ ...base, how: 'table', what: '', u: 0, y: 0, v: 0, yaw: 0 });
  }
  for (const i of f.items.slice(i0)) CFG.log.push({ ...base, how: 'table', what: i.m, u: i.p[0], y: i.p[1], v: i.p[2], yaw: i.yaw });
}
