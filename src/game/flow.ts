import type { Path } from './util';
import type { Entity, V3Like, Vehicle } from '../core/types';
/** Cancellable async scripts driven by game time. Nothing here uses wall clock, so scripts run identically at 60 fps, in slow motion and when a test fast-forwards the engine. */
export class Cancelled extends Error { constructor(public reason = 'cancelled') { super('[flow] ' + reason); this.name = 'Cancelled'; } }
export const isCancel = (e: any): e is Cancelled => e instanceof Cancelled || e?.name === 'Cancelled';

interface Poll { f(dt: number): any; res(v: any): void; rej(e: any): void; off: boolean; label: string }
/** what the player has to do to finish a step. Declared as data so that every bot (logic or real input), the hint system and the GPS can use it */
export type Want =
  | { do: 'reach'; pos: () => V3Like; r: number; course?: Path; by?: 'foot' | 'car' | 'glide' | 'any'; h?: number; /** this vehicle has to come along */ v?: Vehicle }
  | { do: 'act'; pos: () => V3Like; act(): void; r?: number; /** may be done now */ ok?(): boolean }
  | { do: 'enter'; v: () => Vehicle | null; seat: number } | { do: 'exit' }
  | { do: 'beat'; list: () => Entity[] }
  | { do: 'aim'; at: () => V3Like; shoot(): void }
  | { do: 'follow'; who: () => Entity | null; near: number; far: number }
  | { do: 'script'; tick(dt: number): void }
  | { do: 'wait' };
export interface Step { label: string; want: Want; since: number }

export class Flow {
  alive = true; /** seconds since the flow started */ t = 0; why = '';
  steps = new Set<Step>(); private polls: Poll[] = []; private kids: Flow[] = []; private defers: (() => void)[] = [];
  constructor(readonly name: string, readonly parent: Flow | null = null) { if (parent) { if (!parent.alive) throw new Cancelled(parent.why || 'parent ended'); parent.kids.push(this); } }

  tick(dt: number) {
    if (!this.alive) return; this.t += dt;
    const P = this.polls; const n = P.length;                       // polls added while ticking start next frame
    for (let i = 0; i < n && this.alive; i++) { const p = P[i]; if (p.off) continue; let r: any; try { r = p.f(dt); } catch (e) { p.off = true; p.rej(e); continue; } if (r !== false && r !== undefined && r !== null) { p.off = true; p.res(r); } }
    if (this.polls.length) this.polls = this.polls.filter(p => !p.off);
    for (const k of this.kids.slice()) k.tick(dt);
  }
  /** resolves with the first value of f() that is not false/null/undefined */
  poll<T>(f: (dt: number) => T | false | null | undefined | void, label = ''): Promise<T> {
    if (!this.alive) return Promise.reject(new Cancelled(this.why));
    return new Promise<T>((res, rej) => this.polls.push({ f, res, rej, off: false, label }));
  }
  until(f: () => any, label = 'until'): Promise<void> { return this.poll(() => f() ? true : false, label) as any; }
  sleep(s: number): Promise<void> { let left = s; return this.poll(dt => (left -= dt) <= 0, 'sleep') as any; }
  /** next tick */ frame(): Promise<void> { return this.poll(() => true, 'frame') as any; }
  /** call f every tick until it returns false, the returned function is called or the flow ends */
  every(f: (dt: number) => void | boolean): () => void { let on = true; if (!this.alive) return () => { }; const p: Poll = { f: dt => { if (!on || f(dt) === false) return true; return false; }, res() { }, rej(e) { if (!isCancel(e)) console.error('[flow] every', e); }, off: false, label: 'every' }; this.polls.push(p); return () => { on = false; p.off = true; }; }
  /** register a step so bots can see it; removed automatically when p settles */
  async step<T>(label: string, p: Promise<T>, want: Want = { do: 'wait' }): Promise<T> { const s: Step = { label, want, since: this.t }; this.steps.add(s); try { return await p; } finally { this.steps.delete(s); } }
  /** cleanup that runs exactly once when this flow ends for any reason */
  defer(f: () => void) { if (this.alive) this.defers.push(f); else f(); return f; }
  /** run a scoped sub-script; its polls, children and defers die with it */
  async run<T>(name: string, body: (f: Flow) => Promise<T> | T): Promise<T> { const k = new Flow(name, this); try { return await body(k); } finally { k.end('done'); } }
  /** background script; errors are reported, cancellation is silent */
  fork(name: string, body: (f: Flow) => Promise<any> | any): Flow { const k = new Flow(name, this); (async () => { try { await body(k); } catch (e) { if (!isCancel(e)) console.error(`[flow ${this.name}/${name}]`, e); } finally { k.end('done'); } })(); return k; }
  /** first branch to finish wins, the others are cancelled. Returns [index, value] */
  race<T = any>(...bodies: ((f: Flow) => Promise<T> | T)[]): Promise<[number, T]> {
    return new Promise((res, rej) => {
      const ks: Flow[] = []; let over = false; const close = () => { over = true; for (const k of ks) k.end('lost race'); };
      if (!this.alive) return rej(new Cancelled(this.why));
      bodies.forEach((b, i) => { if (over) return; const k = new Flow(`${this.name}#${i}`, this); ks.push(k); Promise.resolve().then(() => b(k)).then(v => { if (!over) { close(); res([i, v]); } }, e => { if (!over) { close(); rej(e); } }); });
    });
  }
  async all(...bodies: ((f: Flow) => Promise<any> | any)[]): Promise<any[]> { const ks = bodies.map((_, i) => new Flow(`${this.name}&${i}`, this)); try { return await Promise.all(bodies.map(async (b, i) => { try { return await b(ks[i]); } finally { ks[i].end('done'); } })); } catch (e) { for (const k of ks) k.end('sibling failed'); throw e; } }
  /** stop everything below this flow */
  end(why = 'cancelled') {
    if (!this.alive) return; this.alive = false; this.why = why; for (const k of this.kids.slice()) k.end(why);
    const err = new Cancelled(why); for (const p of this.polls) if (!p.off) { p.off = true; p.rej(err); } this.polls = []; this.steps.clear();
    for (const d of this.defers.splice(0).reverse()) try { d(); } catch (e) { console.error('[flow] defer', e); }
    if (this.parent) { const i = this.parent.kids.indexOf(this); if (i >= 0) this.parent.kids.splice(i, 1); }
  }
  /** every step pending anywhere below */
  pending(out: Step[] = []): Step[] { for (const s of this.steps) out.push(s); for (const k of this.kids) k.pending(out); return out; }
  /** for diagnostics */ tree(ind = ''): string { return `${ind}${this.name} t=${this.t.toFixed(1)} [${[...this.steps].map(s => s.label).join(', ')}] polls:${this.polls.filter(p => !p.off).map(p => p.label).join(',')}\n` + this.kids.map(k => k.tree(ind + '  ')).join(''); }
}
/** a promise that may be rejected by cancellation without anyone listening */
export const quiet = (p: Promise<any>) => { p.catch(e => { if (!isCancel(e)) console.error('[flow]', e); }); };
