/** Trying this long without getting this far from one place counts as stuck. Rocking on a kerb or between posts gains one or two metres. */
export const STUCK_SECONDS = 8, STUCK_METRES = 3;
/** On ground this steep (a slope of about 27 degrees, no street comes near it) standing still for this long is enough. */
export const STEEP = .5, STEEP_SECONDS = 3;

/**
 * Whether the ground under a car is a hillside: it falls the same way in front of and behind the car, or on both sides of it.
 * A kerb, a step or a low wall changes the height on one side only and does not count.
 */
export function hillside(height: (x: number, z: number, y: number) => number, c: { x: number; y: number; z: number; yaw: number }) {
  const here = height(c.x, c.z, c.y), d = 1.4;
  return [c.yaw, c.yaw + Math.PI / 2].some(a => {
    const x = Math.sin(a) * d, z = Math.cos(a) * d;
    const up = height(c.x + x, c.z + z, c.y) - here, down = here - height(c.x - x, c.z - z, c.y);
    return up * down > 0 && Math.min(Math.abs(up), Math.abs(down)) > STEEP * d;
  });
}

/**
 * Notices a car that cannot get free. What counts is the distance from the place over time, not how long one pedal is held:
 * eight seconds of trying, gas and reverse in any order, inside three metres. Letting go for up to two seconds is part of
 * trying, a rest of four seconds starts the count again. Once made, the offer stands until the car has got away, so there is
 * time to lift the thumb and tap. On a hillside no pedal is needed and three seconds do.
 */
export class Stuck {
  private at?: { x: number; z: number };
  private held = 0;
  private rest = Infinity;
  get offer() { return this.held >= STUCK_SECONDS; }
  clear() { this.at = undefined; this.held = 0; this.rest = Infinity; }
  step(dt: number, p: { x: number; z: number }, pushing: boolean, allowed: boolean, steep = false) {
    if (!allowed) return this.clear();
    if (!this.at || Math.hypot(p.x - this.at.x, p.z - this.at.z) >= STUCK_METRES) {
      this.at = { x: p.x, z: p.z };
      this.held = 0;
    }
    this.rest = pushing || steep ? 0 : this.rest + dt;
    if (this.offer) return;
    if (this.rest < 2) this.held += steep ? dt * STUCK_SECONDS / STEEP_SECONDS : dt;
    else if (this.rest > 4) this.held = 0;
  }
}
