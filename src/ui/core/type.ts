/** Lettering for canvases that are drawn while the city runs. Setting `font` on a canvas inside the page makes the browser bring all styles of the page up to date at once, in the middle of a frame;
 *  so every word is set a single time on a canvas of its own outside the page and from then on only copied. */
import { onRelight } from './dom';
interface Word { c: OffscreenCanvas; w: number; h: number }
const words = new Map<string, Word>(), widths = new Map<string, number>(); let probe: OffscreenCanvasRenderingContext2D | null = null, face = '';
document.fonts?.addEventListener?.('loadingdone', () => { words.clear(); widths.clear(); });
onRelight(() => { words.clear(); probe = null; face = ''; }); const PAD = 3, px = (font: string) => parseFloat(/([\d.]+)px/.exec(font)?.[1] ?? '16');
/** letters keep their true widths: without this Chrome on Linux rounds every letter to whole pixels and the words fall apart (the page says the same in base.css) */
export const exact = (g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D) => { g.textRendering = 'geometricPrecision'; };
/** width in the units of the font size */
export function wide(t: string, font: string): number { const k = font + t; let w = widths.get(k); if (w === undefined) { if (!probe) { probe = new OffscreenCanvas(4, 4).getContext('2d')!; exact(probe); } if (face !== font) probe.font = face = font; w = probe.measureText(t).width; if (widths.size > 4000) widths.clear(); widths.set(k, w); } return w; }
/** shortens a text to a width */
export function fits(t: string, font: string, w: number): string { if (wide(t, font) <= w) return t; let n = t.length; while (n > 2 && wide(t.slice(0, n) + '…', font) > w) n--; return t.slice(0, n).trimEnd() + '…'; }
function word(t: string, font: string, fill: string, k: number, line: number): Word {
  const id = `${k.toFixed(3)}|${line}|${fill}|${font}|${t}`; let q = words.get(id); if (q) { words.delete(id); words.set(id, q); return q; } const s = px(font), w = Math.ceil(wide(t, font) * k) + 2 * PAD + Math.ceil(line * k), h = Math.ceil(s * 1.5 * k) + 2 * PAD; const c = new OffscreenCanvas(Math.max(1, w), h), g = c.getContext('2d')!; exact(g); g.scale(k, k); g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; if (line) { g.lineJoin = 'round'; g.lineWidth = line; g.strokeStyle = 'rgba(8,21,23,.8)'; g.strokeText(t, w / 2 / k, h / 2 / k); } g.fillStyle = fill; g.fillText(t, w / 2 / k, h / 2 / k);
  words.set(id, q = { c, w: w / k, h: h / k }); if (words.size > 500) words.delete(words.keys().next().value!); return q;
}
/** writes a word with its middle line at y. k = device pixels per unit of the context; at: 0 = x is the left end, .5 the middle, 1 the right end; `snap` = where the origin of the context lies in units, to land on whole pixels (leave out while things turn); line = dark outline */
export function write(g: CanvasRenderingContext2D, t: string, font: string, fill: string, x: number, y: number, k: number, at = 0, snap?: number, line = 0): number {
  if (!t) return 0; const q = word(t, font, fill, k, line), w = wide(t, font); let X = x - at * w - (q.w - w) / 2, Y = y - q.h / 2; if (snap !== undefined) { X = Math.round((X + snap) * k) / k - snap; Y = Math.round(Y * k) / k; } g.drawImage(q.c, X, Y, q.w, q.h); return w;
}
