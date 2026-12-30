// Mobile opt-in gameplay potholes: Three.js draped craters, player suspension jolt + audio,
// and lightweight AI avoidance helper. Off by default and hidden during timed challenges.
import * as T from 'three';
import { hash01 } from '../core/rng';
import type { Sound } from './audio';
import { clamp } from './graphics';
import type { Pose } from './navigation';
import type { Car } from './streets';
import type { TravelSurface } from './world/surface';
import { PotholeField, unpackPotholes, type Pothole } from '../world/potholes';

const RING = 16;
const VIEW_RADIUS = 115;
// One corner lies outside the circular crater UVs. Use it for a soft-edged
// reflection in the same material, leaving some of the gravel visible.
const SIZE = 128, POOL = 8;

// One small, shared texture: broken slabs of asphalt round a dark cut wall,
// loose gravel on the floor and crumbs outside. No light comes from a side,
// so every hole can turn it its own way. Lambert keeps it as dark as the
// street at night. Only the opt-in mode needs this material.
function craterMaterial() {
  const n = SIZE, pixels = new Uint8Array(n * n * 4), slabs = 9;
  const bend = (k: number, salt: number) => hash01(((k % slabs) + slabs) % slabs, salt);
  // Loose stones of every size: each pixel belongs to the nearest of a
  // scattered grid, or to the dirt between them. Big ones push small ones aside, each is stretched its own
  // way and the grid lies askew, so no row or joint runs on like paving.
  const cells = new Map<number, number[]>();
  const cell = (a: number, b: number) => {
    const key = a * 4096 + b;
    let c = cells.get(key);
    if (!c) {
      const way = hash01(a + 5, b + 91) * Math.PI, bulk = hash01(a + 41, b + 3);
      cells.set(key, c = [a + hash01(a + 7, b + 31), b + hash01(a + 53, b + 11), Math.cos(way), Math.sin(way), .55 * (1 - bulk), hash01(a + 19, b + 77), bulk]);
    }
    return c;
  };
  const stones = (px: number, py: number, size: number) => {
    const x = (px * .83 + py * .56) / size + .22 * Math.sin(py * .31), y = (py * .83 - px * .56) / size + .22 * Math.sin(px * .27);
    const a = Math.floor(x), b = Math.floor(y);
    let best = 9, next = 9, tone = 0, big = 0;
    for (let j = -1; j < 2; ++j) for (let i = -1; i < 2; ++i) {
      const c = cell(a + i, b + j), dx = x - c[0], dy = y - c[1];
      const along = dx * c[2] + dy * c[3], across = 1.6 * (dy * c[2] - dx * c[3]);
      const d = Math.sqrt(along * along + across * across) + c[4];
      if (d < best) { next = best; best = d; tone = c[5]; big = c[6]; } else if (d < next) next = d;
    }
    return { tone, big, gap: clamp(Math.min((next - best) * 3, (.78 - best) * 4), 0, 1) };
  };
  for (let y = 0; y < n; ++y) for (let x = 0; x < n; ++x) {
    const u = (x + .5) / n * 2 - 1, v = (y + .5) / n * 2 - 1, r = Math.hypot(u, v);
    if (r > .95) { pixels.fill(70, 4 * (y * n + x), 4 * (y * n + x) + 3); continue; } // clear, but grey for the smaller mipmaps
    const turn = (Math.atan2(v, u) / Math.PI + 1) * slabs / 2, k = Math.floor(turn), f = turn - k;
    // The edge breaks in straight pieces between corners, not in a circle.
    const edge = .50 + .25 * (bend(k, 5) * (1 - f) + bend(k + 1, 5) * f);
    const grit = hash01(x, y), small = stones(x + 300, y, 4.4);
    const d = edge + (small.tone - .5) * .06 - r;
    let value: number, warm = 0, alpha = 1;
    if (d > 0) {
      // Deep and dark along one side, washed out flat towards the other.
      const deep = .10 + .13 * clamp(.5 + .9 * (u * .8 + v * .6), 0, 1), floor = clamp((d - deep * .45) / deep, 0, 1);
      const big = stones(x, y, 10);
      const bed = big.big > .4 && big.gap > .2 ? 34 + (22 + 54 * big.tone) * big.gap : 26 + (8 + 40 * small.tone) * small.gap;
      value = 13 + 9 * grit + floor * (bed - 10 + 12 * (grit - .5));
      warm = 9 * floor;
    } else {
      // A thin pale break, a sagging rim with cracks, crumbs on the road.
      const out = -d, crack = Math.abs(f - .5 + .12 * Math.sin(r * 21)) * r < .024 && bend(k, 9) > .3 ? 1 : 0;
      const fresh = clamp(1 - out / .075, 0, 1) * (.45 + .55 * small.tone);
      value = 60 + 20 * small.tone + 12 * (grit - .5) + 62 * fresh - 40 * crack;
      const sag = clamp(1 - out / (.10 + .12 * bend(k, 13)), 0, 1);
      const crumb = small.tone > .86 && small.gap > .35 ? .85 : 0;
      if (crumb > sag) value = 46 + 60 * grit;
      alpha = Math.max(sag * .72, fresh, crack * clamp(1.5 - out * 6, 0, .9), crumb) * clamp((.95 - r) * 8, 0, 1);
    }
    const i = 4 * (y * n + x);
    pixels[i] = value + warm;
    pixels[i + 1] = value + .55 * warm;
    pixels[i + 2] = value - .3 * warm;
    pixels[i + 3] = 255 * alpha;
  }
  for (let y = 0; y < POOL * 2; y++) for (let x = 0; x < POOL * 2; x++) {
    const u = (x + .5 - POOL) / POOL, v = (y + .5 - POOL) / POOL;
    const radius = Math.hypot(u, v);
    const wave = Math.sin(v * 18 + u * 3 + Math.sin(u * 6 + v));
    const sky = 119 + 26 * v + 9 * wave + 16 * hash01(x, y);
    const glint = Math.max(0, wave - .68) * 105 * (1 - Math.abs(u));
    const i = 4 * (y * n + x);
    pixels[i] = sky * .84 + glint;
    pixels[i + 1] = sky + glint;
    pixels[i + 2] = sky * 1.11 + glint;
    pixels[i + 3] = 220 * clamp((.90 - radius + .045 * wave) * 3.5, 0, 1);
  }
  const map = new T.DataTexture(pixels, n, n);
  map.colorSpace = T.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.anisotropy = 2;
  map.needsUpdate = true;
  return new T.MeshLambertMaterial({
    map, transparent: true, depthWrite: false, polygonOffset: true,
    polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
}

export class MobilePotholes {
  private field: PotholeField | null = null;
  private group = new T.Group();
  private enabled = false;
  private suppressed = false;
  private center = { x: 1e6, z: 1e6 };
  private builtCount = 0;
  private pending = false;
  private retry = 0;
  private lastPitId = -1;
  private cool = 0;
  private material?: T.MeshLambertMaterial;

  private previous?: Car;
  private px = 0;
  private pz = 0;

  constructor(parent: T.Group, private world: TravelSurface) {
    this.group.name = 'mobile-potholes';
    parent.add(this.group);
  }

  prepare() {
    return this.material ??= craterMaterial();
  }

  get active(): boolean {
    return this.enabled && !this.suppressed && !!this.field;
  }

  get count(): number {
    return this.field?.list.length ?? 0;
  }

  load(buf: Float32Array) {
    this.field = new PotholeField(unpackPotholes(buf));
    this.center.x = 1e6;
    if (!this.active) this.clearMeshes();
  }

  sync(enabled: boolean, suppressed: boolean, focus: Pose) {
    const wasActive = this.active;
    this.enabled = enabled;
    this.suppressed = suppressed;
    const nowActive = this.active;
    if (!nowActive) {
      this.previous = undefined;
      if (wasActive || this.builtCount > 0) this.clearMeshes();
      return;
    }
    const moved = Math.hypot(focus.x - this.center.x, focus.z - this.center.z);
    if (!wasActive || moved > 28 || (this.pending && performance.now() >= this.retry)) {
      this.rebuild(focus.x, focus.z);
    }
  }

  /**
   * Check whether the player's car crossed a pothole this frame.
   * Applies bounded pitch/suspension dip, mild speed scrub, and bump SFX.
   * Returns a camera jolt impulse (0 when no new hit occurred).
   */
  stepPlayer(car: Car | undefined, dt: number, audio: Sound): number {
    if (this.cool > 0) this.cool -= dt;
    const previous = this.previous;
    this.previous = this.active ? car : undefined;
    if (!car || !this.active) return 0;
    const dx = car.x - this.px, dz = car.z - this.pz;
    this.px = car.x; this.pz = car.z;
    const speed = Math.abs(car.speed);
    if (speed < 2.6) return 0;
    // A low frame rate can move a wheel across the whole bowl in one
    // frame. Sweep only continuous motion, never a respawn or teleport.
    const distance = Math.hypot(dx, dz);
    const steps = previous === car && distance <= speed * dt * 1.5 + .15
      ? Math.min(12, Math.ceil(distance / .28)) : 1;
    let hit = null;
    for (let i = 0; i < Math.max(1, steps); i++) {
      const f = i / Math.max(1, steps);
      const h = this.field!.bumpWheel(car.x-dx*f, car.y, car.z-dz*f, car.yaw,
        car.model.width * .38, car.model.length * .34);
      if (h && (!hit || h.depth > hit.depth)) hit = h;
    }
    if (!hit || hit.depth < 0.012) return 0;
    if (this.cool > 0 && hit.pit.id === this.lastPitId) return 0;
    this.lastPitId = hit.pit.id;
    this.cool = 0.42;
    const k = clamp((speed / 16) * (hit.depth / 0.055), 0.25, 1.0);
    car.tilt = clamp(car.tilt + 0.055 + k * 0.075, -0.32, 0.32);
    car.speed *= 0.94;
    void audio.play('land_concrete_1', 0.46 + k * 0.22, 0.68 + (1 - k) * 0.14);
    return 0.05 + k * 0.09;
  }

  /**
   * Check whether an AI vehicle is approaching a pothole so it can smoothly slow down
   * or ease past it without stopping dead or clipping obstacles.
   */
  aheadOf(x: number, y: number, z: number, tx: number, tz: number, halfWidth: number): { gap: number; lat: number; pit: Pothole } | null {
    if (!this.active) return null;
    return this.field!.ahead(x, y, z, tx, tz, 17, halfWidth + 0.12);
  }

  private clearMeshes() {
    while (this.group.children.length) {
      const child = this.group.children[this.group.children.length-1] as T.Mesh;
      this.group.remove(child);
      child.geometry?.dispose?.();
    }
    this.builtCount = 0;
    this.center.x = 1e6;
  }

  private rebuild(x: number, z: number) {
    this.clearMeshes();
    this.center.x = x;
    this.center.z = z;
    if (!this.field) return;
    const pits = this.field.inBox(x - VIEW_RADIUS, z - VIEW_RADIUS, x + VIEW_RADIUS, z + VIEW_RADIUS);
    this.pending = false;
    this.retry = performance.now() + 350;
    if (!pits.length) return;
    const verts: number[] = [], uv: number[] = [];
    for (const p of pits) {
      if (!this.world.ready(p.x, p.z)) { this.pending = true; continue; }
      this.appendDisc(verts, uv, p);
    }
    if (verts.length) {
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      // The street is flat enough to light every hole as if it faced the sky.
      const normals = new Int8Array(verts.length);
      for (let i = 1; i < normals.length; i += 3) normals[i] = 127;
      geo.setAttribute('normal', new T.BufferAttribute(normals, 3, true));
      this.group.add(new T.Mesh(geo, this.prepare()));
    }
    this.builtCount = pits.length;
  }

  private appendDisc(out: number[], uv: number[], p: Pothole) {
    const sx = 1.38, sz = 1.38, lift = .018;
    const nx = -p.tz, nz = p.tx, spin = hash01(p.id, 17) * Math.PI * 2;
    const cy = this.world.height(p.x, p.z, p.y) + lift;
    const pts: [number, number, number][] = [];
    for (let k = 0; k < RING; k++) {
      const ang = (k / RING) * Math.PI * 2;
      const jitter = 0.84 + hash01(p.id * 29 + k, Math.round(sx * 100)) * 0.28;
      const lat = Math.cos(ang) * p.rx * sx * jitter;
      const lon = Math.sin(ang) * p.rz * sz * jitter;
      const wx = p.x + nx * lat + p.tx * lon;
      const wz = p.z + nz * lat + p.tz * lon;
      const wy = this.world.height(wx, wz, p.y) + lift;
      pts.push([wx, wy, wz]);
    }
    for (let k = 0; k < RING; k++) {
      const a = pts[k], b = pts[(k + 1) % RING];
      const angle = k * Math.PI * 2 / RING + spin;
      const next = (k + 1) * Math.PI * 2 / RING + spin;
      uv.push(.5, .5, .5 + .5 * Math.cos(angle), .5 + .5 * Math.sin(angle),
        .5 + .5 * Math.cos(next), .5 + .5 * Math.sin(next));
      out.push(p.x, cy, p.z, a[0], a[1], a[2], b[0], b[1], b[2]);
    }
    // Match the desktop wet subset. Fade to the stones before the rim.
    if (p.id % 4 !== 2) return;
    for (let k = 0; k < RING; k++) {
      for (let j = -1; j <= 1; j++) {
        const index = (k + j) % RING;
        const q = j < 0 ? null : pts[index];
        const w = q ? .42 + .11 * hash01(p.id * 7 + index, 23) : 0;
        out.push(p.x + (q ? (q[0] - p.x) * w : 0), cy + (q ? (q[1] - cy) * w : 0) + .004, p.z + (q ? (q[2] - p.z) * w : 0));
        const mid = POOL / SIZE, angle = index * Math.PI * 2 / RING;
        const scale = q ? mid * .96 : 0;
        uv.push(mid + scale * Math.cos(angle), mid + scale * Math.sin(angle));
      }
    }
  }

  dispose() {
    this.clearMeshes();
    this.group.removeFromParent();
    this.material?.map?.dispose();
    this.material?.dispose();
  }
}
