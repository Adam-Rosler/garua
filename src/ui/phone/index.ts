/** The phone: an original device and system of its own. Walks with you, frees the mouse, follows the clock and the sky of the game. */
import { orderFood } from '../../game/live/sabor'; import { openBusiness } from '../../game/live/negocio';
import type { Ui } from '../index';
import type { PhoneApi } from '../api';
import type { Layer } from '../core/layers';
import { anim, bi, clear, cls, css, fill, h, s, setL, show, text } from '../core/dom';
import { icon } from '../core/icons';
import { hhmm, l, tr, type L, type Txt } from '../core/lang';
import { onScale, unit } from '../core/scale';
import { sfx } from '../core/sound';
import { glyph } from '../core/binds';
import { dateOf } from '../content/almanac';
import { weatherIcon, weatherName } from '../content/weather';
import { face } from '../art/face';
import { Photos } from './photos';
import { Wall } from './wall';
import type { App } from './app';
import { MapApp, MessagesApp, ContactsApp } from './talk';
import { CameraApp, GalleryApp } from './camera';
import { JalooApp, RuteroApp, VuelaApp, BankApp } from './work';
import { NewsApp, RadioApp, WeatherApp } from './media';
import { PeopleApp, AgendaApp, SettingsApp } from './life';
import { VicioApp } from './vicio';
import '../css/phone.css';
export interface RingOpt { contact: string; name?: string; es?: string; en?: string; seed?: number; timeout?: number; onAnswer?(): void; onReject?(): void }
export class Phone implements PhoneApi, Layer {
  id = 'phone'; el = h('div.phone'); walk = true; cursor = true; pauses = false; wrap = true; isOpen = false; photos = new Photos(); /** lens of the camera app (read by the camera rig), vertical degrees */ fov = 58; wall: Wall;
  private case_ = h('div.case'); private glass = h('div.glass'); private bar = h('div.sb'); private bt = h('b'); private bb = h('span.bat'); private homeEl = h('div.home'); private clk = h('div.hc'); private dt = h('div.hd_'); private wx = h('div.hw'); private callB = h('div.incall'); private goal = h('button.hg', { 'data-nav': '' }); private grid = h('div.grid'); private heads = h('div.heads'); private callEl = h('div.call'); apps: App[]; private byId = new Map<string, App>(); private cur: App | null = null; private extra: Record<string, number> = {}; private banner = h('div.pban'); private bq: { who: string; seed: number; t: L; b: L; app: string; ic: string; arg?: string }[] = []; private bT = 0; private slow = 0; private ringing: { o: RingOpt; left: number; done: (v: boolean) => void; snd: any } | null = null; private inCall: { name: string; id: string; seed: number; t: number; auto: boolean; hush: number; el?: HTMLElement } | null = null; private onEl: HTMLElement | null = null; private last = 0; lastApp = 'home'; dark = false;
  constructor(public ui: Ui) {
    // Fit the complete 41 × 86 rem case as a unit, leaving space for the edge buttons.
    const fit = () => css(this.el, '--fit', String(Math.min(1, innerHeight / (910 * unit), innerWidth / (460 * unit))));
    onScale(fit); fit();
    this.wall = new Wall(ui.c); this.apps = [new MessagesApp(ui, this), new MapApp(ui, this), new CameraApp(ui, this), new ContactsApp(ui, this), new VicioApp(ui, this), new JalooApp(ui, this), new RuteroApp(ui, this), new VuelaApp(ui, this), new BankApp(ui, this), new NewsApp(ui, this), new RadioApp(ui, this), new WeatherApp(ui, this), new PeopleApp(ui, this), new GalleryApp(ui, this), new AgendaApp(ui, this), new SettingsApp(ui, this)]; for (const a of this.apps) this.byId.set(a.id, a);
    this.bar.append(this.bt, h('span.net', 'Ondafón', s('svg', { viewBox: '0 0 18 12' }, s('path', { d: 'M0 12v-3l3-.7V12zM5 12V7.200l3-.7V12zM10 12V5l3-.7V12zM15 12V2.700l3-.7V12z' }))), this.bb); const dock = h('div.dock'); this.apps.forEach((a, i) => { const ch = h('button.ai', { 'data-nav': '', onclick: () => this.launch(a.id, undefined, ch) }, h('span.chip', { style: { background: a.color[0], color: a.color[1] } }, icon(a.icon)), h('span.nm', bi(a.name)), h('i.bd')); (a as any).chip = ch; (i < 4 ? dock : this.grid).append(ch); });
    const food = h('button.ai', { 'data-nav':'', 'data-food':'', onclick:() => { const g:any = ui.c.game; if(g?.started) orderFood(g); } },
      h('span.chip',{ style:{background:'#ffb13b',color:'#411618'} },
        s('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.9,'stroke-linecap':'round','stroke-linejoin':'round'},
          s('path',{d:'M2 12h20M3.5 12c.7 5 3.7 7 8.5 7s7.8-2 8.5-7M8 21h8M7 9C10 6 5 6 8 3M12 9c3-3-2-3 1-6M17 9c3-3-2-3 1-6'}))),
      h('span.nm',bi(l('Pedir comida','Order food'))));
    this.grid.append(food);
    const shop = h('button.ai', { 'data-nav':'', 'data-shop':'', onclick:() => { const g:any = ui.c.game; if(g?.started) openBusiness(g); } },
      h('span.chip',{ style:{background:'#14483f',color:'#f7e9bf'} },
        s('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.9,'stroke-linecap':'round','stroke-linejoin':'round'},
          s('path',{d:'M3 9l2-5h14l2 5M3 9c0 3 4.500 3 4.500 0 0 3 4.500 3 4.500 0 0 3 4.500 3 4.500 0 0 3 4.500 3 4.500 0M5 12v5h14v-5M8 20.500a1.500 1.500 0 1 0 .1 0M16 20.500a1.500 1.500 0 1 0 .1 0'}))),
      h('span.nm',bi(l('Mi negocio','My business'))));
    this.grid.append(shop);
    this.goal.onclick = () => this.launch('agenda', undefined, this.goal); this.homeEl.append(this.wall.cv.el, this.clk, this.dt, this.wx, this.goal, this.grid, dock); this.glass.append(this.homeEl, this.bar, this.heads, this.callEl); this.case_.append(this.glass, s('svg', { viewBox: '0 0 410 860', class: 'crack' }, s('path', { d: 'M398 78L356 118L332 109M356 118L349 158L318 176M349 158L372 196L398 201M332 109L306 121', fill: 'none' }))); this.el.append(this.case_); ui.stage.append(this.el, this.banner, this.callB); this.banner.onclick = () => this.tap(); this.photos.describe = raw => this.describe(raw);
  }
  get app(): string | null { return this.isOpen ? this.cur?.id === 'camera' && (this.cur as CameraApp).front ? 'selfie' : this.cur?.id ?? 'home' : null; }
  get c() { return this.ui.c; }
  // ------------------------------------------------------------ open, close, move between apps
  open(app?: string) {
    const fresh = !this.isOpen; if (fresh) { if (this.ui.layers.paused) return; this.isOpen = true; this.ui.layers.push(this); show(this.el, true); sfx(this.c, 'phone'); this.last = -1; this.slow = 0; this.home_(true); void anim(this.case_, [{ transform: 'translateY(112%) rotate(7deg)' }, { transform: 'none' }], .42, { easing: 'cubic-bezier(.2,1,.3,1)' }); this.c.events.emit('phone', { open: true, app: app ?? 'home' }); const p = this.ui.hud_.s.p, w = 390 * unit, z = 500 * unit; this.ui.carto.warm({ x: p[0], z: p[2], ppm: 1.1 * unit, rot: 0, w, h: z, ox: w / 2, oy: z / 2 }, Math.min(2, devicePixelRatio || 1), this.dark ? 'sea' : 'press'); (this.c.player as any)?.ent?.play?.({ clip: 'phone_text', upper: true, loop: true, fade: .35 }); this.ui.hud_.phone = true; }
    if (app) { const [id, ...rest] = app.split('/'); if (id !== 'home') this.launch(id, rest.join('/') || undefined, undefined, fresh); }
  }
  close() { if (!this.isOpen) return; this.leaveApp(); this.isOpen = false; this.ui.layers.remove(this); sfx(this.c, 'close'); void anim(this.case_, [{ transform: 'none' }, { transform: 'translateY(112%) rotate(5deg)' }], .26, { easing: 'cubic-bezier(.6,0,.9,.4)' }).then(() => { if (!this.isOpen) show(this.el, false); }); this.c.events.emit('phone', { open: false, app: null }); const e: any = (this.c.player as any)?.ent; if (e?.playing && /phone_text/.test(e.playing)) e.stop?.(e.playing, .3); else e?.stop?.('phone_text', .3); this.ui.hud_.phone = false; }
  toggle() { if (this.ringing) { this.answer(); return; } if (this.isOpen) this.close(); else { const b = this.bT > 0 ? this.showing : null; this.open(b ? b.app + (b.arg ? '/' + b.arg : '') : undefined); if (b) this.hideBanner(); } }
  private leaveApp() { const a = this.cur; if (!a) return; this.cur = null; a.shut(); a.el.remove(); this.glass.className = 'glass'; cls(this.el, 'lens', false); this.cursor = true; this.look = true; }
  look = true; mask = undefined as Layer['mask']; scroll = () => this.cur?.id === 'map' ? null : this.cur ? this.cur.top?.el.querySelector<HTMLElement>('.scroll') ?? null : null; stick(x: number, y: number, dt: number, rx: number, ry: number, lt: number, rt: number) { (this.cur as any)?.stick?.(x, y, dt, rx, ry, lt, rt); } mouse?: Layer['mouse']; /** the camera is up: the whole screen is the viewfinder */ get lens() { return this.isOpen && this.cur?.id === 'camera'; }
  /** starts an app out of its icon; `still`: the phone itself is just coming up */
  launch(id: string, arg?: string, from?: HTMLElement, still = false) { const a = this.byId.get(id); if (!a) { this.home_(); return; } if (!this.isOpen) { this.open(id + (arg ? '/' + arg : '')); return; } const was = this.cur; if (was && was !== a) this.leaveApp(); this.cur = a; this.glass.className = 'glass a_' + id; this.lastApp = id; this.seen(id); this.homeEl.inert = true; const chip: HTMLElement = from ?? (a as any).chip, r = still ? null : chip.getBoundingClientRect(), g = still ? null : this.glass.getBoundingClientRect(); if (a.el.parentElement !== this.glass) this.glass.insertBefore(a.el, this.bar); a.open(arg); if (!still) sfx(this.c, 'tab'); this.onEl = (a as any).chip; if (id !== 'camera' && r && g?.width && g.height) void anim(a.el, [{ clipPath: `inset(${Math.max(0, r.top - g.top) * 100 / g.height}% ${Math.max(0, g.right - r.right) * 100 / g.width}% ${Math.max(0, g.bottom - r.bottom) * 100 / g.height}% ${Math.max(0, r.left - g.left) * 100 / g.width}% round 1rem)`, opacity: .3 }, { clipPath: 'inset(0 0 0 0 round 0)', opacity: 1 }], .28); this.refocus(); this.c.events.emit('phone', { open: true, app: id }); cls(this.bar, 'onapp', true); }
  home_(silent = false) { this.leaveApp(); this.homeEl.inert = false; cls(this.bar, 'onapp', false); if (!silent) sfx(this.c, 'back'); this.refocus(silent ? null : this.onEl); }
  refocus(e?: HTMLElement | null) { if (!this.isOpen) return; const L = this.ui.layers; if (L.top !== this) return; L.focused?.classList.remove('foc'); L.focused = null; L.auto(e); }
  back() { if (this.inCall && !this.cur) { this.close(); return; } if (this.cur) { if (this.cur.pop()) { sfx(this.c, 'back'); return; } this.home_(); return; } this.close(); }
  key(e: KeyboardEvent) { const a: any = this.cur; if (a?.key?.(e)) return true; if (this.ui.binds.codes('phone').includes(e.code)) { if (!e.repeat) this.toggle(); return true; } if (this.ui.binds.codes('pause').includes(e.code) && e.code !== 'Escape') { this.back(); return true; } }
  pad(b: number) { const a: any = this.cur; return a?.pad?.(b) || (b === 9 ? (this.close(), true) : undefined); }
  // ------------------------------------------------------------ notifications
  badge(app: string, n: number) { this.extra[app] = n; this.last = -1; }
  /** counts as unread until the app was opened */ private count(a: App) { return a.badge() + (this.extra[a.id] ?? 0); }
  seen(app: string) { if (this.extra[app]) { this.extra[app] = 0; this.last = -1; } }
  notify(o: { title: string | L; body: string | L; icon?: string; app?: string; from?: string; seed?: number }) {
    const app = o.app ?? 'messages'; if (this.isOpen && this.app === app && app !== 'contacts') { /* the open page shows it already */ if (app !== 'messages') sfx(this.c, 'receive'); return; } const T = (t: string | L) => typeof t === 'string' ? l(t) : t; const u: any = this.c.settings.user; const th = this.G?.phone?.threads?.find((x: any) => x.name === tr(o.title)); const q = { who: o.from ?? th?.id ?? '', seed: o.seed ?? th?.seed ?? 0, t: T(o.title), b: T(o.body), app, ic: o.icon ?? 'bell', arg: th && app === 'messages' ? th.id : undefined }; if (!th && this.byId.has(app) && app !== 'messages') this.extra[app] = (this.extra[app] ?? 0) + 1; this.last = -1; if (u.phoneBanners === false) return; this.bq.push(q); if (this.bq.length > 5) this.bq.shift();
  }
  private get G(): any { return this.c.game; } private showing: (typeof this.bq)[0] | null = null;
  private pump(dt: number) {
    if (this.bT > 0) { if ((this.bT -= dt) <= 0) this.hideBanner(); return; } if (!this.bq.length || this.ui.layers.paused || this.ui.hud_.cards.letter || this.ringing) return; const q = this.showing = this.bq.shift()!; this.bT = Math.min(8, 3.4 + tr(q.b).length * .035); sfx(this.c, 'notify'); this.ui.rumble(.12, .3, 120); const pic = q.who ? face(q.who, q.seed) : null; const app = this.byId.get(q.app); const chip = h('span.chip', { style: { background: app?.color[0] ?? '#0b1d20', color: app?.color[1] ?? '#ece2cc' } }, icon(q.ic === 'message' ? 'messages' : q.ic));
    if (this.isOpen) { const e = h('div.hup', pic ? h('span.fc', pic) : chip, h('div', h('b', bi(q.t)), h('p', bi(q.b)))); e.onclick = () => { this.launch(q.app, q.arg); e.remove(); }; this.heads.append(e); void anim(e, [{ transform: 'translateY(-130%)' }, { transform: 'none' }], .3); const T = this.bT; setTimeout(() => void anim(e, [{ transform: 'none' }, { transform: 'translateY(-140%)' }], .25).then(() => e.remove()), T * 1000); return; }
    fill(this.banner, pic ? h('span.fc', pic) : chip, h('div', h('b', bi(q.t)), h('p', bi(q.b))), glyph(this.ui.binds, this.c.input, 'phone')); this.strip(true); void anim(this.banner, [{ transform: 'translateX(115%)' }, { transform: 'none' }], .4, { easing: 'cubic-bezier(.2,1.2,.3,1)' });
  }
  private strip(on: boolean) { show(this.banner, on); this.ui.hud_.prompt.cover(this.banner, on); }
  private hideBanner() { this.bT = 0; this.showing = null; if (this.banner.classList.contains('on')) void anim(this.banner, [{ transform: 'none' }, { transform: 'translateX(115%)' }], .25).then(() => { if (this.bT <= 0 && !this.ringing) this.strip(false); }); }
  private tap() { const q = this.showing; if (!q) return; this.hideBanner(); this.open(q.app + (q.arg ? '/' + q.arg : '')); }
  // ------------------------------------------------------------ calls
  /** somebody rings; resolves true when answered */
  ring(o: RingOpt): Promise<boolean> { if (this.ringing) return Promise.resolve(false); return new Promise(res => { this.ringing = { o, left: o.timeout ?? 14, snd: sfx(this.c, 'ring', { loop: true }), done: v => { this.ringing?.snd?.stop?.(.1); this.ringing = null; this.strip(false); this.banner.classList.remove('ring'); this.drawCall(); res(v); if (v) o.onAnswer?.(); else o.onReject?.(); } }; const name = o.name ?? this.nameOf(o.contact); this.hideBanner(); this.showing = null; fill(this.banner, h('span.fc', face(o.contact, o.seed ?? this.seedOf(o.contact))), h('div', h('b', name), h('p', bi(o.es ? l(o.es, o.en) : l('Te está llamando', 'is calling you')))), h('div.ra', h('span', glyph(this.ui.binds, this.c.input, 'phone'), bi(l('Contestar', 'Answer'))))); this.banner.classList.add('ring'); this.strip(true); void anim(this.banner, [{ transform: 'translateX(115%)' }, { transform: 'none' }], .35); this.drawCall(); }); }
  private answer() { const r = this.ringing; if (!r) return; sfx(this.c, 'pickup'); this.startCall(r.o.contact, r.o.name ?? this.nameOf(r.o.contact), r.o.seed); this.inCall!.auto = true; r.done(true); }
  nameOf(id: string) { return this.G?.phone?.contacts?.find((x: any) => x.id === id)?.name ?? this.G?.phone?.threads?.find((x: any) => x.id === id)?.name ?? id; } seedOf(id: string) { return this.G?.phone?.contacts?.find((x: any) => x.id === id)?.seed ?? 1; }
  startCall(id: string, name = this.nameOf(id), seed = this.seedOf(id)) { this.inCall = { id, name, seed, t: 0, auto: false, hush: 0 }; fill(this.callB, face(id, seed), h('b', name), this.inCall.el = h('span', '0:00')); this.drawCall(); }
  endCall() { if (!this.inCall) return; this.inCall = null; show(this.callB, false); sfx(this.c, 'hangup'); this.drawCall(); this.refocus(); }
  /** no calls and no banners: a save was loaded */
  drop() { this.bq.length = 0; this.hideBanner(); this.ringing?.done(false); this.endCall(); }
  get calling() { return this.inCall?.id ?? null; }
  private drawCall() { const r = this.ringing, k = this.inCall; clear(this.callEl); show(this.callEl, !!(r || k)); if (r) this.callEl.append(face(r.o.contact, r.o.seed ?? this.seedOf(r.o.contact)), h('b', r.o.name ?? this.nameOf(r.o.contact)), h('p', bi(l('Llamada entrante', 'Incoming call'))), h('div.cb', h('button.no', { 'data-nav': '', onclick: () => this.ringing?.done(false) }, icon('hang')), h('button.yes', { 'data-nav': '', 'data-first': '', onclick: () => this.answer() }, icon('call')))); else if (k) this.callEl.append(face(k.id, k.seed), h('b', k.name), h('p.ct', ''), h('div.cb', h('button.no', { 'data-nav': '', 'data-first': '', onclick: () => { this.G?.phone?.hangUp?.(); this.endCall(); } }, icon('hang')))); this.refocus(); }
  /** the player dials somebody */
  async dial(id: string) { const P = this.G?.phone; if (!P?.call || this.inCall) return; this.startCall(id); try { await P.call(id); } catch (e) { console.error('[ui] call', e); } this.endCall(); }
  // ------------------------------------------------------------ camera
  async shoot(): Promise<string | null> { return (this.byId.get('camera') as CameraApp).shoot(); }
  describe(raw: any) { const s = this.ui.hud_.s, p = raw.pos ?? s.p, n = this.ui.map.nameAt(p[0], p[2]), e: any = this.c.env; const names: string[] = []; for (const x of raw.subjects ?? []) { const nm = typeof x === 'string' ? x : x?.name; if (nm && !names.includes(nm)) names.push(typeof nm === 'string' ? nm : tr(nm)); if (names.length > 5) break; } return { place: n.street, zone: n.zone, clock: hhmm(e.tod ?? 12), weather: e.weather ?? '', who: s.who, subjects: names }; }
  // ------------------------------------------------------------ frame
  update(dt: number) {
    this.pump(dt); (this.byId.get('jaloo') as JalooApp).watch(); const r = this.ringing; if (r && !this.ui.layers.paused) { r.left -= dt; this.ui.rumble(.2, .4, 80); if (r.left <= 0) { const o = r.o; r.done(false); this.notify({ title: o.name ?? this.nameOf(o.contact), body: l('Llamada perdida', 'Missed call'), icon: 'call', app: 'contacts', from: o.contact, seed: o.seed }); } } const K = this.inCall; if (K && !this.ui.layers.paused) { K.t += dt; const s = `${Math.floor(K.t / 60)}:${String(Math.floor(K.t % 60)).padStart(2, '0')}`, e = this.callEl.querySelector('.ct'); if (e) text(e, s); if (K.el) text(K.el, s); show(this.callB, !this.isOpen); /* scripted calls end when nobody has said anything for a while */ if (K.auto) { K.hush = this.ui.hud_.talk.talking || this.G?.phone?.calling ? 0 : K.hush + dt; if (K.hush > (K.t < 6 ? 5 : 2.6)) this.endCall(); } }
    if (!this.isOpen) return; const e: any = this.c.env; if ((this.slow -= dt) <= 0) { this.slow = .5; const tod = e.tod ?? 12, u: any = this.c.settings.user; text(this.bt, hhmm(tod)); const bat = Math.round(100 - ((tod - 7 + 24) % 24) * 3.5); css(this.bb, '--b', bat + '%'); cls(this.bb, 'low', bat < 25); this.dark = u.phoneTheme === 'dark' || u.phoneTheme !== 'light' && (tod < 6.3 || tod > 18.3); cls(this.el, 'dark', this.dark); cls(this.el, 'teo', this.ui.hud_.s.who === 'teo'); if (!this.cur) { this.wall.draw(this.glass.clientWidth, this.glass.clientHeight); text(this.clk, hhmm(tod)); setL(this.dt, dateOf(e.day ?? 1, e.year)); fill(this.wx, icon(weatherIcon(e.weather, tod)), `${Math.round(this.ui.hud_.s.temp)}°`, h('span', bi(weatherName(e.weather)))); const g: L | null = this.G?.goal ?? this.ui.hud_.notes.goal; cls(this.goal, 'on', !!g); if (g) fill(this.goal, h('span', bi(l('Ahora', 'Now'))), h('b', bi(g))); } }
    let sum = 0; for (const a of this.apps) sum = sum * 31 + this.count(a); if (sum !== this.last) { this.last = sum; for (const a of this.apps) { const n = this.count(a), d = (a as any).chip.lastChild as HTMLElement; text(d, n ? (n > 99 ? '99+' : n) : ''); show(d, n > 0); } } this.cur?.update(dt);
  }
  /** picture of the wallpaper choice: 'sky' or a photo id */
  async setWall(id: string | null) { const url = id ? await this.photos.url(id) : null; this.wall.setPhoto(url); this.wallId = url ? id : null; } wallId: string | null = null;
  save() { return { wall: this.wallId, extra: this.extra, news: (this.byId.get('news') as NewsApp).save() }; } load(d: any) { this.extra = d?.extra ?? {}; this.last = -1; void this.setWall(d?.wall ?? null); (this.byId.get('news') as NewsApp).load(d?.news); }
}
export type { Txt };
