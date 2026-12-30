/** "Cartel": every mission, tip, save and song gets its own street poster – chicha geometry (rays, split ink, heavy justified lettering) on a strict grid. Pure SVG, no images. */
import { s } from '../core/dom';
import { onLang, tr, type Txt } from '../core/lang';
import { exact } from '../core/type';
import { mistBand } from '../logo';
import { MOTIFS, motifFor, toneFor, type Ink, type Tone } from './motifs';
export { toneFor, type Tone } from './motifs';
/** ground, ray start, ray end, lettering, letter shade, motif light / dark / accent / mid, swell */
const TONES: Record<Tone, { bg: string; r0: string; r1: string; hd: string; sh: string; a: string; b: string; c: string; d: string; sea: string; sup: string }> = {
  aji: { bg: '#0b1d20', r0: '#f2a900', r1: '#d9571f', hd: '#ece2cc', sh: '#0b1d20', a: '#ece2cc', b: '#0b1d20', c: '#ea5a43', d: '#7b2f22', sea: '#0b1d20', sup: '#ece2cc' },
  mar: { bg: '#08262b', r0: '#1b5a62', r1: '#0e3a41', hd: '#f2a900', sh: '#04161a', a: '#ece2cc', b: '#08262b', c: '#f2a900', d: '#2a6e76', sea: '#04161a', sup: '#ece2cc' },
  coral: { bg: '#ea5a43', r0: '#d2432f', r1: '#b8321f', hd: '#ece2cc', sh: '#3b0f0c', a: '#ece2cc', b: '#3b0f0c', c: '#f2a900', d: '#8d2416', sea: '#3b0f0c', sup: '#ece2cc' },
  noche: { bg: '#081517', r0: '#17353a', r1: '#0d2226', hd: '#ece2cc', sh: '#ea5a43', a: '#a9c1c2', b: '#081517', c: '#f2a900', d: '#33595d', sea: '#050d0f', sup: '#f2a900' },
  arena: { bg: '#ece2cc', r0: '#f6eedb', r1: '#dccfae', hd: '#0b1d20', sh: '#f2a900', a: '#0b1d20', b: '#ece2cc', c: '#ea5a43', d: '#5d6f6c', sea: '#0b1d20', sup: '#0b1d20' },
};
export interface PosterOpt { title: Txt; sup?: Txt; side?: Txt; foot?: Txt; motif?: string; tone?: Tone; /** width / height, 5:7 by default */ ratio?: number; /** picture only */ bare?: boolean }
let cv: CanvasRenderingContext2D | null = null; const STR = [['ultra-condensed', 50], ['extra-condensed', 62.5], ['condensed', 75], ['semi-condensed', 87.5], ['normal', 100]] as const;
const measured = new Map<string, number>();
/** width of a line set at 100 px */
function width(t: string, st: string) { const k = st + t; let w = measured.get(k); if (w === undefined) { if (!cv) { cv = document.createElement('canvas').getContext('2d')!; exact(cv); } cv.font = '900 100px "Garua Poster"'; (cv as any).fontStretch = st; w = cv.measureText(t).width; if (document.fonts.check('900 20px "Garua Poster"')) measured.set(k, w); } return w; }
/** all ways to break words into n lines */
function breaks(w: string[], n: number): string[][] { if (n === 1) return [[w.join(' ')]]; const o: string[][] = []; for (let i = 1; i <= w.length - n + 1; i++) for (const r of breaks(w.slice(i), n - 1)) o.push([w.slice(0, i).join(' '), ...r]); return o; }
export interface Line { t: string; st: number; size: number; y: number }
/** room for the accents of a capital line, in em */
const accent = (t: string) => /[ÁÉÍÓÚÜÑ]/.test(t) ? .17 : 0;
/** sets a headline as a block of lines that all fill the measure; returns lines and the height used */
export function block(txt: string, W: number, H: number, gap = 7): { lines: Line[]; h: number } {
  const words = txt.toUpperCase().split(/\s+/).filter(Boolean).slice(0, 9); let best: { l: { t: string; st: number; size: number }[]; h: number } | null = null, bs = 1e9; const CAP = .735;
  for (let n = 1; n <= Math.min(5, words.length); n++) for (const br of breaks(words, n)) { const opts = br.map(t => STR.map(([k, st]) => ({ t, st, size: Math.min(W / width(t, k) * 100, H * 1.25) }))); let l = opts.map(o => o[1]); // even out the heights: short lines get wide letters, long ones narrow
    const target = (H - gap * (n - 1)) / n / CAP; l = opts.map(o => o.reduce((a, b) => Math.abs(b.size - target) < Math.abs(a.size - target) ? b : a)); let h = l.reduce((a, b, i) => a + b.size * (CAP + (i ? accent(b.t) : 0)), 0) + gap * (n - 1); let k = 1; if (h > H) { k = (H - gap * (n - 1)) / (h - gap * (n - 1)); h = H; } const slack = (1 - k) * 3 + Math.abs(H - h) / H * 1.4, uneven = Math.max(...l.map(x => x.size)) / Math.min(...l.map(x => x.size)); const score = slack + (uneven - 1) * .16 + (br.some(t => t.length < 3 && n > 1) ? .8 : 0); if (score < bs) { bs = score; best = { l: l.map(x => ({ ...x, size: x.size * k })), h }; } }
  let y = 0; const lines: Line[] = (best?.l ?? []).map((x, i) => { y += x.size * (CAP + (i ? accent(x.t) : 0)); const r = { ...x, y }; y += gap; return r; }); return { lines, h: best?.h ?? 0 };
}
let uid = 0;
/** half width of the pictures that need more than the usual room */
const HALF: Record<string, number> = { pez: 138, pesa: 150, taxi: 134, camara: 134, huaca: 150, mercado: 136, tunel: 140, sol: 146, moto: 130, ola: 130, vela: 148, puente: 150, bote: 144, megafono: 144, pelicano: 146, zapato: 146, libro: 142, pista: 148, ojo: 142, distrito: 150, palta: 124, vidrio: 118 };
const INK = (k: Ink) => 'm' + k;
export function motif(name: string, x: number, y: number, k: number, T: (typeof TONES)[Tone]): SVGElement { const g = s('g', { transform: `translate(${x} ${y}) scale(${k})` }); for (const [i, d] of MOTIFS[name]?.() ?? []) if (d) g.append(s('path', { d, class: INK(i), fill: (T as any)[i], 'fill-rule': 'evenodd' })); return g; }
function raysPath(x: number, y: number, n: number, R: number, t: number) { let d = ''; for (let i = 0; i < n; i++) { const a = t + Math.PI * 2 * i / n, b = a + Math.PI / n; d += `M${x} ${y}L${(x + Math.cos(a) * R).toFixed(1)} ${(y + Math.sin(a) * R).toFixed(1)}L${(x + Math.cos(b) * R).toFixed(1)} ${(y + Math.sin(b) * R).toFixed(1)}z`; } return d; }
/** the poster as an <svg>; text follows the language */
export function poster(o: PosterOpt): SVGSVGElement {
  const W = 500, H = Math.round(W / (o.ratio ?? 5 / 7)), wide = H < W * 1.05, T = TONES[o.tone ?? 'aji'], id = 'ps' + ++uid, name = motifFor(o.motif ?? tr(o.title)); const el = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'poster-art', role: 'img', preserveAspectRatio: 'xMidYMid slice' }) as SVGSVGElement;
  const cx = o.bare ? W / 2 : wide ? W * .75 : W / 2, cy = o.bare ? H * (wide ? .52 : .54) : wide ? H * .5 : H * .665, k = o.bare ? Math.min(W, H) / 350 : wide ? Math.min(H / 372, 118 / (HALF[name] ?? 118)) : 1.12;
  el.append(s('defs', {}, s('linearGradient', { id: id + 'r', x1: 0, y1: 0, x2: 0, y2: 1 }, s('stop', { offset: .1, 'stop-color': T.r0 }), s('stop', { offset: .95, 'stop-color': T.r1 }))), s('rect', { width: W, height: H, fill: T.bg }), s('path', { d: raysPath(cx, cy, 22, W * 1.6, .07), fill: `url(#${id}r)`, class: 'ry' }), motif(name, cx, cy, k, T));
  // swell at the feet, then the text
  const sea = (y: number, th: number, a: number) => s('path', { d: mistBand(a, y, th, 1.6, -12, 520), fill: T.sea }); if (!wide && !o.bare) el.append(sea(H - 118, 7, .4), sea(H - 98, 12, 1.4), s('path', { d: mistBand(2.2, H - 72, 40, 1.4, -12, 520), fill: T.sea }), s('rect', { y: H - 58, width: W, height: 58, fill: T.sea })); if (o.bare) return el;
  const txt = s('g', {}); el.append(txt); const draw = () => { txt.textContent = ''; const m = 28, w = wide ? W * .46 : W - m * 2, top = o.sup || o.side ? 74 : 34, h = wide ? H - top - 60 : H * .315, B = block(tr(o.title), w, h); const oy = top + (wide ? 0 : Math.max(0, (h - B.h) * .4)); const f = (size: number, st: number, more: any = {}) => ({ 'font-family': 'Garua Poster', 'font-weight': 900, 'font-size': size.toFixed(1), style: `font-stretch:${st}%`, ...more });
    for (const top_ of [false, true]) for (const L of B.lines) { const y = oy + L.y, at = { x: m - L.size * .02, y: y.toFixed(1), textLength: (L.size * 1.25 >= h * 1.25 ? null : (w + L.size * .03).toFixed(1)) as any, lengthAdjust: 'spacingAndGlyphs' }; if (!top_) { for (const [dx, c, sw] of [[5, T.sh, 9], [0, T.sh, 9]] as const) { const e = s('text', { ...f(L.size, L.st), ...at, fill: c, stroke: c, 'stroke-width': sw, 'stroke-linejoin': 'round', transform: `translate(${dx} ${dx})` }); e.textContent = L.t; txt.append(e); } continue; } const e = s('text', { ...f(L.size, L.st), ...at, fill: T.hd }); e.textContent = L.t; txt.append(e); }
    const small = (t: Txt | undefined, x: number, y: number, anchor: string, size = 25, col = T.sup) => { if (!t) return; const e = s('text', { 'font-family': 'Garua Text', 'font-weight': 800, 'font-size': size, style: 'font-stretch:72%', x, y, 'text-anchor': anchor, fill: col, stroke: T.bg, 'stroke-width': 6, 'paint-order': 'stroke', 'stroke-linejoin': 'round' }); e.textContent = tr(t); txt.append(e); }; small(o.sup, m, 48, 'start'); small(o.side, W - m, 48, 'end'); if (o.foot) { const e = s('text', { 'font-family': 'Garua Text', 'font-weight': 800, 'font-size': 27, style: 'font-stretch:70%', x: m, y: H - 26, fill: wide ? T.sup : o.tone === 'arena' ? '#ece2cc' : '#ece2cc' }); e.textContent = tr(o.foot); txt.append(e); } };
  draw(); const off = onLang(() => { if (el.isConnected) draw(); else off(); }); if (!document.fonts.check('900 20px "Garua Poster"')) void document.fonts.load('900 20px "Garua Poster"').then(() => { measured.clear(); draw(); }); return el;
}
/** the picture as a cut-out with a thick ink edge, for cards that let it stand on the frame */
export function cutout(key: string, tone: Tone = 'aji'): SVGElement { const name = motifFor(key), w = (HALF[name] ?? 118) + 14, T = TONES[tone], g = s('g', { fill: T.b, stroke: T.b, 'stroke-width': 17, 'stroke-linejoin': 'round' }); for (const [, d] of MOTIFS[name]?.() ?? []) if (d) g.append(s('path', { d })); return s('svg', { viewBox: `${-w} -186 ${w * 2} 372`, class: 'fig', 'aria-hidden': 'true' }, g, motif(name, 0, 0, 1, T)); }
/** picture alone, for covers and postcards */
export const picture = (key: string, tone?: Tone, ratio = 1) => poster({ title: '', motif: key, tone: tone ?? toneFor(key), ratio, bare: true });
