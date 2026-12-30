/** "Libreta": story, jobs, postcards, figures and how each barrio thinks of you. */
import type { Ui } from '../index';
import type { ActivityInfo, MissionInfo, Postal, StatDef } from '../../game/types';
import { bi, clear, cls, h } from '../core/dom';
import { icon } from '../core/icons';
import { dist, l, num, soles, tr, type L } from '../core/lang';
import { sfx } from '../core/sound';
import { poster, toneFor } from '../art/poster';
import { head, Sheet, Tabs, type Hint } from './kit';
const PEOPLE: Record<string, L> = { wili: l('Don Wili'), elvira: l('Doña Elvira'), tello: l('Capitana Tello', 'Captain Tello'), chato: l('Chato Medina'), noemi: l('Noemí Arrieta'), hilario: l('Don Hilario'), ursula: l('Úrsula'), teo: l('Teo'), maca: l('Maca'), beto: l('Beto'), nena: l('Señora Nena'), renzo: l('Renzo Balarezo'), katy: l('Katy') }; const person = (id: string): L => PEOPLE[id] ?? l(id.charAt(0).toUpperCase() + id.slice(1)), big = (t: any): L => { const f = (s: string) => s.charAt(0).toUpperCase() + s.slice(1); return typeof t === 'string' ? l(f(t)) : l(f(t.es), f(t.en ?? t.es)); };
export const BARRIOS: Record<string, string> = { centro: 'Centro', santacruz: 'Santa Cruz', sanantonio: 'San Antonio', aurora: 'La Aurora', armendariz: 'Armendáriz', malecon: 'El malecón', costaverde: 'Costa Verde', surquillo: 'Surquillo', barranco: 'Barranco', sanisidro: 'San Isidro' };
const MOOD: [number, L][] = [[60, l('Te guardan pan y chisme.', 'They save you bread and gossip.')], [25, l('Te saludan por tu nombre.', 'They greet you by name.')], [5, l('Ya te ubican.', 'They know your face.')], [-5, l('Una vecina más.', 'Just another neighbour.')], [-25, l('Bajan la voz cuando pasas.', 'They lower their voices when you pass.')], [-60, l('Cruzan la pista al verte.', 'They cross the street when they see you.')], [-101, l('Han pegado tu foto en la bodega.', 'They have put your photo up in the corner shop.')]];
const GROUP: Record<StatDef['group'], L> = { historia: l('Historia', 'Story'), calle: l('En la calle', 'On the street'), trabajo: l('Trabajo', 'Work'), aire: l('En el aire', 'In the air'), mar: l('En el mar', 'At sea'), ciudad: l('La ciudad', 'The city') };
/** a statistic in the unit people would say it in */
export function amount(s: StatDef): string { if (s.unit === 'S/') return soles(s.value); if (s.unit === 'min') { const m = Math.round(s.value); return s.value < 10 && s.value % 1 ? `${Math.floor(s.value)} min ${String(Math.round(s.value % 1 * 60)).padStart(2, '0')} s` : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`; } return `${num(s.value, s.unit === 'km' && s.value < 100 ? 1 : 0)}${s.unit ? ' ' + s.unit : ''}`; }
export class NotebookSheet extends Sheet {
  private tabs: Tabs; private body = h('div.nbody'); private at = 0;
  constructor(ui: Ui, tab = 0) { super(ui, 'notebook', 'note'); this.at = tab; this.tabs = new Tabs(ui, [{ t: l('Historia', 'Story') }, { t: l('Oficios y juegos', 'Jobs and games') }, { t: l('Postales', 'Postcards') }, { t: l('Cifras', 'Figures') }, { t: l('Barrios', 'Quarters') }], i => this.go(i)); this.el.append(h('div.bgd'), head(l('Libreta', 'Notebook')), this.tabs.el, this.body); }
  scroll = () => this.body.querySelector<HTMLElement>(this.at === 0 ? '.minf' : '.scroll');
  open() { super.open(); this.tabs.go(this.at, true); } tab(d: 1 | -1) { this.tabs.step(d); } device() { super.device(); this.tabs.device(); }
  // The story summary and the two lists without buttons scroll independently of focus.
  key(e: KeyboardEvent) {
    if (this.at === 1 || this.at === 2) return;
    const sc = this.scroll();
    if (!sc) return;
    switch (e.code) {
      case 'Home': sc.scrollTop = 0; break;
      case 'End': sc.scrollTop = sc.scrollHeight; break;
      case 'ArrowDown': case 'KeyS': sc.scrollTop += sc.clientHeight / 5; break;
      case 'ArrowUp': case 'KeyW': sc.scrollTop -= sc.clientHeight / 5; break;
      default: return;
    }
    return true;
  }
  private go(i: number) { this.at = i; clear(this.body); this.body.className = 'nbody n' + i; [() => this.story(), () => this.jobs(), () => this.cards(), () => this.figures(), () => this.quarters()][i](); this.ui.layers.focused = null; this.ui.layers.auto();
    const hints: Hint[] = [];
    if (i <= 1) hints.push(['ok', l('Marcar en el mapa', 'Mark on the map')]);
    if (i >= 3) hints.push(['scroll', l('Desplazar', 'Scroll')]);
    this.hints([...hints, ['tabs', l('Página', 'Page')], ['back', l('Volver', 'Back'), () => this.back()]]);
  }
  private mark(p: ArrayLike<number> | null) { if (!p) { sfx(this.c, 'error'); return; } this.ui.map.setWaypoint([p[0], p[2]]); sfx(this.c, 'pin'); this.ui.toast('Marcado en tu mapa.', 'Marked on your map.', { icon: 'waypoint' }); }
  private get here() { return this.ui.hud_.s.p; }
  private empty(t: L) { this.body.append(h('p.void', bi(t))); }
  private story() {
    const ms: MissionInfo[] = (this.c.game as any)?.missions ?? []; if (!ms.length) return this.empty(l('La primera página todavía está en blanco.', 'The first page is still blank.')); const strip = h('div.strip.scroll'), info = h('div.minf.scroll'); const cur = ms.find(m => m.state === 'active') ?? ms.find(m => m.state === 'available') ?? ms[ms.length - 1];
    let act = 0; for (const m of ms) { if (m.act !== act) { act = m.act; strip.append(h('div.act', h('span', bi(l('Acto', 'Act'))), h('b', String(act)))); } const lock = m.state === 'locked'; const b = h('button.ms.' + m.state, { 'data-nav': '', 'data-mid': '', 'data-first': m === cur ? '' : null, onclick: () => { if (m.state === 'available') this.mark(m.pos); else sfx(this.c, 'error'); } }, lock ? h('div.shut', h('b', String(m.n)), icon('lock')) : poster({ title: m.title, sup: m.state === 'passed' ? l('Función terminada', 'Show’s over') : m.state === 'active' ? l('Hoy', 'Today') : m.when ? big(m.when) : l('Pronto', 'Soon'), side: m.who === 'teo' ? 'Teo' : 'Maca', foot: m.giver ? person(m.giver) : undefined, motif: m.id, tone: toneFor(m.id) }));
      b.addEventListener('focused', () => { clear(info); if (lock) { info.append(h('h2', bi(l(`Página ${m.n}`, `Page ${m.n}`))), h('p', bi(l('Todavía no se escribe.', 'Not written yet.')))); return; } const G: any = this.c.game; info.append(h('h2', bi(m.title)), h('p', bi(m.state === 'active' && G?.goal ? G.goal : m.brief)), h('div.facts', h('span', bi(l('Con', 'With')), h('b', m.who === 'teo' ? 'Teo' : 'Maca')), m.giver ? h('span', bi(l('Encargo de', 'Given by')), h('b', bi(person(m.giver)))) : null, m.reward ? h('span', bi(l('Paga', 'Pays')), h('b', soles(m.reward))) : null, m.pos && m.state === 'available' ? h('span', bi(l('A', 'Away')), h('b', dist(Math.hypot(m.pos[0] - this.here[0], m.pos[2] - this.here[2])))) : null)); }); strip.append(b); }
    this.body.append(strip, info);
  }
  private jobs() {
    const as: ActivityInfo[] = (this.c.game as any)?.activities ?? []; if (!as.length) return this.empty(l('Aquí irán los oficios que encuentres por la ciudad.', 'The jobs you find around the city will go here.')); const list = h('div.jl.scroll'), info = h('div.jinf'); const seen = new Map<string, ActivityInfo[]>(); for (const a of as) (seen.get(a.kind) ?? seen.set(a.kind, []).get(a.kind)!).push(a);
    for (const [k, xs] of seen) for (const a of xs) { const d = Math.hypot(a.pos[0] - this.here[0], a.pos[2] - this.here[2]); const b = h('button.jb' + (a.unlocked ? '' : '.no'), { 'data-nav': '', onclick: () => a.unlocked ? this.mark(a.pos) : sfx(this.c, 'error') }, icon(a.icon || k), h('b', bi(a.unlocked ? a.title : l('Por descubrir', 'To be discovered'))), h('span', a.total > 1 ? `${a.done}/${a.total}` : a.best ? bi(a.best) : a.done ? icon('check') : ''), h('em', dist(d))); b.addEventListener('focused', () => { clear(info); info.append(poster({ title: a.unlocked ? a.title : l('¿?', '?!'), motif: a.kind, tone: toneFor(a.kind), sup: a.best ?? l('Entrada libre', 'Free entry'), side: dist(d) }), h('p', bi(a.unlocked ? a.desc : l('Alguien en la calle te lo va a contar.', 'Somebody in the street will tell you about it.')))); }); list.append(b); }
    this.body.append(list, info);
  }
  private cards() {
    const ps: Postal[] = (this.c.game as any)?.postales ?? []; if (!ps.length) return this.empty(l('Las postales llegan solas cuando haces algo digno de contar.', 'Postcards arrive by themselves when you do something worth telling.')); const got = ps.filter(p => p.got).length; const grid = h('div.pgrid.scroll'), info = h('div.pinf'); [...ps].sort((a, b) => +b.got - +a.got || (b.progress / b.goal) - (a.progress / a.goal)).forEach(p => { const b = h('button.pc' + (p.got ? '' : '.no'), { 'data-nav': '', onclick: () => cls(b, 'flip', !b.classList.contains('flip')) }, p.got ? poster({ title: p.name, motif: p.id, tone: toneFor(p.id), ratio: 1.5 }) : h('div.stamp', h('i'), p.goal > 1 && !p.hidden ? [h('span', `${num(Math.min(p.progress, p.goal))}/${num(p.goal)}`), h('u', { style: { width: `${Math.min(1, p.progress / p.goal) * 100}%` } })] : null)); b.addEventListener('focused', () => { clear(info); info.append(h('h2', bi(p.hidden && !p.got ? l('Postal sorpresa', 'Surprise postcard') : p.name)), h('p', bi(p.hidden && !p.got ? l('No te vamos a decir cómo.', 'We are not going to tell you how.') : p.desc)), h('div.facts', h('span', bi(l('En tu poder', 'You have')), h('b', `${got}/${ps.length}`)), p.goal > 1 && !p.hidden ? h('span', bi(l('Vas', 'Progress')), h('b', `${num(Math.min(p.progress, p.goal))}/${num(p.goal)}`)) : null)); }); grid.append(b); }); this.body.append(grid, info);
  }
  private figures() {
    const st: StatDef[] = (this.c.game as any)?.statList?.() ?? []; if (!st.length) return this.empty(l('Todavía no hay nada que contar.', 'Nothing to count yet.')); const o = h('div.figs.scroll'); for (const g in GROUP) { const xs = st.filter(s => s.group === g); if (!xs.length) continue; o.append(h('section', h('h3.sec', bi(GROUP[g as StatDef['group']])), xs.map(s => h('div.fg', h('b', amount(s)), h('span', bi(s.name)))))); } this.body.append(o);
  }
  private quarters() {
    const r: Record<string, number> = (this.c.game as any)?.rep ?? {}; const ks = Object.keys(BARRIOS); if (!Object.keys(r).length) return this.empty(l('Los vecinos aún no te conocen.', 'The neighbours do not know you yet.')); const o = h('div.reps.scroll'); for (const k of ks) { const v = Math.round(r[k] ?? 0), m = MOOD.find(x => v >= x[0])![1]; const bar = h('i.rb', h('u', { style: v >= 0 ? { left: '50%', width: `${v / 2}%` } : { right: '50%', width: `${-v / 2}%` } })); o.append(h('div.rp' + (v < -5 ? '.bad' : v > 5 ? '.good' : ''), h('b', BARRIOS[k]), bar, h('em', v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0'), h('p', bi(m)))); } this.body.append(o); void tr;
  }
}
