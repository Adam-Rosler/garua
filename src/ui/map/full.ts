/** Full-screen map: a sea chart and city guide in one. Pan, zoom, search, filters that double as the legend, places and buildings, routes on foot and by car. */
import { leadName } from '../../player/identity';
import { hoursAt } from '../../collection/site';
import type { Ctx } from '../../core/types';
import type { MapApi } from '../api';
import type { HudState } from '../state';
import type { Layer, Layers } from '../core/layers';
import { uiGlyph } from '../core/binds';
import { Canvas, anim, clear, cls, css, fill, h, s, setL, text } from '../core/dom';
import { drawIcon, icon } from '../core/icons';
import { dist, getLang, hhmm, l, num, onLang, soles, tr, type L, type Txt } from '../core/lang';
import { sfx } from '../core/sound';
import { unit } from '../core/scale';
import { exact } from '../core/type';
import { getVar } from '../hud/top';
import { GROUPS, SIGHTS, catOf, groupTint, useName } from '../content/cats';
import { chip, markColor, sprite, type Blips } from './blips';
import { shortName, weight, type BldInfo, type Carto, type Hit, type Near, type Poi, type Route } from './data';
import { storey } from './floor';
import type { Gps } from './gps';
import { addressLayer } from '../../core/addressLayer';
import { doorControl, drawDoors, type AddressHit } from './doorOverlay';
import { ACT_FILTERS, actGroup, formatHours, isOpenNow, listActivities, type ActFilter } from '../../game/vicio/catalog';
import '../css/map.css';
type DotType = 'blip' | 'poi' | 'mission' | 'play' | 'home' | 'car' | 'person';
interface Dot { type: DotType; x: number; z: number; icon: string; color: string; kind: 'story' | 'place' | 'unit' | 'person'; name: Txt; w: number; ref: any; seen?: boolean }
interface Sel { x: number; z: number; title: Txt; kind: Txt; lines: Txt[]; dot?: Dot; ring?: number[]; hit?: Hit; shops?: BldInfo['shops']; busy?: boolean; reward?: string }
const QUICK: { es: string; en: string; icon: string; cats: string[]; play?: boolean }[] = [
  { es: 'Juegos', en: 'Games', icon: 'games', cats: [], play: true }, { es: 'Farmacia', en: 'Pharmacy', icon: 'pharmacy', cats: ['pharmacy'] }, { es: 'Cajero', en: 'Cash', icon: 'atm', cats: ['atm', 'bank'] }, { es: 'Grifo', en: 'Petrol', icon: 'fuel', cats: ['fuel'] },
  { es: 'Taller', en: 'Workshop', icon: 'garage', cats: ['garage', 'carrepair', 'tyres'] }, { es: 'Comida', en: 'Food', icon: 'food', cats: ['criollo', 'chifa', 'pollo', 'ceviche', 'sandwich', 'burger', 'regional', 'restaurant', 'grill', 'nikkei'] }, { es: 'Café', en: 'Coffee', icon: 'cafe', cats: ['cafe', 'bakery', 'juice'] }, { es: 'Emergencia', en: 'Emergency', icon: 'hospital', cats: ['hospital', 'clinic', 'police', 'fire'] },
];
const GRID = 500, MINZ = .17, MAXZ = 9;
export class MapScreen implements MapApi {
  el = h('div.scr.map', { hidden: true }); isOpen = false; discovered = new Set<string>(); seenAll = 0;
  private cv = new Canvas('sheet'); /** moving things above the sheet; the sheet itself is only redrawn when the view changes */ private ov = new Canvas('over'); private rev = 0; private sig = ''; private show: { d: Dot; x: number; y: number; s: number }[] = []; private layer: Layer; private v = { x: 0, z: 0, ppm: .8 }; private t = { x: 0, z: 0, ppm: .8 }; private anchor: { sx: number; sy: number; x: number; z: number } | null = null; private vel = { x: 0, z: 0 }; private on: Record<string, boolean> = Object.fromEntries(GROUPS.map(q => [q.id, q.on]));
  private dots: Dot[] = []; /** where jobs start: the mark of the game itself is not drawn twice */ private starts: [number, number][] = []; private hits: { d: Dot; x: number; y: number; r: number }[] = []; private hover: Dot | null = null; private sel: Sel | null = null; private res: ((p: [number, number] | null) => void) | null = null; private pick = false; private pane: 'map' | 'side' = 'map'; private held = new Set<string>(); private mouse = { x: -1, y: -1, in: false }; private T = 0; private preview: { car: Route | null; walk: Route | null } = { car: null, walk: null }; private seq = 0; private wcache = new Map<string, number>(); private pin = 0; private dragging = false; private prevDots = 0;
  private doorHits: AddressHit[] = [];
  // side
  private side = h('div.mside'); private input = h('input', { type: 'text', spellcheck: false, autocomplete: 'off', maxLength: 48 }) as HTMLInputElement; private list = h('div.mres.scroll'); private legend = h('div.mleg'); private quick = h('div.mquick'); private actBar = h('div.macts'); private actFilter: ActFilter = 'all'; private tally = h('div.mtally'); private info = h('div.minfo'); private foot = h('div.hints.mfoot'); private ref = h('div.mref'); private title = h('div.mpick'); private dev = ''; private results: Hit[] = []; private seenEl = h('b'); private bar = h('u');
  constructor(private c: Ctx, private layers: Layers, private map: Carto, private blips: Blips, private gps: Gps, private st: HudState) {
    this.el.append(this.cv.el, this.ov.el, this.side, this.info, this.foot, this.ref, this.title); const sb = h('div.msearch', icon('search'), this.input, h('button.x', { onclick: () => { this.input.value = ''; this.search(); this.input.focus(); }, tabIndex: -1 }, icon('close'))); const trips = h('button.mtrips', { 'data-nav':'', onclick: () => {
      if (this.going || this.pick) return;
      // The map stays paused in this tab, including any active unsaved mission.
      window.open('/?trip=routes&lang='+getLang(), '_blank', 'noopener,noreferrer');
    } },h('span',l('Rutas del Perú','Peru road trips')),h('b','13 ↗'));
    let version = addressLayer.revision;
    const doors = doorControl(() => getLang() === 'es', () => {
      this.rev++; this.lidT = 0;
      if (version === addressLayer.revision) return;
      version = addressLayer.revision;
      this.doorHits = [];
      if (!this.isOpen || this.going) return;
      if (this.sel?.hit?.kind === 'address' || this.sel?.ring || this.sel?.busy) {
        this.seq++; this.sel = null; this.drawInfo();
      }
      if (this.input.value.trim()) this.search();
    });
    this.side.append(sb, doors.el, this.quick, this.actBar, this.list, this.legend, trips, this.tally);
    for (const f of ACT_FILTERS) {
      const b = h('button', { 'data-nav': '', onclick: () => { this.actFilter = f.id; this.on.play = true; [...this.actBar.children].forEach((e, i) => cls(e, 'on', ACT_FILTERS[i].id === this.actFilter)); this.collect(); sfx(c, 'tab'); } }, icon(f.icon), h('span', { es: f.es, en: f.en }));
      cls(b, 'on', f.id === this.actFilter);
      this.actBar.append(b);
    }
    this.tally.append(h('span', { es: 'Lugares visitados', en: 'Places visited' }), this.seenEl, h('i', this.bar)); for (const q of QUICK) this.quick.append(h('button', { 'data-nav': '', onclick: () => this.nearest(q) }, icon(q.icon), h('span', { es: q.es, en: q.en })));
    for (const q of GROUPS) { const b = h('button', { 'data-nav': '', style: { '--tint': q.tint.startsWith('--') ? `var(${q.tint})` : q.tint }, onclick: () => { this.on[q.id] = !this.on[q.id]; cls(b, 'no', !this.on[q.id]); this.collect(); sfx(c, this.on[q.id] ? 'on' : 'off'); } }, h('i.sg', icon(q.icon)), h('span', { es: q.es, en: q.en }), h('i.ck', icon('check'))); cls(b, 'no', !q.on); this.legend.append(b); }
    this.input.addEventListener('input', () => this.search()); this.input.addEventListener('focus', () => this.setPane('side')); this.input.addEventListener('enter', () => { if (this.results.length) this.goto(this.results[0]); });
    const self = this; this.layer = { id: 'map', el: this.el, pauses: true, nav: false, wrap: false, scroll: () => this.list, back: () => this.back(), tab: d => this.zoom(d > 0 ? 1.6 : 1 / 1.6), key: e => this.key(e), pad: b => this.pad(b), stick: (x, y, dt, rx, ry, lt, rt) => { if (this.going) return; const k = 900 * unit * dt / this.v.ppm; if (this.pane === 'map' && (x || y)) { this.anchor = null; this.t.x += x * Math.abs(x) * k; this.t.z += y * Math.abs(y) * k; this.mouse.in = false; } const z = rt - lt; if (Math.abs(z) > .08) this.zoom(Math.exp(z * dt * 2.4)); void rx; void ry; } }; void self;
    const cv = this.cv.el; let down: { x: number; y: number; id: number; b: number } | null = null, last = [0, 0, 0]; cv.addEventListener('pointerdown', e => { if (down || this.going || !e.isPrimary || (e.button !== 0 && e.button !== 2)) return; down = { x: e.clientX, y: e.clientY, id: e.pointerId, b: e.button }; last = [e.clientX, e.clientY, performance.now()]; cv.setPointerCapture(e.pointerId); this.vel.x = this.vel.z = 0; this.setPane('map'); this.input.blur(); });
    cv.addEventListener('pointermove', e => { this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.in = true; if (!down || down.id !== e.pointerId || down.b === 2) return; if (!this.dragging && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) this.dragging = true; if (this.dragging) { const dx = (e.clientX - last[0]) / this.v.ppm, dz = (e.clientY - last[1]) / this.v.ppm, n = performance.now(), dt = Math.max(.004, (n - last[2]) / 1000); this.t.x = this.v.x -= dx; this.t.z = this.v.z -= dz; this.anchor = null; this.vel.x += (-dx / dt - this.vel.x) * .3; this.vel.z += (-dz / dt - this.vel.z) * .3; } last = [e.clientX, e.clientY, performance.now()]; });
    const resetPointer = () => { this.dragging = false; down = null; };
    cv.addEventListener('pointercancel', resetPointer);
    cv.addEventListener('lostpointercapture', resetPointer);
    cv.addEventListener('pointerup', e => {
      if (!down || down.id !== e.pointerId) return;
      const click = !this.dragging && Math.hypot(e.clientX - down.x, e.clientY - down.y) <= 5;
      const b = down.b;
      resetPointer();
      if (!this.isOpen || this.going) return;
      if (!click) { if (performance.now() - last[2] > 60) this.vel.x = this.vel.z = 0; return; }
      if (b === 2) { this.mark(this.world(e.clientX, e.clientY)); return; }
      // Capture the point under the cursor before the map eases toward a
      // marker. Selection also snaps to the icon the user actually hit.
      this.select(e.clientX, e.clientY);
      if (this.pick) this.go();
      else if (!e.shiftKey && (this.c.game as any)?.travel) this.go();
    });
    cv.addEventListener('pointerleave', () => { this.mouse.in = false; });
    cv.addEventListener('wheel', e => {
      if (!this.going) this.zoom(Math.exp(-Math.sign(e.deltaY) * Math.min(1.2, Math.abs(e.deltaY) / 100) * .32), e.clientX, e.clientY);
      e.stopPropagation();
    }, { passive: true });
    addEventListener('keyup', e => this.held.delete(e.code)); addEventListener('blur', () => this.held.clear()); onLang(() => { doors.refresh(); if (this.isOpen) { this.search(); this.drawInfo(); this.hints(true); this.wcache.clear(); } }); map.onReady(() => { this.seenAll = map.sights.length; });
  }
  // ------------------------------------------------------------ public
  get waypoint() { return this.gps.way; } setWaypoint(p: [number, number] | null) { this.gps.setWay(p); this.pin = 1; }
  /** adds a place to the visited ones; news, card and event `discover` come from live.ts */ onFound: (id: string) => void = () => { }; discover(id: string): boolean { if (this.discovered.has(id)) return false; this.discovered.add(id); this.onFound(id); return true; }
  nameAt(x: number, z: number) { return { street: this.c.world?.streets?.nameAt(x, z) ?? '', zone: this.map.zoneAt(x, z)?.name ?? '' }; }
  open(o: { focus?: [number, number]; pick?: boolean; filter?: string } = {}): Promise<[number, number] | null> {
    if (this.isOpen) return Promise.resolve(null); this.isOpen = true; this.no = null; this.openT = performance.now(); this.pick = !!o.pick; (this.side.querySelector('.mtrips') as HTMLElement).hidden = this.pick; const p = this.st.p, f = o.focus ?? [p[0], p[2]]; this.v = { x: f[0], z: f[1], ppm: 1.5 }; this.t = { x: f[0], z: f[1], ppm: o.focus ? 1.6 : .82 }; this.anchor = null; this.vel.x = this.vel.z = 0; this.sel = null; this.drawInfo(); this.input.value = ''; this.pane = 'map'; this.layer.nav = false; this.mouse.in = false; this.collect(); this.search(); this.hints(true); css(this.title, 'display', this.pick ? 'block' : 'none'); setL(this.title, l('Elige un punto', 'Choose a point')); this.el.hidden = false; this.layers.push(this.layer); sfx(this.c, 'map'); void anim(this.el, [{ opacity: 0 }, { opacity: 1 }], .2, { easing: 'linear' }); void anim(this.side, [{ transform: 'translateX(-5rem)', opacity: 0 }, { transform: 'none', opacity: 1 }], .45); if (o.filter) { const q = QUICK.find(x => x.cats.includes(o.filter!)); if (q) this.nearest(q); } if (o.focus && !this.pick) { const pt = o.focus; setTimeout(() => { if (this.isOpen) void this.inspect(pt[0], pt[1]); }, 60); }
    void this.map.warmAddresses().then(() => {
      if (this.isOpen && /\d/.test(this.input.value)) this.search();
    });
    return new Promise(r => { this.res = r; });
  }
  /** nothing of the city shows through */ get solid() { return this.isOpen && performance.now() - this.openT > 260; } private openT = 0;
  close(v: [number, number] | null = null) { if (!this.isOpen) return; this.isOpen = false; this.held.clear();
    ++this.seq;
    if (this.going) this.stopTravel();
     this.layers.remove(this.layer); sfx(this.c, 'mapClose'); void anim(this.el, [{ opacity: 1 }, { opacity: 0 }], .16, { easing: 'linear' }).then(() => { if (!this.isOpen) { this.el.hidden = true; this.map.trim(26); } }); const r = this.res; this.res = null; r?.(v); }
  private back() { if (this.going) { this.stopTravel(); return; } if (this.pane === 'side') { this.setPane('map'); return; } if (this.sel) { this.sel = null; this.drawInfo(); sfx(this.c, 'back'); return; } this.close(); }
  private setPane(p: 'map' | 'side') { if (this.pane === p) return; this.pane = p; this.layer.nav = p === 'side'; if (p === 'map') { this.layers.focus(null); this.input.blur(); } else this.layers.auto(); this.hints(true); }
  // ------------------------------------------------------------ input
  private key(e: KeyboardEvent): boolean {
    const typing = document.activeElement === this.input; if (typing) return false; const c = e.code;
    const mapKey = this.c.input.mapCode(c) === 'KeyM';
    if (this.going) {
      if (!e.repeat && (mapKey || c === 'Escape')) this.close();
      return true;
    }
    if (mapKey || (c === 'Escape' && this.pane === 'map' && !this.sel)) { if (!e.repeat) this.close(); return true; } if (c === 'Tab') { this.setPane(this.pane === 'map' ? 'side' : 'map'); return true; } if (c === 'KeyF' || c === 'Slash') { this.setPane('side'); this.input.focus(); this.input.select(); return true; }
    if (this.pane === 'side') return false; if (/^(Arrow|Key[WASD]$)/.test(c)) { this.held.add(c); this.mouse.in = false; return true; } if (c === 'KeyE' || c === 'Equal' || c === 'NumpadAdd') { this.zoom(1.5); return true; } if (c === 'KeyQ' || c === 'Minus' || c === 'NumpadSubtract') { this.zoom(1 / 1.5); return true; } if (c === 'KeyC' || c === 'Home') { this.t.x = this.st.p[0]; this.t.z = this.st.p[2]; this.anchor = null; return true; }
    if ((c === 'Enter' || c === 'Space') && !e.repeat) { const m = this.cursor(); if (this.sel && Math.hypot(this.sel.x - this.v.x, this.sel.z - this.v.z) * this.v.ppm < 40 && !this.mouse.in) this.go(); else this.select(m[0], m[1]); return true; } if (c === 'KeyX' && !e.repeat) { const m = this.cursor(); this.mark(this.world(m[0], m[1])); return true; } return false;
  }
  private pad(b: number): boolean { if (this.going) { if (b === 1 || b === 8) this.close(); return true; } if (b === 3) { this.setPane(this.pane === 'map' ? 'side' : 'map'); return true; } if (this.pane === 'side') return false; if (b === 0) { const m = this.cursor(); if (this.sel && Math.hypot(this.sel.x - this.v.x, this.sel.z - this.v.z) * this.v.ppm < 40) this.go(); else this.select(m[0], m[1]); return true; } if (b === 2) { const m = this.cursor(); this.mark(this.world(m[0], m[1])); return true; } if (b === 11 || b === 10) { this.t.x = this.st.p[0]; this.t.z = this.st.p[2]; this.anchor = null; return true; } if (b === 8) { this.close(); return true; } return false; }
  private cursor(): [number, number] { return this.mouse.in ? [this.mouse.x, this.mouse.y] : [innerWidth / 2, innerHeight / 2]; }
  private world(x: number, y: number): [number, number] { return [this.v.x + (x - innerWidth / 2) / this.v.ppm, this.v.z + (y - innerHeight / 2) / this.v.ppm]; }
  private zoom(k: number, sx = innerWidth / 2, sy = innerHeight / 2) { const n = Math.max(MINZ * unit, Math.min(MAXZ, this.t.ppm * k)); const w = this.world(sx, sy); this.anchor = { sx, sy, x: w[0], z: w[1] }; this.t.ppm = n; this.vel.x = this.vel.z = 0; }
  // ------------------------------------------------------------ places
  private fixed: { g: string; sight: boolean; d: Dot }[] = []; private fixedOf: any = null; private fixedN = 0;
  private collect() {
    const o: Dot[] = [], on = this.on, G: any = this.c.game; this.starts.length = 0;
    for (const m of G?.missions ?? []) if (m.state === 'available' && m.pos) { this.starts.push([m.pos[0], m.pos[2]]); if (on.story) o.push({ type: 'mission', x: m.pos[0], z: m.pos[2], icon: 'mission', color: markColor(m.who === 'teo' ? 'teo' : 'mission'), kind: 'story', name: m.title, w: 12, ref: m }); }
    if (on.play) for (const a of G?.activities ?? []) {
      if (!a.unlocked || !a.pos) continue;
      if (this.actFilter !== 'all' && actGroup(a.id, a.kind) !== this.actFilter) continue;
      const def = G?.acts?.def?.(a.id);
      const spots = def ? G.acts.places(def) : [];
      if (spots.length > 1) {
        for (const s of spots) o.push({ type: 'play', x: s.pos[0], z: s.pos[2], icon: a.icon || a.kind, color: '#ffd27a', kind: 'place', name: a.title, w: 9.200, ref: a });
      } else {
        o.push({ type: 'play', x: a.pos[0], z: a.pos[2], icon: a.icon || a.kind, color: '#ffd27a', kind: 'place', name: a.title, w: 9.200, ref: a });
      }
    }
    if (on.mine) { for (const p of G?.properties ?? []) o.push({ type: 'home', x: p.pos[0], z: p.pos[2], icon: p.kind === 'garage' ? 'garage' : p.kind === 'business' ? 'shop' : 'home', color: p.owned ? getVar('--hoja') : 'rgba(236,226,204,.75)', kind: 'place', name: p.name, w: p.owned ? 9 : 5, ref: p }); for (const v of G?.vehicles ?? []) if (v.where === 'street' || v.where === 'garage') o.push({ type: 'car', x: v.pos[0], z: v.pos[2], icon: /moto|scooter/.test(v.spec) ? 'moto' : 'car', color: getVar('--hoja'), kind: 'place', name: v.name, w: 7.500, ref: v }); }
    o.sort((a, b) => b.w - a.w); if (this.fixedOf !== this.map.pois || this.fixedN !== this.map.pois.length) { this.fixedOf = this.map.pois; this.fixedN = this.map.pois.length; this.fixed = this.map.pois.filter(p => p.name).map(p => { const q = catOf(p.cat); return { g: q[1], sight: SIGHTS.has(p.cat) || !!p.lm, d: { type: 'poi', x: p.x, z: p.z, icon: q[0], color: groupTint[q[1]], kind: 'place', name: p.name, w: weight(p), ref: p } as Dot }; }).sort((a, b) => b.d.w - a.d.w); }
    // two sorted lists become one: the few things that change and the thousands that do not
    const all: Dot[] = []; let k = 0; for (const f of this.fixed) { if (!on[f.g]) continue; while (k < o.length && o[k].w >= f.d.w) all.push(o[k++]); if (f.sight) f.d.seen = this.discovered.has(f.d.ref.id); all.push(f.d); } while (k < o.length) all.push(o[k++]); this.dots = all; this.rev++; const n = this.discovered.size, m = this.map.sights.length; text(this.seenEl, getLang() === 'en' ? `${n} of ${m}` : `${n} de ${m}`); css(this.bar, 'transform', `scaleX(${m ? n / m : 0})`);
  }
  private live(): Dot[] { const o: Dot[] = []; for (const m of this.blips.marks(this.st)) if (m.icon !== 'mission' || !this.starts.some(q => Math.hypot(q[0] - m.x, q[1] - m.z) < 8)) o.push({ type: 'blip', x: m.x, z: m.z, icon: m.icon, color: m.color, kind: m.kind, name: m.label, w: 10 + m.prio, ref: m.ref }); const P: any = this.c.player, other = this.st.who === 'maca' ? 'teo' : 'maca', q = P?.leads?.[other]; if (q?.pos && this.c.game?.flags?.teo !== false) o.push({ type: 'person', x: q.pos[0], z: q.pos[2], icon: other, color: markColor(other), kind: 'story', name: leadName(this.c, other), w: 9, ref: q }); return o; }
  private search() { const q = this.input.value.trim(); cls(this.side, 'find', !!q); if (!q) { this.results = []; clear(this.list); return; } const p = this.st.p; this.results = this.map.search(q, [p[0], p[2]], 30); this.rows(this.results, q); }
  private nearest(q: (typeof QUICK)[number]) {
    sfx(this.c, 'tab');
    if (q.play) {
      const G: any = this.c.game;
      const list = G?.acts ? listActivities(G, this.actFilter) : [];
      this.results = list.map(a => ({ kind: 'poi', name: tr(a.title), sub: a.best ? tr(a.best) : tr(a.openNow ? l('Disponible ahora', 'Open now') : l(`Abre ${G.clock.hhmm(a.hours![0])}`, `Opens ${G.clock.hhmm(a.hours![0])}`)), x: a.pos[0], z: a.pos[2], cat: a.icon || a.kind, id: 'act:' + a.id }));
      this.input.value = ''; cls(this.side, 'find', true); this.rows(this.results, tr(l(q.es, q.en))); this.layers.auto();
      return;
    }
    const p = this.st.p, seen = new Set<string>(); const r = this.map.around(p[0], p[2], 2500, x => q.cats.includes(x.cat) && !!x.name && !seen.has(x.name) && !!seen.add(x.name), 12); this.results = r.map(x => ({ kind: 'poi', name: x.name, sub: this.map.zoneAt(x.x, x.z)?.name ?? '', x: x.x, z: x.z, cat: x.cat, id: x.id })); this.input.value = ''; cls(this.side, 'find', true); this.rows(this.results, tr(l(q.es, q.en))); this.layers.auto();
  }
  private rows(r: Hit[], q: string) { const p = this.st.p; clear(this.list); if (!r.length) { this.list.append(h('p.none', { es: `Nada con “${q}”. Prueba con otra calle o un negocio.`, en: `Nothing for “${q}”. Try another street or a business.` })); return; } for (const x of r) { const isAct = String(x.id ?? '').startsWith('act:'); const c = catOf(x.cat), sub = isAct ? l('Actividad', 'Activity') : x.kind === 'address' ? l('Dirección', 'Address') : x.kind === 'street' ? l('Calle', 'Street') : x.kind === 'zone' ? l('Barrio', 'Neighbourhood') : l(c[2], c[3]); this.list.append(h('button', { 'data-nav': '', onclick: () => this.goto(x) }, icon(isAct ? x.cat : x.kind === 'street' ? 'route' : x.kind === 'zone' ? 'layers' : c[0]), h('span', h('b', x.name), h('small', sub, x.sub && x.sub !== x.name ? `, ${x.sub}` : null)), h('em', dist(Math.hypot(x.x - p[0], x.z - p[2]))))); } this.list.scrollTop = 0; if (this.pane === 'side') this.layers.focus(this.list.firstElementChild as HTMLElement, false, true); }
  private goto(x: Hit) {
    if (this.going) return; this.no = null; this.t.x = x.x; this.t.z = x.z; this.anchor = null; this.t.ppm = x.kind === 'zone' ? 1.1 : Math.max(this.t.ppm, x.kind === 'street' ? 2 : x.kind === 'address' && addressLayer.active ? 6 : 3); this.setPane('map'); sfx(this.c, 'ok');
    if (String(x.id ?? '').startsWith('act:')) {
      const aid = String(x.id).slice(4), playDot = this.dots.find(d => d.type === 'play' && d.ref?.id === aid);
      if (playDot) { this.choose(playDot); return; }
    }
    const poi = x.kind === 'poi' ? this.map.pois.find(p => p.id === x.id && p.name === x.name) : null; if (poi) this.choose(this.poiDot(poi)); else { this.sel = { x: x.x, z: x.z, title: x.name, kind: x.kind === 'address' ? l('Dirección', 'Address') : x.kind === 'street' ? l('Calle', 'Street') : x.kind === 'zone' ? l('Barrio', 'Neighbourhood') : l('Lugar', 'Place'), lines: x.sub ? [x.sub] : [], hit: x }; this.routes(); this.drawInfo(); }
  }
  private poiDot(p: Poi): Dot { const q = catOf(p.cat); return { type: 'poi', x: p.x, z: p.z, icon: q[0], color: groupTint[q[1]], kind: 'place', name: p.name, w: weight(p), ref: p }; }
  private select(x: number, y: number) { if (this.going) return; this.no = null; let b: Dot | null = null, bd = 1e9; for (const q of this.hits) { const d = Math.hypot(q.x - x, q.y - y); if (d < q.r + 7 * unit && d < bd) { bd = d; b = q.d; } } if (!b) {
      const a = this.doorHits.find(p => x >= p.left && x <= p.right && y >= p.top && y <= p.bottom);
      if (a) {
        this.goto({ kind: 'address', name: a.name, sub: this.map.zoneAt(a.x, a.z)?.name ?? '',
          x: a.x, z: a.z, cat: 'house', id: 'addr-' + a.x + '-' + a.z });
        return;
      }
    }
    sfx(this.c, 'ok');
    if (b) this.choose(b);
    else { const w = this.world(x, y); void this.inspect(w[0], w[1]); }
  }
  /** a mark was picked */
  private choose(d: Dot) {
    const r = d.ref, S: Sel = { x: d.x, z: d.z, title: d.name, kind: '', lines: [], dot: d }; if (d.type === 'mission') { S.kind = l('Historia', 'Story'); S.lines = [r.brief, r.when ?? '']; S.reward = r.reward ? soles(r.reward) : ''; } else if (d.type === 'play') { const G: any = this.c.game, def = G?.acts?.def?.(r.id), hrs = def?.hours ? formatHours(G, def.hours) : undefined, openNow = def ? isOpenNow(G, def.hours) : true; S.kind = l('Actividad', 'Activity'); S.lines = [r.desc, r.best ? { es: `Mejor marca: ${r.best.es}`, en: `Best so far: ${r.best.en}` } : l('Sin récord aún', 'No record yet'), hrs ? (openNow ? { es: `Abierto ahora (${hrs.es})`, en: `Open now (${hrs.en})` } : { es: `Horario: ${hrs.es}`, en: `Hours: ${hrs.en}` }) : '']; } else if (d.type === 'home') { S.kind = r.owned ? l('Es tuyo', 'Yours') : l('En venta', 'For sale'); S.lines = [r.desc, r.benefits]; S.reward = r.owned ? '' : soles(r.price); } else if (d.type === 'car') { S.kind = l('Tu vehículo', 'Your vehicle'); S.lines = [`${tr(l('Placa', 'Plate'))} ${r.plate}`]; }
    else if (d.type === 'poi') { const q = catOf(r.cat); S.kind = l(q[2], q[3]); } else if (d.type === 'person') S.kind = l('Aquí está ahora', 'Is here right now'); else if (d.type === 'blip') { S.kind = d.icon === 'waypoint' ? l('Tu destino', 'Your destination') : d.icon === 'police' ? l('Policía', 'Police') : l('Marca', 'Mark'); if (!tr(d.name)) S.title = S.kind; } this.sel = S; this.routes(); this.drawInfo(); const q = ++this.seq; void this.map.near(d.x, d.z).then(n => { if (q !== this.seq || this.sel !== S || !n) return; this.address(S, n, d.type === 'poi' ? (r as Poi).name : ''); this.drawInfo(); });
  }
  private address(S: Sel, n: Near, shop = '') { const z = this.map.zoneAt(S.x, S.z)?.name ?? '', r = n.bld?.rec; const st = r?.street ? `${r.street}${r.num ? ' ' + r.num : ''}` : n.street; if (st || z) S.lines.push([st, z].filter(Boolean).join(', ')); if (shop && r?.shops) { const s = r.shops.find(q => q.name === shop); if (s) S.lines.push(hours(hoursAt(s,(this.c.game as any)?.clock?.weekday ?? 0), s.closed, this.st.tod, (this.c.game as any)?.clock?.weekday)); if (s && s.floor > 0) S.lines.push(l(`Piso ${s.floor + 1}`, `Floor ${s.floor + 1}`)); } }
  /** any point: house, park, street or sea */
  private async inspect(x: number, z: number) {
    const q = ++this.seq, S: Sel = { x, z, title: l('Un momento', 'One moment'), kind: '', lines: [], busy: true }; this.sel = S; this.preview = { car: null, walk: null }; this.drawInfo(); const n = await this.map.near(x, z); if (q !== this.seq || this.sel !== S) return; S.busy = false; const zone = this.map.zoneAt(x, z)?.name ?? '';
    if (n?.sea) { S.title = l('Océano Pacífico', 'Pacific Ocean'); S.kind = l('Mar abierto', 'Open water'); const d = this.map.soundings.reduce((b, s) => { const e = Math.hypot(s[0] - x, s[1] - z); return e < b[0] ? [e, s[2]] : b; }, [1e9, 0]); if (d[1]) S.lines = [l(`Unos ${num(d[1])} m de fondo`, `About ${num(d[1])} m deep`)]; }
    else if (n?.bld) { const r: any = n.bld.rec, u = r ? useName(r.use) : ['Edificio', 'Building'], fl = r?.fl ?? Math.max(1, Math.round(n.bld.h / 2.9)); S.ring = n.bld.ring; S.kind = l(u[0], u[1]); S.title = r?.name || (r?.street ? `${r.street}${r.num ? ' ' + r.num : ''}` : n.street || S.kind); if (tr(S.title) === tr(S.kind)) S.kind = l('Edificio', 'Building'); S.lines = [r?.name && r.street ? `${r.street}${r.num ? ' ' + r.num : ''}, ${zone}` : zone, l(`${fl} ${fl === 1 ? 'piso' : 'pisos'}, ${num(n.bld.h, n.bld.h < 10 ? 1 : 0)} m de alto`, `${fl} ${fl === 1 ? 'floor' : 'floors'}, ${num(n.bld.h, n.bld.h < 10 ? 1 : 0)} m tall`)]; const names = new Set<string>(); S.shops = (r?.shops ?? []).filter((s: any) => s.cat !== 'vacant' && !names.has(s.name) && names.add(s.name)); if (S.shops?.length === 1 && !r?.name) { const s = S.shops[0], c = catOf(s.cat); S.title = s.name; S.kind = l(c[2], c[3]); S.lines[0] = `${r.street ?? n.street}${r.num ? ' ' + r.num : ''}, ${zone}`; S.lines.push(hours(hoursAt(s,(this.c.game as any)?.clock?.weekday ?? 0), s.closed, this.st.tod, (this.c.game as any)?.clock?.weekday)); S.shops = []; } }
    else if (n?.area?.n) { S.title = n.area.n; S.kind = areaName(n.area.k); S.lines = [[n.street, zone].filter(Boolean).join(', ')]; } else { S.title = n?.street || zone || l('Este punto', 'This point'); S.kind = n?.area ? areaName(n.area.k) : l('Vía pública', 'Public street'); S.lines = n?.street ? [zone] : []; } this.routes(); this.drawInfo();
  }
  private routes() { const S = this.sel; this.preview = { car: null, walk: null }; if (!S) return; const p = this.st.p, k = this.seq, to: [number, number] = [S.x, S.z]; const ok = () => this.sel === S || this.seq === k; void this.map.route([p[0], p[2]], to, true).then(r => { if (ok() && this.sel === S) { this.preview.walk = r; this.drawInfo(); } }); void this.map.route([p[0], p[2]], to, false).then(r => { if (ok() && this.sel === S) { this.preview.car = r; this.drawInfo(); } }); }
  private isWay(S: { x: number; z: number }) { const w = this.gps.way; return !!w && Math.hypot(w[0] - S.x, w[1] - S.z) < 4; }
  private going = false;
  private trip = 0;
  private no: L | null = null;
  private stopTravel() {
    ++this.trip;
    (this.c.game as any)?.travel?.cancel?.();
    this.setGoing(false);
  }
  private setGoing(on: boolean) {
    this.going = on;
    this.side.inert = on;
    this.held.clear();
    cls(this.el, 'going', on);
    this.hints(true);
    this.drawInfo();
  }
  private async travel(p: [number, number]) {
    const travel = (this.c.game as any)?.travel;
    if (this.going || this.pick || !this.isOpen || !travel) return;
    this.no = travel.blocked();
    if (this.no) { sfx(this.c, 'back'); this.drawInfo(); return; }
    const request = ++this.trip;
    this.setGoing(true);
    sfx(this.c, 'pin');
    let ok = false;
    try { ok = await travel.to(p[0], p[1]); }
    catch (e) { console.error('[map] travel', e); }
    if (request !== this.trip || !this.isOpen) return;
    if (ok) this.sel = null;
    else this.no = travel.error ?? l('No se pudo llegar. Prueba al lado.', 'Could not reach that spot. Try a point nearby.');
    this.setGoing(false);
    if (ok) this.close();
  }
  /** the main action of the info card */
  private go() { const S = this.sel; if (!S) return; if (this.pick) { this.close([S.x, S.z]); return; } void this.travel([S.x, S.z]); }
  /** the second one: the way there on the map and the street */
  private route() { const S = this.sel; if (!S) return; if (this.isWay(S)) this.setWaypoint(null); else this.setWaypoint([S.x, S.z]); sfx(this.c, 'pin'); this.drawInfo(); }
  private mark(p: [number, number], keep = false) { if (this.going) return; this.no = null; if (this.pick) { this.close(p); return; } const w = this.gps.way; if (w && !keep && Math.hypot(w[0] - p[0], w[1] - p[1]) * this.v.ppm < 26 * unit) this.setWaypoint(null); else { this.setWaypoint(p); if (!this.sel || keep) void this.inspect(p[0], p[1]); } sfx(this.c, 'pin'); this.drawInfo(); }
  private drawInfo() {
    const S = this.sel; cls(this.info, 'on', !!S); if (!S) { this.preview = { car: null, walk: null }; return; } const { car, walk } = this.preview, way = this.isWay(S); const min = (t: number) => { const m = Math.max(1, Math.round(t / 60)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
    fill(this.info, h('div.hd', h('small', S.kind ? { es: tr2(S.kind, 'es'), en: tr2(S.kind, 'en') } : null), h('h2', S.title), S.reward ? h('b.rw', S.reward) : null), h('div.bd', S.lines.filter(x => tr(x)).map(x => h('p', x)), S.shops?.length ? h('div.sh', S.shops.slice(0, 6).map(q => { const c = catOf(q.cat); return h('div', icon(c[0]), h('span', q.name), q.floor > 0 ? h('em', l(`piso ${q.floor + 1}`, `floor ${q.floor + 1}`)) : null); }), S.shops.length > 6 ? h('p.more', l(`y ${S.shops.length - 6} más`, `and ${S.shops.length - 6} more`)) : null) : null),
      S.busy ? null : h('div.rt', h('div', icon('person'), h('b', walk ? min(walk.time) : '…'), h('span', walk ? dist(walk.len) : '')), h('div', icon('car'), h('b', car ? min(car.time * 1.15) : '…'), h('span', car ? dist(car.len) : ''))), this.no ? h('p.none', { role: 'status' }, this.no) : null, h('button.act', { 'data-nav': '', onclick: () => this.go(), disabled: this.going }, this.pick ? l('Elegir este punto', 'Choose this point') : this.going ? l('Viajando…', 'On the way…') : l('Viajar aquí', 'Travel here')), this.going ? h('button.act.alt', { onclick: () => this.stopTravel() }, l('Cancelar', 'Cancel')) : this.pick ? null : h('button.act.alt', { 'data-nav': '', onclick: () => this.route() }, way ? l('Quitar la ruta', 'Clear the route') : l('Marcar la ruta', 'Show the route')));
  }
  // ------------------------------------------------------------ frame
  private hints(force = false) { this.input.placeholder = tr(l('Dirección, negocio o lugar', 'Address, business or place')); const I = this.c.input, d = I.lastDevice + this.pane + (this.sel ? 1 : 0); if (!force && d === this.dev) return; this.dev = d; const g = (a: any, t: Txt) => h('span', a, h('span', t)); const pad = I.lastDevice === 'pad';
    if (this.going) {
      fill(this.foot, g(icon('waypoint'), l('Cargando el destino…', 'Loading destination…')), g(uiGlyph(I, 'back'), l('Cancelar', 'Cancel')));
      return;
    }
    fill(this.foot, pad ? g(uiGlyph(I, 'ok'), l('Elegir', 'Select')) : g(h('kbd.gl.key.wide', 'Enter'), l('Elegir', 'Select')), pad ? g(uiGlyph(I, 'x'), l('Ruta', 'Route')) : g(h('kbd.gl.key', 'X'), l('Ruta', 'Route')), pad || this.pick ? null : g(h('kbd.gl.key.wide', l('Clic', 'Click')), l('Viajar', 'Travel')), pad || this.pick ? null : g(h('kbd.gl.key.wide', l('⇧ + clic', '⇧ + click')), l('Detalles', 'Details')), pad ? g(h('span.gg', uiGlyph(I, 'lt'), uiGlyph(I, 'rt')), l('Acercar', 'Zoom')) : g(h('span.gg', h('kbd.gl.key', 'Q'), h('kbd.gl.key', 'E')), l('Acercar', 'Zoom')), pad ? g(uiGlyph(I, 'y'), l('Buscar y filtrar', 'Search and filter')) : g(h('kbd.gl.key', 'F'), l('Buscar', 'Search')), pad ? null : g(h('kbd.gl.key', 'C'), l('Dónde estoy', 'Where I am')), g(uiGlyph(I, 'back'), l('Cerrar', 'Close'))); }
  update(dt: number) {
    if (!this.isOpen && this.el.hidden) return; this.T += dt; const v = this.v, t = this.t, K = this.held; if (K.size && this.pane === 'map') { const sp = 1150 * unit * dt / v.ppm, dx = (K.has('ArrowRight') || K.has('KeyD') ? 1 : 0) - (K.has('ArrowLeft') || K.has('KeyA') ? 1 : 0), dz = (K.has('ArrowDown') || K.has('KeyS') ? 1 : 0) - (K.has('ArrowUp') || K.has('KeyW') ? 1 : 0); if (dx || dz) { t.x += dx * sp; t.z += dz * sp; this.anchor = null; } }
    if (!this.dragging && (Math.abs(this.vel.x) + Math.abs(this.vel.z)) * v.ppm > 8) { t.x += this.vel.x * dt; t.z += this.vel.z * dt; const f = Math.exp(-dt * 4.2); this.vel.x *= f; this.vel.z *= f; } const B = this.map.box; t.x = Math.max(B[0], Math.min(B[2], t.x)); t.z = Math.max(B[1], Math.min(B[3], t.z)); const e = 1 - Math.exp(-dt * 11); const lp = Math.log(v.ppm) + (Math.log(t.ppm) - Math.log(v.ppm)) * e; v.ppm = Math.exp(lp); if (this.anchor) { const a = this.anchor; t.x = v.x = a.x - (a.sx - innerWidth / 2) / v.ppm; t.z = v.z = a.z - (a.sy - innerHeight / 2) / v.ppm; if (Math.abs(v.ppm / t.ppm - 1) < .002) this.anchor = null; } else { v.x += (t.x - v.x) * e; v.z += (t.z - v.z) * e; } if (this.pin > 0) this.pin = Math.max(0, this.pin - dt * 2.2); storey.follow(this.c, this.st, dt); this.hints(); this.measure(dt); this.draw(); if (this.map.pois.length !== this.prevDots) { this.prevDots = this.map.pois.length; this.collect(); }
  }
  /** where panels lie over the sheet: nothing is written under them */
  private lids: number[][] = []; private lidT = 0;
  private measure(dt: number) { if ((this.lidT -= dt) > 0) return; this.lidT = .2; const o: number[][] = []; for (const e of [...this.side.children, this.foot, this.ref, ...(this.info.classList.contains('on') ? [this.info] : [])] as HTMLElement[]) { if (!e.offsetParent) continue; const r = e.getBoundingClientRect(); if (r.width > 4 && r.height > 4) o.push([r.left, r.top, r.right, r.bottom].map(Math.round)); } if (o.join() !== this.lids.join()) { this.lids = o; this.rev++; } }
  private W(g: CanvasRenderingContext2D, t: string) { const k = g.font + g.fontStretch + g.letterSpacing + g.wordSpacing + t; let w = this.wcache.get(k); if (w === undefined) { w = g.measureText(t).width; if (this.wcache.size > 6000) this.wcache.clear(); this.wcache.set(k, w); } return w; }
  private draw() {
    const w = innerWidth, H = innerHeight, u = unit, v = this.v, k = v.ppm, sand = getVar('--sand'); this.cv.size(w, H); const X = (x: number) => w / 2 + (x - v.x) * k, Y = (z: number) => H / 2 + (z - v.z) * k; const way = this.gps.guides.find(q => q.key === 'way'), goal = this.gps.guides.find(q => q.key === 'goal'); const sig = [w, H, u, v.x.toFixed(2), v.z.toFixed(2), k.toFixed(4), this.map.dirty, this.map.ready, this.rev, this.sel?.ring?.length, way?.route?.len, goal?.route?.len, this.blips.list.length, storey.plan && storey.id + '/' + storey.level, this.st.room?.room, getLang()].join(); if (sig !== this.sig) { this.sig = sig; this.sheet(w, H, u); }
    this.ov.size(w, H); const g = this.ov.begin(); exact(g); const S = this.sel; if (!this.map.ready) return; if (S && !this.isWay(S)) { if (this.preview.car) this.line(g, this.preview.car.pts, X, Y, sand, 4 * u, true, .95); else if (this.preview.walk) this.line(g, this.preview.walk.pts, X, Y, sand, 4 * u, true, .95); }
    const m = this.cursor(); let hv: Dot | null = null, hd = 1e9; for (const { d, x, y, s } of this.show) { const e = Math.hypot(x - m[0], y - m[1]); if (e < s * .8 && e < hd) { hd = e; hv = d; } } if (this.mouse.in && document.elementFromPoint(m[0], m[1]) !== this.cv.el) hv = null; if (hv !== this.hover) { this.hover = hv; if (hv) sfx(this.c, 'hover'); }
    if (this.gps.way) this.flag(g, X(this.gps.way[0]), Y(this.gps.way[1]), u); const px = X(this.st.p[0]), py = Y(this.st.p[2]); this.me(g, px, py, u); if (S && !S.ring) { const x = X(S.x), y = Y(S.z), a = 19 * u + Math.sin(this.T * 4) * 2 * u; g.strokeStyle = getVar('--aji'); g.lineWidth = 2.600 * u; chip(g, x, y, a * 2, a * 2); g.stroke(); } if (hv && hv !== S?.dot) this.tip(g, hv, X(hv.x), Y(hv.z), u);
    if (!this.mouse.in && this.pane === 'map') { const a = 13 * u, b = 5 * u, cx = w / 2, cy = H / 2; g.beginPath(); for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(cx + i * b, cy + j * b); g.lineTo(cx + i * a, cy + j * a); } g.lineWidth = 5 * u; g.strokeStyle = `rgb(${getVar('--ink')} / .7)`; g.stroke(); g.lineWidth = 2.200 * u; g.strokeStyle = sand; g.stroke(); } const c = this.world(m[0], m[1]); text(this.ref, this.gridRef(c[0], c[1]));
  }
  /** everything that stands still: tiles, chart furniture, names, marks, frame */
  private sheet(w: number, H: number, u: number) {
    const g = this.cv.begin(); exact(g); const v = this.v, k = v.ppm, ink = getVar('--ink'), sand = getVar('--sand'); this.show = []; g.fillStyle = '#0a262e'; g.fillRect(0, 0, w, H); if (!this.map.ready) { g.fillStyle = sand; g.font = `700 ${22 * u}px 'Garua Text'`; g.textAlign = 'center'; g.fillText(tr(this.map.failed ? l('No se pudo abrir el mapa', 'The map could not be opened') : l('Desplegando el mapa', 'Unfolding the map')), w / 2, H / 2); return; }
    const X = (x: number) => w / 2 + (x - v.x) * k, Y = (z: number) => H / 2 + (z - v.z) * k; this.map.draw(g, { x: v.x, z: v.z, ppm: k, rot: 0, w, h: H, ox: w / 2, oy: H / 2 }, this.cv.k); if (storey.plan && k > 2) { g.save(); g.globalAlpha = Math.min(1, (k - 2) / 1.5); g.translate(X(0), Y(0)); g.scale(k, k); storey.plan.draw(g, k, this.st.room?.room); g.restore(); } const vis = (x: number, y: number, m = 60) => x > -m && x < w + m && y > -m && y < H + m;
    // graticule
    g.lineWidth = 1; g.strokeStyle = 'rgba(236,226,204,.075)'; g.beginPath(); const [x0, z0] = this.world(0, 0), [x1, z1] = this.world(w, H); for (let i = Math.ceil((x0 + 3600) / GRID); i * GRID - 3600 < x1; i++) { const x = Math.round(X(i * GRID - 3600)) + .5; g.moveTo(x, 0); g.lineTo(x, H); } for (let i = Math.ceil((z0 + 2600) / GRID); i * GRID - 2600 < z1; i++) { const y = Math.round(Y(i * GRID - 2600)) + .5; g.moveTo(0, y); g.lineTo(w, y); } g.stroke();
    // sea: soundings, name, wind rose
    this.rose(g, X(-2350), Y(1650), 520 * k, u); g.fillStyle = 'rgba(150,204,208,.55)'; g.textAlign = 'center'; g.textBaseline = 'middle'; if (k > .24) { g.font = `italic 500 ${Math.min(17, 11 + k * 3) * u}px 'Garua Press', Georgia, serif`; for (const s of this.map.soundings) { const x = X(s[0]), y = Y(s[1]); if (vis(x, y, 10)) g.fillText(String(Math.round(s[2])), x, y); } } g.save(); g.translate(X(-1750), Y(1120)); g.rotate(.62); g.font = `italic 500 ${Math.max(20, Math.min(120, 190 * k)) * u}px 'Garua Press', Georgia, serif`; g.letterSpacing = `${(Math.max(20, Math.min(120, 190 * k)) * u * .22).toFixed(1)}px`; g.fillStyle = 'rgba(150,204,208,.34)'; g.fillText(tr(l('Océano Pacífico', 'Pacific Ocean')), 0, 0); g.letterSpacing = '0px'; g.restore();
    const occ = new Set<number>(), C = 13 * u, cell = (x: number, y: number) => (Math.floor(y / C) + 64) * 4096 + Math.floor(x / C) + 64; const free = (x: number, y: number, hw: number, hh: number, a = 0) => { const co = Math.cos(a), si = Math.sin(a), cs: number[] = []; for (let i = -hw; i <= hw; i += C * .8) for (let j = -hh; j <= hh; j += C * .8) { const q = cell(x + i * co - j * si, y + i * si + j * co); if (occ.has(q)) return false; cs.push(q); } for (const q of cs) occ.add(q); return true; }; g.lineJoin = 'round'; const hold = (a: number, b: number, c: number, d: number) => { for (let y = b; y <= d; y += C * .8) for (let x = a; x <= c; x += C * .8) occ.add(cell(x, y)); }, F = 24 * u; hold(0, 0, w, F); hold(0, H - F, w, H); hold(0, 0, F, H); hold(w - F, 0, w, H); hold(w - F - 210 * u, H - F - 60 * u, w, H); for (const r of this.lids) hold(r[0], r[1], r[2], r[3]);
    // strong marks reserve their space first, then names, then the small places
    free(X(this.st.p[0]), Y(this.st.p[2]), 15 * u, 15 * u); const live = this.live(), show: { d: Dot; x: number; y: number; s: number }[] = [], min = k < .22 ? 5.400 : k < .4 ? 4.400 : k < .7 ? 3.300 : k < 1.100 ? 2.900 : k < 1.700 ? 2.300 : k < 2.600 ? 1.500 : k < 4 ? .9 : 0; const place = (list: Dot[], lo: number, hi: number) => { for (const d of list) { if (d.w >= hi) continue; if (d.w < lo) break; const x = X(d.x), y = Y(d.z); if (!vis(x, y, 20)) continue; const s = (d.kind === 'story' ? 25 : d.w >= 7 ? 22 : k > 2 ? 20 : 18) * u; if (d.type !== 'blip' && !free(x, y, s * .62, s * .62)) continue; if (d.type === 'blip') free(x, y, s * .5, s * .5); show.push({ d, x, y, s }); if (show.length > 420) break; } }; place(live.sort((a, b) => b.w - a.w), -1, 1e9); place(this.dots, Math.max(min, 4), 1e9);
    // quarters
    if (k < 1.500) { const f = Math.max(12.500, Math.min(24, 13 + k * 13)) * u; g.font = `800 ${f}px 'Garua Text'`; g.letterSpacing = `${(f * .16).toFixed(1)}px`; for (const z of this.map.zones) { if (z.area < 60000 && k < .4) continue; const x = X(z.label[0]), y = Y(z.label[1]); if (!vis(x, y)) continue; const t = z.name.toUpperCase(), hw = this.W(g, t) / 2; if (!free(x, y, hw + 4 * u, f * .5)) continue; g.lineWidth = 4.500 * u; g.strokeStyle = `rgb(${ink} / .72)`; g.strokeText(t, x, y); g.fillStyle = `rgb(236 226 204 / ${k > 1 ? .55 : .82})`; g.fillText(t, x, y); } g.letterSpacing = '0px'; }
    // streets
    const cmin = k < .26 ? 7 : k < .42 ? 6 : k < .62 ? 5 : k < 1 ? 4 : k < 1.750 ? 2 : 0; const used = new Map<number, number[][]>(); for (const L of this.map.labels) { if (L[4] < cmin) continue; const x = X(L[1]), y = Y(L[2]); if (!vis(x, y, 40)) continue; const near = used.get(L[0]); if (near?.some(p => Math.hypot(p[0] - x, p[1] - y) < 420 * u)) continue; const f = Math.min(17, 10.500 + L[4] * .55 + Math.min(3, k * .8)) * u; g.font = `semi-condensed ${L[4] >= 5 ? 700 : 600} ${(f * 1.06).toFixed(1)}px 'Garua Text'`; g.wordSpacing = `${(f * .13).toFixed(1)}px`; const t = shortName(this.map.names[L[0]]); if (!t) continue; const hw = this.W(g, t) / 2; if (!free(x, y, hw + 3 * u, f * .42, L[3])) continue; near ? near.push([x, y]) : used.set(L[0], [[x, y]]); g.save(); g.translate(x, y); g.rotate(L[3]); g.lineWidth = 3.600 * u; g.strokeStyle = `rgb(${ink} / .82)`; g.strokeText(t, 0, .5); g.fillStyle = L[4] >= 5 ? '#fbf1da' : 'rgba(236,226,204,.86)'; g.fillText(t, 0, .5); g.restore(); } g.wordSpacing = `${1.600 * u}px`; if (min < 4) place(this.dots, min, 4);
    this.doorHits = drawDoors(g, { x: v.x, z: v.z, width: w, height: H, scale: k }, free, u);
    // routes
    const S = this.sel, way = this.gps.guides.find(q => q.key === 'way'), goal = this.gps.guides.find(q => q.key === 'goal'); if (goal?.route) this.line(g, goal.route.pts, X, Y, getVar('--aji'), 5 * u, false, .55); if (way?.route) this.line(g, way.route.pts, X, Y, getVar('--aji'), 6 * u, false, 1);
    if (S?.ring) { g.beginPath(); for (let i = 0; i < S.ring.length; i += 2) i ? g.lineTo(X(S.ring[i]), Y(S.ring[i + 1])) : g.moveTo(X(S.ring[0]), Y(S.ring[1])); g.closePath(); g.fillStyle = `rgb(${getVar('--ajic')} / .32)`; g.fill(); g.lineWidth = 2.500 * u; g.strokeStyle = getVar('--aji'); g.stroke(); }
    // where the police search
    const wa = this.st.wanted; if (wa.level > 0 && wa.pos && wa.r > 0) { g.beginPath(); g.arc(X(wa.pos[0]), Y(wa.pos[2] ?? wa.pos[1]), wa.r * k, 0, 7); g.fillStyle = `rgb(${getVar('--coralc')} / .16)`; g.fill(); g.setLineDash([7 * u, 5 * u]); g.lineWidth = 2 * u; g.strokeStyle = getVar('--coral'); g.stroke(); g.setLineDash([]); }
    // marks
    this.hits.length = 0; const dpr = this.cv.k; for (let i = show.length - 1; i >= 0; i--) { const { d, x, y, s } = show[i]; const im = sprite(d.icon, d.seen === false ? 'rgba(236,226,204,.62)' : d.color, d.kind, s, dpr), q = im.width / dpr; g.drawImage(im, x - q / 2, y - q / 2, q, q); if (d.seen === true) { g.fillStyle = getVar('--aji'); g.beginPath(); g.arc(x + s * .55, y - s * .5, 3.400 * u, 0, 7); g.fill(); } this.hits.push({ d, x, y, r: s * .6 }); } this.show = show;
    g.font = `condensed 650 ${16.500 * u}px 'Garua Text'`; g.textAlign = 'left'; for (const { d, x, y, s } of show) { if (!tr(d.name)) continue; if (d.type === 'poi' && !(d.w >= 7 || (k > 1.400 && d.w >= 4.400) || (k > 2.800 && d.w >= 2) || k > 4.500)) continue; if (d.type !== 'poi' && k < .55 && d.w < 9) continue; const t = tr(d.name), tw = this.W(g, t), dx = s * .82 + tw / 2, dy = s * .5 + 10 * u, at = [[x + dx, y], [x - dx, y], [x, y + dy], [x, y - dy]].find(q => free(q[0], q[1], tw / 2, 9 * u)); if (!at) continue; const lx = at[0] - tw / 2, ly = at[1] + .5; g.lineWidth = 3.600 * u; g.strokeStyle = `rgb(${ink} / .85)`; g.strokeText(t, lx, ly); g.fillStyle = sand; g.fillText(t, lx, ly); }
    this.frame(g, w, H, u, X, Y, k, x0, z0, x1, z1);
  }
  private line(g: CanvasRenderingContext2D, p: Float32Array, X: (x: number) => number, Y: (z: number) => number, col: string, w: number, dash: boolean, al: number) { g.beginPath(); for (let i = 0; i < p.length; i += 2) i ? g.lineTo(X(p[i]), Y(p[i + 1])) : g.moveTo(X(p[0]), Y(p[1])); g.lineCap = g.lineJoin = 'round'; g.globalAlpha = al; g.lineWidth = w * 1.850; g.strokeStyle = 'rgba(8,21,23,.85)'; g.stroke(); if (dash) { g.setLineDash([w * 2.100, w * 1.700]); g.lineDashOffset = -this.T * 22; } g.lineWidth = w; g.strokeStyle = col; g.stroke(); g.setLineDash([]); g.globalAlpha = 1; g.lineCap = 'butt'; }
  private me(g: CanvasRenderingContext2D, x: number, y: number, u: number) { const a = (this.T * .7) % 1; g.beginPath(); g.arc(x, y, (13 + a * 26) * u, 0, 7); g.strokeStyle = `rgb(${getVar('--ajic')} / ${(1 - a) * .8})`; g.lineWidth = 2.500 * u; g.stroke(); g.save(); g.translate(x, y); g.save(); g.rotate(Math.PI - this.st.cam); const c = g.createRadialGradient(0, 0, 6 * u, 0, 0, 72 * u); c.addColorStop(0, `rgb(${getVar('--ajic')} / .42)`); c.addColorStop(1, `rgb(${getVar('--ajic')} / 0)`); g.fillStyle = c; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 72 * u, -Math.PI / 2 - .5, -Math.PI / 2 + .5); g.fill(); g.restore(); g.rotate(Math.PI - this.st.yaw); g.scale(u * 1.150, u * 1.150); g.beginPath(); g.moveTo(0, -15); g.lineTo(11, 11); g.lineTo(0, 4.600); g.lineTo(-11, 11); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 5.500; g.strokeStyle = 'rgba(8,21,23,.95)'; g.stroke(); g.fillStyle = this.st.who === 'teo' ? '#7fd0c8' : getVar('--aji'); g.fill(); g.restore(); }
  /** own destination: a small kite-shaped flag that drops in */
  private flag(g: CanvasRenderingContext2D, x: number, y: number, u: number) { const d = this.pin > 0 ? Math.pow(this.pin, 2) * 60 * u : 0; drawIcon(g, 'waypoint', x, y - 15 * u - d, 38 * u, 'rgb(8,21,23)'); drawIcon(g, 'waypoint', x, y - 15 * u - d, 31 * u, getVar('--aji')); }
  private tip(g: CanvasRenderingContext2D, d: Dot, x: number, y: number, u: number) { const t = tr(d.name) || ''; if (!t) return; const q = d.type === 'poi' ? catOf(d.ref.cat) : null, sub = q ? tr(l(q[2], q[3])) : ''; g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = `condensed 800 ${19.500 * u}px 'Garua Text'`; const a = g.measureText(t).width; g.font = `condensed 600 ${16 * u}px 'Garua Text'`; const b = sub ? g.measureText(sub).width : 0, W = Math.max(a, b) + 26 * u, H = (sub ? 48 : 34) * u; let lx = x + 20 * u, ly = y - H / 2; if (lx + W > innerWidth - 30 * u) lx = x - 20 * u - W; g.fillStyle = getVar('--sand'); g.beginPath(); const s = H * .182; g.moveTo(lx + s, ly); g.lineTo(lx + W + s, ly); g.lineTo(lx + W - s, ly + H); g.lineTo(lx - s, ly + H); g.fill(); g.fillStyle = `rgb(${getVar('--ink')})`; g.font = `condensed 800 ${19.500 * u}px 'Garua Text'`; g.fillText(t, lx + 13 * u, ly + (sub ? 17 : 17.500) * u); if (sub) { g.font = `condensed 600 ${16 * u}px 'Garua Text'`; g.fillText(sub, lx + 11 * u, ly + 35 * u); } }
  /** wind rose of a sea chart, fixed in the water south-west of the city */
  private rose(g: CanvasRenderingContext2D, x: number, y: number, r: number, u: number) { if (x < -r || y < -r || x > innerWidth + r || y > innerHeight + r || r < 60) return; g.save(); g.translate(x, y); g.strokeStyle = 'rgba(150,204,208,.3)'; g.lineWidth = 1.200 * u; g.beginPath(); g.arc(0, 0, r, 0, 7); g.moveTo(r * .93, 0); g.arc(0, 0, r * .93, 0, 7); g.moveTo(r * .6, 0); g.arc(0, 0, r * .6, 0, 7); for (let i = 0; i < 72; i++) { const a = i * Math.PI / 36, q = i % 9 === 0 ? .84 : i % 3 === 0 ? .89 : .915; g.moveTo(Math.cos(a) * r * .93, Math.sin(a) * r * .93); g.lineTo(Math.cos(a) * r * q, Math.sin(a) * r * q); } g.stroke(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8 - Math.PI / 2, R = r * (i % 4 === 0 ? .82 : i % 2 === 0 ? .58 : .36), b = r * .062 * (i % 4 === 0 ? 1.300 : 1); for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * R, Math.sin(a) * R); g.lineTo(Math.cos(a + sd * .39) * b * 1.700, Math.sin(a + sd * .39) * b * 1.700); g.closePath(); g.fillStyle = i === 0 ? (sd > 0 ? 'rgba(242,169,0,.55)' : 'rgba(242,169,0,.3)') : sd > 0 ? 'rgba(150,204,208,.26)' : 'rgba(150,204,208,.12)'; g.fill(); } } g.fillStyle = 'rgba(242,169,0,.8)'; g.font = `800 ${Math.max(14 * u, r * .1)}px 'Garua Text'`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', 0, -r * 1.080); g.restore(); }
  /** border of a printed guide: letters across, numbers down; scale bar */
  private frame(g: CanvasRenderingContext2D, w: number, H: number, u: number, X: (x: number) => number, Y: (z: number) => number, k: number, x0: number, z0: number, x1: number, z1: number) {
    const b = 24 * u; g.fillStyle = `rgb(${getVar('--ink')} / .86)`; g.fillRect(0, 0, w, b); g.fillRect(0, H - b, w, b); g.fillRect(0, b, b, H - 2 * b); g.fillRect(w - b, b, b, H - 2 * b); g.fillStyle = getVar('--sand3'); g.font = `condensed 700 ${15.500 * u}px 'Garua Text'`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeStyle = 'rgba(236,226,204,.32)'; g.lineWidth = 1; g.beginPath(); const put = (t: string, a: number, z: number, top: boolean) => { const m = 16 * u, c = Math.max(b + m, Math.min((top ? w : H) - b - m, (a + z) / 2)); if (c < a + 6 || c > z - 6) return; if (top) { g.fillText(t, c, b / 2 + 1); g.fillText(t, c, H - b / 2 + 1); } else { g.fillText(t, b / 2, c); g.fillText(t, w - b / 2, c); } };
    for (let i = Math.max(0, Math.floor((x0 + 3600) / GRID)); i < 15 && i * GRID - 3600 < x1; i++) { const a = X(i * GRID - 3600), z = X((i + 1) * GRID - 3600); g.moveTo(a, 0); g.lineTo(a, b); g.moveTo(a, H - b); g.lineTo(a, H); put(String.fromCharCode(65 + i), Math.max(0, a), Math.min(w, z), true); } for (let i = Math.max(0, Math.floor((z0 + 2600) / GRID)); i < 11 && i * GRID - 2600 < z1; i++) { const a = Y(i * GRID - 2600), z = Y((i + 1) * GRID - 2600); g.moveTo(0, a); g.lineTo(b, a); g.moveTo(w - b, a); g.lineTo(w, a); put(String(i + 1), Math.max(0, a), Math.min(H, z), false); } g.stroke(); g.strokeStyle = 'rgba(236,226,204,.4)'; g.strokeRect(b + .5, b + .5, w - 2 * b - 1, H - 2 * b - 1);
    const want = 170 * u / k, p = Math.pow(10, Math.floor(Math.log10(want))), q = want / p >= 5 ? 5 * p : want / p >= 2 ? 2 * p : p, len = q * k, sx = w - b - 26 * u - len, sy = H - b - 26 * u; g.fillStyle = 'rgba(8,21,23,.72)'; g.fillRect(sx - 14 * u, sy - 30 * u, len + 28 * u, 46 * u); for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? 'rgba(236,226,204,.28)' : getVar('--sand'); g.fillRect(sx + len * i / 4, sy, len / 4, 6 * u); } g.fillStyle = getVar('--sand'); g.textAlign = 'left'; g.font = `condensed 700 ${16 * u}px 'Garua Text'`; g.fillText('0', sx, sy - 13 * u); g.textAlign = 'right'; g.fillText(dist(q), sx + len, sy - 13 * u);
  }
  private gridRef(x: number, z: number) { const i = Math.floor((x + 3600) / GRID), j = Math.floor((z + 2600) / GRID); return i >= 0 && i < 15 && j >= 0 && j < 11 ? `${String.fromCharCode(65 + i)}${j + 1}` : ''; }
}
const tr2 = (t: Txt, k: 'es' | 'en') => typeof t === 'string' ? t : (t as any)[k] ?? t.es;
const AREAS: Record<string, L> = { park: l('Parque', 'Park'), garden: l('Jardín', 'Garden'), grass: l('Área verde', 'Green area'), golf: l('Campo de golf', 'Golf course'), pitch: l('Cancha', 'Sports pitch'), playground: l('Juegos infantiles', 'Playground'), beach: l('Playa', 'Beach'), plaza: l('Plaza', 'Square'), huaca: l('Huaca', 'Huaca'), pool: l('Piscina', 'Swimming pool'), cemetery: l('Cementerio', 'Cemetery'), school: l('Colegio', 'School grounds'), parking: l('Estacionamiento', 'Car park') };
const areaName = (k: string) => AREAS[k] ?? l('Lugar', 'Place');
/** "Abierto hasta las 21:00", "Abre a las 7:30" */
export function hours(o: [number, number], closed: string | undefined, now: number, day = 0): L {
  if (!o || (o[0] === 0 && o[1] === 0)) return l('Sin horario', 'No fixed hours'); if (o[0] === 0 && o[1] >= 24) return l('Abierto las 24 horas', 'Open 24 hours'); const off = closed?.includes(String(day)), late = o[1] > 24 && now < o[1] - 24, open = late || (!off && now >= o[0] && now < o[1]); if (open) return l(`Abierto hasta las ${hhmm(o[1] % 24)}`, `Open until ${hhmm(o[1] % 24)}`); if (off) return l('Hoy no abre', 'Closed today'); return now < o[0] ? l(`Cerrado, abre a las ${hhmm(o[0])}`, `Closed, opens at ${hhmm(o[0])}`) : l(`Cerrado hasta mañana a las ${hhmm(o[0])}`, `Closed until ${hhmm(o[0])} tomorrow`);
}
void s;
