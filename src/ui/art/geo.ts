/** Small geometry kit for the pictures: every helper returns an SVG path in absolute coordinates.
 *  Space: x −150…150, y −150…150, ground line at y = 110…116. Four flat inks (A light, B dark, C accent, D mid). */
export type Ink = 'a' | 'b' | 'c' | 'd';
export type Shape = [Ink, string];
export const P = (n: number) => +n.toFixed(1);
export const circ = (x: number, y: number, r: number) => `M${P(x - r)} ${P(y)}a${r} ${r} 0 1 0 ${P(2 * r)} 0a${r} ${r} 0 1 0 ${P(-2 * r)} 0z`;
export const box = (x: number, y: number, w: number, h: number) => `M${P(x)} ${P(y)}h${P(w)}v${P(h)}h${P(-w)}z`;
export const poly = (...p: number[]) => { let d = ''; for (let i = 0; i < p.length; i += 2) d += `${i ? 'L' : 'M'}${P(p[i])} ${P(p[i + 1])}`; return d + 'z'; };
export const ringArc = (x: number, y: number, r: number, w: number, a0: number, a1: number) => { const c = (q: number, a: number) => `${P(x + Math.cos(a) * q)} ${P(y + Math.sin(a) * q)}`, big = a1 - a0 > Math.PI ? 1 : 0; return `M${c(r, a0)}A${r} ${r} 0 ${big} 1 ${c(r, a1)}L${c(r - w, a1)}A${r - w} ${r - w} 0 ${big} 0 ${c(r - w, a0)}z`; };
/** the stepped wave of the old coastal weavers: stairs plus square spiral */
export function stepWave(x: number, y: number, s: number, flip = false): string { const f = flip ? -1 : 1, q = (a: number, b: number) => `${P(x + a * s * f)} ${P(y - b * s)}`; const pts = [[0, 0], [8, 0], [8, 1], [7, 1], [7, 2], [6, 2], [6, 3], [5, 3], [5, 4], [4, 4], [4, 8], [-3, 8], [-3, 3], [1, 3], [1, 6], [-1, 6], [-1, 5], [0, 5], [0, 4], [-2, 4], [-2, 7], [3, 7], [3, 3], [2, 3], [2, 2], [1, 2], [1, 1], [0, 1]]; return 'M' + pts.map(p => q(p[0], p[1])).join('L') + 'z'; }
/** rectangle with round corners */
export const rr = (x: number, y: number, w: number, h: number, r: number) => `M${P(x + r)} ${P(y)}h${P(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${P(h - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${r}h${P(2 * r - w)}a${r} ${r} 0 0 1 ${-r} ${-r}v${P(2 * r - h)}a${r} ${r} 0 0 1 ${r} ${-r}z`;
/** circle made of curves, so that turn() can move it */
export const disc = (x: number, y: number, rx: number, ry = rx) => { const a = rx * .5523, b = ry * .5523; return `M${P(x - rx)} ${P(y)}C${P(x - rx)} ${P(y - b)} ${P(x - a)} ${P(y - ry)} ${P(x)} ${P(y - ry)}C${P(x + a)} ${P(y - ry)} ${P(x + rx)} ${P(y - b)} ${P(x + rx)} ${P(y)}C${P(x + rx)} ${P(y + b)} ${P(x + a)} ${P(y + ry)} ${P(x)} ${P(y + ry)}C${P(x - a)} ${P(y + ry)} ${P(x - rx)} ${P(y + b)} ${P(x - rx)} ${P(y)}z`; };
/** turns a path of absolute M L C S commands about a point */
export const turn = (d: string, deg: number, cx = 0, cy = 0) => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return d.replace(/(-?[\d.]+)[ ,](-?[\d.]+)/g, (_, x, y) => `${P(cx + (x - cx) * c - (y - cy) * s)} ${P(cy + (x - cx) * s + (y - cy) * c)}`); };
/** a straight stroke of width w */
export const line = (x0: number, y0: number, x1: number, y1: number, w: number, w1 = w) => { const l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / l / 2, ny = (x1 - x0) / l / 2; return poly(x0 + nx * w, y0 + ny * w, x1 + nx * w1, y1 + ny * w1, x1 - nx * w1, y1 - ny * w1, x0 - nx * w, y0 - ny * w); };
/** rays standing on a circle, from angle a0 to a1 (radians) */
export const rays = (x: number, y: number, r0: number, r1: number, n: number, a0: number, a1: number, w: number, w1 = w * .35) => { let d = ''; for (let i = 0; i < n; i++) { const a = n > 1 ? a0 + (a1 - a0) * i / (n - 1) : a0, c = Math.cos(a), s = Math.sin(a); d += line(x + c * r0, y + s * r0, x + c * r1, y + s * r1, w1, w); } return d; };
