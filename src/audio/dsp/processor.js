// Runs mixer.wasm inside the AudioWorklet. With shared memory the main thread writes the control block and the samples directly; without it they arrive as messages.
registerProcessor('garua-mixer', class extends AudioWorkletProcessor {
  constructor(o) {
    super(); const p = o.processorOptions; this.mem = p.memory ?? new WebAssembly.Memory({ initial: 512, maximum: 16384 }); this.shared = !!p.memory; this.back = null; this.buf = null; this.dead = false; this.keep = p.keep; /* [word, count] pairs written by the DSP, never by the page */ this.cpuAt = p.cpuAt; this.spent = 0; this.n = 0;
    this.x = new WebAssembly.Instance(new WebAssembly.Module(p.bytes), { env: { memory: this.mem } }).exports; this.x.init(sampleRate); this.ctl = this.x.ctl(); this.L = null; this.R = null;
    this.port.onmessage = e => {
      const m = e.data; if (m.end) this.dead = true; if (m.grow) this.mem.grow(m.grow); if (m.w) new Uint8Array(this.mem.buffer, m.at, m.w.byteLength).set(new Uint8Array(m.w));
      if (m.c) { const a = new Uint32Array(m.c), b = new Uint32Array(this.mem.buffer, this.ctl, a.length); for (const [o, k] of this.keep) for (let i = o; i < o + k; i++) a[i] = b[i]; b.set(a); if (this.back) this.port.postMessage({ c: this.back }, [this.back]); this.back = m.c; }
    };
    this.port.postMessage({ ctl: this.ctl, heap: this.x.__heap_base.value });
  }
  process(_, out) {
    if (this.dead) return false; const a = Date.now(), l = out[0][0], r = out[0][1] ?? l, n = l.length; for (let i = 0; i < n; i += 128) { // blocks are 128 frames today; larger ones are split
      const k = Math.min(128, n - i); this.x.process(k, currentFrame + i); if (this.buf !== this.mem.buffer) { this.buf = this.mem.buffer; this.L = new Float32Array(this.buf, this.x.out(0), 128); this.R = new Float32Array(this.buf, this.x.out(1), 128); }
      if (k === 128 && n === 128) { l.set(this.L); r.set(this.R); } else { l.set(this.L.subarray(0, k), i); r.set(this.R.subarray(0, k), i); }
    }
    // load meter: the clock only ticks in milliseconds, but over 700 blocks the ticks that fall inside add up to the true share
    this.spent += Date.now() - a; if ((this.n += n) >= 96000) { new Float32Array(this.mem.buffer, this.ctl, this.cpuAt + 1)[this.cpuAt] = this.spent / (this.n / sampleRate * 1000); this.n = this.spent = 0; }
    if (this.back) { const c = this.back; this.back = null; new Uint8Array(c).set(new Uint8Array(this.mem.buffer, this.ctl, c.byteLength)); this.port.postMessage({ c }, [c]); }
    return true;
  }
});
