import { fetchAgain } from '../../core/again';
/** Cartography worker: draws Miraflores into square tiles and finds routes, so the main thread never does heavy map work.
 *  In:  init{map,relief,sea} · tile{key,k,x,z,style} · route{id,from,to,walk} · near{id,x,z} · drop{keys}
 *  Out: ready{…light data} · tile{key,bmp} · route{id,…} · near{id,…} · fail{err} */
type Ring = number[];
interface Road { c: number; n: number; w: number; p: Ring; o?: 1; l?: 1 | -1; k?: 1; r?: 1; b?: Box; d?: Path2D }
interface Area { k: string; p: Ring[]; n?: string; b?: Box; d?: Path2D }
interface Way { k: string; p: Ring; b?: Box; d?: Path2D }
type Box = [number, number, number, number];
const W: any = self, T = 512, AP = 2;
let M: any, relief: ImageBitmap | null = null, sea: any = null, seaP: Path2D, coastP: Path2D, cliffP: Path2D, pierP: Path2D, distP: Path2D, notDist: Path2D, contour: [number, Path2D][] = [];
const campuses: { b: Box; path: Path2D; marker?: boolean }[] = [];
const cells = new Map<string, { h: number; p: Path2D }[]>();

/** colours of the two sheets: `sea` = night-teal chart (HUD, map screen), `press` = printed city guide (phone) */
interface Pal { land: string; out: string; sea: string[]; line: string; coast: string; relief: [GlobalCompositeOperation, number]; area: Record<string, string>; tree: string; bld: string[]; shadow: string; casing: string; road: string[]; tunnel: string; path: string; cycle: string; stairs: string; cliff: string; pier: string; border: string; arrow: string; dirt: string }
const PAL: Record<string, Pal> = {
  sea: {
    land: '#152c2f', out: 'rgba(7,18,20,.4)', sea: ['#0a262e', '#0b2932', '#0d2e38', '#103540', '#143e4a'], line: 'rgba(111,183,189,.2)', coast: '#66aab0', relief: ['soft-light', 1],
    area: { park: '#1f4d3c', grass: '#1b4237', golf: '#1d4b39', garden: '#1d463a', pitch: '#27604d', playground: '#2b5a48', school: '#1b3639', cemetery: '#1e3f3a', parking: '#1a3336', pool: '#2f8c9d', beach: '#8d7d58', huaca: '#7d5e3e', plaza: '#24413f' }, tree: 'rgba(120,190,140,.14)',
    bld: ['#20393c', '#233f42', '#284649', '#2d4e51', '#345759', '#3d6264', '#486d6e'], shadow: 'rgba(5,15,17,.34)', casing: '#0b1a1c', dirt: '#0b1a1c',
    road: ['#4a605c', '#667a73', '#7b8e85', '#7f9288', '#a5a591', '#c2b89d', '#d8ccae', '#e9dbbc', '#eddfc0', '#8d7d5b'], tunnel: 'rgba(230,216,185,.42)', path: '#516b66', cycle: '#4d9c97', stairs: '#8fa39b', cliff: '#a3b3a6', pier: '#8f958a', border: 'rgba(236,226,204,.5)', arrow: 'rgba(8,21,23,.62)',
  },
  press: {
    land: '#ece3cf', out: 'rgba(214,203,178,.45)', sea: ['#8fbcc1', '#97c2c6', '#a1c9cc', '#adD1d2', '#bbdad9'], line: 'rgba(40,96,104,.24)', coast: '#3f7f86', relief: ['multiply', .5],
    area: { park: '#b9cf9f', grass: '#c9d8ae', golf: '#b3cc98', garden: '#c4d6a9', pitch: '#a6c795', playground: '#c9d59b', school: '#e2d5bd', cemetery: '#cbd2b1', parking: '#e0d7c4', pool: '#7fc3cf', beach: '#f1dfae', huaca: '#d8ab78', plaza: '#ddd0b6' }, tree: 'rgba(66,110,62,.2)',
    bld: ['#ddd1ba', '#d8cbb3', '#d1c3aa', '#c8b99f', '#beae94', '#b3a288', '#a7967c'], shadow: 'rgba(92,72,40,.17)', casing: '#bfae8d', dirt: '#bfae8d',
    road: ['#f7f1e3', '#f8f2e4', '#fbf7ec', '#fbf7ec', '#fff9ea', '#ffe6a8', '#ffd16b', '#f6b63a', '#f2a900', '#e7c98f'], tunnel: 'rgba(176,132,34,.5)', path: '#b7a582', cycle: '#4c9a90', stairs: '#9b8662', cliff: '#9a8157', pier: '#8c7d62', border: 'rgba(120,64,40,.5)', arrow: 'rgba(120,98,58,.7)',
  },
};
/** least width on screen per class (px) at the scales .25 .5 1 2 */
const MINW = [[0, .5, .65, .7, 1.3, 1.9, 2.4, 2.9, 3.2, 1.3], [.45, .9, 1.25, 1.3, 2.2, 3, 3.6, 4.2, 4.6, 2], [1.7, 2.6, 3.6, 3.6, 5, 6.2, 7.4, 8, 8.4, 4], [3, 4.6, 7, 7, 9, 11, 13, 13, 13, 7]];

const bbox = (p: Ring, pad = 0): Box => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < p.length; i += 2) { const x = p[i], z = p[i + 1]; if (x < a) a = x; if (x > c) c = x; if (z < b) b = z; if (z > d) d = z; } return [a - pad, b - pad, c + pad, d + pad]; };
const hits = (b: Box, q: Box) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1];
function trace(P: Path2D, p: Ring, close: boolean) { P.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) P.lineTo(p[i], p[i + 1]); if (close) P.closePath(); return P; }
const path = (rs: Ring[], close: boolean) => { const P = new Path2D(); for (const r of rs) trace(P, r, close); return P; };
const roadPath = (r: Road) => r.d ??= trace(new Path2D(), r.p, false);

let bldg = ''; const recs = new Map<string, Promise<any[]>>();
/** building records of one 128 m tile (public/data/bldg) */
const recTile = (tx: number, tz: number) => { const k = `${tx}_${tz}`; let p = recs.get(k); if (!p) { recs.set(k, p = fetch(bldg.replace('__TILE__',k)).then(r => r.ok && /json/.test(r.headers.get('content-type') ?? 'json') ? r.json() : []).catch(() => [])); if (recs.size > 40) recs.delete(recs.keys().next().value!); } return p; };
/** Give short streets a search target without adding any printed labels.
 * The midpoint of the longest segment is on the mapped road, even on bends. */
function streetSearchPins(roads: Road[], names: string[], labels: number[][]): [number, number, number][] {
  const drawn = new Set(labels.map(l => names[l[0]]));
  const best = new Map<string, [number, number, number, number]>();
  for (const { n, p } of roads) {
    const name = names[n];
    if (!name || drawn.has(name)) continue;
    for (let i = 2; i + 1 < p.length; i += 2) {
      const x = p[i - 2], z = p[i - 1], dx = p[i] - x, dz = p[i + 1] - z;
      const size = dx * dx + dz * dz;
      if (size > (best.get(name)?.[3] ?? 0)) best.set(name, [n, x + dx / 2, z + dz / 2, size]);
    }
  }
  return Array.from(best.values(), ([n, x, z]) => [n, x, z] as [number, number, number]);
}
async function init(m: any) { bldg = m.bldg;
  const [a, b, c] = await Promise.all([fetchAgain(m.map).then(r => { if (!r.ok) throw new Error('map.json ' + r.status); return r.json(); }), fetchAgain(m.relief).then(r => r.ok ? r.blob() : null).then(x => x && createImageBitmap(x)).catch(() => null), fetchAgain(m.sea).then(r => r.ok ? r.json() : null).catch(() => null)]);
  M = a; relief = b; sea = c; const [x0, z0, x1, z1] = M.box as Box, far = 6000;
  // the sea runs on beyond the surveyed sheet
  const grow = (r: Ring) => { const o = r.slice(); for (let i = 0; i < o.length; i += 2) { if (o[i] <= x0 + 1) o[i] -= far; if (o[i + 1] >= z1 - 1) o[i + 1] += far; if (o[i] >= x1 - 1) o[i] += far; } return o; };
  M.sea = M.sea.map((p: Ring[]) => p.map(grow)); seaP = path(M.sea.flat(), true); coastP = path(M.coast, false); pierP = path(M.piers.flat(), true); distP = path(M.district.flat(), true); notDist = path(M.district.flat(), true); notDist.rect(x0 - far, z0 - far, x1 - x0 + 2 * far, z1 - z0 + 2 * far);
  for (const d of [2, 5, 9, 13]) { const P = new Path2D(); for (const q of sea?.contours ?? []) if (q.d === d) trace(P, q.p, false); contour.push([d, P]); }
  cliffP = hachures(M.cliffs); for (const r of M.roads as Road[]) r.b = bbox(r.p, 12); for (const r of M.paths as Way[]) r.b = bbox(r.p, 4); for (const r of M.areas as Area[]) r.b = bbox(r.p[0], 2);
  campuses.length = 0;
  for (const site of M.pois) {
    if (!site.verified || !['school','university','kindergarten','college'].includes(site.cat)) continue;
    if (!site.ring?.length) {
      // A dashed locator is a UI marker, never a traced property line.
      const {x,z,markerRadius:r} = site;
      if (r) {
        const dot = new Path2D();
        dot.arc(x,z,r,0,Math.PI*2);
        campuses.push({b:bbox([x,z],r+2),path:dot,marker:true});
      }
      continue;
    }
    const ring = site.ring.flat();
    campuses.push({b:bbox(ring, 2),path:path([ring], true)});
  }
  W.postMessage({ t: 'ready', box: M.box, names: M.names, streetAliases: M.aliases ?? {}, streetSearchPins: streetSearchPins(M.roads, M.names, M.labels), labels: M.labels, zones: M.zones, pois: M.pois, district: M.district, soundings: sea?.soundings ?? [], areas: (M.areas as Area[]).filter(q => q.n).map(q => ({ k: q.k, n: q.n, b: q.b })), classes: M.classes }); setTimeout(graph, 60);
}
/** short tapering strokes on the low side (right hand) of a cliff line, the way sea charts draw steep coast */
function hachures(lines: Ring[]) {
  const P = new Path2D(); let n = 0; for (const p of lines) { let carry = 0; for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], L = Math.hypot(dx, dz); if (L < .01) continue; const ux = dx / L, uz = dz / L; for (let s = carry; s < L; s += 7.5) { const x = p[i] + ux * s, z = p[i + 1] + uz * s, len = 12 + ((n * 7919) % 11), nx = -uz, nz = ux, tw = ((n * 31) % 7 - 3) * .5; P.moveTo(x - ux * 1.5, z - uz * 1.5); P.lineTo(x + ux * 1.5, z + uz * 1.5); P.lineTo(x + nx * len + ux * tw, z + nz * len + uz * tw); P.closePath(); n++; carry = s + 7.5 - L; } } } return P;
}
function cell(key: string) {
  let c = cells.get(key); if (c) return c; const list: Ring[] | undefined = M.buildings[key]; const [cx, cz] = key.split('_').map(Number), S = M.buildingCell; const H = [4, 7, 11, 18, 30, 50, 999], P = H.map(() => new Path2D()), n = H.map(() => 0);
  for (const b of list ?? []) { const i = H.findIndex(x => b[0] < x); n[i]++; const p = P[i], ox = cx * S, oz = cz * S; p.moveTo(b[1] / 10 + ox, b[2] / 10 + oz); for (let k = 3; k < b.length; k += 2) p.lineTo(b[k] / 10 + ox, b[k + 1] / 10 + oz); p.closePath(); }
  c = P.map((p, i) => ({ h: [3, 5.5, 9, 14, 23, 38, 60][i], p })).filter((_, i) => n[i]); cells.set(key, c); if (cells.size > 220) cells.delete(cells.keys().next().value!); return c;
}
const rnd = (a: number, b: number) => { let h = Math.imul(a, 374761393) + Math.imul(b, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };

function tile(k: number, tx: number, tz: number, style: string): ImageBitmap {
  const S = T / 2 ** k, ppm = 2 ** k, px = 1 / ppm, X0 = tx * S, Z0 = tz * S, P = PAL[style] ?? PAL.sea, cv = new OffscreenCanvas(T + 2 * AP, T + 2 * AP), g = cv.getContext('2d', { alpha: false, willReadFrequently: true })! as OffscreenCanvasRenderingContext2D; const q: Box = [X0 - 24, Z0 - 24, X0 + S + 24, Z0 + S + 24]; const [bx0, bz0, bx1, bz1] = M.box as Box;
  g.setTransform(ppm, 0, 0, ppm, -X0 * ppm + AP, -Z0 * ppm + AP); g.lineJoin = 'round'; g.lineCap = 'round'; g.fillStyle = P.land; g.fillRect(q[0], q[1], S + 48, S + 48);
  const relDraw = (al: number) => { if (!relief) return; g.globalCompositeOperation = P.relief[0]; g.globalAlpha = P.relief[1] * al; g.imageSmoothingQuality = 'high'; g.drawImage(relief, bx0, bz0, relief.width * 4, relief.height * 4); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; };
  // --- sea: depth steps, waterlines along the shore
  g.save(); g.clip(seaP); g.fillStyle = P.sea[2]; g.fillRect(q[0], q[1], S + 48, S + 48);
  if (contour.length) { g.lineWidth = Math.max(1.1 * px, .5); g.strokeStyle = P.line; for (const [d, c] of contour) { g.globalAlpha = d === 9 ? 1 : .6; g.stroke(c); } g.globalAlpha = 1; }
  for (const [d, i] of [[150, 2], [96, 3], [58, 3], [30, 4], [12, 4]] as [number, number][]) { if (d * ppm < 3) continue; g.lineWidth = 2 * d + 2 * Math.max(1.1 * px, .6); g.strokeStyle = P.line; g.stroke(coastP); g.lineWidth = 2 * d; g.strokeStyle = P.sea[i]; g.stroke(coastP); } g.restore();
  // --- ground
  for (const a of M.areas as Area[]) { if (!hits(a.b!, q)) continue; const w = a.b![2] - a.b![0]; if (w * ppm < 1.5) continue; g.fillStyle = P.area[a.k] ?? P.area.grass; const d = a.d ??= path(a.p, true); g.fill(d, 'evenodd'); if (ppm >= 1 && (a.k === 'park' || a.k === 'garden' || a.k === 'golf' || a.k === 'cemetery')) trees(g, a, d, q, P, ppm); if (a.k === 'pitch' && ppm >= 2) { g.lineWidth = Math.max(.5, px); g.strokeStyle = P.tree; g.stroke(d); } if (a.k === 'huaca') { g.save(); g.clip(d, 'evenodd'); g.lineWidth = Math.max(px, .7); g.strokeStyle = 'rgba(0,0,0,.22)'; for (let z = Math.floor(a.b![1] / 5) * 5; z < a.b![3]; z += 5) { g.beginPath(); g.moveTo(a.b![0], z); g.lineTo(a.b![2], z + 9); g.stroke(); } g.restore(); } }
  relDraw(1); if (ppm >= .5) { g.fillStyle = P.cliff; g.globalAlpha = ppm >= 2 ? .55 : .5; g.fill(cliffP); g.globalAlpha = 1; }
  // --- footways
  if (ppm >= 1) for (const w of M.paths as Way[]) { if (!hits(w.b!, q)) continue; const d = w.d ??= trace(new Path2D(), w.p, false); if (w.k === 'stairs') { g.lineCap = 'butt'; g.strokeStyle = P.stairs; g.lineWidth = Math.max(2.6, 2.4 * px); g.setLineDash([Math.max(.5, .8 * px), Math.max(.6, 1.2 * px)]); g.stroke(d); g.setLineDash([]); g.lineCap = 'round'; continue; } g.strokeStyle = w.k === 'cycle' ? P.cycle : P.path; g.lineWidth = Math.max(w.k === 'plaza' ? 2.4 : 1.4, px); g.globalAlpha = w.k === 'plaza' ? .6 : .85; if (w.k === 'path') g.setLineDash([3, 2.6]); g.stroke(d); g.setLineDash([]); g.globalAlpha = 1; }
  // --- houses with a midday shadow (the sun stands in the north)
  const B = M.buildingCell; const c0 = Math.floor((X0 - 30) / B), c1 = Math.floor((X0 + S + 30) / B), d0 = Math.floor((Z0 - 30) / B), d1 = Math.floor((Z0 + S + 30) / B); const list: { h: number; p: Path2D }[] = []; for (let a = c0; a <= c1; a++) for (let b = d0; b <= d1; b++) list.push(...cell(a + '_' + b));
  if (ppm >= 1) { g.fillStyle = P.shadow; for (const b of list) { const m = Math.min(24, b.h * .5), n = Math.max(1, Math.min(4, Math.round(m * ppm / 7))); for (let i = 1; i <= n; i++) { const f = m * i / n; g.save(); g.translate(f * .42, f); g.globalAlpha = 1 / n + .18; g.fill(b.p); g.restore(); } } g.globalAlpha = 1; }
  for (const b of list) { const i = [3, 5.5, 9, 14, 23, 38, 60].indexOf(b.h); g.fillStyle = P.bld[i]; g.globalAlpha = ppm < .5 ? .8 : 1; g.fill(b.p); if (ppm >= 2) { g.lineWidth = Math.max(.35, px * .8); g.strokeStyle = P.shadow; g.stroke(b.p); } } g.globalAlpha = 1;
  // School outlines use public site boundaries, independent of the roof meshes.
  if (ppm >= .5) {
    g.save();
    g.fillStyle = P === PAL.press ? 'rgba(161,101,50,.13)' : 'rgba(239,194,113,.13)';
    g.strokeStyle = P === PAL.press ? 'rgba(147,88,32,.66)' : 'rgba(247,203,127,.72)';
    g.lineWidth = 1.3 * px;
    for (const site of campuses) if (hits(site.b,q)) {
      if (site.marker) g.setLineDash([3*px, 3*px]);
      else g.fill(site.path);
      g.stroke(site.path);
      if (site.marker) g.setLineDash([]);
    }
    g.restore();
  }
  // --- streets
  const L = Math.max(0, Math.min(3, k + 2)), wide = (r: Road) => { const m = MINW[L][r.c] * (r.k ? .75 : 1); return m === 0 ? 0 : Math.max(ppm >= 1 ? r.w * (r.c >= 4 ? 1.08 : .92) : 0, m * px); }; const vis = (M.roads as Road[]).filter(r => hits(r.b!, q)).sort((a, b) => (a.l === -1 ? -9 : a.l === 1 ? 20 : 0) + a.c - ((b.l === -1 ? -9 : b.l === 1 ? 20 : 0) + b.c)); const cs = ppm >= 1 ? Math.max(1.1 * px, .55) : .9 * px;
  const strokes = (set: Road[]) => { for (const r of set) { const w = wide(r); if (!w || (ppm < 1 && r.c < 3)) continue; g.lineWidth = w + 2 * cs; g.strokeStyle = P.casing; g.stroke(roadPath(r)); } for (const r of set) { const w = wide(r); if (!w) continue; g.lineWidth = w; g.strokeStyle = P.road[r.c]; g.stroke(roadPath(r)); } };
  g.lineCap = 'butt'; g.setLineDash([5, 4]); g.strokeStyle = P.tunnel; for (const r of vis) if (r.l === -1) { g.lineWidth = Math.max(1.4 * px, wide(r) * .7); g.stroke(roadPath(r)); } g.setLineDash([]); g.lineCap = 'round';
  strokes(vis.filter(r => !r.l)); g.lineCap = 'butt'; strokes(vis.filter(r => r.l === 1)); g.lineCap = 'round';
  if (ppm >= 2) for (const r of vis) if (r.o && r.l !== -1 && r.w > 2.9) arrows(g, r, q, P, px);
  // --- shore, pier, limits
  g.lineWidth = Math.max(1.5 * px, .8); g.strokeStyle = P.coast; g.stroke(coastP); g.fillStyle = P.pier; g.fill(pierP); g.strokeStyle = P.casing; g.lineWidth = px; g.stroke(pierP);
  g.fillStyle = P.out; g.fill(notDist, 'evenodd'); g.strokeStyle = P.border; g.lineCap = 'butt'; g.lineWidth = Math.max(1.6 * px, 1); const u = Math.max(7 * px, 5); g.setLineDash([u, u * .5, u * .22, u * .5]); g.globalAlpha = .75; g.stroke(distP); g.setLineDash([]); g.globalAlpha = 1;
  return cv.transferToImageBitmap();
}
function trees(g: OffscreenCanvasRenderingContext2D, a: Area, d: Path2D, q: Box, P: Pal, ppm: number) {
  const st = ppm >= 2 ? 7.5 : 11, b = a.b!, x0 = Math.floor(Math.max(b[0], q[0]) / st), x1 = Math.ceil(Math.min(b[2], q[2]) / st), z0 = Math.floor(Math.max(b[1], q[1]) / st), z1 = Math.ceil(Math.min(b[3], q[3]) / st); if ((x1 - x0) * (z1 - z0) > 9000) return; g.save(); g.clip(d, 'evenodd'); g.fillStyle = P.tree; g.beginPath(); for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const r = rnd(i, j); if (r < .42) continue; const x = (i + rnd(j, i) * .8) * st, z = (j + rnd(i + 91, j) * .8) * st, R = (1.5 + r * 2.4) * (ppm >= 2 ? 1 : 1.3); g.moveTo(x + R, z); g.arc(x, z, R, 0, 6.3); } g.fill(); g.restore();
}
/** one-way: a slim chevron every 60 m, pointing with the traffic */
function arrows(g: OffscreenCanvasRenderingContext2D, r: Road, q: Box, P: Pal, px: number) {
  const p = r.p, gap = 58; let s = 26; g.strokeStyle = P.arrow; g.lineWidth = Math.max(.75, px * 1.5); g.lineCap = 'butt'; g.lineJoin = 'miter'; const a = Math.min(1.9, r.w * .24); g.beginPath();
  for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], L = Math.hypot(dx, dz); if (L < .01) continue; const ux = dx / L, uz = dz / L; while (s < L) { const x = p[i] + ux * s, z = p[i + 1] + uz * s; if (x > q[0] && x < q[2] && z > q[1] && z < q[3]) { g.moveTo(x - ux * a - uz * a, z - uz * a + ux * a); g.lineTo(x + ux * a * .4, z + uz * a * .4); g.lineTo(x - ux * a + uz * a, z - uz * a - ux * a); } s += gap; } s -= L; } g.stroke(); g.lineCap = 'round'; g.lineJoin = 'round';
}

// ------------------------------------------------------------------ routes
let NX: Float32Array, NZ: Float32Array, off: Uint32Array, to: Uint32Array, len: Float32Array, spd: Float32Array, nam: Uint16Array, flg: Uint8Array, ready = false; const grid = new Map<number, number[]>(), GC = 48; let eFrom: Uint32Array;
const KMH = [16, 18, 30, 32, 42, 48, 54, 62, 70, 0];
/** Directed graph: streets for vehicles, streets + footways for walking (flag 1 = vehicle may use, 2 = on foot).
 *  The published lines are thinned out, so a side street may end half a metre beside the line it meets and a crossing may have lost its common vertex: `mend` cuts the lines there. */
function graph() {
  const id = new Map<number, number>(), xs: number[] = [], zs: number[] = []; const node = (x: number, z: number) => { const k = Math.round((x + 8000) * 10) * 200000 + Math.round((z + 8000) * 10); let i = id.get(k); if (i === undefined) { i = xs.length; id.set(k, i); xs.push(x); zs.push(z); } return i; };
  const S: Seg[] = [], ends: [number, number, number][] = []; let way = 0; const line = (p: Ring, lv: number, v: number, n: number, f: number, back: number) => { let a = node(p[0], p[1]); ends.push([a, way, lv]); for (let i = 2; i < p.length; i += 2) { const b = node(p[i], p[i + 1]); if (b !== a) S.push({ a, b, way, lv, v, n, f, back, cut: [] }); a = b; } ends.push([a, way, lv]); way++; };
  for (const r of M.roads as Road[]) { const car = r.c === 9 ? 0 : 1, foot = r.c >= 7 || r.l === -1 ? 0 : 2; line(r.p, r.l ?? 0, KMH[r.c] / 3.6 || 5, r.n, car | foot, (r.o || r.r ? 0 : car) | foot); } for (const r of M.paths as Way[]) line(r.p, r.k === 'bridge' ? 1 : 0, 1.4, 65535, 2, 2);
  mend(S, ends, xs, zs, node); const E: [number, number, number, number, number, number][] = []; const edge = (a: number, b: number, q: Seg) => { const L = Math.hypot(xs[a] - xs[b], zs[a] - zs[b]); if (L > 0) E.push([a, b, L, q.v, q.n, q.f], [b, a, L, q.v, q.n, q.back]); };
  for (const q of S) { let a = q.a; if (q.cut.length > 1) q.cut.sort((i, j) => i[0] - j[0]); for (const [, c] of q.cut) if (c !== a && c !== q.b) { edge(a, c, q); a = c; } edge(a, q.b, q); }
  E.sort((a, b) => a[0] - b[0]); const n = xs.length; NX = Float32Array.from(xs); NZ = Float32Array.from(zs); off = new Uint32Array(n + 1); to = new Uint32Array(E.length); eFrom = new Uint32Array(E.length); len = new Float32Array(E.length); spd = new Float32Array(E.length); nam = new Uint16Array(E.length); flg = new Uint8Array(E.length);
  E.forEach((e, i) => { off[e[0] + 1]++; eFrom[i] = e[0]; to[i] = e[1]; len[i] = e[2]; spd[i] = e[3]; nam[i] = e[4]; flg[i] = e[5]; const m = Math.max(1, Math.ceil(e[2] / GC * 2)); let lk = -1; if (e[5]) for (let s = 0; s <= m; s++) { const x = xs[e[0]] + (xs[e[1]] - xs[e[0]]) * s / m, z = zs[e[0]] + (zs[e[1]] - zs[e[0]]) * s / m, k = (Math.floor(x / GC) + 500) * 1000 + Math.floor(z / GC) + 500; if (k !== lk) { let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(i); lk = k; } } }); for (let i = 0; i < n; i++) off[i + 1] += off[i]; islands(); ready = true;
}
interface Seg { a: number; b: number; way: number; lv: number; v: number; n: number; f: number; back: number; cut: [number, number][] }
function mend(S: Seg[], ends: [number, number, number][], xs: number[], zs: number[], node: (x: number, z: number) => number) {
  const C = 24, REACH = .75, G = new Map<number, number[]>(), key = (x: number, z: number) => (x + 1000) * 4000 + z + 1000, n = S.length; S.forEach((q, i) => { const x0 = Math.floor(Math.min(xs[q.a], xs[q.b]) / C - .04), x1 = Math.floor(Math.max(xs[q.a], xs[q.b]) / C + .04), z0 = Math.floor(Math.min(zs[q.a], zs[q.b]) / C - .04), z1 = Math.floor(Math.max(zs[q.a], zs[q.b]) / C + .04); for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { if (x1 > x0 && z1 > z0) { const dx = xs[q.b] - xs[q.a], dz = zs[q.b] - zs[q.a], cx = (x + .5) * C - xs[q.a], cz = (z + .5) * C - zs[q.a]; if (Math.abs(cx * dz - cz * dx) > C * .76 * (Math.abs(dx) + Math.abs(dz))) continue; } const k = key(x, z); let l = G.get(k); if (!l) G.set(k, l = []); l.push(i); } });
  const seen = new Set<number>(), join: [number, number][] = []; const meet = (q: Seg, t: number, v: number, L: number) => { if (v === q.a || v === q.b) return; if (t * L < REACH) join.push([v, q.a]); else if ((1 - t) * L < REACH) join.push([v, q.b]); else q.cut.push([t, v]); };
  // crossings on one level
  for (const l of G.values()) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const p = S[l[i]], q = S[l[j]]; if (p.way === q.way || p.lv !== q.lv || p.a === q.a || p.a === q.b || p.b === q.a || p.b === q.b) continue; const ax = xs[p.a], az = zs[p.a], bx = xs[p.b] - ax, bz = zs[p.b] - az, cx = xs[q.a], cz = zs[q.a], dx = xs[q.b] - cx, dz = zs[q.b] - cz, D = bx * dz - bz * dx; if (Math.abs(D) < 1e-6) continue; const t = ((cx - ax) * dz - (cz - az) * dx) / D, u = ((cx - ax) * bz - (cz - az) * bx) / D; if (t < 0 || t > 1 || u < 0 || u > 1) continue; const k = l[i] * n + l[j]; if (seen.has(k)) continue; seen.add(k); const Lp = Math.hypot(bx, bz), Lq = Math.hypot(dx, dz), v = t * Lp < REACH ? p.a : (1 - t) * Lp < REACH ? p.b : u * Lq < REACH ? q.a : (1 - u) * Lq < REACH ? q.b : node(ax + bx * t, az + bz * t); meet(p, t, v, Lp); meet(q, u, v, Lq); }
  // ends beside a line; the end of a bridge or a tunnel stands on the ground
  for (const [v, w, lv] of ends) { const x = xs[v], z = zs[v]; for (const i of G.get(key(Math.floor(x / C), Math.floor(z / C))) ?? []) { const q = S[i]; if (q.way === w || q.lv && q.lv !== lv || v === q.a || v === q.b) continue; const dx = xs[q.b] - xs[q.a], dz = zs[q.b] - zs[q.a], L2 = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((x - xs[q.a]) * dx + (z - zs[q.a]) * dz) / L2)); if (Math.hypot(xs[q.a] + dx * t - x, zs[q.a] + dz * t - z) < REACH) meet(q, t, v, Math.sqrt(L2)); } }
  for (const [a, b] of join) S.push({ a, b, way: -1, lv: 0, v: 5, n: 65535, f: 3, back: 3, cut: [] });
}
/** the big network of each kind: for walking the largest connected part, for driving the largest part in which every place is reached from every other one. Starts and goals are only looked for there */
let comp: Uint8Array[] = [];
function islands() {
  const n = NX.length, back = new Uint32Array(n + 1), from = new Uint32Array(to.length); for (let e = 0; e < to.length; e++) back[to[e] + 1]++; for (let i = 0; i < n; i++) back[i + 1] += back[i]; const at = back.slice(); for (let e = 0; e < to.length; e++) from[at[to[e]]++] = e;
  const flood = (s: number, bit: number, rev: boolean) => { const v = new Uint8Array(n), q = [s]; v[s] = 1; while (q.length) { const i = q.pop()!, a = rev ? back : off; for (let k = a[i]; k < a[i + 1]; k++) { const e = rev ? from[k] : k; if (!(flg[e] & bit)) continue; const j = rev ? eFrom[e] : to[e]; if (!v[j]) { v[j] = 1; q.push(j); } } } return v; };
  comp = [1, 2].map(bit => { let best = new Uint8Array(n), bn = 0; const tried = new Uint8Array(n); for (let k = 0, s = 7; k < 40 && bn < n * .3; k++) { s = s * 16807 % 2147483647; let i = s % n; while (tried[i]) i = (i + 1) % n; const a = flood(i, bit, false), b = flood(i, bit, true); let c = 0; for (let j = 0; j < n; j++) { if (a[j] && b[j]) { c++; tried[j] = 1; } else a[j] = 0; } if (c > bn) { bn = c; best = a; } } return best; });
}
/** nearest point on the network: [edge, t, distance, x, z] */
function snap(x: number, z: number, bit: number, main = true): [number, number, number, number, number] | null {
  let best: [number, number, number, number, number] | null = null, bd = 1e9; const cx = Math.floor(x / GC), cz = Math.floor(z / GC), C = comp[bit - 1]; for (let R = 0; R < 26; R++) { if (best && (R - 1) * GC > bd) break; for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== R) continue; for (const e of grid.get((cx + i + 500) * 1000 + cz + j + 500) ?? []) { if (!(flg[e] & bit) || (main && !(C[to[e]] && C[eFrom[e]]))) continue; const ax = NX[eFrom[e]], az = NZ[eFrom[e]], dx = NX[to[e]] - ax, dz = NZ[to[e]] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(px - x, pz - z) - (bit === 1 && nam[e] === 65535 ? -20 : 0); if (d < bd) { bd = d; best = [e, t, d, px, pz]; } } } } return best;
}
function route(from: number[], goal: number[], walk: boolean) {
  const bit = walk ? 2 : 1, a = snap(from[0], from[1], bit), b = snap(goal[0], goal[1], bit); if (!a || !b) return null; const n = NX.length, G = new Float32Array(n).fill(1e9), via = new Int32Array(n).fill(-1), done = new Uint8Array(n), hx = b[3], hz = b[4], vmax = walk ? 1.4 : 19.5; const hp: number[] = [], hk: number[] = [];
  const push = (i: number, k: number) => { let c = hp.length; hp.push(i); hk.push(k); while (c) { const p = c - 1 >> 1; if (hk[p] <= k) break; hp[c] = hp[p]; hk[c] = hk[p]; c = p; } hp[c] = i; hk[c] = k; }; const pop = () => { const r = hp[0], i = hp.pop()!, k = hk.pop()!, m = hp.length; if (m) { let c = 0; for (; ;) { let q = 2 * c + 1; if (q >= m) break; if (q + 1 < m && hk[q + 1] < hk[q]) q++; if (hk[q] >= k) break; hp[c] = hp[q]; hk[c] = hk[q]; c = q; } hp[c] = i; hk[c] = k; } return r; }; const H = (i: number) => Math.hypot(NX[i] - hx, NZ[i] - hz) / vmax, V = (e: number) => walk ? 1.4 : spd[e];
  // both directions of the start and goal segment
  const twin = (e: number) => { for (let i = off[to[e]]; i < off[to[e] + 1]; i++) if (to[i] === eFrom[e] && flg[i] & bit) return i; return -1; }; const ends = new Map<number, [number, number]>(); const te = twin(b[0]); ends.set(eFrom[b[0]], [b[1] * len[b[0]] / V(b[0]), b[0]]); if (te >= 0) ends.set(to[b[0]], [(1 - b[1]) * len[b[0]] / V(te), te]);
  if (a[0] === b[0] && (b[1] >= a[1] || te >= 0) || te === a[0]) return pack([[a[3], a[4]], [b[3], b[4]]], [a[0]], walk); const put = (i: number, g: number, e: number) => { if (g < G[i]) { G[i] = g; via[i] = e; push(i, g + H(i)); } }; put(to[a[0]], (1 - a[1]) * len[a[0]] / V(a[0]), -2); const ta = twin(a[0]); if (ta >= 0) put(eFrom[a[0]], a[1] * len[a[0]] / V(ta) + (walk ? 0 : 4), -2);
  let bestEnd = -1, bestC = 1e9; while (hp.length) { const i = pop(); if (done[i]) continue; done[i] = 1; if (G[i] >= bestC) break; const en = ends.get(i); if (en && G[i] + en[0] < bestC) { bestC = G[i] + en[0]; bestEnd = i; } const pe = via[i]; for (let e = off[i]; e < off[i + 1]; e++) { if (!(flg[e] & bit) || done[to[e]]) continue; let c = len[e] / V(e); if (pe >= 0 && !walk) { const x0 = NX[i] - NX[eFrom[pe]], z0 = NZ[i] - NZ[eFrom[pe]], x1 = NX[to[e]] - NX[i], z1 = NZ[to[e]] - NZ[i], q = (x0 * x1 + z0 * z1) / (len[pe] * len[e]); if (q < -.9) c += 40; else if (q < .5) c += x0 * z1 - z0 * x1 > 0 ? 2.5 : 6; } put(to[e], G[i] + c, e); } }
  if (bestEnd < 0) return null; const es: number[] = [], pts: [number, number][] = [[b[3], b[4]]]; let i = bestEnd; while (via[i] >= 0) { pts.push([NX[i], NZ[i]]); es.push(via[i]); i = eFrom[via[i]]; } pts.push([NX[i], NZ[i]], [a[3], a[4]]); pts.reverse(); es.reverse(); return pack(pts, [a[0], ...es, ends.get(bestEnd)![1]], walk);
}
/** line, length, time and the turns to announce: headings are taken over some 13 m of street, so that kinks at a junction make neither false nor double turns */
function pack(pts: [number, number][], es: number[], walk: boolean) {
  const n = pts.length, D = (i: number) => Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); let L = 0, time = 0; const flat = new Float32Array(n * 2); pts.forEach((p, i) => { flat[i * 2] = p[0]; flat[i * 2 + 1] = p[1]; if (i) { const d = D(i); L += d; time += d / (walk ? 1.4 : (spd[es[Math.min(i - 1, es.length - 1)]] || 8) * .72); } });
  const dir = (i: number, d: 1 | -1): [number, number] => { let j = i, l = 0; while (j + d >= 0 && j + d < n && l < 13) { l += Math.hypot(pts[j + d][0] - pts[j][0], pts[j + d][1] - pts[j][1]); j += d; } return [(pts[j][0] - pts[i][0]) * d, (pts[j][1] - pts[i][1]) * d]; }; const label = (e: number) => nam[e] === 65535 ? '' : M.names[nam[e]];
  const T: { i: number; s: number; an: number; name: string; u?: boolean }[] = []; let s = 0, old = ''; for (let i = 1; i < n - 1; i++) {
    s += D(i); const pr = es[Math.min(i - 1, es.length - 1)], ex = es[Math.min(i, es.length - 1)], nm = label(ex); old = label(pr) || old; const deg = eFrom[ex] !== undefined ? off[eFrom[ex] + 1] - off[eFrom[ex]] : 2; if (deg < 3 && nm === old) continue; const [a, b] = dir(i, -1), [c, d] = dir(i, 1), an = Math.atan2(a * d - b * c, a * c + b * d), A = Math.abs(an); if (!(A > .7 || nm && nm !== old && A > .38)) continue; const q = T[T.length - 1], name = nm || old;
    if (q && s - q.s < 14 && q.an * an > 0) { if (A > Math.abs(q.an)) { q.i = i; q.s = s; q.an = an; } if (nm) q.name = nm; } else if (q && s - q.s < 34 && q.an * an > 0 && A > .9 && Math.abs(q.an) > .9 && name === (T[T.length - 2]?.name ?? label(es[0]))) { q.u = true; q.name = name; } else T.push({ i, s, an, name });
  }
  const steps = T.map(({ i, s, an, name, u }) => ({ i, s, turn: u || Math.abs(an) > 2.6 ? 'u' : an > .9 ? 'r' : an > .3 ? 'sr' : an < -.9 ? 'l' : 'sl', name })); return { pts: flat, len: L, time: time + steps.length * (walk ? 0 : 3), steps };
}
/** everything about one spot: street, building height and size, area */
function near(x: number, z: number) {
  const s = ready ? snap(x, z, 1, false) ?? snap(x, z, 2, false) : null; let bld: any = null; const B = M.buildingCell; const inR = (p: Ring, qx: number, qz: number, o = 0) => { let c = false; for (let i = o, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > qz) !== (p[j + 1] > qz) && qx < (p[j] - p[i]) * (qz - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
  for (let a = -1; a <= 1 && !bld; a++) for (let b = -1; b <= 1 && !bld; b++) { const cx = Math.floor(x / B) + a, cz = Math.floor(z / B) + b; for (const q of M.buildings[cx + '_' + cz] ?? []) { const lx = (x - cx * B) * 10, lz = (z - cz * B) * 10; if (inR(q, lx, lz, 1)) { let A = 0; const o: number[] = []; for (let i = 1, j = q.length - 2; i < q.length; j = i, i += 2) { A += q[j] * q[i + 1] - q[i] * q[j + 1]; o.push(q[i] / 10 + cx * B, q[i + 1] / 10 + cz * B); } bld = { h: q[0], area: Math.abs(A) / 200, ring: o }; break; } } }
  let area: any = null; for (const a of M.areas as Area[]) if (x > a.b![0] && x < a.b![2] && z > a.b![1] && z < a.b![3] && inR(a.p[0], x, z)) area = { k: a.k, n: a.n ?? '' }; const wet = (M.sea as Ring[][]).some(r => inR(r[0], x, z) && !r.slice(1).some(h => inR(h, x, z))); return { street: s && s[2] < 90 && nam[s[0]] !== 65535 ? M.names[nam[s[0]]] : '', d: s ? s[2] : -1, bld, area, sea: wet };
}

async function record(x: number, z: number, address = false) {
  const tx = Math.floor(x / 128), tz = Math.floor(z / 128); for (const [a, b] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) for (const r of await recTile(tx + a, tz + b)) { let c = false; const p = r.poly; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; if (c) return { id: r.id, use: r.use, fl: r.fl, h: r.h, name: r.name, street: r.street, num: r.num, lm: r.lm,
    ...(address ? { poly: r.poly, holes: r.holes, door: r.door, story: !!r.story, custom: !!r.custom,
      private: !!r.private, lot: r.lot && { poly: r.lot.poly, gates: r.lot.gates, custom: !!r.lot.custom,
        private: !!r.lot.private, exact: !!r.lot.exact } } : {}),
    shops: r.shops?.map((s: any) => ({ cat: s.cat, name: s.name, floor: s.floor, open: s.open, closed: s.closed, gen: s.gen })) }; } return null;
}

const queue: any[] = []; let busy = false;
/** newest wishes first: while somebody drags the map only the last view matters */
const pump = () => { if (busy) return; const m = queue.pop(); if (!m) return; busy = true; try { const bmp = tile(m.k, m.x, m.z, m.style); W.postMessage({ t: 'tile', key: m.key, bmp }, [bmp]); } catch (e: any) { W.postMessage({ t: 'fail', err: String(e?.stack ?? e), key: m.key }); } busy = false; if (queue.length) setTimeout(pump, 0); };
W.onmessage = (ev: MessageEvent) => {
  const m = ev.data; if (m.t === 'init') init(m).then(pump).catch(e => W.postMessage({ t: 'fail', err: String(e?.stack ?? e) }));
  else if (m.t === 'tile') { queue.push(m); if (queue.length > 90) { const o = queue.shift(); W.postMessage({ t: 'late', key: o.key }); } if (M) setTimeout(pump, 0); }
  else if (m.t === 'drop') { const s = new Set(m.keys); for (let i = queue.length - 1; i >= 0; i--) if (s.has(queue[i].key)) queue.splice(i, 1); }
  else if (m.t === 'route') { const go = (n: number) => { if (!ready && n) { setTimeout(() => go(n - 1), 60); return; } let r: any = null; try { r = ready ? route(m.from, m.to, m.walk) : null; } catch (e: any) { W.postMessage({ t: 'fail', err: String(e?.stack ?? e) }); } W.postMessage({ t: 'route', id: m.id, r }, r ? [r.pts.buffer] : []); }; go(100); }
  else if (m.t === 'near') { const go = async (n: number) => { if (!ready && n) { setTimeout(() => go(n - 1), 60); return; } const r = M ? near(m.x, m.z) : null; if (r?.bld) r.bld.rec = await record(m.x, m.z, m.address); W.postMessage({ t: 'near', id: m.id, r }); }; void go(100); }
};
