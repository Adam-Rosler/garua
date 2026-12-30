import { MODES, modeOf, type Mode, type Quality } from './settings';

const floor: Record<Mode, number> = { rescue: .42, low: .60, medium: .62, high: .65, ultra: .72 };
const ceiling: Record<Mode, number> = { rescue: 720, low: 1200, medium: 1440, high: 1800, ultra: 2160 };
export function scaleRange(q: Quality, height: number) {
  // At 4K even a half-size picture is 1080p. Bound the work on large
  // displays while keeping small viewports legible and scaling at most 2×
  // (2.4× in the rescue mode, whose output itself is limited, see outputLimit).
  const h = Math.max(1, height), m = modeOf(q), least = q.rescue ? .42 : .5, lines = q.rescue ? 360 : 480;
  const max = Math.min(1, Math.max(q.renderScale, floor[m]) + .15, Math.max(least, ceiling[m] / h));
  const min = Math.min(max, Math.max(least, Math.min(floor[m], 900 / h), lines / h));
  return { min, max };
}
/** Largest height of the canvas. Upscaling and lens passes cost output pixels; the interface is HTML and keeps the resolution of the screen. */
export const outputLimit = (q: Quality) => q.rescue ? 900 : Infinity;

interface Decision { scale: number; tier?: Mode }
/** A frame rate at which the player is fighting the machine, not the game: act at once and far enough. */
const SEVERE = 45;
/** Pictures that are slow only because shaders are still being compiled say nothing about the machine. They are left out while that
 *  lasts and for a moment after it, but never for longer than this in a whole visit: a weak machine must still get its help.
 *  On four slow threads they take 15 to 25 seconds of play. A wrong step down would cost minutes, and new shaders at the worst moment. */
const SETTLE = 1000, PARDON = 30000;
/**
 * The cost of one frame is not the refresh interval. Keep actual FPS for
 * display and use separate CPU and GPU measurements for quality decisions.
 * Exclude the largest sample in each window from the controller only.
 */
export class FrameBudget {
  fps = 0;
  cpuMs = 0;
  gpuMs = 0;
  /** how long nearly every frame has been slower than 22 per second */
  get crawlMs() { return this.crawl; }
  private frames = 0;
  private elapsed = 0;
  private cpu = 0;
  private gpu = 0;
  private stamps = 0;
  private maxCpu = 0;
  private maxGpu = 0;
  private maxInterval = 0;
  private slow = 0;
  private huge = 0;
  private pressure = 0;
  private missed = 0;
  private crawl = 0;
  private spare = 0;
  private active = 0;
  /** all play time so far */
  private total = 0;
  private probe?: { scale: number; interval: number };
  private retry = 0;
  /** milliseconds still to be left out after the last busy picture, and all that has been left out so far. Not touched by reset() */
  private settle = 0;
  private pardoned = 0;
  /** How often Auto had to leave a mode since the page was opened. Each time it waits three times longer before it tries that mode again, and it tries only twice: no flapping. */
  private left = new Map<Mode, number>();

  reset() {
    this.window();
    this.active = this.pressure = this.missed = this.crawl = this.spare = this.retry = this.huge = 0;
    this.probe = undefined;
  }
  private window() {
    this.frames = this.elapsed = this.cpu = this.gpu = this.stamps = this.slow = 0;
    this.maxCpu = this.maxGpu = this.maxInterval = 0;
  }
  private leave(from: Mode, to: Mode, scale: number): Decision {
    if (MODES.indexOf(to) < MODES.indexOf(from)) for (const m of MODES.slice(MODES.indexOf(to) + 1, MODES.indexOf(from) + 1)) this.left.set(m, (this.left.get(m) ?? 0) + 1);
    this.reset();
    return { tier: to, scale };
  }
  sample(q: Quality, auto: boolean, scale: number, height: number, interval: number, work: number, gpu?: number, late = false): Decision | undefined {
    // Another tab, a dialog, a computer waking up. A machine that needs more
    // than half a second for every frame is the one that needs help most.
    if (interval <= 0 || interval > 2000) { this.reset(); return; }
    if (late) this.settle = SETTLE;
    if (this.settle > 0 && this.pardoned < PARDON) {
      if (!late) this.settle -= interval;
      this.pardoned += interval;
      return;
    }
    if (interval > 500) { if (++this.huge < 3) { if (this.huge < 2) this.window(); return; } }
    else this.huge = 0;
    this.frames++;
    this.elapsed += interval;
    this.maxInterval = Math.max(this.maxInterval, interval);
    if (interval > SEVERE) this.slow++;
    this.cpu += work;
    this.maxCpu = Math.max(this.maxCpu, work);
    if (gpu && gpu > 0 && gpu < 2000) {
      this.gpu += gpu;
      this.maxGpu = Math.max(this.maxGpu, gpu);
      this.stamps++;
    }
    // Under two frames a second, five frames would take too long.
    if (this.elapsed < 800 || this.frames < (this.elapsed > 2500 ? 3 : 5)) return;
    this.fps = 1000 * this.frames / this.elapsed;
    const dt = (this.elapsed - this.maxInterval) / (this.frames - 1);
    const cpu = this.cpuMs = (this.cpu - this.maxCpu) / (this.frames - 1);
    const gpuMs = this.gpuMs = this.stamps >= 3 ? (this.gpu - this.maxGpu) / (this.stamps - 1) : 0;
    const ms = this.elapsed, crawling = this.slow >= this.frames * .7;
    this.window();
    this.active += ms;
    this.total += ms;
    if (!q.dynamicRes || this.active < 1500) return;

    const { min, max } = scaleRange(q, height), target = 1000 / q.targetFps, mode = modeOf(q), at = MODES.indexOf(mode);
    // Below 22 FPS in most frames of two windows in a row (a hitch or a few of
    // them do not count): skip the steps in between. A picture limited by the
    // display or by a power saver runs at 30 and never gets here. The first
    // seconds of a visit are full of loading: be more patient there.
    this.crawl = crawling ? this.crawl + ms : 0;
    if (auto && at > 0 && this.crawl > (this.total < 10000 ? 3200 : 1500) && this.active > 2300) return this.leave(mode, dt > 62 ? 'rescue' : MODES[Math.max(0, at - 2)], scale);

    const cpuHeavy = cpu > target * 1.08 && cpu > gpuMs;
    // In Auto, persistent CPU contention calls for fewer people and shadows,
    // even when the GPU has headroom. Give a tier time to settle after a cut.
    // Performance gives up only below 26 FPS: it still looks better than the
    // rescue mode, which is held at 30.
    const overloaded = dt > (mode === 'low' ? 38 : target * 1.24) && (cpuHeavy || (scale <= min + .005 && gpuMs > target * 1.12));
    this.missed = overloaded ? this.missed + ms : Math.max(0, this.missed - 2 * ms);
    // Recover from a busy launch or an earlier thermal slowdown slowly.
    // Higher settings need sustained headroom on *both* processors. The step
    // out of the rescue mode more than doubles the work: ask for enough room.
    const roomy = q.rescue ? cpu < 11 && gpuMs < 7.5 : cpu < target * .58 && gpuMs < target * .62;
    const headroom = (q.rescue || scale >= max - .005) && dt < target * 1.12 && roomy && gpuMs > 0;
    this.spare = headroom ? this.spare + ms : Math.max(0, this.spare - 3 * ms);
    const lower = at > 0 && this.active > 6500 && this.missed > 5000;
    const next1 = MODES[at + 1], tries = next1 ? this.left.get(next1) ?? 0 : 9;
    const raise = tries < 3 && this.spare > 45000 * 3 ** tries;
    if (auto && (lower || raise)) return this.leave(mode, MODES[at + (lower ? -1 : 1)], scale);

    // With timestamps unavailable, try a single reduction. If the frame
    // interval doesn't improve (e.g. a capped display), undo it and back off.
    if (this.probe) {
      const before = this.probe;
      this.probe = undefined;
      if (!gpuMs && dt >= before.interval * .96) {
        this.retry = this.active + 20000;
        return { scale: before.scale };
      }
    }
    const cost = gpuMs || dt;
    const down = !cpuHeavy && cost > target * (gpuMs ? 1.07 : 1.18) && (!!gpuMs || this.active >= this.retry);
    const up = !cpuHeavy && cost < target * .73;
    this.pressure = down ? Math.min(this.pressure, 0) - 1 : up ? Math.max(this.pressure, 0) + 1 : 0;
    let next = scale;
    if (this.pressure <= -2 || (down && cost > target * 1.4)) next -= cost > target * 1.4 ? .1 : .05;
    else if (this.pressure >= 3) next += .05;
    next = Math.min(max, Math.max(min, next));
    if (Math.abs(next - scale) < .001) return;
    if (!gpuMs && next < scale) this.probe = { scale, interval: dt };
    this.pressure = 0;
    return { scale: next };
  }
}
