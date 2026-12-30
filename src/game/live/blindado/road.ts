// The carriageway of the Costa Verde that runs south-east, sea on the right.
// It is read from the surveyed road graph: the middle of all lanes that run
// side by side, and how far the asphalt reaches to either side of it.
import { clamp, lerp } from '../../../core/math';
import { LanePoint, type RoadGraph } from '../../../ai/nav/graph';
import type { Game } from '../../game';
import type { P3 } from '../../types';
import { Path, floorAt } from '../../util';

/** First and last metres of the chase, both on the south-east-bound side. */
const FROM: P3 = [-2290, 4.8, -530], TO: P3 = [60, 6.6, 1830];
const STEP = 5;

export class Coast {
  readonly path: Path;
  constructor(points: P3[], private half: number[]) { this.path = new Path(points); }
  get len() { return this.path.len; }
  /** half the width of the asphalt at s */
  width(s: number) {
    const i = clamp(s / this.path.len, 0, 1) * (this.half.length - 1), a = Math.floor(i);
    return lerp(this.half[a], this.half[Math.min(a + 1, this.half.length - 1)], i - a);
  }
  /** s of the closest point, and metres to the right of the middle */
  find(p: ArrayLike<number>, hint = -1) {
    const s = this.path.near(p as any, hint, 90).s, q = this.path.at(s), y = this.path.yaw(s, 4);
    return { s, r: -Math.cos(y) * (p[0] - q[0]) + Math.sin(y) * (p[2] - q[2]) };
  }
  at(s: number, r = 0): { p: P3; yaw: number } {
    const q = this.path.at(s), yaw = this.path.yaw(s, 4);
    return { p: [q[0] - Math.cos(yaw) * r, q[1], q[2] + Math.sin(yaw) * r], yaw };
  }
  /** the same on the ground that is really there */
  ground(g: Game, s: number, r = 0) {
    const o = this.at(s, r);
    o.p[1] = floorAt(g.ctx, o.p[0], o.p[2], o.p[1] + .8);
    return o;
  }
}

/** Lanes of one road from left to right. */
function abreast(g: RoadGraph, lane: number): number[] {
  while (g.left[lane] >= 0) lane = g.left[lane];
  const out: number[] = [];
  for (let l = lane; l >= 0; l = g.right[l]) out.push(l);
  return out;
}

/** Straight on: the way out of this road with the smallest change of heading. */
function onward(g: RoadGraph, lanes: number[]): number {
  let best = -1, turn = 9;
  const a = new LanePoint(), b = new LanePoint();
  for (const l of lanes) {
    g.point(l, g.len[l], a);
    for (let k = g.so[l]; k < g.so[l + 1]; k++) {
      let next = g.succ[k];
      for (let n = 0; g.kind[next] === 1 && n < 3; n++) next = g.succ[g.so[next]];
      g.point(next, Math.min(6, g.len[next]), b);
      const d = Math.acos(clamp(a.tx * b.tx + a.tz * b.tz, -1, 1));
      // The coast road keeps its name at every fork, the slip roads do not.
      const cost = d + (g.name[next] === g.name[l] ? 0 : 1.5);
      if (cost < turn) { turn = cost; best = next; }
    }
  }
  return best;
}

let known: { graph: RoadGraph; coast: Coast } | null = null;

export function coast(game: Game): Coast {
  const graph = (game.ctx.nav as unknown as { graph: RoadGraph }).graph;
  if (known?.graph === graph) return known.coast;
  const first = graph.nearest(FROM[0], FROM[2], { yaw: .8, strict: true, r: 80 });
  if (!first) throw new Error('no coast road');
  const raw: P3[] = [], half: number[] = [], q = new LanePoint(), seen = new Set<number>();
  for (let lane = first.l; lane >= 0 && raw.length < 2000;) {
    const row = abreast(graph, lane), lead = row[0];
    if (seen.has(lead)) break;
    seen.add(lead);
    const wide = row.reduce((n, l) => n + graph.w[l], 0), long = graph.len[lead];
    const count = Math.max(1, Math.round(long / STEP));
    for (let i = 0; i <= count; i++) {
      const at: P3 = [0, 0, 0];
      for (const l of row) {
        graph.point(l, i / count * graph.len[l], q);
        at[0] += q.x / row.length; at[1] += q.y / row.length; at[2] += q.z / row.length;
      }
      raw.push(at); half.push(wide / 2);
    }
    const end = raw[raw.length - 1];
    if (Math.hypot(end[0] - TO[0], end[2] - TO[2]) < 70) break;
    lane = onward(graph, row);
  }
  // Even spacing first, then a soft hand on the wheel: the middle jumps
  // sideways wherever a lane begins or ends.
  const rough = new Path(raw), n = Math.floor(rough.len / STEP), even: P3[] = [], width: number[] = [];
  for (let i = 0; i <= n; i++) {
    const s = i / n * rough.len;
    even.push(rough.at(s) as P3);
    let k = 0;
    while (k < rough.s.length - 2 && rough.s[k + 1] < s) k++;
    width.push(Math.min(half[k], half[Math.min(k + 1, half.length - 1)]));
  }
  const R = 6;
  const soft = even.map((p, i) => {
    const m = Math.min(R, i, n - i), o: P3 = [0, 0, 0];
    let sum = 0;
    for (let k = -m; k <= m; k++) {
      const w = m + 1 - Math.abs(k);
      sum += w;
      for (let c = 0; c < 3; c++) o[c] += even[i + k][c] * w;
    }
    return o.map(x => x / sum) as P3;
  });
  const tight = width.map((_, i) => Math.min(...width.slice(Math.max(0, i - 4), i + 5)));
  known = { graph, coast: new Coast(soft, tight) };
  return known.coast;
}
