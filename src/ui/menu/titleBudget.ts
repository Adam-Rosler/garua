/** Watch only the visible moving shot. Ignore the reveal, one hitch, a hidden
 * tab, the creator and a choice that is on its way. No GPU timers are needed. */
export class TitleBudget {
  step = 0;
  private warm = 2000;
  private slow = 0;
  private n = 0;
  sample(ms: number, active: boolean) {
    if (this.step === 3) return false;
    if (!active || ms <= 0 || this.warm > 0) {
      this.warm = active ? this.warm - Math.min(1000, Math.max(ms, 0)) : 500;
      this.slow = this.n = 0;
      return false;
    }
    // Charge at most 800 ms for a frame. A single long task cannot trigger
    // a cut, even just after an upload or a pipeline change.
    if (ms > 70) { this.slow += Math.min(800, ms); this.n++; }
    else this.slow = Math.max(0, this.slow - ms * 5);
    if (!this.slow) this.n = 0;
    if (this.slow < 2100 || this.n < 3) return false;
    this.slow = this.n = 0;
    this.warm = 500;
    this.step++;
    return true;
  }
}
