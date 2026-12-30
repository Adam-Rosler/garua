// Traffic bikes stay on their lane. Pivot about the rear hub while the road
// supplies the grade. Only a subset of riders will try it, on open straights.
export class Stunt {
  angle = 0;
  private hold = 0;
  private next = 0;
  private rate = 0;
  step(dt: number, speed: number, steer: number, brake: boolean, seed: number, player?: boolean) {
    this.next -= dt;
    const straight = Math.abs(steer) < .16 && speed > 5 && speed < 18 && !brake;
    if (player === undefined && this.next <= 0 && straight && seed < .34) {
      this.next = 21 + seed * 43;
      this.hold = 1.15 + seed * 2;
    }
    if (!straight) this.hold = 0;
    const pull = player === undefined ? this.hold > 0 : player && speed > 3.5 && !brake;
    this.hold -= dt;
    const goal = pull ? player ? 1.18 : .46 + seed * .47 : 0;
    this.rate += ((goal - this.angle) * (player ? 4 : 24) - (player ? 4 : 8) * this.rate) * dt;
    this.angle = Math.max(0, this.angle + dt * this.rate);
    if (this.angle < .001 && !pull) this.angle = this.rate = 0;
    return this.angle;
  }
}
