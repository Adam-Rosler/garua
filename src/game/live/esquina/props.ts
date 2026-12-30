import type { MeshData, ModelHandle } from '../../../gfx/scene';
import type { Game } from '../../game';
import { box, lathe, put, ring, rod, sheet } from '../../dressing';
import type { V3Like } from '../../../core/types';
import { quat } from '../../../core/math';
import { carnation, daisy, dice, frame, gladiolus, INK, leaf, Posy, rose, spray, type Level } from './bloom';

type RGB = [number, number, number];
type MatFn = (name: string, col: RGB, rough: number, metal?: number, extra?: any) => number;

const modelCache = new WeakMap<object, Map<string, ModelHandle>>();

function reg(g: Game, id: string, make: (M: MatFn) => MeshData[], dist = 85): ModelHandle | null {
  const gfx: any = g.ctx.gfx;
  if (!gfx?.scene?.registerModel) return null;
  let map = modelCache.get(gfx.scene);
  if (!map) {
    map = new Map();
    modelCache.set(gfx.scene, map);
  }
  const existing = map.get(id);
  if (existing) return existing;
  const M: MatFn = (n, c, rough, metal = 0, x = {}) =>
    gfx.mats.define({ name: 'esquina/' + n, baseColor: [...c, 1], roughness: rough, metalness: metal, ...x });
  const h = gfx.scene.registerModel('esquina/' + id, [make(M)], [dist]);
  map.set(id, h);
  return h;
}

/** Three levels of one small prop. All surfaces are double sided and take their colour from the vertices, so each level is one draw. */
function levels(g: Game, id: string, dist: [number, number, number], make: (b: Posy, k: Level, M: (n: string, rough: number, x?: any) => number) => void): ModelHandle | null {
  const gfx: any = g.ctx.gfx;
  if (!gfx?.scene?.registerModel) return null;
  let map = modelCache.get(gfx.scene);
  if (!map) modelCache.set(gfx.scene, map = new Map());
  const existing = map.get(id);
  if (existing) return existing;
  const M = (n: string, rough: number, x: any = {}) => gfx.mats.define({ name: 'esquina/' + n, baseColor: [1, 1, 1, 1], roughness: rough, metalness: 0, doubleSided: true, ...x });
  const lods = ([0, 1, 2] as Level[]).map(k => { const b = new Posy(); make(b, k, M); return [b.mesh()]; });
  const h = gfx.scene.registerModel('esquina/' + id, lods, dist);
  map.set(id, h);
  return h;
}

/** Clown's felt hat with a striped band and a big felt flower. The origin is the crown of the head: the hat is pulled down over the hair. */
export function clownHatModel(g: Game, variant = 0): ModelHandle | null {
  const v = variant % 3;
  const [felt, petal, heart] = ([
    [[0.012, 0.07, 0.42], [0.62, 0.015, 0.02], [0.85, 0.55, 0.02]],
    [[0.5, 0.012, 0.02], [0.86, 0.6, 0.03], [0.02, 0.22, 0.42]],
    [[0.2, 0.012, 0.26], [0.05, 0.42, 0.16], [0.88, 0.5, 0.02]],
  ] as RGB[][])[v];
  const stripes: RGB[] = [[0.6, 0.015, 0.02], [0.85, 0.3, 0.015], [0.86, 0.62, 0.03], [0.05, 0.36, 0.08], [0.02, 0.13, 0.5]];
  return levels(g, `clown_hat_${v}`, [5, 16, 70], (b, k, M) => {
    const cloth = M('felt', 0.93), n = k ? (k === 1 ? 12 : 7) : 32, dark = felt.map(c => c * 0.35);
    // a head is longer than wide; soft dents keep the felt from looking turned on a lathe
    const wall = (r: number, y: number, u: number, dent = 0) => {
      const a = -u * Math.PI * 2, q = r * (1 + dent * Math.sin(a * 3 + 0.8) + dent * 0.6 * Math.sin(a * 5 + 2));
      return [Math.cos(a) * q * 0.93, y + dent * 0.12 * Math.sin(a * 2 + 1), Math.sin(a) * q * 1.1] as RGB;
    };
    // brim: rolled up at the sides, down in front and behind
    const brim: [number, number][] = k ? [[0.094, -0.052], [0.158, -0.05]] : [[0.094, -0.056], [0.112, -0.057], [0.138, -0.056], [0.157, -0.049], [0.162, -0.044], [0.158, -0.042], [0.138, -0.051], [0.1, -0.052]];
    b.sheet(n, brim.length - 1, cloth, (u, w) => {
      const [r, y] = brim[Math.round(w * (brim.length - 1))], a = -u * Math.PI * 2, p = wall(r, y, u);
      p[1] += Math.max(0, r - 0.1) * (0.42 * Math.cos(a) ** 2 - 0.22 * Math.sin(a) ** 2);
      return { p, c: felt, sky: r < 0.115 ? 0.6 : 1 };
    }, true);
    const crown: [number, number][] = k ? [[0.098, -0.052], [0.1, 0.06], [0.07, 0.078], [0.0005, 0.076]] : [[0.098, -0.053], [0.0975, -0.01], [0.098, 0.03], [0.103, 0.056], [0.104, 0.068], [0.098, 0.077], [0.075, 0.079], [0.04, 0.073], [0.0005, 0.071]];
    b.sheet(n, crown.length - 1, cloth, (u, w) => { const i = Math.round(w * (crown.length - 1)), [r, y] = crown[i]; return { p: wall(r, y, u, r > 0.02 ? 0.014 * smoothStep(-0.02, 0.06, y) : 0), c: felt, sky: i ? 1 : 0.6 }; }, true);
    // inside, seen from below
    if (!k) b.sheet(n, 1, cloth, (u, w) => ({ p: wall(0.0935, w ? 0 : -0.056, u), c: dark, sky: 0.3 }), true);
    if (k === 2) { b.sheet(n, 1, cloth, (u, w) => ({ p: wall(0.103, w ? -0.012 : -0.05, u), c: stripes[2] }), true); return; }
    stripes.forEach((c, i) => b.sheet(n, 1, cloth, (u, w) => ({ p: wall(0.1015 + (k ? 0.001 : 0), -0.0505 + (i + w) * 0.0076, u), c, sky: 0.7 + i * 0.07 }), true));
    // felt flower sewn on at the side of the front
    const f = frame([0.028, 0.026, k ? 0.1035 : 0.1115], [0.24, 0.05, 1], 0.3), put3 = (x: number, y: number, z: number): RGB => [0, 1, 2].map(i => f.o[i] + f.x[i] * x + f.y[i] * y + f.z[i] * z) as RGB, m = k ? 10 : 30;
    const lobed = (u: number) => 0.021 + 0.011 * Math.abs(Math.cos(u * Math.PI * 5));
    b.sheet(m, k ? 1 : 2, cloth, (u, w) => { const a = u * Math.PI * 2, r = (w < 1 ? 1 : 0.02) * lobed(u); return { p: put3(Math.cos(a) * r, w === 0 ? 0 : 0.0045, Math.sin(a) * r), c: petal }; }, true);
    b.sheet(k ? 5 : 12, 2, cloth, (u, w) => { const a = u * Math.PI * 2, r = [0.0095, 0.0085, 0.0005][Math.round(w * 2)]; return { p: put3(Math.cos(a) * r, [0.004, 0.008, 0.0088][Math.round(w * 2)], Math.sin(a) * r), c: heart }; }, true);
  });
}
const smoothStep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Red foam ball with the slit that grips the nose, seated on the tip. */
export function clownNoseModel(g: Game): ModelHandle | null {
  return levels(g, 'clown_nose', [4, 12, 40], (b, k, M) => {
    const foam = M('foam', 0.86), n = [18, 8, 5][k], m = [10, 5, 3][k], r = 0.0205;
    b.sheet(n, m, foam, (u, v) => { const a = -u * Math.PI * 2, t = v * Math.PI; return { p: [Math.cos(a) * Math.sin(t) * r, -Math.cos(t) * r * 0.96, Math.sin(a) * Math.sin(t) * r * 0.94], c: [0.6, 0.012, 0.014], sky: 0.72 + 0.28 * v }; }, true);
  });
}

/** Oversized cloth bow tie: two gathered loops and a knot, dotted. */
export function clownBowTieModel(g: Game, variant = 0): ModelHandle | null {
  const v = variant % 3;
  const [cloth, dot] = ([[[0.52, 0.012, 0.03], [0.86, 0.66, 0.05]], [[0.012, 0.14, 0.5], [0.85, 0.84, 0.8]], [[0.8, 0.36, 0.015], [0.04, 0.3, 0.12]]] as RGB[][])[v];
  return levels(g, `clown_bowtie_${v}`, [5, 14, 60], (b, k, M) => {
    const satin = M('satin', 0.58), nu = [8, 3, 2][k], nv = [12, 4, 2][k];
    for (const s of [-1, 1]) {
      // one loop: front and back meet at the upper and lower edge; folds run out of the knot
      const on = (u: number, w: number, side: number): RGB => {
        const x = 0.008 + u * 0.082, q = w * 2 - 1, high = 0.013 + 0.03 * Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.55) - 0.004 * smoothStep(0.85, 1, u), full = Math.sqrt(Math.max(0, 1 - q * q)) * (0.007 + 0.012 * Math.sin(u * Math.PI * 0.85)), fold = k ? 0 : Math.cos(q * Math.PI * 2.5) * 0.0032 * (1 - u) ** 1.2;
        return [s * (x - 0.007 * q * q * u), q * high - 0.006 * u, 0.012 + side * full + fold + 0.004 * Math.sin(u * 3)];
      };
      for (const side of [1, -1]) if (k < 2 || side > 0) b.sheet(nu, nv, satin, (u, w) => ({ p: on(u, w, side), c: cloth.map(c => c * (0.55 + 0.45 * Math.min(1, u * 2.4))), sky: 0.6 + 0.4 * Math.min(1, u * 2) }));
      if (!k) for (const [du, dw] of [[0.36, 0.3], [0.4, 0.72], [0.62, 0.5], [0.8, 0.22], [0.84, 0.78]]) {
        b.sheet(10, 1, satin, (u, w) => { const a = u * Math.PI * 2, r = w ? 0 : 0.06, p = on(du + Math.cos(a) * r, dw + Math.sin(a) * r * 1.15, 1); p[2] += 0.0008; return { p, c: dot }; }, true);
      }
    }
    b.sheet(k ? 6 : 12, k ? 2 : 4, satin, (u, w) => { const a = -u * Math.PI * 2, q = w * 2 - 1, r = 0.0125 * (1 - 0.25 * q * q); return { p: [Math.cos(a) * r, q * 0.0155, 0.014 + Math.sin(a) * r * 0.95], c: cloth.map(c => c * (1 - 0.2 * Math.abs(q))) }; }, true);
  });
}

/** Long balloon twisted into a dog. The fist closes round the trunk, which lies along +z. */
export function balloonDogModel(g: Game, variant = 0): ModelHandle | null {
  const v = variant % 3, col = ([[0.8, 0.2, 0.012], [0.04, 0.38, 0.62], [0.72, 0.04, 0.2]] as RGB[])[v];
  return levels(g, `balloon_dog_${v}`, [5, 14, 45], (b, k, M) => {
    const latex = M('latex', 0.17, { clearcoat: 0.8 }), sides = [12, 6, 4][k], n = [8, 4, 2][k], pinch = col.map(c => c * 0.6);
    /** a bubble between two twists: full in the middle, tight at both ends */
    const bubble = (a: RGB, c: RGB, r: number, end = 0.2) => {
      const f = frame(a, [c[0] - a[0], c[1] - a[1], c[2] - a[2]]), L = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]), cap = Math.min(0.5, r * 1.15 / L);
      const prof = Array.from({ length: n + 1 }, (_, i) => { const t = 0.5 - 0.5 * Math.cos((i / n) * Math.PI), e = Math.min(1, Math.min(t, 1 - t) / cap); return [Math.max(i === n ? end * r : 0.14 * r, r * Math.sqrt(1 - (1 - e) ** 2)), t * L] as [number, number]; });
      b.turn(f, prof, sides, latex, i => i && i < n ? col : pinch, i => i && i < n ? 1 : 0.55);
    };
    bubble([0, 0, -0.056], [0, 0, 0.056], 0.0205);
    for (const s of [-1, 1]) {
      bubble([s * 0.01, -0.002, 0.057], [s * 0.021, -0.088, 0.066], 0.0165);
      bubble([s * 0.01, -0.002, -0.057], [s * 0.021, -0.088, -0.064], 0.0165);
      bubble([s * 0.005, 0.071, 0.086], [s * 0.024, 0.122, 0.07], 0.0145);
    }
    bubble([0, 0.004, 0.059], [0, 0.068, 0.084], 0.0165);
    bubble([0, 0.072, 0.089], [0, 0.063, 0.146], 0.0175, 0.24);
    bubble([0, 0.004, -0.059], [0, 0.082, -0.092], 0.0125, 0.3);
    if (!k) {
      bubble([0, 0.081, -0.0915], [0, 0.099, -0.099], 0.006, 0.4); // the end that was not blown up
      b.tube([[0, 0.063, 0.1455], [0, 0.0615, 0.151], [0.001, 0.059, 0.156]], 0.0022, 0.0042, 6, latex, pinch); // knot
    }
  });
}

/** Sculpted circus juggling club (bright body, white handle, metallic trim band, black knob). */
export function jugglingClubModel(g: Game, colorIdx: number): ModelHandle | null {
  const bodies: RGB[] = [
    [0.9, 0.09, 0.07],
    [0.95, 0.75, 0.04],
    [0.05, 0.45, 0.88],
  ];
  const col = bodies[colorIdx % bodies.length];
  return reg(g, `juggle_club_${colorIdx % bodies.length}`, M => {
    const body = M(`club_b_${colorIdx}`, col, 0.26, 0.05, { clearcoat: 0.85 });
    const handle = M('club_handle', [0.92, 0.91, 0.88], 0.45);
    const knob = M('club_knob', [0.04, 0.04, 0.05], 0.55);
    const tape = M('club_gold', [0.92, 0.72, 0.14], 0.25, 0.85);
    return [
      // Black rubber knob at base (y = -0.22 .. -0.19)
      lathe([[0.001, -0.22], [0.022, -0.215], [0.024, -0.195], [0.013, -0.19]], 14, knob),
      // White wrapped handle (y = -0.19 .. 0.02)
      lathe([[0.012, -0.19], [0.013, -0.06], [0.02, 0.02], [0.018, 0.025]], 14, handle),
      // Gold decorative ring (y = 0.015 .. 0.042)
      lathe([[0.021, 0.015], [0.032, 0.028], [0.036, 0.042], [0.021, 0.042]], 16, tape),
      // Bright glossy club body (y = 0.04 .. 0.24)
      lathe([[0.034, 0.04], [0.052, 0.10], [0.056, 0.165], [0.044, 0.215], [0.022, 0.238], [0.001, 0.242]], 18, body),
    ];
  }, 90);
}

/** Upturned clown tip hat / colourful bucket sitting on the staging curb with shiny coins inside. */
export function tipHatModel(g: Game): ModelHandle | null {
  return reg(g, 'tip_hat', M => {
    const blue = M('tip_blue', [0.06, 0.24, 0.66], 0.55);
    const gold = M('tip_gold', [0.88, 0.68, 0.12], 0.28, 0.85);
    const coin = M('tip_coin', [0.92, 0.76, 0.22], 0.22, 0.95);
    const out: MeshData[] = [
      lathe([[0.002, 0.0], [0.11, 0.0], [0.145, 0.17], [0.195, 0.18], [0.195, 0.192], [0.135, 0.185], [0.102, 0.02], [0.002, 0.02]], 24, blue),
      lathe([[0.125, 0.075], [0.133, 0.075], [0.141, 0.11], [0.131, 0.11]], 24, gold),
    ];
    for (let i = 0; i < 6; i++) {
      const a = i * 1.1;
      const r = 0.02 + (i % 3) * 0.025;
      out.push(put(lathe([[0.001, 0], [0.016, 0], [0.016, 0.004], [0.001, 0.004]], 10, coin), [Math.cos(a) * r, 0.022 + (i % 2) * 0.003, Math.sin(a) * r]));
    }
    return out;
  }, 65);
}

/** Where these things sit on a body: socket and offset in its frame. */
export const WORN = {
  bow: ['chest', [0, 0.1, -0.012]], bowF: ['chest', [0, 0.13, -0.055]],
  dog: ['grip_l', [0, 0.055, 0.062]], bouquet: ['grip_l', [0, 0.06, 0]],
} as const;

/** How the costume sits on each head of CLOWN_AVATARS, in that order, measured on the heads: the smallest hat that goes round all of the hair, and the ball where it hides the tip of the nose. */
export const FIT: readonly { hat: V3Like; size: number; nose: V3Like }[] = [
  { hat: [0, 0, 0.002], size: 1.02, nose: [0, 0.038, 0.038] }, { hat: [0, 0, -0.02], size: 1.18, nose: [0, 0.032, 0.025] },
  { hat: [0, 0, 0], size: 1.12, nose: [0, 0.038, 0.02] }, { hat: [0, -0.008, -0.002], size: 1.01, nose: [0, 0.041, 0.028] },
];

/** The left hand holds something up in front of the chest, thumb on top. Call every frame; `on` = false lets go. `lead` is the way the body goes until it is drawn. */
export function holdUp(a: any, on: boolean, lead: V3Like = [0, 0, 0]) {
  const mine = a.heldUp ?? null;
  if (!on || (a.ikL && a.ikL !== mine)) { // done, or the hand is busy with something else
    if (mine) { if (a.ikL === mine) a.ikL = null; a.ikLq = null; if (a.grasp?.[0] === 'fore') a.grasp[0] = null; a.heldUp = null; }
    return;
  }
  const s = a.scale ?? 1, f = 0.27 * s, l = 0.13 * s, y = a.yaw ?? 0;
  a.ikL = a.heldUp = [a.pos[0] + Math.sin(y) * f + Math.cos(y) * l + lead[0], a.pos[1] + 1.03 * s + lead[1], a.pos[2] + Math.cos(y) * f - Math.sin(y) * l + lead[2]];
  a.ikLq = quat.euler([0, 0, 0, 1], y - 0.35, -0.15, 0);
  if (a.grasp) a.grasp[0] = 'fore';
}

type Stem = (t: number) => RGB;
/** stem that leans out over the rim and bends with the weight of the flower */
function stalk(foot: RGB, head: RGB, bend: number): Stem {
  return t => { const q = t ** (1 + bend); return [foot[0] + (head[0] - foot[0]) * q, foot[1] + (head[1] - foot[1]) * t, foot[2] + (head[2] - foot[2]) * q]; };
}
/** direction in which a stem ends */
const tip = (P: Stem): RGB => { const a = P(0.9), c = P(1); return [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; };

/** Street seller's plastic bucket with water: 0 = roses, 1 = daisies, 2 = gladioli and carnations. */
export function flowerBucketModel(g: Game, variant: 0 | 1 | 2): ModelHandle | null {
  return levels(g, `flower_bucket_${variant}`, [6, 22, 90], (b, k, M) => {
    const rnd = dice(7100 + variant * 31), petal = M('petal', 0.62), green = M('green', 0.55), plastic = M('plastic', 0.42), water = M('water', 0.62);
    const pail = ([[0.72, 0.71, 0.66], [0.018, 0.1, 0.34], [0.02, 0.2, 0.1]] as RGB[])[variant], lo = pail.map(c => c * 0.8), n = [28, 12, 7][k], base = frame([0, 0, 0], [0, 1, 0]);
    // outside, lip and inside in one skin; two stiffening ribs under the lip
    const wall: [number, number][] = k ? [[0.128, 0], [0.171, 0.345], [0.18, 0.35], [0.176, 0.37], [0.166, 0.366], [0.156, 0.27]] : [[0.11, 0.006], [0.126, 0], [0.13, 0.008], [0.162, 0.285], [0.167, 0.287], [0.1675, 0.294], [0.1635, 0.297], [0.168, 0.342], [0.178, 0.343], [0.1795, 0.36], [0.175, 0.366], [0.169, 0.365], [0.166, 0.35], [0.156, 0.262]];
    b.turn(base, k === 2 ? [wall[0], wall[2], wall[5]] : wall, n, plastic, i => i ? pail : lo, i => k ? (i === wall.length - 1 ? 0.35 : 1) : i < 2 ? 0.5 : i > 12 ? 0.35 : 1);
    b.turn(base, [[0.1575, 0.272], [0.0005, 0.272]], n, water, () => [0.035, 0.05, 0.035], () => 0.45);
    if (!k) { // wire handle, folded down
      const arc: RGB[] = Array.from({ length: 15 }, (_, i) => { const a = (i / 14) * Math.PI; return [Math.cos(a) * 0.182, 0.33 - Math.sin(a) * 0.15, 0.03 + Math.sin(a) * 0.162]; });
      b.tube(arc, 0.0022, 0.0022, 5, plastic, [0.42, 0.42, 0.42]);
      b.tube(arc.slice(6, 9), 0.0075, 0.0075, 7, plastic, [0.7, 0.7, 0.68]);
    }
    if (k === 2) b.turn(base, variant === 2 ? [[0.06, 0.28], [0.1, 0.6], [0.0005, 0.86]] : [[0.06, 0.28], [0.17, variant ? 0.42 : 0.5], [0.0005, variant ? 0.5 : 0.6]], 5, green, () => INK.leaf, () => 0.6);
    const root = (a: number, r: number): RGB => [Math.cos(a) * r, k ? 0.27 : 0.2, Math.sin(a) * r];
    const line = (P: Stem, r0: number, r1: number, c = INK.stem) => { const m = k ? 1 : 5; if (k < 2) b.tube(Array.from({ length: m + 1 }, (_, i) => P(i / m)), r0, r1, k ? 3 : 5, green, c.map(x => x * 0.8), c, 0.4, 0.9); };
    if (variant === 0) {
      const N = k === 2 ? 11 : k ? 13 : 17;
      for (let i = 0; i < N; i++) {
        const a = i * 2.39996 + 0.4, q = Math.sqrt(i / (N - 1)), R = 0.165 * q, P = stalk(root(a + 0.6, 0.02 + 0.1 * q), [Math.cos(a) * R, 0.655 - 0.105 * q * q + (rnd() - 0.5) * 0.04, Math.sin(a) * R], 0.5 + rnd() * 0.5), d = tip(P);
        line(P, 0.0034, 0.0028);
        rose(b, frame(P(1), [d[0] + Math.cos(a) * 0.02 * q, d[1], d[2] + Math.sin(a) * 0.02 * q], rnd() * 6), 0.037 + rnd() * 0.006, petal, green, i % 5 === 3 ? INK.pink : INK.red, k, rnd);
        if (k < 2) for (const t of k ? [0.7] : [0.52, 0.7, 0.86]) spray(b, P(t), a + (rnd() - 0.5) * 2.6, 0.06 + rnd() * 0.025, green, k, rnd, 0.35 + 0.6 * t);
        else leaf(b, P(0.75), [Math.cos(a), 0.3, Math.sin(a)], 0.1, 0.04, green, INK.leaf, k);
      }
    } else if (variant === 1) {
      const N = k === 2 ? 7 : k ? 9 : 13;
      for (let i = 0; i < N; i++) {
        const a = i * 2.39996, q = Math.sqrt(i / (N - 1)), R = 0.135 * q, P = stalk(root(a + 0.5, 0.02 + 0.09 * q), [Math.cos(a) * R, 0.53 - 0.06 * q, Math.sin(a) * R], 0.6), hue = i % 4 === 2 ? INK.yellow : i % 4 === 3 ? INK.blush : INK.white;
        line(P, 0.003, 0.0022);
        const heads = k ? (k === 1 ? 3 : 1) : 4;
        for (let j = 0; j < heads; j++) { // every stem branches into a loose head
          const g1 = a + j * 2.2 + rnd(), s = P(1), w = k === 2 ? 0 : 0.034 + rnd() * 0.02, e: RGB = [s[0] + Math.cos(g1) * w + Math.cos(a) * 0.025 * q, s[1] + 0.062 + rnd() * 0.05 - w * 0.6, s[2] + Math.sin(g1) * w + Math.sin(a) * 0.025 * q], m: RGB = [s[0] * 0.55 + e[0] * 0.45, s[1] * 0.35 + e[1] * 0.65 - 0.02, s[2] * 0.55 + e[2] * 0.45];
          if (!k) b.tube([s, m, e], 0.0017, 0.0013, 4, green, INK.stem, INK.young, 0.7, 1);
          daisy(b, frame(e, [Math.cos(g1) * 0.4 + Math.cos(a) * 0.7 * q, 1, Math.sin(g1) * 0.4 + Math.sin(a) * 0.7 * q], rnd() * 6), k === 2 ? 0.058 : 0.029 + rnd() * 0.005, petal, green, hue, k, rnd);
        }
        for (let j = 0; j < (k ? 1 : 5); j++) { const t = 0.45 + 0.55 * (j + 1) / 5, g2 = a + j * 2.1; leaf(b, P(k ? 0.8 : t), [Math.cos(g2), 0.6, Math.sin(g2)], k ? 0.11 : 0.05 + rnd() * 0.025, k ? 0.03 : 0.011, green, INK.leaf, k, 0.3, 0.35 + 0.6 * t); }
      }
    } else {
      const N = 6;
      for (let i = 0; i < N; i++) { // tall spikes at the back and round the middle
        const a = i * 1.18 + 2.7, R = 0.07 + 0.06 * (i % 2), P = stalk(root(a, 0.05), [Math.cos(a) * R * 1.35, 0.93 + (rnd() - 0.5) * 0.12, Math.sin(a) * R * 1.35], 0.9);
        line(P, 0.0046, 0.0022);
        gladiolus(b, P, Math.atan2(Math.cos(a), Math.sin(a)) + (rnd() - 0.5) * 0.8, petal, green, [INK.salmon, INK.white, INK.magenta, INK.salmon, INK.yellow, INK.white][i], k, rnd);
        if (k < 2) for (const s of k ? [1] : [-1, 1]) { const o = P(0.16), g1 = a + s * 0.9; leaf(b, [o[0], o[1] + 0.02, o[2]], [Math.cos(g1) * 0.2, 1, Math.sin(g1) * 0.2], 0.36 + rnd() * 0.08, 0.012, green, INK.leaf, k, 0.05, 0.7); }
      }
      for (let i = 0; i < 8; i++) { // carnations, short, over the rim in front
        const a = i * 0.785 + 0.2, R = 0.125 + 0.035 * (i % 2), P = stalk(root(a, 0.09), [Math.cos(a) * R, 0.5 + 0.05 * ((i * 3) % 4) * 0.5, Math.sin(a) * R], 0.8), d = tip(P);
        line(P, 0.0024, 0.0022, INK.grey);
        carnation(b, frame(P(1), [d[0] + Math.cos(a) * 0.03, d[1], d[2] + Math.sin(a) * 0.03], rnd() * 6), 0.031 + rnd() * 0.004, petal, green, [INK.red, INK.blush, INK.white, INK.red][i % 4], k, rnd);
        if (!k) for (const t of [0.4, 0.62]) for (const s of [-1, 1]) leaf(b, P(t), [Math.cos(a + s * 1.4) * 0.7, 1, Math.sin(a + s * 1.4) * 0.7], 0.055, 0.0025, green, INK.grey, k, 0.35, 0.6);
      }
    }
  });
}

/** Mixed bouquet rolled in a sheet of newspaper. The fist closes at y = -0.06, where the string is. */
export function handBouquetModel(g: Game): ModelHandle | null {
  return levels(g, 'flower_bouquet', [6, 18, 70], (b, k, M) => {
    const rnd = dice(4177), petal = M('petal', 0.62), green = M('green', 0.55), paper = M('newsprint', 0.92), n = [36, 12, 7][k], m = [7, 2, 1][k];
    const news: RGB = [0.6, 0.585, 0.53], ink: RGB = [0.13, 0.13, 0.135];
    // a square sheet rolled into a cone: its corners stand up behind the flowers, one edge laps over in front
    const cone = (u: number, v: number, lift = 0): RGB => {
      const a = (u * 1.14 - 0.07) * Math.PI * 2 - Math.PI * 0.5, lap = 0.0035 * u, back = 0.5 - 0.5 * Math.cos(a - Math.PI * 0.5), top = 0.15 + 0.075 * (1 - back) + 0.02 * Math.cos(a * 3 + 0.6), y = -0.115 + (top + 0.115) * v, t = Math.max(0, (y + 0.06) / 0.25);
      const r = 0.0235 + 0.092 * t ** 1.12 + (y < -0.06 ? (-0.06 - y) * 0.12 : 0) + lap + lift + (k ? 0 : Math.sin(a * 7 + v * 2) * 0.0022 * (0.3 + v) + Math.sin(a * 4 - 1) * 0.005 * v * v);
      return [Math.cos(a) * r, y, Math.sin(a) * r];
    };
    b.sheet(n, m, paper, (u, v) => ({ p: cone(u, v), c: news, sky: 0.7 + 0.3 * v }));
    if (!k) { // columns of print, a headline and two photographs
      // on the facets of the sheet itself, so that no line sinks into a fold; u in steps of the sheet
      const on = (i: number, v: number): RGB => { const q = Math.min(m - 1, Math.floor(v * m)), f = v * m - q, A = cone(i / n, q / m, 0.0011), B = cone(i / n, (q + 1) / m, 0.0011); return [0, 1, 2].map(j => A[j] + (B[j] - A[j]) * f) as RGB; };
      const bar = (i0: number, w: number, v0: number, h: number, c: RGB) => b.sheet(w, 1, paper, (u, v) => ({ p: on(i0 + Math.round(u * w), v0 + h * v), c }));
      for (let col = 0; col < 7; col++) {
        const i0 = 1 + col * 5, photo = col % 3 === 1, top = photo ? 0.6 : 0.79;
        if (col % 2 === 0) for (const [i, w] of [[0, 4], [1, 3]]) bar(i0, w, 0.9 - i * 0.045, 0.022, [0.03, 0.03, 0.032]);
        if (photo) bar(i0, 4, 0.64, 0.2, [0.24, 0.235, 0.22]);
        for (let i = 0; top - i * 0.021 > 0.4; i++) bar(i0, i % 6 === 5 ? 2 : 4, top - i * 0.021, 0.0075, ink);
      }
    }
    // string and stems below the fist
    if (k < 2) for (let i = 0; i < (k ? 1 : 3); i++) b.turn(frame([0, -0.027 + i * 0.0034, 0], [0, 1, 0]), [[0.0345 + i * 0.001, -0.0018], [0.0372 + i * 0.001, 0], [0.0345 + i * 0.001, 0.0018]], k ? 8 : 16, paper, () => [0.42, 0.27, 0.11]);
    for (let i = 0; i < (k ? 3 : 11); i++) { const a = i * 2.4, r = 0.004 + 0.013 * Math.sqrt(i / 11); b.tube([[Math.cos(a) * r, -0.1, Math.sin(a) * r], [Math.cos(a + 0.3) * r * 1.35, -0.155 - rnd() * 0.035, Math.sin(a + 0.3) * r * 1.35]], 0.0029, 0.0029, k ? 3 : 5, green, INK.stem, INK.young); }
    const kinds = ['r', 'c', 'r', 'd', 'r', 'd', 'c', 'r', 'd', 'c', 'r', 'd', 'd'];
    kinds.forEach((kind, i) => {
      const a = i * 2.39996 + 1, q = Math.sqrt(i / (kinds.length - 1)), R = (kind === 'd' ? 0.076 : 0.094) * q, o: RGB = [Math.cos(a) * R, 0.232 - 0.055 * q * q + (rnd() - 0.5) * 0.02, Math.sin(a) * R + 0.004], d: RGB = [Math.cos(a) * 0.62 * q, 1, Math.sin(a) * 0.62 * q], f = frame(o, d, rnd() * 6);
      if (k < 2) b.tube([[o[0] * 0.35, 0.03, o[2] * 0.35], [o[0] * 0.8, 0.13, o[2] * 0.8], o], 0.003, 0.0026, k ? 3 : 5, green, INK.stem, INK.stem, 0.3, 0.8);
      if (kind === 'r') rose(b, f, 0.034 + rnd() * 0.004, petal, green, i % 4 === 2 ? INK.pink : INK.red, k, rnd);
      else if (kind === 'c') carnation(b, f, 0.03, petal, green, i % 2 ? INK.blush : INK.white, k, rnd);
      else { daisy(b, f, 0.027, petal, green, INK.white, k, rnd); if (!k) daisy(b, frame([o[0] * 0.62 + Math.cos(a + 1.4) * 0.022, o[1] + 0.006, o[2] * 0.62 + Math.sin(a + 1.4) * 0.022], [d[0], 1, d[2]]), 0.022, petal, green, INK.white, k, rnd); }
      if (k < 2) for (let j = 0; j < (k ? 1 : 2); j++) { const g1 = a + 0.9 + j * 1.9; leaf(b, [o[0] * 0.85, o[1] - 0.03, o[2] * 0.85], [Math.cos(g1), 1.25, Math.sin(g1)], 0.065 + rnd() * 0.02, 0.017, green, INK.leaf, k, 0.35, 0.7); }
    });
  });
}

/** Wooden crate stand for corner flower stalls. */
export function woodCrateModel(g: Game): ModelHandle | null {
  return reg(g, 'wood_crate', M => {
    const wood = M('crate_wood', [0.46, 0.31, 0.16], 0.84);
    const dark = M('crate_dark', [0.32, 0.21, 0.11], 0.88);
    const out: MeshData[] = [
      box(0.26, 0.015, 0.18, wood, [0, 0.0, 0]),
      box(0.26, 0.015, 0.18, wood, [0, 0.31, 0]),
    ];
    for (const sx of [-0.24, 0.24]) {
      for (const sz of [-0.16, 0.16]) {
        out.push(box(0.02, 0.16, 0.02, dark, [sx, 0.01, sz]));
      }
    }
    for (const y of [0.05, 0.14, 0.23]) {
      out.push(box(0.26, 0.026, 0.01, wood, [0, y, 0.175]));
      out.push(box(0.26, 0.026, 0.01, wood, [0, y, -0.175]));
    }
    return out;
  }, 80);
}

/** Coin cup / tin for adult spare-change corner spots, with coins resting inside. */
export function coinCupModel(g: Game): ModelHandle | null {
  return reg(g, 'coin_cup', M => {
    const cup = M('cup_plastic', [0.82, 0.78, 0.7], 0.65);
    const coin = M('cup_coin', [0.88, 0.72, 0.2], 0.25, 0.92);
    const out: MeshData[] = [
      lathe([[0.001, 0], [0.036, 0], [0.048, 0.11], [0.052, 0.115], [0.044, 0.115], [0.033, 0.008], [0.001, 0.008]], 18, cup),
    ];
    for (let i = 0; i < 4; i++) {
      const a = i * 1.5;
      out.push(put(lathe([[0.001, 0], [0.013, 0], [0.013, 0.003], [0.001, 0.003]], 10, coin), [Math.cos(a) * 0.012, 0.012 + i * 0.002, Math.sin(a) * 0.012]));
    }
    return out;
  }, 55);
}

/** Folded corrugated cardboard mat for seated street corners. */
export function cardboardMatModel(g: Game): ModelHandle | null {
  return reg(g, 'cardboard_mat', M => {
    const card = M('cardboard', [0.46, 0.34, 0.2], 0.92);
    const fold = M('cardboard_dark', [0.34, 0.24, 0.14], 0.94);
    return [
      box(0.42, 0.009, 0.32, card, [0, 0, 0]),
      box(0.39, 0.007, 0.29, fold, [0.03, 0.016, -0.02]),
    ];
  }, 60);
}

/** Tasteful structured evening handbag / clutch with metallic clasp (for Av. Arequipa night spots). */
export function handbagModel(g: Game, variant = 0): ModelHandle | null {
  const cols: RGB[] = [
    [0.08, 0.06, 0.07],
    [0.42, 0.06, 0.12],
    [0.24, 0.14, 0.08],
  ];
  const leather = cols[variant % cols.length];
  return reg(g, `handbag_${variant % cols.length}`, M => {
    const bag = M(`bag_l_${variant}`, leather, 0.38, 0.06);
    const gold = M('bag_clasp', [0.88, 0.72, 0.22], 0.24, 0.9);
    return [
      box(0.11, 0.08, 0.04, bag, [0, -0.18, 0]),
      box(0.022, 0.012, 0.008, gold, [0, -0.085, 0.042]),
      rod([-0.075, -0.02, 0], [-0.04, 0.035, 0], 0.007, bag, 8),
      rod([0.075, -0.02, 0], [0.04, 0.035, 0], 0.007, bag, 8),
      rod([-0.04, 0.035, 0], [0.04, 0.035, 0], 0.007, bag, 8),
    ];
  }, 60);
}

/** Small hand-lettered street flower price card (no real business names). */
export function placeFlowerSign(g: Game, pos: V3Like, yaw: number): { remove(): void } {
  return sheet(
    g,
    [pos[0], pos[1] + 0.42, pos[2]],
    yaw,
    0.44,
    0.26,
    (c, w, h) => {
      c.fillStyle = '#f6eed8';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#9e2a2b';
      c.lineWidth = Math.max(4, w * 0.03);
      c.strokeRect(4, 4, w - 8, h - 8);
      c.fillStyle = '#8b1e24';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `700 ${Math.round(h * 0.20)}px "Garua Text", sans-serif`;
      c.fillText('FLORES FRESCAS', w * 0.5, h * 0.34, w * 0.86);
      c.fillStyle = '#1f4e2a';
      c.font = `700 ${Math.round(h * 0.22)}px "Garua Text", sans-serif`;
      c.fillText('RAMO · S/ 15', w * 0.5, h * 0.69, w * 0.86);
    },
    { kind: 'matte', res: 320, dist: 50, pitch: -0.22 },
  );
}

/** Small dignified hand-lettered cardboard sign for spare-change corners. */
export function placeChangeSign(g: Game, pos: V3Like, yaw: number): { remove(): void } {
  return sheet(
    g,
    [pos[0], pos[1] + 0.16, pos[2]],
    yaw,
    0.38,
    0.22,
    (c, w, h) => {
      c.fillStyle = '#c59d6c';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#7c5c38';
      c.lineWidth = 3;
      c.strokeRect(3, 3, w - 6, h - 6);
      c.fillStyle = '#1c1814';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `700 ${Math.round(h * 0.20)}px "Garua Text", sans-serif`;
      c.fillText('UN SENCILLO', w * 0.5, h * 0.35, w * 0.84);
      c.font = `600 ${Math.round(h * 0.17)}px "Garua Text", sans-serif`;
      c.fillText('POR FAVOR · GRACIAS', w * 0.5, h * 0.68, w * 0.84);
    },
    { kind: 'matte', res: 280, dist: 45, pitch: -0.42 },
  );
}
