import type { CycleWays } from '../nav/cycle';

// The surveyed cycle line finishes on the tip of the concrete separator.
// Its last 33 m need the centre of the paved lane, then a little space on
// the marked two-way track so the rear axle can turn clear of the kerb.
// Local coordinates follow tools/assets/landmarks/lm_puente_villena.py.
const originX = -738.7, originZ = 675, c = Math.cos(-1.01603), s = Math.sin(-1.01603);
// The two baked cities bring this path to the bridge in different places.
// In the surveyed one it is a marked track beside the kerb. In the public
// one it drifts on to that kerb, half in the traffic: keep to the wide
// pavement there and turn before the step and the railing of the deck.
const approaches = [
  { x: -57.38, z: 8.17, y: 71.35, from: [-90, 11.9], to: -49.4, end: -57.1, level: 71.38, centre: [
    [-92, 12.1], [-82, 10.93], [-76, 10.2], [-70, 9.7], [-64, 9.43],
    [-61, 9.23], [-60, 9.1], [-58, 8.9], [-56, 9.04], [-54, 9.15], [-48, 9.15],
  ] },
  { x: -62.46, z: 8.36, y: 71.5, from: [-114, 12.5], to: -58.6, end: Infinity, level: 0, centre: [
    [-116, 12.65], [-112, 12.4], [-100, 12], [-88, 11.4], [-76, 10.8], [-66, 10.5], [-58, 10.4],
  ] },
];

/** Adjust the private cycle polyline only. Leave the pedestrian graph,
 * road lanes, both decks and the other end of this route alone. */
export function villenaTurn(W: CycleWays) {
  const { pts, off, cum, co, cross } = W;
  const x = (i: number) => c * (pts[3 * i] - originX) - s * (pts[3 * i + 2] - originZ);
  const z = (i: number) => s * (pts[3 * i] - originX) + c * (pts[3 * i + 2] - originZ);
  for (let w = 0; w < W.n; w++) {
    const a = off[w], b = off[w + 1] - 1;
    for (const end of [a, b]) for (const way of approaches) {
      const { centre } = way;
      if (Math.abs(x(end) - way.x) > .45 || Math.abs(z(end) - way.z) > .45 ||
          Math.abs(pts[end * 3 + 1] - way.y) > .6) continue;
      const dir = end === b ? 1 : -1;
      let start = end;
      while (start - dir >= a && start - dir <= b && x(start) > way.from[0]) start -= dir;
      if (Math.abs(x(start) - way.from[0]) > 2 || Math.abs(z(start) - way.from[1]) > .5) continue;
      // Do not repurpose a future route that has a crossing on this approach.
      const first = co[w] * 2, last = co[w + 1] * 2;
      if (last > first && (dir > 0 ? cross[last - 1] >= cum[start] : cross[first] <= cum[start])) continue;
      const oldLength = cum[b], advance = way.to - x(end);
      for (let i = start + dir; i !== end + dir; i += dir) {
        const u = (i - start) / (end - start);
        const f = x(i) + advance * u;
        let j = 1;
        while (j + 1 < centre.length && centre[j][0] < f) j++;
        const [x0, z0] = centre[j - 1], [x1, z1] = centre[j];
        const r = z0 + (z1 - z0) * (f - x0) / (x1 - x0);
        pts[i * 3] = originX + c * f + s * r;
        pts[i * 3 + 2] = originZ - s * f + c * r;
        if (f > way.end) pts[i * 3 + 1] = way.level;
      }
      for (let i = Math.min(start, end) + 1; i <= b; i++) {
        const j = i * 3;
        cum[i] = cum[i - 1] + Math.hypot(pts[j] - pts[j - 3], pts[j + 2] - pts[j - 1]);
      }
      if (dir < 0) for (let i = first; i < last; i++) cross[i] += cum[b] - oldLength;
      return { w, dir };
    }
  }
  return null;
}
