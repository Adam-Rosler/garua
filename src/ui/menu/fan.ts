/** "Abanico": weapons and pocket things as a half sunburst that opens from the lower edge while time crawls. */
import { effect } from '../../game/live/sabor/food';
import type { Player } from '../../player/player';
import type { Police } from '../../combat/police';
import type { Ui } from '../index';
import type { Layer } from '../core/layers';
import { bi, Canvas, cls, css, fill, h } from '../core/dom';
import { ARMS, drawIcon } from '../core/icons';
import { l, num, tr, type L } from '../core/lang';
import { glyph, uiGlyph } from '../core/binds';
import { sfx } from '../core/sound';
import { unit } from '../core/scale';
import { wide, write } from '../core/type';
import { getVar } from '../hud/top';
interface Slot { id: string; name: L; desc?: L; note: L | string; /** rounds that are not in the weapon */ rest?: string; arm: boolean; icon: string; cur?: boolean; empty?: boolean; k: number }
const KEEP = new Set(['fwd', 'back', 'left', 'right', 'sprint', 'wheel']);
const ITEM_ICON: Record<string, string> = { food: 'food', drink: 'drink', med: 'pharmacy', health: 'pharmacy', armor: 'armor', bait: 'fish', gift: 'gift', book: 'book', quest: 'quest', tool: 'garage', sport: 'football' };
const P2 = new Map<string, Path2D>(); const arm = (id: string) => { let p = P2.get(id); if (!p) P2.set(id, p = new Path2D(ARMS[id] ?? ARMS[({ baton: 'bat' } as any)[id] ?? ''] ?? ARMS.fists)); return p; };
export class Fan implements Layer {
  id = 'fan'; el = h('div.fan'); cursor = false; nav = false; quiet = true; mask = (a: string) => KEEP.has(a); look = false; isOpen = false; /** held open by code instead of the key */ sticky = false; private cv = new Canvas(); private out: Slot[] = []; private inn: Slot[] = []; private ring = 0; private sel = 0; private isel = 0; private ax = 0; private ay = 0; private k = 0; private used = 0; private move = (e: MouseEvent) => { if (!document.pointerLockElement && !e.movementX && !e.movementY) return; this.point(e.movementX, e.movementY); }; private wheel = (e: WheelEvent) => this.step(Math.sign(e.deltaY));
  private tipEl = h('div.fantip'); private tipK = '';
  constructor(private ui: Ui) { this.el.append(this.cv.el, this.tipEl); }
  private get c() { return this.ui.c; }
  /** Check again before a choice: a key release or click can race a death, arrest or cutscene. */
  get allowed(): boolean {
    const p = this.c.player as Player | undefined, police = this.c.police as Police | undefined, cards = this.ui.hud_.cards;
    return !!p?.ent && p.control !== false && !p.locked && !p.vitals?.dead && p.ent.alive !== false &&
      p.mode !== 'dead' && p.mode !== 'cutscene' && !p.arrested && !p.vitals?.busted &&
      !police?.surrendered && !police?.cuffing && !cards.letter && cards.active !== 'wasted' && cards.active !== 'busted';
  }
  private collect() {
    const c = this.c, w: any[] = (c.combat as any)?.wheel?.() ?? []; const ws = Array.isArray(w) ? w : []; this.out = ws.map(x => ({ id: x.id, name: l(x.es, x.en), desc: x.desc, note: x.kind === 'gun' ? `${x.mag}` : x.kind === 'throw' ? `× ${x.mag || x.reserve || 1}` : '', rest: x.kind === 'gun' ? (x.reserve >= 999 ? '∞' : `${x.reserve}`) : undefined, arm: true, icon: x.icon ?? x.id, cur: x.cur, empty: x.kind === 'gun' && !x.mag && !x.reserve, k: 0 }));
    const inv: any = (c.player as any)?.inventory, defs: any = (c.game as any)?.items; const it = inv?.items ?? {}; this.inn = Object.keys(it).filter(k => it[k] > 0).map(id => ({ id, d: (inv?.def?.(id) ?? defs?.[id]) as any })).filter(x => x.d && (x.d.hp || x.d.stamina || x.d.armor || ['food', 'drink', 'med', 'health', 'armor'].includes(x.d.kind))).sort((a, b) => (b.d.hp ?? 0) - (a.d.hp ?? 0)).slice(0, 9).map(({ id, d }) => ({ id, name: d.name, desc: d.desc, note: `× ${it[id]}`, arm: false, icon: ITEM_ICON[d.kind] ?? 'misc', k: 0, eff: d } as any));
  }
  open() {
    if (!this.allowed) { this.close(false); return; }
    if (this.isOpen) return;
    this.collect();
    if (!this.out.length && !this.inn.length) { this.sticky = false; return; }
    this.isOpen = true; this.sel = Math.max(0, this.out.findIndex(s => s.cur)); this.isel = Math.floor(this.inn.length / 2); this.ring = this.out.length ? 0 : 1; this.k = 0; this.used = 0; this.aim(); this.ui.hud_.cards.yield(); this.ui.stage.append(this.el); this.ui.layers.push(this); (this.c.player as any)?.setSlow?.('fan', .15); addEventListener('mousemove', this.move); addEventListener('wheel', this.wheel, { passive: true }); sfx(this.c, 'wheel'); cls(this.el, 'on', true); }
  back() { this.close(false); }
  close(pick = true) { this.sticky = false; if (!this.isOpen) return; pick = pick && this.allowed; this.isOpen = false; this.ui.layers.remove(this); (this.c.player as any)?.setSlow?.('fan', null); removeEventListener('mousemove', this.move); removeEventListener('wheel', this.wheel); cls(this.el, 'on', false); this.el.remove(); const s = this.ring === 0 ? this.out[this.sel] : null; if (pick && s && !s.cur) { const C: any = this.c.combat; C?.equip?.(this.c.player?.ent, s.id); sfx(this.c, 'ok'); } else sfx(this.c, 'wheelClose'); }
  private get list() { return this.ring ? this.inn : this.out; } private get at() { return this.ring ? this.isel : this.sel; }
  private set(i: number) { const n = this.list.length; if (!n) return; i = Math.max(0, Math.min(n - 1, i)); if (i === this.at) return; if (this.ring) this.isel = i; else this.sel = i; sfx(this.c, 'tick'); }
  private step(d: number) { this.set(this.at + d); this.aim(); }
  private rings(r: number) { if (r === this.ring || !(r ? this.inn : this.out).length) return; this.ring = r; sfx(this.c, 'tab'); this.aim(); }
  private span(n: number) { const w = Math.min(.42, 2.86 / Math.max(1, n)); return { w, a0: Math.PI / 2 + w * n / 2 }; }
  private mid(i: number, n: number) { const { w, a0 } = this.span(n); return a0 - (i + .5) * w; }
  private aim() { const a = this.mid(this.at, this.list.length), r = this.ring ? 22 : 42; this.ax = Math.cos(a) * r; this.ay = Math.sin(a) * r; }
  /** relative mouse travel steers an invisible pointer inside the fan */
  private point(dx: number, dy: number) { this.ax += dx * .05 / unit; this.ay -= dy * .05 / unit; this.ay = Math.max(1, this.ay); let r = Math.hypot(this.ax, this.ay); const R = Math.max(15, Math.min(50, r)); this.ax *= R / (r || 1); this.ay *= R / (r || 1); r = R; const ring = r < 31 && this.inn.length ? 1 : this.out.length ? 0 : 1; if (ring !== this.ring) { this.ring = ring; sfx(this.c, 'tab'); } const n = this.list.length, { w, a0 } = this.span(n); this.set(Math.floor((a0 - Math.atan2(this.ay, this.ax)) / w)); }
  private use() { if (!this.isOpen) return; if (!this.allowed) { this.close(false); return; } const s = this.list[this.at]; if (!s) return; if (!this.ring) { this.close(); return; } const inv: any = (this.c.player as any)?.inventory, G: any = this.c.game; const ok = inv?.use ? inv.use(s.id) : G?.useItem?.(s.id); if (ok === false) { sfx(this.c, 'error'); return; } this.used = 1; const id = s.id; this.collect(); this.isel = Math.max(0, Math.min(this.inn.length - 1, this.inn.findIndex(x => x.id === id) < 0 ? this.isel : this.inn.findIndex(x => x.id === id))); if (!this.inn.length) { this.ring = 0; this.aim(); } }
  mouse(e: MouseEvent) { if (e.button === 0) this.use(); }
  key(e: KeyboardEvent) { const m = /^Digit([1-9])$/.exec(e.code); if (m) { this.ring = 0; this.set(+m[1] - 1); this.aim(); return true; } const K: Record<string, () => void> = { ArrowLeft: () => this.step(-1), ArrowRight: () => this.step(1), ArrowUp: () => this.rings(0), ArrowDown: () => this.rings(1), KeyE: () => this.use(), Enter: () => this.use(), Escape: () => this.close(false) }; if (K[e.code]) { K[e.code](); return true; } }
  pad(b: number) { const K: Record<number, () => void> = { 14: () => this.step(-1), 15: () => this.step(1), 12: () => this.rings(0), 13: () => this.rings(1), 0: () => this.use(), 2: () => this.use(), 1: () => this.close(false) }; if (K[b]) { K[b](); return true; } }
  stick(_x: number, _y: number, _dt: number, rx: number, ry: number) { const m = Math.hypot(rx, ry); if (m < .5 || ry > .35) return; const n = this.list.length, { w, a0 } = this.span(n); this.set(Math.floor((a0 - Math.atan2(-ry, rx)) / w)); this.aim(); }
  update(dt: number) {
    if (!this.isOpen) return;
    if (!this.allowed) { this.close(false); return; }
    const W = innerWidth, H = innerHeight, u = Math.min(unit * 10, W / 112, H / 70), cv = this.cv; this.k = Math.min(1, this.k + dt * 6.5); const kk = 1 - Math.pow(1 - this.k, 3); cv.size(W, H); const g = cv.begin(), cx = W / 2, cy = H + 1.5 * u; const grd = g.createRadialGradient(cx, cy, 8 * u, cx, cy, 82 * u); const ink = getVar('--ink'), sand = getVar('--sand'), aji = getVar('--aji'); grd.addColorStop(0, `rgb(${ink} / ${.8 * kk})`); grd.addColorStop(.6, `rgb(${ink} / ${.52 * kk})`); grd.addColorStop(1, `rgb(${ink} / 0)`); g.fillStyle = grd; g.fillRect(0, 0, W, H);
    const rays = (list: Slot[], r0: number, r1: number, on: boolean, at: number) => { const n = list.length, { w, a0 } = this.span(n), gap = .013; list.forEach((s, i) => { const hot = on && i === at; s.k += ((hot ? 1 : 0) - s.k) * Math.min(1, dt * 18); const q0 = a0 - i * w - gap, q1 = a0 - (i + 1) * w + gap, open = Math.max(0, Math.min(1, kk * 1.5 - Math.abs(i - (n - 1) / 2) / n * .6)); const R0 = r0 * u, R1 = (r0 + (r1 - r0) * open + s.k * 2.6) * u; g.beginPath(); g.arc(cx, cy, R1, -q0, -q1); g.arc(cx, cy, R0, -q1, -q0, true); g.closePath(); g.fillStyle = hot ? aji : `rgb(${ink} / ${on ? .9 : .78})`; g.fill(); if (open < .8) return; const a = (q0 + q1) / 2, rm = (R0 + R1) / 2 + (s.arm ? 1 : .3) * u, x = cx + Math.cos(a) * rm, y = cy - Math.sin(a) * rm; const col = hot ? `rgb(${ink})` : s.empty ? `rgb(${getVar('--sandc')} / .4)` : on ? sand : `rgb(${getVar('--sandc')} / .66)`; g.textAlign = 'center';
        if (s.arm) { const wd = Math.min(12.5, w * 38) * u, sc = wd / 96; g.save(); g.translate(x - wd / 2, y - 18 * sc - .6 * u); g.scale(sc, sc); g.fillStyle = col; g.fill(arm(s.icon), 'evenodd'); g.restore(); { const a = tr(s.note as any), F = `condensed 800 ${(2.3 * u).toFixed(1)}px 'Garua Text'`, R = `condensed 700 ${(1.75 * u).toFixed(1)}px 'Garua Text'`, wa = wide(a, F), gap = .75 * u, wr = s.rest ? gap + wide(s.rest, R) : 0, x0 = x - (wa + wr) / 2; write(g, a, F, col, x0, y + 2.65 * u, cv.k); if (s.rest) { const ga = g.globalAlpha; g.globalAlpha = ga * .62; write(g, s.rest, R, col, x0 + wa + gap, y + 2.78 * u, cv.k); g.globalAlpha = ga; } } if (s.cur && !hot) { g.fillStyle = aji; g.fillRect(x - 1.1 * u, y + 4.6 * u, 2.2 * u, .32 * u); } }
        else { drawIcon(g, s.icon, x, y - .8 * u, 3.4 * u, col); write(g, tr(s.note as any), `condensed 750 ${(1.8 * u).toFixed(1)}px 'Garua Text'`, col, x, y + 2.15 * u, cv.k, .5); } }); };
    rays(this.inn, 15, 28, this.ring === 1, this.isel); rays(this.out, 30, 52, this.ring === 0, this.sel);
    this.tip(cy - 71 * u, kk);
    const s = this.list[this.at]; if (s) { g.globalAlpha = kk; g.shadowColor = `rgb(${ink} / .9)`; g.shadowBlur = 1.4 * u; const y = cy - 64 * u; write(g, tr(s.name), `extra-condensed 800 ${(5.4 * u).toFixed(1)}px 'Garua Text'`, sand, cx, y - 1.9 * u, cv.k, .5); const e: any = (s as any).eff; if (s.desc) write(g, tr(s.desc), `semi-condensed 560 ${(2.05 * u).toFixed(1)}px 'Garua Text'`, sand, cx, y + 2.4 * u, cv.k, .5); const bits: string[] = []; const eats = e?.kind === 'food' || e?.kind === 'drink'; if (eats) { const x = effect(e); if (x.es) bits.push(tr(x)); } else if (e?.hp) bits.push(`+${num(e.hp)} ${tr(l('salud', 'health'))}`); if (e?.stamina && !eats) bits.push(`+${num(e.stamina * 100)} % ${tr(l('aliento', 'stamina'))}`); if (e?.armor) bits.push(tr(l('chaleco completo', 'full armour'))); if (bits.length) write(g, bits.join(', '), `semi-condensed 700 ${(2.05 * u).toFixed(1)}px 'Garua Text'`, aji, cx, y + 5.2 * u, cv.k, .5); g.shadowBlur = 0; g.globalAlpha = 1; } if (this.used > 0) this.used -= dt;
  }
  /** which key does what: letting go draws a weapon, but food and first aid take a click */
  private tip(y: number, a: number) {
    const B = this.ui.binds, I = this.c.input, pad = I.lastDevice === 'pad';
    const k = [this.ring, this.sticky, this.inn.length > 0, this.out.length > 0, I.lastDevice, B.codes('wheel')[0]].join();
    css(this.tipEl, 'top', y.toFixed(1) + 'px'); css(this.tipEl, 'opacity', a.toFixed(2));
    if (k === this.tipK) return;
    this.tipK = k;
    const click = () => pad ? uiGlyph(I, 'ok') : h('kbd.gl.key.wide', bi(l('Clic', 'Click')));
    const go = (d: 'down' | 'up', t: L) => h('span', pad ? uiGlyph(I, 'nav') : h('kbd.gl.key', d === 'down' ? '↓' : '↑'), bi(t));
    if (this.ring) fill(this.tipEl, h('span', click(), bi(l('Úsalo', 'Use it'))), this.out.length ? go('up', l('Armas', 'Weapons')) : null);
    else fill(this.tipEl, this.sticky ? h('span', click(), bi(l('Sácala', 'Draw it'))) : h('span', glyph(B, I, 'wheel'), bi(l('Suelta para sacarla', 'Let go to draw it'))),
      this.inn.length ? go('down', l('Comida y botiquín', 'Food and first aid')) : null);
  }
}
