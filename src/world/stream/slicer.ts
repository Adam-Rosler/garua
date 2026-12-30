/** Main-thread work queue: small tasks run by priority inside a per-frame budget, so streaming never causes a hitch. */
interface Task { p: number; f: () => void | boolean; g: number }
export class Slicer {
  private q: Task[] = []; private gen = 0; last = 0; peak = 0; private sorted = true;
  /** f may return true to be called again (big task cut into steps) */
  push(p: number, f: () => void | boolean) { this.q.push({ p, f, g: this.gen++ }); this.sorted = false; }
  get pending() { return this.q.length; }
  run(budget: number) {
    if (!this.q.length) { this.last = 0; return; } if (!this.sorted) { this.q.sort((a, b) => a.p - b.p || b.g - a.g); this.sorted = true; }
    const t0 = performance.now(); let t = t0;
    while (this.q.length && t - t0 < budget) { const k = this.q[this.q.length - 1]; let again: any = false; try { again = k.f(); } catch (e) { console.error('[world] task', e); } if (!again) { const i = this.q.lastIndexOf(k); if (i >= 0) this.q.splice(i, 1); } if (!this.sorted) { this.q.sort((a, b) => a.p - b.p || b.g - a.g); this.sorted = true; } t = performance.now(); }
    this.last = t - t0; this.peak = Math.max(this.peak * .995, this.last);
  }
}
