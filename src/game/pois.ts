// Gameplay services keep their stable order. Unknown shop names use trade labels.
import { loadJSON } from '../core/gbin'; import type { Game } from './game'; import type { L, P3 } from './types'; import { T, floorAt } from './util';
export interface Poi { i: number; x: number; z: number; cat: string; name: string; b: string }
const CELL = 128;
/** everyday names of the categories, for sentences like "una farmacia de la calle Berlín" */
export const CAT: Record<string, L> = {
  pharmacy: T('Farmacia', 'Pharmacy'), cafe: T('Café', 'Café'), bakery: T('Panadería', 'Bakery'), convenience: T('Bodega', 'Corner shop'), clothes: T('Tienda de ropa', 'Clothes shop'), hardware: T('Ferretería', 'Hardware shop'), books: T('Librería', 'Bookshop'), hotel: T('Hotel', 'Hotel'), hostel: T('Hostal', 'Hostel'), clinic: T('Clínica', 'Clinic'), hospital: T('Hospital', 'Hospital'), gym: T('Gimnasio', 'Gym'), bank: T('Banco', 'Bank'), bar: T('Bar', 'Bar'), church: T('Iglesia', 'Church'), university: T('Universidad', 'University'), theatre: T('Teatro', 'Theatre'), cinema: T('Cine', 'Cinema'), realestate: T('Inmobiliaria', 'Estate agent'), spa: T('Spa', 'Spa'), gallery: T('Galería', 'Gallery'), garage: T('Taller', 'Garage'), club: T('Discoteca', 'Night club'), museum: T('Museo', 'Museum'), language: T('Instituto de idiomas', 'Language school'),
};
export class Pois {
  list: Poi[] = []; private grid = new Map<number, Poi[]>(); constructor(private g: Game) { }
  async load() { try { const d = await loadJSON<any>('data/bldg/pois.json', 4); this.list = (d.pois ?? []).map((p: any[], i: number) => ({ i, x: p[0], z: p[1], cat: p[2], name: p[3], b: p[4] })); this.grid.clear(); for (const p of this.list) { const k = this.key(p.x, p.z); const c = this.grid.get(k); if (c) c.push(p); else this.grid.set(k, [p]); } } catch (e) { console.warn('[pois]', e); } }
  private key(x: number, z: number) { return (Math.floor(x / CELL) + 512) * 1024 + Math.floor(z / CELL) + 512; }
  /** closest first */
  near(p: ArrayLike<number>, r: number, cats?: string[] | null): Poi[] { const out: [number, Poi][] = [], a = Math.floor((p[0] - r) / CELL), b = Math.floor((p[0] + r) / CELL), c = Math.floor((p[2] - r) / CELL), d = Math.floor((p[2] + r) / CELL); for (let x = a; x <= b; x++) for (let z = c; z <= d; z++) for (const q of this.grid.get((x + 512) * 1024 + z + 512) ?? []) { if (cats && !cats.includes(q.cat)) continue; const s = Math.hypot(q.x - p[0], q.z - p[2]); if (s <= r) out.push([s, q]); } return out.sort((m, n) => m[0] - n[0]).map(q => q[1]); }
  /** somewhere between min and max metres from p */
  pick(p: ArrayLike<number>, min: number, max: number, cats: string[] | null, ok?: (q: Poi) => boolean): Poi | null { const L = this.near(p, max, cats).filter(q => Math.hypot(q.x - p[0], q.z - p[2]) >= min && (!ok || ok(q))); return L.length ? L[Math.floor(Math.random() * L.length)] : null; }
  pos(q: Poi): P3 { return [q.x, floorAt(this.g.ctx, q.x, q.z), q.z]; }
  /** Give the source street name without inventing a house number. */
  address(p: ArrayLike<number>): string {
    const n = this.g.ctx.nav as any, w = this.g.ctx.world as any;
    const road = n?.streetAt?.(p) || w?.streets?.nameAt?.(p);
    const name = typeof road === 'string' ? road : road?.name;
    return name || this.near(p, 28, ['park','plaza','museum','station'])[0]?.name || 'Lima';
  }
}
