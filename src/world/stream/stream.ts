import { NT, NTX, TX0, TZ0, TILE } from './grid';
/** Which tiles are resident. Every kind of content registers a layer; the streamer starts and stops tiles by distance to the focus points, nearest and most in view first. */
export interface Tile { i: number; tx: number; tz: number; cx: number; cz: number; y0: number; y1: number; /** distance to the nearest focus, 3-D box distance */ d3: number; /** horizontal distance to the nearest body focus (player, vehicles) */ d2: number; pr: number }
export interface Layer { name: string; /** load when closer than, unload when farther than */ rIn: number; rOut: number; /** measure from the body focus (collision, entities) instead of the eye */ body?: boolean; max: number; start(t: Tile): Promise<void> | void; stop(t: Tile): void; state: Uint8Array; busy: number; token: Uint32Array; only?: Uint8Array | null }
export interface Focus { x: number; y: number; z: number; body: boolean }
export class Streamer {
  tiles: Tile[] = []; layers: Layer[] = []; foci: Focus[] = []; dir = [0, 0, 1]; private t = 1e9; private lx = 1e9; private ly = 0; private lz = 0; now = 0; force = true;
  constructor(y: (x: number, z: number) => number) { for (let i = 0; i < NT; i++) { const tx = TX0 + i % NTX, tz = TZ0 + Math.floor(i / NTX), cx = (tx + .5) * TILE, cz = (tz + .5) * TILE; let a = 1e9, b = -1e9; for (const [u, v] of [[0, 0], [-60, -60], [60, -60], [-60, 60], [60, 60]]) { const h = y(cx + u, cz + v); a = Math.min(a, h); b = Math.max(b, h); } this.tiles.push({ i, tx, tz, cx, cz, y0: a, y1: b, d3: 1e9, d2: 1e9, pr: 1e9 }); } }
  add(l: Omit<Layer, 'state' | 'busy' | 'token'>): Layer { const L = Object.assign(l, { state: new Uint8Array(NT), busy: 0, token: new Uint32Array(NT) }) as Layer; this.layers.push(L); return L; }
  /** 0 not resident, 1 loading, 2 ready */
  st(l: Layer, i: number) { return i < 0 ? 2 : l.state[i]; }
  update(dt: number) {
    this.t += dt; const f0 = this.foci[0]; if (!f0) return; const mv = Math.abs(f0.x - this.lx) + Math.abs(f0.y - this.ly) + Math.abs(f0.z - this.lz); if (!this.force && !(this.t > .12 && mv > 3) && this.t < .5) return; this.force = false; this.t = 0; this.lx = f0.x; this.ly = f0.y; this.lz = f0.z;
    const F = this.foci, H = 64; for (const t of this.tiles) { let d3 = 1e9, d2 = 1e9; for (const f of F) { const dx = Math.max(Math.abs(f.x - t.cx) - H, 0), dz = Math.max(Math.abs(f.z - t.cz) - H, 0), h = dx * dx + dz * dz, dy = f.y > t.y1 ? f.y - t.y1 : f.y < t.y0 ? t.y0 - f.y : 0; if (f.body && h < d2) d2 = h; const q = h + dy * dy; if (q < d3) d3 = q; } t.d3 = Math.sqrt(d3); t.d2 = Math.sqrt(d2); const vx = t.cx - f0.x, vz = t.cz - f0.z, vl = Math.hypot(vx, vz) || 1; t.pr = t.d3 * (vl < 100 ? 1 : 1.25 - .45 * (vx * this.dir[0] + vz * this.dir[2]) / vl); }
    for (const l of this.layers) this.step(l);
  }
  private step(l: Layer) {
    const want: Tile[] = []; for (const t of this.tiles) { const d = l.body ? t.d2 : t.d3, s = l.state[t.i]; if (s === 0) { if (d < l.rIn && (!l.only || l.only[t.i])) want.push(t); } else if (d > l.rOut) { l.state[t.i] = 0; l.token[t.i]++; if (s === 1) l.busy--; try { l.stop(t); } catch (e) { console.error('[world] stop', l.name, e); } } }
    if (!want.length || l.busy >= l.max) return; want.sort((a, b) => (l.body ? a.d2 - b.d2 : a.pr - b.pr)); for (const t of want) { if (l.busy >= l.max) break; this.start(l, t); }
  }
  private start(l: Layer, t: Tile) { l.state[t.i] = 1; const k = ++l.token[t.i]; l.busy++; const done = () => { if (l.token[t.i] !== k) return; l.state[t.i] = 2; l.busy--; this.force = true; }; try { const p = l.start(t); if (p) p.then(done, e => { if (e?.name !== 'AbortError') console.error('[world] tile', l.name, t.tx, t.tz, e?.message ?? e); done(); }); else done(); } catch (e) { console.error('[world] tile', l.name, t.tx, t.tz, e); done(); } }
  /** still wanted? (async work checks this before it touches the scene) */
  alive(l: Layer, t: Tile, k: number) { return l.token[t.i] === k && l.state[t.i] !== 0; }
  /** everything within r metres of a point that belongs there is resident */
  settled(x: number, z: number, r: number) { for (const t of this.tiles) { const d = Math.hypot(Math.max(Math.abs(x - t.cx) - TILE / 2, 0), Math.max(Math.abs(z - t.cz) - TILE / 2, 0)); if (d >= r) continue; for (const l of this.layers) if (l.state[t.i] !== 2 && d < l.rIn * .8 && (!l.only || l.only[t.i])) return false; } return true; }
  /** build one tile of a layer again */
  redo(l: Layer, i: number) { const t = this.tiles[i]; if (!t || !l.state[i]) return; if (l.state[i] === 1) l.busy--; l.state[i] = 0; l.token[i]++; l.stop(t); this.force = true; }
  /** drop everything of a layer (settings changed) */
  reset(l: Layer) { for (const t of this.tiles) if (l.state[t.i]) { if (l.state[t.i] === 1) l.busy--; l.state[t.i] = 0; l.token[t.i]++; l.stop(t); } this.force = true; }
}
