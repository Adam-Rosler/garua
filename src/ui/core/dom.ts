/** Tiny DOM kit: element factory, change-only setters, real-time animation helpers. */
import { tr, type Txt } from './lang';
export type Kid = Node | Txt | number | null | undefined | false | Kid[];
type Props = Record<string, any> | null;
const NS = 'http://www.w3.org/2000/svg';
function append(e: Element, k: Kid) {
  if (k == null || k === false) return;
  if (Array.isArray(k)) { for (const x of k) append(e, x); return; }
  if (k instanceof Node) { e.appendChild(k); return; }
  if (typeof k === 'object') { e.appendChild(bi(k)); return; }
  e.appendChild(document.createTextNode(String(k)));
}
/** span that follows the language switch */
export function bi(t: Txt): HTMLSpanElement { const s = document.createElement('span'); setL(s, t); return s; }
/** h('div.card.big', {onclick, style:{…}, data:{…}}, …children). Children: nodes, strings, numbers, {es,en} */
export function h(spec: string, props?: Props | Kid, ...kids: Kid[]): HTMLElement {
  const [tag, ...cls] = spec.split('.'); const e = document.createElement(tag || 'div'); if (cls.length) e.className = cls.join(' ');
  if (props && typeof props === 'object' && !(props instanceof Node) && !Array.isArray(props) && !('es' in props)) {
    for (const k in props as any) { const v = (props as any)[k]; if (v == null) continue; if (k === 'style') { for (const s in v) s.startsWith('--') ? e.style.setProperty(s, v[s]) : ((e.style as any)[s] = v[s]); } else if (k === 'data') Object.assign(e.dataset, v); else if (k === 'class') e.className += ' ' + v; else if (k in e && k !== 'list' && k !== 'role') (e as any)[k] = v; else e.setAttribute(k, v); }
  } else append(e, props as Kid);
  for (const k of kids) append(e, k); return e;
}
export function s(tag: string, attrs: Record<string, any> = {}, ...kids: (Node | null)[]): SVGElement { const e = document.createElementNS(NS, tag); for (const k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]); for (const k of kids) if (k) e.appendChild(k); return e; }
export function clear(e: Element) { while (e.firstChild) e.removeChild(e.firstChild); return e; }
export function fill(e: Element, ...kids: Kid[]) { clear(e); for (const k of kids) append(e, k); return e; }
/** like Element.append, but skips null and understands bilingual texts */
export function add<E extends Element>(e: E, ...kids: Kid[]): E { for (const k of kids) append(e, k); return e; }
/** setters that only touch the DOM when the value really changed */
const T = Symbol('t'), S = Symbol('s'), C = Symbol('c');
export function text(e: Element, v: string | number) { const x = String(v); if ((e as any)[T] !== x) { (e as any)[T] = x; e.textContent = x; } }
export function setL(e: HTMLElement, t: Txt) { if (typeof t === 'string') { if (e.dataset.es !== undefined) { delete e.dataset.es; delete e.dataset.en; } } else { e.dataset.es = t.es; e.dataset.en = t.en ?? t.es; } text(e, tr(t)); }
export function css(e: HTMLElement | SVGElement, k: string, v: string) { const m = (e as any)[S] ??= {}; if (m[k] !== v) { m[k] = v; k.startsWith('--') ? e.style.setProperty(k, v) : ((e.style as any)[k] = v); } }
export function cls(e: Element, name: string, on: boolean) { const m = (e as any)[C] ??= {}; if (m[name] !== on) { m[name] = on; e.classList.toggle(name, on); } }
/** forget cached class state after className was replaced */
export function show(e: HTMLElement, on: boolean) { cls(e, 'on', on); }
export const wait = (sec: number) => new Promise<void>(r => setTimeout(r, sec * 1000));
export const frame = () => new Promise<void>(r => requestAnimationFrame(() => r()));
/** CSS animation through WAAPI; resolves when finished, never rejects */
export function anim(e: Element, kf: Keyframe[] | PropertyIndexedKeyframes, sec: number, o: KeyframeAnimationOptions = {}): Promise<void> { if (!motion()) { o = { ...o, delay: 0 }; sec = Math.min(sec, .12); } const a = e.animate(kf, { duration: Math.max(1, sec * 1000), easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'both', ...o }); return a.finished.then(() => { }, () => { }); }
let _motion = true; export const motion = () => _motion; export const setMotion = (on: boolean) => { _motion = on; document.documentElement.classList.toggle('calm', !on); };
/** the graphics process was started again: drawings kept on canvases outside the page are empty */
const relit: (() => void)[] = []; export const onRelight = (f: () => void) => { relit.push(f); };
/** 2-D canvas that keeps its backing store in step with CSS size × device pixels */
export class Canvas {
  el = document.createElement('canvas'); g: CanvasRenderingContext2D; w = 0; h = 0; k = 1;
  constructor(cl = '', o: CanvasRenderingContext2DSettings = {}) { this.el.className = cl; this.g = this.el.getContext('2d', o)!; this.el.addEventListener('contextrestored', () => { for (const f of relit) f(); }); }
  /** css pixels; returns true when resized */
  size(w: number, h: number, dpr = Math.min(2, devicePixelRatio || 1)) { const W = Math.max(1, Math.round(w * dpr)), H = Math.max(1, Math.round(h * dpr)); this.k = dpr; if (this.el.width === W && this.el.height === H) return false; this.el.width = W; this.el.height = H; this.el.style.width = w + 'px'; this.el.style.height = h + 'px'; this.w = w; this.h = h; return true; }
  begin() { const g = this.g; g.setTransform(this.k, 0, 0, this.k, 0, 0); g.clearRect(0, 0, this.w, this.h); return g; }
}
