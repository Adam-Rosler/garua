// The sign of the hall: a golden heron that stands, and the name in gold on dark green.
type G2 = OffscreenCanvasRenderingContext2D;
export const NAME = 'La Garza Dorada';
const face = (px: number, w = 700) => `${w} ${Math.round(px)}px "Garua Press", Georgia, "Times New Roman", serif`;
const gold = (c: G2, y0: number, y1: number) => { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, '#fff0b8'); g.addColorStop(.45, '#f0b63c'); g.addColorStop(.55, '#c98718'); g.addColorStop(1, '#ffdc84'); return g; };
/** heron on one leg, looking to the right; s = height */
export function heron(c: G2, x: number, y: number, s: number, fill: string | CanvasGradient = gold(c, y - s / 2, y + s / 2)) {
  c.save(); c.translate(x, y); c.scale(s / 100, s / 100); c.fillStyle = fill; c.strokeStyle = fill; c.lineCap = c.lineJoin = 'round';
  // body with the folded wing and tail
  c.beginPath(); c.moveTo(10, -8); c.bezierCurveTo(4, -16, -10, -12, -19, 1); c.bezierCurveTo(-24, 8, -30, 15, -36, 21); c.bezierCurveTo(-25, 21, -17, 19, -11, 16); c.bezierCurveTo(1, 16, 13, 8, 13, -1); c.closePath(); c.fill();
  // neck: an S that thins towards the head
  c.lineWidth = 6.4; c.beginPath(); c.moveTo(8, -4); c.bezierCurveTo(19, -10, 14, -20, 7, -25); c.stroke(); c.lineWidth = 4.8; c.beginPath(); c.moveTo(7, -25); c.bezierCurveTo(1, -31, 2, -41, 11, -43); c.stroke();
  // head, bill, crest
  c.beginPath(); c.ellipse(12, -43.5, 5.4, 3.8, .1, 0, 7); c.fill(); c.beginPath(); c.moveTo(15, -46); c.lineTo(38, -40); c.lineTo(15, -41); c.closePath(); c.fill();
  c.lineWidth = 1.5; c.beginPath(); c.moveTo(9, -46); c.quadraticCurveTo(-3, -48, -11, -40); c.moveTo(9, -45); c.quadraticCurveTo(-1, -45, -8, -36); c.stroke();
  // plumes on the breast
  c.lineWidth = 1.3; for (const [a, b] of [[9, 9], [12, 12], [15, 8]]) { c.beginPath(); c.moveTo(a - 1, 1); c.quadraticCurveTo(a + 4, 5, a + 1, b + 6); c.stroke(); }
  // one long leg, the other drawn up
  c.lineWidth = 2.1; c.beginPath(); c.moveTo(-3, 15); c.lineTo(-1, 31); c.lineTo(-3, 49); c.moveTo(-3, 49); c.lineTo(7, 50); c.moveTo(-3, 49); c.lineTo(-9, 50); c.moveTo(3, 13); c.lineTo(11, 25); c.lineTo(3, 32); c.lineTo(7, 36); c.stroke();
  // feathers cut into the wing
  c.globalCompositeOperation = 'source-atop'; c.strokeStyle = 'rgba(20,50,34,.75)'; c.lineWidth = 1.1; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(4 - i * 4, -4 + i * 3.2); c.quadraticCurveTo(-9 - i * 4, 1 + i * 3.4, -21 - i * 3, 13 + i * 2); c.stroke(); }
  c.restore();
}
const ground = (c: G2, w: number, h: number) => { const g = c.createRadialGradient(w / 2, h / 2, h * .1, w / 2, h / 2, w * .55); g.addColorStop(0, '#0d3a26'); g.addColorStop(1, '#041a10'); c.fillStyle = g; c.fillRect(0, 0, w, h); };
const letters = (c: G2, t: string, x: number, y: number, px: number, max: number, align: CanvasTextAlign) => { c.font = face(px); c.textAlign = align; c.textBaseline = 'middle'; const w = c.measureText(t).width; if (w > max) c.font = face(px * max / w); c.lineJoin = 'round'; c.strokeStyle = '#5a3206'; c.lineWidth = px * .05; c.strokeText(t, x, y + px * .03); c.fillStyle = gold(c, y - px * .5, y + px * .5); c.fillText(t, x, y); };
/** a lit glass sign is as bright as a page, not as a lamp: `k` 0 … 1 takes light away */
export const dim = (p: (c: G2, w: number, h: number) => void, k: number) => (c: G2, w: number, h: number) => { p(c, w, h); c.save(); c.globalCompositeOperation = 'source-over'; c.fillStyle = `rgba(0,0,0,${k})`; c.fillRect(0, 0, w, h); c.restore(); };
/** wide sign over the gallery: the bird in the middle, right above whoever stands at the head of the stairs */
export const inside = (c: G2, w: number, h: number) => { ground(c, w, h); c.strokeStyle = '#e8b648'; c.lineWidth = h * .022; c.strokeRect(h * .07, h * .07, w - h * .14, h - h * .14); const r = h * .52; letters(c, 'La Garza', w / 2 - r, h * .52, h * .56, w / 2 - r - h * .24, 'right'); letters(c, 'Dorada', w / 2 + r, h * .52, h * .56, w / 2 - r - h * .24, 'left'); heron(c, w / 2, h * .5, h * .8); };
/** small sign over the side door */
export const outside = (c: G2, w: number, h: number) => { ground(c, w, h); c.strokeStyle = '#e8b648'; c.lineWidth = h * .028; c.strokeRect(h * .06, h * .06, w - h * .12, h - h * .12); heron(c, h * .56, h * .5, h * .78); letters(c, 'La Garza', h * 1.05, h * .34, h * .37, w - h * 1.25, 'left'); letters(c, 'Dorada', h * 1.05, h * .7, h * .37, w - h * 1.25, 'left'); };
/** band above the machines */
export const prize = (c: G2, w: number, h: number) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#5e0b12'); g.addColorStop(1, '#24040a'); c.fillStyle = g; c.fillRect(0, 0, w, h); const n = Math.max(1, Math.round(w / h / 6)); for (let i = 0; i < n; i++) { const x = w * (i + .5) / n; letters(c, i % 2 ? 'SUERTE' : 'PREMIO MAYOR', x, h * .53, h * .56, w / n * .8, 'center'); c.fillStyle = '#ffd97a'; for (const s of [-1, 1]) { c.save(); c.translate(x + s * w / n * .46, h / 2); c.rotate(Math.PI / 4); c.fillRect(-h * .12, -h * .12, h * .24, h * .24); c.restore(); } } };
export const word = (t: string, bg = '#071f14', ink = '#ffd97a') => (c: G2, w: number, h: number) => { c.fillStyle = bg; c.fillRect(0, 0, w, h); c.font = face(h * .62); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = ink; c.fillText(t, w / 2, h * .54, w * .9); };
/** wheel layout and betting lines on the felt of a card table */
export const felt = (c: G2, w: number, h: number) => { c.clearRect(0, 0, w, h); c.strokeStyle = '#f0cf7c'; c.lineWidth = h * .012; for (let i = 0; i < 5; i++) { const a = (-.62 + i * .31) * Math.PI / 1.25; const x = w / 2 + Math.sin(a) * w * .36, y = h * .02 + Math.cos(a) * h * .72; c.save(); c.translate(x, y); c.rotate(-a); c.strokeRect(-w * .03, -h * .09, w * .06, h * .18); c.restore(); } c.font = face(h * .1); c.textAlign = 'center'; c.fillStyle = '#f0cf7c'; c.fillText(NAME, w / 2, h * .34); };
/** name on the roulette felt */
export const house = (c: G2, w: number, h: number) => { c.fillStyle = '#0b5a34'; c.fillRect(0, 0, w, h); c.font = `italic ${face(h * .74, 600)}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#d9b45a'; c.fillText(NAME, w / 2, h * .52, w * .94); };
