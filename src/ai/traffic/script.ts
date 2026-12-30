// Little scenes as generators: yield seconds, a condition, or a promise. A scene ends early when its `alive` says no; `finally` blocks clean up.
export type Wait = number | (() => boolean) | Promise<any> | void; export type Play = Generator<Wait, any, any>;
interface Run { g: Play; t: number; f: (() => boolean) | null; hold: boolean; val: any; alive: (() => boolean) | null }
export class Scripts {
  private L: Run[] = []; get n() { return this.L.length; }
  run(g: Play, alive: (() => boolean) | null = null) { this.L.push({ g, t: 0, f: null, hold: false, val: undefined, alive }); }
  update(dt: number) { for (let i = this.L.length - 1; i >= 0; i--) { const r = this.L[i]; try { if (r.alive && !r.alive()) { this.drop(r); r.g.return(undefined); continue; } if (r.hold) continue; if (r.f) { if (!r.f()) continue; r.f = null; } else if ((r.t -= dt) > 0) continue; const v = r.val; r.val = undefined; const q = r.g.next(v); if (q.done) { this.drop(r); continue; } const w = q.value; r.t = 0; if (typeof w === 'number') r.t = w; else if (typeof w === 'function') r.f = w; else if (w && typeof (w as any).then === 'function') { r.hold = true; (w as Promise<any>).then(x => { r.val = x; r.hold = false; }, () => { r.val = undefined; r.hold = false; }); } } catch (e) { console.error('[traffic] scene', e); this.drop(r); } } }
  private drop(r: Run) { const i = this.L.indexOf(r); if (i >= 0) this.L.splice(i, 1); }
}
