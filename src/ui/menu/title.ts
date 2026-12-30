/** Title: wordmark and a short menu over the living city. */
import { Stall } from '../stall';
import { RESCUE } from '../../core/settings';
import { TitleBudget } from './titleBudget';
import { observeTitle, subtitle } from '../../online/presence';
import { ROAM_SLOT } from '../../game/save';
import type { Ui } from '../index';
import type { TitleOpt, TitleResult } from '../api';
import { anim, bi, css, h, setL, text } from '../core/dom';
import { hhmm, l, tr, getLang, type L } from '../core/lang';
import { logo } from '../logo';
import { weatherName } from '../content/weather';
import { Fly, Sheet } from './kit';
import { SavesSheet, when } from './saves';
import { CreatorSheet, forget } from './creator';
import { chapterLine, chapterOf } from '../../game/ahora/chapters';
export class TitleSheet extends Sheet {
  pauses = false; private mark = logo(); private fly = new Fly(); private cap = h('div.cap'); private pl = h('b'); private pt = h('span'); private slow = 0; sound = null; get covers() { return true; }
  /** only while the city loads */ private wait = h('div.wait'); private pic: HTMLImageElement | null = null; private pct = h('b'); private what = h('span'); private mb = h('small'); private slowLine = h('p.slow'); private stall = new Stall(() => { const c = this.chosen; this.o.wait!.again(c ? { i: this.fly.items.indexOf(c.row as any), r: c.r } : null); }); private chosen: { row: HTMLElement; r?: TitleResult; f?: () => void; ok: boolean } | null = null; private t1 = 0; private b1 = 0; private lastP = -1;
  constructor(ui: Ui, private o: TitleOpt, private done: (r: TitleResult) => void) {
    super(ui, 'title', 'title'); this.wrap = true; /* only the creator hands a new character to a game */ (ui.c.player as any)?.wardrobe?.identity?.disarm(); forget(); const last = [...o.saves].sort((a, b) => b.when - a.when).find(s => !s.roaming && s.slot !== ROAM_SLOT); const F = this.fly, /* number of the row that begins with this word */ at = (es: string) => F.items.findIndex(b => !!b.querySelector(`b [data-es="${es}"]`));
    /* two big doors for whoever has just arrived: walk around, or the story. The rest stays below, smaller */
    if (o.canContinue && last) F.add(l('Continuar', 'Continue'), () => this.choose(0, { action: 'continue', slot: last?.slot }), { sub: (() => { const n = chapterOf(last), c = chapterLine(n, true); return n ? l(`${c.es}, ${when(last, 'es')}`, `${c.en}, ${when(last, 'en')}`) : l(`${last.title.es}, ${when(last, 'es')}`, `${last.title.en}, ${when(last, 'en')}`); })(), first: true, cl: 'door' });
    F.add(l('Pasear por Lima', 'Stroll through Lima'), () => this.choose(at('Pasear por Lima'), { action: 'roam' }), { sub: l('Camina y mira, sin apuro', 'Walk and look around, no rush'), cl: 'door' });
    /* a new game begins with who you are; the creator asks before it writes over a story */ F.add(l('Empezar la historia', 'Start the story'), () => this.choose(at('Empezar la historia'), undefined, () => new CreatorSheet(ui, r => this.go(r), true).open()), { sub: l(chapterLine(1, true).es, chapterLine(1, true).en), cl: 'door' });
    // One multiplayer row. Select the name for an immediate public game,
    // or move right for a private room and the code form.
    const slot = F.items.length;
    const meet = F.add(l('Jugar con otros', 'Play with others'), () => this.choose(slot, { action: 'online', room: 'plaza' }),
      { sub: l(...subtitle()), cl: 'door.meet' });
    const more = h('button.meet-more', { 'data-nav': '', onclick: () => void this.online(slot) },
      bi(l('Sala privada o código', 'Private room or code')));
    const group = h('div.meet-row', { role: 'group' }, meet, more);
    F.el.append(group);
    this.goneWith(observeTitle(() => this.isOpen && this.ui.layers.top === this,
      (es,en) => setL(meet.querySelector('small span')!, l(es,en))));
    F.add(l('Crear personaje', 'Create a character'), () => this.choose(at('Crear personaje'), undefined, () => new CreatorSheet(ui, r => this.go(r)).open()), { sub: l('Nombre, origen y estilo', 'Name, origin and style') });
    F.add(l('Rutas del Perú', 'Peru road trips'), () => location.assign('/?trip=routes&lang='+getLang()), { sub:l('13 rutas nuevas · Lima, Callao y Trujillo','13 new routes · Lima, Callao & Trujillo') });
    if (o.saves.length) F.add(l('Cargar', 'Load'), () => new SavesSheet(ui, 'load', s => this.choose(at('Cargar'), { action: 'load', slot: s })).open()); F.add(l('Ajustes', 'Settings'), () => ui.settings()); F.add(l('Créditos', 'Credits'), () => ui.credits());
    this.cap.append(this.pl, this.pt);
    if (o.wait) { this.el.classList.add('loading'); this.pic = h('img.still', { alt: '', decoding: 'async' }) as HTMLImageElement; this.pic.onerror = () => { this.pic!.style.visibility = 'hidden'; this.el.classList.add('bare'); }; this.pic.onload = () => { this.pic!.style.visibility = ''; this.el.classList.remove('bare'); }; this.el.append(h('div.sea_'), this.pic); this.wait.append(h('div.n', this.pct, h('i')), this.what, this.mb, this.slowLine, this.stall.el); }
    const light = h('a.light-mode', { href:'/?mobile=1&lang='+getLang(), onclick: (e: MouseEvent) => { (globalThis as any).cuenta?.(-256); (e.currentTarget as HTMLAnchorElement).href = '/?mobile=1&lang=' + getLang(); } }, bi(l('Versión ligera', 'Light version')));
    this.el.append(light); this.el.append(h('div.shade'), h('div.mk', this.mark.el, h('p', bi(l('Miraflores, Lima. Una ciudad entera al borde del mar.', 'Miraflores, Lima. A whole city at the edge of the sea.')))), this.fly.el, this.cap); if (o.wait) this.el.append(this.wait); this.hints([['nav', l('Moverse', 'Move')], ['ok', l('Elegir', 'Select')]]);
  }
  open() { super.open(); (globalThis as any).cuenta?.(-2); if (this.t === 0 && this.o.wait) this.kept(); if (this.t === 0) { void anim(this.mark.el, [{ opacity: 0, transform: 'translateY(2rem)' }, { opacity: 1, transform: 'none' }], 1.6); this.fly.items.forEach((b, i) => void anim(b, [{ opacity: 0, transform: 'translateX(-3rem)' }, { opacity: 1, transform: 'none' }], .6, { delay: 500 + i * 80 })); } }
  private go(r: TitleResult) { (globalThis as any).cuenta?.(-4); this.close(); this.done(r); }
  /** Starts at once when the city stands. Before that the choice is kept, starts by itself, and any other row changes it; the same row takes it back */
  private choose(i: number, r?: TitleResult, f?: () => void) {
    (globalThis as any).cuenta?.(-4);
    /* the counter's clock runs while a choice waits for the city, not while a sheet is being filled in */ const hold = () => (globalThis as any).cuenta?.(-20); if (f) { const open = f; f = () => { hold(); open(); }; }
    const w = this.o.wait, run = () => { if (f) f(); else this.go(r!); }; if (!w) { run(); return; }
    const row = this.fly.items[i], same = this.chosen?.row === row && this.chosen?.r?.slot === r?.slot;
    this.chosen?.row.classList.remove('picked'); if (same) { this.chosen = null; hold(); void w.pick(null); this.draw(); return; }
    const c: { row: HTMLElement; r?: TitleResult; f?: () => void; ok: boolean } = { row, r, f, ok: false }; this.chosen = c; row.classList.add('picked'); this.draw(); void w.pick(r).then(() => { c.ok = true; });
  }
  /** the room is chosen while the city loads; afterwards it is asked in the street, as ever */
  private async online(i: number) {
    const w = this.o.wait;
    if (this.chosen && w) { this.chosen.row.classList.remove('picked'); this.chosen = null; (globalThis as any).cuenta?.(-20); void w.pick(null); this.draw(); }
    if (!w || w.live) { this.choose(i, { action: 'online' }); return; }
    const { askRoom } = await import('../../online/ask');
    if (!this.isOpen || this.chosen || this.ui.layers.top !== this) return;
    const room = await askRoom(this.ui);
    if (room && this.isOpen) this.choose(i, { action: 'online', room });
  }
  private draw() {
    const w = this.o.wait!; const b = w.bytes(), m = Math.round(b / 1e6), M = Math.round(w.need / 1e7) * 10; /* most of the wait is the line, the rest is what the computer makes of it */ this.lastP = Math.max(this.lastP, Math.min(.99, .85 * Math.min(1, b / w.need) + .15 * w.p)); text(this.pct, `${Math.floor(this.lastP * 100)}`); css(this.wait.querySelector('i')!, 'transform', `scaleX(${this.lastP.toFixed(3)})`);
    this.wait.classList.toggle('going', !!this.chosen); this.stall.look(b + ' ' + w.p);
    setL(this.what, this.chosen ? l('Empieza solo cuando la ciudad esté lista', 'Starts by itself when the city is ready') : w.t ?? l('Llega la ciudad', 'The city is on its way'));
    setL(this.mb, m < M - 5 ? l(`${m} MB de la ciudad descargados, de unos ${M}`, `${m} MB of the city downloaded, of about ${M}`) : l(`${m} MB de la ciudad descargados`, `${m} MB of the city downloaded`));
    // the line is judged by what has really come through since the menu opened
    if (!this.t1) { this.t1 = performance.now(); this.b1 = b; } const s = (performance.now() - this.t1) / 1000, rate = Math.max((b - this.b1) / Math.max(1, s), ((navigator as any).connection?.downlink ?? 0) * 125e3); /* the menu is there while a slow computer has hardly begun to ask for files: what the browser knows of the line (up to 10 Mbit/s) counts too, or the line gets the blame */ if (s > 6 && b - this.b1 > 1e6 && this.lastP < .8) { const left = (w.need - b) / rate; const slow = left > 90; this.slowLine.classList.toggle('on', slow); if (slow) { const min = Math.max(2, Math.round(left / 60)); setL(this.slowLine, l(`Con tu conexión faltan unos ${min} minutos. La versión ligera empieza mucho antes.`, `About ${min} minutes to go on your connection. The light version starts much sooner.`)); this.el.querySelector('.light-mode')?.classList.toggle('now', slow); } }
  }
  /** the city is being built for one quality: when another one was chosen meanwhile it begins again with that one and keeps the choice of the menu */
  private quality() {
    const w = this.o.wait!, S = this.c.settings; if (!w.set || w.live || this.leaving || this.ui.layers.top !== this || S.q.tier === this.ui.tier0 && S.texture0 === S.user.textures) return;
    const c = this.chosen; this.leaving = true; w.again(c ? { i: this.fly.items.indexOf(c.row as any), r: c.r } : null);
  }
  private leaving = false;
  private kept() { let k: any = null; try { k = JSON.parse(sessionStorage.getItem('garua.keep') ?? 'null'); sessionStorage.removeItem('garua.keep'); } catch { } const b = k && this.fly.items[k.i]; if (!b) return; if (k.r) this.choose(k.i, k.r); else b.click(); }
  private watch = new TitleBudget();
  get step() { return this.watch.step; }
  /** Settings, Load and Credits lie over the same moving city and need its frames just as much. A kept choice and the creator do not wait for the title. */
  private showing() { return !this.chosen && !this.ui.layers.has('creator'); }
  idle() { return this.step === 3 && this.showing(); }
  private scale = 0;
  private light?: HTMLElement;
  sample(ms: number) {
    if (!this.watch.sample(ms, !document.hidden && this.showing())) return;
    const { gfx: g, engine } = this.c;
    if (this.step === 1) {
      this.scale = g.scale;
      g.scale = Math.min(g.scale, .55);
      this.offer();
    } else if (this.step === 2) {
      // applyQuality normally writes through to Settings. Give only the
      // renderer a temporary copy, never the settings or the learned mode.
      g.q = { ...g.q };
      void g.applyQuality(RESCUE).catch(err => engine.fail('title', err));
    } else { this.still(); return; }
    engine.fit();
  }
  private still() {
    this.watch.step = 3;
    if (this.pic) { this.pic.style.transition = 'none'; this.pic.style.opacity = '1'; }
    this.cap.hidden = true;
  }
  private offer() {
    if (this.light || this.c.settings.q.rescue) return;
    const b = this.light = h('button.light-mode.now.lighter', { 'data-nav': '', onclick: () => {
      const s = this.c.settings, low = s.q.tier === 'low';
      this.still();
      s.setTier(low ? 'rescue' : 'low');
      this.ui.quality();
      setL(b, low ? l('Gráficos: Mínimo. Cámbialo en Ajustes.', 'Graphics: Minimum. Change it in Settings.')
        : l('Gráficos: Rendimiento. Cámbialo en Ajustes.', 'Graphics: Performance. Change it in Settings.'));
      b.removeAttribute('data-nav');
      b.onclick = null;
      this.ui.layers.auto();
      setTimeout(() => b.remove(), 5500);
    } }, bi(l('¿Va lento? Gráficos ligeros', 'Running slow? Lighter graphics')));
    this.el.append(b);
  }
  /** Settings has just applied a real player choice. Never undo that choice. */
  manual() {
    const g = this.c.gfx;
    g.q = this.c.settings.q;
    if (this.scale) g.scale = g.q.renderScale;
    this.scale = 0;
    if (this.step !== 3) this.watch = new TitleBudget();
  }
  protected onClose() {
    const { engine, gfx: g, settings } = this.c;
    if (engine?.title !== this) return;
    engine.title = undefined;
    if (g.q !== settings.q) {
      g.q = settings.q;
      void g.applyQuality(g.q).catch(err => engine.fail('title', err));
    }
    if (this.scale) g.scale = this.scale;
    if (this.step) engine.fit();
  }
  private waiting() {
    const w = this.o.wait!; this.quality(); if (this.pic) { const u = w.still(); if (this.pic.getAttribute('src') !== u) this.pic.src = u; } this.draw();
    if (w.live) { if (this.c.engine) this.c.engine.title = this; this.el.classList.remove('loading'); this.el.classList.add('lives'); }
  }
  back() { }
  update(dt: number) {
    super.update(dt); this.mark.step(this.t); this.fly.update(dt, this.t); const c = this.chosen; if (c?.ok && this.ui.layers.top === this) { this.chosen = null; c.row.classList.remove('picked'); if (c.f) c.f(); else { this.go(c.r!); return; } }
    css(this.cap, 'opacity', this.t > 1.5 && (!this.o.wait || this.o.wait.live) ? '1' : '0'); if ((this.slow -= dt) > 0) return; this.slow = .25; if (this.o.wait && !this.el.classList.contains('lives')) { this.waiting(); if (!this.o.wait.live) return; } if (this.step === 3) return; const v = this.c.view.pos, n = this.ui.map.nameAt(v[0], v[2]), e: any = this.c.env; text(this.pl, n.zone || n.street || 'Miraflores'); setL(this.pt, l(`${hhmm(e.tod ?? 12)}, ${weatherName(e.weather).es.toLowerCase()}`, `${hhmm(e.tod ?? 12)}, ${weatherName(e.weather).en!.toLowerCase()}`)); void tr;
  }
}
