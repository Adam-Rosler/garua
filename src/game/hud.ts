// One place that talks to ctx.ui. Everything works without a UI (tests, partial scenes): calls become no-ops and questions take their default answer.
import type { Entity, V3Like } from '../core/types'; import type { Game } from './game'; import type { L, PanelSession } from './types'; import { Cancelled, Flow } from './flow'; import { sight } from './sight';
export interface Blip { pos: any; icon: string; label?: any; remove(): void }
export type AskOption = L & { mood?: 'calm' | 'tense' | 'funny' | 'warm'; disabled?: boolean };
export class Hud {
  goalText: L | null = null; /** how a headless test answers questions: returns an option index */ answer: ((q: string, options: L[]) => number) | null = null;
  private fadeV = 0; private veil: HTMLElement | null = null; letter = false;
  constructor(private g: Game) { }
  private get ui(): any { return this.g.ctx.ui; }
  goal(t: L | null) { if (t && this.goalText && t.es === this.goalText.es) return; this.goalText = t; const u = this.ui; if (u?.objective) u.objective(t ? t.es : null, t?.en); this.g.ctx.events.emit('objective', t ?? null); }
  toast(t: L, o?: { kind?: string; icon?: string; title?: L; dur?: number }) { this.ui?.toast?.(t.es, t.en, o); }
  notify(title: string, body: L, icon = 'message', app = 'messages') { const u = this.ui; if (!u) return; if (u.notify) u.notify({ title, body: u.lang?.(body.es, body.en) ?? body.es, icon, app }); else u.toast?.(`${title}: ${body.es}`, `${title}: ${body.en}`); }
  card(o: { title: L; sub?: L; dur?: number; kind?: string }): Promise<void> { const u = this.ui; if (!u?.card) return Promise.resolve(); return Promise.resolve(u.card({ title: this.t(o.title), sub: o.sub ? this.t(o.sub) : undefined, dur: o.dur, kind: o.kind })).catch(() => { }); }
  t(l: L) { return this.ui?.lang?.(l.es, l.en) ?? (this.g.ctx.settings?.user?.lang === 'en' ? l.en : l.es); }
  timer(o: { t: number; total: number } & L | null) { this.ui?.timer?.(o); }
  bar(o: { v: number; danger?: boolean } & L | null) { this.ui?.progress?.(o); }
  race(o: any) { this.ui?.race?.(o); } count(n: number, t?: L) { this.ui?.count?.(n, t?.es, t?.en); }
  mini(id: string | null, el?: HTMLElement) { const u = this.ui; if (u?.mini) u.mini(id && el ? { id, el } : null); else if (el && this.g.ctx.uiRoot) { if (id) this.g.ctx.uiRoot.appendChild(el); } if (!id && el?.parentElement === this.g.ctx.uiRoot) el.remove(); }
  blip(o: { pos: V3Like | (() => V3Like); icon: string; color?: string; label?: L | string; route?: boolean; prio?: number; dist?: number }): Blip { const b = this.ui?.blip?.(o); return b ?? { ...o, remove() { } } as Blip; }
  gps(p: V3Like | null) { this.ui?.gps?.(p); }
  speech(who: string, t: L, dur: number, color?: string) { const u = this.ui; if (!u || this.g.ctx.settings?.user?.subtitles === false) return; if (u.speech) u.speech({ who, es: t.es, en: t.en, dur, color }); else u.subtitle?.(who, t.es, t.en, dur); }
  /** drop the subtitle that is on screen (line skipped, scene skipped) */ hush() { const u = this.ui; u?.hush?.(); }
  /** conversation choice in the world; no pause */
  async ask(f: Flow, q: L, options: AskOption[], o: { who?: string; timeout?: number; fallback?: number; label?: string } = {}): Promise<number> {
    const live = options.map((x, i) => x.disabled ? -1 : i).filter(i => i >= 0), def = o.fallback ?? live[0] ?? 0, key = o.label ?? q.es;
    if (this.answer) { await f.frame(); const a = this.answer(key, options); return options[a] && !options[a].disabled ? a : def; }
    const u = this.ui; if (!u?.ask && !u?.choose) { await f.sleep(.2); return def; }
    let r: number | null = null; const p: Promise<number> = u.ask ? u.ask({ who: o.who ?? '', es: q.es, en: q.en, options, timeout: o.timeout, fallback: def }) : u.choose(this.t(q), options.map(x => ({ es: x.es, en: x.en, disabled: x.disabled })));
    p.then(v => { r = typeof v === 'number' ? v : def; }, () => { r = def; }); f.defer(() => { if (r === null) this.unask(); }); await f.step('choice', f.until(() => r !== null, 'ask'), { do: 'script', tick: () => { } }); return r! >= 0 && options[r!] ? r! : def;
  }
  /** the question is not on the table any more */ unask() { const u = this.ui; u?.hud_?.talk?.drop_?.(); }
  /** pausing list; −1 = cancelled */
  async choose(title: L, items: (L & { detail?: string; price?: number; disabled?: boolean })[]): Promise<number> { if (this.answer) return this.answer(title.es, items); const u = this.ui; if (!u?.choose) return items.findIndex(i => !i.disabled); return await u.choose(this.t(title), items); }
  async confirm(t: L, yes?: L, no?: L, danger = false): Promise<boolean> { if (this.answer) return this.answer(t.es, [yes ?? { es: 'Sí', en: 'Yes' }, no ?? { es: 'No', en: 'No' }]) === 0; const u = this.ui; if (u?.confirm) return await u.confirm({ es: t.es, en: t.en, yes, no, danger }); return (await this.choose(t, [yes ?? { es: 'Sí', en: 'Yes' }, no ?? { es: 'No', en: 'No' }])) === 0; }
  async read(title: L, body: L, by?: string, kind: 'book' | 'note' | 'news' = 'note') { const u = this.ui; if (this.answer || !u?.read) return; await u.read({ title, body, by, kind }); }
  /** a counter, wardrobe, garage, bank … */
  async panel(s: PanelSession) {
    const u = this.ui; if (this.answer) { this.answer('panel:' + s.id, []); s.close(); return; } if (u?.panel) { await u.panel(s); if (s.open) s.close(); return; } if (!u?.choose) { s.close(); return; }
    while (s.open) { const flat = s.tabs.flatMap(t => t.items.map(i => ({ t, i }))); const r = await u.choose(`${s.title}`, flat.map(({ i }) => ({ es: i.name.es, en: i.name.en, detail: i.tag ? this.t(i.tag) : i.desc ? this.t(i.desc) : undefined, price: i.price, disabled: !!i.disabled }))); if (r < 0) break; const x = await s.pick(flat[r].i.id); if (x?.msg) this.toast(x.msg, { kind: x.ok ? 'good' : 'bad' }); if (x?.close) break; } if (s.open) s.close();
  }
  async missionEnd(o: { passed: boolean; title: L; reason?: L; reward?: number; stats?: { label: L; value: string }[]; canSkip?: boolean; respect?: number }): Promise<'ok' | 'retry' | 'quit' | 'skip'> {
    const u = this.ui; if (this.answer || !u) return o.passed ? 'ok' : 'retry'; if (u.missionEnd) return (await u.missionEnd(o)) ?? 'ok'; await this.card({ title: o.title, sub: o.passed ? undefined : o.reason, dur: 4, kind: o.passed ? 'passed' : 'failed' }); if (o.passed) return 'ok'; const opts = [{ es: 'Reintentar', en: 'Retry' }, ...(o.canSkip ? [{ es: 'Saltar esta parte', en: 'Skip this part' }] : []), { es: 'Dejarlo por ahora', en: 'Leave it for now' }]; const r = await this.choose(o.title, opts); return r <= 0 ? 'retry' : opts.length === 3 && r === 1 ? 'skip' : 'quit';
  }
  cinema(on: boolean, skip?: () => void) { this.letter = on; const u = this.ui; if (!u) return; if (u.letterbox) u.letterbox(on, on && skip ? { skip } : undefined); else { u.cinema?.(on, skip ? { skip } : undefined); if (!u.cinema) u.hud?.(!on); } }
  private fadeId = 0;
  get fadeSerial() { return this.fadeId; }
  /** Only the script that owns the current transition can uncover the world.
   * A superseded stage must never undo a newer load, death or cutscene. */
  releaseFade(serial: number, duration = .25): Promise<void> {
    return serial === this.fadeId && this.fadeV > 0 ? this.fade(null, 0, duration) : Promise.resolve();
  }
  /** A black picture opens on a finished view: it waits until the place in
   * front of the camera stands there, see sight.ts. null = it does already. */
  private view(): Promise<void> | null {
    const c = this.g.ctx, w: any = c.world, serial = this.fadeId;
    if (!this.black || this.g.testing || !w?.complete || !c.view?.pos) return null;
    if (this.opening?.serial === serial) return this.opening.done;
    // Never at once: after a jump the camera moves with the next frame only,
    // until then it still looks at the old place.
    const a = this.from, cut = () => { const p = c.view.pos; return !a || Math.hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]) > 8; };
    const done = sight(c, cut, () => serial === this.fadeId).finally(() => { if (this.opening?.done === done) this.opening = null; });
    this.opening = { serial, done };
    return done;
  }
  private opening: { serial: number; done: Promise<void> } | null = null;
  /** where the camera was when the picture went black */ private from: number[] | null = null;
  /** the picture is about to open: scripts and shots wait for it, or the first seconds of a scene would play to a black screen */
  get waiting() { return !!this.opening && this.opening.serial === this.fadeId; }
  async fade(f: Flow | null, to: number, s: number) {
    if (f && !f.alive) throw new Cancelled(f.why);
    const view = to < .05 ? this.view() : null;
    if (view) {
      const black = this.fadeId;
      await view;
      if (f && !f.alive) throw new Cancelled(f.why);
      // somebody else has opened the picture or closed it again
      if (black !== this.fadeId) return;
    }
    const serial = ++this.fadeId, w: any = this.g.ctx.world;
    if (to > .95 && !this.black) this.from = this.g.ctx.view?.pos ? [...this.g.ctx.view.pos] : null;
    this.fadeV = to;
    if (w && to <= .95) w.hurry = false;
    if (f && to > 0) f.defer(() => { void this.releaseFade(serial); });
    const u = this.ui;
    if (u?.fade) {
      // Animation.cancel() also completes the wait. An ended Flow still rejects
      // its callers immediately, even if the page no longer draws frames.
      const animation = Promise.resolve(u.fade(to, s)).catch(() => {}).then(() => { if (w && this.black && serial === this.fadeId) w.hurry = true; });
      if (!f) { await animation; return; }
      let done = false;
      void animation.then(() => { done = true; });
      await f.until(() => done || this.fadeId !== serial, 'fade');
      return;
    }
    if (typeof document !== 'undefined' && this.g.ctx.uiRoot?.appendChild) { if (!this.veil) { this.veil = document.createElement('div'); this.veil.style.cssText = 'position:fixed;inset:0;background:#040a0c;opacity:0;pointer-events:none;z-index:40'; this.g.ctx.uiRoot.appendChild(this.veil); } this.veil.style.transition = `opacity ${s}s ease`; void this.veil.offsetWidth; this.veil.style.opacity = String(to); }
    if (f) await f.sleep(s); else await new Promise(r => setTimeout(r, s * 1000));
  }
  get black() { return this.fadeV > .95; }
  /** is a menu, panel or the phone holding the keys? */ get busy() { const u = this.ui; return !!(u?.paused || u?.busy); }
  damage(p: V3Like, n: number) { this.ui?.damageFrom?.(p, n); } target(e: Entity | null) { this.ui?.target?.(e); }
}
