// The step is a standing place, not a passenger seat. Like a traffic Stand,
// it is sampled by seatRoot at render time, after suspension interpolation.
import type { Actor, Vehicle } from '../../../core/types';
import { damp, lerp, quat, smooth, v3 } from '../../../core/math';
import { detachRider } from '../../../core/seat';
import type { Human } from '../../../actors/human';
import type { Body } from '../../cast';

export interface Micro extends Vehicle {
  rquat: number[];
  toWorld(out: number[], x: number, y: number, z: number): number[];
  doorOf(i: number): number;
  model?: { rig?: { doorOfSeat: ArrayLike<number> } };
  joints?: { gone?: boolean }[];
}
export type Gesture = 'ride' | 'invite' | 'down' | 'fare' | 'pass' | 'clear' | 'signal';
const HALF = [0, .5, 0];

// Coordinates in the two original vehicle meshes. Both have a fixed vertical
// grab rail forward of the opening. The yellow handle on the hinged door moves.
const COASTER = { x: -.615, y: .655, z: .97, step: -.831, railX: -.44, railY: 2.02, railZ: 1.28, lane: .585, palm: -1.10, reach: 1.42 };
const VAN = { x: -.585, y: .40, z: .34, step: -.817, railX: -.62, railY: 1.84, railZ: .70, lane: -.055, palm: -1.02, reach: 1.27 };

export class Entrance {
  readonly spec = { type: 'van', seats: [null, { pos: [0, 1, 0], role: 'stand', yaw: 0 }] };
  readonly type = 'van';
  readonly mode = 'rail';
  readonly seats: (Actor | null)[] = [null, null];
  readonly van: boolean;
  readonly plan: typeof COASTER;
  readonly pos = [0, 0, 0];
  private readonly left = [0, 0, 0];
  private readonly right = [0, 0, 0];
  private readonly footL = [0, 0, 0];
  private readonly footR = [0, 0, 0];
  private readonly railQ = [0, 0, 0, 1];
  private readonly footLQ = [0, 0, 0, 1];
  private readonly footRQ = [0, 0, 0, 1];
  private readonly eye = [0, 0, 0];
  private readonly turn = [0, 0, 0, 1];
  private readonly up = [0, 0, 0];
  private readonly palm = [0, 0, 0];
  private readonly focus = [0, 0, 0];
  private readonly rider: Human;
  private open = 0;
  private heading = -1.38;
  private pitch = 0;
  private clock = 0;
  private since = 0;
  gesture: Gesture = 'ride';
  get vel() { return this.v.vel; }
  get speed() { return this.v.speed; }
  get removed() { return this.v.removed; }
  get yaw() { return this.v.yaw; }
  get aboard() { return this.seats[1] === this.body.a && this.body.a.seat?.v === this.surface; }
  get clear() { return this.open < .035; }
  get lane() { return this.plan.lane; }
  get x() { return this.plan.x - this.open * .052; }
  // The IK feet stay on the tread as the knees flex under a low roof.
  get y() { return this.plan.y - (this.van ? .043 : .031); }
  get z() { return this.plan.z + this.open * .075; }
  // Actor.seat has the general Vehicle type even for the standing adapters.
  private get surface() { return this as unknown as Vehicle; }

  constructor(readonly v: Micro, readonly door: number, readonly body: Body) {
    this.rider = body.a as unknown as Human;
    this.van = v.spec.id === 'van_rutero';
    const p = this.plan = this.van ? VAN : COASTER;
    this.palm.splice(0, 3, p.x - .105, p.y + 1, p.z - .16);
    this.focus.splice(0, 3, -3, p.y + 1.3, p.z + 1);
    v.toWorld(this.pos, this.x, this.y, this.z);
    body.put(this.pos, (v.yaw ?? 0) + this.heading);
    body.sitIn(this.surface, 1);
    const h = this.rider;
    h.ikL = this.left;
    h.ikR = this.right;
    h.ikLq = this.railQ;
    h.ikFootL = this.footL;
    h.ikFootR = this.footR;
    h.ikFootLq = this.footLQ;
    h.ikFootRq = this.footRQ;
    h.lookAt = this.eye;
    h.grasp[0] = 'handle';
    h.grasp[1] = 'relaxed';
    this.seatPose(1, [0, 0, 0], [0, 0, 0, 1]);
  }

  doorPos(_: number, out: number[]) { return this.v.doorPos(this.door, out); }
  /** Root, ball of each foot, both palms and gaze share exactly one vehicle pose.
   * Even under steering, the feet stay on the tread and the grip stays on the pole. */
  seatPose(_: number, out: number[], q: number[]) {
    const v = this.v, p = this.plan, R = v.rquat ?? v.quat;
    v.toWorld(this.pos, this.x, this.y, this.z);
    quat.euler(this.turn, this.heading, this.pitch);
    quat.mul(q, R, this.turn);
    v3.rot(this.up, HALF, q);
    v3.add(out, this.pos, this.up);
    v.toWorld(this.left, p.railX, p.railY, p.railZ);
    v.toWorld(this.right, this.palm[0], this.palm[1], this.palm[2]);
    v.toWorld(this.eye, this.focus[0], this.focus[1], this.focus[2]);
    v.toWorld(this.footL, p.step + .006, p.y + .006, p.z + .118);
    v.toWorld(this.footR, p.step - .009, p.y + .006, p.z - .110);
    // Toes out slightly. The heel must also clear the vertical riser.
    quat.yaw(this.turn, -1.29);
    quat.mul(this.footLQ, R, this.turn);
    quat.yaw(this.turn, -1.91);
    quat.mul(this.footRQ, R, this.turn);
    quat.yaw(this.turn, this.van ? -.48 : .23);
    quat.mul(this.railQ, R, this.turn);
  }

  cue(next: Gesture) { this.gesture = next; this.since = 0; }

  step(dt: number, doors: boolean, fare: number) {
    if (!this.aboard || !this.body.alive) return;
    this.clock += dt;
    this.since += dt;
    const v = this.v, p = this.plan, t = this.since;
    const safe = doors && Math.abs(v.speed) < .55 && v.doorOf(this.door) > .73;
    const out = safe && this.gesture !== 'clear' && this.gesture !== 'ride';
    this.open = damp(this.open, out ? 1 : 0, out ? 7 : 12, dt);
    const a = this.open, h = this.rider, breathe = Math.sin(this.clock * 2.35);
    let x = p.x - .10, y = p.y + 1.02 + .008 * breathe, z = p.z - .17;
    let yaw = -1.35, pitch = -.045, gx = -2.7, gy = p.y + 1.35, gz = 1.7 + Math.sin(this.clock * .75);
    let fingers = 'relaxed';
    if (this.gesture === 'clear') {
      // Check the step and draw the working hand in beside the pouch.
      yaw = -1.30; gx = -1.4; gy = 1.14; gz = p.lane;
      x = p.x - .105; y -= .045; z = p.z - .145;
    } else if (this.gesture === 'signal') {
      // Check the driver, two quick upward strokes to dispatch. Elbow and
      // hand stay behind the glass as the vehicle pulls away.
      const wave = Math.sin(Math.min(1, t / .88) * Math.PI * 2) ** 2;
      yaw = -1.03; gx = .4; gy = 1.67; gz = 2.1;
      x = p.x - .06; y += .18 + .34 * wave; z = p.z - .21; fingers = 'point';
    } else if (a > .001) {
      const down = this.gesture === 'down', paying = this.gesture === 'fare', pass = this.gesture === 'pass';
      const wave = this.gesture === 'invite' ? Math.sin(Math.min(1, t / 1.45) * Math.PI * 2) ** 2 : 0;
      const reach = paying ? smooth(0, .42, fare) * (1 - smooth(.73, 1, fare)) : 0;
      yaw = lerp(yaw, pass ? -1.60 : down ? -2.19 : paying ? -2.11 : -1.89, a);
      // On the wider micro the rail sits further inboard. A shallower
      // lean keeps the left elbow flexed through the whole handoff.
      pitch = lerp(pitch, .028 + reach * (this.van ? .087 : .060), a);
      gx = lerp(gx, paying ? -1.65 : down ? -1.3 : -3, a);
      gy = lerp(gy, paying ? 1.36 : down ? 1.16 : 1.59, a);
      gz = lerp(gz, p.lane - (paying ? .03 : down ? .08 : .92), a);
      const draw = down ? .025 : paying ? .08 : .21 + wave * .12;
      x = lerp(x, lerp(p.x - draw, p.palm, reach), a);
      y = lerp(y, lerp(p.y + (down ? .96 : paying ? 1 : 1.19 + .26 * wave), p.reach, reach), a);
      z = lerp(z, lerp(p.z - (down ? .085 : .21 + .14 * wave), p.lane + .14, reach), a);
      fingers = paying ? 'pinch' : down ? 'relaxed' : 'open';
      if (pass || down) {
        // Fold the working arm against his shirt while a rider passes his
        // shoulder. Leave the entire rear half of the opening unobstructed.
        x = p.x - .20; y = p.y + 1.19; z = p.z + .085;
        gx = pass ? -.15 : -1.60; gy = p.y + 1.00; gz = p.lane;
        fingers = 'relaxed';
        if (pass && t > 1.85) this.cue('invite');
      }
    }
    h.grasp[1] = fingers;
    this.heading = damp(this.heading, yaw, 7, dt);
    this.pitch = damp(this.pitch, pitch, 10, dt);
    const k = 1 - Math.exp(-dt * (safe ? 21 : 32));
    this.palm[0] += (x - this.palm[0]) * k;
    this.palm[1] += (y - this.palm[1]) * k;
    this.palm[2] += (z - this.palm[2]) * k;
    this.focus[0] = gx; this.focus[1] = gy; this.focus[2] = gz;
    if (t > 1.1 && this.gesture === 'signal') this.cue('ride');
  }

  detach() {
    const h = this.rider;
    if (this.aboard) detachRider(this.body.a);
    if (h.ikL === this.left) { h.ikL = null; h.ikLq = null; h.grasp[0] = null; }
    if (h.ikR === this.right) { h.ikR = null; h.grasp[1] = null; }
    if (h.ikFootL === this.footL) h.ikFootL = h.ikFootLq = null;
    if (h.ikFootR === this.footR) h.ikFootR = h.ikFootRq = null;
    if (h.lookAt === this.eye) h.lookAt = null;
    this.seats[1] = null;
  }
}
