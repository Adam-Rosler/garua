/** Owner of the audio thread: AudioContext, the DSP module (dsp/mixer.c) in an AudioWorklet, its memory and its control block. Everything else in src/audio only writes targets through the views `f/i/u` here.
 *  Cross-origin isolated pages share the memory with the audio thread; elsewhere the same calls work on a mirror that flush() posts once per frame. */
import { OFF, SIZE, V, S, E, G, R, NV, NST, NEN, NRV } from './dsp/layout'; import { fetchAgain } from '../core/again'; import procSrc from './dsp/processor.js?raw'; import wasmShared from './dsp/mixer.wasm?url'; import wasmPlain from './dsp/mixer.ns.wasm?url'; import hrirUrl from './dsp/hrir.bin?url';
export const SR = 48000, C_AIR = 343; const PAGE = 65536, FIRST = 512;
/** words of the control block that belong to the DSP */ const STATUS: [number, number][] = [[G.blocks, G.cpu - G.blocks + 1]]; for (let k = 0; k < NST; k++) STATUS.push([OFF.s + k * SIZE.s + S.ack, 3]); for (let k = 0; k < NEN; k++) STATUS.push([OFF.e + k * SIZE.e + E.ack, 3]); for (let k = 0; k < NV; k++) STATUS.push([OFF.v + k * SIZE.v + V.ack, 4]);
export class Core {
  ready = false; shared = false; f = new Float32Array(OFF.size); i = new Int32Array(this.f.buffer); u = new Uint32Array(this.f.buffer); node!: AudioWorkletNode; mem: WebAssembly.Memory | null = null; heapUsed = 0; heapSize = 0;
  private ctl = 0; private free: [number, number][] = []; private size = new Map<number, number>(); private pool: ArrayBuffer[] = []; /** voices the main thread may start now */ private idle: number[] = []; private busy = new Uint8Array(NV); private streams = new Uint8Array(NST); private engines = new Uint8Array(NEN);
  constructor(public ctx: BaseAudioContext, /** bytes the sample heap may grow to */ public budget = 160 << 20) { }
  async init() {
    this.shared = !!(globalThis as any).crossOriginIsolated && typeof SharedArrayBuffer !== 'undefined'; if (this.shared) try { this.mem = new WebAssembly.Memory({ initial: FIRST, maximum: 16384, shared: true }); } catch { this.shared = false; }
    const url = URL.createObjectURL(new Blob([procSrc], { type: 'text/javascript' })); const [bytes, hr] = await Promise.all([fetchAgain(this.shared ? wasmShared : wasmPlain).then(r => r.arrayBuffer()), fetchAgain(hrirUrl).then(r => r.arrayBuffer()), this.ctx.audioWorklet.addModule(url)]); URL.revokeObjectURL(url);
    this.node = new AudioWorkletNode(this.ctx, 'garua-mixer', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: { bytes, memory: this.mem ?? undefined, keep: STATUS, cpuAt: G.cpu } });
    const m = await new Promise<{ ctl: number; heap: number }>((res, rej) => { this.node.onprocessorerror = () => rej(new Error('audio processor failed')); this.node.port.onmessage = e => { if (e.data.ctl) { res(e.data); this.node.port.onmessage = q => this.back(q.data); } }; });
    this.node.onprocessorerror = () => console.error('[audio] the audio thread stopped'); this.ctl = m.ctl; const h0 = (m.heap + 255) & ~255; this.heapSize = FIRST * PAGE; this.free.push([h0, this.heapSize - h0]);
    if (this.shared) { this.f = new Float32Array(this.mem!.buffer, m.ctl, OFF.size); this.i = new Int32Array(this.mem!.buffer, m.ctl, OFF.size); this.u = new Uint32Array(this.mem!.buffer, m.ctl, OFF.size); } else { this.defaults(); for (let k = 0; k < 3; k++) this.pool.push(new ArrayBuffer(OFF.size * 4)); }
    for (let k = NV - 1; k >= 0; k--) this.idle.push(k); this.hrir(hr); this.node.connect(this.ctx.destination); this.ready = true;
  }
  /** the mirror starts with the same values as init() in mixer.c */
  private defaults() { const f = this.f; for (let b = 0; b < 6; b++) f[G.bus + b] = 1; f[G.master] = f[G.worldRate] = f[G.worldOn] = f[G.headphones] = 1; f[G.lp] = 20000; f[G.hp] = 20; f[G.ceil] = .89; f[G.duckMusic] = -9; f[G.duckAmb] = -5; f[G.duckSfx] = -3; f[G.duckHold] = .2; for (let r = 0; r < NRV; r++) { const o = G.rv + r * SIZE.r; f[o + R.rt] = f[o + R.late] = f[o + R.er] = f[o + R.width] = 1; f[o + R.hf] = f[o + R.diff] = .6; f[o + R.hpIn] = 80; f[o + R.lpOut] = 12000; f[o + R.mod] = 5; } }
  private hrir(b: ArrayBuffer) { const h = new Uint32Array(b, 0, 5), taps = h[1], az = h[2], el = h[3], k = new Float32Array(b, 16, 1)[0] / 32767, n = az * el, src = new Int16Array(b, 32 + 4 * n, n * taps), fir = new Float32Array(n * taps); for (let a = 0; a < n; a++) for (let t = 0; t < taps; t++) fir[a * taps + t] = src[a * taps + taps - 1 - t] * k; const p = this.alloc(4 * n), q = this.alloc(4 * n * taps); this.write(p, new Float32Array(b.slice(32, 32 + 4 * n))); this.write(q, fir); this.u[G.itd] = p; this.u[G.hrir] = q; }
  /** next frame the audio thread will render, on the 48 kHz clock */ get frame() { return Math.round(this.ctx.currentTime * SR); }

  // ---- heap
  /** 16-byte aligned block, 0 when the budget is used up (caller frees something and tries again) */
  alloc(bytes: number): number {
    const n = (bytes + 31) & ~15; for (let pass = 0; pass < 2; pass++) {
      let b = -1; for (let k = 0; k < this.free.length; k++) if (this.free[k][1] >= n && (b < 0 || this.free[k][1] < this.free[b][1])) b = k;
      if (b >= 0) { const [p, s] = this.free[b]; if (s - n < 256) { this.free.splice(b, 1); this.size.set(p, s); this.heapUsed += s; } else { this.free[b] = [p + n, s - n]; this.size.set(p, n); this.heapUsed += n; } return p; }
      const want = Math.max(16 << 20, n + PAGE), pages = Math.ceil(want / PAGE); if (this.heapSize + pages * PAGE > this.budget + (n > 1 << 20 ? n : 0)) return 0;
      try { if (this.shared) this.mem!.grow(pages); else this.node.port.postMessage({ grow: pages }); } catch { return 0; } this.give(this.heapSize, pages * PAGE); this.heapSize += pages * PAGE;
    } return 0;
  }
  release(p: number) { const s = this.size.get(p); if (s === undefined) return; this.size.delete(p); this.heapUsed -= s; this.give(p, s); }
  private give(p: number, s: number) { const F = this.free; let k = F.findIndex(b => b[0] > p); if (k < 0) k = F.length; F.splice(k, 0, [p, s]); if (k + 1 < F.length && p + s === F[k + 1][0]) { F[k][1] += F[k + 1][1]; F.splice(k + 1, 1); } if (k > 0 && F[k - 1][0] + F[k - 1][1] === p) { F[k - 1][1] += F[k][1]; F.splice(k, 1); } }
  /** 16-bit window into the heap: fill it, then call done() with the same arguments */
  pcm(p: number, n: number): Int16Array { return this.shared ? new Int16Array(this.mem!.buffer, p, n) : new Int16Array(n); } done(p: number, a: Int16Array) { if (!this.shared) this.node.port.postMessage({ at: p, w: a.buffer }, [a.buffer as ArrayBuffer]); }
  write(p: number, a: Float32Array | Int16Array | Uint8Array) { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); if (this.shared) new Uint8Array(this.mem!.buffer, p, b.length).set(b); else { const c = b.slice(); this.node.port.postMessage({ at: p, w: c.buffer }, [c.buffer]); } }

  // ---- slots
  get idleVoices() { return this.idle.length; } takeVoice() { const k = this.idle.pop(); if (k === undefined) return -1; this.busy[k] = 1; return k; }
  /** the DSP has finished with the slot (after start() was called on it) */ voiceDone(k: number) { const o = OFF.v + k * SIZE.v; return this.u[o + V.ack] === this.u[o + V.seq] && this.i[o + V.state] === 0; }
  freeVoice(k: number) { if (this.busy[k]) { this.busy[k] = 0; this.idle.push(k); } }
  private take(a: Uint8Array, from: number) { for (let k = from; k < a.length; k++) if (!a[k]) { a[k] = 1; return k; } return -1; }
  takeStream() { return this.take(this.streams, 0); } freeStream(k: number) { if (k >= 0) { this.i[OFF.s + k * SIZE.s + S.play] = 0; this.streams[k] = 0; } }
  takeEngine() { return this.take(this.engines, 0); } freeEngine(k: number) { if (k >= 0) { this.f[OFF.e + k * SIZE.e + E.on] = 0; this.engines[k] = 0; } }

  /** once per frame, after all targets were written */
  flush() { if (this.shared || !this.ready) return; const b = this.pool.pop(); if (!b) return; new Uint32Array(b).set(this.u); this.node.port.postMessage({ c: b }, [b]); }
  private back(m: any) { if (!m.c) return; const q = new Uint32Array(m.c); if (this.pool.length < 3) this.pool.push(m.c); for (const [o, n] of STATUS) for (let k = o; k < o + n; k++) this.u[k] = q[k]; }
  dispose() { this.ready = false; try { this.node?.port.postMessage({ end: 1 }); this.node?.disconnect(); } catch { } }
}
