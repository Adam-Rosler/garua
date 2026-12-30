/** ctx.ui – the whole interface. Contract: docs/runtime/ui.md, types: api.ts */
import type { Ctx, Interaction, System, V3Like } from '../core/types';
import type { PanelSession, SaveInfo } from '../game/types';
import { ROAM_SLOT } from '../game/save';
import type { AskOpt, BlipDef, Blip, ChooseItem, MissionEnd, RaceInfo, TitleOpt, TitleResult, ToastOpt, UiApi } from './api';
import { Binds, glyph } from './core/binds';
import type { Action } from '../core/input';
import { Layers } from './core/layers';
import { h, setMotion } from './core/dom';
import { getLang, l, setLang, tr, type L, type Txt } from './core/lang';
import { fonts, setTextScale, setUserScale } from './core/scale';
import { knownSounds } from './core/sound';
import { Carto } from './map/data';
import { Blips, clearSprites } from './map/blips';
import { Gps } from './map/gps';
import { MapScreen } from './map/full';
import { Hud } from './hud';
import { resetVars } from './hud/top';
import { Dialog, NO, YES, type Sheet } from './menu/kit';
import { SettingsSheet } from './menu/settings';
import { PauseSheet } from './menu/pause';
import { NotebookSheet } from './menu/notebook';
import { SavesSheet, real } from './menu/saves';
import { TitleSheet } from './menu/title';
import { CreditsSheet } from './menu/credits';
import { PanelSheet } from './menu/panel';
import { ChooseSheet, KeypadSheet, ReadSheet, ResultSheet } from './menu/small';
import { Fan } from './menu/fan';
import { PhotoSheet } from './menu/photo';
import { Phone } from './phone';
import { Live } from './live';
import { Loading } from './loading';
import { showFatal } from './fatal';
/** automated runs keep the mouse free and never pause by themselves */
const robot = navigator.webdriver === true;
export class Ui {
  binds: Binds; layers: Layers; carto: Carto; blips: Blips; gpsr: Gps; hud_: Hud; map: MapScreen; phone: Phone; fan: Fan; live: Live; root: HTMLElement; stage = h('div.lay'); sheets = new Set<Sheet>(); private dev = 'kb'; /** settings show the HUD as a sample */ demo = false; /** the player is in the city (not on the title screen) */ started = false; perf = { avg: 0, max: 0, n: 0 }; private pauseS: PauseSheet | null = null; private photoS: PhotoSheet | null = null; private hold = 0; private snd = 0; private lockT = 0; /** quality the city was built with */ tier0: string;
  constructor(public c: Ctx) {
    void fonts(); this.tier0 = c.settings.q.tier; this.root = c.uiRoot; this.root.append(this.stage); this.binds = new Binds(c.input); this.layers = new Layers(c, this.binds); this.carto = new Carto(); this.blips = new Blips(c); this.gpsr = new Gps(c, this.carto, this.blips); this.hud_ = new Hud(c, this.binds, this.layers, this.carto, this.blips, this.gpsr, this.stage); this.map = new MapScreen(c, this.layers, this.carto, this.blips, this.gpsr, this.hud_.s); this.stage.append(this.map.el); this.phone = new Phone(this); this.phone.photos.onAdd = (_m, th) => this.photoS?.proof(th); this.fan = new Fan(this); this.live = new Live(this); this.apply();
    if ((c.gfx as any)?.t) void import('../gfx/gpu').then(m => { m.onDeviceLost.f = why => this.dark(why); });
    this.layers.onLostLock = () => { const t = this.layers.top; if (t) { if (t.cursor === false) t.back?.(); } else if (this.started) this.pause(true); }; const away = () => { if (this.started && !robot && !this.layers.paused && !this.photoS) this.pause(true); }; addEventListener('blur', away); document.addEventListener('visibilitychange', () => { if (document.hidden) away(); });
  }
  /** the graphics card is gone: the city stands still and falls silent, the game writes itself down, the page that explains it gets every key */
  private dark(why: string) { const L = this.layers; L.lockWanted = false; this.c.canvas.blur?.(); L.push({ id: 'fatal', el: h('div'), pauses: true, nav: false, quiet: true }); L.off = true; try { this.c.audio?.radio?.set?.(-1); } catch { } showFatal(new Error('device lost: ' + why), { mid: this.started, saved: this.started ? this.keep() : null }); }
  /** one last automatic save; says what "continue" will bring back */
  private async keep() {
    const G: any = this.c.game, t0 = Date.now();
    if (!G?.save || !G.saves || G.visiting || G.temporaryRoom) return null;
    const roaming = G.autoSlot === ROAM_SLOT;
    const attempt = async () => {
      await G.save(0);
      const s = (await G.saves() as SaveInfo[]).filter(x => !x.temporary &&
        (roaming ? x.slot === ROAM_SLOT : !x.roaming && x.slot !== ROAM_SLOT)).sort((a, b) => b.when - a.when)[0];
      if (!s) return null;
      const d = real(s.when);
      if (s.when < t0 - 50) return l(`Tu último boleto guardado es del ${d.es}.`, `Your last saved ticket is from ${d.en}.`);
      return roaming ? l('Tu partida quedó guardada. «Modo libre» te trae de vuelta aquí.', 'Your game was saved. “Free roam” brings you back here.')
        : l('Tu partida quedó guardada. «Continuar» te trae de vuelta aquí.', 'Your game was saved. “Continue” brings you back here.');
    };
    return Promise.race([attempt().catch(() => null), new Promise<null>(r => setTimeout(() => r(null), 6000))]);
  }
  /** settings.user → everything that depends on it */
  apply() { const u: any = this.c.settings.user; if (getLang() !== u.lang) setLang(u.lang); setUserScale(u.uiScale ?? 1); setTextScale(u.textScale ?? 1); const R = document.documentElement, st = R.style; st.setProperty('--ss', String(u.subSize ?? 1)); st.setProperty('--sb', String(u.subBg ?? .5)); for (const k of ['prot', 'deut', 'trit']) R.classList.toggle(k, u.colour === k); R.classList.toggle('contrast', !!u.contrast); setMotion(u.motion !== false); resetVars(); clearSprites(); this.hud_.mode = u.hudMode ?? 'full'; this.hud_.con.rotate = u.mapRotate !== false; this.binds.load(u.keys); }
  /** change one setting: stored, applied, announced */
  set(key: string, value: any) { (this.c.settings.user as any)[key] = value; this.store(); this.apply(); this.c.events.emit('settings', { key, value }); }
  /** writes the settings; a quality found by the benchmark is not written down, so it stays automatic */
  store() { this.c.settings.save(); }
  /** graphics values changed */
  quality() { const G: any = this.c.gfx, q = this.c.settings.q; if (G.applyQuality) Promise.resolve(G.applyQuality(q)).catch(e => console.warn('[ui] picture quality', e)); else if (!q.dynamicRes && typeof G.scale === 'number' && G.t && Math.abs(G.scale - q.renderScale) > .01) { G.scale = q.renderScale; G.resize?.(G.t.ow, G.t.oh); } this.c.events.emit('settings', { key: 'quality', value: q.tier }); }
  /** only the uppermost full sheet is visible */
  restack() { let hide = false; for (const s of [...this.sheets].reverse()) { s.el.classList.toggle('under', hide); if (s.solo) hide = true; } }
  actionGlyph(a: Action) { return glyph(this.binds, this.c.input, a); }
  rumble(strong: number, weak: number, ms: number) { const k = (this.c.settings.user as any).vibration ?? 1; if (k > 0 && this.c.input.lastDevice === 'pad') (this.c.input.pad as any)?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strong * k), weakMagnitude: Math.min(1, weak * k) })?.catch?.(() => { }); }
  get log() { return this.live.log; } get paused() { return this.layers.paused; } /** a layer has the controls (the photo mode leaves them to the camera rig) */ get busy() { return this.layers.stack.some(q => !q.soft && q !== (this.photoS as any)); }
  /** the player takes over: mouse is captured, HUD comes up */
  play() { this.started = true; this.hud_.want = true; if (!robot) { this.layers.lockWanted = true; this.layers.sync(); } }
  // ------------------------------------------------------------ screens
  settings(page?: string) { new SettingsSheet(this).open(page); }
  private creditsSheet: CreditsSheet | null = null;
  async credits() {
    // Show the final score first. Loading another save or leaving the
    // game while the result is up must not open credits in the new game.
    const result = this.end_;
    if (result?.isOpen) {
      await result.closed$;
      if (result !== this.end_ || !this.started || this.busy) return;
    }
    if (this.creditsSheet?.isOpen) return this.creditsSheet.closed$;
    const sheet = this.creditsSheet = new CreditsSheet(this);
    sheet.open();
    await sheet.closed$;
    if (this.creditsSheet === sheet) this.creditsSheet = null;
  }
  private clearEnding() {
    this.end_?.leave();
    this.end_ = null;
    this.creditsSheet?.close();
    this.creditsSheet = null;
  }
  notebook(tab = 0) { new NotebookSheet(this, tab).open(); }
  saves(mode: 'save' | 'load' = 'load') { new SavesSheet(this, mode).open(); }
  pause(on = !this.pauseS) { if (on) { if (this.pauseS || this.layers.paused || !this.started && this.c.game) return; if (this.phone.isOpen) this.phone.close(); this.fan.close(false); const p = this.pauseS = new PauseSheet(this); void p.closed$.then(() => { this.pauseS = null; }); p.open(); } else { for (const q of [...this.sheets]) if (q.id !== 'panel' && q.id !== 'title' && q.id !== 'result') q.close(); this.pauseS = null; } }
  title(o: TitleOpt): Promise<TitleResult> { this.clearEnding(); return new Promise(res => { this.started = false; this.layers.lockWanted = false; void Loading.done(); new TitleSheet(this, o, res).open(); }); }
  loading(o: { p: number; es: string; en: string }) { Loading.step(o.p, l(o.es, o.en)); }
  panel(s: PanelSession): Promise<void> { return new PanelSheet(this, s).run(); }
  choose(title: Txt, items: ChooseItem[]): Promise<number> { return new ChooseSheet(this, title, items).ask(); }
  async confirm(o: { es: string; en?: string; yes?: L; no?: L; danger?: boolean; body?: Txt }): Promise<boolean> { return await new Dialog(this, l(o.es, o.en), [{ t: o.yes ?? YES, danger: o.danger }, { t: o.no ?? NO }], o.body).ask() === 0; }
  read(o: { title: Txt; body: Txt; by?: string; kind?: 'book' | 'note' | 'news'; section?: Txt; date?: Txt; photo?: string; motif?: string }): Promise<void> { const s = new ReadSheet(this, o), p = s.closed$; s.open(); return p; }
  keypad(o: { es: string; en?: string; len: number }): Promise<string | null> { return new KeypadSheet(this, o).ask(); }
  missionEnd(o: MissionEnd): Promise<'ok' | 'retry' | 'quit' | 'skip'> { this.end_?.leave(); const s = this.end_ = new ResultSheet(this, o); return s.ask(); } private end_: ResultSheet | null = null;
  /** the fan of things; opened by code it stays until wheel(false) or a choice */
  wheel(on: boolean) { if (on && !this.fan.allowed) { this.fan.close(false); return; } this.fan.sticky = on; if (on) this.fan.open(); else this.fan.close(); }
  photoMode(on = !this.photoS) { const cam: any = this.c.camera; if (!cam?.photo || on === !!this.photoS) return; if (cam.free?.toggle) cam.free.toggle(on); else { cam.photo.active = on; this.photo_(on); } if (cam.photo.active !== !!this.photoS) this.photo_(cam.photo.active); }
  /** follows the photo mode of the camera rig */
  photo_(on: boolean) { if (on === !!this.photoS) return; this.hud_.photo = on; if (on) { if (this.phone.isOpen) this.phone.close(); const s = this.photoS = new PhotoSheet(this); void s.closed$.then(() => { this.photoS = null; this.hud_.photo = false; }); s.open(); } else { this.photoS!.ended(); this.photoS = null; } }
  // ------------------------------------------------------------ frame
  update(dt: number) {
    const t0 = performance.now(), c = this.c, raw = Math.min(.1, c.time.raw || dt), I = c.input, L = this.layers; L.update(raw); const dv = I.lastDevice; for (const q of [...this.sheets]) { if (dv !== this.dev) q.device(); q.update(raw); } this.dev = dv;
    if (L.stack.every(q => q.soft)) { if (this.started || !c.game) { const go = I.pressed('pause') ? () => this.pause(true) : I.pressed('map') ? () => void this.map.open() : I.pressed('phone') ? () => this.phone.toggle() : null; if (go) { this.end_?.leave(); go(); } } if (I.held('wheel') && this.started !== false && !L.stack.length && this.fan.allowed) { if ((this.hold += raw) > .13) this.fan.open(); } else this.hold = 0; } else if (this.fan.isOpen && !this.fan.sticky && !I.held('wheel')) { this.fan.close(); this.hold = 0; }
    this.gpsr.update(raw, this.hud_.s); this.hud_.covered = this.map.isOpen || this.phone.lens || !this.demo && [...this.sheets].some(q => q.covers); this.hud_.demo = this.demo; this.hud_.update(raw); this.map.update(raw); const G: any = c.gfx; if (G && 'hold' in G && G.hold !== this.map.solid) G.hold = this.map.solid; /* the card rests while the map covers the city */ this.phone.update(raw); this.fan.update(raw); this.live.update(raw);
    if ((this.snd -= raw) <= 0) { this.snd = 2; const ids = (c.audio as any)?.ids?.(); if (ids && (ids.size ?? ids.length) > 0) { knownSounds(ids); this.snd = 1e9; } } if (L.lockWanted && !I.locked && !robot && !L.stack.some(q => q.cursor !== false) && (this.lockT += raw) > 1.5 && document.hasFocus() && (navigator as any).userActivation?.isActive) { this.lockT = 0; I.lock(); }
    const ms = performance.now() - t0, P = this.perf; P.n++; P.avg += (ms - P.avg) / Math.min(P.n, 240); if (P.n > 60) P.max = Math.max(P.max * .999, ms);
  }
  // ------------------------------------------------------------ HUD calls
  toast(es: string, en?: string, o?: ToastOpt) { if (o?.title?.es?.startsWith('Postal: ')) return; /* the postcard itself says it (live.ts) */ this.hud_.notes.toast(es, en, o); } subtitle(who: string, es: string, en: string, dur: number) { if (!this.c.game?.cine?.active) this.hud_.talk.subtitle(who, es, en, dur); }
  speech(o: any) {
    // In a cutscene the camera follows one actor at a time. A lingering line
    // from the reverse angle can otherwise cover the new speaker's face.
    if (this.c.game?.cine?.active) this.hud_.talk.silence();
    this.hud_.talk.subtitle(o.who, o.es, o.en, o.dur, o.color);
  } hush() { this.hud_.talk.silence(); } notify(o: { title: string | L; body: string | L; icon?: string; app?: string; from?: string }) { this.phone.notify(o); }
  objective(es: string | null, en?: string) { this.hud_.notes.setGoal(es, en); } card(o: any) { this.end_?.leave(); return this.hud_.cards.show(o); } prompt(i: Interaction | null) { this.hud_.setPrompt(i); } blip(o: BlipDef): Blip { return this.blips.add(o); } gps(t: V3Like | null) { this.gpsr.target = t; } fade(to: number, s: number) { return this.hud_.cards.fade(to, s); }
  ask(o: AskOpt) { return this.hud_.talk.ask(o); } timer(o: any) { this.hud_.top.timer(o); } progress(o: any) { this.hud_.top.progress(o); } race(o: RaceInfo | null) { this.hud_.top.race(o); } count(n: number, es?: string, en?: string) { this.hud_.top.count(n, es, en); } hit(k: any) { this.hud_.ret.hit(k); } damageFrom(p: V3Like, n: number) { this.hud_.damageFrom(p, n); } mini(o: any) { this.hud_.mini(o); }
  hud(on: boolean) { this.hud_.want = on; } letterbox(on: boolean, o?: { skip?: () => void }) { if (on) { this.hold = 0; this.fan.close(false); this.end_?.leave(); } this.hud_.cards.letterbox(on, o?.skip, this.hud_.skipHint); this.hud_.talk.el.classList.toggle('cine', on); if (on && this.phone.isOpen) this.phone.close(); } lang(es: string, en?: string) { return tr(l(es, en)); }
  // ------------------------------------------------------------ saved with the game
  save() { return { v: 1, seen: [...this.map.discovered], way: this.map.waypoint, log: this.live.save(), phone: this.phone.save(), coach: this.hud_.coach.save() }; }
  /** nothing of the old situation stays on screen: notices, cards, voices, choices, clocks, calls */
  wipe() { this.clearEnding(); this.hold = 0; this.fan.close(false); const H = this.hud_; H.notes.clear(); H.coach.clear(); H.cards.clear(); H.talk.silence(); H.talk.drop_(); H.top.timer(null); H.top.progress(null); H.top.race(null); H.mini(null); H.setPrompt(null); this.gpsr.target = null; this.phone.drop(); }
  load(d: any) { this.wipe(); this.map.discovered.clear(); for (const k of d?.seen ?? []) this.map.discovered.add(k); this.map.setWaypoint(d?.way ?? null); this.live.load(d?.log); this.phone.load(d?.phone); this.hud_.coach.load(d?.coach); }
}
export default (c: Ctx): System => { const ui = new Ui(c); (c as any).ui = ui as unknown as UiApi; return { name: 'ui', lateUpdate(dt) { ui.update(dt); } }; };
export type { ChooseItem, MissionEnd, TitleOpt, TitleResult, Txt };
