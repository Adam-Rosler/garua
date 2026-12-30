// Traffic-signal programs (public/data/net/signals.json): fixed-time plans on the simulation clock, vehicle groups + pedestrian groups, all heads of the city.
export const S_OFF = 0, S_RED = 1, S_AMBER = 2, S_GREEN = 3; export type VehState = 0 | 1 | 2 | 3;
export const W_NONE = 0, W_WALK = 1, W_FLASH = 2, W_STOP = 3;
export const HEAD = { off: 0, red: 1, amber: 2, green: 3, walk: 4, dont: 5, flash: 6 } as const; export const HEAD_NAME = ['off', 'red', 'amber', 'green', 'walk', 'dont', 'flash'] as const;
export interface SigJunction { id: number; j: number; name: string; pos: number[]; cycle: number; offset: number; yellow: number; allRed: number; groups: { road: number; lanes: number[]; green: number[][] }[]; ped: { walk: number[][]; flash: number; edges: number[] }[]; phases: any[] }
export interface SigHead { id: number; junction: number; group: number; kind: 'ped' | 'vehicle'; side: string; type: string; pos: number[]; yaw: number; tile: string; prop: number }

export class Signals {
  /** simulation seconds */ time = 0; readonly J: SigJunction[]; readonly heads: SigHead[]; /** per junction: 0 = running, else out of order (power cut, knocked over) */ readonly out: Uint8Array;
  private hs: Uint8Array; private byJ: number[][]; private refresh = 0;
  /** called with (head id, HEAD state) whenever a lamp changes */ onHead: ((id: number, state: number) => void) | null = null;
  constructor(d: { junctions: SigJunction[]; heads: SigHead[] }) { this.J = d.junctions; this.heads = d.heads; this.out = new Uint8Array(this.J.length); this.hs = new Uint8Array(this.heads.length).fill(255); this.byJ = this.J.map(() => []); for (const h of this.heads) this.byJ[h.junction]?.push(h.id); }
  phase(k: number) { const j = this.J[k]; const p = (this.time + j.offset) % j.cycle; return p < 0 ? p + j.cycle : p; }
  /** state of a vehicle group */
  group(k: number, g: number): VehState { if (this.out[k]) return S_OFF; const j = this.J[k], w = j.groups[g]?.green; if (!w) return S_OFF; const p = this.phase(k); for (let i = 0; i < w.length; i++) { if (p >= w[i][0] && p < w[i][1]) return S_GREEN; if (p >= w[i][1] && p < w[i][1] + j.yellow) return S_AMBER; } return S_RED; }
  /** seconds until the group's state changes */
  left(k: number, g: number): number { if (this.out[k]) return Infinity; const j = this.J[k], w = j.groups[g]?.green; if (!w || !w.length) return Infinity; const p = this.phase(k); let next = Infinity; for (let i = 0; i < w.length; i++) { if (p >= w[i][0] && p < w[i][1]) return w[i][1] - p; if (p >= w[i][1] && p < w[i][1] + j.yellow) return w[i][1] + j.yellow - p; const d = w[i][0] - p; next = Math.min(next, d >= 0 ? d : d + j.cycle); } return next; }
  /** seconds since the group turned green (−1 when it is not) */
  greenAge(k: number, g: number): number { if (this.out[k]) return -1; const w = this.J[k].groups[g]?.green; if (!w) return -1; const p = this.phase(k); for (let i = 0; i < w.length; i++) if (p >= w[i][0] && p < w[i][1]) return p - w[i][0]; return -1; }
  ped(k: number, g: number): number { if (k < 0 || this.out[k]) return W_NONE; const j = this.J[k], q = j.ped[g]; if (!q) return W_NONE; const p = this.phase(k); for (const w of q.walk) { if (p >= w[0] && p < w[1]) return W_WALK; if (p >= w[1] && p < w[1] + q.flash) return W_FLASH; } return W_STOP; }
  pedLeft(k: number, g: number): number { if (k < 0 || this.out[k]) return Infinity; const j = this.J[k], q = j.ped[g]; if (!q) return Infinity; const p = this.phase(k); let next = Infinity; for (const w of q.walk) { if (p >= w[0] && p < w[1]) return w[1] - p; if (p >= w[1] && p < w[1] + q.flash) return w[1] + q.flash - p; const d = w[0] - p; next = Math.min(next, d >= 0 ? d : d + j.cycle); } return next; }
  private headState(h: SigHead): number { const k = h.junction; if (this.out[k]) return this.out[k] === 2 && h.kind === 'vehicle' ? (this.time % 1.2 < .6 ? HEAD.amber : HEAD.off) : HEAD.off; if (h.kind === 'ped') { const s = this.ped(k, h.group); return s === W_WALK ? HEAD.walk : s === W_FLASH ? HEAD.flash : s === W_STOP ? HEAD.dont : HEAD.off; } return this.group(k, h.group); }
  private next: Float64Array | null = null;
  /** seconds until anything at the junction changes */
  private nextChange(k: number) { if (this.out[k]) return this.out[k] === 2 ? .3 : 5; const j = this.J[k]; let n = 60; for (let g = 0; g < j.groups.length; g++) n = Math.min(n, this.left(k, g)); for (let g = 0; g < j.ped.length; g++) n = Math.min(n, this.pedLeft(k, g)); return Math.max(.02, n); }
  /** advance the clock; a junction is only looked at when one of its lamps changes */
  step(dt: number) {
    this.time += dt; if (!this.onHead) return; const N = this.next ??= new Float64Array(this.J.length); const t = this.time;
    for (let k = 0; k < N.length; k++) { if (t < N[k]) continue; N[k] = t + this.nextChange(k) + .002; for (const id of this.byJ[k]) { const s = this.headState(this.heads[id]); if (s !== this.hs[id]) { this.hs[id] = s; this.onHead(id, s); } } }
    // world tiles stream in at any time: every lamp is told its state again now and then
    if (this.heads.length) { this.refresh = (this.refresh + 1) % this.heads.length; if (this.hs[this.refresh] !== 255) this.onHead(this.refresh, this.hs[this.refresh]); }
  }
  /** set the clock (tests, savegame) */
  setTime(t: number) { this.time = t; this.next?.fill(0); }
  /** power cut (0 = running, 1 = dark, 2 = flashing amber) */
  setOut(k: number, mode: 0 | 1 | 2) { this.out[k] = mode; if (this.next) this.next[k] = 0; }
  near(x: number, z: number, r = 40): number { let b = -1, bd = r * r; for (let i = 0; i < this.J.length; i++) { const p = this.J[i].pos, d = (p[0] - x) ** 2 + (p[2] - z) ** 2; if (d < bd) { bd = d; b = i; } } return b; }
}
