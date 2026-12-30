import { calledAs } from '../../player/identity';
import type { Action } from '../../core/input';
import { el, hasDom, key, style } from '../minis';
import type { Scr } from '../script';
import { T, mmss } from '../util';
import { TARGET, type Sparring } from './sparring';

const CSS = `
.kbout { position:absolute; inset:auto 0 0; height:100vh; display:flex; align-items:center; flex-direction:column; pointer-events:none; text-align:center; }
.kbout .k-intro { position:absolute; inset:0; display:grid; align-content:center; background:rgb(var(--ink)/.96); font:800 3rem/1 var(--text); }
.kbout .k-intro b { margin-bottom:1rem; font:900 8.4rem/1 var(--poster); font-stretch:50%; text-transform:uppercase; color:var(--aji); }
.kbout .board,.kbout .keys,.kbout .k-call { display:flex; align-items:center; justify-content:center; background:rgb(var(--ink)/.93); clip-path:polygon(2.6rem 0,100% 0,calc(100% - 2.6rem) 100%,0 100%); }
.kbout .board { margin-top:4.1rem; gap:2.6rem; padding:.9rem 4.8rem; }
.kbout .corner { display:flex; align-items:center; gap:1.7rem; color:var(--aji); }
.kbout .corner:last-child { flex-direction:row-reverse; color:var(--mar); }
.kbout .corner b { display:block; text-align:left; font:900 2.9rem/.95 var(--poster); font-stretch:50%; text-transform:uppercase; letter-spacing:.02em; }
.kbout .corner:last-child b { text-align:right; }
.kbout .corner:last-child .ticks { flex-direction:row-reverse; }
.kbout .corner strong { font:900 5.6rem/.95 var(--poster); font-stretch:50%; width:3.2rem; }
.kbout .ticks { display:flex; gap:.48rem; margin-top:.7rem; }
.kbout .ticks i { height:.67rem; width:2.5rem; background:var(--sand3); transform:skewX(-20deg); }
.kbout .ticks i.on { background:currentColor; }
.kbout .watch { font:750 3.1rem/1 var(--text); font-stretch:74%; letter-spacing:.04em; min-width:16rem; }
.kbout .watch small { display:block; font-size:1.45rem; font-weight:800; letter-spacing:.12em; margin-bottom:.45rem; }
.kbout .k-call { margin-top:auto; min-width:27rem; padding:.9rem 4rem; font:900 3.4rem/1 var(--poster); font-stretch:50%; text-transform:uppercase; letter-spacing:.025em; }
.kbout .k-call[data-ink=gold] { background:var(--aji); color:rgb(var(--ink)); }
.kbout .k-call[data-ink=sea] { background:var(--mar); color:rgb(var(--ink)); }
.kbout .keys { margin:1.2rem 0 4rem; gap:2.8rem; padding:1.05rem 3.6rem; clip-path:polygon(1.65rem 0,100% 0,calc(100% - 1.65rem) 100%,0 100%); }
.kbout .keys span { display:inline-flex; align-items:center; gap:.7rem; font-size:1.8rem; }
.kbout .keys span.hot { color:var(--aji); }
.kbout .keys .hot kbd { background:var(--aji); }
.kbout .keys span:last-child { color:var(--sand2); }
.kbout .keys span.down kbd { transform:translateY(.18rem); box-shadow:none; }
`;

const tips = {
  go: T('¡Box!', 'Box!'), back: T('¡Cúbrete!', 'Guard!'), counter: T('¡Contraataca!  +2', 'Counter!  +2'),
  step: T('Acércate', 'Step in'), blocked: T('Bloqueo · Cambia de mano', 'Blocked · Switch hands'),
  double: T('¡Dos puntos!', 'Two points!'), scored: T('¡Punto para ti!', 'Your point!'), rival: T('Punto de Luna', 'Luna scores'),
  miss: T('Fuera de alcance', 'Out of reach'), open: T('¡Ahora!', 'Strike now!'),
};

export function scoreboard(s: Scr, fight: Sparring) {
  if (!hasDom()) return () => {};
  style(CSS, 'kennedy-score');
  const { hud } = s.g;
  const corner = (name: string) => {
    const digits = el('strong'), ticks = Array.from({ length: TARGET }, () => el('i'));
    const panel = el('div', 'corner', el('div', '', el('b', '', name), el('div', 'ticks', ...ticks)), digits);
    let previous = -1;
    return { panel, draw(n: number) {
      if (n === previous) return;
      previous = n;
      digits.textContent = String(n);
      ticks.forEach((p, i) => p.classList.toggle('on', i < n));
    } };
  };
  const me = corner(calledAs(s.ctx)), them = corner('Luna');
  const clock = el('div'), call = el('div', 'k-call'), keys = el('div', 'keys');
  const center = el('div', 'watch', el('small', '', 'PARQUE KENNEDY'), clock);
  const intro = el('div', 'k-intro',
    el('b', '', hud.t(T('Contraataque ×2', 'Counter ×2'))),
    hud.t(T('Bloquea al último instante y responde', 'Block at the last moment and strike back')));
  const root = el('div', 'kbout', intro, el('div', 'board', me.panel, center, them.panel), call, keys);
  const I = s.ctx.input;
  const actions: [Action, string, string][] = [
    ['left', 'Moverse', 'Move'], ['melee', 'Directo', 'Jab'], ['use', 'Gancho', 'Hook'],
    ['jump', 'Guardia', 'Guard'], ['enter', 'Salir', 'Leave'],
  ];
  let device = '';
  call.setAttribute('role', 'status');
  hud.mini('kennedy', root);
  s.f.defer(() => hud.mini(null, root));
  return (remaining = 0) => {
    const countdown = Math.ceil(remaining);
    if (intro.parentNode) {
      if (remaining <= 1) intro.remove();
      else intro.style.opacity = String(Math.min(1, (remaining - 1) * 3));
    }
    if (device !== I.lastDevice) {
      device = I.lastDevice;
      keys.replaceChildren(...actions.map(([k, es, en]) => k === 'left' ? device === 'pad' ?
        el('span', '', hud.t(T('Palanca izq. · Moverse', 'Left stick · Move'))) :
        el('span', '', key(s.g, k), key(s.g, 'right'), hud.t(T(es, en))) :
        el('span', '', key(s.g, k), hud.t(T(es, en)))));
    }
    const a = fight.me.score, b = fight.rival.score;
    me.draw(a);
    them.draw(b);
    const time = mmss(Math.ceil(fight.time));
    if (clock.textContent !== time) clock.textContent = time;
    const q = fight.call, ended = fight.over;
    const next = fight.bestHand === 'jab' ? 'melee' : 'use';
    const hint = q === 'back' ? 'jump' : q === 'step' ? 'left' : q === 'change' || q === 'counter' || q === 'open' ? next : '';
    actions.forEach(([k], i) => {
      keys.children[i].classList.toggle('hot', !countdown && !ended && k === hint);
      keys.children[i].classList.toggle('down', I.held(k) || k === 'left' && I.held('right'));
    });
    const msg = countdown ? T(`Boxeo a ${TARGET} puntos · ${countdown}`, `Boxing to ${TARGET} · ${countdown}`) :
      ended ? a === b ? T('Empate', 'Draw') : fight.won ? T('¡Ganaste!', 'You win!') : T('Gana Luna', 'Luna wins') :
      q === 'change' ? next === 'melee' ? T('¡Directo!', 'Jab!') : T('¡Gancho!', 'Hook!') : tips[q];
    const txt = hud.t(msg);
    if (call.textContent !== txt) call.textContent = txt;
    const ink = countdown ? '' : ended ? fight.won ? 'gold' : 'sea' :
      q === 'scored' || q === 'double' || q === 'counter' || q === 'go' ? 'gold' : q === 'rival' || q === 'back' ? 'sea' : '';
    if (call.dataset.ink !== ink) call.dataset.ink = ink;
  };
}
