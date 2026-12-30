import { Chart } from './chart';
import { addressLayer } from '../../core/addressLayer';
import { doorControl, warmNumbers } from '../../ui/map/doorOverlay';
import { MapSearch } from './search';
import type { Destination } from './chart';
import { icon } from './icons';
import { Radar, contains, drawSheet } from './sheet';
import type { Hit, MapFilter, View, Rect } from './sheet';
import { clamp, distance, formatDistance, setText } from './types';
import { desk } from './desk';
import type { MobileHUDOptions, MobileHUDState } from './types';

type Finger = { x: number; y: number };
const maxScale = () => addressLayer.active ? 8 : 2.2;
const initial: MobileHUDState = { x: 0, z: 0, yaw: 0, hp: 1, money: 0, street: '', driving: false, speed: 0 };

function markup(es: boolean) {
  const say = (a: string, b: string) => es ? a : b;
  const btn = (key: 'close'|'plus'|'minus'|'locate', name: string) =>
    `<button type="button" class="mh-map-${key}" aria-label="${name}">${icon(key)}</button>`;
  return `
    <canvas role="img" aria-label="${say('Mapa interactivo de Lima', 'Interactive map of Lima')}"></canvas>
    <div class="mh-map-title"><div>${say('Lima · Perú', 'Lima · Peru')}</div><strong>Miraflores</strong></div>
    <div class="mh-map-filters" role="group" aria-label="${say('Filtrar mapa','Filter map')}">
      <button type="button" data-filter="all" aria-pressed="true">${say('Todo','All')}</button>
      <button type="button" data-filter="games" aria-pressed="false">${say('Juegos','Games')}</button>
      <button type="button" data-filter="places" aria-pressed="false">${say('Lugares','Places')}</button>
    </div>
    <button type="button" class="mh-map-routes">${say('Rutas del Perú','Peru road trips')}${icon('go')}</button>
    <div class="mh-scale"><span></span><i></i></div>
    ${btn('close', say('Cerrar mapa','Close map'))}
    <div class="mh-map-tools">
      ${btn('plus', say('Acercar','Zoom in'))}
      ${btn('minus', say('Alejar','Zoom out'))}
      ${btn('locate', say('Mi ubicación','My location'))}
    </div>
    <div class="mh-map-hint">${icon('pin')}<span></span></div>
    <div class="mh-map-panel" hidden>
      <button type="button" class="mh-map-clear" aria-label="${say('Quitar marcador','Clear pin')}">${icon('close')}</button>
      <div><strong></strong><small></small></div>
      <button type="button" class="mh-travel">${say('Viajar','Travel')}${icon('go')}</button>
    </div>
    <button type="button" class="mh-retry" hidden>${say('Volver a cargar el mapa','Reload map')}</button>`;
}

/** Touch-only game overlay. All map gestures are confined to its canvas. */
export class TouchMap {
  open = false;
  private root = document.createElement('section');
  private radar: Radar;
  private canvas: HTMLCanvasElement;
  private chart?: Chart;
  private search: MapSearch;
  private releaseControl: () => void;
  private state = initial;
  private selected?: Destination;
  private view: View = { x: 0, z: 0, width: 1, height: 1, scale: .2 };
  private offset = { x: 0, y: 0 };
  private minScale = .06;
  private request = 0;
  private observer: ResizeObserver;
  private fingers = new Map<number, Finger>();
  private tap?: Finger & { t: number };
  private hits: Hit[] = [];
  private reserved: Rect[] = [];
  private hint: HTMLElement;
  private panel: HTMLElement;
  private scale: HTMLElement;
  private plus: HTMLButtonElement;
  private minus: HTMLButtonElement;
  private retry: HTMLButtonElement;
  private disposed = false;
  private loading = false;
  private filter: MapFilter = 'all';

  constructor(private host: HTMLElement, private opts: MobileHUDOptions, close: () => void, signal: AbortSignal) {
    this.radar = new Radar(host.querySelector('.mh-radar canvas')!);
    this.root.className = 'mh-map';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', opts.es ? 'Mapa' : 'Map');
    this.root.innerHTML = markup(opts.es);
    host.append(this.root);
    this.hint = this.root.querySelector('.mh-map-hint')!;
    this.panel = this.root.querySelector('.mh-map-panel')!;
    this.scale = this.root.querySelector('.mh-scale')!;
    this.plus = this.root.querySelector('.mh-map-plus')!;
    this.minus = this.root.querySelector('.mh-map-minus')!;
    this.retry = this.root.querySelector('.mh-retry')!;
    const c = this.canvas = this.root.querySelector('canvas')!;
    this.search=new MapSearch(this.root,opts.es,q=>({
      from:this.state,matches:this.chart?.search(q,this.state)??[],
    }),match=>{
      const dest=match.type==='address'?{...match,address:true}:this.chart?.destination(match,this.opts.es,match.name);
      if(!dest){this.select(undefined,opts.es?'Elige un punto dentro del mapa':'Choose a point inside the map');return;}
      this.view.x=dest.x;this.view.z=dest.z;
      this.view.scale=match.type==='address' ? 6 : match.type==='zone'||match.type==='district' ? .5 : 1.2;
      this.select(dest);
    },signal);
    let version = addressLayer.revision;
    const control = doorControl(() => opts.es, () => {
      this.reserved = [];
      if (version !== addressLayer.revision) {
        version = addressLayer.revision;
        this.hits = [];
        if (this.selected?.address) this.select();
        this.search.refresh();
      }
      this.render();
    }, signal);
    this.root.append(control.el);
    this.releaseControl = control.off;
    c.addEventListener('touchstart', e => e.preventDefault(), { signal, passive: false });
    c.addEventListener('pointerdown', e => this.start(e), { signal });
    c.addEventListener('pointermove', e => this.move(e), { signal });
    c.addEventListener('pointerup', e => this.end(e), { signal });
    c.addEventListener('pointercancel', () => this.reset(), { signal });
    c.addEventListener('lostpointercapture', e => { if (this.fingers.has(e.pointerId)) this.reset(); }, { signal });
    c.addEventListener('wheel', e => {
      e.preventDefault();
      this.zoom(Math.exp(-e.deltaY * .002), this.coords(e));
    }, { passive: false, signal });
    this.plus.addEventListener('click', () => this.zoom(1.65), { signal });
    this.minus.addEventListener('click', () => this.zoom(1/1.65), { signal });
    this.retry.addEventListener('click', () => void this.load(), { signal });
    this.root.querySelector('.mh-map-routes')!.addEventListener('click', () => {
      // Opening the map has already saved the current free-roam session.
      location.assign('/?trip=routes&mobile=1&lang='+(opts.es?'es':'en'));
    }, { signal });
    this.root.querySelector('.mh-map-close')!.addEventListener('click', close, { signal });
    for (const btn of this.root.querySelectorAll<HTMLButtonElement>('.mh-map-filters button')) {
      btn.addEventListener('click', () => {
        const next = (btn.dataset.filter as MapFilter) || 'all';
        if (next === this.filter) return;
        this.filter = next;
        for (const other of this.root.querySelectorAll<HTMLButtonElement>('.mh-map-filters button')) {
          other.setAttribute('aria-pressed', String(other === btn));
        }
        this.reserved = [];
        this.render();
      }, { signal });
    }
    this.root.querySelector('.mh-map-clear')!.addEventListener('click', () => this.select(), { signal });
    this.root.querySelector('.mh-map-locate')!.addEventListener('click', () => {
      this.select();
      this.view.x = this.state.x; this.view.z = this.state.z;
      this.view.scale = Math.max(this.view.scale, .45);
      this.render();
    }, { signal });
    this.root.querySelector('.mh-travel')!.addEventListener('click', () => {
      if (!this.open || !this.selected) return;
      const { x, z } = this.selected;
      this.opts.onTravel(x, z);
      close();
    }, { signal });
    this.observer = new ResizeObserver(() => { if (this.open) this.size(); });
    this.observer.observe(this.root);
    void this.load();
  }

  private async load() {
    if (this.loading) return;
    this.loading = true;
    this.retry.hidden = true;
    this.select();
    try {
      const chart = await Chart.load();
      if (this.disposed) return;
      this.chart = chart;
      this.search.ready();
      this.radar.invalidate();
      this.select();
      if (this.open) this.size();
      else if (!this.host.hidden) this.radar.draw(this.state, chart);
    } catch {
      if (!this.disposed) { this.retry.hidden = false; this.hint.hidden = true; }
    } finally { this.loading = false; }
  }

  district(p:{x:number;z:number}) { return this.chart?.district(p); }

  update(state: MobileHUDState) {
    this.state = state;
    if (this.open || this.host.hidden) return;
    this.radar.draw(state, this.chart);
  }

  show(open: boolean) {
    this.open = open;
    this.root.hidden = !open;
    this.reset();
    if (!open) {
      this.search.dismiss();
      this.hits = [];
      this.chart?.trim();
      this.canvas.width = this.canvas.height = 0;
      if (this.request) cancelAnimationFrame(this.request);
      this.request = 0;
      this.radar.invalidate();
      return;
    }
    void warmNumbers().then(() => { if (this.open && !this.disposed) this.search.refresh(); });
    this.size();
    const v = this.view, state = this.state;
    setText(this.root.querySelector('.mh-map-title strong')!,state.zone||'Miraflores');
    v.x = state.x; v.z = state.z;
    v.scale = Math.min(v.width, v.height) / 1950;
    if (state.target) {
      const dx = state.target.x - state.x, dz = state.target.z - state.z;
      v.x += dx/2; v.z += dz/2;
      v.scale = Math.min(v.scale, (v.width - 150) / (Math.abs(dx) || 1), (v.height - 145) / (Math.abs(dz) || 1));
    }
    this.select();
  }

  private size() {
    const box = this.canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    this.offset = { x: box.left, y: box.top };
    this.reserved = [];
    const v = this.view;
    v.width = box.width; v.height = box.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2000000 / (v.width * v.height)));
    this.canvas.width = Math.round(v.width*dpr);
    this.canvas.height = Math.round(v.height*dpr);
    const [x0, z0, x1, z1] = this.chart?.box || [-3600, -2600, 3640, 2680];
    this.minScale = Math.max(v.width / (x1-x0), v.height / (z1-z0)) * .74;
    this.render();
  }

  private render() {
    if (!this.open || !this.chart || this.request) return;
    this.request = requestAnimationFrame(() => {
      this.request = 0;
      const chart = this.chart!, c = this.canvas, g = c.getContext('2d')!, v = this.view;
      const [x0,z0,x1,z1] = chart.box;
      v.x = clamp(v.x, x0, x1); v.z = clamp(v.z, z0, z1);
      v.scale = clamp(v.scale, this.minScale, maxScale());
      g.setTransform(c.width / v.width, 0, 0, c.height / v.height, 0, 0);
      if (!this.reserved.length) {
        // Keep map labels clear of the title, scale and touch controls.
        for (const el of this.root.children) {
          if (el === c || (el as HTMLElement).hidden) continue;
          const r = el.getBoundingClientRect(), { x, y } = this.offset;
          this.reserved.push({ left: r.left-x-5, right: r.right-x+5, top: r.top-y-5, bottom: r.bottom-y+5 });
        }
      }
      if(v.scale>=.58)chart.loadBuildings(()=>this.render());
      this.hits = drawSheet(g, chart, this.state, v, this.reserved, this.selected, this.filter);
      this.minus.disabled = v.scale <= this.minScale;
      this.plus.disabled = v.scale >= maxScale();
      const metres = [1000,500,250,100,50,25,10].find(m => m*v.scale < 90) || 10;
      setText(this.scale.querySelector('span')!, formatDistance(metres, this.opts.es));
      this.scale.querySelector('i')!.style.width = (metres * v.scale) + 'px';
    });
  }

  private coords(e: MouseEvent) { return { x: e.clientX - this.offset.x, y: e.clientY - this.offset.y }; }
  private world(p: Finger) {
    const v = this.view;
    return { x: v.x + (p.x - v.width/2) / v.scale, z: v.z + (p.y - v.height/2) / v.scale };
  }
  private zoom(factor: number, pivot?: Finger, next = pivot) {
    const v = this.view, anchor = pivot ? this.world(pivot) : undefined;
    v.scale = clamp(v.scale * factor, this.minScale, maxScale());
    if (anchor && next) {
      v.x = anchor.x - (next.x - v.width/2) / v.scale;
      v.z = anchor.z - (next.y - v.height/2) / v.scale;
    }
    this.render();
  }
  private start(e: PointerEvent) {
    if (!this.chart || e.button !== 0) return;
    e.preventDefault();
    if(this.search.open){this.search.dismiss();return;}
    const p = this.coords(e);
    this.tap = this.fingers.size ? undefined : { ...p, t: performance.now() };
    this.fingers.set(e.pointerId, p);
    this.canvas.setPointerCapture(e.pointerId);
  }
  private move(e: PointerEvent) {
    const old = this.fingers.get(e.pointerId);
    if (!old) return;
    const next = this.coords(e);
    if (this.tap && Math.hypot(this.tap.x-next.x, this.tap.y-next.y) < 8) return;
    this.tap = undefined;
    if (this.fingers.size === 1) this.zoom(1, old, next);
    else if (this.fingers.size === 2) {
      const other = [...this.fingers.values()].find(f => f !== old)!;
      const center = (p: Finger) => ({ x: (p.x+other.x)/2, y: (p.y+other.y)/2 });
      const span = (p: Finger) => Math.max(6, Math.hypot(p.x-other.x, p.y-other.y));
      this.zoom(span(next) / span(old), center(old), center(next));
    }
    this.fingers.set(e.pointerId, next);
  }
  private end(e: PointerEvent) {
    if (!this.fingers.delete(e.pointerId)) return;
    const tap = this.tap, p = this.coords(e);
    this.tap = undefined;
    if (!tap || !this.chart || performance.now() - tap.t > 650 || Math.hypot(tap.x-p.x, tap.y-p.y) >= 8) return;
    const hit = this.hits.find(b => contains(b,p.x,p.y));
    const marker = hit?.marker;
    const dest = hit?.address ? { ...hit.marker, address:true }
      : this.chart.destination(marker || this.world(p), this.opts.es, marker?.name);
    if (dest) {
      if (marker?.detail) dest.detail = marker.detail;
      this.select(dest);
      // Keep the preview visible above the action area and out of the notch.
      const v = this.view, margin = Math.min(110, v.height*.29);
      v.x = clamp(v.x, dest.x - (v.width/2-70)/v.scale, dest.x + (v.width/2-70)/v.scale);
      v.z = clamp(v.z, dest.z - (v.height/2-margin)/v.scale, dest.z + (v.height/2-margin)/v.scale);
    } else this.select(undefined, this.opts.es ? 'Elige un punto dentro del mapa' : 'Choose a point inside the map');
  }

  private select(place?: Destination, message?: string) {
    this.selected = place;
    this.reserved = [];
    const es = this.opts.es;
    this.panel.hidden = !place;
    this.hint.hidden = !!place || !this.retry.hidden;
    const zone=place&&this.chart?.district(place);
    setText(this.root.querySelector('.mh-map-title strong')!,zone||this.state.zone||'Miraflores');
    if (place) {
      setText(this.panel.querySelector('strong')!, place.name);
      const sub = place.detail || (place.coastal ? (es ? 'En la costa' : 'On the coast') : (es ? 'Viaje rápido' : 'Fast travel'));
      setText(this.panel.querySelector('small')!, sub + ' · ' + formatDistance(distance(place, this.state), es));
    } else {
      const hint = this.chart ? desk.on ? (es ? 'Haz clic en el mapa para viajar' : 'Click the map to travel') : (es ? 'Toca el mapa para viajar' : 'Tap the map to travel') : (es ? 'Cargando mapa…' : 'Loading map…');
      setText(this.hint.querySelector('span')!, message || hint);
    }
    this.render();
  }

  reset() {
    for (const id of this.fingers.keys()) if (this.canvas.hasPointerCapture(id)) this.canvas.releasePointerCapture(id);
    this.fingers.clear();
    this.tap = undefined;
  }
  dispose() {
    this.disposed = true;
    this.releaseControl();
    this.observer.disconnect();
    this.radar.dispose();
    this.show(false);
    this.chart = undefined;
  }
}
