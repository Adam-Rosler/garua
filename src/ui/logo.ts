/** Original GARÚA wordmark: letters cut like the cliffs of Miraflores, their feet dissolving in sea and mist, a banking paraglider as the accent of the Ú. */
type P = number[][];
const poly = (p: P, x: number) => 'M' + p.map(([a, b]) => `${+(a + x).toFixed(2)} ${b}`).join('L') + 'z';
const G: P[] = [[[0, 28], [10, 0], [66, 0], [66, 43], [42, 43], [42, 21], [27.300, 21], [24, 30.500], [24, 99], [42, 99], [42, 76], [32, 76], [32, 57], [66, 57], [66, 92], [56, 120], [0, 120]]];
const A: P[] = [[[0, 120], [24, 0], [72, 0], [72, 120], [48, 120], [48, 98], [29, 98], [24.600, 120]], [[33, 78], [48, 78], [48, 21], [44.400, 21]]];
const R: P[] = [[[0, 0], [56, 0], [66, 28], [66, 46], [58.500, 64], [66, 82], [66, 120], [42, 120], [42, 87.500], [38.200, 77], [24, 77], [24, 120], [0, 120]], [[24, 21], [24, 57], [38.200, 57], [42, 46.500], [42, 30], [38.800, 21]]];
const U: P[] = [[[0, 0], [24, 0], [24, 99], [38.800, 99], [42, 90], [42, 0], [66, 0], [66, 92], [56, 120], [0, 120]]];
const SET: [P[], number][] = [[G, 0], [A, 72], [R, 151], [U, 226], [A, 298]];
export const LOGO = { w: 370, h: 120, top: 62, letters: SET.map(([g, x]) => g.map(p => poly(p, x)).join('')), canopy: 'M207 -17C213.500 -39.500 233 -52.500 259 -52.500S303 -39.500 310.500 -14C297 -27.500 279 -34.500 259 -34.500S220.500 -29 207 -17z', lines: 'M210 -17.500L257.600 -3.500M307.500 -15L260.600 -3.500M239 -30L258.300 -4.500M280.500 -29.500L259.900 -4.500', pilot: [259.200, -2.600, 4.400], pivot: [259, -26] };
export const LOGO_D = LOGO.letters.join('');
/** the cuts of the mist through the letters: base line, thickness, share of the swell */
const CUTS: [number, number, number][] = [[71.500, 2.900, 1], [84.500, 4.500, .82], [97.500, 6.200, .62], [111, 7, .34]];
export const mistY = (x: number, t: number, base = 78, k = 1) => base + (Math.sin(x * .0262 + t * .9) * 4.200 + Math.sin(x * .0607 - t * .62 + 1.700) * 1.500) * k;
export function mistBand(t: number, base: number, th: number, k = 1, x0 = -12, x1 = 384): string { const a: string[] = [], b: string[] = []; for (let x = x0; x <= x1; x += 9) { const y = mistY(x, t, base, k); a.push(`${x} ${y.toFixed(2)}`); b.unshift(`${x} ${(y + th * (.9 + .24 * Math.sin(x * .023 + 2 + t * .5))).toFixed(2)}`); } return `M${a.join('L')}L${b.join('L')}z`; }
export const mistCuts = (t: number, dy = 0) => CUTS.map(([y, th, k], i) => mistBand(t * (1 + i * .12) + i * .55, y + dy, th, k)).join('');
let uid = 0;
/** inline SVG; animate by calling step(seconds) */
export function logo(o: { letters?: string; wing?: string; small?: boolean } = {}): { el: SVGSVGElement; step(t: number): void } {
  const id = 'gm' + ++uid, W = o.wing ?? 'var(--aji)', d = document.createElement('div');
  d.innerHTML = `<svg viewBox="-2 -${LOGO.top} ${LOGO.w + 4} ${LOGO.h + LOGO.top + 1}" class="logo" role="img" aria-label="GARÚA"><defs><mask id="${id}" maskUnits="userSpaceOnUse" x="-20" y="-20" width="420" height="160"><rect x="-20" y="-20" width="420" height="160" fill="#fff"/><path class="cut" fill="#000"/></mask></defs><g mask="url(#${id})"><path d="${LOGO_D}" fill="${o.letters ?? 'currentColor'}" fill-rule="evenodd"/></g><g class="wing"><path d="${LOGO.canopy}" fill="${W}"/>${o.small ? '' : `<path d="${LOGO.lines}" fill="none" stroke="${W}" stroke-width="1.250"/><circle cx="${LOGO.pilot[0]}" cy="${LOGO.pilot[1]}" r="${LOGO.pilot[2]}" fill="${W}"/>`}</g></svg>`;
  const el = d.firstElementChild as SVGSVGElement, cut = el.querySelector('.cut')!, wing = el.querySelector('.wing')! as SVGGElement;
  const step = (t: number) => { cut.setAttribute('d', mistCuts(t)); wing.setAttribute('transform', `translate(${(3 + Math.sin(t * .5) * 2.200).toFixed(2)} ${(Math.sin(t * .83) * 1.400 - (o.small ? 0 : 1)).toFixed(2)}) rotate(${(-8 + Math.sin(t * .5 + .6) * 2).toFixed(2)} ${LOGO.pivot[0]} ${LOGO.pivot[1]})`); }; step(0); return { el, step };
}
