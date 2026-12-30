// The chalkboard beside a street kitchen: what is sold and what it costs, in the seller's own hand.
// Prices come from the menu itself, so the board never says anything else than the seller. Shared with the phone edition.
import { DISH, KINDS, type StallDef } from './menu';

/** Where the board stands, in the frame of the cart: clear of the people who eat in front of it. */
export const BOARD = { x: -2.65, z: .55, turn: -.12 };

type G2 = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
/** Hand lettering as a pen would do it: strokes on a grid 8 high, two digits a point, ~ for a round stroke. First the width. */
const HAND: Record<string, string> = {
  A: '6 083068 1555', B: '5 0008 ~0030523404 ~0434563808', C: '6 ~61401104174867', D: '6 0008 ~003062663808', E: '5 50000858 0444', F: '5 500008 0444', G: '6 ~61401104174867 676444', H: '6 0008 6068 0464', I: '1 0008', J: '5 ~50563806', K: '5 0008 5005 2358', L: '5 000858', M: '7 0810356078', N: '6 08006860', O: '6 ~30020638666230', P: '5 0008 ~0030523404', Q: '6 ~30020638666230 4668', R: '5 0008 ~0030523404 2458', S: '5 ~51200224562807', T: '6 0060 3038', U: '6 ~0005386560', V: '6 003860', W: '8 0028436880', X: '6 0068 6008', Y: '6 003460 3438', Z: '5 00500858',
  0: '4 ~20020628464220', 1: '2 022028', 2: '5 ~0220425308 0858', 3: '5 ~01205224 ~24563807', 4: '5 300555 4248', 5: '5 501004 ~0433563807', 6: '5 ~40130628563406', 7: '5 005018', 8: '4 ~240220422406284624', 9: '5 ~5220022452 525628', '/': '4 0840', '.': '1 0708', ',': '1 0709', '·': '2 1414', '!': '1 0005 0808', '¡': '1 0000 0308', '-': '3 0434', ' ': '2',
};
/** can the board write all of this? */
export const legible = (t: string) => [...t.toUpperCase().normalize('NFD')].every(l => l === '\u0301' || l === '\u0303' || l in HAND);
const WARM = '#f3ecd8', GOLD = '#ffd15a', BLUE = '#9fd8ea', ROSE = '#ff9d86';

export function chalkboard(def: Pick<StallDef, 'kind' | 'name' | 'menu' | 'id' | 'prices'>) {
  return (c: G2, w: number, h: number) => {
    let s = 7; for (const x of def.id) s = (s * 31 + x.charCodeAt(0)) >>> 0;
    const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    c.fillStyle = '#1b2320'; c.fillRect(0, 0, w, h);
    // yesterday's menu, wiped with a damp cloth
    for (let i = 0; i < 26; i++) { c.strokeStyle = `rgba(214,222,214,${.012 + rnd() * .022})`; c.lineWidth = h * (.02 + rnd() * .05); c.beginPath(); const x = rnd() * w, y = rnd() * h; c.moveTo(x, y); c.quadraticCurveTo(x + (rnd() - .5) * w * .5, y + (rnd() - .3) * h * .1, x + (rnd() - .5) * w * .9, y + (rnd() - .5) * h * .16); c.stroke(); }
    /** one line of capitals, chalk held flat for the big ones; returns the width */
    const write = (t: string, x: number, y: number, px: number, max: number, color: string, align: 'left' | 'center' | 'right' = 'left', bold = .13) => {
      const L = [...t.toUpperCase().normalize('NFD')].reduce<{ g: string[]; w: number; mark: string }[]>((o, l) => { if (l === '\u0301' || l === '\u0303') { if (o.length) o[o.length - 1].mark = l; } else { const g = (HAND[l] ?? HAND['-']).split(' '); o.push({ g: g.slice(1), w: +g[0], mark: '' }); } return o; }, []);
      const u = px / 8, gap = 1.75 + bold * 4, full = (L.reduce((n, l) => n + l.w * .82 + gap, 0) - gap) * u, k = Math.min(1, max / full), W = full * k;
      let q = align === 'left' ? x : align === 'right' ? x - W : x - W / 2; c.strokeStyle = color; c.lineCap = c.lineJoin = 'round';
      for (const l of L) {
        const tilt = (rnd() - .5) * .07, up = (rnd() - .5) * px * .06, big = 1 + (rnd() - .5) * .09;
        const at = (a: number, b: number): [number, number] => { const X = a * .82 * u * k, Y = (b - 8) * u * big; return [q + X - Y * tilt + (rnd() - .5) * u * .3, y + up + Y + X * tilt * .5 + (rnd() - .5) * u * .3]; };
        const strokes = l.g.map(g => { const r = g[0] === '~', d = r ? g.slice(1) : g; return { r, p: Array.from({ length: d.length >> 1 }, (_, i) => at(+d[i * 2], +d[i * 2 + 1])) }; });
        if (l.mark === '\u0301') strokes.push({ r: false, p: [at(l.w / 2 - .3, -1.3), at(l.w / 2 + 1.3, -2.7)] });
        if (l.mark === '\u0303') strokes.push({ r: true, p: [at(.8, -1.4), at(2.2, -2.2), at(3.8, -1.4), at(5.2, -2.2)] });
        for (const { r, p } of strokes) for (const [wide, see] of [[1, .8], [.62, .85]]) {
          c.lineWidth = px * bold * wide * k; c.globalAlpha = see; c.beginPath(); c.moveTo(...p[0]);
          if (!r || p.length < 3) for (const e of p.slice(1)) c.lineTo(e[0] + .01, e[1]);
          else for (let i = 0; i < p.length - 1; i++) { const a = p[i - 1] ?? p[i], b = p[i], d = p[i + 1], e = p[i + 2] ?? d; c.bezierCurveTo(b[0] + (d[0] - a[0]) / 5, b[1] + (d[1] - a[1]) / 5, d[0] - (e[0] - b[0]) / 5, d[1] - (e[1] - b[1]) / 5, d[0], d[1]); }
          c.stroke();
        }
        q += (l.w * .82 + gap) * u * k;
      }
      c.globalAlpha = 1; return W;
    };
    const line = (x0: number, y0: number, x1: number, y1: number, color: string, t: number) => { c.strokeStyle = color; c.lineWidth = t; c.lineCap = 'round'; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + (rnd() - .5) * h * .012, x1, y1); c.stroke(); };
    const sea = def.kind === 'ceviche', own = KINDS[def.kind].chalk, tint = own ? { rose: ROSE, blue: BLUE, gold: GOLD, green: '#b9e86a' }[own.tone] : sea ? BLUE : ROSE;
    write(own ? own.title : sea ? 'CEVICHE' : 'ANTICUCHOS', w / 2, h * .165, h * .115, w * .86, WARM, 'center', .17);
    line(w * .1, h * .2, w * .9, h * .197, tint, h * .007);
    write(own ? own.sub : sea ? '¡Fresquito, del día!' : '¡Al carbón!', w / 2, h * .262, h * .036, w * .7, tint, 'center');
    // one dish, one price: the name over two lines where it is long
    const rows = def.menu.filter(id => DISH[id]).map(id => ({ ...DISH[id], list: def.prices?.[id] ?? DISH[id].list })), step = Math.min(.21, .56 / Math.max(1, rows.length));
    rows.forEach((d, i) => {
      const y = h * (.375 + i * step), name = d.name.es, cut = name.indexOf(' con '), a = cut > 0 ? name.slice(0, cut) : name, b = cut > 0 ? name.slice(cut + 1) : '';
      const price = write('S/ ' + d.list, w * .93, y, h * .066, w * .3, GOLD, 'right', .15), L = write(a, w * .07, y, h * .044, w * .82 - price, WARM);
      c.fillStyle = 'rgba(243,236,216,.55)'; for (let x = w * .07 + L + h * .022; x < w * .93 - price - h * .015; x += h * .024) { c.beginPath(); c.arc(x, y - h * .005, h * .0035, 0, 7); c.fill(); }
      if (b) write(b, w * .07, y + h * .054, h * .028, w * .84, 'rgba(243,236,216,.9)', 'left', .12);
    });
    if (sea) { // a fish in one stroke
      const x = w * .5, y = h * .765, r = w * .15; c.strokeStyle = BLUE; c.lineWidth = h * .007; c.lineJoin = 'round'; c.beginPath(); c.moveTo(x + r * 1.45, y - r * .42); c.quadraticCurveTo(x + r * .7, y + r * .1, x, y + r * .42); c.quadraticCurveTo(x - r * .8, y + r * .45, x - r * 1.15, y); c.quadraticCurveTo(x - r * .8, y - r * .45, x, y - r * .42); c.quadraticCurveTo(x + r * .7, y - r * .1, x + r * 1.45, y + r * .42); c.quadraticCurveTo(x + r * 1.2, y, x + r * 1.45, y - r * .42); c.stroke(); c.beginPath(); c.arc(x - r * .75, y - r * .1, h * .005, 0, 7); c.stroke(); line(x - r * .38, y - r * .28, x - r * .34, y + r * .28, BLUE, h * .005);
    }
    line(w * .1, h * .872, w * .9, h * .876, tint, h * .005);
    write(sea ? def.name + ' · mejor antes de las 4' : def.name, w / 2, h * .938, h * .033, w * .84, WARM, 'center');
    // chalk leaves bare specks on the slate
    c.fillStyle = 'rgba(27,35,32,.5)'; for (let i = 0; i < 1500; i++) c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * h * .0022, 1 + rnd() * h * .0014);
  };
}

/** A fried fish, painted by somebody's nephew: golden, four cuts, one eye that has seen things. x, y is its middle, s half its length. */
export function fish(c: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, x: number, y: number, s: number, ink: string): void {
  c.save(); c.translate(x, y); c.scale(s, s); c.lineJoin = c.lineCap = 'round'; c.lineWidth = .07; c.strokeStyle = ink;
  c.fillStyle = '#c9731c'; c.beginPath(); c.moveTo(.5, 0); c.lineTo(.98, -.42); c.quadraticCurveTo(.8, 0, .98, .42); c.closePath(); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(-.25, -.36); c.quadraticCurveTo(.02, -.66, .32, -.26); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#eda02c'; c.beginPath(); c.moveTo(-.95, .03); c.bezierCurveTo(-.6, -.52, .15, -.52, .58, 0); c.bezierCurveTo(.15, .52, -.6, .5, -.95, .03); c.closePath(); c.fill(); c.stroke();
  c.strokeStyle = '#8a430c'; c.beginPath(); for (const q of [-.2, .02, .24]) { c.moveTo(q + .07, -.22); c.lineTo(q - .07, .22); } c.stroke();
  c.strokeStyle = ink; c.beginPath(); c.moveTo(-.44, -.32); c.quadraticCurveTo(-.3, 0, -.44, .32); c.stroke();
  c.fillStyle = '#ffffff'; c.beginPath(); c.arc(-.64, -.08, .11, 0, 7); c.fill(); c.stroke(); c.fillStyle = ink; c.beginPath(); c.arc(-.63, -.07, .045, 0, 7); c.fill();
  c.restore();
}
