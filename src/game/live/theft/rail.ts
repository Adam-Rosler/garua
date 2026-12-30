// Exact choreography for a vehicle on a line. Lives among the script wheels so it runs at 60 Hz with everybody else.
import type { Vehicle } from '../../../core/types';
import type { Game } from '../../game';
import { clamp, wrapAngle } from '../../../core/math';
import { floorAt, type Path } from '../../util';

export class Rail {
  stopped = false; /** wanted speed, m/s */ want: number; acc = 5; brake = 7; private yaw: number;
  constructor(private g: Game, readonly v: Vehicle, readonly path: Path, public s = 0, public speed = 8) {
    this.want = speed; this.yaw = path.yaw(s + 1); (v as any).toRail?.(); v.engineOn = true; g.wheels.add(this as any);
  }
  get left() { return this.path.len - this.s; }
  fixed(dt: number) {
    const v = this.v, P = this.path; if (this.stopped || v.removed) return;
    if (v.mode !== 'rail') { this.stop(); return; } // somebody ran into it
    this.speed += clamp(this.want - this.speed, -this.brake * dt, this.acc * dt); this.s = Math.min(P.len, this.s + this.speed * dt);
    const p = P.at(this.s), y = P.yaw(this.s, 1.4), d = wrapAngle(y - this.yaw); this.yaw = wrapAngle(this.yaw + clamp(d, -2.4 * dt, 2.4 * dt));
    const f = [Math.sin(this.yaw), Math.cos(this.yaw)], h = (k: number) => floorAt(this.g.ctx, p[0] + f[0] * k, p[2] + f[1] * k, p[1] + .8);
    const a = h(.66), b = h(-.66), pitch = -Math.atan2(clamp(a - b, -.5, .5), 1.32), sy = Math.sin(this.yaw / 2), cy = Math.cos(this.yaw / 2), sp = Math.sin(pitch / 2), cp = Math.cos(pitch / 2);
    (v as any).setRail([p[0], (a + b) / 2, p[2]], [cy * sp, sy * cp, -sy * sp, cy * cp], [f[0] * this.speed, 0, f[1] * this.speed], clamp(-d * 4, -1, 1));
    v.braking = this.want < this.speed - .5;
  }
  /** lets go; the traffic driver or the physics take over */
  stop() { if (this.stopped) return; this.stopped = true; this.g.wheels.delete(this as any); }
}
