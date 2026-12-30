/** What every phone app is made of: a stack of pages, headers, lists, buttons. */
import type { Ui } from '../index';
import { anim, bi, clear, h, type Kid } from '../core/dom';
import { icon } from '../core/icons';
import { l, type L, type Txt } from '../core/lang';
import type { Phone } from './index';
export interface Page { el: HTMLElement; draw?(): void; /** called every `every` seconds */ tick?(dt: number): void; every?: number; gone?(): void }
export abstract class App {
  abstract id: string; abstract name: L; abstract icon: string; /** chip colour, sign colour */ abstract color: [string, string]; el = h('div.app'); pages: Page[] = []; private acc = 0;
  constructor(protected ui: Ui, protected phone: Phone) { }
  get c() { return this.ui.c; } get G(): any { return this.c.game; }
  /** first page; arg comes from phone.open('messages/elvira') */
  abstract home(arg?: string): Page | void; /** second page for a deep link */ deep?(arg: string): Page | null | undefined;
  /** number on the icon */ badge(): number { return 0; }
  open(arg?: string) { clear(this.el); for (const p of this.pages) p.gone?.(); this.pages = []; const p = this.home(arg); if (p) this.push(p, true); const q = arg ? this.deep?.(arg) : null; if (q) this.push(q, true); }
  shut() { for (const p of this.pages) p.gone?.(); this.pages = []; clear(this.el); }
  get top(): Page | undefined { return this.pages[this.pages.length - 1]; }
  push(p: Page, silent = false) { const old = this.top; this.pages.push(p); p.el.classList.add('page'); this.el.append(p.el); if (old) old.el.inert = true; if (!silent) { void anim(p.el, [{ transform: 'translateX(100%)' }, { transform: 'none' }], .28); if (old) void anim(old.el, [{ transform: 'none' }, { transform: 'translateX(-22%)' }], .28); } this.phone.refocus(); }
  /** one page back; false when already at the first */
  pop(): boolean { if (this.pages.length < 2) return false; const p = this.pages.pop()!; p.gone?.(); p.el.inert = true; void anim(p.el, [{ transform: 'none' }, { transform: 'translateX(100%)' }], .24).then(() => p.el.remove()); const t = this.top!; t.el.inert = false; void anim(t.el, [{ transform: 'translateX(-22%)' }, { transform: 'none' }], .24); t.draw?.(); this.phone.refocus(); return true; }
  update(dt: number) { const p = this.top; if (!p?.tick) return; this.acc += dt; if (this.acc >= (p.every ?? 0)) { p.tick(this.acc); this.acc = 0; } }
  /** page frame: header with title and body */
  page(title: Txt, ...body: Kid[]): Page & { body: HTMLElement; head: HTMLElement } { const b = h('div.pb.scroll', body), hd = h('header.ph', h('button.bk', { onclick: () => this.phone.back() }, icon('back')), h('h2', bi(title))); return { el: h('div', hd, b), body: b, head: hd }; }
}
/** list line: picture, two texts, something at the right */
export function item(o: { pic?: Node | null; t: Txt; s?: Txt | null; r?: Kid; run?: () => void; cl?: string; key?: string }): HTMLElement { return h((o.run ? 'button' : 'div') + '.it' + (o.pic ? '' : '.np') + (o.cl ? '.' + o.cl : ''), { 'data-nav': o.run ? '' : null, onclick: o.run ?? null, data: o.key ? { key: o.key } : undefined }, o.pic ? h('span.pc_', o.pic) : null, h('span.mx', h('b', bi(o.t)), o.s ? h('small', bi(o.s)) : null), o.r != null ? h('span.rt', o.r) : null); }
export const btn = (t: Txt, run: () => void, cl = '', ic?: string) => h('button.bt' + (cl ? '.' + cl : ''), { 'data-nav': '', onclick: run }, ic ? icon(ic) : null, h('span', bi(t)));
export const note = (t: Txt, ic?: string) => h('div.nil', ic ? icon(ic) : null, h('p', bi(t)));
export const cap = (t: Txt) => h('h4', bi(t));
/** game minutes → "ayer", "lun 14:05" */
export function ago(t: number, now: number): L { const hm = (m: number) => `${String(Math.floor(((m % 1440) + 1440) % 1440 / 60)).padStart(2, '0')}:${String(Math.floor(((m % 60) + 60) % 60)).padStart(2, '0')}`; const d = Math.floor(now / 1440) - Math.floor(t / 1440); if (d <= 0) return l(hm(t)); if (d === 1) return l('ayer', 'yesterday'); return l(`hace ${d} días`, `${d} days ago`); }
