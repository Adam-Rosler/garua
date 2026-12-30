// Tools of a trade and of free time, modelled into the room mesh: a sewing
// table, a potter's wheel, a loom, a sapo board … stories.ts decides whose
// home gets which. Pieces use the local frame of pieces.ts (front +z, wall at
// the back), wall things the frame of Fit.hangOwn (z = 0 on the wall).
import { BK, type Fin, type MeshB, type Tint, type V3 } from './mesh';
import * as P from './pieces';
import { FN, flat, gloss, linen, matte, type Piece } from './pieces';
import { picFin, rectOf } from './goods';
import { text } from './type';
import { Rng } from '../../core/rng';
import { PS } from '../../core/types';

const TAU = Math.PI * 2;
export type Draw = (mb: MeshB) => void;
const BRASS: Fin = { m: 'int_metal', t: [.72, .5, .22] }, CLAY = matte(0xb06a48);
const INK: Tint = [.03, .035, .05], RED: Tint = [.5, .03, .02];
const lit = (mb: MeshB, k: number, make: () => void) => {
  const was = mb.emis; mb.emis = k; make(); mb.emis = was;
};
const LED = (t: Tint): Fin => ({ m: 'int_led', t });

/** more points on the way through the given ones, for round pots, handles and wire */
const round = <T extends number[]>(P: T[], n = 3): T[] => {
  const O: T[] = [], g = (i: number) => P[Math.max(0, Math.min(P.length - 1, i))];
  for (let i = 0; i + 1 < P.length; i++) for (let k = 0; k < n; k++) {
    const t = k / n, a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2);
    O.push(b.map((q, j) => q + .5 * t * (c[j] - a[j] + t * (2 * a[j] - 5 * q + 4 * c[j] - d[j] + t * (3 * (q - c[j]) + d[j] - a[j])))) as T);
  }
  O.push(P[P.length - 1]); return O;
};
/** upright shape with elliptic sections [y, half width, half depth, z] */
function loft(mb: MeshB, f: Fin, S: [number, number, number, number?][], seg = 18, pleat = 0) {
  mb.sheet(f, seg, (S.length - 1) * 3, (s, t) => {
    const q = t * (S.length - 1), i = Math.min(S.length - 2, Math.floor(q)), k = q - i, e = k * k * (3 - 2 * k);
    const L = (j: number) => (S[i][j] ?? 0) + ((S[i + 1][j] ?? 0) - (S[i][j] ?? 0)) * e;
    const a = s * TAU + Math.PI, w = 1 + pleat * (1 - t) * Math.sin(a * 9);   // seam at the back
    return [Math.sin(a) * L(1) * w, L(0), L(3) + Math.cos(a) * L(2) * w];
  }, { both: true });
}
const tripod = (mb: MeshB, f: Fin, x: number, z: number, y: number, R: number, r = .011) => {
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * TAU + .5;
    mb.cyl(f, [x + Math.sin(a) * R, 0, z + Math.cos(a) * R], [x, y, z], r, r * 1.2, 7, 1);
  }
};
/** a leaf that grows from p, a = heading, l = length, up = rise */
const leaf = (mb: MeshB, f: Fin, p: V3, a: number, l: number, w: number, up: number) => {
  const s = Math.sin(a), c = Math.cos(a);
  mb.sheet(f, 2, 7, (i, t) => {
    const k = (i - .5) * w * Math.sin(Math.min(1, t * 1.02 + .02) * Math.PI) ** .7, d = t * l;
    const y = up * t * l * 1.5 - up * t * t * l * 1.1 - (1 - Math.abs(i - .5) * 2) * w * .12;
    return [p[0] + s * d + c * k, p[1] + y, p[2] + c * d - s * k];
  }, { both: true });
};
/** posters whose title would be cut in half: the part of their height a square may show */
const CROP: Record<string, [number, number]> = { afiche_vuelo: [.2, .84], afiche_cine: [.24, .86] };
/** the middle square of a picture, for record sleeves and small prints */
export function square(id: string, aspect = .72): { fin: Fin; rc: [number, number, number, number] } {
  const R = id.includes(':') ? rectOf(id) : null, q = R ?? [0, 0, 1, 1];
  const c = CROP[id], W = q[2] - q[0], H = q[3] - q[1], m = Math.max(0, (1 - aspect) / 2);
  const [a, b] = c ?? [m, 1 - m], e = c ? (1 - (b - a) / aspect) / 2 * W : 0;
  return { fin: R ? picFin(id) : { m: 'int_art_' + id }, rc: [q[0] + e, q[1] + a * H, q[2] - e, q[1] + b * H] };
}
const sleeve = (mb: MeshB, id: string, x: number, y: number, z: number, s = .31, lean = 0) => {
  const { fin, rc } = square(id), h = s / 2;
  // card, leaning back by `lean` at the top
  const L = x - h, R = x + h, q = (u: number, v: number, d: number): V3 => [u, y + v, z + d - lean * v / s];
  mb.quad(FN.paper, q(R, 0, -.004), q(L, 0, -.004), q(L, s, -.004), q(R, s, -.004));
  mb.quad(FN.paper, q(L, s, 0), q(R, s, 0), q(R, s, -.004), q(L, s, -.004));
  mb.quad(FN.paper, q(R, 0, 0), q(R, 0, -.004), q(R, s, -.004), q(R, s, 0)); mb.quad(FN.paper, q(L, 0, -.004), q(L, 0, 0), q(L, s, 0), q(L, s, -.004));
  mb.pic(fin, [x - h, y, z + .001], [x + h, y, z + .001], [x + h, y + s, z + .001 - lean], [x - h, y + s, z + .001 - lean], rc);
};
/** a garment on its hanger and nail; l = length of the cloth */
export const onHanger = (c: Fin, l: number, w: number): Draw => mb => {
  const y = l / 2 - .02;
  mb.cyl(FN.brass, [0, y + .115, 0], [0, y + .115, .05], .005, .004, 7, 2);
  mb.pipe(FN.chrome, [[.012, y + .1, .05], [.018, y + .118, .05], [0, y + .128, .05], [-.012, y + .11, .05], [0, y + .085, .05], [0, y + .04, .05]], .0028, 5);
  mb.pipe(FN.light, [[-w * .43, y - .055, .05], [-w * .2, y + .005, .05], [0, y + .04, .05], [w * .2, y + .005, .05], [w * .43, y - .055, .05]], .009, 7);
  mb.shift(0, y - .02, -.01, P.coat(c, l, w));
};
/** handwritten sheet: a title and short lines, held by tape or a pin */
export function note(w: number, h: number, title: string, lines: string[], paper = 0xf3ecd8, seed = 1): Draw {
  return mb => {
    const r = new Rng(seed), t = r.range(-.03, .03), a = w / 2, b = h / 2;
    const q = (x: number, y: number, z: number): V3 => [x - y * t, y + x * t, z];
    mb.quad(matte(paper), q(-a, -b, .003), q(a, -b, .003), q(a, b, .004), q(-a, b, .004));
    const n = lines.length, H = Math.min(.03, h / (n + 2.2) * .5, w * .84 / (Math.max(...lines.map(l => l.length)) * .56));
    text(mb, title, 0, b - .046, .0055, .024, { f: 'm', c: RED, al: 0, max: w * .86 });
    lines.forEach((l, i) => text(mb, l, -a * .84, b - .08 - i * Math.min(.042, (h - .1) / n), .0055, H, { f: 'm', c: INK, max: w * .84 }));
    mb.cyl(gloss(r.pick([0xc4302a, 0x2f74c0, 0xf2c21a])), q(0, b - .012, .004), q(0, b - .012, .014), .007, .005, 8, 2);
  };
}

// ---------------------------------------------------------------- sewing
export function sewing(w: number, wood: Fin, cloth: number, seed: number): Piece {
  const T = P.table({ w, d: .5, h: .75, top: wood, leg: FN.iron, kind: 'frame' });
  return { ...T, id: 'costura', h: 1.06, col: [...(T.col as P.B6[]), [-.3, .75, -.16, .16, 1.05, .08]], make: mb => {
    T.make(mb);
    const r = new Rng(seed), y = .75, x = -.06, body = gloss(0xe9e4d6), c = { ...P.velvet(cloth), k: .4 };
    mb.soft(body, x, y + .025, -.05, .21, .024, .085, { r: .015, n: 2 });
    mb.soft(body, x + .15, y + .15, -.05, .052, .13, .055, { r: .03, n: 2 });
    mb.soft(body, x, y + .255, -.05, .2, .045, .05, { r: .035, n: 2 });
    mb.soft(body, x - .165, y + .19, -.05, .036, .075, .045, { r: .025, n: 2 });
    mb.box(gloss(cloth), x - .12, y + .242, -.002, x + .1, y + .262, .0015, 47);
    mb.cyl(FN.chrome, [x + .2, y + .235, -.05], [x + .232, y + .235, -.05], .052, .048, 18);
    mb.cyl(FN.chrome, [x - .165, y + .05, -.04], [x - .165, y + .13, -.04], .003, .005, 6);
    mb.cyl(FN.steel, [x - .165, y + .052, -.04], [x - .165, y + .056, -.04], .02, .02, 10);
    mb.cyl(FN.steel, [x + .05, y + .3, -.05], [x + .05, y + .37, -.05], .003, .003, 5);
    mb.cyl(matte(cloth), [x + .05, y + .305, -.05], [x + .05, y + .35, -.05], .017, .017, 10);
    // the garment runs under the needle and over the front edge
    mb.bake = BK.thin;
    mb.sheet(c, 12, 16, (s, t) => {
      const X = x - .19 + (s - .5) * (.34 + t * .16), g = Math.sin(s * 15 + t * 3) * .007;
      const l = t * .78, k = l - .36;
      return k < 0 ? [X, y + .053 + g * .6 - t * .03, -.12 + l] : [X, y + .024 - k + g * .3, .262 + g + Math.min(.02, k * .1)];
    }, { both: true });
    // tape measure
    mb.sheet(gloss(0xf0c52e), 1, 14, (s, t) => {
      const l = t * .5, X = w * .34 + Math.sin(t * 6) * .035 + s * .016;
      return l < .24 ? [X, y + .003, .02 + l] : [X, y + .003 - (l - .24), .257];
    }, { both: true });
    mb.bake = 0;
    const cs = [cloth, 0xb8442c, 0x2f5d7c, 0xe0b24a, 0xeee8da, 0x4f7a5a];
    for (let i = 0; i < 6; i++) {
      const X = w * .2 + (i % 3) * .05 + r.range(0, .012), Z = -.17 + Math.floor(i / 3) * .055;
      mb.cyl(FN.light, [X, y, Z], [X, y + .045, Z], .016, .016, 9); mb.cyl(matte(cs[i]), [X, y + .006, Z], [X, y + .039, Z], .0185, .0185, 9, 0);
    }
    const X = -w / 2 + .13;                                   // pin cushion and folded cloth
    mb.blob(linen(0xb8442c), X, y, .13, .034, .036, .034);
    for (let i = 0; i < 6; i++) mb.cyl(FN.chrome, [X + r.range(-.02, .02), y + .025, .13 + r.range(-.02, .02)], [X + r.range(-.03, .03), y + .06, .13 + r.range(-.03, .03)], .0012, .0026, 4, 2);
    P.folded(mb, X + .02, y, -.12, .19, .2, 3, [cloth, 0xe8dfc8, 0x6d8791], r);
  } };
}
export function dressForm(cloth: number, seed: number): Piece {
  return { id: 'maniqui', w: .46, d: .44, h: 1.56, surf: PS.fabric, occ: .45, col: [[-.18, .4, -.15, .18, 1.5, .15], [-.05, 0, -.05, .05, .5, .05]], make: mb => {
    const c = { ...P.velvet(cloth), k: .4 }, base = linen(0xe4d8bf);
    tripod(mb, FN.dark, 0, 0, .3, .2, .014);
    mb.cyl(FN.dark, [0, .24, 0], [0, .9, 0], .016, .016, 10);
    loft(mb, base, [[.8, .165, .12], [.92, .17, .125], [1.06, .125, .095], [1.26, .162, .122, .012], [1.4, .165, .085], [1.45, .07, .06], [1.5, .052, .05]], 28);
    mb.lathe(FN.dark, 0, 0, [[.053, 1.5], [.05, 1.515], [.014, 1.525], [.02, 1.55], [0, 1.56]], 14);
    mb.bake = BK.thin;
    loft(mb, c, [[.44, .225, .2], [.7, .19, .16], [.95, .178, .132], [1.07, .13, .1]], 40, .07);
    // bodice pinned on one side only: still being fitted
    mb.sheet(c, 9, 8, (s, t) => {
      const a = -1.9 + s * 2.5, y = 1.07 + t * .3, k = .13 + .037 * Math.sin(Math.min(1, t * 1.25) * 1.6);
      return [Math.sin(a) * k, y, .004 + Math.cos(a) * k * .77 + .004];
    }, { both: true });
    const F = [[1, .163, .121, 0], [1.07, .14, .108, .002], [1.12, .147, .113, .008], [1.17, .155, .118, .008], [1.27, .166, .128, .008], [1.37, .168, .129, .008], [1.385, .167, .112, .004], [1.4, .165, .085, 0], [1.45, .07, .06, 0]];
    const front = (x: number, y: number) => { let i = 0; while (i < F.length - 2 && F[i + 1][0] < y) i++; const k = Math.min(1, Math.max(0, (y - F[i][0]) / (F[i + 1][0] - F[i][0]))), q = (j: number) => F[i][j] + (F[i + 1][j] - F[i][j]) * k; return q(3) + q(2) * Math.sqrt(Math.max(0, 1 - (x / q(1)) ** 2)); };
    mb.sheet(gloss(0xf0c52e), 1, 40, (s, t) => {
      const a = (t - .5) * 2, b = Math.abs(a), k = Math.max(0, b - .3) / .7, e = (s - .5) * .016;
      if (b < .3) { const h = a / .3 * 1.45; return [Math.sin(h) * .062, 1.452 + e, -Math.cos(h) * .055 + (1 - Math.cos(h)) * .034]; }
      const X = Math.sign(a) * (.062 + k * .008) + e, y = 1.45 - k * .42; return [X, y, front(X, y) + .006];
    }, { both: true });
    mb.bake = 0;
    void seed;
  } };
}
export const threadRack = (w: number, h: number, wood: Fin): Draw => mb => {
  const T = [0x8a2430, 0xc4412e, 0xe07b39, 0xe9b44c, 0xefe3c2, 0x8fae6b, 0x3f7a5a, 0x2c6e80, 0x35507d, 0x5d4a7d, 0xb56a8e, 0x3a3a3c];
  mb.box(wood, -w / 2, -h / 2, 0, w / 2, h / 2, .014, 47, { bevel: .003 });
  const nx = Math.floor((w - .05) / .062), ny = Math.floor((h - .04) / .082);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if ((i * 7 + j * 5) % 23 === 3) continue;
    const x = -w / 2 + (w - (nx - 1) * .062) / 2 + i * .062, y = -h / 2 + (h - (ny - 1) * .082) / 2 + j * .082 - .02;
    const c = matte(T[Math.min(T.length - 1, Math.floor((i + j * .35) / (nx + 1) * T.length))]);
    mb.cyl(FN.light, [x, y - .003, .036], [x, y + .001, .036], .021, .021, 9); mb.cyl(FN.light, [x, y + .047, .036], [x, y + .051, .036], .017, .017, 9);
    mb.cyl(c, [x, y, .036], [x, y + .048, .036], .02, .0165, 9, 0);
  }
};

// ---------------------------------------------------------------- music
const GUITAR: [number, number][] = [[0, .05], [.03, .105], [.1, .152], [.27, .185], [.44, .155], [.57, .121], [.69, .129], [.82, .138], [.92, .118], [.98, .07], [1, .03]];
const along = (Q: [number, number][], t: number) => {
  let i = 0; while (i < Q.length - 2 && t > Q[i + 1][0]) i++;
  const k = Math.max(0, Math.min(1, (t - Q[i][0]) / (Q[i + 1][0] - Q[i][0])));
  return Q[i][1] + (Q[i + 1][1] - Q[i][1]) * k;
};
/** guitar on a wall hook, 1 m tall, centred */
export const guitar = (top: Fin, side: Fin, k = 1): Draw => mb => {
  const y0 = -.5 * k, L = .47 * k, d = .09 * k, z0 = .035;
  const face = (z: number, f: Fin, sg: number) => mb.sheet(f, 8, 22, (s, t) => [(s - .5) * sg * 2 * k * along(GUITAR, t), y0 + t * L, z]);
  face(z0 + d, top, 1); face(z0, side, -1);
  for (const sg of [-1, 1]) mb.sheet(side, 1, 22, (s, t) => [sg * k * along(GUITAR, t), y0 + t * L, z0 + (sg > 0 ? 1 - s : s) * d], { both: true });
  const z = z0 + d, hole = y0 + L * .66;
  mb.cyl(FN.dark, [0, hole, z], [0, hole, z + .0012], .052 * k, .052 * k, 24, 2); mb.cyl(FN.black, [0, hole, z], [0, hole, z + .002], .042 * k, .042 * k, 24, 2);
  mb.box(FN.dark, -.07 * k, y0 + L * .22, z, .07 * k, y0 + L * .26, z + .011, 63, { bevel: .003 });
  mb.box(FN.dark, -.026 * k, hole + .035 * k, z - .012, .026 * k, y0 + .84 * k, z + .008, 63, { bevel: .003 });
  for (let i = 1; i < 12; i++) mb.box(FN.brass, -.026 * k, y0 + .84 * k - i * .03 * k, z + .008, .026 * k, y0 + .8425 * k - i * .03 * k, z + .0095, 32);
  mb.box(side, -.036 * k, y0 + .84 * k, z - .018, .036 * k, y0 + k, z, 63, { bevel: .004 });
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * .0088 * k, p = y0 + (.88 + (i % 3) * .035) * k, sg = i < 3 ? -1 : 1;
    if (mb.q) mb.box(FN.steel, x - .0007, y0 + L * .24, z + .0118, x + .0007, p, z + .0126, 32);
    mb.cyl(FN.ceramic, [sg * .036 * k, p, z - .009], [sg * .056 * k, p, z - .009], .006, .008, 7, 3);
  }
  mb.pipe(FN.iron, [[-.03 * k, y0 + .83 * k, 0], [-.03 * k, y0 + .83 * k, z + .02]], .005, 6); mb.pipe(FN.iron, [[.03 * k, y0 + .83 * k, 0], [.03 * k, y0 + .83 * k, z + .02]], .005, 6);
};
/** cajón, amplifier and a stand with the piece that is being practised */
export function musicCorner(wood: Fin, seed: number, amp = true): Piece {
  const w = amp ? 1.25 : .78, dx = amp ? 0 : -.27;
  return { id: 'musica', w, d: .5, h: 1.3, surf: PS.wood, occ: [[.02, .5, .8]], col: [...(amp ? [[-.62, 0, -.22, -.1, .5, .1]] : []), [.02 + dx, 0, -.18, .34 + dx, .5, .16], [.44 + dx, 0, -.05, .56 + dx, 1.25, .1]] as P.B6[], seats: [{ x: .18 + dx, z: 0, yaw: 0, y: .49 }], make: mb => mb.shift(dx, 0, 0, () => {
    if (amp) { // amplifier
    mb.box({ m: 'leather_black' }, -.61, .015, -.21, -.11, .48, .07, 63, { bevel: .012 });
    mb.box(linen(0x8a6b45), -.585, .04, .07, -.135, .37, .076, 47); mb.box(BRASS, -.59, .37, .07, -.13, .376, .079, 47);
    mb.box(FN.black, -.585, .38, .07, -.135, .455, .078, 47);
    for (let i = 0; i < 7; i++) { const x = -.55 + i * .058; mb.cyl(FN.ceramic, [x, .418, .078], [x, .418, .096], .014, .011, 10, 2); }
    lit(mb, .7, () => mb.cyl(LED([1, .12, .06]), [-.155, .418, .078], [-.155, .418, .086], .007, .005, 8, 2));
    mb.pipe({ m: 'leather_black' }, [[-.45, .48, -.07], [-.44, .51, -.07], [-.28, .51, -.07], [-.27, .48, -.07]], .01, 7);
    mb.pipe(FN.rubber, [[-.2, .43, .085], [-.16, .2, .15], [-.05, .012, .2], [.02, .012, .12], [.1, .012, .22], [.3, .012, .21]], .0045, 5);
    } // cajón
    mb.box(wood, .03, .01, -.17, .33, .48, .15, 47, { bevel: .008 }); mb.box({ m: 'plywood' }, .032, .012, .15, .328, .478, .156, 47);
    mb.cyl(FN.black, [.335, .3, 0], [.3375, .3, 0], .055, .055, 20, 2);
    for (const x of [.05, .31]) for (const y of [.03, .17, .32, .46]) mb.cyl(FN.steel, [x, y, .156], [x, y, .158], .005, .004, 6, 2);
    mb.soft(linen(0x8a3a34), .18, .488, -.01, .13, .012, .13, { r: .011, puff: .008, n: 1 });
    // stand
    tripod(mb, FN.iron, .5, .02, .34, .2, .007); mb.cyl(FN.iron, [.5, .25, .02], [.5, 1.02, .02], .009, .007, 8);
    const A = (x: number, y: number, z = 0): V3 => [.5 + x, 1 + y * .95, .035 - y * .3 + z];
    mb.quad(FN.iron, A(-.21, 0), A(.21, 0), A(.21, .3), A(-.21, .3)); mb.quad(FN.iron, A(.21, 0, -.004), A(-.21, 0, -.004), A(-.21, .3, -.004), A(.21, .3, -.004));
    mb.box(FN.iron, .29, .985, .03, .71, 1, .075, 63);
    const R = rectOf('press:sheetmusic');
    if (R) for (const s of [-1, 1]) mb.pic(picFin('press:sheetmusic'), A(s * .1 - .095, .012, .004), A(s * .1 + .095, .012, .004), A(s * .1 + .095, .28, .004), A(s * .1 - .095, .28, .004), R);
    void seed;
  }) };
}

// ---------------------------------------------------------------- records
export function recordUnit(w: number, wood: Fin, covers: string[], seed: number): Piece {
  const d = .4, h = .74, n = Math.max(2, Math.round(w / .4));
  return { id: 'tornamesa', w, d, h, col: [[-w / 2, 0, -d / 2, w / 2, h, d / 2]], sup: [{ y: h, x0: w / 2 - .3, x1: w / 2 - .03, z0: -.1, z1: .15, clear: .6 }], make: mb => {
    const r = new Rng(seed), t = .02, c = (w - t) / n;
    mb.box({ ...wood, turn: 1 }, -w / 2, h - .028, -d / 2, w / 2, h, d / 2, 63, { bevel: .003 }); mb.box({ ...wood, turn: 1 }, -w / 2, .06, -d / 2, w / 2, .08, d / 2, 63);
    mb.box({ ...wood, turn: 1 }, -w / 2, .4, -d / 2, w / 2, .42, d / 2, 63); mb.box(FN.black, -w / 2 + .03, 0, -d / 2 + .03, w / 2 - .03, .06, d / 2 - .04, 51);
    mb.quad(wood, [-w / 2, .06, -d / 2 + .004], [w / 2, .06, -d / 2 + .004], [w / 2, h, -d / 2 + .004], [-w / 2, h, -d / 2 + .004], { ao: [.5, .5, .5, .5] });
    for (let i = 0; i <= n; i++) mb.box(wood, -w / 2 + i * c, .08, -d / 2, -w / 2 + i * c + t, h - .028, d / 2, 51);
    const SP = [0x23262a, 0xd9d0ba, 0x8a2f2f, 0x2f5d7c, 0xc99a34, 0x3f6b4e, 0xb8694a, 0x5d4a6d, 0xe9e5da, 0x1f3a4a];
    for (let i = 0; i < n; i++) for (const y of [.08, .42]) {
      let x = -w / 2 + i * c + t + .004; const end = x + c - t - .01, stop = r.next() < .3 ? x + (end - x) * .55 : end;
      const H = y > .4 ? .287 : .306;
      while (x < stop - .006) { const q = r.range(.0045, .0085), z = d / 2 - .035 + r.range(-.012, .008); mb.box(matte(r.pick(SP)), x, y, -.14, x + q, y + H, z, 40); x += q + .0006; }
      if (stop < end) sleeve(mb, r.pick(covers), Math.max(stop + .02, end - .165) - .012, y, .04, .285, .04);
    }
    // turntable with a record on it
    const x = -w / 2 + .3, y = h;
    mb.box(FN.walnut, x - .23, y + .012, -.17, x + .23, y + .075, .17, 63, { bevel: .005 }); for (const a of [-.19, .19]) for (const b of [-.13, .13]) mb.cyl(FN.rubber, [x + a, y, b], [x + a, y + .014, b], .018, .018, 9);
    mb.cyl(FN.chrome, [x - .05, y + .075, 0], [x - .05, y + .09, 0], .152, .152, 32); mb.lathe(FN.black, x - .05, 0, [[.1505, y + .09], [.149, y + .0925], [.051, y + .0925], [.05, y + .0935], [.004, y + .093]], 40);
    if (mb.q) for (const R of [.07, .088, .106, .124, .14]) mb.lathe(gloss(0x2a2a2e), x - .05, 0, [[R + .003, y + .0929], [R, y + .0929]], 32);
    mb.cyl(matte(0xc4412e), [x - .05, y + .093, 0], [x - .05, y + .0945, 0], .049, .049, 24, 2); mb.cyl(FN.chrome, [x - .05, y + .094, 0], [x - .05, y + .104, 0], .003, .002, 6, 2);
    mb.cyl(FN.chrome, [x + .17, y + .075, -.11], [x + .17, y + .12, -.11], .02, .014, 12); mb.pipe(FN.chrome, [[x + .17, y + .122, -.14], [x + .17, y + .122, -.05], [x + .15, y + .118, .04], [x + .075, y + .104, .075]], .0042, 7); mb.box(FN.black, x + .055, y + .096, .066, x + .083, y + .108, .09, 63);
    // sleeve of the record that is playing
    sleeve(mb, covers[0], x + .42, y + .003, -.06, .31, .07); mb.box(wood, x + .27, y, -.045, x + .57, y + .012, -.03, 63);
    if (w > 1.3) { // amplifier
      const a = w / 2 - .42; mb.box(FN.steel, a - .19, y + .01, -.15, a + .19, y + .11, .13, 63, { bevel: .003 }); for (const [q, R] of [[-.13, .011], [-.085, .011], [-.04, .011], [.12, .028]]) mb.cyl(FN.chrome, [a + q, y + .058, .13], [a + q, y + .058, .15], R, R * .92, 14, 2); lit(mb, .5, () => mb.box(LED([1, .62, .22]), a + .0, y + .045, .13, a + .07, y + .072, .1315, 32));
    }
  } };
}
export const sleeves = (cols: number, rows: number, covers: string[], seed: number): Draw => mb => {
  const r = new Rng(seed), L = r.shuffle(covers.slice()), s = .36;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = (i - (cols - 1) / 2) * s, y = (j - (rows - 1) / 2) * s;
    for (const a of [-1, 1]) mb.box(FN.black, x + (a > 0 ? .155 : -.163), y - .163, 0, x + (a > 0 ? .163 : -.155), y + .163, .014, 47), mb.box(FN.black, x - .163, y + (a > 0 ? .155 : -.163), 0, x + .163, y + (a > 0 ? .163 : -.155), .014, 47);
    sleeve(mb, L[(j * cols + i) % L.length], x, y - .155, .008);
  }
};

// ---------------------------------------------------------------- coffee
export function coffeeBar(w: number, wood: Fin, seed: number): Piece {
  const C = P.casework('barra_cafe', { w, d: .42, h: .9, f: wood, ff: gloss(0x33463f), kind: 'flat', h_: 'knob', hf: FN.brass, cols: w > 1 ? ['D', 'oo', 'dD'] : ['D', 'oo'], legs: .1, leg: FN.iron, top: { m: 'counter_wood' } });
  return { ...C, sup: [{ y: .9, x0: -w / 2 + .03, x1: -w / 2 + .32, z0: -.16, z1: .17, clear: .8 }], make: mb => {
    C.make(mb);
    const y = .9, r = new Rng(seed), x = w * .12;
    // hand dripper over its jug, on a scale
    mb.box(FN.black, x - .085, y, -.04, x + .085, y + .022, .13, 63, { bevel: .005 }); lit(mb, .7, () => mb.box(LED([.6, .9, 1]), x - .03, y + .009, .13, x + .03, y + .017, .1306, 32));
    const z = .035; mb.lathe(FN.glass, x, z, [[.05, y + .024], [.062, y + .05], [.058, y + .1], [.034, y + .135], [.04, y + .15]], 18); mb.lathe(gloss(0x3a1c0c), x, z, [[0, y + .028], [.048, y + .028], [.058, y + .052], [.0565, y + .078], [0, y + .078]], 16);
    mb.pipe(FN.glass, [[x + .055, y + .12, z], [x + .095, y + .11, z], [x + .09, y + .06, z], [x + .058, y + .05, z]], .006, 6);
    mb.lathe(gloss(0xf2efe6), x, z, [[.052, y + .15], [.053, y + .157], [.018, y + .162], [.03, y + .185], [.06, y + .235], [.064, y + .235], [.034, y + .182]], 20); mb.lathe(matte(0xd9bf94), x, z, [[.02, y + .19], [.063, y + .247]], 16); mb.lathe(matte(0x2a1509), x, z, [[.043, y + .214], [0, y + .212]], 14);
    // jars of beans with their labels
    const L = ['CUSCO', 'JAÉN', 'SATIPO'], tone = [0x4a2512, 0x5f3319, 0x34190c];
    for (let i = 0; i < 3; i++) {
      const X = w / 2 - .09 - i * .115, Z = -.1; mb.lathe(FN.glass, X, Z, [[.044, y], [.047, y + .008], [.047, y + .15], [.04, y + .165]], 14); mb.lathe({ m: 'int_t_soil', t: matte(tone[i]).t!.map(v => v * 4) as Tint, k: 2 }, X, Z, [[0, y + .004], [.043, y + .006], [.043, y + .1 + r.range(0, .035)], [0, y + .112 + r.range(0, .03)]], 12);
      mb.cyl(FN.light, [X, y + .16, Z], [X, y + .185, Z], .043, .043, 14); mb.box(matte(0xefe4c8), X - .033, y + .05, Z + .046, X + .033, y + .088, Z + .0485, 47); text(mb, L[i], X, y + .062, Z + .0492, .012, { c: INK, al: 0, max: .056 });
    }
    // open sack on the shelf in the middle
    if (w > 1) { mb.soft(linen(0xb59668), 0, .24, 0, .12, .1, .11, { r: .06, puff: .03, n: 2 }); mb.lathe(linen(0xc4a678), 0, 0, [[.075, .33], [.095, .36], [.085, .385]], 14); mb.lathe({ m: 'int_t_soil', t: [.55, .3, .16] }, 0, 0, [[.08, .366], [0, .372]], 12); }
  } };
}
/** shelf with cups on hooks */
export const cupShelf = (w: number, wood: Fin, seed: number): Draw => mb => {
  const r = new Rng(seed), cs = [0xe8e2d2, 0x3f6b6e, 0xc0673f, 0xd9a441, 0x59624f];
  mb.box({ ...wood, turn: 1 }, -w / 2, .06, 0, w / 2, .085, .17, 63, { bevel: .003 }); for (const s of [-1, 1]) mb.box(FN.iron, s * w * .36 - .01, -.06, 0, s * w * .36 + .01, .06, .008, 63), mb.box(FN.iron, s * w * .36 - .01, .05, 0, s * w * .36 + .01, .06, .15, 63);
  const mug = (x: number, y: number, z: number, c: number) => { const f = gloss(c); mb.lathe(f, x, z, [[.026, y], [.036, y + .008], [.037, y + .075]], 14); mb.lathe(f, x, z, [[.035, y + .075], [.033, y + .012], [0, y + .01]], 14); mb.pipe(f, [[x + .035, y + .062, z], [x + .06, y + .055, z], [x + .058, y + .025, z], [x + .036, y + .018, z]], .0045, 6); };
  const n = Math.floor(w / .12); for (let i = 0; i < n; i++) { const x = -w / 2 + .07 + i * (w - .14) / Math.max(1, n - 1); if (i % 4 !== 2) mug(x, -.05, .09, r.pick(cs)); mb.pipe(FN.brass, [[x, .06, .09], [x, .035, .1], [x, .025, .09]], .002, 5); if (r.next() < .65) mug(x, .085, .085, r.pick(cs)); }
};

// ---------------------------------------------------------------- clay
const GLAZE = [0xe6dcc6, 0x6f9a9b, 0x2f5f73, 0xb5623d, 0x7d8a62, 0x30343a, 0xd8a95a];
export function pot(mb: MeshB, r: Rng, x: number, y: number, z: number, R: number, h: number, raw = false) {
  const k = r.int(0, 3), f = raw ? { ...CLAY } : gloss(r.pick(GLAZE)), g = raw ? CLAY : gloss(r.pick(GLAZE));
  const S: [number, number][] = [[[.55, 0], [.95, .3], [1, .5], [.7, .8], [.45, .9], [.55, 1]], [[.6, 0], [.75, .12], [.98, .7], [1, 1]], [[.5, 0], [1, .22], [.85, .55], [.34, .74], [.3, .94], [.4, 1]], [[.4, 0], [.42, .1], [.9, .45], [1, 1]]][k] as [number, number][];
  const O = round(S, k === 1 || k === 3 ? 3 : 2), N = R > .06 ? 20 : 16; mb.lathe(f, x, z, O.map(([a, b]) => [a * R, y + b * h] as [number, number]), N);
  // inside down to the floor, one wall thinner than the outside
  const e = S[S.length - 1][0] * R, I = S.slice(1, -1).reverse().slice(0, 2); mb.lathe(g, x, z, [[e, y + h], [e * .9, y + h - .002], ...I.map(([a, b]) => [a * R * .88, y + b * h] as [number, number]), [S[0][0] * R * .8, y + h * .06], [0, y + h * .05]], 14);
  // painted band, a hair in front of the body
  if (!raw && k < 2) { const B = round(S, 10).filter(q => q[1] > .41 && q[1] < .58), a = B[0], b = B[B.length - 1]; mb.lathe(g, x, z, [[a[0] * R, y + a[1] * h], ...B.filter((_, i) => i % 5 === 2).map(([a, b]) => [a * R + .0014, y + b * h] as [number, number]), [b[0] * R, y + b[1] * h + .0004]], N); }
}
export function potteryShelf(w: number, h: number, seed: number): Piece {
  return { id: 'alfareria', w, d: .32, h, surf: PS.wood, occ: .55, make: mb => {
    const r = new Rng(seed), n = Math.round(h / .38), wd: Fin = { m: 'plywood' };
    for (const x of [-w / 2, w / 2 - .035]) for (const z of [-.16, .125]) mb.box(FN.light, x, 0, z, x + .035, h, z + .035, 63);
    for (let j = 0; j < n; j++) {
      const y = .12 + j * (h - .14) / (n - .15); mb.box({ ...wd, turn: 1 }, -w / 2, y, -.16, w / 2, y + .02, .16, 63); if (y > h - .16) continue;
      let x = -w / 2 + .1; const top = (h - .14) / (n - .15) - .05, raw = j === 1;
      while (x < w / 2 - .08) { const R = r.range(.045, .085), H = Math.min(top, R * r.range(1, 2.6)); pot(mb, r, x + R - .03, y + .02, r.range(-.05, .045), R, H, raw); x += R * 2 + .02; }
    }
  } };
}
export function potterWheel(seed: number): Piece {
  return { id: 'torno', w: .72, d: .92, h: .92, surf: PS.metal, occ: [[.1, .72, .8]], col: [[-.33, 0, -.44, .33, .74, .14], [-.18, 0, .16, .18, .46, .46]], seats: [{ x: 0, z: .31, yaw: Math.PI, y: .46 }], make: mb => {
    const y = .7, z = -.12; for (const x of [-.26, .26]) for (const q of [-.3, .08]) mb.box(FN.iron, x - .02, 0, z + q - .02, x + .02, y - .06, z + q + .02, 51);
    mb.box(gloss(0x4f7480), -.31, y - .28, -.42, .31, y - .05, .1, 63, { bevel: .006 });
    mb.lathe(gloss(0xd9d6cc), 0, z, [[.12, y - .05], [.228, y - .05], [.248, y + .05], [.241, y + .05], [.22, y - .035], [.1, y - .035]], 40);
    mb.cyl(FN.steel, [0, y - .05, z], [0, y + .02, z], .04, .04, 14); mb.cyl(FN.steel, [0, y + .02, z], [0, y + .035, z], .155, .155, 32);
    mb.lathe(CLAY, 0, z, [...round<[number, number]>([[.1, y + .035], [.087, y + .06], [.102, y + .125], [.088, y + .18], [.062, y + .205], [.067, y + .222]], 4), [.058, y + .22], [.05, y + .19], [.07, y + .1], [0, y + .07]], 36);
    mb.lathe(CLAY, 0, z, [[.12, y + .0362], [.1, y + .045]], 20);
    // bucket, sponge, stool with its cushion
    mb.lathe(gloss(0xc9b48f), .258, .048, [[.045, y - .05], [.055, y + .06], [.05, y + .06], [.042, y - .03], [0, y - .03]], 14); mb.soft(matte(0xe0b64f), -.23, y - .02, .05, .04, .022, .03, { r: .015, n: 1 });
    mb.lathe(FN.light, 0, .31, [[0, .42], [.165, .42], [.175, .432], [.17, .452], [0, .456]], 24); mb.lathe({ m: 'leather_brown' }, 0, .31, [[.16, .455], [.155, .475], [0, .482]], 22); for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + .78; mb.cyl(FN.light, [Math.cos(a) * .15, 0, .31 + Math.sin(a) * .15], [Math.cos(a) * .1, .42, .31 + Math.sin(a) * .1], .013, .016, 8, 1); }
    void seed;
  } };
}

// ---------------------------------------------------------------- photographs
export const printLine = (w: number, pics: string[], seed: number): Draw => mb => {
  const r = new Rng(seed), n = Math.floor(w / .21), L = r.shuffle(pics.slice()), at = (x: number): V3 => [x, .13 - (1 - (x * 2 / w) ** 2) * .05, .035];
  mb.pipe(FN.rubber, Array.from({ length: 13 }, (_, i) => at(-w / 2 + w * i / 12)), .0022, 5, false); for (const s of [-1, 1]) mb.cyl(FN.brass, [s * w / 2, .13, 0], [s * w / 2, .13, .045], .006, .004, 7, 2);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (i + .5) * w / n, p = at(x), id = L[i % L.length], R = rectOf(id); if (!R) continue;
    const a = .074, b = .105, t = r.range(-.05, .05), q = (u: number, v: number, z: number): V3 => [x + u - v * t, p[1] - .008 + v + u * t, p[2] + z - v * .05];
    mb.quad(FN.paper, q(-a, -b * 2, 0), q(a, -b * 2, 0), q(a, 0, 0), q(-a, 0, 0)); mb.pic(picFin(id), q(-a + .009, -b * 2 + .022, .001), q(a - .009, -b * 2 + .022, .001), q(a - .009, -.009, .001), q(-a + .009, -.009, .001), R);
    mb.box(FN.light, x - .006, p[1] - .024, p[2] - .006, x + .006, p[1] + .022, p[2] + .009, 63);
  }
};
export function cameraTripod(seed: number): Piece {
  return { id: 'tripode', w: .72, d: .66, h: 1.5, surf: PS.metal, occ: .2, col: [[-.12, 0, -.12, .12, 1.45, .12]], make: mb => {
    tripod(mb, FN.black, 0, 0, 1.05, .32, .012); mb.cyl(FN.iron, [0, .95, 0], [0, 1.22, 0], .013, .013, 10); mb.soft(FN.black, 0, 1.25, 0, .035, .03, .035, { r: .02, n: 1 }); mb.cyl(FN.black, [.03, 1.24, 0], [.16, 1.13, -.16], .006, .009, 7, 2);
    const y = 1.345; mb.soft({ m: 'leather_black' }, 0, y, 0, .078, .05, .032, { r: .014, n: 1 }); mb.box(FN.steel, -.072, y + .045, -.026, .072, y + .062, .026, 63, { bevel: .005 }); mb.box(FN.black, -.03, y + .055, -.03, .03, y + .092, .026, 63, { bevel: .01 });
    mb.cyl(FN.black, [0, y, .03], [0, y, .115], .036, .042, 22); mb.cyl(FN.steel, [0, y, .06], [0, y, .066], .041, .041, 22, 0); mb.cyl({ m: 'int_gloss', t: [.02, .03, .07] }, [0, y, .114], [0, y, .1165], .034, .034, 20, 2);
    mb.sheet({ m: 'leather_brown' }, 1, 14, (s, t) => { const a = (t - .5) * 2; return [a * .08 + Math.sin(a * 3.1) * .025, y + .035 - (1 - a * a) * .3, -.03 - (1 - a * a) * .05 + s * .02]; }, { both: true }); void seed;
  } };
}
export function softbox(): Piece {
  return { id: 'luz_estudio', w: .6, d: .6, h: 1.85, surf: PS.metal, occ: .2, col: [[-.08, 0, -.08, .08, 1.8, .08]], make: mb => {
    tripod(mb, FN.black, 0, 0, .5, .27, .01); mb.cyl(FN.black, [0, .35, 0], [0, 1.5, 0], .013, .01, 9); mb.cyl(FN.black, [0, 1.5, -.12], [0, 1.52, -.02], .045, .05, 14); mb.cyl(FN.black, [0, 1.52, -.03], [0, 1.44, .2], .06, .29, 8, 0);
    lit(mb, .5, () => mb.cyl({ m: 'int_lampglass' }, [0, 1.444, .19], [0, 1.443, .195], .282, .282, 8, 2));
  } };
}

// ---------------------------------------------------------------- plans and models
export function drafting(w: number, wood: Fin, seed: number): Piece {
  return { id: 'tablero', w, d: .72, h: 1.14, surf: PS.wood, occ: [[.7, .95, .7]], col: [[-w / 2, .66, -.36, w / 2, 1.05, .36], [-w / 2, 0, -.2, -w / 2 + .08, .7, .2], [w / 2 - .08, 0, -.2, w / 2, .7, .2]], make: mb => {
    const c = Math.cos(.42), s = Math.sin(.42), D = .76; const A = (x: number, t: number, n = 0): V3 => [x, .74 + t * s + n * c, .345 - t * c + n * s];
    for (const q of [-1, 1]) { const x = q * (w / 2 - .06); mb.box(FN.iron, x - .02, 0, -.3, x + .02, .04, .28, 63); mb.cyl(FN.iron, [x, .03, 0], [x, .88, 0], .017, .017, 9); } mb.cyl(FN.iron, [-w / 2 + .06, .3, 0], [w / 2 - .06, .3, 0], .012, .012, 8);
    const X = w / 2, th = -.025; mb.quad(wood, A(-X, 0), A(X, 0), A(X, D), A(-X, D)); mb.quad(wood, A(X, 0, th), A(-X, 0, th), A(-X, D, th), A(X, D, th)); mb.quad(wood, A(-X, 0, th), A(X, 0, th), A(X, 0), A(-X, 0)); mb.quad(wood, A(X, 0, th), A(X, D, th), A(X, D), A(X, 0)); mb.quad(wood, A(-X, D, th), A(-X, 0, th), A(-X, 0), A(-X, D)); mb.quad(wood, A(X, D, th), A(-X, D, th), A(-X, D), A(X, D));
    // plan of a small house by the sea, walls thick and swings thin
    const pw = Math.min(.8, w - .3), ph = .56, px = -pw / 2 - .04, pt = .1; mb.quad(matte(0xf4f1e6), A(px, pt, .002), A(px + pw, pt, .002), A(px + pw, pt + ph, .002), A(px, pt + ph, .002));
    const bar = (a: number, b: number, a1: number, b1: number, k = 0x1d2a36) => mb.quad(flat(k), A(px + a * pw, pt + b * ph, .003), A(px + a1 * pw, pt + b * ph, .003), A(px + a1 * pw, pt + b1 * ph, .003), A(px + a * pw, pt + b1 * ph, .003));
    for (const [a, b, a1, b1] of [[.08, .2, .72, .215], [.08, .9, .72, .915], [.08, .2, .09, .915], [.71, .2, .72, .5], [.71, .66, .72, .915], [.36, .2, .368, .56], [.08, .55, .28, .562], [.45, .55, .72, .562], [.5, .562, .508, .8]]) bar(a, b, a1, b1);
    for (let i = 0; i < 8; i++) bar(.4 + i * .035, .62, .403 + i * .035, .72, 0x6f7d88); for (const [a, b] of [[.13, .3], [.55, .3], [.16, .68]]) { bar(a, b, a + .12, b + .004, 0xb0552f); bar(a, b + .12, a + .12, b + .124, 0xb0552f); bar(a, b, a + .003, b + .12, 0xb0552f); bar(a + .117, b, a + .12, b + .12, 0xb0552f); } for (let i = 0; i < 5; i++) bar(.78, .3 + i * .1, .93, .304 + i * .1, 0x7d8a92); bar(.76, .06, .95, .16, 0xdde2dc);
    mb.quad(FN.steel, A(-X + .03, pt + .22, .012), A(X - .03, pt + .22, .012), A(X - .03, pt + .255, .012), A(-X + .03, pt + .255, .012)); mb.box(FN.black, -X + .01, .735, .345, X - .01, .755, .375, 63); for (let i = 0; i < 4; i++) mb.cyl(gloss([0xc4302a, 0x2f74c0, 0xe0b24a, 0x26292c][i]), [X - .3 + i * .012, .76, .358 + (i % 2) * .007], [X - .15 + i * .012, .76, .356], .0038, .0038, 6);
    // lamp on two arms
    mb.cyl(FN.iron, [X - .06, .98, -.32], [X - .06, 1.02, -.32], .025, .02, 10); mb.pipe(gloss(0xb8442c), [[X - .06, 1.02, -.32], [X - .02, 1.36, -.34], [X - .3, 1.52, -.12]], .008, 7); mb.cyl(gloss(0xb8442c), [X - .3, 1.55, -.13], [X - .33, 1.44, -.08], .025, .085, 18, 1); lit(mb, .9, () => mb.cyl({ m: 'int_lampglass' }, [X - .325, 1.455, -.087], [X - .328, 1.447, -.083], .072, .072, 16, 2)); void seed;
  } };
}
/** scale model of a street above the cliff, w × d on whatever it stands on */
export const cityModel = (w: number, d: number, seed: number) => (mb: MeshB, x: number, z: number) => {
  const r = new Rng(seed), X = w / 2, Z = d / 2, WH = matte(0xf1ede2);
  mb.box({ m: 'plywood' }, x - X, 0, z - Z, x + X, .018, z + Z, 63); mb.box({ m: 'int_t_cork' }, x - X, .018, z - Z, x + X, .05, z + Z * .35, 63); mb.box(gloss(0x6f9aa8), x - X, .018, z + Z * .6, x + X, .021, z + Z, 47);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const a = x - X + (i + .5) * w / 4, b = z - Z + (j + .42) * d * .3, h = r.range(.03, .13), q = w / 4 * .36; const f = i === 2 && !j ? { m: 'int_gloss', t: [.55, .12, .06] as Tint } : WH; mb.box(f, a - q, .05, b - d * .11, a + q, .05 + h, b + d * .11, 63); if (mb.q) for (let y = .066; y < .045 + h; y += .016) mb.box(FN.black, a - q * .8, y, b + d * .11, a + q * .8, y + .005, b + d * .1105, 32); }
  for (let i = 0; i < 9; i++) { const a = x - X + (i + .5) * w / 9; mb.cyl(FN.light, [a, .05, z + Z * .25], [a, .07, z + Z * .25], .0015, .0015, 4); mb.blob(matte(0x6d8a58), a, .064, z + Z * .25, .012, .02, .012); }
};
export const planTubes = (seed: number): Piece => ({ id: 'planos', w: .34, d: .34, h: .92, occ: .6, col: [[-.15, 0, -.15, .15, .6, .15]], make: mb => {
  const r = new Rng(seed); mb.lathe({ m: 'int_t_wicker' }, 0, 0, [[0, .01], [.12, .01], [.15, .5], [.14, .5], [.112, .03]], 20); for (let i = 0; i < 8; i++) { const a = i * 2.4, q = .025 + (i % 3) * .032, x = Math.sin(a) * q, z = Math.cos(a) * q, t = r.range(.7, .92); mb.cyl(i % 4 === 1 ? matte(0x2f5d7c) : FN.paper, [x * .8, .03, z * .8], [x * 1.7, t, z * 1.7], .019, .019, 11, 0); mb.cyl(FN.black, [x * 1.69, t - .004, z * 1.69], [x * 1.7, t - .003, z * 1.7], .014, .014, 9, 2); }
} });

// ---------------------------------------------------------------- cuttings
const GREENS = [0x3f6b3a, 0x5b8a45, 0x76a05a, 0x2f5a44, 0x8aa85e, 0x6a7f3c];
/** glass with water and a cutting that is making roots */
export function jarCutting(mb: MeshB, r: Rng, x: number, Y: number, z: number, k: number) {
  const g = matte(r.pick(GREENS));
  mb.lathe(FN.glass, x, z, [[.026, Y], [.03, Y + .006], [.03, Y + k * .7], [.017, Y + k * .85], [.02, Y + k]], 11); mb.lathe({ m: 'int_glass_frost' }, x, z, [[.029, Y + k * .55], [0, Y + k * .55]], 10); for (let i = 0; i < 3; i++) { const a = r.next() * TAU, q = r.range(.04, .09); const p: V3 = [x + Math.sin(a) * .025, Y + k + q, z + Math.cos(a) * .025]; mb.pipe(g, [[x, Y + .02, z], [x, Y + k, z], p], .0018, 4, false); for (let l = 0; l < 2; l++) leaf(mb, g, p, a + l * 2.3, r.range(.05, .085), r.range(.026, .045), .35); }
}
export function cuttings(w: number, h: number, seed: number): Piece {
  const n = 4, y = (j: number) => .16 + j * (h - .2) / (n - 1 + .55);
  return { id: 'esquejes', w, d: .34, h, surf: PS.metal, occ: .4, make: mb => {
    const r = new Rng(seed); for (const x of [-w / 2 + .012, w / 2 - .012]) for (const z of [-.155, .155]) mb.cyl(FN.black, [x, 0, z], [x, h, z], .011, .011, 8);
    for (let j = 0; j < n; j++) {
      const Y = y(j); mb.box({ m: 'plywood', turn: 1 }, -w / 2 + .01, Y - .018, -.16, w / 2 - .01, Y, .16, 63); if (j) { mb.box(FN.steel, -w / 2 + .05, Y - .034, -.02, w / 2 - .05, Y - .018, .02, 55); lit(mb, .85, () => mb.box(LED([1, .78, .92]), -w / 2 + .06, Y - .037, -.014, w / 2 - .06, Y - .034, .014, 4)); }
      let x = -w / 2 + .07; while (x < w / 2 - .05) {
        const z = r.range(-.06, .06), g = matte(r.pick(GREENS)), H = (h - .2) / 3.55; const jar = j === 1 || j === 2 && r.next() < .4;
        if (jar) { jarCutting(mb, r, x, Y, z, r.range(.09, .13)); x += .1; }
        else { const R = r.range(.045, .062), k = R * 1.6; mb.lathe(CLAY, x, z, [[R * .7, Y], [R * .93, Y + k * .8], [R, Y + k * .82], [R, Y + k], [R * .88, Y + k], [R * .85, Y + k * .88], [0, Y + k * .88]], 14); mb.lathe({ m: 'int_t_soil' }, x, z, [[R * .86, Y + k * .89], [0, Y + k * .9]], 10); const m = r.int(6, 10), l = Math.min(.17, H - k - .02) * (j === 3 ? 1.25 : .85); for (let i = 0; i < m; i++) leaf(mb, g, [x, Y + k * .9, z], i * 2.4 + r.range(-.3, .3), l * r.range(.7, 1.05), l * .32, r.range(.9, 2)); x += R * 2 + .055; }
      }
    }
  } };
}

// ---------------------------------------------------------------- sea
/** board lying on two pegs along the wall */
export const boardOnWall = (L: number, c: number, stripe: number): Draw => mb => {
  const hw = (t: number) => .245 * Math.max(.02, Math.sin(Math.PI * Math.min(.999, t * .97 + .012))) ** .62 * (1 - .12 * t), y0 = 0;
  for (const s of [-1, 1]) { const x = s * L * .24; mb.box(FN.light, x - .025, -.27, 0, x + .025, .02, .02, 63); mb.cyl(FN.light, [x, -.245, .02], [x, -.215, .15], .013, .013, 9); }
  const f = gloss(c), g = gloss(stripe); mb.sheet(f, 10, 30, (s, t) => { const a = (s - .5) * 2; return [L * (t - .5), y0 - a * hw(t) - .0, .085 + .032 * Math.sqrt(Math.max(0, 1 - a * a)) + .05 * (t * 2 - 1) ** 4]; }, { both: true }); mb.sheet(f, 6, 30, (s, t) => { const a = (s - .5) * 2; return [L * (t - .5), y0 - a * hw(t), .085 - .018 * Math.sqrt(Math.max(0, 1 - a * a)) + .05 * (t * 2 - 1) ** 4]; }, { both: true });
  for (const [a, b] of [[-.12, .12], [.3, .42], [.5, .55]]) mb.sheet(g, 2, 30, (s, t) => { const q = -(a + (b - a) * s); return [L * (t * .93 + .035 - .5), -q * -hw(t * .93 + .035), .0866 + .032 * Math.sqrt(1 - q * q) + .05 * ((t * .93 + .035) * 2 - 1) ** 4]; }, { both: true });
};
export const wetsuit = (c = 0x1b1f24, p = 0x2f7f8a): Draw => mb => {
  const f = matte(c), g = matte(p); mb.pipe(FN.light, [[-.19, .5, .05], [0, .58, .05], [.19, .5, .05]], .009, 7); mb.pipe(FN.chrome, [[0, .58, .05], [0, .63, .05], [.02, .655, .04], [0, .67, .01]], .003, 5); mb.cyl(FN.brass, [0, .665, 0], [0, .665, .05], .006, .005, 7, 2);
  const tube = (S: [number, number, number, number][], F: Fin) => mb.sheet(F, 8, S.length * 3, (s, t) => { const q = t * (S.length - 1), i = Math.min(S.length - 2, Math.floor(q)), k = q - i, L = (j: number) => S[i][j] + (S[i + 1][j] - S[i][j]) * k, a = s * TAU; return [L(0) + Math.sin(a) * L(2), L(1), .055 + Math.cos(a) * L(3) + Math.sin(t * 9) * .004]; }, { both: true });
  tube([[0, -.1, .15, .035], [0, .12, .135, .035], [0, .38, .185, .04], [0, .49, .175, .035], [0, .53, .07, .035], [0, .575, .062, .03]], f); for (const s of [-1, 1]) { tube([[s * .085, -.68, .042, .022], [s * .085, -.4, .055, .026], [s * .078, -.08, .078, .036]], f); tube([[s * .235, -.06, .032, .02], [s * .218, .2, .042, .024], [s * .17, .42, .058, .036], [s * .12, .51, .04, .032]], f); tube([[s * .15, -.04, .012, .037], [s * .14, .14, .012, .037], [s * .178, .36, .014, .042]], g); }
};

// ---------------------------------------------------------------- night shift
/** four weeks of shifts: D day, N night, a sun for the days off */
export const rota = (seed: number): Draw => mb => {
  const r = new Rng(seed), w = .5, h = .42; mb.box(FN.white, -w / 2, -h / 2, 0, w / 2, h / 2, .012, 47, { bevel: .003 }); text(mb, 'TURNOS DEL MES', 0, h / 2 - .052, .0135, .026, { f: 's', c: [.02, .16, .2], al: 0 });
  'LMMJVSD'.split('').forEach((c, i) => text(mb, c, -.198 + i * .066, h / 2 - .09, .0135, .015, { f: 's', c: INK, al: 0 }));
  for (let j = 0; j < 4; j++) for (let i = 0; i < 7; i++) { const k = (i + j * 7 + 2) % 6, x = -.198 + i * .066, y = h / 2 - .145 - j * .068; const c = k < 2 ? 0x24405e : k < 4 ? 0xe9b44c : 0xe5e6de; mb.box(flat(c), x - .029, y - .029, .012, x + .029, y + .029, .0128, 32); if (k < 4) text(mb, k < 2 ? 'N' : 'D', x, y - .012, .0136, .024, { f: 's', c: k < 2 ? [.9, .92, .95] : INK, al: 0 }); }
  const x = r.pick([-.066, 0, .066]); mb.cyl(gloss(0xc4302a), [x, -.003, .012], [x, -.003, .024], .012, .01, 10, 2);
};
/** row of hooks with the clothes of the shift, badge and stethoscope */
export const uniform = (wood: Fin, tone: number): Draw => mb => {
  P.hooks(4, .95, wood)(mb); const move = (x: number, d: Draw) => mb.shift(x, 0, 0, d);
  move(-.355, P.coat(linen(0xeeefec), 1.02, .44)); move(-.12, P.coat(linen(tone), .74, .42));
  const S = (x: number, y: number, z = .075): V3 => [x, y, z]; mb.pipe(FN.black, [S(.085, -.17), S(.07, -.06), S(.09, .02), S(.12, .035, .085), S(.15, .02), S(.17, -.07), S(.15, -.18), S(.125, -.24), S(.14, -.38), S(.17, -.43)], .0055, 7); mb.pipe(FN.chrome, [S(.085, -.17), S(.08, -.23), S(.095, -.25)], .0035, 6); mb.cyl(FN.chrome, [.17, -.445, .068], [.17, -.445, .086], .024, .022, 16);
  mb.sheet(gloss(tone), 1, 12, (s, t) => { const a = (t - .5) * 2; return [.355 + a * .04 * (1 - Math.abs(a) * .4) + s * .012, .02 - Math.abs(a) * .3, .07]; }, { both: true }); mb.box(FN.paper, .315, -.375, .066, .39, -.27, .069, 63); mb.box(flat(tone), .315, -.295, .069, .39, -.27, .0695, 32); mb.box(matte(0xa9856a), .325, -.335, .069, .35, -.302, .0695, 32); for (const y of [-.312, -.324]) mb.box(FN.black, .356, y, .069, .382, y + .004, .0695, 32);
};

// ---------------------------------------------------------------- cooking
/** strings of drying ají, garlic and maize */
export const ajies = (n: number, l: number, seed: number): Draw => mb => {
  const r = new Rng(seed), w = n * .15; mb.box(FN.light, -w / 2 - .04, l / 2 - .03, 0, w / 2 + .04, l / 2, .022, 63, { bevel: .003 });
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * .15, c = [[0xb3261e, 0x8f1d1a, 0xc53a22], [0xe39a1f, 0xd9861c, 0xeab03a], [0xece6d6, 0xe0d6c2, 0xf2ede2], [0x4a2036, 0x5b2a40, 0x3d1a2c]][i % 4], y1 = l / 2 - .03, L = l * r.range(.72, .96); mb.pipe({ m: 'int_t_rope' }, [[x, y1 + .01, .03], [x, y1 - L * .5, .035], [x, y1 - L, .035]], .003, 5);
    for (let y = y1 - .05, k = 0; y > y1 - L; y -= i % 4 === 2 ? .034 : .021, k++) { const a = k * 2.4, d = i % 4 === 2 ? .02 : .016, X = x + Math.sin(a) * d, Z = .045 + Math.cos(a) * d * .8, f = gloss(r.pick(c)); if (i % 4 === 2) mb.blob(f, X, y, Z, .023, .04, .023); else mb.cyl(f, [X, y, Z], [X + Math.sin(a) * .03, y - r.range(.05, .08), Z + Math.max(-.012, Math.cos(a) * .018)], .0115, .003, 6, 1); }
  }
};
export const panRail = (w: number, seed: number): Draw => mb => {
  const r = new Rng(seed), n = Math.floor(w / .24); mb.cyl(FN.iron, [-w / 2, .16, .06], [w / 2, .16, .06], .008, .008, 9); for (const s of [-1, 1]) mb.pipe(FN.iron, [[s * w * .42, .16, 0], [s * w * .42, .16, .06]], .008, 7);
  for (let i = 0; i < n; i++) { const x = -w / 2 + (i + .5) * w / n, R = r.range(.07, .105), f = i % 3 === 1 ? FN.iron : { m: 'int_metal', t: [.78, .36, .2] as Tint }, y = -.03 - R; mb.pipe(FN.iron, [[x, .17, .068], [x, .15, .075], [x, .135, .068]], .003, 5); mb.box(FN.iron, x - .009, y + R * .9, .062, x + .009, .145, .068, 63, { bevel: .002 }); mb.cyl(f, [x, y, .022], [x, y, .062], R * .9, R, 26, 1); mb.cyl(f, [x, y, .034], [x, y, .036], R * .93, R * .93, 24, 2); }
};
/** butcher block with the stone mill, the mise en place and a crate of limes */
export function cookBlock(w: number, seed: number): Piece {
  return { id: 'mesa_cocina', w, d: .52, h: .9, surf: PS.wood, occ: [[.8, .9, .95], [.05, .8, .3]], col: [[-w / 2, 0, -.26, w / 2, .9, .26]], make: mb => {
    const r = new Rng(seed), y = .9, X = w / 2, wd = FN.light; mb.box({ m: 'counter_wood', turn: 1 }, -X, .82, -.26, X, y, .26, 63, { bevel: .006 }); for (const x of [-X + .04, X - .04]) for (const z of [-.21, .21]) mb.box(wd, x - .03, 0, z - .03, x + .03, .82, z + .03, 51); mb.box({ ...wd, turn: 1 }, -X + .02, .22, -.23, X - .02, .245, .23, 63);
    // batán: flat stone and rocker
    const st: Fin = { m: 'granite_grey' }; mb.soft(st, -X + .25, y + .035, .02, .2, .034, .15, { r: .025, n: 2 }); mb.lathe(gloss(0xb8541f), -X + .25, .05, [[.07, y + .0725], [0, y + .0735]], 14); mb.soft(st, -X + .25, y + .125, -.01, .15, .055, .045, { r: .045, puff: .012, rz: .08, n: 2 });
    for (let i = 0; i < 3; i++) { const x = X - .1 - i * .125; P.bowl(mb, x, y, .13, .05, gloss([0x3f6b6e, 0xe8e2d2, 0xc0673f][i])); mb.blob({ m: 'int_matte', t: matte([0x4f7a34, 0x8a2f55, 0xe0a32c][i]).t }, x, y + .024, .13, .04, .022, .04); }
    mb.lathe(gloss(0xe6e0d0), X - .14, -.13, [[.05, y], [.06, y + .02], [.055, y + .16], [.062, y + .17], [.052, y + .165], [.04, y + .1]], 16); for (let i = 0; i < 5; i++) { const a = i * 1.3; mb.cyl(i % 2 ? FN.light : FN.steel, [X - .14, y + .05, -.13], [X - .14 + Math.sin(a) * .06, y + .3, -.13 + Math.cos(a) * .04], .005, .006, 6, 2); mb.soft(i % 2 ? FN.light : FN.steel, X - .14 + Math.sin(a) * .066, y + .32, -.13 + Math.cos(a) * .044, .018, .028, .005, { r: .004, n: 1 }); }
    // crate and jars below
    mb.box({ m: 'wood_planks_weathered' }, -X + .06, .245, -.18, -X + .4, .4, .18, 59); for (let i = 0; i < 26; i++) mb.blob(gloss(r.pick([0x6f9a2f, 0x86ad3a, 0x5d8629])), -X + .09 + (i % 7) * .046, .385 + r.range(0, .012) + (i > 20 ? .02 : 0), -.14 + Math.floor(i / 7) * .085, .025, .042, .025); for (let i = 0; i < 3; i++) P.jar(mb, X - .09 - i * .11, .245, 0, .19, .045, { m: 'int_gloss', t: matte([0x7a1f3a, 0xc47a1f, 0x54702e][i]).t }, FN.brass, 14);
  } };
}

// ---------------------------------------------------------------- an evening with friends
/** the brass-toad game of Peruvian garden parties: throw the tokens, count the drawers */
export function sapo(wood: Fin, seed: number): Piece {
  return { id: 'sapo', w: .56, d: .56, h: 1.12, surf: PS.wood, col: [[-.28, 0, -.28, .28, .86, .28], [-.28, .86, -.28, .28, 1.12, -.25]], occ: [[0, .86, 1]], make: mb => {
    const y = .84, r = new Rng(seed); for (const s of [-1, 1]) mb.box(wood, s > 0 ? .255 : -.28, 0, -.28, s > 0 ? .28 : -.255, y + .06, .28, 63, { bevel: .004 }); mb.box(wood, -.255, .08, -.28, .255, y + .28, -.255, 63, { bevel: .004 }); mb.box({ ...wood, turn: 1 }, -.255, y - .02, -.255, .255, y, .26, 63); mb.box({ ...wood, turn: 1 }, -.255, .4, -.255, .255, .42, .25, 63); mb.box(wood, -.255, .08, .23, .255, .4, .25, 63);
    // numbered compartments where the tokens fall
    const N = [['50', '200', '500', '200', '50'], ['100', '300', 'SAPO', '300', '100']]; for (let j = 0; j < 2; j++) { mb.box({ ...wood, turn: 1 }, -.255, .42 + j * .19, -.255, .255, .435 + j * .19, .26, 63); for (let i = 0; i < 5; i++) { const x = -.204 + i * .102; if (i) mb.box(wood, x - .056, .435 + j * .19, -.2, x - .046, .6 + j * .19, .25, 47); mb.box(gloss(i === 2 ? 0xa8322a : 0x1f4a44), x - .043, .555 + j * .19, .245, x + .043, .598 + j * .19, .2515, 63); text(mb, N[j][i], x, .5665 + j * .19, .2525, .019, { f: 'a', c: [.92, .78, .42], al: 0, max: .076 }); } }
    mb.quad(FN.black, [-.255, .435, -.2], [.255, .435, -.2], [.255, y - .02, -.2], [-.255, y - .02, -.2]); const tok = (x: number, Y: number, z: number) => mb.cyl(BRASS, [x, Y, z], [x, Y + .005, z], .017, .017, 12); for (let i = 0; i < 7; i++) tok(-.204 + r.int(0, 4) * .102 + r.range(-.02, .02), .436 + r.int(0, 1) * .19, r.range(.1, .2));
    // holes, bridges and the toad
    for (const x of [-.17, 0, .17]) for (const z of [-.15, .01, .17]) if (x || z > .1 || z < -.1) { mb.cyl(BRASS, [x, y, z], [x, y + .003, z], .036, .036, 18, 2); mb.cyl(FN.black, [x, y, z], [x, y + .0042, z], .028, .028, 18, 2); if (x && z === .01) mb.pipe(BRASS, Array.from({ length: 13 }, (_, i): V3 => { const a = i / 12 * Math.PI; return [x - Math.cos(a) * .04, y + Math.sin(a) ** .8 * .066, z + .02]; }), .0055, 8); }
    mb.soft(BRASS, 0, y + .036, -.014, .05, .034, .06, { r: .033, puff: .006, n: 4 }); mb.soft(BRASS, 0, y + .068, .03, .043, .03, .034, { r: .029, rx: -.5, n: 4 });
    const m = (d: number): V3 => [0, y + .074 + d * .57, .044 + d * .82]; mb.cyl(BRASS, m(0), m(.026), .034, .0375, 24, 2); mb.cyl(FN.black, m(.026), m(.0266), .0315, .0315, 24, 2);
    for (const s of [-1, 1]) { mb.soft(BRASS, s * .025, y + .108, .02, .0115, .0115, .0115, { r: .0112, n: 3 }); mb.soft(FN.black, s * .029, y + .111, .028, .0055, .0055, .0055, { r: .0053, n: 2 }); mb.soft(BRASS, s * .05, y + .022, -.036, .02, .021, .036, { r: .019, ry: s * .4, n: 3 }); mb.soft(BRASS, s * .047, y + .008, .05, .016, .008, .024, { r: .0075, ry: s * .35, n: 3 }); mb.cyl(BRASS, [s * .037, y + .045, .02], [s * .046, y + .01, .042], .0125, .009, 10, 0); }
    mb.box(gloss(0x1f4a44), -.2, y + .1, -.255, .2, y + .25, -.251, 47); text(mb, 'SAPO', 0, y + .135, -.2495, .075, { f: 'a', c: [.92, .78, .42], al: 0 }); for (let i = 0; i < 4; i++) tok(.225 - i * .001, y + .0003 + i * .0052, .228);
  } };
}
export const scoreboard = (a: number, b: number): Draw => mb => {
  const w = .44, h = .56; mb.box(matte(0x23302d), -w / 2, -h / 2, 0, w / 2, h / 2, .012, 47); for (const s of [-1, 1]) { mb.box(FN.light, s > 0 ? w / 2 - .02 : -w / 2, -h / 2, 0, s > 0 ? w / 2 : -w / 2 + .02, h / 2, .02, 47); mb.box({ ...FN.light, turn: 1 }, -w / 2, s > 0 ? h / 2 - .02 : -h / 2, 0, w / 2, s > 0 ? h / 2 : -h / 2 + .02, .02, 47); }
  const C: Tint = [.82, .82, .76], Y: Tint = [.9, .66, .2]; text(mb, 'La revancha', 0, .185, .0135, .04, { f: 'm', c: Y, al: 0 }); mb.box(flat(0xc8c8bd), -.003, -.2, .012, .003, .14, .0125, 32); text(mb, 'Visitas', -.1, .1, .0135, .026, { f: 'm', c: C, al: 0 }); text(mb, 'Casa', .1, .1, .0135, .026, { f: 'm', c: C, al: 0 });
  const mark = (x: number, n: number) => { for (let i = 0; i < n; i++) { const k = i % 5, y = .03 - Math.floor(i / 5) * .075; if (k < 4) mb.box(flat(0xd8d8cc), x - .05 + k * .022, y - .025, .012, x - .046 + k * .022, y + .025, .0126, 32); else mb.quad(flat(0xd8d8cc), [x - .062, y - .018, .0128], [x - .058, y - .022, .0128], [x + .03, y + .018, .0128], [x + .026, y + .022, .0128]); } }; mark(-.1, a); mark(.1, b);
};
/** a hand of cards and the domino snake left on the table */
export const tableGame = (seed: number) => (mb: MeshB, x: number, z: number) => {
  const r = new Rng(seed); let X = x - .15, Z = z + .02, a = 0; for (let i = 0; i < 9; i++) { const c = Math.cos(a), s = Math.sin(a), q = (u: number, v: number): [number, number] => [X + u * c + v * s, Z - u * s + v * c]; const W = .024, D = .012; const P4 = (y: number): V3[] => ([[-W, D], [W, D], [W, -D], [-W, -D]] as const).map(([u, v]) => { const p = q(u, v); return [p[0], y, p[1]] as V3; }); const T = P4(.008), B = P4(0); mb.quad(FN.ceramic, T[0], T[1], T[2], T[3]); for (let k = 0; k < 4; k++) mb.quad(FN.ceramic, B[k], B[(k + 1) % 4], T[(k + 1) % 4], T[k]); for (let k = 0; k < 5; k++) { const p = q((k < 2 ? -1 : 1) * .012 + (k % 2 ? .005 : -.005), k % 3 ? .004 : -.004); mb.cyl(FN.black, [p[0], .008, p[1]], [p[0], .0086, p[1]], .0019, .0019, 6, 2); } X += Math.cos(a) * .0505; Z -= Math.sin(a) * .0505; if (i === 5) a = -1.57; }
  ['games:card_a', 'games:card_k', 'games:card_7', 'games:card_b', 'games:card_b'].forEach((id, i) => { const R = rectOf(id); if (!R) return; const t = -.5 + i * .25, c = Math.cos(t), s = Math.sin(t), p = (u: number, v: number): V3 => [x - .02 + u * c + v * s, .0025 + i * .0006, z - .1 - u * s + v * c]; mb.pic(picFin(id), p(-.028, .04), p(.028, .04), p(.028, -.04), p(-.028, -.04), R); }); void r;
};

// ---------------------------------------------------------------- loom
export function loom(w: number, cloth: string, seed: number): Piece {
  return { id: 'telar', w, d: .5, h: 1.6, surf: PS.wood, occ: .5, col: [[-w / 2, 0, -.22, w / 2, 1.6, .06]], make: mb => {
    const X = w / 2 - .05, f = FN.light, r = new Rng(seed), cw = X * 2 - .16; const at = (t: number, z = 0): [number, number] => [.42 + t * 1.05, .02 - t * .1 + z];
    for (const s of [-1, 1]) { mb.cyl(f, [s * X, 0, .06], [s * X, 1.6, -.12], .026, .022, 10); mb.cyl(f, [s * X, 0, -.2], [s * X, .8, -.04], .02, .02, 9); } for (const [y, z, R] of [[.42, .02, .032], [1.47, -.08, .028], [.18, .03, .018]]) mb.cyl(f, [-X - .04, y, z], [X + .04, y, z], R, R, 12);
    const n = Math.floor(cw / .014); if (mb.q) for (let i = 0; i <= n; i++) { const x = -cw / 2 + i * cw / n, [a, b] = at(.45, .034), [c, d] = at(1, .03); mb.quad(matte(i % 6 ? 0xe9dfc8 : 0xb8442c), [x - .0011, a, b], [x + .0011, a, b], [x + .0011, c, d], [x - .0011, c, d]); }
    const R = rectOf(cloth), F = picFin(cloth), [y0, z0] = at(0, .036), [y1, z1] = at(.5, .036); if (R) { mb.pic(F, [-cw / 2, y0, z0], [cw / 2, y0, z0], [cw / 2, y1, z1], [-cw / 2, y1, z1], [R[0], R[1] + (R[3] - R[1]) * .25, R[2], R[3]]); mb.pic(F, [-cw / 2, .29, .052], [cw / 2, .29, .052], [cw / 2, y0, z0 + .001], [-cw / 2, y0, z0 + .001], [R[0], R[1], R[2], R[1] + (R[3] - R[1]) * .3]); }
    for (let i = 0; i < 3; i++) { const [y, z] = at(.6 + i * .11, .05); mb.cyl(i === 1 ? FN.dark : f, [-cw / 2 - .05, y, z], [cw / 2 + .05, y, z], .009, .009, 8); } const [sy, sz] = at(.535, .052); mb.soft(FN.dark, cw * .18, sy, sz, .12, .011, .012, { r: .01, n: 1 }); mb.cyl(matte(0xb8442c), [cw * .18 - .05, sy, sz + .008], [cw * .18 + .05, sy, sz + .008], .012, .012, 8);
    // basket of wool at the foot
    mb.lathe({ m: 'int_t_wicker' }, -X + .2, .13, [[0, .008], [.11, .008], [.145, .17], [.135, .17], [.1, .02]], 20); const C = [0xb8442c, 0xe0a83c, 0x2f6f73, 0xe9dfc8, 0x7a2f4a, 0x4f7a4a]; for (let i = 0; i < 7; i++) { const a = i * 2.4, q = i ? .07 : 0; mb.soft(linen(C[i % 6]), -X + .2 + Math.sin(a) * q, .16 + (i ? 0 : .045) + r.range(0, .02), .13 + Math.cos(a) * q, .045, .045, .045, { r: .043, n: 2 }); }
  } };
}
export const skeins = (n: number, seed: number): Draw => mb => {
  const r = new Rng(seed), C = [0x7a2430, 0xb8442c, 0xdf8a35, 0xe9c25a, 0xe9dfc8, 0x8fae6b, 0x3f7a5a, 0x2f6f83, 0x34507d, 0x6a4a7a], w = n * .1; mb.box({ ...FN.light, turn: 1 }, -w / 2 - .03, .17, 0, w / 2 + .03, .215, .02, 47, { bevel: .003 });
  for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * .1, f = linen(C[(i + seed) % C.length]), l = r.range(.3, .4); mb.cyl(FN.light, [x, .192, .02], [x, .197, .075], .008, .007, 7, 2); for (const s of [-1, 1]) mb.pipe(f, round<V3>([[x, .205, .05], [x + s * .022, .175, .05], [x + s * .03, .19 - l * .5, .046], [x + s * .022, .19 - l * .93, .046], [x, .19 - l, .046]], 3), .0185, 9); mb.cyl(matte(0xf0e8d6), [x, .19 - l * .52, .046], [x, .19 - l * .44, .046], .044, .044, 10, 0); }
};

// ---------------------------------------------------------------- night sky
export function telescope(seed: number): Piece {
  return { id: 'telescopio', w: .78, d: .78, h: 1.62, surf: PS.metal, occ: .25, col: [[-.13, 0, -.13, .13, 1.3, .13]], make: mb => {
    tripod(mb, FN.light, 0, 0, .98, .35, .017); mb.cyl(FN.black, [0, .92, 0], [0, 1.06, 0], .035, .03, 14); mb.lathe(FN.black, 0, 0, [[0, .5], [.12, .5], [.12, .512], [0, .512]], 14);
    const u: V3 = [0, .56, .83], o: V3 = [0, 1.18, 0], A = (t: number): V3 => [o[0] + u[0] * t, o[1] + u[1] * t, o[2] + u[2] * t]; const W = gloss(0xe9e6dc); mb.cyl(FN.black, [0, 1.05, 0], [0, 1.17, 0], .02, .045, 12); mb.cyl(W, A(-.33), A(.34), .052, .052, 24, 1); mb.cyl(gloss(0x24405e), A(.34), A(.5), .062, .062, 24, 0); mb.cyl({ m: 'int_gloss', t: [.02, .03, .08] }, A(.42), A(.424), .06, .06, 22, 2); for (const t of [-.08, .1]) mb.cyl(BRASS, A(t), A(t + .02), .056, .056, 24);
    mb.cyl(FN.black, A(-.42), A(-.33), .022, .03, 14); const e = A(-.42); mb.cyl(FN.black, e, [e[0], e[1] + .085, e[2] - .045], .017, .019, 12); const f = A(-.2); mb.cyl(FN.black, [f[0] + .02, f[1] + .078, f[2] - .05], [f[0] + .02, f[1] + .17, f[2] + .09], .013, .016, 11); void seed;
  } };
}
export const starChart = (R: number, seed: number): Draw => mb => {
  const r = new Rng(seed); mb.box(matte(0x14233c), -R - .06, -R - .13, 0, R + .06, R + .06, .006, 47); const L = flat(0x6f8fb5), ring = (q: number) => { for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, b = (i + 1) / 40 * TAU; mb.quad(L, [Math.cos(a) * q, Math.sin(a) * q, .0068], [Math.cos(a) * (q + .003), Math.sin(a) * (q + .003), .0068], [Math.cos(b) * (q + .003), Math.sin(b) * (q + .003), .0068], [Math.cos(b) * q, Math.sin(b) * q, .0068]); } }; for (const k of [.33, .66, 1]) ring(R * k); for (let i = 0; i < 6; i++) { const a = i * TAU / 12, c = Math.cos(a), s = Math.sin(a); mb.quad(L, [-c * R - s * .001, -s * R + c * .001, .0066], [-c * R + s * .001, -s * R - c * .001, .0066], [c * R + s * .001, s * R - c * .001, .0066], [c * R - s * .001, s * R + c * .001, .0066]); }
  const star = (x: number, y: number, q: number) => mb.cyl(flat(0xfff3d0), [x, y, .006], [x, y, .0085], q, q, 6, 2); for (let i = 0; i < (mb.q ? 90 : 20); i++) { const a = r.next() * TAU, q = Math.sqrt(r.next()) * R * .97; star(Math.cos(a) * q, Math.sin(a) * q, r.range(.0014, .0036)); }
  const join = (P0: [number, number][]) => { P0.forEach(([x, y], i) => { star(x * R, y * R, .006); if (!i) return; const [a, b] = P0[i - 1], dx = x - a, dy = y - b, l = Math.hypot(dx, dy) || 1, nx = -dy / l * .0014, ny = dx / l * .0014; mb.quad(flat(0xe0b65a), [a * R + nx, b * R + ny, .0074], [a * R - nx, b * R - ny, .0074], [x * R - nx, y * R - ny, .0074], [x * R + nx, y * R + ny, .0074]); }); };
  join([[.02, -.42], [.03, -.62]]); join([[-.12, -.53], [.13, -.5]]); join([[-.55, .1], [-.4, .2], [-.3, .12], [-.18, .16], [-.12, .02], [-.2, -.08], [-.34, 0]]); join([[.3, .45], [.42, .3], [.6, .34], [.52, .55], [.3, .45]]); text(mb, 'CIELO DEL SUR', 0, -R - .085, .0078, .034, { f: 's', c: [.85, .8, .62], al: 0, sp: .15 });
};

// ---------------------------------------------------------------- on the air
export const foam = (nx: number, ny: number, c: number): Draw => mb => {
  const s = .3, f = matte(c), g = matte(0x2b2f33); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x0 = (i - nx / 2) * s, y0 = (j - ny / 2) * s, F = (i + j) % 2 ? f : g, v = (i + j) % 2 === 0; mb.box(F, x0 + .004, y0 + .004, 0, x0 + s - .004, y0 + s - .004, .012, 15); const n = 5, k = (s - .008) / n; for (let q = 0; q < n; q++) { const a = .004 + q * k, m = a + k / 2, b = a + k, A = (u: number, t: number, z: number): V3 => v ? [x0 + u, y0 + t, z] : [x0 + s - t, y0 + u, z]; const l = .004, h = s - .004; mb.quad(F, A(a, l, .012), A(m, l, .045), A(m, h, .045), A(a, h, .012)); mb.quad(F, A(m, l, .045), A(b, l, .012), A(b, h, .012), A(m, h, .045)); } }
};
export const onAir = (s = 'AL AIRE'): Draw => mb => {
  mb.box(FN.black, -.21, -.075, 0, .21, .075, .055, 63, { bevel: .006 }); lit(mb, .55, () => mb.box({ m: 'int_led', t: [1, .06, .04] }, -.195, -.06, .055, .195, .06, .0565, 32)); text(mb, s, 0, -.03, .0578, .062, { f: 's', c: [1, .95, .9], al: 0, lit: .9, max: .36 });
};
/** desk of somebody who talks to people at night: arm with microphone, small mixer */
export function radioDesk(w: number, wood: Fin, seed: number): Piece {
  const D = P.desk({ w, d: .62, top: wood, leg: FN.iron, body: FN.white, side: 1 });
  return { ...D, id: 'cabina', sup: [{ y: .745, x0: -w / 2 + .05, x1: w * .1, z0: -.22, z1: .12, clear: .5 }], make: mb => {
    D.make(mb); const y = .745, x = w * .28; mb.box(FN.graph, x - .15, y, -.16, x + .15, y + .045, .1, 63, { bevel: .004 }); for (let i = 0; i < 6; i++) { const X = x - .12 + i * .042; mb.box(FN.black, X - .002, y + .045, -.02, X + .002, y + .0455, .085, 8); mb.box(FN.ceramic, X - .008, y + .045, .01 + i % 3 * .02, X + .008, y + .057, .028 + i % 3 * .02, 59); for (let j = 0; j < 3; j++) mb.cyl(gloss([0xc4302a, 0x2f74c0, 0xe0b24a][j]), [X, y + .045, -.13 + j * .032], [X, y + .06, -.13 + j * .032], .0085, .007, 8, 2); } lit(mb, .7, () => { for (let i = 0; i < 6; i++) mb.box(LED([.2, 1, .35]), x + .134, y + .0453, .06 - i * .018, x + .144, y + .0465, .072 - i * .018, 8); });
    const b: V3 = [-w / 2 + .06, y, -.26]; mb.cyl(FN.iron, b, [b[0], y + .06, b[2]], .022, .018, 12); mb.pipe(FN.iron, [[b[0], y + .05, b[2]], [b[0] + .05, y + .5, b[2] + .02], [b[0] + .43, y + .38, .0]], .008, 7); const m: V3 = [b[0] + .46, y + .33, .03]; mb.cyl(FN.steel, [m[0], m[1] - .02, m[2] - .06], [m[0], m[1] - .02, m[2] + .07], .031, .031, 18); mb.cyl(FN.black, [m[0], m[1] - .02, m[2] + .06], [m[0], m[1] - .02, m[2] + .11], .034, .03, 18); mb.cyl(FN.black, [m[0], m[1] - .02, m[2] + .15], [m[0], m[1] - .02, m[2] + .153], .062, .062, 22); mb.pipe(FN.black, [[m[0], m[1] - .02, m[2] + .0], [m[0] + .07, m[1] - .05, m[2] + .06], [m[0] + .055, m[1] - .03, m[2] + .15]], .0025, 5);
    void seed;
  } };
}

// ---------------------------------------------------------------- everyday company
/** scratching post with a basket on top */
export const catTree = (c: number): Piece => ({ id: 'rascador', w: .46, d: .4, h: 1.12, surf: PS.fabric, occ: .45, col: [[-.2, 0, -.18, .2, .06, .18], [-.06, 0, -.06, .06, 1, .06]], make: mb => {
  const t: Fin = { m: 'int_t_terry', t: P.rgb(c).map(v => Math.min(1, v * 1.5)) as Tint }; mb.box(t, -.22, 0, -.19, .22, .045, .19, 63, { bevel: .01 }); mb.cyl({ m: 'int_t_rope', k: 3 }, [0, .045, 0], [0, .98, 0], .045, .045, 16, 0); mb.box(t, -.02, .52, -.17, .22, .555, .13, 63, { bevel: .01 }); mb.lathe(t, 0, 0, [[0, .98], [.17, .98], [.2, 1.1], [.17, 1.12], [.145, 1.02], [0, 1.01]], 22); mb.pipe({ m: 'int_t_rope' }, [[.2, .54, .1], [.2, .42, .11], [.2, .34, .105]], .002, 4); mb.soft(gloss(0xc4412e), .2, .32, .105, .02, .02, .02, { r: .019, n: 1 });
} });
export const petBowls = (c: number, label: string): Piece => ({ id: 'platos', w: .46, d: .26, h: .07, surf: PS.ceramic, occ: 0, col: false, make: mb => {
  mb.box(gloss(c), -.225, 0, -.12, .225, .006, .12, 59); for (const s of [-1, 1]) { mb.lathe(FN.ceramic, s * .105, 0, [[.085, .006], [.075, .055], [.068, .055], [.055, .016], [0, .016]], 20); mb.lathe(s < 0 ? { m: 'int_gloss', t: [.3, .42, .46] } : matte(0x7a4a2a), s * .105, 0, [[.066, .043], [0, s < 0 ? .044 : .05]], 16); } void label;
} });
export const petBed = (c: number): Piece => ({ id: 'cama_mascota', w: .74, d: .6, h: .2, surf: PS.fabric, occ: .8, col: [[-.36, 0, -.29, .36, .16, .29]], make: mb => {
  const f = linen(c), n = 14; for (let i = 0; i < n; i++) { const a = i / n * TAU + .22; if (Math.cos(a) > .93) continue; mb.soft(f, Math.sin(a) * .3, .085, Math.cos(a) * .23, .088, .078, .065, { r: .06, puff: .01, ry: a, n: 1 }); } mb.soft(linen(0xe6dcc6), 0, .06, .01, .27, .05, .2, { r: .04, puff: .03, n: 2 }); mb.soft(gloss(0xc4412e), .14, .13, .07, .032, .032, .032, { r: .03, n: 1 });
} });
/** jigsaw with a third of the pieces still missing */
export const jigsaw = (id: string, seed: number) => (mb: MeshB, x: number, z: number) => {
  const r = new Rng(seed), n = 9, m = 6, s = .036, R = rectOf(id) ?? [0, 0, 1, 1], f = R && id.includes(':') ? picFin(id) : { m: 'int_art_' + id }; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const edge = !i || !j || i === n - 1 || j === m - 1, here = edge || r.next() < .62 - i * .045; let X = x + (i - n / 2 + .5) * s, Z = z + (j - m / 2 + .5) * s, a = 0; if (!here) { if (r.next() < .45) continue; X = x + (r.next() < .5 ? -1 : 1) * r.range(.19, .24); Z = z + r.range(-.12, .12); a = r.next() * 6; }
    const c = Math.cos(a), q = Math.sin(a), h = s / 2 - .0006, p = (u: number, v: number, y = .003): V3 => [X + u * c + v * q, y, Z - u * q + v * c]; const U = (k: number) => R[0] + (R[2] - R[0]) * k / n, V = (k: number) => R[1] + (R[3] - R[1]) * k / m; mb.pic(f, p(-h, h), p(h, h), p(h, -h), p(-h, -h), [U(i), V(j), U(i + 1), V(j + 1)]); if (mb.q) mb.quad(FN.paper, p(-h, h, 0), p(h, h, 0), p(h, h), p(-h, h));
  }
};
