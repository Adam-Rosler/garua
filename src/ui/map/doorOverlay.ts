import { addressLayer, hasDoorOverlay } from '../../core/addressLayer';
import { credit, licenseURL, sourceURL, streetKey, type AddressMark } from '../../core/addressforall';
import { loadJSON } from '../../core/gbin';

export type NumberIndex = [string[], Record<string, [number, number, number][]>];
export type MapAddress = { name: string; x: number; z: number };
let base: NumberIndex | undefined, pending: Promise<void> | undefined;

export function warmNumbers() {
  if (base) return Promise.resolve();
  return pending ??= loadJSON<NumberIndex>('data/ui/addresses.json')
    .then(data => {
      if (!Array.isArray(data?.[0]) || !data[1]) throw new Error('Invalid address index');
      base = data;
    })
    .catch(() => { console.warn('[map] Base address search unavailable'); })
    .finally(() => { pending = undefined; });
}

/** Query the two independent sources at request time. No merged address index is retained. */
export function numberMatches(query: string, from: { x: number; z: number }, index = base) {
  const overlay = addressLayer.active, matches: MapAddress[] = [];
  const suffix = query.trim().match(/\b([1-9]\d{0,4})\s*([a-z])$/i);
  const tokens = streetKey(query.replace(/\b([0-9]+)([a-zA-Z])\b/g, '$1 $2')).split(' ');
  const seen = new Set<string>();
  const add = (street: string, n: string, x: number, z: number) => {
    if (suffix && n.toUpperCase() !== suffix[1] + ' ' + suffix[2].toUpperCase()) return;
    const name = street + ' ' + n, words = streetKey(name).split(' ');
    if (!tokens.every(t => words.some(w => w === t || (!/^\d+$/.test(t) && w.startsWith(t))))) return;
    const id = name + '|' + x + '|' + z;
    if (seen.has(id)) return;
    seen.add(id);
    matches.push({ name, x, z });
  };
  for (const n of new Set(tokens)) {
    if (!/^[1-9]\d{0,4}$/.test(n)) continue;
    if (index) for (const [i, x, z] of index[1][n] ?? []) {
      if (!overlay?.contains(x, z)) add(index[0][i], n, x, z);
    }
    if (overlay) for (const p of overlay.numbered(n)) add(p.street, p.label, p.x, p.z);
  }
  const distance = (p: MapAddress) => (p.x - from.x) ** 2 + (p.z - from.z) ** 2;
  return matches.sort((a, b) => distance(a) - distance(b));
}

export function doorControl(es: () => boolean, redraw: () => void, signal?: AbortSignal, available = hasDoorOverlay) {
  const el = document.createElement('div'), button = document.createElement('button');
  const name = document.createElement('span'), state = document.createElement('b');
  const details = document.createElement('div');
  el.className = 'door-layer';
  if (!available) {
    el.hidden = true;
    return { el, refresh: () => {}, off: () => {} };
  }
  button.type = 'button';
  button.dataset.nav = '';
  button.setAttribute('role', 'switch');
  button.append(name, state);
  state.setAttribute('aria-live', 'polite');
  const link = (text: string, href: string) => {
    const a = document.createElement('a');
    a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = text;
    return a;
  };
  const changes = document.createElement('span'), hint = document.createElement('strong');
  details.append(hint, document.createElement('br'), link(credit, sourceURL), document.createElement('br'),
                 changes, ' · ', link('CC BY 4.0', licenseURL));
  el.append(button, details);
  const refresh = () => {
    const spanish = es(), status = addressLayer.status;
    name.textContent = spanish ? 'Números de Miraflores' : 'Miraflores door numbers';
    hint.textContent = spanish ? 'Acércate para ver las puertas' : 'Zoom in to see doors';
    changes.textContent = spanish ? 'AddressForAll · Adaptación' : 'AddressForAll · Adapted';
    state.textContent = status === 'loading' ? (spanish ? 'Cargando…' : 'Loading…')
      : status === 'unavailable' ? (spanish ? 'Reintentar' : 'Retry')
      : status === 'on' ? (spanish ? 'Sí' : 'On') : (spanish ? 'No' : 'Off');
    details.hidden = status !== 'on';
    button.setAttribute('aria-checked', String(status === 'on'));
    button.setAttribute('aria-busy', String(status === 'loading'));
    button.title = status === 'unavailable'
      ? (spanish ? 'La capa no está disponible. Reintentar' : 'Layer unavailable. Retry')
      : (spanish ? 'Direcciones de Miraflores · Acércate para ver los números' :
        'Miraflores addresses · Zoom in to see numbers');
  };
  button.addEventListener('click', () => {
    void addressLayer.set(addressLayer.status === 'off' || addressLayer.status === 'unavailable');
  }, { signal });
  const off = addressLayer.subscribe(() => { refresh(); redraw(); }, signal);
  refresh();
  return { el, refresh, off };
}

export interface AddressHit extends MapAddress {
  left: number; top: number; right: number; bottom: number;
}

/** The dots never move. Decluttering suppresses overlapping text only. */
export function drawDoors(g: CanvasRenderingContext2D,
                          view: { x: number; z: number; width: number; height: number; scale: number },
                          free: (x: number, y: number, hw: number, hh: number) => boolean,
                          unit = 1) {
  const hits: AddressHit[] = [];
  const layer = addressLayer.active, { x, z, width, height, scale } = view;
  if (!layer || scale < 2.8) return hits;
  const dx = width / (2 * scale), dz = height / (2 * scale);
  const groups = new Map<string, AddressMark[]>();
  for (const p of layer.nearby(x - dx, z - dz, x + dx, z + dz)) {
    const k = p.x + '|' + p.z;
    const existing = groups.get(k);
    if (existing) existing.push(p);
    else groups.set(k, [p]);
  }
  g.save();
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.font = '700 ' + Math.max(10, 11 * unit) + 'px "Garua Text", sans-serif';
  for (const group of groups.values()) {
    const p = group[0], cx = width / 2 + (p.x - x) * scale, cy = height / 2 + (p.z - z) * scale;
    const label = [...new Set(group.map(q => q.label))].join(' / ');
    const name = [...new Set(group.map(q => q.street + ' ' + q.label))].join(' / ');
    const hw = g.measureText(label).width / 2 + 3 * unit, hh = 7 * unit, top = cy - 10 * unit;
    g.fillStyle = '#ffe3aa'; g.strokeStyle = '#0a2427'; g.lineWidth = 1.6 * unit;
    g.beginPath(); g.arc(cx, cy, 2.2 * unit, 0, Math.PI * 2); g.stroke(); g.fill();
    const text = free(cx, top, hw, hh);
    if (text) {
      g.lineWidth = 3.4 * unit;
      g.strokeText(label, cx, top); g.fillText(label, cx, top);
    }
    const radius = text ? hw : 4 * unit;
    hits.push({ name, x: p.x, z: p.z, left: cx - radius, right: cx + radius,
                top: text ? top - hh : cy - 4 * unit, bottom: cy + 4 * unit });
  }
  g.restore();
  return hits;
}
