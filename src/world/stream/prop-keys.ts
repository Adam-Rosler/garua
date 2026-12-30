import { loadGBin, type GBin } from '../../core/gbin';
import { NTX, TILE, TX0, TZ0, tidx } from './grid';
import type { Props } from './props';

// Props and broken pieces share tile-relative keys. A rebake can insert an
// object at the start of a tile, changing every ordinal that follows it.
type Bank = Pick<Props, 'meta' | 'types' | 'T' | 'X' | 'Y' | 'Z' | 'off' | 'tileOf'>;
type Mark = [model: string, x: number, y: number, z: number];
const street = /^(-?\d+)_(-?\d+)#(\d+)$/;
const history = new Set(['nc68eab380a', 'n6f746af766']);

export function propIndex(off: Uint32Array, key: string) {
  const m = street.exec(key);
  if (!m) return -1;
  const tile = tidx(+m[1], +m[2]);
  if (tile < 0 || tile + 1 >= off.length) return -1;
  const i = off[tile] + +m[3];
  return i < off[tile + 1] ? i : -1;
}

function keyOf(p: Bank, i: number) {
  const a = p.tileOf(i);
  return `${TX0 + a % NTX}_${TZ0 + Math.floor(a / NTX)}#${i - p.off[a]}`;
}

const cm = (x: number) => Math.round(x * 100) / 100;
export function savedProps(p: Bank, removed: Uint8Array) {
  const gone: string[] = [], marks: Mark[] = [];
  for (let i = 0; i < removed.length; i++) {
    if (removed[i] !== 1) continue;
    gone.push(keyOf(p, i));
    marks.push([p.types[p.T[i]], cm(p.X[i]), cm(p.Y[i]), cm(p.Z[i])]);
  }
  return { build: p.meta?.build, gone, marks };
}

// Older releases stored only the tile ordinal. Read this small catalogue
// exclusively for a legacy save that actually contains street damage.
function lookup(g: GBin, key: string): Mark | undefined {
  const a = g.arr, i = propIndex(a.off, key), m = street.exec(key);
  if (i < 0 || !m || a.type[i] === 65535) return;
  return [g.meta.types[a.type[i]], +m[1] * TILE + a.x[i] / 100, a.y[i] / 10, +m[2] * TILE + a.z[i] / 100];
}

function closest(p: Bank, mark: Mark, taken: Set<number>) {
  const [model, x, y, z] = mark;
  if (!model || ![x, y, z].every(Number.isFinite)) return -1;
  // Include neighbouring tiles and currently destroyed objects. Spatial
  // streaming queries skip those until the previous save has been unloaded.
  let win = -1, best = Infinity, runner = Infinity;
  for (let tz = Math.floor((z - .65) / TILE); tz <= Math.floor((z + .65) / TILE); tz++) {
    for (let tx = Math.floor((x - .65) / TILE); tx <= Math.floor((x + .65) / TILE); tx++) {
      const t = tidx(tx, tz);
      if (t < 0) continue;
      for (let i = p.off[t]; i < p.off[t+1]; i++) {
        if (p.types[p.T[i]] !== model || Math.abs(p.Y[i] - y) > .55 || taken.has(i)) continue;
        const d = (p.X[i]-x)**2 + (p.Z[i]-z)**2;
        if (d > .65 ** 2) continue;
        if (d < best) { runner = best; best = d; win = i; }
        else if (d < runner) runner = d;
      }
    }
  }
  // A row of identical posts may have moved. Skip ambiguous matches.
  return best > .02 ** 2 && runner < best * 1.6 ? -1 : win;
}

async function oldCatalog(build: string): Promise<GBin | undefined> {
  if (!history.has(build)) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const file = loadGBin(`data/stream/history/${build}.gbin`, 25);
    return await Promise.race([file, new Promise<undefined>(resolve => {
      timer = setTimeout(() => resolve(undefined), 4500);
    })]);
  } catch { return; }
  finally { clearTimeout(timer); }
}

function sameProp(p: Bank, key: string, mark: Mark): boolean {
  const i = propIndex(p.off, key);
  if (i < 0) return false;
  const [model, x, y, z] = mark;
  return p.types[p.T[i]] === model &&
    Math.abs(p.X[i] - x) <= .15 && Math.abs(p.Y[i] - y) <= .3 && Math.abs(p.Z[i] - z) <= .15;
}

export async function alignStreetSave(p: Bank | undefined, data: any, read = oldCatalog) {
  const w = data?.world;
  if (!p?.meta?.build || !w?.build) return data;
  const removed: string[] = Array.isArray(w.gone) ? w.gone : [];
  const marks = new Map<string, Mark>();
  removed.forEach((k, i) => {
    const m = w.marks?.[i];
    if (Array.isArray(m) && m.length === 4) marks.set(k, [m[0], m[1], m[2], m[3]]);
  });
  if (p.meta.build === w.build) {
    let shifted = false;
    for (const [k, m] of marks) if (!sameProp(p, k, m)) { shifted = true; break; }
    if (!shifted) return data;
  }
  const d = data.destruct;
  const keys = new Set<string>([...removed, ...(d?.gone ?? []).map((q: any[]) => q[0]),
    ...(d?.heaps ?? []).map((q: any) => q.key), ...(data.traffic?.trash ?? []).map((q: any) => q.key)]
    .filter(k => typeof k === 'string' && street.test(k)));
  const catalog = p.meta.build !== w.build && [...keys].some(k => !marks.has(k)) ? await read(w.build) : undefined;
  const matched = new Map<string, string>(), taken = new Set<number>();
  for (const k of keys) {
    const mark = marks.get(k) ?? (catalog && lookup(catalog, k));
    if (!mark) continue;
    const i = closest(p, mark, taken);
    if (i >= 0) { taken.add(i); matched.set(k, keyOf(p, i)); }
  }
  // Leave indoor furniture, building damage, people and mission state intact.
  const keep = (k: string) => !keys.has(k) || matched.has(k);
  const map = (k: string) => matched.get(k) ?? k;
  const relink = (q: any) => matched.has(q.key) ? { ...q, key: map(q.key) } : q;
  const world = { build: p.meta.build, gone: removed.filter(keep).map(map) };
  const destruct = d && { ...d,
    gone: d.gone?.filter(([k]: any[]) => keep(k)).map(([k,...row]: any[]) => [map(k), ...row]),
    heaps: d.heaps?.filter((q: any) => keep(q.key)).map(relink) };
  const traffic = data.traffic?.trash ? { ...data.traffic,
    trash: data.traffic.trash.filter((q: any) => keep(q.key)).map(relink) } : data.traffic;
  return { ...data, world, destruct, traffic };
}

