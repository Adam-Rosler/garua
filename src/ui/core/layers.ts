/** Screen stack: who gets keys, pad and mouse; spatial focus; pause; cursor ownership. */
import type { Ctx } from '../../core/types';
import type { Binds } from './binds';
import { motion } from './dom';
import { sfx } from './sound';
export type PadBtn = number;
export interface Layer {
  id: string; el: HTMLElement; /** stops game time */ pauses?: boolean; /** needs the mouse cursor (default true) */ cursor?: boolean; /** the lead may keep walking (phone) */ walk?: boolean; /** arrow / stick navigation between [data-nav] (default true) */ nav?: boolean;
  back?(): void; key?(e: KeyboardEvent): boolean | void; pad?(b: PadBtn): boolean | void; tab?(d: 1 | -1): void; stick?(x: number, y: number, dt: number, rx: number, ry: number, lt: number, rt: number): void; closed?(): void; /** scroll container for right stick */ scroll?: HTMLElement | (() => HTMLElement | null); /** wraps focus vertically */ wrap?: boolean; quiet?: boolean; /** gameplay actions that stay alive under this layer (default: none, with walk: movement) */ mask?: (a: string) => boolean; /** keep mouse and stick look */ look?: boolean; /** lies there without taking the controls: the game does not count it as a screen */ soft?: boolean; /** mouse button while this layer is on top (gameplay never sees it) */ mouse?(e: MouseEvent): void;
}
const vis = (e: HTMLElement) => e.offsetParent !== null && !e.closest('[inert]');
export class Layers {
  stack: Layer[] = []; focused: HTMLElement | null = null; private prevScale = 1; private pausedNow = false; private pads: number[] = []; private rep = 0; private dir = ''; private selfUnlock = 0; onPause: (on: boolean) => void = () => { }; /** a key press consumed by the remap dialog */ capture: ((code: string) => void) | null = null; /** called when the browser released the mouse on its own */ onLostLock: () => void = () => { }; lockWanted = false; /** the error page has keys, pad and mouse for itself, for good */ off = false; lastPad = 0; /** the focus was set by the mouse, not by keys or stick */ hot = false; /** last focus in every column ([data-zone]): up and down stay in the column, left and right change it */ private last = new WeakMap<HTMLElement, HTMLElement>(); private lx = -1; private ly = -1; private escT = -1e9;
  constructor(private c: Ctx, private binds: Binds) {
    addEventListener('keydown', e => this.keydown(e), true);
    addEventListener('mousedown', e => { if (this.off) return; if (this.capture) { e.preventDefault(); e.stopImmediatePropagation(); const f = this.capture; this.capture = null; f('Mouse' + e.button); return; } if (this.top) { this.top.mouse?.(e); e.stopImmediatePropagation(); } }, true);
    addEventListener('mousemove', e => { const t = this.top; if (this.off || !t || t.nav === false || (e.clientX === this.lx && e.clientY === this.ly)) return; this.lx = e.clientX; this.ly = e.clientY; const q = (e.target as HTMLElement)?.closest?.('[data-nav]') as HTMLElement | null; if (q && t.el.contains(q) && q !== this.focused) { this.focus(q, false); this.hot = true; } }, true);
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) return; const n = performance.now(); if (n - this.selfUnlock < 400 || n - this.escT < 350) return; if (this.lockWanted) { this.escT = n; this.onLostLock(); } });
    c.canvas.addEventListener('pointerdown', e => {
      if (this.lockWanted && !this.c.input.locked && !this.stack.some(l => l.cursor !== false)) {
        e.preventDefault(); // Acquiring the pointer must not also trigger an attack.
        this.c.input.lock();
      }
    });
  }
  get top(): Layer | null { return this.stack[this.stack.length - 1] ?? null; }
  get paused() { return this.stack.some(l => l.pauses); }
  has(id: string) { return this.stack.some(l => l.id === id); }
  push(l: Layer) { const i = this.stack.indexOf(l); if (i >= 0) this.stack.splice(i, 1); this.stack.push(l); this.c.input.clear(l.mask ?? (l.walk ? WALK : undefined)); this.focused?.classList.remove('foc'); this.focused = null; this.sync(); this.auto(); }
  remove(l: Layer) { const i = this.stack.indexOf(l); if (i < 0) return; this.stack.splice(i, 1); this.c.input.clear(l.id === 'fan' ? MOVE_ONLY : undefined); this.c.input.suppressPadUntilUp(); this.focused?.classList.remove('foc'); this.focused = null; this.sync(); l.closed?.(); this.auto(); }
  /** recompute pause, cursor and action masks */
  sync() {
    const p = this.paused; if (p !== this.pausedNow) { this.pausedNow = p; if (p) { this.prevScale = this.c.time.scale || 1; this.c.time.scale = 0; } else this.c.time.scale = this.prevScale; this.onPause(p); }
    const t = this.top, cur = this.stack.some(l => l.cursor !== false); const want = this.lockWanted;
    if (cur && this.c.input.locked) { this.selfUnlock = performance.now(); this.c.input.unlock(); } else if (!cur && want && !this.c.input.locked && document.hasFocus()) this.c.input.lock();
    if (!t) { this.binds.mask = null; this.binds.noLook = false; } else if (this.stack.every(l => l.walk || l.mask)) { const m = this.stack.map(l => l.mask ?? WALK); this.binds.mask = a => m.every(f => f(a)); this.binds.noLook = this.stack.some(l => l.look === false); } else { this.binds.mask = NONE; this.binds.noLook = true; }
    /* only the canvas changes its pointer (it lies under everything that is not a button): a class on the page would restyle every element */ const ps = cur || !want ? 'default' : 'none', cv = this.c.canvas; if (cv && this.pointer !== ps) cv.style.cursor = this.pointer = ps;
  }
  private pointer = '';
  items(l = this.top): HTMLElement[] { return l ? [...l.el.querySelectorAll<HTMLElement>('[data-nav]')].filter(e => vis(e) && !e.hasAttribute('data-off')) : []; }
  /** gives focus to `e`, [data-first] or the first item, one frame later: whoever builds a screen changes it a few times more, and asking for positions in between would make the browser lay it out again and again */
  auto(e: HTMLElement | null = null) { this.want = 2; this.next = e; } next: HTMLElement | null = null; private want = 0;
  private settle() { this.want = 0; const n = this.next, t = this.top; this.next = null; if (!t || t.nav === false) return; if (n && t.el.contains(n) && vis(n)) { this.focus(n, true, true); return; } if (this.focused && t.el.contains(this.focused) && vis(this.focused)) return; const it = this.items(t); const e = it.find(x => x.hasAttribute('data-first')) ?? it[0]; if (e) this.focus(e, e.hasAttribute('data-first'), true); }
  focus(e: HTMLElement | null, scroll = true, silent = false) { this.hot = false; this.want = 0; this.next = null; if (e === this.focused) return; const old = this.focused; old?.classList.remove('foc'); old?.dispatchEvent(new CustomEvent('blurred')); this.focused = e; if (!e) return; const z = e.closest<HTMLElement>('[data-zone]'); if (z) this.last.set(z, e); e.classList.add('foc'); if (scroll) { const mid = e.hasAttribute('data-mid'); e.scrollIntoView({ block: 'nearest', inline: mid ? 'center' : 'nearest', behavior: mid && !silent && motion() ? 'smooth' : 'auto' }); } e.dispatchEvent(new CustomEvent('focused')); if (!silent && !this.top?.quiet) sfx(this.c, 'hover'); }
  /** direction: l r u d */
  move(d: string) {
    if (this.want) this.settle(); const f = this.focused, t = this.top; if (!t) return; if (!f || !t.el.contains(f) || !vis(f)) { this.focused = null; this.settle(); return; }
    if ((d === 'l' || d === 'r') && f.hasAttribute('data-adj')) { f.dispatchEvent(new CustomEvent('adj', { detail: d === 'r' ? 1 : -1 })); return; }
    const a = f.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2; let best: HTMLElement | null = null, bs = 1e9; const zone = f.closest<HTMLElement>('[data-zone]'), vert = d === 'u' || d === 'd'; let it = this.items(t); if (zone && vert) it = it.filter(e => zone.contains(e));
    for (const e of it) { if (e === f) continue; const b = e.getBoundingClientRect(), bx = b.left + b.width / 2, by = b.top + b.height / 2; let along = 0, off = 0; if (d === 'l') { along = a.left - b.right; off = gap(a.top, a.bottom, b.top, b.bottom); if (bx >= ax - 1) continue; } else if (d === 'r') { along = b.left - a.right; off = gap(a.top, a.bottom, b.top, b.bottom); if (bx <= ax + 1) continue; } else if (d === 'u') { along = a.top - b.bottom; off = gap(a.left, a.right, b.left, b.right); if (by >= ay - 1) continue; } else { along = b.top - a.bottom; off = gap(a.left, a.right, b.left, b.right); if (by <= ay + 1) continue; }
      if (along < -Math.min(a.width, a.height) * .6) continue; const cross = d === 'l' || d === 'r' ? Math.abs(by - ay) : Math.abs(bx - ax); const s = Math.max(0, along) + off * 3 + cross * .22; if (s < bs) { bs = s; best = e; } }
    if (!best && t.wrap !== false && (d === 'u' || d === 'd') && it.length > 2) { const same = it.filter(e => { const b = e.getBoundingClientRect(); return gap(a.left, a.right, b.left, b.right) < 4; }); best = d === 'd' ? same[0] : same[same.length - 1]; if (best === f) best = null; }
    // stepping sideways into another column: back to where one was there, else to its top
    const into = best?.closest<HTMLElement>('[data-zone]'); if (best && into && into !== zone) { const was = this.last.get(into); best = was && into.contains(was) && vis(was) && it.includes(was) ? was : it.find(e => into.contains(e)) ?? best; }
    if (best) this.focus(best);
  }
  ok() { if (this.want) this.settle(); const f = this.focused; if (f && vis(f)) f.click(); }
  private back() { const t = this.top; if (t?.back) t.back(); }
  private keydown(e: KeyboardEvent) {
    if (this.off || e.isComposing || e.ctrlKey || e.metaKey) return; if (this.capture) { e.preventDefault(); e.stopImmediatePropagation(); const f = this.capture; this.capture = null; f(e.code); return; }
    if (e.code === 'Escape') { const n = performance.now(); if (n - this.escT < 350) { e.preventDefault(); e.stopImmediatePropagation(); return; } this.escT = n; } const t = this.top; if (!t) return; const inp = (e.target as HTMLElement)?.tagName === 'INPUT'; this.c.input.lastDevice = 'kb';
    const eat = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (inp) { if (e.code === 'Escape' || e.code === 'Enter' || e.code === 'ArrowDown' || e.code === 'ArrowUp') { if (t.key?.(e)) { eat(); return; } eat(); if (e.code === 'Escape') { (e.target as HTMLElement).blur(); this.back(); } else if (e.code === 'Enter') { if (this.focused && this.focused !== e.target && t.el.contains(this.focused)) this.ok(); else (e.target as HTMLElement).dispatchEvent(new CustomEvent('enter')); } else this.move(e.code === 'ArrowUp' ? 'u' : 'd'); return; } e.stopImmediatePropagation(); return; }
    if (t.key?.(e)) { eat(); return; }
    const nav = t.nav !== false; const K: Record<string, () => void> = { Escape: () => this.back(), Backspace: () => this.back() };
    if (nav) Object.assign(K, { ArrowUp: () => this.move('u'), ArrowDown: () => this.move('d'), ArrowLeft: () => this.move('l'), ArrowRight: () => this.move('r'), Enter: () => { if (!e.repeat) this.ok(); }, NumpadEnter: () => this.ok(), PageDown: () => t.tab?.(1), PageUp: () => t.tab?.(-1) }, t.walk ? {} : { KeyW: () => this.move('u'), KeyS: () => this.move('d'), KeyA: () => this.move('l'), KeyD: () => this.move('r'), KeyE: () => t.tab?.(1), KeyQ: () => t.tab?.(-1), Space: () => { if (!e.repeat) this.ok(); }, Tab: () => t.tab?.(e.shiftKey ? -1 : 1) });
    const f = K[e.code]; if (f) { eat(); f(); return; } if (!t.walk && !t.mask && !/^F\d+$/.test(e.code)) e.stopImmediatePropagation();
  }
  /** gamepad polling; real seconds */
  update(dt: number) {
    if (this.off) return; if (this.want && --this.want === 0) this.settle(); const t = this.top; const g = this.c.input.pad ?? firstPad(); if (!g) { this.pads.length = 0; return; } const now = g.buttons.map(b => b.value > .5 ? 1 : 0); const prev = this.pads; this.pads = now; if (!t) return; const hit = (i: number) => now[i] && !prev[i]; if (now.some(x => x)) this.c.input.lastDevice = 'pad';
    const dz = (v: number) => Math.abs(v) < .22 ? 0 : v; const lx = dz(g.axes[0] ?? 0), ly = dz(g.axes[1] ?? 0), rx = dz(g.axes[2] ?? 0), ry = dz(g.axes[3] ?? 0);
    for (let i = 0; i < now.length; i++) if (hit(i)) { this.lastPad = i; if (t.pad?.(i)) { if (this.top !== t) return; continue; } if (i === 0) this.ok(); else if (i === 1) this.back(); else if (i === 4) t.tab?.(-1); else if (i === 5) t.tab?.(1); if (this.top !== t) return; }
    t.stick?.(t.walk ? 0 : lx, t.walk ? 0 : ly, dt, rx, ry, g.buttons[6]?.value ?? 0, g.buttons[7]?.value ?? 0);
    if (t.nav !== false) { const d = now[12] ? 'u' : now[13] ? 'd' : now[14] ? 'l' : now[15] ? 'r' : t.walk ? '' : Math.abs(ly) > Math.abs(lx) ? (ly < -.5 ? 'u' : ly > .5 ? 'd' : '') : lx < -.5 ? 'l' : lx > .5 ? 'r' : ''; if (d !== this.dir) { this.dir = d; this.rep = .36; if (d) { this.c.input.lastDevice = 'pad'; this.move(d); } } else if (d && (this.rep -= dt) <= 0) { this.rep = .1; this.move(d); } const sc = typeof t.scroll === 'function' ? t.scroll() : t.scroll; if (sc && ry) sc.scrollTop += ry * Math.abs(ry) * dt * 1600; }
  }
}
const firstPad = () => { for (const p of navigator.getGamepads?.() ?? []) if (p?.connected && p.mapping === 'standard') return p; return null; };
const gap = (a0: number, a1: number, b0: number, b1: number) => Math.max(0, Math.max(a0, b0) - Math.min(a1, b1));
const MOVE = new Set(['fwd', 'back', 'left', 'right', 'sprint', 'jump', 'handbrake', 'horn', 'phone']); const WALK = (a: string) => MOVE.has(a); const NONE = () => false;

const MOVE_ONLY = (a: string) => ['fwd', 'back', 'left', 'right', 'sprint'].includes(a);
