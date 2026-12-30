import type { CycleWays } from '../nav/cycle';

// The centre stripe on blocks G and F, from data_src/trace/pardo.json.
// The short street crossing between them is open. The eastern end is
// a planted island, with no bicycle crossing through the bowls or beyond.
const stripe = [
  [-1199.4, -254.7], [-1188.07, -254.7], [-1106, -254.54],
  [-1016.31, -254.48], [-1006.07, -254.495], [-906.2, -254.465],
];

/** Keep the private cycle path on the paved promenade and turn before its
 * end bed. The pedestrian graph and all other routes stay where they are. */
export function pardoPromenade(W: CycleWays) {
  const { pts, cum, off, co, cross } = W;
  for (let w = 0; w < W.n; w++) {
    const a = off[w], b = off[w + 1] - 1;
    if (Math.hypot(pts[3 * a] + 1199.4, pts[3 * a + 2] + 256.5) > 1 ||
        Math.hypot(pts[3 * b] + 871.04, pts[3 * b + 2] + 255.38) > 1) continue;
    let end = a;
    for (let i = a + 1; i <= b; i++) {
      if (pts[3 * i] <= pts[3 * i - 3] || Math.abs(pts[3 * i + 2] + 255) > 2) return;
      if (pts[3 * i] <= -908) end = i;
    }
    if (pts[3 * end] < -910) return;
    const before = cum.slice(a, end + 1);
    let stop = co[w];
    while (stop < co[w + 1] && cross[2 * stop + 1] <= cum[end]) stop++;
    if (stop < co[w + 1] && cross[2 * stop] <= cum[end]) return;

    for (let i = a, k = 1; i <= end; i++) {
      const j = 3 * i, x = pts[j];
      while (stripe[k][0] < x) k++;
      const [x0, z0] = stripe[k - 1], [x1, z1] = stripe[k];
      pts[j + 2] = z0 + (z1 - z0) * (x - x0) / (x1 - x0);
      if (i !== a) cum[i] = cum[i - 1] + Math.hypot(x - pts[j - 3], pts[j + 2] - pts[j - 1]);
    }
    // Keep each open crossing at the same points on the adjusted line.
    for (let i = co[w] * 2, j = 1; i < stop * 2; i++) {
      while (before[j] < cross[i]) j++;
      const f = (cross[i] - before[j - 1]) / (before[j] - before[j - 1]);
      cross[i] = cum[a + j - 1] + f * (cum[a + j] - cum[a + j - 1]);
    }
    const points = b - end, closed = co[w + 1] - stop;
    pts.copyWithin(3 * (end + 1), 3 * (b + 1));
    cum.copyWithin(end + 1, b + 1);
    cross.copyWithin(2 * stop, 2 * co[w + 1]);
    for (let i = w + 1; i <= W.n; i++) {
      off[i] -= points;
      co[i] -= closed;
    }
    W.pts = pts.subarray(0, off[W.n] * 3);
    W.cum = cum.subarray(0, off[W.n]);
    W.cross = cross.subarray(0, co[W.n] * 2);
    W.ends[2 * w + 1] = -1;
    return;
  }
}
