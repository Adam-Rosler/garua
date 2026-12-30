// Tumi Valores, unit 4. The game has an ordinary cargo truck; this is the
// armour bolted onto it: plates with rivets, gun ports, a grille over the
// windscreen, a bull bar, amber beacons and the golden ceremonial knife of a
// bank that does not exist. It follows the body of the truck every frame.
import { quat, v3 } from '../../../core/math';
import type { V3Like, Vehicle } from '../../../core/types';
import type { MeshData } from '../../../gfx/scene';
import { box, lathe, put, rod } from '../../dressing';
import type { Scr } from '../../script';

/** Paint of the truck below. */
export const TRUCK_PAINT = [.052, .066, .072];
const X = 1.112, Z0 = -3.875, Z1 = 1.385, Y0 = .86, Y1 = 3.16;

/** flood lamps along the side */
const LAMPS = [-2.55, .05];

type Body = Vehicle & { rpos: number[]; rquat: number[] };
interface Models { shell: any; left: any; right: any; lit: any; dark: any; box: any; tin: any }
let made: Models | null = null, owner: unknown = null;

function models(gfx: any): Models {
  if (made && owner === gfx) return made;
  const M = (name: string, c: number[], roughness: number, metalness = 0, more = {}) =>
    gfx.mats.define({ name: 'blindado/' + name, baseColor: [...c, 1], roughness, metalness, ...more });
  const plate = M('plate', [.115, .15, .165], .46, .25), dark = M('dark', [.016, .018, .02], .55, .2);
  const steel = M('steel', [.31, .32, .32], .38, 1), gold = M('gold', [.86, .55, .12], .3, .85);
  const cream = M('cream', [.83, .78, .64], .5), slit = M('slit', [.004, .006, .008], .06);
  const work = M('work_lamp', [.9, .88, .8], .3, 0, { shading: 'emissive', emissive: [1500, 1330, 1020] });
  const red = M('red', [.5, .028, .018], .45), rubber = M('rubber', [.014, .014, .014], .8);
  const on = M('beacon_on', [.9, .3, .02], .3, 0, { shading: 'emissive', emissive: [2600, 780, 30] });
  const off = M('beacon_off', [.42, .12, .008], .18);

  const m: MeshData[] = [], rivet = (x: number, y: number, z: number, side: number) =>
    m.push(put(lathe([[.0005, .009], [.009, .007], [.014, 0]].reverse() as [number, number][], 7, steel), [x, y, z], 0, 0, -side * Math.PI / 2));
  for (const side of [-1, 1]) {
    const x = side * X;
    // Five overlapping plates, a rail above and below, two rows of rivets.
    for (let i = 0; i < 5; i++) {
      const w = (Z1 - Z0) / 5, z = Z0 + w * (i + .5);
      m.push(box(.017, 1.02, w / 2 - .012, plate, [x, Y0 + .12, z]));
      m.push(box(.024, 1.02, .034, dark, [x, Y0 + .12, z - w / 2 + .012]));
      for (let k = 0; k < 7; k++) for (const e of [-1, 1]) rivet(x + side * .017, Y0 + .26 + k * .295, z + e * (w / 2 - .075), side);
    }
    m.push(box(.034, .055, (Z1 - Z0) / 2, dark, [x, Y0 + .02, (Z0 + Z1) / 2]), box(.034, .045, (Z1 - Z0) / 2, dark, [x, Y1 - .1, (Z0 + Z1) / 2]));
    // Side skirt between the axles, tank and tool box behind it.
    m.push(box(.02, .19, 1.32, plate, [x * .985, .46, -.02]), box(.026, .02, 1.32, steel, [x * .99, .44, -.02]));
    for (let i = 0; i < 8; i++) rivet(x * .985 + side * .02, .78, -1.2 + i * .336, side);
    // Cream band with the name in raised steel letters.
    m.push(box(.0225, .2, 1.92, cream, [x, 1.78, -1.36]));
    letters(m, x + side * .024, 1.83, -1.36, side, dark);
    knife(m, x + side * .028, 2.62, -.1, gold, red);
    // Firing ports and a narrow window of thick glass.
    for (const z of [.72, -2.35]) {
      m.push(put(lathe([[.0005, .03], [.052, .03], [.07, .012], [.074, 0]].reverse() as [number, number][], 20, steel), [x + side * .017, 1.54, z], 0, 0, -side * Math.PI / 2));
      m.push(put(lathe([[.0005, .036], [.024, .036], [.024, 0]].reverse() as [number, number][], 12, dark), [x + side * .017, 1.54, z], 0, 0, -side * Math.PI / 2));
    }
    m.push(box(.03, .11, .36, steel, [x, 2.44, .74]), box(.0325, .072, .315, slit, [x, 2.478, .74]));
    // Two flood lamps under the roof rail light the flank and the road beside it.
    for (const z of LAMPS) m.push(box(.09, .035, .13, dark, [x + side * .1, Y1 - .06, z]), box(.05, .006, .1, work, [x + side * .12, Y1 - .073, z]));
    // Hand rail and step beside the cab.
    m.push(rod([x * 1.01, .98, 1.47], [x * 1.01, 2.35, 1.47], .017, steel, 10));
  }
  // Roof: plate, cooling box, hatch, cable duct.
  m.push(box(X + .01, .018, (Z1 - Z0) / 2, plate, [0, Y1, (Z0 + Z1) / 2]), box(.42, .1, .36, dark, [0, Y1 + .03, -.5]));
  m.push(put(lathe([[.0005, .07], [.27, .07], [.31, .04], [.32, 0]].reverse() as [number, number][], 26, steel), [0, Y1 + .03, -2.4]));
  for (let i = 0; i < 6; i++) m.push(box(.4, .012, .012, steel, [0, Y1 + .235, -.8 + i * .12]));
  // Bulkhead over the cab.
  m.push(box(X, .36, .022, plate, [0, Y1 - .74, Z1 + .02]));
  // Bull bar with a mesh of flat steel, on two brackets.
  for (const y of [.42, .72, 1.05]) m.push(rod([-.98, y, 3.44], [.98, y, 3.44], .034, steel, 14));
  for (const x of [-.98, -.5, 0, .5, .98]) m.push(rod([x, .36, 3.44], [x, 1.11, 3.44], x % .98 ? .02 : .034, steel, 12));
  for (const x of [-.62, .62]) m.push(box(.035, .05, .14, dark, [x, .5, 3.31]));
  m.push(box(.52, .055, .02, rubber, [0, .53, 3.47]));

  // Behind the two leaves: a wall of steel lockers, some of them emptied. It
  // also hides the painted doors of the truck underneath.
  m.push(box(1.062, 1.085, .012, dark, [0, Y0 + .03, -3.9]), box(1.062, .02, .02, steel, [0, Y0 + .02, -3.908]));
  const empty = new Set([5, 6, 9, 14]);
  for (let i = 0; i < 20; i++) {
    const x = -.78 + (i % 4) * .52, y = .955 + Math.floor(i / 4) * .415;
    if (empty.has(i)) { m.push(box(.232, .18, .0125, slit, [x, y, -3.9035]), box(.232, .008, .018, steel, [x, y, -3.906])); continue; }
    m.push(box(.24, .19, .01, plate, [x, y, -3.909]), box(.05, .012, .005, steel, [x + .13, y + .2, -3.921]), box(.045, .02, .003, cream, [x - .14, y + .3, -3.92]));
    for (const e of [-1, 1]) for (const k of [.03, .335]) m.push(box(.008, .008, .003, steel, [x + e * .215, y + k, -3.92]));
  }

  const shell = gfx.scene.registerModel('blindado/shell', [m], [260]);
  // The two leaves at the back, hinged on their outer edge.
  const leaf = (side: number) => {
    const d: MeshData[] = [box(.52, 1.06, .02, plate, [-side * .53, .06, 0]), box(.4, .035, .028, dark, [-side * .53, 1.0, 0]), box(.4, .035, .028, dark, [-side * .53, 1.62, 0])];
    for (const y of [.3, 1.1, 1.95]) d.push(rod([0, y, .0], [0, y + .16, .0], .03, steel, 12));
    d.push(rod([-side * .93, .5, -.045], [-side * .93, 1.75, -.045], .019, steel, 12), box(.09, .035, .02, steel, [-side * .87, 1.08, -.045]));
    for (let k = 0; k < 6; k++) for (const x of [.12, .94]) d.push(put(lathe([[.0005, .009], [.009, .007], [.014, 0]].reverse() as [number, number][], 7, steel), [-side * x, .2 + k * .36, -.02], 0, -Math.PI / 2));
    if (side < 0) d.push(box(.13, .055, .024, steel, [.48, 1.32, 0]), box(.11, .036, .026, slit, [.48, 1.339, 0]));
    return gfx.scene.registerModel('blindado/leaf' + (side > 0 ? 'L' : 'R'), [d], [200]);
  };
  const lamp = (mat: number) => {
    const L: MeshData[] = [];
    for (const [x, y, z] of [[-.86, Y1 + .03, 1.2], [.86, Y1 + .03, 1.2], [-.86, Y1 + .03, -3.66], [.86, Y1 + .03, -3.66]])
      L.push(put(lathe([[.0005, .125], [.045, .115], [.062, .08], [.066, 0]].reverse() as [number, number][], 16, mat), [x, y, z]));
    return L;
  };
  const crate: MeshData[] = [box(.31, .15, .21, plate, [0, 0, 0]), box(.318, .014, .218, steel, [0, .3, 0]), box(.05, .035, .012, gold, [0, .2, .212])];
  for (const x of [-.25, .25]) crate.push(box(.022, .155, .218, dark, [x, 0, 0]));
  for (const z of [-.223, .223]) crate.push(rod([-.09, .245, z], [.09, .245, z], .011, steel, 8));
  // Lunch box: rice with chicken, tied with an elastic band.
  const tin: MeshData[] = [box(.085, .032, .062, M('taper', [.16, .42, .6], .35)), box(.089, .007, .066, M('taper_lid', [.85, .16, .08], .4), [0, .064, 0]), box(.006, .041, .068, M('taper_band', [.7, .62, .3], .7), [.03, 0, 0])];
  owner = gfx;
  return made = {
    shell, left: leaf(1), right: leaf(-1),
    lit: gfx.scene.registerModel('blindado/lit', [lamp(on)], [420]), dark: gfx.scene.registerModel('blindado/unlit', [lamp(off)], [220]),
    box: gfx.scene.registerModel('blindado/crate', [crate], [140]), tin: gfx.scene.registerModel('blindado/taper', [tin], [40]),
  };
}

/** TUMI in block letters, 1.53 m long. Seen from outside, a line of text runs
 * towards the back on the left side and towards the front on the right one. */
function letters(m: MeshData[], x: number, y: number, middle: number, side: number, mat: number) {
  const h = .3, t = .068, start = middle + side * .765;
  let at = 0;
  const z = (along: number) => start - side * (at + along);
  const bar = (along: number, low: number, wide: number, tall: number) => m.push(box(.008, tall / 2, wide / 2, mat, [x, y + low, z(along)]));
  bar(.15, h - t, .3, t); bar(.15, 0, t, h);
  at = .46;
  bar(t / 2, 0, t, h); bar(.3 - t / 2, 0, t, h); bar(.15, 0, .3, t);
  at = .92;
  bar(t / 2, 0, t, h); bar(.38 - t / 2, 0, t, h);
  for (const e of [-1, 1]) m.push(rod([x, y + h - .03, z(.19 + e * .15)], [x, y + .09, z(.19)], .026, mat, 6));
  at = 1.46;
  bar(t / 2, 0, t, h);
}
/** The tumi: a half-moon blade, a handle and a headdress of rays. */
function knife(m: MeshData[], x: number, y: number, z: number, gold: number, red: number) {
  const flat = (r: number, a0: number, a1: number, at: number[], mat: number) => {
    for (let i = 0; i < 12; i++) {
      const a = a0 + (a1 - a0) * (i + .5) / 12, w = Math.abs(Math.cos(a)) * r;
      m.push(box(.007, r / 24 + .004, Math.max(.008, w), mat, [x + at[0], at[1] + Math.sin(a) * r, at[2]]));
    }
  };
  flat(.19, -Math.PI / 2, 0, [0, y, z], gold);
  m.push(box(.008, .11, .034, gold, [x, y, z]), box(.009, .05, .075, gold, [x, y + .2, z]));
  for (let i = -3; i <= 3; i++) m.push(rod([x, y + .28, z], [x, y + .28 + Math.cos(i * .33) * .12, z + Math.sin(i * .33) * .12], .011, i % 2 ? red : gold, 6));
}

const turn = (o: number[], q: ArrayLike<number>, a: V3Like) => v3.rot(o as any, a as any, q as any) as unknown as number[];

/** A loose mesh of this story: strongbox or lunch box. */
export interface Thing { move(p: V3Like, q?: ArrayLike<number>): void; show(on: boolean): void; remove(): void; model: any }
export function thing(s: Scr, kind: 'box' | 'tin', p: V3Like, yaw = 0): Thing {
  const gfx: any = s.ctx.gfx, sc = gfx?.scene;
  if (!sc?.registerModel) return { move() { }, show() { }, remove() { }, model: null };
  const model = models(gfx)[kind], at = [p[0], p[1], p[2]];
  let q: ArrayLike<number> = quat.euler([0, 0, 0, 1], yaw, 0, 0), on = true, slot = sc.addInstance(model, { pos: at, quat: q, dynamic: true });
  const t: Thing = {
    model,
    move(n, r) { for (let i = 0; i < 3; i++) at[i] = n[i]; q = r ?? q; if (on && slot >= 0) sc.setTransform(slot, at, q); },
    show(v) { on = v; if (slot >= 0) sc.setTransform(slot, v ? at : [at[0], -500, at[2]], q); },
    remove() { if (slot >= 0) { sc.removeInstance(slot); slot = -1; } },
  };
  s.f.defer(() => t.remove());
  return t;
}

export class Armour {
  /** 0 shut … 1 wide open */
  doors = 0; private open = 0;
  beacon = true;
  private ids: number[] = []; private kinds: any[] = [];
  /** the floods on both sides; a story may switch them off */
  floods = true;
  private lamp: any = null; private side: { h: any; x: number; z: number; tilt: number }[] = [];
  private t = 0;
  constructor(private s: Scr, readonly v: Vehicle) {
    const gfx: any = s.ctx.gfx, sc = gfx?.scene;
    if (sc?.registerModel) {
      const m = models(gfx);
      for (const h of this.kinds = [m.shell, m.left, m.right, m.lit, m.dark]) this.ids.push(sc.addInstance(h, { pos: v.pos, dynamic: true }));
      this.lamp = gfx.lights?.add?.({ pos: [0, -900, 0], color: [170, 60, 5], range: 11, radius: .12, importance: 2 }, true) ?? null;
      for (const x of [-1, 1]) for (const z of LAMPS) {
        // One for the plates, too short to reach the road; one for the road, turned
        // away from the truck so nothing shines underneath it.
        const wall = gfx.lights?.add?.({ pos: [0, -900, 0], color: [96, 86, 66], range: 2.7, radius: .08, spot: true, dir: [0, -1, 0], inner: .75, outer: 1.35, road: false, importance: 1.4, shadow: false }, true);
        const road = gfx.lights?.add?.({ pos: [0, -900, 0], color: [150, 134, 104], range: 9, radius: .08, spot: true, dir: [0, -1, 0], inner: .3, outer: .6, road: false, importance: 1.4, shadow: false }, true);
        if (wall) this.side.push({ h: wall, x, z, tilt: 0 });
        if (road) this.side.push({ h: road, x, z, tilt: .72 });
      }
    }
    s.f.defer(() => this.remove());
    s.f.every(dt => this.update(dt));
  }
  remove() {
    const gfx: any = this.s.ctx.gfx;
    this.ids.forEach((i, n) => { if (this.mine(i, n)) gfx.scene.removeInstance(i); });
    this.ids.length = 0;
    if (this.lamp) { gfx.lights.remove(this.lamp); this.lamp = null; }
    for (const l of this.side.splice(0)) gfx.lights.remove(l.h);
  }
  /** false: somebody else freed this slot of the drawing list and took it */
  private mine(i: number, n: number) { const of = (this.s.ctx.gfx as any).scene.modelOf; return !of || of[i] === this.kinds[n].index; }
  /** a point of the truck in the world, in the picture being drawn */
  point(x: number, y: number, z: number): number[] {
    const b = this.v as Body, o = [0, 0, 0], q = b.rquat ?? b.quat, p = b.rpos ?? b.pos;
    turn(o, q, [x, y, z]);
    return [o[0] + p[0], o[1] + p[1], o[2] + p[2]];
  }
  update(dt: number) {
    if (this.v.removed) { this.remove(); return false; }
    this.t += dt;
    this.open += (this.doors - this.open) * Math.min(1, dt * 5);
    // Armour does not dent: the panels below stay where the plates are.
    const V = this.v as any, skin = V.shell ?? (V.model?.mesh && (this.s.ctx.vehicles as any)?.crash?.shellOf?.(V));
    if (skin && skin.most > .006) skin.most = .006;
    // A parked truck falls asleep and is no longer redrawn where it stands; the
    // plates would end up a few centimetres beside it.
    V.calm = 0;
    if (!this.ids.length) return;
    const b = this.v as Body, q = b.rquat ?? b.quat, sc = (this.s.ctx.gfx as any).scene;
    const body = this.point(0, 0, 0);
    this.ids.forEach((i, n) => { if (!this.mine(i, n)) this.ids[n] = sc.addInstance(this.kinds[n], { pos: body, dynamic: true }); });
    sc.setTransform(this.ids[0], body, q);
    for (const [k, side] of [[1, 1], [2, -1]]) {
      const swing = quat.euler([0, 0, 0, 1], -side * this.open * 2.35, 0, 0), r = [0, 0, 0, 1];
      quat.mul(r as any, q as any, swing as any);
      sc.setTransform(this.ids[k], this.point(side * 1.075, .86, -3.955), r);
    }
    const lit = this.beacon && (this.t * 1.7) % 1 < .5;
    const away = [body[0], -500, body[2]];
    sc.setTransform(this.ids[3], lit ? body : away, q);
    sc.setTransform(this.ids[4], lit ? away : body, q);
    if (this.lamp) { this.lamp.pos.set(this.point(0, 3.6, 1.2)); this.lamp.on = lit; }
    for (const l of this.side) { l.h.pos.set(this.point(l.x * (X + .5), Y1 - .02, l.z)); l.h.on = this.floods;
      if (l.tilt) { const a = this.point(0, 0, 0), b = this.point(l.x * l.tilt, -1, 0), n = Math.hypot(1, l.tilt); for (let i = 0; i < 3; i++) l.h.dir[i] = (b[i] - a[i]) / n; } }
  }
}
