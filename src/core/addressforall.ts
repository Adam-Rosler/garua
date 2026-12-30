/** Optional Miraflores address overlay. This file has no dependency on a game, DOM or map service.
 * All joins are ephemeral. Never write an overlay label onto a loaded building record. */
export type XZ = readonly number[];
export type DoorRecord = {
  readonly id?: string; readonly use?: string; readonly num?: string | number; readonly street?: string;
  readonly poly?: readonly XZ[]; readonly holes?: readonly (readonly XZ[])[]; readonly door?: XZ;
  readonly lot?: { readonly poly?: readonly XZ[]; readonly gates?: readonly (readonly (string | number)[])[];
                   readonly custom?: unknown; readonly private?: unknown; readonly exact?: unknown };
  readonly lm?: unknown; readonly story?: unknown; readonly custom?: unknown; readonly private?: unknown;
};
type Door = [publicId: number, street: number, number: string, x: number, z: number];
type Segment = [row: number, ax: number, az: number, bx: number, bz: number];
type Front = [ring: number[], segments: Segment[]];
export interface DoorData {
  schema: number;
  attribution: { license: string; credit: string; source: string; licenseUrl: string };
  frame: { epsg: number; E0: number; N0: number };
  district: number[];
  streets: string[];
  doors: Door[];
  fronts: Front[];
}
export type AddressMark = { x: number; z: number; street: string; label: string };
export const credit = 'Municipalidad Distrital de Miraflores - Lima';
export const licenseURL = 'https://creativecommons.org/licenses/by/4.0/';
export const sourceURL = 'https://github.com/digital-guard/preserv-PE/tree/cd6b605a8db438d547719616989310360044e9f3/data/LMA/Miraflores/_pk0004.01';

const cell = 64;
const bucket = (x: number, z: number) => Math.floor(x / cell) * 256 + Math.floor(z / cell);
const prefixes: Record<string, string> = {
  ca: 'calle', cl: 'calle', av: 'avenida', avda: 'avenida', jr: 'jiron', psje: 'pasaje',
  pje: 'pasaje', ml: 'malecon', mal: 'malecon', pq: 'parque', pque: 'parque', prol: 'prolongacion',
};
export function streetKey(s: string) {
  // A street type is significant, as is the distinction between ñ and n.
  const words = s.toLowerCase().normalize('NFC').replace(/[áéíóúü]/g, c =>
    'aeiouu'['áéíóúü'.indexOf(c)]).match(/[a-z0-9ñ]+/g);
  if (!words) return '';
  if (Object.hasOwn(prefixes, words[0])) words[0] = prefixes[words[0]];
  return words.join(' ');
}

function add<K>(index: Map<K, number[]>, key: K, i: number) {
  const list = index.get(key);
  if (list) list.push(i);
  else index.set(key, [i]);
}
function check(ok: unknown): asserts ok {
  if (!ok) throw new Error('Invalid AddressForAll layer');
}
function validRing(r: number[]) {
  return Array.isArray(r) && r.length >= 6 && r.length % 2 === 0 &&
    r.every(x => Number.isFinite(x) && Math.abs(x) < 8000);
}

function inside(ring: number[], x: number, z: number) {
  let yes = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const ax = ring[j], az = ring[j + 1], bx = ring[i], bz = ring[i + 1];
    const cross = (bx - ax) * (z - az) - (bz - az) * (x - ax);
    if (!cross && x >= Math.min(ax, bx) && x <= Math.max(ax, bx) &&
        z >= Math.min(az, bz) && z <= Math.max(az, bz)) return false;
    if ((az > z) !== (bz > z) && (cross > 0) === (bz > az)) yes = !yes;
  }
  return yes;
}

function pointOn(poly: readonly XZ[] | undefined, slot: XZ | undefined) {
  if (!slot || !poly?.length || !Number.isInteger(slot[0]) || slot[1] < 0 || slot[1] > 1) return;
  const a = poly[slot[0]], b = poly[(slot[0] + 1) % poly.length];
  if (!a || !b) return;
  return [a[0] + (b[0] - a[0]) * slot[1], a[1] + (b[1] - a[1]) * slot[1]] as const;
}

/** Compute the current record's own area centroid. A neighbouring centre can fall
 * inside a concave or overlapping footprint even when the record belongs elsewhere. */
function centre(poly: readonly XZ[], holes: readonly (readonly XZ[])[] = []) {
  const [ox, oz] = poly[0];
  let area = 0, x = 0, z = 0;
  for (const [index, ring] of [poly, ...holes].entries()) {
    let a = 0, sx = 0, sz = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const ax = ring[j][0] - ox, az = ring[j][1] - oz;
      const bx = ring[i][0] - ox, bz = ring[i][1] - oz;
      const cross = ax * bz - bx * az;
      a += cross; sx += (ax + bx) * cross; sz += (az + bz) * cross;
    }
    const sign = Math.sign(a) * (index === 0 ? 1 : -1);
    area += sign * a; x += sign * sx; z += sign * sz;
  }
  if (area > 0) return [ox + x / (3 * area), oz + z / (3 * area)] as const;
}

/** Interior intersection between finite segments. No extension, snapping or closest-door rule. */
function crossing(a: XZ, b: XZ, [, x, z, x1, z1]: Segment) {
  const dx = b[0] - a[0], dz = b[1] - a[1], u = x1 - x, v = z1 - z;
  const det = dx * v - dz * u;
  if (det === 0) return false;
  const t = ((x - a[0]) * v - (z - a[1]) * u) / det;
  const s = ((x - a[0]) * dz - (z - a[1]) * dx) / det;
  return t > 0 && t < 1 && s > 0 && s < 1;
}

function frontage(r: DoorRecord): [XZ, XZ] | undefined {
  const lot = r.lot, gates = lot?.gates?.filter(g => g[2] === 'ped') ?? [];
  if (gates.length > 1) return;
  if (gates.length && lot?.poly?.length) {
    const [i, t, , width] = gates[0].map(Number), p = lot.poly;
    const a = p[i], b = p[(i + 1) % p.length];
    if (!a || !b || !(width > 0)) return;
    const half = width / (2 * Math.hypot(a[0] - b[0], a[1] - b[1]));
    const l = pointOn(p, [i, t - half]), h = pointOn(p, [i, t + half]);
    if (l && h) return [l, h];
    return;
  }
  const e = r.door?.[0], p = r.poly;
  if (p?.length && e !== undefined && p[e]) return [p[e], p[(e + 1) % p.length]];
}

export class AddressForAll {
  private cells = new Map<number, number[]>();
  private frontCells = new Map<number, number[]>();
  private bands = new Map<number, number[]>();
  private centres = new Map<number, XZ | null>();
  private byNumber = new Map<string, number[]>();
  private keys: string[];

  constructor(private data: DoorData, private skip: ReadonlySet<string> = new Set(),
              centres: readonly XZ[] = []) {
    check(data?.schema === 1 && data.attribution?.credit === credit && data.attribution.license === 'CC-BY-4.0');
    check(data.frame?.epsg === 32718 && data.frame.E0 === 279200 && data.frame.N0 === 8659200);
    check(validRing(data.district) && Array.isArray(data.streets) && Array.isArray(data.doors) &&
      Array.isArray(data.fronts) && data.doors.length > 0);
    this.keys = data.streets.map(s => streetKey(s));
    check(this.keys.every(Boolean));
    const ring = data.district;
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const a = Math.floor(ring[j + 1] / cell), b = Math.floor(ring[i + 1] / cell);
      for (let band = Math.min(a, b); band <= Math.max(a, b); band++) add(this.bands, band, i);
    }
    const ids = new Set<number>();
    data.doors.forEach(([id, street, label, x, z], i) => {
      check(Number.isSafeInteger(id) && id > 0 && !ids.has(id) && Number.isInteger(street) &&
        this.keys[street] && typeof label === 'string' && /^[1-9]\d{0,4}( [a-zA-Z])?$/.test(label) &&
        Number.isFinite(x) && Number.isFinite(z) && this.contains(x, z));
      ids.add(id);
      add(this.cells, bucket(x, z), i);
      add(this.byNumber, label.split(' ')[0], i);
    });
    const linked = new Set<number>();
    data.fronts.forEach(([ring, segments], i) => {
      check(validRing(ring) && segments.length > 0);
      for (const [d, ax, az, bx, bz] of segments) {
        const row = data.doors[d];
        check(row && !linked.has(d) && (ax + bx) / 2 === row[3] && (az + bz) / 2 === row[4]);
        linked.add(d);
      }
      let lx = Infinity, lz = Infinity, hx = -Infinity, hz = -Infinity;
      for (let j = 0; j < ring.length; j += 2) {
        lx = Math.min(lx, ring[j]); lz = Math.min(lz, ring[j + 1]);
        hx = Math.max(hx, ring[j]); hz = Math.max(hz, ring[j + 1]);
      }
      for (let x = Math.floor(lx / cell); x <= Math.floor(hx / cell); x++)
        for (let z = Math.floor(lz / cell); z <= Math.floor(hz / cell); z++) add(this.frontCells, x * 256 + z, i);
    });
    // A missing centre index still permits standalone point search and display.
    // Only the optional in-memory association to one visible frontage needs this guard.
    for (const p of centres) {
      check(p.length === 2 && p.every(Number.isFinite));
      const [x, z] = p;
      for (const i of this.frontCells.get(bucket(x, z)) ?? []) {
        if (inside(data.fronts[i][0], x, z)) this.centres.set(i, this.centres.has(i) ? null : p);
      }
    }
  }

  /** Exact district switch, accelerated by indexing the original ring edges in horizontal bands. */
  contains(x: number, z: number) {
    const r = this.data.district;
    let yes = false;
    for (const i of this.bands.get(Math.floor(z / cell)) ?? []) {
      const j = i ? i - 2 : r.length - 2;
      if ((r[i + 1] > z) !== (r[j + 1] > z) &&
          x < (r[j] - r[i]) * (z - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) yes = !yes;
    }
    return yes;
  }

  private mark(i: number): AddressMark {
    const [, n, label, x, z] = this.data.doors[i];
    return { x, z, street: this.data.streets[n], label };
  }

  numbered(n: string) {
    return (this.byNumber.get(n) ?? []).map(i => this.mark(i));
  }

  nearby(x0: number, z0: number, x1: number, z1: number) {
    const hits: AddressMark[] = [];
    for (let x = Math.max(-128, Math.floor(x0 / cell)); x <= Math.min(127, Math.floor(x1 / cell)); x++) {
      for (let z = Math.max(-128, Math.floor(z0 / cell)); z <= Math.min(127, Math.floor(z1 / cell)); z++) {
        for (const i of this.cells.get(x * 256 + z) ?? []) {
          const [, , , dx, dz] = this.data.doors[i];
          if (dx >= x0 && dx <= x1 && dz >= z0 && dz <= z1) hits.push(this.mark(i));
        }
      }
    }
    return hits;
  }

  coversRecord(r: DoorRecord) {
    const p = pointOn(r.poly, r.door) ?? r.poly?.[0];
    return !!p && this.contains(p[0], p[1]);
  }

  private candidates(r: DoorRecord): Segment[] {
    if (!r.street || !r.poly || r.lm || r.story || r.custom || r.private || r.lot?.custom ||
        r.lot?.private || r.lot?.exact || r.use === 'canopy' || r.use === 'shed' ||
        (r.id && this.skip.has(r.id))) return [];
    const p = pointOn(r.poly, r.door);
    if (!p || !this.contains(...p)) return [];
    let found: number | undefined;
    for (const i of this.frontCells.get(bucket(...p)) ?? []) {
      const front = this.data.fronts[i];
      if (!inside(front[0], ...p)) continue;
      if (found !== undefined) return [];
      found = i;
    }
    if (found === undefined) return [];
    const c = this.centres.get(found), own = centre(r.poly, r.holes);
    if (!c || !own || !inside(this.data.fronts[found][0], ...own) ||
        !inside(r.poly.flat(), c[0], c[1]) ||
        r.holes?.some(h => inside(h.flat(), c[0], c[1]))) return [];
    const key = streetKey(r.street);
    return this.data.fronts[found][1].filter(([i]) => this.keys[this.data.doors[i][1]] === key);
  }

  getParcelLabels(r: DoorRecord) {
    return this.candidates(r).map(([i]) => this.mark(i));
  }

  /** A unique street label on this parcel, or one uniquely crossing the physical front. */
  numberFor(r: DoorRecord): string | undefined {
    const segments = this.candidates(r);
    if (!segments.length) return;
    const labels = new Set(segments.map(([i]) => this.data.doors[i][2]));
    if (labels.size === 1) return labels.values().next().value;
    const front = frontage(r);
    if (!front) return;
    const hits = segments.filter(s => crossing(front[0], front[1], s));
    if (hits.length === 1) return this.data.doors[hits[0][0]][2];
  }
}
