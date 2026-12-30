import * as T from 'three';
import { ik2 } from '../actors/pose';
import { qAxis, qCopy, qFromTo, qMul, qMulInvA, qMulInvB, qNlerp, qRot, twistX } from '../actors/qmath';
import { J } from '../actors/skel';
import { copy7, mix7, mul7, P, rel7, rigOf, SWINGS, tiltOf, type Rig } from '../combat/holds';
import type { GBin } from '../core/gbin';
import type { Motion } from './models/motion';
import { PropBank, type PropId } from './models/props';
import type { WeaponId } from './player';

/** What somebody has in the hand in this picture. */
export type Held = {
  weapon: WeaponId;
  /** Counts every shot and every blow. A new number starts the next one. */
  shots: number;
  /** 0 = not reloading, otherwise the part that is done. */
  reload?: number;
  /** Nothing left in the magazine: the slide stays back. */
  empty?: boolean;
  /** Somebody is in the sights: both hands on the weapon, muzzle down. */
  ready?: boolean;
  /** Aiming without a shot. Only players on a computer do that. */
  aim?: boolean;
  speed: number;
  /** Hands needed for something else. */
  busy?: boolean;
  /** Metres to whatever the last shot met. */
  reach?: number;
};

const D = Math.PI / 180, BODY = 26;
const clamp = (x: number, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const smooth = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
const damp = (a: number, b: number, rate: number, dt: number) => b + (a - b) * Math.exp(-rate * dt);
const pose = () => { const p = new Float32Array(7); p[6] = 1; return p; };
const A = pose(), B = pose(), C = pose(), I = pose(), G = pose();
const wp = new Float32Array(BODY * 3), wq = new Float32Array(BODY * 4), S = new Float32Array(16), R = new Float32Array(16), L = new Float32Array(20);
const v = new T.Vector3(), q = new T.Quaternion(), m = new T.Matrix4(), one = new T.Vector3(1, 1, 1), scale = new T.Vector3();

/** Middle of the palm and the frame of a closed fist, the numbers of skeleton.json. */
const PALM = [.08, .022];
const GRIP = [new Float32Array([-.5, .5, -.5, .5]), new Float32Array([.5, .5, .5, .5])];

/** Bent fingers of a hand, in degrees: thumb, index, middle, ring (three each), little finger (two).
 * Only Maca's body has fingers of its own here, the others have the hand in one piece. */
const FINGERS = {
  pistol: [10, 16, 20, 18, 34, 18, 68, 82, 46, 70, 84, 48, 72, 78],
  trigger: [10, 16, 20, 30, 58, 28, 68, 82, 46, 70, 84, 48, 72, 78],
  handle: [16, 30, 30, 62, 74, 42, 66, 78, 44, 68, 80, 46, 70, 74],
  fist: [22, 38, 40, 78, 98, 58, 80, 102, 60, 82, 102, 60, 84, 92],
  mag: [14, 20, 18, 48, 58, 30, 52, 62, 34, 54, 62, 36, 56, 56],
  open: [4, 6, 6, 8, 10, 6, 8, 10, 6, 9, 12, 7, 10, 12],
} as const;
type Fingers = keyof typeof FINGERS;

type Rest = { q: Float32Array; arm: number };
const rests = new WeakMap<object, Rest>();
/** Rotations between the joints of a body at rest, and the length of its arm. */
function restOf(rig: Motion['rig']): Rest {
  let r = rests.get(rig);
  if (r) return r;
  const n = rig.bind.length, world = new Float32Array(n * 4), local = new Float32Array(n * 4);
  for (let j = 0; j < n; j++) {
    q.setFromRotationMatrix(m.copy(rig.bind[j]).invert()).toArray(world, j * 4);
    if (j) qMulInvA(local, j * 4, world, rig.parent[j] * 4, world, j * 4); else qCopy(local, 0, world, 0);
  }
  const bone = (j: number) => Math.hypot(rig.local[j*3], rig.local[j*3+1], rig.local[j*3+2]);
  rests.set(rig, r = { q: local, arm: bone(J.forearm_r) + bone(J.hand_r) });
  return r;
}

/** The arm follows its hand to a point. The shoulder helps when the arm is too short. */
function reach(side: number, x: number, y: number, z: number, w: number, arm: number) {
  const a = side ? J.upperarm_r : J.upperarm_l, c = a - 1, i = a * 3, o = c * 3;
  const dx = x - wp[i], dy = y - wp[i+1], dz = z - wp[i+2], d = Math.hypot(dx, dy, dz) || 1, over = d - arm * .93;
  if (over > 0) {
    const k = Math.min(.085, over) * w / d, ox = wp[i] - wp[o], oy = wp[i+1] - wp[o+1], oz = wp[i+2] - wp[o+2], r = Math.hypot(ox, oy, oz);
    const nx = ox + dx*k, ny = oy + dy*k, nz = oz + dz*k, l = Math.hypot(nx, ny, nz) || 1;
    for (let j = 1; j < 3; j++) for (let e = 0; e < 3; e++) wp[i + j*3 + e] -= wp[i + e];
    wp[i] = wp[o] + nx/l*r; wp[i+1] = wp[o+1] + ny/l*r; wp[i+2] = wp[o+2] + nz/l*r;
    for (let j = 1; j < 3; j++) for (let e = 0; e < 3; e++) wp[i + j*3 + e] += wp[i + e];
    qFromTo(S, 0, ox/r, oy/r, oz/r, nx/l, ny/l, nz/l); qMul(S, 4, S, 0, wq, c * 4); qCopy(wq, c * 4, S, 4);
  }
  const up = T.MathUtils.smoothstep(dy, -.1, .35);
  ik2(wp, wq, a, a + 1, a + 2, x, y, z, w, (side ? -1 : 1) * (.45 + .5*up), -.85 + .55*up, -.35 + .15*up, .45 * w, .015);
}
/** Closed hand `side` with its palm at p and its fist turned as q[i]. */
function gripTo(side: number, x: number, y: number, z: number, o: Float32Array, i: number, w: number, arm: number) {
  const h = (side ? J.hand_r : J.hand_l) * 4;
  qMulInvB(R, 0, o, i, GRIP[side], 0);
  qNlerp(R, 4, wq, h, R, 0, w);
  qRot(R, 8, R, 4, PALM[0], PALM[1], 0);
  reach(side, x - R[8], y - R[9], z - R[10], w, arm);
  qCopy(wq, h, R, 4);
}
const about = (o: Float32Array, i: number, a: number) => { o[i] = Math.sin(a); o[i+1] = o[i+2] = 0; o[i+3] = Math.cos(a); };

/** Both arms take hold of something. `r`: right fist seen from between the shoulders, in metres.
 * `l`: left fist seen from the right one. */
export function grasp(motion: Motion, r: Float32Array, w: number, l: Float32Array, wl: number, size: number, turned: number,
  right: Fingers, left: Fingers | null) {
  motion.evaluate();
  const { rig, world, n } = motion, rest = restOf(rig), k = 1 / size;
  if (w > .002) {
    for (let j = J.clavicle_l; j <= J.hand_r; j++) {
      v.setFromMatrixPosition(world[j]).toArray(wp, j * 3);
      q.setFromRotationMatrix(world[j]).toArray(wq, j * 4);
    }
    const a = J.upperarm_l * 3, b = J.upperarm_r * 3, x = (wp[a] + wp[b]) / 2, y = (wp[a+1] + wp[b+1]) / 2, z = (wp[a+2] + wp[b+2]) / 2;
    v.setFromMatrixColumn(world[J.spine3], 1);
    qAxis(L, 0, 0, 1, 0, Math.atan2(v.x, v.z) * turned);
    qMul(L, 4, L, 0, r, 3);
    qRot(L, 8, L, 0, r[0]*k, r[1]*k, r[2]*k);
    gripTo(1, x + L[8], y + L[9], z + L[10], L, 4, w, rest.arm);
    if (wl > .002) {
      // From where the right hand has really arrived.
      const h = J.hand_r;
      qMul(L, 8, wq, h * 4, GRIP[1], 0);
      qRot(L, 12, wq, h * 4, PALM[0], PALM[1], 0);
      const px = wp[h*3] + L[12], py = wp[h*3+1] + L[13], pz = wp[h*3+2] + L[14];
      qRot(L, 12, L, 8, l[0]*k, l[1]*k, l[2]*k);
      const gx = px + L[12], gy = py + L[13], gz = pz + L[14];
      qMul(L, 12, L, 8, l, 3);
      gripTo(0, gx, gy, gz, L, 12, wl * w, rest.arm);
    }
    for (let j = J.clavicle_l; j <= J.hand_r; j++) world[j].compose(v.fromArray(wp, j * 3), q.fromArray(wq, j * 4), one);
    // The skin between the joints turns along, so that no wrist is wrung.
    for (let s = 0; s < 2; s++) {
      const up = s ? J.upperarm_r : J.upperarm_l, hand = up + 2;
      qMulInvA(S, 0, wq, (up - 1) * 4, wq, up * 4); qMulInvA(S, 4, rest.q, up * 4, S, 0);
      about(S, 8, twistX(S[4], S[7]) * -.5);
      join(motion, s ? J.uptwist_r : J.uptwist_l, S, 8);
      qMulInvA(S, 0, wq, (up + 1) * 4, wq, hand * 4); qMulInvB(S, 4, S, 0, rest.q, hand * 4);
      about(S, 8, twistX(S[4], S[7]) * .9 * .5);
      join(motion, s ? J.foretwist_r : J.foretwist_l, S, 8);
    }
  }
  motion.fist.set(1, left && left !== 'open' ? wl * w : 0);
  if (n >= 54) { curl(motion, rest, 1, right); if (left && wl > .3) curl(motion, rest, 0, left); else if (w > .002) curl(motion, rest, 0, 'open'); }
  if (w > .002) for (let j = J.clavicle_l; j <= J.hand_r; j++) skin(motion, j);
}
const skin = (motion: Motion, j: number) => m.multiplyMatrices(motion.world[j], motion.rig.bind[j]).toArray(motion.matrices, j * 16);
function join(motion: Motion, j: number, o: Float32Array, i: number) {
  motion.world[j].compose(v.fromArray(motion.rig.local, j * 3), q.fromArray(o, i), one).premultiply(motion.world[motion.rig.parent[j]]);
  skin(motion, j);
}
function curl(motion: Motion, rest: Rest, side: number, name: Fingers) {
  const first = side ? J.thumb1_r : J.thumb1_l, bend = FINGERS[name];
  for (let i = 0; i < 14; i++) {
    qAxis(S, 0, 0, 0, 1, bend[i] * D);
    qMul(S, 4, rest.q, (first + i) * 4, S, 0);
    if (!i) { qAxis(S, 0, 1, 0, 0, (side ? 1 : -1) * bend[0] * .02); qMul(S, 8, S, 4, S, 0); qCopy(S, 4, S, 8); }
    join(motion, first + i, S, 4);
  }
}

/** The kick of a gun: metres back and radians of rise and roll. The muzzle flips
 * more than on the desktop, a phone shows the player small. */
const KICK = { back: .034, rise: 12 * D, roll: 2 * D };
const LOOK = {
  pistol: { muzzle: [0, .068, .146], light: 0xffd274, time: .09 },
  stun: { muzzle: [0, .045, .108], light: 0x5cf2ff, time: .16 },
} as const;
const DRAW = .34, STOW = .3, SWING = .58;
const beamShape = new T.CylinderGeometry(.009, .012, 1, 6).rotateX(Math.PI / 2).translate(0, 0, .5);
const flashShape = new T.ConeGeometry(.022, .13, 7, 1, true).rotateX(Math.PI / 2).translate(0, 0, .06);

export class ArmsBank {
  readonly props: PropBank;
  constructor(readonly bin: GBin) { this.props = new PropBank(bin); }
  parts(kind: WeaponId) {
    const at = this.bin.meta.at as Record<string, number[]>;
    const ids = kind === 'pistol' ? ['pistol_body', 'pistol_slide', 'pistol_mag'] : kind === 'fists' ? [] : [kind];
    return ids.map(id => {
      const mesh = this.props.mesh(id as PropId);
      mesh.matrixAutoUpdate = false;
      return { mesh, home: at[id.replace('pistol_', '')] ?? [0, 0, 0] };
    });
  }
  dispose() { this.props.dispose(); }
}

/** The weapon of one person and the two arms that carry it. Hand positions, kick,
 * reload, draw and blows are the ones of the desktop game (combat/holds.ts). */
export class Arms {
  /** What is really in the hand now. */
  kind: WeaponId = 'fists';
  /** How firmly the right and the left hand hold on, 0..1. */
  right = 0; left = 0;
  aim = 0; up = 0;
  readonly weapon = new T.Matrix4();
  private parts: ReturnType<ArmsBank['parts']> = [];
  private rig: Rig = rigOf('fists');
  private mode: 'none' | 'draw' | 'stow' = 'none';
  private t = 0;
  private since = 9;
  private shots = -1;
  private back = 0; private backV = 0; private rise = 0; private riseV = 0; private roll = 0; private rollV = 0;
  private swing = 9; private swung = 0;
  private clock = 0;
  private tilt = 0;
  /** Seconds until the arms may hang again after a draw or a reload. */
  private alert = 0;
  private spin = 0;
  private readonly fist = pose(); private readonly other = pose();
  private readonly light = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide });
  private readonly beam = new T.Mesh(beamShape, this.light);
  private readonly flash = new T.Mesh(flashShape, this.light);

  constructor(private bank: ArmsBank, private root: T.Object3D, private motion: Motion) {
    for (const o of [this.beam, this.flash]) { o.visible = false; o.matrixAutoUpdate = false; root.add(o); }
  }
  /** Legs and trunk of a blow with the bat. */
  static blow(shots: number): 'swing_2h_a' | 'swing_2h_b' { return shots % 2 ? 'swing_2h_a' : 'swing_2h_b'; }

  private take(kind: WeaponId) {
    for (const p of this.parts) p.mesh.removeFromParent();
    this.kind = kind;
    this.rig = rigOf(({ pistol: 'service_pistol', stun: 'stun_gun', bat: 'bat', fists: 'fists' })[kind]);
    this.tilt = this.rig.tilt;
    this.parts = this.bank.parts(kind);
    for (const p of this.parts) this.root.add(p.mesh);
    this.swing = 9; this.since = 9;
    this.beam.visible = this.flash.visible = false;
  }

  update(dt: number, s: Held) {
    const want = s.busy ? 'fists' : s.weapon, first = this.shots < 0;
    if (first) { this.shots = s.shots; if (want !== 'fists') this.take(want); }
    this.clock += dt; this.t += dt; this.since += dt; this.swing += dt;
    const fresh = s.shots !== this.shots;
    this.shots = s.shots;
    if (want !== this.kind) {
      const hurry = fresh || this.kind === 'fists';
      if (this.mode !== 'stow' && !hurry) { this.mode = 'stow'; this.t = 0; }
      if (hurry || this.t >= (want === 'fists' ? STOW : STOW * .5)) { this.take(want); this.mode = want === 'fists' ? 'none' : 'draw'; this.t = 0; this.alert = 1; }
    } else if (this.mode === 'stow') this.mode = 'none';
    if (this.mode === 'draw' && this.t >= DRAW) this.mode = 'none';
    if (this.kind === 'fists') {
      this.right = damp(this.right, 0, 18, dt); this.left = this.aim = this.up = 0;
      this.motion.fist.set(0, 0);
      return;
    }
    const { rig, kind } = this, club = kind === 'bat';
    if (fresh && want === kind) {
      this.mode = 'none'; this.since = 0;
      if (club) { this.swing = 0; this.swung = s.shots; }
      else {
        this.backV += KICK.back * 26; this.riseV += KICK.rise * 24; this.rollV += (Math.random() * 2 - 1) * KICK.roll * 22;
        this.spin = Math.random() * 6;
      }
    }
    const reload = kind === 'pistol' && s.reload ? clamp(s.reload) : 0;
    this.aim = damp(this.aim, !club && (this.since < 1.3 || s.aim) && !reload ? 1 : 0, this.since < .3 ? 90 : 11, dt);
    this.alert = reload ? 1.2 : Math.max(0, this.alert - dt);
    this.up = damp(this.up, s.ready || s.aim || this.since < 3.4 || this.alert ? 1 : 0, this.since < .3 ? 90 : 9, dt);
    this.spring(Math.min(dt, .033));
    this.hold(dt, s, reload, club);
    const size = this.root.scale.y;
    let left: Fingers = club ? 'handle' : 'fist';
    if (reload) left = (rig.reloadL!.fingers === 'open' ? 'open' : rig.reloadL!.fingers === 'mag' ? 'mag' : 'fist');
    grasp(this.motion, this.fist, this.right, this.other, this.left, size, 1 - this.aim, club ? 'handle' : this.since < .16 ? 'trigger' : 'pistol', left);
    this.place(s, reload, size);
  }

  private spring(h: number) {
    this.backV += (-520 * this.back - 34 * this.backV) * h; this.back = clamp(this.back + this.backV * h, -.03, .12);
    this.riseV += (-300 * this.rise - 24 * this.riseV) * h; this.rise += this.riseV * h;
    this.rollV += (-300 * this.roll - 26 * this.rollV) * h; this.roll += this.rollV * h;
  }

  /** Where both fists belong in this moment. */
  private hold(dt: number, s: Held, reload: number, club: boolean) {
    const { rig } = this;
    this.tilt = rig.tilt;
    if (club && this.swing < SWING) {
      const track = SWINGS[Arms.blow(this.swung)];
      track.at(this.swing / SWING, this.fist);
      this.tilt = track.tilt;
      const t = track.tilt * D;
      // The left hand stays on the handle below the right one, whichever way the club leaves the fist.
      copy7(this.other, P(0, -.1 * Math.sin(t), -.1 * Math.cos(t) + .004, 0, (Math.PI / 2 - t) / D, 0));
      mul7(A, this.other, P(0, 0, 0, -.8 / D, 0, 0)); copy7(this.other, A);
      this.right = damp(this.right, 1, 30, dt); this.left = damp(this.left, 1, 24, dt);
      return;
    }
    const fast = s.speed > 4.4 && !s.aim && this.since > .8 && !reload;
    let w = smooth(this.up), wl = smooth(Math.max(this.up, this.aim));
    mix7(A, rig.ready, rig.aim, smooth(this.aim));
    copy7(this.other, rig.left!);
    if (fast) { w *= .15; wl = 0; }
    if (this.mode !== 'none') {
      const u = this.mode === 'draw' ? this.t / DRAW : 1 - this.t / STOW;
      rig.equip.at(u, A);
      w = this.mode === 'draw' ? clamp(u * 4) : 1 - smooth((.3 - u) / .3) * .6;
      wl *= smooth((u - .55) / .45);
    }
    if (reload) {
      rig.reloadR!.at(reload, B); mul7(C, A, B); copy7(A, C);
      rig.reloadL!.at(reload, A, this.other);
      w = wl = 1;
    }
    // Breath, step and the kick of the last shot.
    const t = this.clock, bob = clamp(s.speed / 2) * (1 - .45 * this.aim), f = s.speed > 3 ? 17 : 11.5;
    const sx = Math.sin(t * 1.1) * .0035 + Math.sin(t * f / 2) * .008 * bob, sy = Math.sin(t * 1.6 + 1) * .004 + Math.sin(t * f) * .006 * bob;
    copy7(B, P(sx, sy + this.rise * .32, -this.back, sx * 1.4 / D, (-this.rise - sy * 1.2) / D, this.roll / D));
    mul7(C, A, B);
    if (rig.tilt) { rel7(G, tiltOf(rig.tilt), I); mul7(this.fist, C, G); } else copy7(this.fist, C);
    this.right = damp(this.right, w, this.since < .3 ? 90 : 16, dt); this.left = damp(this.left, wl, this.since < .3 ? 90 : 14, dt);
    if (this.right > .995) this.right = 1;
    if (this.left > .995) this.left = 1;
  }

  /** Weapon, slide, magazine and flash in the frame of the body. */
  private place(s: Held, reload: number, size: number) {
    const base = this.weapon.compose(v.set(PALM[0], PALM[1], 0), q.fromArray(GRIP[1]), one).premultiply(this.motion.world[J.hand_r]);
    base.multiply(m.makeScale(1 / size, 1 / size, 1 / size));
    if (this.tilt) { const g = tiltOf(this.tilt); base.multiply(m.makeRotationFromQuaternion(q.set(g[3], g[4], g[5], g[6]))); }
    const marks = this.rig.marks;
    this.parts.forEach(({ mesh, home }, i) => {
      let [x, y, z] = home;
      mesh.visible = true;
      q.identity();
      if (i === 1) {
        let open = this.since < .09 ? 1 - Math.abs(this.since - .022) / .068 : 0;
        if (s.empty && !(reload && marks && reload > marks.bolt!)) open = 1;
        z -= clamp(open) * .034;
      } else if (i === 2 && reload && marks) {
        if (reload > marks.out! && reload < marks.grab!) {
          // The empty one drops out of the grip.
          const fall = (reload - marks.out!) * 1.35;
          y -= .11 * clamp(fall / .08) + 4.9 * fall * fall;
        } else if (reload >= marks.grab! && reload < marks.in!) {
          x = this.other[0]; y = this.other[1] + .05; z = this.other[2] + z * .2;
        }
      }
      mesh.matrix.compose(v.set(x, y, z), q, one).premultiply(base);
      mesh.matrixWorldNeedsUpdate = true;
    });
    const look = this.kind === 'pistol' || this.kind === 'stun' ? LOOK[this.kind] : undefined;
    const lit = !!look && this.since < look.time;
    this.beam.visible = lit && s.reach !== undefined; this.flash.visible = lit && this.since < .055;
    if (!lit) return;
    this.light.color.setHex(look!.light);
    this.light.opacity = clamp((look!.time - this.since) * 6 + .3, 0, .9);
    v.fromArray(look!.muzzle).applyMatrix4(base);
    // The barrel points where the shot goes: level, ahead of the body.
    this.flash.matrix.copy(base).setPosition(v).multiply(m.makeRotationZ(this.spin));
    const far = Math.max(.6, (s.reach ?? 0) / this.root.scale.z - v.z), dx = -v.x, l = Math.hypot(dx, far);
    this.beam.matrix.compose(v, q.setFromAxisAngle(scale.set(0, 1, 0), Math.atan2(dx, far)), scale.set(1, 1, l));
    this.beam.matrixWorldNeedsUpdate = this.flash.matrixWorldNeedsUpdate = true;
  }

  dispose() {
    for (const p of this.parts) p.mesh.removeFromParent();
    this.beam.removeFromParent(); this.flash.removeFromParent();
    this.light.dispose();
  }
}
