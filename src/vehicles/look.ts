// Appearance of one vehicle as a pure function of model and seed, so that a far instance, a traffic car and the car you steal look the same.
import type { Spec } from './types';
import type { Model } from './models';
import type { VehicleRenderer } from './render';
import { Rng, hash32, hash01 } from '../core/rng';
import { plateOf } from './plates';
export interface Style { finish: number; paint: number[]; metallic: number; paint2: number[]; livery: number; dirt: number; dust: number; wear: number; plate: string; plateStyle: number; seed: number; name: string }
export interface StyleOpt { paint?: ArrayLike<number> | null; seed?: number; plate?: string; dirt?: number; wear?: number; variant?: string; /** colour of the body as seen on a photo from above (linear): the paint of this model that looks most like it is taken */ tone?: ArrayLike<number> | null }
const luma = (c: ArrayLike<number>) => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
/** paint that looks like the colour a camera saw on the roof: the lacquer adds a reflection of the sky, so black never is black */
export function paintLike<P extends { rgb: number[]; metallic: number; weight: number }>(L: P[], tone: ArrayLike<number>): P { const f = (c: ArrayLike<number>, sky: number) => { const r = c[0] * .92 + .040 * sky, g = c[1] * .92 + .052 * sky, b = c[2] * .92 + .070 * sky, y = .2126 * r + .7152 * g + .0722 * b; return [Math.log(y + .004), r / y - 1, b / y - 1]; }; const t = f(tone, 0); let best = L[0], e = 1e9; for (const p of L) { const q = f(p.rgb, 1), sat = Math.min(1, Math.max(p.rgb[0], p.rgb[1], p.rgb[2]) * 8), d = (t[0] - q[0]) ** 2 + 1.3 * (t[1] - q[1]) ** 2 + .8 * (t[2] - q[2]) ** 2 * sat + .17 * Math.log(30 / Math.max(.3, p.weight)); if (d < e) { e = d; best = p; } } return best; }
/** the plates of the mototaxis belong to nobody: no authority hands these out */ const JOKE = ['NI-IDEA', 'BACHE-1', 'VUELA-3'];
export function styleOf(m: Model, o: StyleOpt = {}): Style {
  const s: Spec = m.spec, seed = o.seed ?? 1, r = new Rng(hash32(seed, 77)); let p = r.weighted(s.paints.map(q => [q, q.weight] as const)); if (o.tone) p = paintLike(s.paints, o.tone); const paint = o.paint ? [o.paint[0], o.paint[1], o.paint[2]] : p.rgb.slice(); let livery = 0; if (s.liveries.length > 1) { const k = o.variant ? s.liveries.findIndex(l => l.name === o.variant) : -1; livery = k >= 0 ? k : r.weighted(s.liveries.map((l, i) => [i, l.weight] as const)); }
  const age = s.age * (.55 + .9 * r.next()); const work = s.cls === 'van' || s.cls === 'truck' || s.cls === 'bus' || s.cls === 'minibus' ? .25 : 0; const care = r.next(); const dirt = o.dirt ?? Math.min(1, Math.max(.03, .10 + work + .32 * r.next() ** 2 + (care < .12 ? .35 : 0) - (care > .8 ? .1 : 0) + (s.cls === 'pickup' || s.cls === 'buggy' || s.cls === 'atv' || s.cls === 'trimoto' ? .15 : 0)));
  const plateStyle = s.cls === 'taxi' || s.cls === 'bus' || s.cls === 'minibus' || /rutero/.test(s.id) ? 1 : 0; const lum = luma(paint);
  // Stored in the existing appearance record. Identical across far/near
  // handovers and save games without consuming traffic random numbers.
  const choice = hash01(seed, 472);
  const finish = s.id === 'van_rutero' && choice < .75 ? 2 : s.id === 'minibus' && choice < .75 ? 3 :
    s.id === 'old_sedan' && choice < .64 || s.id === 'taxi_lucero' && choice < .38 ? 1 : 0;
  return { finish, paint, metallic: o.paint ? (lum > .6 ? 0 : .45) : p.metallic, paint2: lum > .25 ? [.012, .012, .014] : [.62, .62, .62], livery, dirt: o.dirt ?? (finish === 1 ? .57 + dirt * .33 : dirt), dust: dirt * .55 + .02, wear: o.wear ?? (finish === 1 ? 1 : Math.min(1, Math.max(0, (age - 2) / 34))), plate: o.plate ?? (s.cls === 'trimoto' ? JOKE[livery] : undefined) ?? plateOf(seed), plateStyle, seed: hash01(seed, 5), name: p.es };
}
export function dress(R: VehicleRenderer, i: number, s: Style) { R.setPaint(i, s.paint, s.metallic); R.setPaint2(i, s.paint2); R.setState(i, s.dirt, s.dust, s.wear, 0); R.setSeed(i, s.seed, s.finish); R.setPlate(i, s.plate, s.plateStyle); R.setEnv(i, 1, 0, 0); }
