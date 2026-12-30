// Deterministic, opt-in gameplay potholes for Miraflores secondary streets.
// Not part of the real 1:1 Miraflores survey: off by default and strictly excluded
// from major avenues, crossings, ramps, garages, timed mission routes, and parked cars.
import { CTL, LF, LanePoint, RC, type RoadGraph } from '../ai/nav/graph';
import { ROUTE_CAR, Router } from '../ai/nav/route';
import { PT, type PedGraph } from '../ai/nav/ped';
import type { ParkingMap } from '../ai/nav/spots';
import { hash01, hash32 } from '../core/rng';

export interface Pothole {
  id: number;
  lane: number;
  /** arc length along the lane (m) */
  s: number;
  /** lateral offset from lane centre (+ = right of travel, m) */
  lat: number;
  x: number;
  y: number;
  z: number;
  /** unit lane tangent along travel direction */
  tx: number;
  tz: number;
  /** semi-axes: rx across lane (m), rz along lane (m) */
  rx: number;
  rz: number;
  /** max vertical depression depth at bowl centre (m) */
  depth: number;
  /** deterministic 0..1 visual variation seed */
  seed: number;
}

export interface PotholeHit {
  pit: Pothole;
  /** downward depression at (x, z) (> 0, m) */
  depth: number;
  /** world-space height gradient dh/dx and dh/dz for y_surf = y_road - depth */
  dhx: number;
  dhz: number;
}

export interface PotholeExclusions {
  ped?: PedGraph | null;
  parking?: ParkingMap | null;
  router?: Router | null;
  /** [x, z] positions of traffic-signal junctions */
  signals?: ReadonlyArray<readonly [number, number]>;
  /** [x, z] positions of garages, workshops, car washes, parking entrances/barriers */
  garages?: ReadonlyArray<readonly [number, number]>;
  /** extra timed route polylines [x, z][] to exclude */
  timedRoutes?: ReadonlyArray<ReadonlyArray<readonly [number, number]>>;
  /** whether to resolve static timed routes through RoadGraph routing (default true) */
  routeTimed?: boolean;
}

export const POTHOLE_DEFAULTS = {
  enabled: false,
  minSpacing: 95,
  maxPerRoad: 1,
  minLaneLen: 48,
  minLaneWidth: 2.7,
  endMarginStart: 18,
  endMarginEnd: 20,
  signalEndMargin: 32,
  crossingMargin: 15,
  signalMargin: 22,
  parkingMargin: 8.5,
  garageMargin: 26,
  timedRouteMargin: 28,
  maxSlope: 0.055,
  minStraightDot: 0.96,
} as const;

export const POTHOLE_DISCLAIMER = {
  es: 'Añade baches ficticios en calles secundarias. No forman parte del levantamiento de Miraflores. Desactivado por defecto.',
  en: 'Adds fictional potholes on side streets. These are separate from the Miraflores survey. Off by default.',
} as const;

/** Strictly off by default unless explicitly opted in. */
export function potholeModeEnabled(bag: unknown): boolean {
  return typeof bag === 'object' && bag !== null && (bag as { potholes?: unknown }).potholes === true;
}

/** POI categories in data/map.json that represent garages, workshops or parking entrances. */
export const GARAGE_POI_CATS = new Set(['garage', 'carwash', 'tyres', 'moto', 'autoparts', 'parking']);

/** Named avenues, seafronts, viaducts and roundabouts excluded even when tagged tertiary. */
export const MAJOR_STREET_RE =
  /^(Avenida|Av\.|Malec[oó]n|Circuito|V[ií]a|Via|[OÓ]valo|Ovalo|Plaza|Bajada|Quebrada|Puente|Alameda|Paseo de la Rep)/i;

/** Built-in garage, workshop, spawn, and timed-mission anchor exclusions [x, z, radius]. */
export const STATIC_EXCLUDE_SPOTS: readonly (readonly [number, number, number])[] = [
  // Garages, car wash, workshops, and start/taxi staging spots
  [-1323.14, -556.22, 32], // Car Wash El Chato (wash)
  [-1321.91, -567.46, 30], // wash_kerb
  [88.39, -122.35, 32],    // Cochera
  [321.72, -543.85, 32],   // Taller de Motos Cabanillas
  [-160.07, -47.96, 34],   // wili_taxi / Parque Kennedy cab stand
  [-166.2, -43.4, 34],     // Mobile startPoint
  [-161.96, -43.46, 34],   // Mobile cabPoint
  [-494.98, -1068.64, 28], // Huaca Pucllana kerb
  // Timed street-event anchors (El celular de Yesenia)
  [-253.4, 193.9, 75],     // Porta start
  [627.1, -285.2, 75],     // San Diego start
];

/** Waypoints of every timed race circuit and timed driving mission route in Miraflores. */
export const TIMED_ROUTES: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  // Desktop races (src/game/acts/races.ts CIRCUITS)
  // ovalo: Larco, Schell, Berlín, Pardo, Diagonal
  [[-42, 210], [-150, 148], [-292, 105], [-344, -22], [-345, -172], [-266, -245], [-116, -245], [-78, -162], [-165, -40], [-252, 83], [-342, 201], [-312, 298], [-166, 329], [-56, 297], [-42, 210]],
  // balta
  [[-92, -131], [-868, 649], [-1226, 332]],
  // malecon
  [[-1480, -210], [-1100, 238], [-930, 337], [-720, 710], [-620, 880], [-460, 966], [-309, 1067], [-152, 1087]],
  // costa
  [[-1076, 453], [-1777, -68], [-1607, 150], [-1099, 458], [-735, 935], [-910, 615], [-1076, 453]],
  // expresa
  [[294, -900], [638, 870], [835, 1380], [591, 1544], [117, 1866], [0, 1580]],
  // Desktop m18 timed Armendáriz descent and Costa Verde escape
  [[556, 1540], [-699.08, 931.06], [-1008, 517]],
  // Mobile Time Trial stands (src/mobile/jobs.ts: Faro -> Cisneros -> Amor -> Reserva -> Larco -> Kennedy)
  [[-1181.55, 202.86], [-863.74, 500.36], [-797.68, 598.26], [-159.1, 1089.35], [-111.15, 1011.87], [-160.07, -47.96]],
];

const BAD_FLAGS =
  LF.bridge | LF.tunnel | LF.ring | LF.bus | LF.ramp |
  LF.private | LF.aisle | LF.shared | LF.deadend | LF.edge;

const SECONDARY_CLASSES = new Set<number>([RC.residential, RC.unclassified, RC.tertiary]);

/** Extract garage/workshop/parking POI positions from parsed public/data/map.json. */
export function garageSpotsFromMap(mapData: any): [number, number][] {
  const out: [number, number][] = [];
  const pois = mapData?.pois;
  if (!Array.isArray(pois)) return out;
  for (const p of pois) {
    if (!p || !GARAGE_POI_CATS.has(p.cat)) continue;
    const x = Array.isArray(p.p) ? p.p[0] : p.x;
    const z = Array.isArray(p.p) ? p.p[p.p.length - 1] : p.z;
    if (Number.isFinite(x) && Number.isFinite(z)) out.push([x, z]);
  }
  return out;
}

/** Minimum squared distance from point (px, pz) to segment (ax, az)-(bx, bz). */
export function segDist2(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez;
  let t = l2 > 1e-8 ? ((px - ax) * ex + (pz - az) * ez) / l2 : 0;
  if (t < 0) t = 0; else if (t > 1) t = 1;
  const dx = ax + ex * t - px, dz = az + ez * t - pz;
  return dx * dx + dz * dz;
}

function cellKey(cx: number, cz: number): number {
  return (cx + 4096) * 8192 + (cz + 4096);
}

/** Simple 2D spatial hash for fast exclusion lookups during one-time generation. */
class Grid2D<T> {
  private cells = new Map<number, T[]>();
  constructor(private readonly cell: number) { }
  add(x: number, z: number, item: T) {
    const k = cellKey(Math.floor(x / this.cell), Math.floor(z / this.cell));
    const list = this.cells.get(k);
    if (list) list.push(item); else this.cells.set(k, [item]);
  }
  addBox(x0: number, z0: number, x1: number, z1: number, item: T) {
    const a0 = Math.floor(Math.min(x0, x1) / this.cell);
    const a1 = Math.floor(Math.max(x0, x1) / this.cell);
    const b0 = Math.floor(Math.min(z0, z1) / this.cell);
    const b1 = Math.floor(Math.max(z0, z1) / this.cell);
    for (let cx = a0; cx <= a1; cx++) {
      for (let cz = b0; cz <= b1; cz++) {
        const k = cellKey(cx, cz);
        const list = this.cells.get(k);
        if (list) list.push(item); else this.cells.set(k, [item]);
      }
    }
  }
  someIn(x: number, z: number, r: number, pred: (item: T) => boolean): boolean {
    const a0 = Math.floor((x - r) / this.cell), a1 = Math.floor((x + r) / this.cell);
    const b0 = Math.floor((z - r) / this.cell), b1 = Math.floor((z + r) / this.cell);
    for (let cx = a0; cx <= a1; cx++) {
      for (let cz = b0; cz <= b1; cz++) {
        const list = this.cells.get(cellKey(cx, cz));
        if (!list) continue;
        for (let i = 0; i < list.length; i++) if (pred(list[i])) return true;
      }
    }
    return false;
  }
}

/** Check whether a road lane is eligible as a Miraflores secondary street for gameplay potholes. */
export function isEligibleSecondaryLane(g: RoadGraph, l: number): boolean {
  if (l < 0 || l >= g.n) return false;
  if (g.kind[l] !== 0) return false; // never junction connectors
  const cls = g.cls[l];
  if (!SECONDARY_CLASSES.has(cls)) return false;
  if ((g.flags[l] & BAD_FLAGS) !== 0) return false;
  if (g.level && g.level[l] !== 0) return false;
  if (g.len[l] < POTHOLE_DEFAULTS.minLaneLen) return false;
  if (g.w[l] < POTHOLE_DEFAULTS.minLaneWidth) return false;
  // Exclude narrow streets parked solid on both sides so traffic isn't forced into a pit.
  if ((g.flags[l] & (LF.parkL | LF.parkR)) === (LF.parkL | LF.parkR) && g.w[l] < 3.2) return false;
  const r = g.road[l];
  if (cls === RC.tertiary && r >= 0 && g.rn && g.rn[r] > 1) return false;
  const name = g.street(l);
  if (name && MAJOR_STREET_RE.test(name)) return false;
  return true;
}

/**
 * Deterministically generate sparse gameplay potholes on secondary streets only,
 * honouring every exclusion (crossings, signals, ramps, garages, timed routes, parked cars).
 */
export function generatePotholes(g: RoadGraph, ex: PotholeExclusions = {}): Pothole[] {
  const D = POTHOLE_DEFAULTS;
  const pt = new LanePoint(), pA = new LanePoint(), pB = new LanePoint();

  // 1. Pedestrian crossings: both direct lane-crossing links and spatial crossing segments
  const laneCross = new Map<number, number[]>();
  const crossSegs = new Grid2D<readonly [number, number, number, number]>(32);
  const ped = ex.ped;
  if (ped) {
    if (ped.cl && ped.cs) {
      for (let i = 0; i < ped.cl.length; i++) {
        const l = ped.cl[i];
        const a = laneCross.get(l);
        if (a) a.push(ped.cs[i]); else laneCross.set(l, [ped.cs[i]]);
      }
    }
    for (let e = 0; e < ped.m; e++) {
      const t = ped.type[e];
      if (t !== PT.crossing_zebra && t !== PT.crossing_signal && t !== PT.crossing_unmarked) continue;
      const a = ped.eo[e], b = ped.eo[e + 1];
      for (let i = a; i < b - 1; i++) {
        const ax = ped.pt[i * 3], az = ped.pt[i * 3 + 2];
        const bx = ped.pt[(i + 1) * 3], bz = ped.pt[(i + 1) * 3 + 2];
        crossSegs.addBox(ax, az, bx, bz, [ax, az, bx, bz]);
      }
    }
  }

  // 2. Signalized junctions (from RoadGraph j_pos/j_sig, mobile l_ctl exits, and explicit signals list)
  const signalPts = new Grid2D<readonly [number, number]>(32);
  if (g.jp && g.jsig) {
    for (let j = 0; j < g.junctions; j++) {
      if (g.jsig[j] >= 0) signalPts.add(g.jp[j * 3], g.jp[j * 3 + 2], [g.jp[j * 3], g.jp[j * 3 + 2]]);
    }
  }
  if (g.ctl) {
    for (let l = 0; l < g.n; l++) {
      if (g.kind[l] === 0 && g.ctl[l] === CTL.signal) {
        g.point(l, g.len[l], pt);
        signalPts.add(pt.x, pt.z, [pt.x, pt.z]);
      }
    }
  }
  if (ex.signals) {
    for (const [sx, sz] of ex.signals) signalPts.add(sx, sz, [sx, sz]);
  }

  // 3. Garages, workshops, car washes, parking barriers, and static protected zones
  const blockSpots = new Grid2D<readonly [number, number, number]>(48);
  for (const s of STATIC_EXCLUDE_SPOTS) blockSpots.add(s[0], s[1], s);
  if (ex.garages) {
    for (const [gx, gz] of ex.garages) blockSpots.add(gx, gz, [gx, gz, D.garageMargin]);
  }

  // 4. Timed mission and race routes (both exact routed lanes + polyline corridors)
  const timedLanes = new Set<number>();
  const timedSegs = new Grid2D<readonly [number, number, number, number]>(48);
  const addPoly = (poly: ReadonlyArray<readonly [number, number]>) => {
    for (let i = 1; i < poly.length; i++) {
      const ax = poly[i - 1][0], az = poly[i - 1][1], bx = poly[i][0], bz = poly[i][1];
      timedSegs.addBox(ax, az, bx, bz, [ax, az, bx, bz]);
    }
  };
  const allTimed: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = ex.timedRoutes
    ? [...TIMED_ROUTES, ...ex.timedRoutes]
    : TIMED_ROUTES;
  const router = ex.routeTimed === false ? null : (ex.router ?? new Router(g));
  const okRoute = (l: number) => g.kind[l] === 0 && !(g.flags[l] & (LF.bus | LF.edge));
  for (const way of allTimed) {
    addPoly(way);
    if (!router) continue;
    for (let i = 1; i < way.length; i++) {
      const a = g.nearest(way[i - 1][0], way[i - 1][1], { r: 65, ok: okRoute });
      const b = g.nearest(way[i][0], way[i][1], { r: 65, ok: okRoute });
      if (!a || !b) continue;
      const res = router.find(a.l, a.s, [{ l: b.l, s: b.s }], { mode: ROUTE_CAR });
      if (!res) continue;
      for (const l of res.lanes) {
        timedLanes.add(l);
        const r = g.road[l];
        if (r >= 0 && g.r0 && g.rn) {
          for (let k = g.r0[r]; k < g.r0[r] + g.rn[r]; k++) timedLanes.add(k);
        }
      }
      const line = router.polyline(res);
      for (let j = 1; j < line.length; j++) {
        const ax = line[j - 1][0], az = line[j - 1][2], bx = line[j][0], bz = line[j][2];
        timedSegs.addBox(ax, az, bx, bz, [ax, az, bx, bz]);
      }
    }
  }

  // 5. Deterministic sparse placement over eligible secondary lanes
  const parking = ex.parking;
  const parkBuf: number[] = [];
  const placed: Pothole[] = [];
  const placedGrid = new Grid2D<Pothole>(D.minSpacing);
  const roadCount = new Map<number, number>();
  const crossR2 = D.crossingMargin * D.crossingMargin;
  const sigR2 = D.signalMargin * D.signalMargin;
  const timedR2 = D.timedRouteMargin * D.timedRouteMargin;
  const parkR2 = D.parkingMargin * D.parkingMargin;
  const spacing2 = D.minSpacing * D.minSpacing;

  for (let l = 0; l < g.n; l++) {
    if (!isEligibleSecondaryLane(g, l)) continue;
    if (timedLanes.has(l)) continue;
    const road = g.road[l];
    if (road >= 0 && (roadCount.get(road) ?? 0) >= D.maxPerRoad) continue;
    // Deterministic sparsity gate (~16% of eligible lanes, further thinned by 95 m spacing)
    if (hash01(l, 0x50495431) > 0.16) continue;

    const endMargin = g.ctl && g.ctl[l] === CTL.signal ? D.signalEndMargin : D.endMarginEnd;
    const sMin = D.endMarginStart;
    const sMax = g.len[l] - endMargin;
    if (sMax - sMin < 10) continue;

    const h = hash32(l, 0x71b3e91);
    let s = sMin + (sMax - sMin) * (0.18 + 0.64 * hash01(l, 0x20941));
    g.point(l, s, pt);
    // Clear the round cover on Calle Ignacio Merino (props tile -15_-8).
    // Shift along the lane before all slope, clearance and spacing checks.
    if (s + 2 <= sMax && Math.hypot(pt.x + 1808.77, pt.z + 914.15) < 1.8) {
      s += 2;
      g.point(l, s, pt);
    }
    // Curvature & slope safety checks (never on ramps or tight bends)
    g.point(l, Math.max(0, s - 6), pA);
    g.point(l, Math.min(g.len[l], s + 6), pB);
    if (Math.abs(pt.g) > D.maxSlope || Math.abs(pA.g) > D.maxSlope || Math.abs(pB.g) > D.maxSlope) continue;
    if (pA.tx * pB.tx + pA.tz * pB.tz < D.minStraightDot) continue;

    // Place in left or right wheel track, leaving room inside lane to steer around
    const side = (h & 1) ? 1 : -1;
    const lat = side * Math.min(0.64, Math.max(0.32, g.w[l] * 0.2));
    const nx = -pt.tz, nz = pt.tx;
    const x = pt.x + nx * lat, y = pt.y, z = pt.z + nz * lat;

    // Exclude crossings (same-lane links + spatial zebra/signal/unmarked edges)
    const lc = laneCross.get(l);
    if (lc && lc.some(cs => Math.abs(cs - s) < D.crossingMargin)) continue;
    if (crossSegs.someIn(x, z, D.crossingMargin, seg => segDist2(x, z, seg[0], seg[1], seg[2], seg[3]) < crossR2)) continue;

    // Exclude signalized junctions
    if (signalPts.someIn(x, z, D.signalMargin, sp => (sp[0] - x) ** 2 + (sp[1] - z) ** 2 < sigR2)) continue;

    // Exclude garages, workshops, car washes, parking entrances & protected spots
    if (blockSpots.someIn(x, z, 80, sp => (sp[0] - x) ** 2 + (sp[1] - z) ** 2 < sp[2] * sp[2])) continue;

    // Exclude timed mission & race routes
    if (timedSegs.someIn(x, z, D.timedRouteMargin, seg => segDist2(x, z, seg[0], seg[1], seg[2], seg[3]) < timedR2)) continue;

    // Exclude parked cars (same-lane slots + nearby slots across road/kerb)
    if (parking) {
      const onL = parking.byLane.get(l);
      if (onL && onL.some(i => Math.abs(parking.s[i] - s) < parking.len[i] * 0.5 + 7.5)) continue;
      const nearSlots = parking.near(x, z, D.parkingMargin + 1, parkBuf);
      let nearPark = false;
      for (let i = 0; i < nearSlots.length; i++) {
        const idx = nearSlots[i];
        const dx = parking.pos[idx * 3] - x, dy = parking.pos[idx * 3 + 1] - y, dz = parking.pos[idx * 3 + 2] - z;
        if (Math.abs(dy) < 3.5 && dx * dx + dz * dz < parkR2) { nearPark = true; break; }
      }
      if (nearPark) continue;
    }

    // Sparse citywide spacing
    if (placedGrid.someIn(x, z, D.minSpacing, other => (other.x - x) ** 2 + (other.z - z) ** 2 < spacing2)) continue;

    // Smooth, non-snagging elliptical bowl dimensions (5.0–6.6 cm deep, 0.92–1.12 m wide, 1.24–1.50 m long)
    const rx = 0.46 + hash01(l, 0x331) * 0.10;
    const rz = 0.62 + hash01(l, 0x443) * 0.13;
    const depth = 0.050 + hash01(l, 0x557) * 0.016;
    const seed = hash01(l, 0x913);
    const pit: Pothole = { id: placed.length + 1, lane: l, s, lat, x, y, z, tx: pt.tx, tz: pt.tz, rx, rz, depth, seed };
    placed.push(pit);
    placedGrid.add(x, z, pit);
    if (road >= 0) roadCount.set(road, (roadCount.get(road) ?? 0) + 1);
  }

  return placed;
}

/** Spatial index + smooth C1 bowl evaluator shared by physics, AI, and mobile runtime. */
export class PotholeField {
  readonly list: readonly Pothole[];
  private readonly cell = 16;
  private readonly grid = new Map<number, Pothole[]>();
  private readonly lanes = new Map<number, Pothole[]>();
  private readonly scratch: PotholeHit = { pit: null as any, depth: 0, dhx: 0, dhz: 0 };

  constructor(list: readonly Pothole[]) {
    this.list = list;
    for (const p of list) {
      const cx0 = Math.floor((p.x - p.rx - p.rz) / this.cell);
      const cx1 = Math.floor((p.x + p.rx + p.rz) / this.cell);
      const cz0 = Math.floor((p.z - p.rx - p.rz) / this.cell);
      const cz1 = Math.floor((p.z + p.rx + p.rz) / this.cell);
      for (let cx = cx0; cx <= cx1; cx++) {
        for (let cz = cz0; cz <= cz1; cz++) {
          const k = cellKey(cx, cz);
          const a = this.grid.get(k);
          if (a) a.push(p); else this.grid.set(k, [p]);
        }
      }
      if (p.lane >= 0) {
        const a = this.lanes.get(p.lane);
        if (a) a.push(p); else this.lanes.set(p.lane, [p]);
      }
    }
    for (const a of this.lanes.values()) a.sort((u, v) => u.s - v.s);
  }

  /** Potholes on a specific road lane (sorted by arc length s), or undefined. */
  onLane(lane: number): readonly Pothole[] | undefined {
    return this.lanes.get(lane);
  }

  /**
   * Evaluate the C1 smooth elliptical bowl depression at world (x, y, z).
   * Returns null when outside all potholes or on a different elevation deck.
   * Formula: depth(u) = D * (1 - q)^2, q = (lat/rx)^2 + (lon/rz)^2 < 1.
   * Height offset and slope vanish at the rim. The centre is flat at full depth.
   */
  sample(x: number, y: number, z: number, out: PotholeHit = this.scratch): PotholeHit | null {
    const bucket = this.grid.get(cellKey(Math.floor(x / this.cell), Math.floor(z / this.cell)));
    if (!bucket) return null;
    for (let i = 0; i < bucket.length; i++) {
      const p = bucket[i];
      if (Math.abs(y - p.y) > 1.8) continue;
      const dx = x - p.x, dz = z - p.z;
      const lim = p.rx + p.rz;
      if (Math.abs(dx) > lim || Math.abs(dz) > lim) continue;
      const nx = -p.tz, nz = p.tx;
      const lon = dx * p.tx + dz * p.tz;
      const lat = dx * nx + dz * nz;
      const a = lat / p.rx, b = lon / p.rz;
      const q = a * a + b * b;
      if (q >= 1) continue;
      const w = 1 - q;
      const depth = p.depth * w * w;
      // h = -depth = -D*(1-q)^2 => dh/dq = +2*D*(1-q) => dh/dlat = 4*D*w*lat/rx^2
      const c = 4 * p.depth * w;
      const dhLat = c * lat / (p.rx * p.rx);
      const dhLon = c * lon / (p.rz * p.rz);
      out.pit = p;
      out.depth = depth;
      out.dhx = dhLat * nx + dhLon * p.tx;
      out.dhz = dhLat * nz + dhLon * p.tz;
      return out;
    }
    return null;
  }

  /** Wheel-track check for simplified/mobile car controllers (checks all 4 wheel footprints). */
  bumpWheel(x: number, y: number, z: number, yaw: number, halfTrack = 0.72, halfWheelbase = 1.25): PotholeHit | null {
    const si = Math.sin(yaw), co = Math.cos(yaw);
    let best: PotholeHit | null = null;
    let bestDepth = 0;
    const probe: PotholeHit = { pit: null as any, depth: 0, dhx: 0, dhz: 0 };
    for (const sgnL of [-1, 1]) {
      for (const sgnW of [-1, 1]) {
        const wx = x + si * halfWheelbase * sgnL + co * halfTrack * sgnW;
        const wz = z + co * halfWheelbase * sgnL - si * halfTrack * sgnW;
        const h = this.sample(wx, y, wz, probe);
        if (h && h.depth > bestDepth) {
          bestDepth = h.depth;
          best = { pit: h.pit, depth: h.depth, dhx: h.dhx, dhz: h.dhz };
        }
      }
    }
    return best;
  }

  /** Nearest pothole directly ahead of a vehicle pose within `range` metres and lateral band `halfW`. */
  ahead(x: number, y: number, z: number, tx: number, tz: number, range = 18, halfW = 1.05): { pit: Pothole; gap: number; lat: number } | null {
    const r = range + 4;
    const a0 = Math.floor((x - r) / this.cell), a1 = Math.floor((x + r) / this.cell);
    const b0 = Math.floor((z - r) / this.cell), b1 = Math.floor((z + r) / this.cell);
    let best: { pit: Pothole; gap: number; lat: number } | null = null;
    for (let cx = a0; cx <= a1; cx++) {
      for (let cz = b0; cz <= b1; cz++) {
        const bucket = this.grid.get(cellKey(cx, cz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const p = bucket[i];
          if (Math.abs(p.y - y) > 2.2) continue;
          const dx = p.x - x, dz = p.z - z;
          const gap = dx * tx + dz * tz;
          if (gap < -0.5 || gap > range) continue;
          const lat = dx * -tz + dz * tx;
          if (Math.abs(lat) > halfW + p.rx) continue;
          if (!best || gap < best.gap) best = { pit: p, gap, lat };
        }
      }
    }
    return best;
  }

  /** All potholes inside a world rectangle [x0, z0]..[x1, z1]. */
  inBox(x0: number, z0: number, x1: number, z1: number): Pothole[] {
    const out: Pothole[] = [];
    const seen = new Set<number>();
    const a0 = Math.floor(x0 / this.cell), a1 = Math.floor(x1 / this.cell);
    const b0 = Math.floor(z0 / this.cell), b1 = Math.floor(z1 / this.cell);
    for (let cx = a0; cx <= a1; cx++) {
      for (let cz = b0; cz <= b1; cz++) {
        const bucket = this.grid.get(cellKey(cx, cz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const p = bucket[i];
          if (seen.has(p.id)) continue;
          seen.add(p.id);
          if (p.x >= x0 && p.x <= x1 && p.z >= z0 && p.z <= z1) out.push(p);
        }
      }
    }
    return out;
  }
}

const STRIDE = 12;

/** Compact Float32Array encoding for worker -> main-thread transfer. */
export function packPotholes(list: readonly Pothole[]): Float32Array {
  const out = new Float32Array(list.length * STRIDE);
  for (let i = 0; i < list.length; i++) {
    const p = list[i], o = i * STRIDE;
    out[o] = p.id;
    out[o + 1] = p.lane;
    out[o + 2] = p.s;
    out[o + 3] = p.lat;
    out[o + 4] = p.x;
    out[o + 5] = p.y;
    out[o + 6] = p.z;
    out[o + 7] = p.tx;
    out[o + 8] = p.tz;
    out[o + 9] = p.rx;
    out[o + 10] = p.rz;
    out[o + 11] = p.depth;
  }
  return out;
}

/** Decode compact buffer produced by packPotholes(). */
export function unpackPotholes(buf: Float32Array): Pothole[] {
  const n = Math.floor(buf.length / STRIDE);
  const out: Pothole[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * STRIDE;
    const id = Math.round(buf[o]);
    out[i] = {
      id,
      lane: Math.round(buf[o + 1]),
      s: buf[o + 2],
      lat: buf[o + 3],
      x: buf[o + 4],
      y: buf[o + 5],
      z: buf[o + 6],
      tx: buf[o + 7],
      tz: buf[o + 8],
      rx: buf[o + 9],
      rz: buf[o + 10],
      depth: buf[o + 11],
      seed: hash01(Math.round(buf[o + 1]), 0x913),
    };
  }
  return out;
}

// One small on-demand file for both clients. Rebuilt and checked by
// tests/traffic/bakePotholes.ts against the full survey and parking data.
export async function loadPotholes(): Promise<Float32Array> {
  const { default: rows } = await import('./potholes.json');
  return Float32Array.from(rows.flat());
}
