/** Character creator, opened from the title: who, origin, style, details. The body beside the panel is the one that walks through the city afterwards. */
import type { Ui } from '../../index';
import type { TitleResult } from '../../api';
import type { SaveInfo } from '../../../game/types';
import type { Who } from '../../../player/leads';
import { ROAM_SLOT } from '../../../game/save';
import { CLOTH, DETAILS, HAIR, NAME_MAX, NICK_MAX, ORIGINS, SKIN, WEAVES, cleanName, cleanProfile, label, originsOf, ownLabel, plain, plainOwn, type Detail, type Identity, type Own, type Persona, type Weave } from '../../../player/identity';
import { BODIES, OWN_ORIGINS, STEP, bodyIds, leadOf, ownOrigins, sexOf } from '../../../player/own';
import { BUILDS, FILTERS, FIVE, draft, facePlace, heightOf, mixed, otherBody, randomOwn, skinsOf, suggested, type Filter } from '../../../player/creator';
import { anim, bi, clear, cls, css, h, setL } from '../../core/dom';
import { l, tr, type L, type Txt } from '../../core/lang';
import { sfx } from '../../core/sound';
import { choice, Dialog, head, Sheet, Tabs } from '../kit';
import { Studio, type Shot } from './studio';
import './creator.css';
/** small portraits of every body, ten in a row, in the order of bodyIds (tools/dev/faces.mjs) */ const FACES = new URL('./faces.webp', import.meta.url).href;
const LEADS: Who[] = ['maca', 'teo'];
/** who stands in the creator: one of the two leads, or somebody of the player's own */ type Pick3 = Who | 'own';
const ABOUT: Record<Who, { full: string; role: L; text: L; at: L }> = {
  maca: { full: 'Maca Huamán', role: l('29 años, taxista de noche', '29, night cab driver'), text: l('Fue copiloto de rally. Humor seco, terca, buena al volante.', 'A former rally co-driver. Dry, stubborn, good at the wheel.'), at: l('Al volante, su concentración frena el tiempo.', 'Behind the wheel, her focus slows time down.') },
  teo: { full: 'Teo Zárate', role: l('33 años, piloto de parapente', '33, paraglider pilot'), text: l('Encantador, sin un sol y pésimo para guardar secretos.', 'Charming, broke and terrible at keeping secrets.'), at: l('A pie es más ágil: corre más y cae mejor.', 'More agile on foot: he runs longer and lands better.') },
};
const NICKS: Record<Who, string[]> = { maca: ['Zurda', 'Curva', 'Insomnio', 'Tercera', 'Chalaca', 'Brújula'], teo: ['Térmica', 'Flaco', 'Gaviota', 'Sotavento', 'Pelícano', 'Trazo'] };
/** ready-made combinations of the clothes the two of them can wear in the game */
const SETS: Record<Who, { v: string; t: L; c: [string, string, string] }[]> = {
  maca: [{ v: 'orig', t: l('Guinda original', 'Original burgundy'), c: ['', '', ''] }, { v: 'verano', t: l('Celeste y jean', 'Light blue and jeans'), c: ['#50718a', '#3d4f66', '#6b5844'] }, { v: 'chofer', t: l('Chofer', 'Driver'), c: ['#26334d', '#1d1f24', '#141414'] }, { v: 'retama', t: l('Retama', 'Broom yellow'), c: ['#d19a2a', '#33456a', '#e6e0d2'] }, { v: 'malecon', t: l('Malecón', 'Malecón'), c: ['#28707a', '#5a5548', '#9a7a5a'] }, { v: 'noche', t: l('Negro de noche', 'Night black'), c: ['#1a1b1f', '#1d1f24', '#141414'] }],
  teo: [{ v: 'orig', t: l('Turquesa original', 'Original teal'), c: ['', '', ''] }, { v: 'vuelo', t: l('Rojo de vuelo', 'Flying red'), c: ['#b03a28', '#26334d', '#3b2a20'] }, { v: 'surf', t: l('Arena', 'Sand'), c: ['#b98f62', '#5a5548', '#9a7a5a'] }, { v: 'obra', t: l('Naranja', 'Orange'), c: ['#c2621c', '#33456a', '#6b5844'] }, { v: 'azul', t: l('Azul noche', 'Midnight blue'), c: ['#26334d', '#1d1f24', '#3b2a20'] }, { v: 'noche', t: l('Negro completo', 'All black'), c: ['#1a1b1f', '#1d1f24', '#141414'] }],
};
/** arrival card of the last start; a start that failed must not leave one behind */
let arrival: (() => void) | null = null;
export const forget = () => { arrival?.(); arrival = null; };
export class CreatorSheet extends Sheet {
  pauses = false; sound = null; get covers() { return true; }
  private who: Pick3; private me: Record<Who, Persona>; private own: Own; /** an own character was made or kept, not just offered */ private made = false; private filter: Filter = 'todos'; private body = h('div.cbody.scroll', { 'data-zone': '' }); private tabs!: Tabs; private page = 0; private studio: Studio; private tagB = h('b.poster'); private tagS = h('span'); private wait = h('div.cwait', h('i'), h('span', bi(l('Buscando buena luz…', 'Finding good light…')))); private grab = h('div.cgrab'); private going = false; private saveT = 0; private main = h('button.main', { 'data-nav': '', onclick: () => void this.begin('new') }); private free = h('button', { 'data-nav': '', onclick: () => void this.begin('roam') }); /** the origins were on screen: from then on the chosen one counts */ private origins = false;
  /** `fresh`: the first step of a new game. It opens on the button that starts, so one press goes on with the lead who stands there */
  constructor(ui: Ui, private start: (r: TitleResult) => void, private fresh = false) {
    super(ui, 'creator', 'crea'); const d = draft.read(); this.who = d.on ? 'own' : d.lead ?? 'maca'; this.me = { maca: d.maca ?? plain('maca'), teo: d.teo ?? plain('teo') }; this.made = !!d.own; this.own = d.own ?? this.random(); this.scroll = this.body;
    this.studio = new Studio(ui.c, () => { }); this.tabs = this.strip();
    const go = h('div.cgo', { 'data-zone': '' }, this.main, this.free);
    this.el.append(this.grab, h('div.cside', head(l('Tu personaje', 'Your character'), fresh ? l('Empieza de una, o cámbiale lo que quieras.', 'Start right away, or change whatever you like.') : undefined), this.tabs.el, this.body, go), h('div.ctag', this.tagB, this.tagS), this.wait); this.hold();
    this.body.addEventListener('focused', e => { const s = (e.target as HTMLElement).dataset.shot as Shot | undefined; if (s) this.studio.frame(s); }, true);
    this.hints([['ok', l('Elegir', 'Select')], ['tabs', l('Sección', 'Section')], ['back', l('Volver', 'Back'), () => this.back()]]);
  }
  private strip() { return new Tabs(this.ui, this.who === 'own' ? [{ t: l('Quién', 'Who') }, { t: l('Cuerpo', 'Body') }, { t: l('Origen', 'Origin') }, { t: l('Estilo', 'Style') }] : [{ t: l('Quién', 'Who') }, { t: l('Origen', 'Origin') }, { t: l('Estilo', 'Style') }, { t: l('Detalles', 'Details') }], i => this.go(i)); }
  open() { super.open(); this.go(0); if (this.fresh) this.ui.layers.auto(this.main); this.tag(); const s = this.studio; for (const w of LEADS) s.wear(w, this.me[w]); s.dress(this.own, this.who === 'own' ? this.beside() : []); void s.open(this.who); void anim(this.el.querySelector('.cside')!, [{ opacity: 0, transform: 'translateX(-4rem)' }, { opacity: 1, transform: 'none' }], .45); }
  tab(d: 1 | -1) { this.tabs.step(d); }
  back() { if (this.going) return; super.back(); }
  protected onClose() { this.store(); if (!this.going) this.studio.close(); }
  update(dt: number) {
    super.update(dt); if (!this.going) this.place(); this.studio.update(dt); cls(this.wait, 'on', !this.studio.ready && this.t > .25); cls(this.el, 'busy', this.studio.ready && !this.studio.settled); if (this.pickT > 0 && (this.pickT -= dt) <= 0) this.choose(this.pickId); if (this.saveT > 0 && (this.saveT -= dt) <= 0) this.store();
  }
  device() { super.device(); this.tabs?.device(); }
  stick(_x: number, _y: number, dt: number, rx: number, ry: number) { if (Math.abs(rx) > .1) this.studio.spin(rx * dt * 2.6); if (Math.abs(ry) > .1) this.studio.near(ry * dt * 1.2); }
  key(e: KeyboardEvent) { const f = e.target as HTMLElement; if (e.code === 'Escape' && f?.tagName === 'INPUT') { f.blur(); return true; } if (e.code === 'KeyZ' || e.code === 'KeyX') { if (f?.tagName === 'INPUT') return; this.studio.spin(e.code === 'KeyZ' ? -.35 : .35); return true; } }
  /** centre of what the panel leaves free */
  private place() { const r = this.el.querySelector('.cside')!.getBoundingClientRect(), W = innerWidth; this.studio.side = Math.max(.1, Math.min(.72, (r.right + W) / W - 1)); css(this.el, '--free', `${((r.right + W) / 2).toFixed(0)}px`); }
  private hold() {
    const g = this.grab; g.addEventListener('pointerdown', e => { g.setPointerCapture(e.pointerId); let x = e.clientX; const mv = (q: PointerEvent) => { this.studio.spin((x - q.clientX) * .0075); x = q.clientX; }, up = () => { g.removeEventListener('pointermove', mv); cls(g, 'on', false); }; cls(g, 'on', true); g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up, { once: true }); g.addEventListener('pointercancel', up, { once: true }); });
    g.addEventListener('wheel', e => { e.preventDefault(); this.studio.near(Math.sign(e.deltaY) * .09); }, { passive: false });
  }
  // ------------------------------------------------------------ state
  private get lead(): Who { return this.who === 'own' ? leadOf(this.own.body) : this.who; }
  private get p(): Persona { return this.me[this.lead]; }
  /** what the shared fields of the pages belong to: name, colours, hair, skin */ private get q(): Pick<Persona, 'name' | 'nick' | 'top' | 'bottom' | 'shoes' | 'hair' | 'skin'> { return this.who === 'own' ? this.own : this.p; }
  private get label() { return this.who === 'own' ? ownLabel(this.own) : label(this.p, this.who); }
  private setOwn(x: Partial<Own>, act?: string) { this.made = true; const k = Object.keys(x); if (k.length === 1 && /^(hair|top|bottom|shoes)$/.test(k[0])) this.thrown = false; /* chosen by hand: stays when the body changes */ Object.assign(this.own, x); this.studio.dress(this.own, this.beside()); this.tag(); this.saveT = .4; if (act) this.studio.act(act); }
  private set(x: Partial<Persona>, act?: string) { if (this.who === 'own') { this.setOwn(x as unknown as Partial<Own>, act); return; } Object.assign(this.p, x); this.studio.wear(this.who, this.p); this.tag(); this.saveT = .4; if (act) this.studio.act(act); }
  private store() { this.saveT = 0; draft.write({ v: 1, lead: this.lead, ...this.me, ...(this.made ? { own: this.own, on: this.who === 'own' } : {}) }); }
  /** what the two buttons do for the lead on show. The story itself always opens with Maca */
  private ask() {
    const n = this.label, own = this.who === 'own', teo = this.who === 'teo' || own; cls(this.main, 'main', !own); cls(this.free, 'main', own);
    clear(this.main).append(bi(own ? l('Historia: abre Maca', 'Story: Maca opens') : !this.fresh ? l('Empezar historia', 'Start the story') : teo ? l('Historia: abre Maca', 'Story: Maca opens') : l(`Empezar con ${n}`, `Start as ${n}`)));
    clear(this.free).append(bi(own || this.fresh && teo ? l(`Modo libre con ${n}`, `Free roam as ${n}`) : l('Modo libre', 'Free roam')));
  }
  private tag() { this.ask(); if (this.who === 'own') { const o = this.own, t = OWN_ORIGINS[o.origin].title; setL(this.tagB, ownLabel(o)); setL(this.tagS, o.nick && o.name ? l(`${o.name}. ${t.es}`, `${o.name}. ${t.en}`) : t); return; } const p = this.p; setL(this.tagB, label(p, this.who)); setL(this.tagS, p.nick && p.name ? l(`${p.name}. ${ORIGINS[p.origin].title.es}`, `${p.name}. ${ORIGINS[p.origin].title.en}`) : ORIGINS[p.origin].title); }
  private changed(w: Who) { return JSON.stringify(this.me[w]) !== JSON.stringify(plain(w)); }
  // ------------------------------------------------------------ pages
  private go(i: number) { this.page = i; const own = this.who === 'own'; if (i === 1 && !own) this.origins = true; this.studio.frame((own ? ['cuerpo', 'busto', 'busto', 'cuerpo'] as Shot[] : ['cuerpo', 'busto', 'cuerpo', 'busto'] as Shot[])[i]); this.draw(); }
  private draw(keep = false) { const L = this.ui.layers, f = L.focused, k = keep && f ? [...this.body.querySelectorAll('[data-nav]')].indexOf(f) : -1, y = this.body.scrollTop; clear(this.body).append(...(this.who === 'own' ? [() => this.pWho(), () => this.pBody(), () => this.pOrigin(), () => this.pStyle()] : [() => this.pWho(), () => this.pOrigin(), () => this.pStyle(), () => this.pDetail()])[this.page]()); this.body.scrollTop = keep ? y : 0; if (this.isOpen) { const all = this.body.querySelectorAll<HTMLElement>('[data-nav]'); if (k >= 0 && all[k]) L.focus(all[k], false, true); else if (!keep) L.auto(this.body.querySelector<HTMLElement>('[data-nav].sel') ?? all[0]); } }
  private card(on: boolean, shot: Shot, run: () => void, ...kids: any[]) { return h('button.ccard' + (on ? '.sel' : ''), { 'data-nav': '', 'data-shot': shot, 'aria-pressed': String(on), onclick: run }, ...kids); }
  private pWho() {
    const turn = (w: Pick3) => { this.who = w; const t = this.strip(); this.tabs.el.replaceWith(t.el); this.tabs = t; this.page = 0; this.studio.show(w); };
    return [...LEADS.map(w => { const a = ABOUT[w]; return this.card(w === this.who, 'cuerpo', () => { if (w !== this.who) { turn(w); this.set({}); sfx(this.c, 'ok'); this.draw(true); } this.studio.act('wave_01'); }, h('b', a.full), h('small', bi(a.role)), h('p', bi(a.text)), h('p.hook', bi(a.at))); }),
      this.card(this.who === 'own', 'cuerpo', () => { if (this.who !== 'own') turn('own'); this.setOwn({}); sfx(this.c, 'ok'); this.tabs.go(1); }, h('b', this.made ? ownLabel(this.own) : bi(l('Tu personaje', 'Your character'))), h('small', bi(this.made ? l('Tu personaje', 'Your character') : l('Alguien nuevo en la ciudad', 'Somebody new in town'))), h('p', bi(l(`Cuerpo y cara entre ${bodyIds.length} adultos de Lima, con nombre y pasado propios.`, `A body and a face out of ${bodyIds.length} adults of Lima, with a name and a past of their own.`))), h('p.hook', bi(l('Para el modo libre y sus actividades.', 'For free roam and its activities.')))),
      h('p.cnote', this.who === 'own' ? bi(l('La historia tiene voces grabadas y se juega con Maca y Teo. Después de cada capítulo vuelves a tu personaje.', 'The story has recorded voices and is played as Maca and Teo. After every chapter you return to your character.')) : bi(l('La campaña principal abre con Maca. A Teo lo juegas desde el inicio en el modo libre y en las campañas personales.', 'The main campaign opens with Maca. Teo is playable from the start in free roam and in the personal campaigns.')))];
  }
  private pOrigin() {
    const own = this.who === 'own', p = this.q, field = (lb: Txt, key: 'name' | 'nick', max: number, ph: Txt) => { const e = h('input', { type: 'text', value: p[key], maxLength: max * 2, spellcheck: false, autocomplete: 'off', 'data-nav': '', 'data-shot': 'cara', placeholder: tr(ph), 'aria-label': tr(lb) }) as HTMLInputElement; let ime = false; const take = () => { if (ime) return; const v = cleanName(e.value, max, true); if (v !== e.value) { const at = Math.max(0, (e.selectionStart ?? v.length) - (e.value.length - v.length)); e.value = v; e.setSelectionRange(at, at); } this.set({ [key]: cleanName(v, max) }); };
      e.addEventListener('compositionstart', () => { ime = true; }); e.addEventListener('compositionend', () => { ime = false; take(); }); e.addEventListener('input', take); e.addEventListener('enter', () => { e.blur(); this.studio.act('nod'); }); e.addEventListener('focus', () => this.ui.layers.focus(e, false, true)); e.addEventListener('focused', () => { if (this.c.input.lastDevice !== 'pad') e.focus({ preventScroll: true }); }); e.addEventListener('blurred', () => e.blur()); return h('label.cfield', h('span', bi(lb)), e); };
    return [h('div.cnames', field(l('Nombre', 'Name'), 'name', NAME_MAX, own ? l('Como quieras', 'Any name') : this.who === 'teo' ? 'Teo' : 'Maca'), field(l('Chapa', 'Nickname'), 'nick', NICK_MAX, l('Opcional', 'Optional')), h('button.cdice', { 'data-nav': '', 'data-shot': 'cara', onclick: () => { if (own) this.setOwn(suggested(this.own), 'nod'); else { const L = NICKS[this.lead].filter(x => x !== p.nick); this.set({ nick: L[Math.floor(Math.random() * L.length)] }, 'nod'); } sfx(this.c, 'ok'); this.draw(true); } }, bi(l('Sugerir', 'Suggest')))),
      h('p.cnote', bi(own ? l('Sale en carteles y, si entras a una sala, sobre tu personaje. Usa un nombre que puedan leer desconocidos.', 'It appears on cards and, when you join a room, above your character. Pick a name strangers may read.') : l('Se queda en esta computadora y sale en subtítulos y carteles. Las voces grabadas siguen diciendo Maca y Teo.', 'It stays on this computer and appears in subtitles and cards. Recorded voices still say Maca and Teo.'))),
      ...(own ? ownOrigins.map(id => { const o = OWN_ORIGINS[id]; return this.card(this.own.origin === id, 'busto', () => { this.setOwn({ origin: id }, 'nod'); sfx(this.c, 'ok'); this.draw(true); }, h('b', bi(o.title)), h('p', bi(o.text)), h('p.hook', bi(o.hook)), h('small', bi(o.skill === 'focus' ? l('Talento: calma al volante', 'Talent: calm at the wheel') : l('Talento: pies ligeros', 'Talent: quick feet')))); }) : originsOf(this.lead).map(id => { const o = ORIGINS[id]; return this.card(this.p.origin === id, 'busto', () => { this.set({ origin: id }, 'nod'); sfx(this.c, 'ok'); this.draw(true); }, h('b', bi(o.title)), h('p', bi(o.text)), h('p.hook', bi(o.hook))); }))];
  }
  /** one line of colours: arrows walk through them, a click picks one */
  private swatches(lb: Txt, shot: Shot, items: { v: string; css: string; t?: Txt }[], get: () => string, set: (v: string) => void) {
    const box = h('span.csws'), e = h('div.row.csw', { 'data-nav': '', 'data-adj': '', 'data-shot': shot }, h('span.lb', bi(lb)), h('span.ct', box)); const pick = (v: string) => { if (v === get()) return; set(v); mark(); sfx(this.c, 'slider'); }, bs = items.map(it => h('button', { title: it.t ? tr(it.t) : '', 'aria-label': it.t ? tr(it.t) : it.css, style: { '--c': it.css }, class: it.v ? '' : 'orig', onclick: (ev: Event) => { ev.stopPropagation(); pick(it.v); } })), mark = () => bs.forEach((b, i) => { cls(b, 'on', items[i].v === get()); b.setAttribute('aria-pressed', String(items[i].v === get())); });
    box.append(...bs); mark(); e.addEventListener('adj', (ev: any) => { const i = items.findIndex(x => x.v === get()); pick(items[Math.max(0, Math.min(items.length - 1, (i < 0 ? 0 : i) + ev.detail))].v); }); return e;
  }
  // ------------------------------------------------------------ somebody of your own
  private pickId = ''; private pickT = 0;
  private get list() { return bodyIds.filter(FILTERS[this.filter].f); }
  /** the neighbours in the list are loaded ahead */ private beside() { const L = this.list, i = L.indexOf(this.own.body), n = L.length; return n < 3 ? L : [L[(i + 1) % n], L[(i + n - 1) % n]]; }
  /** another body keeps name, past and every colour it can show */
  private choose(body: string) {
    this.pickT = 0; if (!body || body === this.own.body) return; this.setOwn(otherBody(this.own, body, this.thrown)); this.mark(); if (this.sized.isConnected) this.sizes();
  }
  private step(d: 1 | -1) { const L = this.list, i = L.indexOf(this.own.body); this.choose(L[(i + d + L.length) % L.length]); sfx(this.c, 'slider'); }
  private throws = 0; /** the colours come from the dice: they go with the person, not with the next one */ private thrown = false;
  private random(): Own { this.thrown = true; return randomOwn(this.list, this.own?.body, this.throws++); }
  private faces: HTMLElement[] = []; private count = h('b');
  private mark() { const L = this.list; this.faces.forEach(e => { const on = e.dataset.body === this.own.body; cls(e, 'sel', on); e.setAttribute('aria-pressed', String(on)); if (on) e.scrollIntoView({ block: 'nearest' }); }); setL(this.count, `${Math.max(0, L.indexOf(this.own.body)) + 1} / ${L.length}`); }
  private sized = h('div.csized');
  /** height and build of the body on show: every person has a height of their own */
  private sizes() {
    const size = choice<number>(this.ui, { label: l('Estatura', 'Height'), items: FIVE.map(v => ({ v, t: heightOf(this.own.body, v) })), get: () => this.own.size, set: v => this.setOwn({ size: v }) }), build = choice<number>(this.ui, { label: l('Contextura', 'Build'), items: FIVE.map(v => ({ v, t: BUILDS[v + STEP] })), get: () => this.own.build, set: v => this.setOwn({ build: v }) }); size.dataset.shot = build.dataset.shot = 'cuerpo'; clear(this.sized).append(size, build);
  }
  private pBody() {
    const o = this.own, chips = h('div.cchips', { 'data-zone': '' }, (Object.keys(FILTERS) as Filter[]).map(k => h('button' + (k === this.filter ? '.sel' : ''), { 'data-nav': '', 'aria-pressed': String(k === this.filter), onclick: () => { this.filter = k; if (!this.list.includes(this.own.body)) this.choose(this.list[0]); sfx(this.c, 'tab'); this.draw(true); } }, bi(FILTERS[k].t))));
    this.faces = this.list.map(id => { const at = facePlace(id), e = h('button.cface', { 'data-nav': '', 'data-body': id, 'aria-label': tr(l(`${sexOf(id) === 'f' ? 'Mujer' : 'Hombre'}, ${BODIES[id].years} años`, `${sexOf(id) === 'f' ? 'Woman' : 'Man'}, ${BODIES[id].years}`)), style: { backgroundImage: `url(${FACES})`, backgroundSize: at.size, backgroundPosition: at.at }, onclick: () => { this.choose(id); sfx(this.c, 'ok'); } });
      /* keys and pad: the body follows the frame, a mouse only looks */ e.addEventListener('focused', () => { requestAnimationFrame(() => { if (this.ui.layers.focused === e && !(this.ui.layers as any).hot && e.dataset.body !== this.own.body) { this.pickId = id; this.pickT = .09; } }); }); return e; });
    const at = h('div.cstep', h('button', { 'data-nav': '', 'aria-label': tr(l('Anterior', 'Previous')), onclick: () => this.step(-1) }, '‹'), this.count, h('button', { 'data-nav': '', 'aria-label': tr(l('Siguiente', 'Next')), onclick: () => this.step(1) }, '›'), h('button.wide', { 'data-nav': '', 'data-dice': '', onclick: () => { const r = this.random(); this.setOwn(r, 'wave_01'); this.mark(); this.sizes(); sfx(this.c, 'ok'); } }, bi(l('Al azar', 'Surprise me'))),
      ...(['cara', 'busto', 'cuerpo'] as Shot[]).map(s => h('button', { 'data-nav': '', onclick: () => { this.studio.frame(s); sfx(this.c, 'slider'); } }, bi(s === 'cara' ? l('Cara', 'Face') : s === 'busto' ? l('Torso', 'Torso') : l('Entero', 'Full')))));
    const grid = h('div.cfaces.scroll', { 'data-zone': '' }, this.faces);
    this.sizes(); requestAnimationFrame(() => this.mark()); return [chips, at, grid, this.sized];
  }
  private pStyle() {
    if (this.who === 'own') return this.pOwnStyle();
    const p = this.p, S = SETS[this.lead], tone = (part: 'top' | 'bottom' | 'shoes') => [{ v: '', css: 'none', t: l('Original', 'Original') }, ...CLOTH[part].map(c => ({ v: c, css: c }))]; const at = () => S.find(s => s.c[0] === p.top && s.c[1] === p.bottom && s.c[2] === p.shoes)?.v ?? 'mio';
    const items = [...S.map(s => ({ v: s.v, t: s.t as Txt })), ...(at() === 'mio' ? [{ v: 'mio', t: l('Mi mezcla', 'My mix') as Txt }] : [])]; const set = choice<string>(this.ui, { label: l('Conjunto', 'Outfit'), items, get: at, set: v => { const s = S.find(x => x.v === v); if (!s) return; this.set({ top: s.c[0], bottom: s.c[1], shoes: s.c[2] }, 'adjust_clothes'); requestAnimationFrame(() => { if (this.isOpen && this.page === 2) this.draw(true); }); } }); set.dataset.shot = 'cuerpo';
    const part = (k: 'top' | 'bottom' | 'shoes') => (v: string) => { const was = at(); this.set({ [k]: v }, k === 'top' ? 'adjust_clothes' : undefined); if ((was === 'mio') !== (at() === 'mio') || was !== at()) requestAnimationFrame(() => { if (this.isOpen && this.page === 2) this.draw(true); }); };
    return [set, this.swatches(l('Casaca', 'Jacket'), 'busto', tone('top'), () => p.top, part('top')), this.swatches(l('Pantalón', 'Trousers'), 'cuerpo', tone('bottom'), () => p.bottom, part('bottom')), this.swatches(l('Zapatos', 'Shoes'), 'pies', tone('shoes'), () => p.shoes, part('shoes')),
      this.swatches(l('Cabello', 'Hair'), 'cara', Object.entries(HAIR).map(([v, x]) => ({ v, css: x.sw, t: x.t })), () => p.hair, v => this.set({ hair: v })), this.swatches(l('Piel', 'Skin'), 'cara', Object.entries(SKIN).map(([v, x]) => ({ v, css: x.sw })), () => p.skin, v => this.set({ skin: v })), this.tools(true)];
  }
  private pOwnStyle() {
    const o = this.own, b = BODIES[o.body], tone = (part: 'top' | 'bottom' | 'shoes') => [{ v: '', css: 'none', t: l('Original', 'Original') }, ...CLOTH[part].map(c => ({ v: c, css: c }))], part = (lb: Txt, k: 'top' | 'bottom' | 'shoes', shot: Shot) => b[k] ? this.swatches(lb, shot, tone(k), () => this.own[k], v => this.setOwn({ [k]: v })) : null, sk = skinsOf(o.body);
    return [part(l('Arriba', 'Top'), 'top', 'busto'), part(l('Abajo', 'Bottom'), 'bottom', 'cuerpo'), part(l('Zapatos', 'Shoes'), 'shoes', 'pies'),
      b.hair ? this.swatches(l('Cabello', 'Hair'), 'cara', Object.entries(HAIR).map(([v, x]) => ({ v, css: x.sw, t: x.t })), () => this.own.hair, v => this.setOwn({ hair: v })) : null, this.swatches(l('Piel', 'Skin'), 'cara', Object.entries(SKIN).filter(([v]) => sk.includes(v)).map(([v, x]) => ({ v, css: x.sw })), () => this.own.skin, v => this.setOwn({ skin: v })),
      !b.top && !b.bottom ? h('p.cnote', bi(l('Este uniforme conserva sus colores. Para vestirte de otro color, escoge un cuerpo de calle o de oficina.', 'This uniform keeps its colours. For other colours, choose a body in street or office clothes.'))) : null,
      h('p.cnote', bi(l('El corte de pelo viene con cada persona: si quieres otro, escoge otra cara.', 'Each person comes with their haircut: for another one, choose another face.'))), this.tools(true)].filter(Boolean) as HTMLElement[];
  }
  private pDetail() {
    const p = this.p, m = this.who === 'maca'; const det = choice<Detail>(this.ui, { label: l('Accesorios', 'Accessories'), items: (Object.keys(DETAILS) as Detail[]).map(v => ({ v, t: DETAILS[v] })), get: () => p.detail, set: v => this.set({ detail: v }) }); det.dataset.shot = 'cuerpo';
    const w0 = m ? ['#7a1924', '#d49a3a', '#1f7b80'] : ['#124954', '#e0a23b', '#d45422']; const weave = h('div.cweave', { 'data-zone': '' }, (Object.keys(WEAVES) as Weave[]).map(k => { const c = WEAVES[k].c, q = c ? [c[0], c[2], c[3]] : w0; return h('button' + (p.weave === k ? '.sel' : ''), { 'data-nav': '', 'data-shot': 'busto', 'aria-pressed': String(p.weave === k), onclick: () => { this.set({ weave: k }); sfx(this.c, 'ok'); this.draw(true); } }, h('i', { style: { '--a': q[0], '--b': q[1], '--d': q[2] } }), h('span', bi(WEAVES[k].t))); }));
    return [det, h('p.cnote', bi(m ? l('Escudo de ruta, brazalete, faja, canguro, pulsera, reloj y broche de chakana.', 'Route crest, armband, woven belt, hip pouch, bracelet, watch and chakana pin.') : l('Escudo de vuelo, brazalete, mosquetón con cinta, pulsera, altímetro y broche de chakana.', 'Flight crest, armband, carabiner with ribbon, bracelet, altimeter and chakana pin.'))), h('h3.sec', bi(l('Tejido', 'Weave'))), weave, this.tools(false)];
  }
  private tools(mix: boolean) {
    const any = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]; return h('div.ctools', mix ? h('button', { 'data-nav': '', 'data-shot': 'cuerpo', onclick: () => { if (this.who === 'own') { this.setOwn(mixed(this.own.body), 'adjust_clothes'); } else this.set({ top: any(CLOTH.top), bottom: any(CLOTH.bottom), shoes: any(CLOTH.shoes), hair: any(Object.keys(HAIR)), weave: any(Object.keys(WEAVES) as Weave[]) }, 'adjust_clothes'); sfx(this.c, 'ok'); this.draw(true); } }, bi(l('Sorpréndeme', 'Surprise me'))) : null,
      h('button', { 'data-nav': '', 'data-shot': 'cuerpo', onclick: () => { if (this.who === 'own') { this.setOwn({ hair: 'propio', skin: 'propio', top: '', bottom: '', shoes: '' }); sfx(this.c, 'back'); this.draw(true); return; } const p = this.p, d = plain(this.who); this.set({ ...d, name: p.name, nick: p.nick, origin: p.origin }); sfx(this.c, 'back'); this.draw(true); } }, bi(l('Volver al original', 'Back to the original'))));
  }
  // ------------------------------------------------------------ start
  private async begin(action: 'new' | 'roam') {
    if (this.going) return; const G: any = this.c.game, W: any = (this.c.player as any)?.wardrobe, I: Identity | undefined = W?.identity; if (!I) return; this.store(); const saves: SaveInfo[] = await G?.saves?.().catch(() => []) ?? []; if (!this.isOpen || this.going) return; const nm = this.label, own = this.who === 'own', w = this.lead;
    if (own && action === 'new' && await new Dialog(this.ui, l('La historia la viven Maca y Teo', 'The story belongs to Maca and Teo'), [{ t: l('Empezar con Maca', 'Start as Maca') }, { t: l('Todavía no', 'Not yet') }], l(`Tienen voz propia y la campaña abre con Maca. Entre un capítulo y otro, la ciudad es de ${nm}.`, `They have voices of their own, and the campaign opens with Maca. Between chapters the city is ${nm}’s.`)).ask() !== 0) return; if (!this.isOpen || this.going) return;
    if (action === 'new' && saves.some(s => s.slot === 0) && await new Dialog(this.ui, l('¿Empezar de cero?', 'Start from the beginning?'), [{ t: l('Empezar', 'Start') }, { t: l('Todavía no', 'Not yet') }], l('El guardado automático se escribirá de nuevo. Tus otros guardados se quedan como están.', 'The automatic save will be written over. Your other saves stay as they are.')).ask() !== 0) return;
    const old = action === 'roam' && saves.some(s => s.slot === ROAM_SLOT); if (old && await new Dialog(this.ui, l(`¿Entrar como ${nm}?`, `Enter as ${nm}?`), [{ t: l('Entrar', 'Enter') }, { t: l('Todavía no', 'Not yet') }], l('Tu modo libre sigue donde lo dejaste, con tu plata y tus cosas. Solo cambian el personaje y su aspecto.', 'Your free roam carries on where you left it, with your money and belongings. Only the character and their look change.')).ask() !== 0) return;
    if (!this.isOpen || this.going) return;
    /* Maca as she always was: the story starts without a character of its own */ if (this.fresh && action === 'new' && this.who === 'maca' && !this.origins && !LEADS.some(w => this.changed(w))) { this.going = true; I.disarm(); this.close(); this.start({ action }); this.after(); return; }
    this.going = true; this.el.inert = true; const other: Who = w === 'maca' ? 'teo' : 'maca'; I.arm({ v: 1, lead: w, maca: null, teo: null, ...(own ? { own: this.own, on: true } : {}), ...(!own || this.changed(w) ? { [w]: this.p } : {}), ...(this.changed(other) ? { [other]: this.me[other] } : {}) }, action === 'roam');
    if (action === 'roam' && !old) try { await W.enter(w); } catch (e) { console.error('[creator]', e); I.disarm(); this.going = false; this.el.inert = false; this.ui.toast('No se pudo preparar el personaje. Prueba otra vez.', 'The character could not be prepared. Please try again.', { kind: 'bad' }); return; }
    forget(); const c = this.c; arrival = c.events.once('identity', (e: any) => { arrival = null; if (e.roaming) /* before the landmarks around the first street announce themselves */ G.after(.2, () => { const o = e.own ? OWN_ORIGINS[e.origin as keyof typeof OWN_ORIGINS] : ORIGINS[e.origin as keyof typeof ORIGINS]; if (o) void G.hud.card({ title: { es: nm, en: nm }, sub: o.hook, dur: 6, kind: 'place' }); }); });
    /* the picture stays until the curtain has fallen: the title camera ends it */ this.close(); this.start({ action }); this.after();
  }
  /** the sheet is closed and gets no frames any more, the camera still circles for a second */
  private after() { let last = performance.now(); const tick = (n: number) => { if (!this.studio.body) return; this.studio.update(Math.min(.05, (n - last) / 1000)); last = n; requestAnimationFrame(tick); }; requestAnimationFrame(tick); }
}
