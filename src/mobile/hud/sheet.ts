import type { Chart, Destination } from './chart';
import { drawDoors } from '../../ui/map/doorOverlay';
import type { Point, MobileHUDState, MobileMarker } from './types';

const ink = '#081719', ivory = '#fff3d9', gold = '#ffb71f', coast = '#7dd8d1';
const pi = Math.PI;
type G = CanvasRenderingContext2D;
export type Rect = { left: number; top: number; right: number; bottom: number };
export type Hit = Rect & { marker: MobileMarker; address?: boolean };
export type View = Point & { width: number; height: number; scale: number };
export const contains = (b: Rect, x: number, y: number) => x >= b.left && x <= b.right && y >= b.top && y <= b.bottom;
function rect(x: number, y: number, w: number, h = w): Rect {
  return { left: x - w/2, right: x + w/2, top: y - h/2, bottom: y + h/2 };
}

function circle(g: G, x: number, y: number, r: number, fill: string, line = '', width = 1) {
  g.beginPath(); g.arc(x, y, r, 0, 2*pi);
  g.fillStyle = fill; g.fill();
  if (line) { g.strokeStyle = line; g.lineWidth = width; g.stroke(); }
}

function label(g: G, text: string, x: number, y: number, color: string, line = 3.5) {
  g.lineWidth = line; g.strokeStyle = '#0b1b1de8'; g.strokeText(text, x, y);
  g.fillStyle = color; g.fillText(text, x, y);
}

function arrow(g: G, x: number, y: number, heading: number, mini = false) {
  g.save();
  g.translate(x, y); g.rotate(heading);
  if (mini) g.scale(.8, .8);
  circle(g, 0, 0, 15, '#48d6d332', '#79e2db83');
  g.beginPath(); g.moveTo(0,-11); g.lineTo(8,8); g.lineTo(0,5); g.lineTo(-8,8); g.closePath();
  g.lineWidth = 3.5; g.strokeStyle = ink; g.stroke();
  g.fillStyle = '#fffef5'; g.fill();
  g.restore();
}

function route(g: G, state: MobileHUDState, scale: number, mini: boolean) {
  const points = state.route;
  if (!points?.length || !state.target) return;
  g.lineCap = g.lineJoin = 'round';
  g.beginPath(); g.moveTo(state.x, state.z);
  for (const p of points) g.lineTo(p.x, p.z);
  g.lineTo(state.target.x, state.target.z);
  g.strokeStyle = '#42290b'; g.lineWidth = (mini ? 5.2 : 6) / scale; g.stroke();
  g.strokeStyle = gold; g.lineWidth = (mini ? 3 : 3.6) / scale; g.stroke();
}

function diamond(g: G, x: number, y: number, size: number) {
  g.save();
  g.translate(x, y); g.rotate(pi/4);
  g.fillStyle = gold; g.strokeStyle = ink; g.lineWidth = 2.4;
  g.fillRect(-size/2, -size/2, size, size); g.strokeRect(-size/2, -size/2, size, size);
  circle(g, 0, 0, size * .16, ink);
  g.restore();
}

function pin(g: G, x: number, y: number) {
  g.save();
  g.translate(x, y);
  g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-4, -7, -12, -11, -12, -19);
  g.arc(0, -19, 12, pi, 2*pi); g.bezierCurveTo(12, -11, 4, -7, 0, 0);
  g.strokeStyle = ink; g.lineWidth = 4; g.stroke();
  g.fillStyle = gold; g.fill();
  circle(g, 0, -19, 4.4, ink);
  g.restore();
}

const poiArt = {
  peer: 'M-2.7 -3A2.7 2.7 0 1 0 2.7 -3A2.7 2.7 0 1 0 -2.7 -3M-5 5A5 4 0 0 1 5 5',
  meeting: 'M-4 6V-6L5 -2L-4 1',
  school: 'M-7 -2 0 -5.5 7 -2 0 1.5ZM-4 0V4Q0 6 4 4V0M7 -2V2',
  mission: 'M0 -5V0M0 3.5V4',
  park: 'M0 -6 -5 0H-2L-6 4H6L2 0H5ZM0 4V6',
  place: 'M-6 -2 0 -5.5 6 -2ZM-4 0V3M0 0V3M4 0V3M-6 5H6',
  shop: 'M-5 -2H5L6 5H-6ZM-2 -2V-3a2 2 0 0 1 4 0V-2',
  car: 'M-6 3V-1L-4 -5H4L6 -1V3ZM-6 -1H6M-4 3V5M4 3V5M-3 1H-2M3 1H2',
  food: 'M-3 -6V6M-5 -6V-2Q-5 0 -3 0Q-1 0 -1 -2V-6M4 6V-6Q2 -5 2 1H4',
  game: 'M0 -6L1.9 -2L6 -1.4L3 1.4L3.8 5.5L0 3.5L-3.8 5.5L-3 1.4L-6 -1.4L-1.9 -2Z',
  music: 'M-2 5V-4L5 -6V3M-2 5A2 1.6 0 1 1 -5 5A2 1.6 0 1 1 -2 5M5 3A2 1.6 0 1 1 2 3A2 1.6 0 1 1 5 3',
  tour: 'M-6 -1Q0 -6 6 -1M-4 -1L0 5L4 -1',
};
const paths = new Map<string, Path2D>();
function badge(g: G, x: number, y: number, marker: MobileMarker) {
  const kind = marker.kind || 'place';
  if (kind === 'mission') { diamond(g, x, y, 18); return; }
  const fill = marker.color ?? (kind === 'park' ? '#a1d38f' : kind === 'school' ? '#c0b7fc' : coast);
  circle(g, x, y, 10.5, fill, ink, 2);
  g.save(); g.translate(x,y); g.strokeStyle = ink; g.lineWidth = 1.7;
  if (!paths.has(kind)) paths.set(kind, new Path2D(poiArt[kind]));
  g.stroke(paths.get(kind)!);
  g.restore();
}

/** Radar and sheet use the same chart. Cache a north-up area beyond the rim
 * so each camera turn needs only a small transformed blit. */
export class Radar {
  private off = document.createElement('canvas');
  private pos?: Point;
  private scale = 0;
  private nextFrame = 0;
  private last?: MobileHUDState;
  private painted = false;

  constructor(private canvas: HTMLCanvasElement) {
    this.off.width = this.off.height = 368;
  }

  invalidate() { this.last = undefined; this.pos = undefined; this.nextFrame = 0; }
  dispose() { this.off.width = this.off.height = this.canvas.width = this.canvas.height = 0; }

  draw(state: MobileHUDState, chart?: Chart) {
    const now = performance.now();
    if (now < this.nextFrame && this.painted) return;
    const old = this.last;
    if (old && old.x === state.x && old.z === state.z && old.yaw === state.yaw && old.cam === state.cam &&
        old.driving === state.driving && old.route === state.route && old.target === state.target &&
        old.markers === state.markers) return;
    this.last = { ...state };
    this.nextFrame = now + 1000 / 30;
    const g = this.canvas.getContext('2d')!;
    const scale = state.driving ? .25 : .43, size = this.off.width / 2, radius = 60;
    const angle = (state.cam ?? state.yaw) - pi;
    if (chart && (!this.pos || scale !== this.scale ||
        Math.hypot(state.x - this.pos.x, state.z - this.pos.z) * scale > size/2 - radius - 1)) {
      this.pos = { x: state.x, z: state.z };
      this.scale = scale;
      const c = this.off.getContext('2d')!, r = size / 2 / scale;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.fillStyle = ink; c.fillRect(0, 0, this.off.width, this.off.height);
      c.scale(2, 2); c.translate(size/2, size/2); c.scale(scale, scale); c.translate(-state.x, -state.z);
      chart.draw(c, [state.x-r, state.z-r, state.x+r, state.z+r], scale, true);
    }
    g.setTransform(2, 0, 0, 2, 120, 120);
    g.fillStyle = ink; g.fillRect(-radius, -radius, 120, 120);
    g.lineCap = g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.save(); g.rotate(angle);
    if (this.pos) {
      g.drawImage(this.off, (this.pos.x-state.x) * scale - size/2, (this.pos.z-state.z) * scale - size/2, size, size);
    } else {
      g.strokeStyle = '#213f42'; g.lineWidth = .8;
      for (let i = -40; i <= 40; i += 20) { g.strokeRect(i, -60, 20, 120); g.strokeRect(-60, i, 120, 20); }
    }
    g.save(); g.scale(scale, scale); g.translate(-state.x, -state.z); route(g, state, scale, true); g.restore();
    for (const m of state.markers || []) {
      if (m === state.target) continue;
      const x = (m.x-state.x)*scale, y = (m.z-state.z)*scale;
      if (x*x + y*y < 48**2) circle(g, x, y, m.kind==='meeting'?4.6:3.3, m.color ?? (m.kind === 'mission' ? gold : coast), ink, 1.6);
    }
    if (state.target) {
      const x = (state.target.x-state.x)*scale, y = (state.target.z-state.z)*scale;
      const k = Math.min(1, 48 / (Math.hypot(x, y) || 1));
      g.save(); g.translate(x*k, y*k); g.rotate(-angle); diamond(g, 0, 0, 11); g.restore();
    }
    g.restore();
    arrow(g, 0, 0, angle + pi - state.yaw, true);
    const northX = Math.sin(angle) * 50, northY = -Math.cos(angle) * 50;
    g.font = '850 11px "Garua Text", sans-serif';
    label(g, 'N', northX, northY + .4, ivory, 3.3);
    this.painted = true;
  }
}

export type MapFilter = 'all' | 'games' | 'places';
const isActivityKind = (k?: MobileMarker['kind']) => k === 'game' || k === 'music' || k === 'tour';

/** Declutter labels in screen pixels. Matching touch regions are emitted only
 * for symbols and names that survived collision checks and were painted. */
export function drawSheet(g: G, chart: Chart, state: MobileHUDState, view: View, reserved: Rect[], selected?: Destination, filter: MapFilter = 'all') {
  const { width: w, height: h, scale: s } = view;
  const ox = w / 2 - view.x * s, oy = h / 2 - view.z * s;
  const X = (x: number) => ox + x*s, Y = (z: number) => oy + z*s;
  g.fillStyle = '#0b1b1e'; g.fillRect(0, 0, w, h);
  g.save(); g.translate(ox, oy); g.scale(s, s);
  chart.draw(g, [(-ox-12)/s, (-oy-12)/s, (w-ox+12)/s, (h-oy+12)/s], s, false);
  route(g, state, s, false);
  g.restore();

  const hits: Hit[] = [], used: Rect[] = [...reserved, rect(X(state.x), Y(state.z), 38)];
  g.lineCap = g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (selected) used.push(rect(X(selected.x), Y(selected.z)-12, 34, 42));
  const free = (b: Rect) => !used.some(a => b.left < a.right && b.right > a.left && b.top < a.bottom && b.bottom > a.top);
  const visible = (x: number, y: number) => x > -12 && x < w+12 && y > -12 && y < h+12;

  const drawMarker = (m: MobileMarker, priority: number) => {
    const x = X(m.x), y = Y(m.z);
    if (!visible(x,y)) return;
    const area = rect(x, y, priority > 0 ? 35 : 46);
    if (priority < 3 && !free(area)) return;
    used.push(area);
    if (priority === 3) diamond(g, x, y, 19); else badge(g, x, y, m);
    hits.push({ ...rect(x, y, 40), marker: m });
    if (!priority && s < .56) return;
    const name = m.name;
    g.font = (priority >= 2 ? '800 13px' : '680 12px') + ' "Garua Text", sans-serif';
    const len = g.measureText(name).width;
    if (len > w * .65) return;
    const cx = Math.max(len/2 + 7, Math.min(w-len/2-7, x));
    for (const dy of [1,-1]) {
      const cy = y + (priority ? 27 : 33) * dy;
      const box = rect(cx, cy, len + 10, 18);
      if (free(box) && cy > 0 && cy < h) {
        used.push(box);
        hits.push({ ...box, marker: m });
        label(g, name, cx, cy, priority === 3 ? gold : ivory);
        break;
      }
    }
  };

  if (state.target) drawMarker(state.target, 3);
  for (const m of state.markers || []) {
    if (filter === 'games' && !isActivityKind(m.kind)) continue;
    if (filter === 'places' && isActivityKind(m.kind)) continue;
    drawMarker(m, 2);
  }
  if (filter !== 'games') for (const m of chart.markers) {
    const landmark = m.cat === 'landmark';
    if (s < m.minScale) break;
    drawMarker(m, landmark ? 1 : 0);
  }

  if (s < .40) {
    g.font = '790 12px "Garua Text", sans-serif';
    for (const { name, label: [x, z] } of chart.districts) {
      const cx = X(x), cy = Y(z);
      if (!visible(cx,cy)) continue;
      const str = name.toUpperCase(), box = rect(cx, cy, g.measureText(str).width + 28, 42);
      if (!free(box)) continue;
      used.push(box); label(g, str, cx, cy, '#b9d1ca', 4);
    }
  }
  if (s >= .20) {
    g.font = '610 11.5px "Garua Text", sans-serif';
    for (const [id, x, z, angle, group] of chart.streets) {
      const cx = X(x), cy = Y(z);
      if (!visible(cx, cy) || (s < .60 && group < 5)) continue;
      const text = chart.names[id];
      if (!text) continue;
      const len = g.measureText(text).width + 12;
      const box = rect(cx, cy, Math.abs(Math.cos(angle))*len + 16, Math.abs(Math.sin(angle))*len + 18);
      if (!free(box)) continue;
      used.push(box);
      g.save(); g.translate(cx, cy); g.rotate(angle);
      label(g, text, 0, 0, group > 4 ? '#e0d6bd' : '#bdd0c6');
      g.restore();
    }
  }
  for (const hit of drawDoors(g, view, (x,y,hw,hh) => {
    const box = rect(x,y,hw * 2,hh * 2);
    if (!free(box)) return false;
    used.push(box);
    return true;
  })) hits.push({ ...hit, marker:{name:hit.name, x:hit.x, z:hit.z}, address:true });
  arrow(g, X(state.x), Y(state.z), pi-state.yaw);
  if (selected) pin(g, X(selected.x), Y(selected.z));
  return hits;
}
