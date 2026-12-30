/** Tall thin street furniture: beyond the reach of its model it is drawn as a few strokes (lines.ts), so skylines and long streets keep their poles. */
export const TALL = /^(street_lamp|utility_pole|telephone_pole|floodlight_pole|traffic_light_(mast|beam)|flagpole|cctv_pole)/;
/** things whose light belongs to the street lighting (illuminance map, light points at a distance) */
export const LAMPS = /^(street_lamp|floodlight_pole|utility_pole\w*_lamp)/;
/** furniture that glows only at night */
export const NIGHTLIT = /^(street_lamp|utility_pole|floodlight|guard_booth|kiosk|bus_shelter|billboard|mupi|totem|atm|cart_|bench_malecon|fountain)/;
type Stroke = number[]; // [x0,y0,z0,r0, x1,y1,z1,r1, kind] in model space; kinds 4 concrete, 5 dark paint, 6 galvanised steel
const HAND: Record<string, Stroke[]> = {
  street_lamp_avenue: [[0, 0, 0, .1, 0, 8.6, 0, .055, 6], [0, 8.55, 0, .042, 0, 9.03, 1.6, .036, 6], [0, 9.02, 1.5, .075, 0, 8.97, 2.16, .06, 6]],
  street_lamp_double: [[0, 0, 0, .1, 0, 8.6, 0, .055, 6], [0, 8.55, 0, .042, 0, 9.03, 1.6, .036, 6], [0, 9.02, 1.5, .075, 0, 8.97, 2.16, .06, 6], [0, 8.55, 0, .042, 0, 9.03, -1.6, .036, 6], [0, 9.02, -1.5, .075, 0, 8.97, -2.16, .06, 6]],
  street_lamp_street: [[0, 0, 0, .1, 0, 6.35, 0, .055, 5], [0, 6.3, 0, .032, 0, 6.64, 1.05, .03, 5], [0, 6.63, 1, .062, 0, 6.6, 1.53, .05, 5]],
  street_lamp_malecon: [[0, 0, 0, .058, 0, 5, 0, .05, 5], [0, 4.98, 0, .04, 0, 4.95, 1.0, .035, 5]],
  street_lamp_park: [[0, 0, 0, .075, 0, 3.2, 0, .05, 5], [0, 3.2, 0, .1, 0, 4.1, 0, .16, 5]],
  street_lamp_larco: [[0, 0, 0, .3, 0, 1.5, 0, .12, 4], [0, 1.4, 0, .07, 0, 8.2, 0, .045, 5], [0, 7.6, 0, .035, 0, 7.65, 1.5, .03, 5], [0, 7.62, 1.4, .07, 0, 7.58, 2.1, .06, 5], [-.75, 3.9, 0, .03, .75, 3.9, 0, .03, 5], [-.62, 3.2, 0, .2, -.62, 3.5, 0, .26, 5], [.62, 3.2, 0, .2, .62, 3.5, 0, .26, 5]],
  utility_pole: [[0, 0, 0, .165, 0, 9, 0, .1, 4], [-.8, 8.5, .1, .05, .8, 8.5, .1, .05, 4]],
  utility_pole_transformer: [[-1, 0, 0, .165, -1, 9, 0, .1, 4], [1, 0, 0, .165, 1, 9, 0, .1, 4], [0, 5.1, 0, .5, 0, 6.4, 0, .5, 6], [-1.4, 8.5, .1, .05, 1.4, 8.5, .1, .05, 4]],
  traffic_light_mast: [[0, 0, 0, .1, 0, 5.8, 0, .08, 5], [0, 5.48, 0, .075, 5.1, 5.48, 0, .055, 5], [4.75, 4.5, .15, .17, 4.75, 5.75, .15, .17, 5], [0, 2.45, .2, .17, 0, 3.75, .2, .17, 5]],
  flagpole: [[0, 0, 0, .06, 0, 9, 0, .035, 6]]
};
/** the strokes that stand in for a model: drawn by hand above, everything else from its manifest entry (column from the collider, arms from lamps and lenses, cross-arm from the cable hooks) */
export function figure(id: string, m: any): Stroke[] | null {
  if (HAND[id]) return HAND[id]; if (!TALL.test(id) || !m?.collider || !m.size) return null; const parts: any[] = m.collider.parts ?? [m.collider], col = parts.filter(p => p.type === 'cyl').sort((a, b) => b.hh - a.hh)[0]; if (!col) return null; const k = m.material === 'metal' ? 6 : 4, top = col.c[1] + col.hh, x = col.c[0], z = col.c[2], o: Stroke[] = [[x, 0, z, col.r * 1.05, x, top, z, col.r * .62, k]];
  const L: any[] = m.lights ?? (m.light ? [m.light] : []); for (const l of L) { const [a, y, b] = l.pos; if (l.type === 'spot') { const r = Math.hypot(a - x, b - z); if (r > .7) { const f = 1 - .55 / r; o.push([x, Math.min(top, y) - .15, z, .042, x + (a - x) * f, y + .06, z + (b - z) * f, .036, 6], [x + (a - x) * f, y + .06, z + (b - z) * f, .075, x + (a - x) * (1 + .3 / r), y + .02, z + (b - z) * (1 + .3 / r), .06, 6]); } else o.push([a, y - .12, b, .16, a, y + .14, b, .16, 6]); } else if ((l.lumens ?? 0) > 500) o.push([a, y - .2, b, .1, a, y + .24, b, .16, 5]); }
  const A = (m.cableAnchors ?? []) as number[][], ys = [...new Set(A.map(p => p[1].toFixed(1)))]; for (const y of ys) { const g = A.filter(p => p[1].toFixed(1) === y), a = Math.min(...g.map(p => p[0])), b = Math.max(...g.map(p => p[0])); if (b - a > .8) o.push([a - .08, +y - .24, g[0][2], .05, b + .08, +y - .24, g[0][2], .05, 4]); }
  const N = (m.nodes ?? []).filter((n: any) => n.type === 'lens' && n.pivot).map((n: any) => n.pivot as number[]); if (N.length) { const min = [0, 1, 2].map(i => Math.min(...N.map((n: number[]) => n[i]))), max = [0, 1, 2].map(i => Math.max(...N.map((n: number[]) => n[i]))), flat = max[0] - min[0] > .2, c = [0, 1, 2].map(i => (min[i] + max[i]) / 2); if (Math.abs(c[0] - x) > 1) o.push([x, c[1], z, .07, min[0] < x ? m.min?.[0] ?? min[0] : m.max?.[0] ?? max[0], c[1], z, .055, 5]); o.push(flat ? [min[0] - .2, c[1], c[2], .16, max[0] + .2, c[1], c[2], .16, 5] : [c[0], min[1] - .22, c[2], .16, c[0], max[1] + .22, c[2], .16, 5]); }
  return o;
}
