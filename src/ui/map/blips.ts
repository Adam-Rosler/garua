/** Marks on the minimap and the map: story marks set by the game, police, witnesses, own waypoint. */
import type { Ctx } from '../../core/types';
import type { Blip, BlipDef } from '../api';
import type { HudState } from '../state';
import type { Txt } from '../core/lang';
import { posOf } from '../state';
import { onRelight } from '../core/dom';
import { path } from '../core/icons';
import { getVar } from '../hud/top';
export interface Mark { x: number; y: number; z: number; icon: string; color: string; label: Txt; prio: number; clamp: boolean; dist: number; h: boolean; kind: 'story' | 'place' | 'unit' | 'person'; ref: any; pulse: number }
const STORY = new Set(['mission', 'maca', 'teo', 'objective', 'target', 'race', 'waypoint', 'taxi', 'delivery', 'question', 'star', 'danger', 'enemy']);
const TONE: Record<string, string> = { maca: '#f6b95b', teo: '#7fd0c8', enemy: '--coral', danger: '--coral', police: '--mar', home: '--hoja', objective: '--aji', target: '--aji', mission: '--aji', waypoint: '--sand', race: '--aji', taxi: '--aji', delivery: '--aji', person: '--sand' };
const NAMED: Record<string, string> = { aji: '--aji', sand: '--sand', mar: '--mar', coral: '--coral', bruma: '--bruma', hoja: '--hoja' };
export const markColor = (icon: string, c?: string) => { const v = c ? NAMED[c] ?? c : TONE[icon] ?? (STORY.has(icon) ? '--aji' : '--sand'); return v.startsWith('--') ? getVar(v) : v; };
export class Blips {
  list: Blip[] = []; private id = 0; private out: Mark[] = []; private pool: Mark[] = [];
  constructor(private c: Ctx) { }
  add(d: BlipDef): Blip { const b: Blip = Object.assign(d, { id: ++this.id, remove: () => { const i = this.list.indexOf(b); if (i >= 0) this.list.splice(i, 1); } }) as Blip; this.list.push(b); return b; }
  private put(i: number): Mark { return this.pool[i] ??= { x: 0, y: 0, z: 0, icon: '', color: '', label: '', prio: 0, clamp: false, dist: 0, h: false, kind: 'place', ref: null, pulse: 0 }; }
  /** marks of this frame, lowest priority first; the array is reused */
  marks(s: HudState): Mark[] {
    const o = this.out; o.length = 0; let n = 0; for (const b of this.list) { let p: ArrayLike<number>; try { p = posOf(b.pos); } catch { continue; } if (!p) continue; const story = STORY.has(b.icon) || !!b.route, m = this.put(n++); m.x = p[0]; m.y = p[1]; m.z = p[2]; m.icon = b.icon; m.color = markColor(b.icon, b.color); m.label = b.label ?? ''; m.prio = b.prio ?? (b.route ? 9 : story ? 6 : 3); m.clamp = b.dist === undefined ? story : false; m.dist = b.dist ?? (story ? 1e9 : 900); m.h = b.h !== false && (story || !!b.h); m.kind = b.icon === 'person' || b.icon === 'enemy' ? 'person' : story ? 'story' : 'place'; m.ref = b; m.pulse = 0; o.push(m); }
    const w = s.wanted; for (const u of w.units) { const p = u.pos ?? u; if (!p || p[0] === undefined) continue; const m = this.put(n++); m.x = p[0]; m.y = p[1] ?? 0; m.z = p[2]; m.icon = u.kind ?? 'police'; m.color = getVar('--mar'); m.label = ''; m.prio = 7; m.clamp = false; m.dist = 700; m.h = false; m.kind = 'unit'; m.ref = u; m.pulse = u.sees || w.state === 'pursuit' ? 1 : 0; o.push(m); }
    for (const q of w.witness) { const p = q.pos ?? q; if (!p || p[0] === undefined) continue; const m = this.put(n++); m.x = p[0]; m.y = p[1] ?? 0; m.z = p[2]; m.icon = 'phone'; m.color = getVar('--coral'); m.label = ''; m.prio = 8; m.clamp = true; m.dist = 260; m.h = true; m.kind = 'person'; m.ref = q; m.pulse = 1; o.push(m); }
    return o.sort((a, b) => a.prio - b.prio);
  }
  /** target of the road route: the newest mark with route:true */
  get routed(): Blip | null { for (let i = this.list.length - 1; i >= 0; i--) if (this.list[i].route) return this.list[i]; return null; }
}
/** cut corner like the cliff: every mark of the game sits on this slanted chip */
export function chip(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) { const s = h * .182; g.beginPath(); g.moveTo(x - w / 2 + s, y - h / 2); g.lineTo(x + w / 2 + s, y - h / 2); g.lineTo(x + w / 2 - s, y + h / 2); g.lineTo(x - w / 2 - s, y + h / 2); g.closePath(); }
const sprites = new Map<string, HTMLCanvasElement>();
/** pre-rendered mark: story = coloured chip with dark sign, place = dark chip with light sign, person = plain dot */
export function sprite(icon: string, color: string, kind: Mark['kind'], size: number, dpr: number): HTMLCanvasElement {
  const key = `${icon}|${color}|${kind}|${Math.round(size * 4)}|${dpr}`; let c = sprites.get(key); if (c) return c; if (sprites.size > 400) sprites.clear(); c = document.createElement('canvas'); const S = Math.ceil(size * 1.9 * dpr); c.width = c.height = S; const g = c.getContext('2d')!; g.scale(dpr, dpr); const m = S / dpr / 2, ink = `rgb(${getVar('--ink')})`; const sign = (col: string, k: number) => { g.save(); g.translate(m - size * k / 2, m - size * k / 2); g.scale(size * k / 24, size * k / 24); g.fillStyle = col; g.fill(path(icon), 'evenodd'); g.restore(); };
  g.lineJoin = 'round'; if (kind === 'story') { if (icon === 'waypoint' || icon === 'objective' || icon === 'mission') { g.save(); g.translate(m - size * .62, m - size * .62); g.scale(size * 1.24 / 24, size * 1.24 / 24); g.lineWidth = 4.600; g.strokeStyle = ink; const p = path(icon); g.stroke(p); g.fillStyle = color; g.fill(p, 'evenodd'); g.restore(); } else { chip(g, m, m, size * 1.12, size * 1.12); g.lineWidth = size * .2; g.strokeStyle = ink; g.stroke(); g.fillStyle = color; g.fill(); sign(ink, .84); } }
  else if (kind === 'place') { chip(g, m, m, size * 1.06, size * 1.06); g.globalAlpha = .9; g.fillStyle = ink; g.fill(); g.globalAlpha = 1; sign(color, .78); }
  else if (kind === 'unit') { g.save(); g.translate(m, m); g.beginPath(); g.moveTo(0, -size * .46); g.lineTo(size * .4, size * .34); g.lineTo(0, size * .16); g.lineTo(-size * .4, size * .34); g.closePath(); g.lineWidth = size * .26; g.strokeStyle = ink; g.stroke(); g.fillStyle = color; g.fill(); g.restore(); }
  else if (icon === 'phone') { chip(g, m, m, size * 1.06, size * 1.06); g.lineWidth = size * .18; g.strokeStyle = ink; g.stroke(); g.fillStyle = color; g.fill(); sign(ink, .86); }
  else { g.beginPath(); g.arc(m, m, size * .32, 0, 7); g.lineWidth = size * .24; g.strokeStyle = ink; g.stroke(); g.fillStyle = color; g.fill(); }
  sprites.set(key, c); return c;
}
export const clearSprites = () => sprites.clear(); onRelight(clearSprites);
