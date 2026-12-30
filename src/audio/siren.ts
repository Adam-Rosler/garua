/** Electronic siren controller. One oscillator keeps its phase between calls.
 * A sweep finishes before the driver changes mode. Each unit has a slightly
 * different transducer, clock, sweep extent and time spent on each setting. */
export class Siren {
  private phase = 0;
  private turns = 0;
  private mode = 0; // long wail, yelp, alternating pitches
  private duration = 1;
  private low = 0;
  private high = 0;
  private readonly trim: number;
  private readonly medic: boolean;
  private readonly patrol: boolean;
  private random() {
    this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
  constructor(private seed: number, service: string) {
    this.medic = service === 'siren_ambulance';
    this.patrol = service === 'siren_serenazgo';
    this.random();
    this.trim = (.966 + this.random() * .068) * (this.medic ? 1.04 : this.patrol ? .88 : 1);
    this.select(this.patrol ? 2 : 0);
  }
  private select(mode: number) {
    this.mode = mode;
    this.turns = mode === 0 ? 1 + +(this.random() < .35) : mode === 1 ? 4 + Math.floor(this.random() * 8) : 2 + Math.floor(this.random() * 3);
    this.sweep();
  }
  private sweep() {
    this.duration = this.mode === 0 ? 4.7 + this.random() * 2.9 :
      this.mode === 1 ? .32 + this.random() * .16 : .88 + this.random() * .28;
    this.low = (this.mode === 2 ? 695 : 576 + this.random() * 60) * this.trim;
    this.high = (this.mode === 2 ? 935 : 1330 + this.random() * 164) * this.trim;
  }
  advance(dt: number) {
    this.phase += dt / this.duration;
    while (this.phase >= 1) {
      this.phase--;
      if (--this.turns > 0) this.sweep();
      else if (this.mode === 0) this.select((this.medic || this.patrol) && this.random() < .72 ? 2 : 1);
      else this.select(0);
    }
    // Faster climb than return, rounded at both ends. The DSP slews the
    // target even on a two-note transition, without restarting the carrier.
    const t = this.phase, rise = this.mode === 1 ? .36 : .42;
    const u = t < rise ? t / rise : (1 - t) / (1 - rise);
    const bend = this.mode === 2 ? +(t > .49) : u * (.55 + .45 * u * (3 - 2 * u));
    return this.low + (this.high - this.low) * bend;
  }
}
