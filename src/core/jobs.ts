import { arrived } from './gbin';
/** Worker pool. Any module `src/**\/*.jobs.ts` exporting `jobs = { name: (args) => ({ result, transfer? }) }` is available as pool.run('name', args). */
interface Pending { id: number; name: string; args: any; transfer: Transferable[]; pr: number; res: (v: any) => void; rej: (e: any) => void; cancelled?: boolean }
const TRIES = 8;
export class JobPool {
  /** jobs a worker has, and how many downloads they wait for: it is free for another one while all of them only wait */ private has = new Map<Worker, number>(); private net = new Map<Worker, number>(); private queue: Pending[] = []; private live = new Map<number, Pending & { w: Worker }>(); private seq = 1; readonly size: number; private all: Worker[] = []; private bc = new Map<number, { w: Worker; name: string; args: any; res: () => void; rej: (e: any) => void }>();
  constructor(n = Math.max(2, Math.min(8, (navigator.hardwareConcurrency || 8) - 2))) { this.size = n; for (let i = 0; i < n; i++) this.all.push(this.spawn(0)); }
  /** A worker whose file or modules did not arrive never answers, and whoever waits for all of them would wait for ever. It is replaced, up to TRIES times (about 40 s), and its replacement gets what it had been told. */
  private spawn(tries: number): Worker {
    const w = new Worker(new URL('../worker/main.ts', import.meta.url), { type: 'module' }); let over = false;
    const again = () => { if (over || this.has.has(w)) return; over = true; w.terminate(); setTimeout(() => this.replace(w, tries + 1), Math.min(8000, 500 * 2 ** tries)); };
    w.onmessage = e => { if (over) return; if (e.data.broken) again(); else this.onMsg(w, e.data); };
    w.onerror = e => { console[this.has.has(w) ? 'error' : 'warn']('[worker]', e.message ?? 'did not arrive', e.filename ?? '', e.lineno ?? ''); again(); };
    w.postMessage({ init: { base: (globalThis as any).__GARUA_BASE ?? new URL('./', document.baseURI).href, last: tries >= TRIES } }); return w;
  }
  private replace(old: Worker, tries: number) {
    const i = this.all.indexOf(old), told = [...this.bc.entries()].filter(([, b]) => b.w === old); if (i < 0) return;
    if (tries <= TRIES) { const w = this.all[i] = this.spawn(tries); for (const [id, b] of told) { b.w = w; w.postMessage({ id, name: b.name, args: b.args }); } return; }
    // Not to be had. The others do its work; if there is none, everybody who waits must hear it.
    this.all.splice(i, 1); if (this.all.length) { for (const [id, b] of told) { this.bc.delete(id); b.res(); } return; }
    this.dead = new Error('the helper threads of the game did not arrive'); for (const [id, b] of told) { this.bc.delete(id); b.rej(this.dead); } for (const p of this.queue.splice(0)) p.rej(this.dead);
  }
  private dead: Error | null = null;
  get pending() { return this.queue.length + this.live.size; }
  private onMsg(w: Worker, m: any) { if (m.arrived) { arrived.bytes += m.arrived; return; } if (m.ready) { this.has.set(w, 0); this.pump(); return; } if (m.net !== undefined) { this.net.set(w, m.net); if (m.net) this.pump(); return; } const b = this.bc.get(m.id); if (b) { this.bc.delete(m.id); m.err ? b.rej(new Error(`[broadcast] ${m.err}`)) : b.res(); return; } const p = this.live.get(m.id); this.live.delete(m.id); this.has.set(w, this.has.get(w)! - 1); this.pump(); if (!p) return; m.err ? p.rej(new Error(`[job ${p.name}] ${m.err}`)) : p.res(m.result); }
  private free(): Worker | null { let best: Worker | null = null, n = 4; for (const [w, k] of this.has) if (k < n && k <= (this.net.get(w) ?? 0)) { best = w; n = k; } return best; }
  private pump() { let w: Worker | null; while (this.queue.length && (w = this.free())) { let b = 0; for (let i = 1; i < this.queue.length; i++) if (this.queue[i].pr > this.queue[b].pr) b = i; const p = this.queue.splice(b, 1)[0]; if (p.cancelled) continue; this.has.set(w, this.has.get(w)! + 1); this.live.set(p.id, Object.assign(p, { w })); w.postMessage({ id: p.id, name: p.name, args: p.args }, p.transfer); } }
  run<T = any>(name: string, args: any, opt: { priority?: number; transfer?: Transferable[]; signal?: AbortSignal } = {}): Promise<T> {
    return new Promise((res, rej) => { const p: Pending = { id: this.seq++, name, args, transfer: opt.transfer ?? [], pr: opt.priority ?? 0, res, rej }; opt.signal?.addEventListener('abort', () => { p.cancelled = true; rej(new DOMException('aborted', 'AbortError')); }); if (this.dead) { rej(this.dead); return; } this.queue.push(p); this.pump(); });
  }
  /** run on every worker (shared read-only data such as the height grid) */
  async broadcast(name: string, args: any) { if (this.dead) throw this.dead; await Promise.all(this.all.map(w => new Promise<void>((res, rej) => { const id = this.seq++; this.bc.set(id, { w, name, args, res, rej }); w.postMessage({ id, name, args }); }))); }
}
