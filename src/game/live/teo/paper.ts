// A recurring carbon slip. The same signature turns up on three different
// documents. No player text goes through innerHTML.
import { el, hasDom, style } from '../../minis';
import type { Scr } from '../../script';
import { T } from '../../util';
import type { Arc } from './kit';

const css = `
.teo-slip{position:absolute;top:23%;right:8%;width:31rem;padding:2.2rem 2.7rem 1.6rem;transform:rotate(3deg);pointer-events:none;color:#1b3536;text-align:left;font:650 1.65rem/1.25 var(--text,system-ui);background:repeating-linear-gradient(0deg,#bcae7f14 0,#bcae7f14 .1rem,transparent .1rem,transparent .4rem),linear-gradient(103deg,#f8edce,#e5d8b4);filter:drop-shadow(.5rem .7rem 1.3rem #03141570);border-left:.5rem solid #d05e38;transition:opacity .28s;}
.teo-slip:before,.teo-slip:after{content:'';position:absolute;left:0;right:0;top:-.45rem;height:.55rem;background:linear-gradient(135deg,transparent .35rem,#eee0bf .35rem) 0 0/.9rem .5rem repeat-x}
.teo-slip:after{top:auto;bottom:-.45rem;transform:rotate(180deg)}
.teo-slip span,.teo-slip b{display:block;text-transform:uppercase}
.teo-slip span{font-size:1.23rem;letter-spacing:.18em;border-bottom:.16rem solid;padding-bottom:.6rem}
.teo-slip b{font:900 3.4rem/.93 var(--poster,system-ui);font-stretch:55%;margin:1.2rem 0 .8rem}
.teo-slip small{display:block;margin-top:1.7rem;padding-top:.45rem;border-top:.13rem dashed #1b3536;letter-spacing:.04em}
.teo-slip canvas{display:block;margin-left:auto;width:12rem;height:4.8rem;transform:rotate(-7deg)}
.teo-slip i{position:absolute;bottom:2.9rem;left:2.8rem;color:#9e402e;transform:rotate(-9deg);padding:.2rem .6rem;border:.23rem double;border-radius:.5rem;font:850 2rem/1.15 var(--poster,system-ui);letter-spacing:.09em}
`;

export function evidence(s: Scr, arc: Arc, seconds?: number) {
  if (!hasDom() || !s.ctx.uiRoot) return;
  style(css, 'teo-paper');
  const text = {
    teo_termica: [T('Bitácora · duplicado', 'Logbook · duplicate'), T('Vuelo · 00′06″', 'Flight · 00′06″'), T('Adelanto al piloto', 'Advance to pilot')],
    teo_norte: [T('Equipaje · talón', 'Baggage · stub'), T('Recojo · 06:17', 'Pickup · 06:17'), T('Pasajes del norte', 'Fares from the north')],
    teo_deuda: [T('Funda · sobre', 'Wing bag · envelope'), T('Segundo pago', 'Second payment'), T('Contra entrega', 'On delivery')],
  }[arc].map(l => s.g.hud.t(l));
  const ink = document.createElement('canvas');
  ink.width = 360; ink.height = 144;
  const g = ink.getContext('2d');
  if (g) {
    g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#1d5072'; g.lineWidth = 5;
    const name = new Path2D('M35 45 Q145 -3 173 24 M137 15 C109 154 12 157 46 105 Q82 57 154 78 C197 99 193 40 168 60 C124 115 238 57 212 48 Q176 58 207 77 T252 61 C282 28 216 72 246 80 Q258 86 296 66 M258 40 L275 23 M64 112 C163 87 337 73 287 90 L240 113');
    g.stroke(name);
  }
  const detail = el('div', '', text[2]);
  if (seconds !== undefined) {
    const time = seconds.toFixed(1);
    detail.prepend(el('div', '', s.g.hud.t(T('Tu vuelo · ' + time.replace('.', ',') + ' s', 'Your flight · ' + time + ' s'))));
  }
  const paper = el('aside', 'teo-slip', el('span', '', text[0]), el('b', '', text[1]),
    detail, el('small', '', s.g.hud.t(T('Autorizó · José', 'Authorized · José'))),
    ink, el('i', '', 'FARALLÓN'));
  s.ctx.uiRoot.appendChild(paper);
  s.f.defer(() => paper.remove());
}
