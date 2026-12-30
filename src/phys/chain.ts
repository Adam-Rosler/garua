// A row of bodies joined end to end: chains, plank bridges, garlands of lamps, trailers. Ball joints alone stretch like rubber when many are loaded one after the other (the solver
// passes a pull on by one link per pass), so every link also gets a distance limit to both ends of the row; that keeps the length with the normal number of passes.
import type { V3Like } from '../core/types';
import type { Phys } from './service';

export interface ChainDesc {
  /** links from end a to end b */ bodies: number[];
  /** the bodies.length + 1 places where the links meet, first = end a, last = end b (world space, as the bodies stand now) */ points: V3Like[];
  /** what the ends hang on: a body, 0 = the world, null = loose. Default 0 */ a?: number | null; b?: number | null;
  /** > 0: two rows of joints this far apart along `side` (planks, ladders), else one in the middle */ width?: number; side?: V3Like;
  /** N·s per tick one joint holds (F / 60). Stiffness of the row: angDamp of the bodies */ breakImpulse?: number; /** point at which it gave way or was cut */ onBreak?(i: number): void;
}
export class Chain {
  /** ball joints: rows × (n + 1), 0 = none */ joints: number[] = []; /** where it is broken (index of the point), ascending */ cuts: number[] = []; private toA: number[][] = []; private toB: number[][] = []; private n: number; private rows: number; private onBreak?: ChainDesc['onBreak'];
  constructor(private P: Phys, o: ChainDesc) {
    const B = o.bodies, n = this.n = B.length, p = o.points; this.onBreak = o.onBreak; if (p.length !== n + 1 || !n) throw new Error('[physics] chain needs one point more than bodies'); const a = o.a === undefined ? 0 : o.a, b = o.b === undefined ? 0 : o.b, w = (o.width ?? 0) / 2, s = o.side ?? [0, 0, 1], sides = w > 0 ? [-w, w] : [0]; this.rows = sides.length;
    const arc = [0]; for (let i = 1; i <= n; i++) arc.push(arc[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1], p[i][2] - p[i - 1][2])); for (let i = 0; i < n; i++) { this.toA.push([]); this.toB.push([]); }
    for (const d of sides) {
      const at = (i: number) => [p[i][0] + s[0] * d, p[i][1] + s[1] * d, p[i][2] + s[2] * d]; const base = this.joints.length;
      for (let i = 0; i <= n; i++) { const x = i ? B[i - 1] : a, y = i < n ? B[i] : b; if (x === null || y === null) { this.joints.push(0); continue; } const j = P.joint({ type: 'ball', a: x, b: y, pos: at(i), breakImpulse: o.breakImpulse }); this.joints.push(j); const k = i; if (j) P.onJointBreak(j, () => { this.joints[base + k] = 0; this.cut(k); }); }
      // limits to the ends: not for the first and last links, they are held by the ball joint itself
      if (n > 3) for (let i = 1; i < n; i++) { if (a !== null) this.toA[i - 1].push(P.joint({ type: 'distance', a: B[i - 1], b: a, pos2: at(i), pos: at(0), min: 0, max: arc[i] })); if (b !== null) this.toB[i].push(P.joint({ type: 'distance', a: B[i], b, pos2: at(i), pos: at(n), min: 0, max: arc[n] - arc[i] })); }
    }
  }
  /** opens it at point i (0 = at end a … n = at end b); both halves go on hanging from their ends */
  cut(i: number) {
    if (this.cuts.includes(i)) return; this.cuts.push(i); this.cuts.sort((x, y) => x - y); for (let r = 0; r < this.rows; r++) { const k = r * (this.n + 1) + i; if (this.joints[k]) { this.P.removeJoint(this.joints[k]); this.joints[k] = 0; } } for (let q = i; q < this.n; q++) this.drop(this.toA, q); for (let q = 0; q < i; q++) this.drop(this.toB, q); try { this.onBreak?.(i); } catch (e) { console.error('[physics] chain', e); }
  }
  private drop(l: number[][], q: number) { for (const j of l[q]) this.P.removeJoint(j); l[q].length = 0; }
  /** takes all joints away, the bodies stay */
  remove() { for (const j of this.joints) if (j) this.P.removeJoint(j); this.joints.length = 0; for (let q = 0; q < this.n; q++) { this.drop(this.toA, q); this.drop(this.toB, q); } }
}
