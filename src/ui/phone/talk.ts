/** Map, messages and contacts: where, what and who. */
import type { Contact, Msg, Thread } from '../../game/types';
import { bi, Canvas, clear, cls, fill, h, setL, show, text, type Kid } from '../core/dom';
import { icon, path } from '../core/icons';
import { dist, l, mmss, tr, type L, type Txt } from '../core/lang';
import { sfx } from '../core/sound';
import { unit } from '../core/scale';
import { face } from '../art/face';
import { picture, toneFor } from '../art/poster';
import { catOf } from '../content/cats';
import { dateOf } from '../content/almanac';
import { shortName, type Poi, type View } from '../map/data';
import { sprite } from '../map/blips';
import { getVar } from '../hud/top';
import { App, ago, btn, item, note, type Page } from './app';
interface Spot { name: string; sub: Txt; x: number; z: number; ic: string }
const NEAR: { t: L; ic: string; cats: string[] }[] = [
  { t: l('Pasear', 'Stroll'), ic: 'viewpoint', cats: ['viewpoint', 'park', 'huaca', 'museum', 'beach', 'landmark'] }, { t: l('Comer', 'Eat'), ic: 'food', cats: ['criollo', 'chifa', 'pollo', 'ceviche', 'sandwich', 'burger', 'regional', 'restaurant', 'grill', 'nikkei', 'fastfood', 'pizza', 'italian'] }, { t: l('Café', 'Coffee'), ic: 'cafe', cats: ['cafe', 'bakery', 'juice', 'icecream'] }, { t: l('Cajero', 'Cash'), ic: 'atm', cats: ['atm', 'bank'] }, { t: l('Farmacia', 'Pharmacy'), ic: 'pharmacy', cats: ['pharmacy'] },
  { t: l('Grifo', 'Petrol'), ic: 'fuel', cats: ['fuel'] }, { t: l('Taller', 'Workshop'), ic: 'garage', cats: ['garage', 'carrepair', 'tyres'] }, { t: l('Ropa', 'Clothes'), ic: 'clothes', cats: ['clothes', 'shoes'] },
];
const TURN: Record<string, L> = { l: l('a la izquierda', 'left'), r: l('a la derecha', 'right'), sl: l('leve a la izquierda', 'slight left'), sr: l('leve a la derecha', 'slight right'), u: l('vuelta en U', 'U-turn'), s: l('sigue de frente', 'straight on') };
export class MapApp extends App {
  id = 'map'; name = l('Mapa', 'Map'); icon = 'compass'; color: [string, string] = ['#1b5a62', '#ece2cc']; private cv = new Canvas(); private v = { x: 0, z: 0, ppm: 1 }; private t = { x: 0, z: 0, ppm: 1 }; private follow = true; private hits: Spot[] = []; private sel: Spot | null = null; private box = [0, 0]; private hot: { s: Spot; x: number; y: number }[] = []; private q = '';
  private list = h('div.mpl.scroll'); private way = h('div.mpw'); private cur = 0; private inp!: HTMLInputElement; private ro: ResizeObserver | null = null; private last = ''; private poll = 0;
  home() {
    const P = this.ui.hud_.s.p; this.follow = true; this.v = { x: P[0], z: P[2], ppm: 1.1 * unit }; this.t = { ...this.v }; this.sel = null; this.cur = 0; this.q = ''; this.last = ''; const wrap = h('div.mpc', this.cv.el), inp = this.inp = h('input', { type: 'text', maxLength: 40, spellcheck: false, autocomplete: 'off', 'data-nav': '', placeholder: tr(l('Calle, negocio, parque…', 'Street, shop, park…')) }) as HTMLInputElement; inp.onclick = () => inp.focus(); inp.addEventListener('input', () => { this.q = inp.value.trim(); this.fillList(); }); inp.addEventListener('enter', () => { if (this.hits[0]) this.pick(this.hits[0]); });
    const cats = h('div.mpk', NEAR.map((n, i) => { const b = h('button', { 'data-nav': '', onclick: () => { this.cur = i; this.q = inp.value = ''; sfx(this.c, 'tab'); this.fillList(); [...cats.children].forEach((x, k) => cls(x, 'on', k === i)); } }, icon(n.ic), h('span', bi(n.t))); return b; })); cls(cats.children[0], 'on', true);
    const tools = h('div.mpt', h('button', { onclick: () => { this.t.ppm = Math.min(8, this.t.ppm * 1.7); } }, icon('plus')), h('button', { onclick: () => { this.t.ppm = Math.max(.12, this.t.ppm / 1.7); } }, icon('minus')), h('button', { onclick: () => { this.follow = true; } }, icon('person')));
    const el = h('div.mapp', wrap, h('div.mps', icon('search'), inp), tools, h('div.mpb', this.way, cats, this.list, btn(l('Abrir el mapa grande', 'Open the big map'), () => { this.phone.close(); void this.ui.map.open(); }, 'wide', 'compass'))); this.drag(this.cv.el); this.ro?.disconnect(); this.ro = new ResizeObserver(() => { this.box = [wrap.clientWidth, wrap.clientHeight]; }); this.ro.observe(wrap); this.fillList(); return { el, tick: dt => this.draw(dt), gone: () => { this.ro?.disconnect(); this.ro = null; } } as Page;
  }
  // Event offsets and the canvas box are both in unscaled phone pixels.
  private drag(e: HTMLElement) {
    let d: number[] | null = null, moved = 0;
    e.onpointerdown = ev => { d = [ev.offsetX, ev.offsetY]; moved = 0; e.setPointerCapture(ev.pointerId); };
    e.onpointermove = ev => {
      if (!d) return;
      const dx = ev.offsetX - d[0], dy = ev.offsetY - d[1];
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved > 5) { this.follow = false; this.t.x = this.v.x -= dx / this.v.ppm; this.t.z = this.v.z -= dy / this.v.ppm; }
      d = [ev.offsetX, ev.offsetY];
    };
    e.onpointerup = ev => {
      if (d && moved <= 5) {
        const q = this.hot.filter(k => Math.hypot(k.x - ev.offsetX, k.y - ev.offsetY) < 18 * unit).pop();
        if (q) this.pick(q.s);
      }
      d = null;
    };
    e.onpointercancel = () => { d = null; };
    e.ondblclick = ev => {
      const v = this.v;
      this.ui.map.setWaypoint([v.x + (ev.offsetX - this.box[0] / 2) / v.ppm, v.z + (ev.offsetY - this.box[1] / 2) / v.ppm]);
      sfx(this.c, 'pin'); this.last = '';
    };
    e.onwheel = ev => { ev.stopPropagation(); this.t.ppm = Math.max(.12, Math.min(8, this.t.ppm * Math.exp(-Math.sign(ev.deltaY) * .3))); };
  }
  key(e: KeyboardEvent) { if (document.activeElement === this.inp) return false; if (e.code === 'NumpadAdd' || e.code === 'Equal') { this.t.ppm = Math.min(8, this.t.ppm * 1.5); return true; } if (e.code === 'NumpadSubtract' || e.code === 'Minus') { this.t.ppm = Math.max(.12, this.t.ppm / 1.5); return true; } return false; }
  stick(_x: number, _y: number, dt: number, rx: number, ry: number, lt: number, rt: number) { if (rx || ry) { this.follow = false; const k = dt * 520 * unit / this.v.ppm; this.t.x += rx * k; this.t.z += ry * k; } if (rt > .15) this.t.ppm = Math.min(8, this.t.ppm * Math.exp(rt * dt * 2)); if (lt > .15) this.t.ppm = Math.max(.12, this.t.ppm * Math.exp(-lt * dt * 2)); }
  private fillList() {
    const M = this.ui.carto, P = this.ui.hud_.s.p; if (!M.ready) { fill(this.list, note(l('Cargando el plano…', 'Loading the map…'))); M.onReady(() => this.fillList()); return; } if (this.q) this.hits = M.search(this.q, [P[0], P[2]], 14).map(x => ({ name: x.name, x: x.x, z: x.z, ic: x.kind === 'street' ? 'route' : x.kind === 'zone' ? 'layers' : catOf(x.cat)[0], sub: x.kind === 'street' ? l('Calle', 'Street') : x.kind === 'zone' ? l('Barrio', 'Neighbourhood') : l(catOf(x.cat)[2], catOf(x.cat)[3]) })); else { const seen = new Set<string>(), n = NEAR[this.cur]; this.hits = M.around(P[0], P[2], 2600, (p: Poi) => n.cats.includes(p.cat) && !!p.name && !seen.has(p.name) && !!seen.add(p.name), 10).map(p => ({ name: p.name, x: p.x, z: p.z, ic: catOf(p.cat)[0], sub: l(catOf(p.cat)[2], catOf(p.cat)[3]) })); }
    clear(this.list); if (!this.hits.length) this.list.append(note(this.q ? l(`Nada con «${this.q}».`, `Nothing for “${this.q}”.`) : l('Nada de eso por aquí cerca.', 'None of that around here.'))); for (const x of this.hits) this.list.append(item({ pic: icon(x.ic), t: x.name, s: x.sub, r: dist(Math.hypot(x.x - P[0], x.z - P[2])), run: () => this.pick(x), cl: 'pl' })); this.phone.refocus(this.ui.layers.focused?.isConnected ? this.ui.layers.focused : null);
  }
  private pick(x: Spot) { if (this.sel === x && this.ui.map.waypoint) { this.ui.map.setWaypoint(null); this.sel = null; this.follow = true; sfx(this.c, 'back'); } else { this.sel = x; this.ui.map.setWaypoint([x.x, x.z]); this.follow = false; this.t.x = x.x; this.t.z = x.z; this.t.ppm = Math.max(this.t.ppm, 1.6 * unit); sfx(this.c, 'pin'); } this.last = ''; [...this.list.children].forEach((e, i) => cls(e, 'sel', this.hits[i] === this.sel)); }
  private guide() { const G = this.ui.gpsr, g = G.guides.find(q => q.key === 'way') ?? G.guides[0]; const has = !!g && G.left >= 0; const sig = has ? `${g!.key}${Math.round(G.left / 10)}${G.turn?.name}${Math.round((G.turn?.dist ?? 0) / 10)}${Math.round(G.time / 20)}` : ''; if (sig === this.last) return; this.last = sig; show(this.way, has); if (!has) return; const T = G.turn; fill(this.way, h('div.gt', h('b', dist(G.left)), h('span', bi(g!.walk ? l(`${Math.max(1, Math.round(G.time / 60))} min a pie`, `${Math.max(1, Math.round(G.time / 60))} min on foot`) : l(`${Math.max(1, Math.round(G.time / 60))} min en auto`, `${Math.max(1, Math.round(G.time / 60))} min by car`)))), T ? h('p', bi(l(`En ${dist(T.dist)}, ${tr({ es: TURN[T.turn].es })}${T.name ? ' por ' + shortName(T.name) : ''}`, `In ${dist(T.dist)}, ${TURN[T.turn].en}${T.name ? ' on ' + shortName(T.name) : ''}`))) : h('p', bi(l('Ya casi llegas.', 'Almost there.'))), g!.key === 'way' ? h('button.x', { 'data-nav': '', onclick: () => { this.ui.map.setWaypoint(null); this.sel = null; this.follow = true; this.last = '?'; sfx(this.c, 'back'); } }, bi(l('Quitar', 'Clear'))) : null); }
  private draw(dt: number) {
    if ((this.poll -= dt) <= 0) { this.poll = .25; this.guide(); } const [W, H] = this.box; if (!W) return; const S = this.ui.hud_.s, v = this.v, t = this.t, k = 1 - Math.exp(-dt * 9); if (this.follow) { t.x = S.p[0]; t.z = S.p[2]; } v.x += (t.x - v.x) * k; v.z += (t.z - v.z) * k; v.ppm *= Math.exp(Math.log(t.ppm / v.ppm) * k); const cv = this.cv; cv.size(W, H); const g = cv.begin(), V: View = { x: v.x, z: v.z, ppm: v.ppm, rot: 0, w: W, h: H, ox: W / 2, oy: H / 2 }; g.fillStyle = this.phone.dark ? '#152c2f' : '#ece3cf'; g.fillRect(0, 0, W, H); this.ui.carto.draw(g, V, cv.k, this.phone.dark ? 'sea' : 'press'); const X = (x: number) => W / 2 + (x - v.x) * v.ppm, Y = (z: number) => H / 2 + (z - v.z) * v.ppm;
    const G = this.ui.gpsr.guides.find(q => q.route); if (G?.route) { const p = G.route.pts; g.lineJoin = g.lineCap = 'round'; for (const [w, c] of [[7, '#0b1d20'], [4, '#f2a900']] as const) { g.beginPath(); g.moveTo(X(S.p[0]), Y(S.p[2])); for (let i = Math.max(1, G.i + 1); i < p.length / 2; i++) g.lineTo(X(p[2 * i]), Y(p[2 * i + 1])); g.strokeStyle = c; g.lineWidth = w * unit; g.stroke(); } }
    this.hot = []; const put = (x: number, z: number, ic: string, col: string, kind: any, size: number, s?: Spot) => { const a = X(x), b = Y(z); if (a < -20 || b < -20 || a > W + 20 || b > H + 20) return; const q = sprite(ic, col, kind, size * unit, cv.k), w = q.width / cv.k; g.drawImage(q, a - w / 2, b - w / 2, w, w); if (s) this.hot.push({ s, x: a, y: b }); }; for (const q of [...this.hits].reverse()) put(q.x, q.z, q.ic, q === this.sel ? '#f2a900' : getVar('--sand'), q === this.sel ? 'story' : 'place', q === this.sel ? 23 : 18, q); for (const m of this.ui.blips.marks(S)) if (m.kind === 'story' || m.kind === 'unit') put(m.x, m.z, m.icon, m.color, m.kind, 21); const w = this.ui.map.waypoint; if (w) put(w[0], w[1], 'waypoint', getVar('--sand'), 'story', 24);
    const a = X(S.p[0]), b = Y(S.p[2]); g.save(); g.translate(a, b); g.rotate(Math.PI - S.yaw); g.beginPath(); g.moveTo(0, -13 * unit); g.lineTo(9 * unit, 9 * unit); g.lineTo(0, 4 * unit); g.lineTo(-9 * unit, 9 * unit); g.closePath(); g.lineWidth = 4 * unit; g.lineJoin = 'round'; g.strokeStyle = '#0b1d20'; g.stroke(); g.fillStyle = '#f2a900'; g.fill(); g.restore();
  }
}
// ------------------------------------------------------------------ messages
export class MessagesApp extends App {
  id = 'messages'; name = l('Mensajes', 'Messages'); icon = 'messages'; color: [string, string] = ['#ece2cc', '#0b1d20']; private sent: Record<string, number> = {};
  badge() { return this.G?.phone?.unread ?? 0; }
  private last(m: Msg | undefined): Txt { if (!m) return ''; const pre = m.from === 'me' ? l('Tú: ', 'You: ') : null; return pre ? l(pre.es + m.text.es, pre.en! + m.text.en) : m.text; }
  home(): Page {
    const p = this.page(this.name), P = () => this.G?.phone; let sig = '-'; const draw = () => { const T: Thread[] = P()?.threads ?? [], now = this.G?.clock?.minutes ?? 0, s = T.map(t => t.id + t.msgs.length + '.' + t.unread).join() + Math.floor(now / 30); if (s === sig) return; sig = s; const keep = this.ui.layers.focused?.dataset.key; clear(p.body); if (!T.length) { p.body.append(note(l('Nadie te ha escrito todavía. Disfrútalo: no va a durar.', 'Nobody has written yet. Enjoy it: it won’t last.'), 'messages')); return; } for (const t of T) { const m = t.msgs[t.msgs.length - 1]; p.body.append(item({ pic: face(t.id, t.seed), t: t.name, s: this.last(m), r: [h('time', bi(m ? ago(m.t, now) : '')), t.unread ? h('i.un', String(t.unread)) : null] as Kid, run: () => this.push(this.thread(t.id)), cl: 'th' + (t.unread ? '.new' : ''), key: t.id })); } if (this.top === p) this.phone.refocus(keep ? p.body.querySelector<HTMLElement>(`[data-key="${keep}"]`) : null); };
    draw(); p.draw = () => { sig = ''; draw(); }; p.tick = draw; p.every = .4; return p;
  }
  deep(id: string) { return (this.G?.phone?.threads ?? []).some((t: Thread) => t.id === id) ? this.thread(id) : null; }
  thread(id: string): Page {
    const G = this.G, find = (): Thread => G.phone.threads.find((t: Thread) => t.id === id), t0 = find(), can = (G.phone.contacts as Contact[]).some(c => c.id === id); const p = this.page(t0.name), log = h('div.chat'), rep = h('div.reps'); p.el.classList.add('talk'); p.head.classList.add('who'); p.head.insertBefore(h('span.fc', face(id, t0.seed)), p.head.children[1]); if (can) p.head.append(h('button.ca', { 'data-nav': '', onclick: () => void this.phone.dial(id) }, icon('call'))); p.body.append(log); p.el.append(rep); let sig = '';
    const draw = () => { const t = find(); if (!t) return; if (t.unread) { if (sig) sfx(this.c, 'receive'); G.phone.read(id); } const wait = !!this.sent[id] && performance.now() - this.sent[id] < 7000 && t.msgs[t.msgs.length - 1]?.from === 'me'; const s = t.msgs.length + '/' + t.replies.map(r => r.id).join() + wait; if (s === sig) return; const first = !sig; sig = s; clear(log); let day = -1, who = '', tm = -1e9; t.msgs.forEach((m, i) => { const d = Math.floor(m.t / 1440); if (d !== day) { day = d; const e: any = this.c.env, today = Math.floor(G.clock.minutes / 1440); log.append(h('div.dy', bi(d === today ? l('Hoy', 'Today') : d === today - 1 ? l('Ayer', 'Yesterday') : dateOf((e.day ?? 1) - (today - d), e.year)))); who = ''; } const me = m.from === 'me', n = t.msgs[i + 1], tail = !n || n.from !== m.from || n.t - m.t > 20; if (m.t - tm > 25) who = ''; tm = m.t; const b = h('div.bb' + (me ? '.me' : '') + (m.from !== who ? '.st' : ''), m.pic ? this.pic(m.pic) : null, bi(m.text)); who = m.from; log.append(b); if (tail) log.append(h('time' + (me ? '.me' : ''), G.clock ? hm(m.t) : '')); }); if (wait) log.append(h('div.bb.st.tp', h('i'), h('i'), h('i')));
      clear(rep); show(rep, t.replies.length > 0); for (const r of t.replies) rep.append(h('button.rpy', { 'data-nav': '', onclick: () => { this.sent[id] = performance.now(); sfx(this.c, 'send'); G.phone.reply(id, r.id); draw(); } }, bi(r.text), icon('send'))); requestAnimationFrame(() => { p.body.scrollTo({ top: 1e6, behavior: first ? 'auto' : 'smooth' }); }); this.phone.refocus(rep.firstElementChild as HTMLElement); };
    p.tick = draw; p.every = .25; p.draw = () => { sig = ''; draw(); }; draw(); return p;
  }
  /** picture inside a message: a photo of the gallery or a drawn one */
  private pic(id: string): HTMLElement { const e = h('div.im', picture(id, toneFor(id), 1.5)); void this.phone.photos.url(id).then(u => { if (u) fill(e, h('img', { src: u })); }); return e; }
}
const hm = (t: number) => { const m = ((t % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`; };
// ------------------------------------------------------------------ contacts
export class ContactsApp extends App {
  id = 'contacts'; name = l('Contactos', 'Contacts'); icon = 'contacts'; color: [string, string] = ['#6fb7bd', '#0b1d20'];
  private all(): Contact[] { return this.G?.phone?.contacts ?? []; }
  home(): Page {
    const p = this.page(this.name); let sig = ''; const draw = () => { const C = this.all(), s = C.map(c => c.id).join(); if (s === sig) return; sig = s; clear(p.body); if (!C.length) { p.body.append(note(l('La agenda está vacía.', 'The address book is empty.'), 'contacts')); return; } for (const c of C) p.body.append(item({ pic: face(c.id, c.seed), t: c.name, s: c.role, run: () => this.push(this.card(c.id)), key: c.id, cl: 'th' })); }; draw(); p.tick = draw; p.every = 1; p.draw = draw; return p;
  }
  deep(id: string) { return this.all().some(c => c.id === id) ? this.card(id) : null; }
  card(id: string): Page { const c = this.all().find(x => x.id === id)!, G = this.G, p = this.page(c.name); p.el.classList.add('ctc'); const th = (G.phone.threads as Thread[]).find(t => t.id === id); p.head.classList.add('bare'); p.body.append(h('div.big', face(id, c.seed)), h('h3', c.name), h('p.ro', bi(c.role)), h('div.two', btn(l('Llamar', 'Call'), () => void this.phone.dial(id), 'go', 'call'), th ? btn(l('Mensaje', 'Message'), () => this.phone.launch('messages', id), '', 'messages') : null)); const m = th?.msgs[th.msgs.length - 1]; if (m) p.body.append(h('h4', bi(l('Lo último que hablaron', 'Last thing you wrote'))), h('blockquote', bi(m.text), h('time', bi(ago(m.t, G.clock?.minutes ?? m.t))))); return p; }
}
export { mmss, setL, text, path };
