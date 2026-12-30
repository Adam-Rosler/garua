import type { V3Like } from '../core/types'; import type { Barrio, L } from './types'; import type { Game } from './game'; import { T } from './util'; import { clamp } from '../core/math';
export const BARRIOS: Record<Barrio, L> = { centro: T('Centro de Miraflores', 'Central Miraflores'), santacruz: T('Santa Cruz', 'Santa Cruz'), sanantonio: T('San Antonio', 'San Antonio'), aurora: T('Aurora', 'Aurora'), armendariz: T('Armendáriz', 'Armendáriz'), malecon: T('El Malecón', 'The Malecón'), costaverde: T('Costa Verde', 'Costa Verde'), surquillo: T('Surquillo', 'Surquillo'), barranco: T('Barranco', 'Barranco'), sanisidro: T('San Isidro', 'San Isidro') };
const NAMES: [RegExp, Barrio][] = [[/santa cruz/i, 'santacruz'], [/san antonio|reducto/i, 'sanantonio'], [/aurora/i, 'aurora'], [/armend/i, 'armendariz'], [/costa verde|playa|mar$|sea|beach/i, 'costaverde'], [/malec/i, 'malecon'], [/surquillo/i, 'surquillo'], [/barranco/i, 'barranco'], [/san isidro/i, 'sanisidro'], [/centro|miraflores|kennedy|larco/i, 'centro']];
/** cliff line west → east: [x, z of the edge]. South of it is the Costa Verde, a 170 m strip north of it the malecón. */
const EDGE: [number, number][] = [[-3600, -1500], [-2600, -760], [-1500, 150], [-1130, 260], [-930, 400], [-860, 540], [-790, 640], [-640, 900], [-560, 985], [-350, 1090], [-130, 1190], [60, 1290], [480, 1560], [1200, 2100], [3600, 3300]];
export const cliffZ = (x: number) => { for (let i = 1; i < EDGE.length; i++) if (x <= EDGE[i][0] || i === EDGE.length - 1) { const a = EDGE[i - 1], b = EDGE[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); } return 1200; };
export class Rep {
  v: Record<Barrio, number> = {} as any; private hist: { t: number; b: Barrio; n: number; why: string }[] = [];
  constructor(private g: Game) { this.reset(); for (const k of ['v', 'hist', 'g']) { const w = (this as any)[k]; Object.defineProperty(this, k, { value: w, writable: true, enumerable: false }); } for (const b in BARRIOS) Object.defineProperty(this, b, { get: () => this.v[b as Barrio], enumerable: true }); }
  reset() { for (const b in BARRIOS) this.v[b as Barrio] = 0; this.hist = []; }
  at(p: V3Like): Barrio {
    let z = ''; try { z = this.g.ctx.world?.zoneAt?.(p[0], p[2]) ?? ''; } catch { } for (const [re, b] of NAMES) if (z && re.test(z)) return b;
    const x = p[0], q = p[2], e = cliffZ(x); if (q > e + 12) return 'costaverde'; if (q > e - 170) return x > 420 ? 'barranco' : 'malecon'; if (x < -900) return q < -1500 ? 'sanisidro' : 'santacruz'; if (q < -1250) return x > 300 ? 'surquillo' : 'sanisidro'; if (x > 330 && q < -250) return 'surquillo'; if (x > 1250) return q > 700 ? 'barranco' : 'aurora'; if (x > 420) return 'sanantonio'; if (q > 620) return 'armendariz'; return 'centro';
  }
  add(where: Barrio | V3Like, n: number, why = '') { const b = typeof where === 'string' ? where : this.at(where); const o = this.v[b]; this.v[b] = clamp(o + n, -100, 100); if (this.v[b] !== o) { this.hist.unshift({ t: this.g.clock.minutes, b, n, why }); if (this.hist.length > 40) this.hist.length = 40; this.g.ctx.events.emit('rep', { barrio: b, delta: n, value: this.v[b], why }); } }
  /** people forget slowly: 1 point per day towards zero */ daily() { for (const b in this.v) { const k = b as Barrio; if (Math.abs(this.v[k]) > 30) this.v[k] -= Math.sign(this.v[k]); } }
  get mean() { let s = 0, n = 0; for (const b in this.v) { s += this.v[b as Barrio]; n++; } return s / n; }
  save() { return this.v; } load(d: any) { this.reset(); if (d) for (const b in this.v) this.v[b as Barrio] = +d[b] || 0; }
}
