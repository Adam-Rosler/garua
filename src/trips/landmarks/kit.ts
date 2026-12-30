import * as THREE from 'three';

export type Bucket = 'matte' | 'gloss' | 'glow';

export interface ShadeOpts {
  /** Optional bottom color for vertical gradient (defaults to color). */
  botColor?: number;
  /** Optional ambient occlusion multiplier at y0 (default 1.0). */
  aoBot?: number;
  /** Optional multiplier at y1 (default 1.0). */
  aoTop?: number;
  /** Disable subtle global ground AO for elevated trims/details. */
  noGroundAO?: boolean;
  /** Subtle deterministic tonal jitter (0 = none, ~0.04 = gentle masonry variation). */
  jitter?: number;
  /** Optional seed for jitter. */
  seed?: number;
  /** Target material bucket (default 'matte'). */
  bucket?: Bucket;
}

const tmpColor = new THREE.Color();
const tmpBot = new THREE.Color();

function hash01(seed: number): number {
  let x = (seed | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967295;
}

/**
 * Single merged indexed geometry bucket with linear vertex colors and unit normals.
 */
export class MeshBucket {
  readonly pos: number[] = [];
  readonly nrm: number[] = [];
  readonly col: number[] = [];
  readonly idx: number[] = [];

  get vertexCount(): number {
    return this.pos.length / 3;
  }

  get triangleCount(): number {
    return this.idx.length / 3;
  }

  /** Push a single vertex with baked directional & ground-contact shading. */
  vertex(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    r: number,
    g: number,
    b: number,
    ao = 1,
    noGroundAO = false
  ): number {
    const len = Math.hypot(nx, ny, nz) || 1;
    const ux = nx / len;
    const uy = ny / len;
    const uz = nz / len;

    // Deliberate subtle architectural face shading so cornices, soffits, and pilasters
    // stay crisp even under Lima's overcast garúa light.
    let shade = ao;
    if (uy > 0.35) {
      shade *= 1.0 + 0.07 * uy;
    } else if (uy < -0.35) {
      shade *= 0.72 + 0.14 * (1 + uy);
    } else {
      // Gentle azimuth contrast between +Z/+X sun-catching faces and -Z/-X shadow faces.
      shade *= 0.94 + 0.06 * (uz * 0.65 + ux * 0.55);
    }

    if (!noGroundAO && y < 1.15) {
      const t = Math.max(0, y / 1.15);
      shade *= 0.78 + 0.22 * t * (2 - t);
    }

    const vi = this.pos.length / 3;
    this.pos.push(x, y, z);
    this.nrm.push(ux, uy, uz);
    this.col.push(
      Math.min(1, Math.max(0, r * shade)),
      Math.min(1, Math.max(0, g * shade)),
      Math.min(1, Math.max(0, b * shade))
    );
    return vi;
  }

  tri(a: number, b: number, c: number): void {
    this.idx.push(a, b, c);
  }

  quad(
    x0: number, y0: number, z0: number,
    x1: number, y1: number, z1: number,
    x2: number, y2: number, z2: number,
    x3: number, y3: number, z3: number,
    rBot: number, gBot: number, bBot: number,
    rTop: number, gTop: number, bTop: number,
    aoBot = 1,
    aoTop = 1,
    noGroundAO = false
  ): void {
    const ex1 = x1 - x0, ey1 = y1 - y0, ez1 = z1 - z0;
    const ex2 = x3 - x0, ey2 = y3 - y0, ez2 = z3 - z0;
    const nx = ey1 * ez2 - ez1 * ey2;
    const ny = ez1 * ex2 - ex1 * ez2;
    const nz = ex1 * ey2 - ey1 * ex2;
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-7) return;
    const ux = nx / len, uy = ny / len, uz = nz / len;

    const i0 = this.vertex(x0, y0, z0, ux, uy, uz, rBot, gBot, bBot, aoBot, noGroundAO);
    const i1 = this.vertex(x1, y1, z1, ux, uy, uz, rBot, gBot, bBot, aoBot, noGroundAO);
    const i2 = this.vertex(x2, y2, z2, ux, uy, uz, rTop, gTop, bTop, aoTop, noGroundAO);
    const i3 = this.vertex(x3, y3, z3, ux, uy, uz, rTop, gTop, bTop, aoTop, noGroundAO);
    this.idx.push(i0, i1, i2, i0, i2, i3);
  }

  buildGeometry(): THREE.BufferGeometry | null {
    if (this.idx.length === 0) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.setIndex(this.idx);
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return geo;
  }
}

function signedArea2D(pts: ReadonlyArray<[number, number]>): number {
  let sum = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    sum += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
  }
  return sum * 0.5;
}

/**
 * Procedural landmark geometry builder that merges all parts into at most 3 drawcalls
 * (matte masonry/plaster/foliage, glossy glass/metal/slate, warm subtle lantern/stained-glass glow)
 * and enforces exact footprint/ground alignment.
 */
export class LandmarkKit {
  readonly matte = new MeshBucket();
  /** index ranges of the plants in `matte`: first, first of the hanging part, end */
  private green: number[][] = [];
  readonly gloss = new MeshBucket();
  readonly glow = new MeshBucket();
  private seq = 1;

  bucket(kind: Bucket = 'matte'): MeshBucket {
    return kind === 'gloss' ? this.gloss : kind === 'glow' ? this.glow : this.matte;
  }

  private resolveColors(color: number, opts?: ShadeOpts): [number, number, number, number, number, number] {
    tmpColor.setHex(color);
    tmpBot.setHex(opts?.botColor ?? color);
    const jitter = opts?.jitter ?? 0;
    if (jitter > 0) {
      const s = opts?.seed ?? this.seq++;
      const f = 1 + (hash01(s) * 2 - 1) * jitter;
      tmpColor.multiplyScalar(f);
      tmpBot.multiplyScalar(f);
    }
    return [tmpBot.r, tmpBot.g, tmpBot.b, tmpColor.r, tmpColor.g, tmpColor.b];
  }

  /**
   * Axis-aligned or yaw-rotated box from y0 to y0 + h, optionally tapered at top
   * (taperX / taperZ = scale factor of top relative to bottom; 1 = straight box).
   */
  box(
    cx: number,
    y0: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    color: number,
    opts?: ShadeOpts & {
      yaw?: number;
      taperX?: number;
      taperZ?: number;
      skipBottom?: boolean;
      skipTop?: boolean;
    }
  ): void {
    if (w <= 1e-4 || h <= 1e-4 || d <= 1e-4) return;
    const b = this.bucket(opts?.bucket);
    const [rb, gb, bb, rt, gt, bt] = this.resolveColors(color, opts);
    const aoBot = opts?.aoBot ?? 1;
    const aoTop = opts?.aoTop ?? 1;
    const noGAO = opts?.noGroundAO ?? false;
    const tx = opts?.taperX ?? 1;
    const tz = opts?.taperZ ?? 1;
    const y1 = y0 + h;
    const hw0 = w * 0.5, hd0 = d * 0.5;
    const hw1 = hw0 * tx, hd1 = hd0 * tz;

    const yaw = opts?.yaw ?? 0;
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    const pt = (lx: number, ly: number, lz: number): [number, number, number] => [
      cx + lx * cos + lz * sin,
      ly,
      cz - lx * sin + lz * cos,
    ];

    // Bottom 4 corners: 0=(-,-), 1=(+,-), 2=(+,+), 3=(-,+)
    const p0 = pt(-hw0, y0, -hd0);
    const p1 = pt(hw0, y0, -hd0);
    const p2 = pt(hw0, y0, hd0);
    const p3 = pt(-hw0, y0, hd0);
    // Top 4 corners
    const q0 = pt(-hw1, y1, -hd1);
    const q1 = pt(hw1, y1, -hd1);
    const q2 = pt(hw1, y1, hd1);
    const q3 = pt(-hw1, y1, hd1);

    // +Z front
    b.quad(...p3, ...p2, ...q2, ...q3, rb, gb, bb, rt, gt, bt, aoBot, aoTop, noGAO);
    // -Z back
    b.quad(...p1, ...p0, ...q0, ...q1, rb, gb, bb, rt, gt, bt, aoBot, aoTop, noGAO);
    // +X right
    b.quad(...p2, ...p1, ...q1, ...q2, rb, gb, bb, rt, gt, bt, aoBot, aoTop, noGAO);
    // -X left
    b.quad(...p0, ...p3, ...q3, ...q0, rb, gb, bb, rt, gt, bt, aoBot, aoTop, noGAO);
    // +Y top
    if (!opts?.skipTop && hw1 > 1e-4 && hd1 > 1e-4) {
      b.quad(...q3, ...q2, ...q1, ...q0, rt, gt, bt, rt, gt, bt, aoTop, aoTop, noGAO);
    }
    // -Y bottom
    if (!opts?.skipBottom && y0 > 0.02) {
      b.quad(...p0, ...p1, ...p2, ...p3, rb, gb, bb, rb, gb, bb, aoBot * 0.85, aoBot * 0.85, noGAO);
    }
  }

  /**
   * Extrude a 2D XZ polygon from y0 to y1, optionally morphing to a different topRing
   * (same vertex count) or uniformly scaling toward its centroid for battered ramparts & roofs.
   */
  prism(
    ring: ReadonlyArray<[number, number]>,
    y0: number,
    y1: number,
    color: number,
    opts?: ShadeOpts & {
      topScale?: number;
      topRing?: ReadonlyArray<[number, number]>;
      skipTop?: boolean;
      skipBottom?: boolean;
    }
  ): void {
    if (ring.length < 3 || y1 <= y0 + 1e-4) return;
    const b = this.bucket(opts?.bucket);
    const [rb, gb, bb, rt, gt, bt] = this.resolveColors(color, opts);
    const aoBot = opts?.aoBot ?? 1;
    const aoTop = opts?.aoTop ?? 1;
    const noGAO = opts?.noGroundAO ?? false;

    // Ensure consistent winding in XZ so outward side normals face outward.
    // For XZ where +X is right and +Z is forward, a ring with negative signedArea2D
    // goes counter-clockwise when viewed from +Y (i.e. +X -> -Z -> -X -> +Z).
    const area = signedArea2D(ring);
    const bot = area > 0 ? [...ring].reverse() : [...ring];
    let top: Array<[number, number]>;
    if (opts?.topRing && opts.topRing.length === ring.length) {
      top = area > 0 ? [...opts.topRing].reverse() : [...opts.topRing];
    } else {
      const s = opts?.topScale ?? 1;
      let mx = 0, mz = 0;
      for (const [x, z] of bot) { mx += x; mz += z; }
      mx /= bot.length; mz /= bot.length;
      top = bot.map(([x, z]) => [mx + (x - mx) * s, mz + (z - mz) * s]);
    }

    const n = bot.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const [x0, z0] = bot[i];
      const [x1, z1] = bot[j];
      const [tx0, tz0] = top[i];
      const [tx1, tz1] = top[j];
      b.quad(
        x0, y0, z0,
        x1, y0, z1,
        tx1, y1, tz1,
        tx0, y1, tz0,
        rb, gb, bb, rt, gt, bt,
        aoBot, aoTop, noGAO
      );
    }

    // Top cap
    if (!opts?.skipTop && Math.abs(signedArea2D(top)) > 1e-4) {
      const pts2 = top.map(([x, z]) => new THREE.Vector2(x, z));
      const tris = THREE.ShapeUtils.triangulateShape(pts2, []);
      const base = b.vertexCount;
      for (const [x, z] of top) {
        b.vertex(x, y1, z, 0, 1, 0, rt, gt, bt, aoTop, noGAO);
      }
      for (const [i0, i1, i2] of tris) {
        b.tri(base + i0, base + i2, base + i1);
      }
    }

    // Bottom cap
    if (!opts?.skipBottom && y0 > 0.02) {
      const pts2 = bot.map(([x, z]) => new THREE.Vector2(x, z));
      const tris = THREE.ShapeUtils.triangulateShape(pts2, []);
      const base = b.vertexCount;
      for (const [x, z] of bot) {
        b.vertex(x, y0, z, 0, -1, 0, rb, gb, bb, aoBot * 0.85, noGAO);
      }
      for (const [i0, i1, i2] of tris) {
        b.tri(base + i0, base + i1, base + i2);
      }
    }
  }

  /**
   * Extrude a 2D XY silhouette along Z from z0 to z1 (great for pediments, scrolled Baroque gables,
   * arched facade spandrels, and Gothic/Republican spandrel brackets).
   */
  extrudeZ(
    ptsXY: ReadonlyArray<[number, number]>,
    z0: number,
    z1: number,
    color: number,
    opts?: ShadeOpts
  ): void {
    if (ptsXY.length < 3 || z1 <= z0 + 1e-4) return;
    const b = this.bucket(opts?.bucket);
    const [rb, gb, bb, rt, gt, bt] = this.resolveColors(color, opts);
    const aoBot = opts?.aoBot ?? 1;
    const aoTop = opts?.aoTop ?? 1;
    const noGAO = opts?.noGroundAO ?? false;

    // Ensure CCW in XY (positive signed area)
    const poly = signedArea2D(ptsXY) < 0 ? [...ptsXY].reverse() : [...ptsXY];
    let minY = Infinity, maxY = -Infinity;
    for (const [, y] of poly) { minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
    const spanY = Math.max(1e-4, maxY - minY);
    const lerpCol = (y: number) => {
      const t = (y - minY) / spanY;
      return [
        rb + (rt - rb) * t,
        gb + (gt - gb) * t,
        bb + (bt - bb) * t,
        aoBot + (aoTop - aoBot) * t,
      ] as const;
    };

    const pts2 = poly.map(([x, y]) => new THREE.Vector2(x, y));
    const tris = THREE.ShapeUtils.triangulateShape(pts2, []);

    // Front (+Z = z1)
    const fBase = b.vertexCount;
    for (const [x, y] of poly) {
      const [r, g, bl, ao] = lerpCol(y);
      b.vertex(x, y, z1, 0, 0, 1, r, g, bl, ao, noGAO);
    }
    for (const [i0, i1, i2] of tris) b.tri(fBase + i0, fBase + i1, fBase + i2);

    // Back (-Z = z0)
    const bBase = b.vertexCount;
    for (const [x, y] of poly) {
      const [r, g, bl, ao] = lerpCol(y);
      b.vertex(x, y, z0, 0, 0, -1, r, g, bl, ao, noGAO);
    }
    for (const [i0, i1, i2] of tris) b.tri(bBase + i0, bBase + i2, bBase + i1);

    // Perimeter rim quads
    const n = poly.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const [x0, y0] = poly[i];
      const [x1, y1] = poly[j];
      const [r0, g0, b0, a0] = lerpCol(y0);
      const [r1, g1, b1, a1] = lerpCol(y1);
      // Outward normal for CCW XY polygon: (dy, -dx, 0)
      const nx = y1 - y0, ny = -(x1 - x0);
      const len = Math.hypot(nx, ny);
      if (len < 1e-6) continue;
      const ux = nx / len, uy = ny / len;
      const v0 = b.vertex(x0, y0, z0, ux, uy, 0, r0, g0, b0, a0, noGAO);
      const v1 = b.vertex(x0, y0, z1, ux, uy, 0, r0, g0, b0, a0, noGAO);
      const v2 = b.vertex(x1, y1, z1, ux, uy, 0, r1, g1, b1, a1, noGAO);
      const v3 = b.vertex(x1, y1, z0, ux, uy, 0, r1, g1, b1, a1, noGAO);
      b.tri(v0, v2, v1);
      b.tri(v0, v3, v2);
    }
  }

  /**
   * Extrude a 2D ZY silhouette along X from x0 to x1 (ideal for UTEC's sloped concrete
   * A-frame ribs, stepped terraces, diagonal ramps, and mansard roofs!).
   */
  extrudeX(
    ptsZY: ReadonlyArray<[number, number]>,
    x0: number,
    x1: number,
    color: number,
    opts?: ShadeOpts
  ): void {
    if (ptsZY.length < 3 || x1 <= x0 + 1e-4) return;
    const b = this.bucket(opts?.bucket);
    const [rb, gb, bb, rt, gt, bt] = this.resolveColors(color, opts);
    const aoBot = opts?.aoBot ?? 1;
    const aoTop = opts?.aoTop ?? 1;
    const noGAO = opts?.noGroundAO ?? false;

    const poly = signedArea2D(ptsZY) < 0 ? [...ptsZY].reverse() : [...ptsZY];
    let minY = Infinity, maxY = -Infinity;
    for (const [, y] of poly) { minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
    const spanY = Math.max(1e-4, maxY - minY);
    const lerpCol = (y: number) => {
      const t = (y - minY) / spanY;
      return [
        rb + (rt - rb) * t,
        gb + (gt - gb) * t,
        bb + (bt - bb) * t,
        aoBot + (aoTop - aoBot) * t,
      ] as const;
    };

    const pts2 = poly.map(([z, y]) => new THREE.Vector2(z, y));
    const tris = THREE.ShapeUtils.triangulateShape(pts2, []);

    // +X face (x1): in (Z,Y) space viewed from +X, +Z points LEFT so CCW in (Z,Y) faces -X.
    // Therefore +X uses reversed winding and -X uses forward winding.
    const rBase = b.vertexCount;
    for (const [z, y] of poly) {
      const [r, g, bl, ao] = lerpCol(y);
      b.vertex(x1, y, z, 1, 0, 0, r, g, bl, ao, noGAO);
    }
    for (const [i0, i1, i2] of tris) b.tri(rBase + i0, rBase + i2, rBase + i1);

    // -X face (x0)
    const lBase = b.vertexCount;
    for (const [z, y] of poly) {
      const [r, g, bl, ao] = lerpCol(y);
      b.vertex(x0, y, z, -1, 0, 0, r, g, bl, ao, noGAO);
    }
    for (const [i0, i1, i2] of tris) b.tri(lBase + i0, lBase + i1, lBase + i2);

    // Perimeter rim
    const n = poly.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const [z0, y0] = poly[i];
      const [z1, y1] = poly[j];
      const [r0, g0, b0, a0] = lerpCol(y0);
      const [r1, g1, b1, a1] = lerpCol(y1);
      // Outward normal in (Z,Y) for CCW polygon: nz = dy, ny = -dz
      const nz = y1 - y0, ny = -(z1 - z0);
      const len = Math.hypot(nz, ny);
      if (len < 1e-6) continue;
      const uz = nz / len, uy = ny / len;
      const v0 = b.vertex(x1, y0, z0, 0, uy, uz, r0, g0, b0, a0, noGAO);
      const v1 = b.vertex(x0, y0, z0, 0, uy, uz, r0, g0, b0, a0, noGAO);
      const v2 = b.vertex(x0, y1, z1, 0, uy, uz, r1, g1, b1, a1, noGAO);
      const v3 = b.vertex(x1, y1, z1, 0, uy, uz, r1, g1, b1, a1, noGAO);
      b.tri(v0, v2, v1);
      b.tri(v0, v3, v2);
    }
  }

  /**
   * Vertical tapered cylinder / octagonal drum / column / spire.
   */
  cylinder(
    cx: number,
    y0: number,
    cz: number,
    rBot: number,
    rTop: number,
    h: number,
    segs: number,
    color: number,
    opts?: ShadeOpts & {
      rotY?: number;
      flat?: boolean;
      skipTop?: boolean;
      skipBottom?: boolean;
    }
  ): void {
    if (h <= 1e-4 || (rBot <= 1e-4 && rTop <= 1e-4)) return;
    const b = this.bucket(opts?.bucket);
    const [rb, gb, bb, rt, gt, bt] = this.resolveColors(color, opts);
    const aoBot = opts?.aoBot ?? 1;
    const aoTop = opts?.aoTop ?? 1;
    const noGAO = opts?.noGroundAO ?? false;
    const rot = opts?.rotY ?? 0;
    const y1 = y0 + h;
    const slopeY = (rBot - rTop) / Math.max(1e-4, h);
    const flat = opts?.flat ?? segs <= 8;

    for (let i = 0; i < segs; i++) {
      const a0 = rot + (i / segs) * Math.PI * 2;
      const a1 = rot + ((i + 1) / segs) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      const x0b = cx + c0 * rBot, z0b = cz + s0 * rBot;
      const x1b = cx + c1 * rBot, z1b = cz + s1 * rBot;
      const x0t = cx + c0 * rTop, z0t = cz + s0 * rTop;
      const x1t = cx + c1 * rTop, z1t = cz + s1 * rTop;

      if (flat) {
        const am = (a0 + a1) * 0.5;
        const nx = Math.cos(am), nz = Math.sin(am);
        if (rTop < 1e-4) {
          const v0 = b.vertex(x0b, y0, z0b, nx, slopeY, nz, rb, gb, bb, aoBot, noGAO);
          const v1 = b.vertex(cx, y1, cz, nx, slopeY, nz, rt, gt, bt, aoTop, noGAO);
          const v2 = b.vertex(x1b, y0, z1b, nx, slopeY, nz, rb, gb, bb, aoBot, noGAO);
          b.tri(v0, v1, v2);
        } else {
          const v0 = b.vertex(x0b, y0, z0b, nx, slopeY, nz, rb, gb, bb, aoBot, noGAO);
          const v1 = b.vertex(x0t, y1, z0t, nx, slopeY, nz, rt, gt, bt, aoTop, noGAO);
          const v2 = b.vertex(x1t, y1, z1t, nx, slopeY, nz, rt, gt, bt, aoTop, noGAO);
          const v3 = b.vertex(x1b, y0, z1b, nx, slopeY, nz, rb, gb, bb, aoBot, noGAO);
          b.tri(v0, v1, v2);
          b.tri(v0, v2, v3);
        }
      } else {
        if (rTop < 1e-4) {
          const am = (a0 + a1) * 0.5;
          const v0 = b.vertex(x0b, y0, z0b, c0, slopeY, s0, rb, gb, bb, aoBot, noGAO);
          const v1 = b.vertex(cx, y1, cz, Math.cos(am), slopeY, Math.sin(am), rt, gt, bt, aoTop, noGAO);
          const v2 = b.vertex(x1b, y0, z1b, c1, slopeY, s1, rb, gb, bb, aoBot, noGAO);
          b.tri(v0, v1, v2);
        } else {
          const v0 = b.vertex(x0b, y0, z0b, c0, slopeY, s0, rb, gb, bb, aoBot, noGAO);
          const v1 = b.vertex(x0t, y1, z0t, c0, slopeY, s0, rt, gt, bt, aoTop, noGAO);
          const v2 = b.vertex(x1t, y1, z1t, c1, slopeY, s1, rt, gt, bt, aoTop, noGAO);
          const v3 = b.vertex(x1b, y0, z1b, c1, slopeY, s1, rb, gb, bb, aoBot, noGAO);
          b.tri(v0, v1, v2);
          b.tri(v0, v2, v3);
        }
      }
    }

    if (!opts?.skipTop && rTop > 1e-4) {
      const center = b.vertex(cx, y1, cz, 0, 1, 0, rt, gt, bt, aoTop, noGAO);
      const ringStart = b.vertexCount;
      for (let i = 0; i < segs; i++) {
        const a = rot + (i / segs) * Math.PI * 2;
        b.vertex(cx + Math.cos(a) * rTop, y1, cz + Math.sin(a) * rTop, 0, 1, 0, rt, gt, bt, aoTop, noGAO);
      }
      for (let i = 0; i < segs; i++) {
        b.tri(center, ringStart + ((i + 1) % segs), ringStart + i);
      }
    }

    if (!opts?.skipBottom && rBot > 1e-4 && y0 > 0.02) {
      const center = b.vertex(cx, y0, cz, 0, -1, 0, rb, gb, bb, aoBot * 0.85, noGAO);
      const ringStart = b.vertexCount;
      for (let i = 0; i < segs; i++) {
        const a = rot + (i / segs) * Math.PI * 2;
        b.vertex(cx + Math.cos(a) * rBot, y0, cz + Math.sin(a) * rBot, 0, -1, 0, rb, gb, bb, aoBot * 0.85, noGAO);
      }
      for (let i = 0; i < segs; i++) {
        b.tri(center, ringStart + i, ringStart + ((i + 1) % segs));
      }
    }
  }

  /**
   * Dome or bell-curved cupola from custom radial profile function r(t) for t in [0..1]
   * (defaults to hemispherical dome).
   */
  lathe(
    cx: number,
    y0: number,
    cz: number,
    profile: ReadonlyArray<[number, number]>, // [radius, localY] from bottom to top
    segs: number,
    color: number,
    opts?: ShadeOpts & { rotY?: number; flat?: boolean; rxScale?: number; rzScale?: number }
  ): void {
    if (profile.length < 2) return;
    const b = this.bucket(opts?.bucket);
    const [rb, gb, bb, rt, gt, bt] = this.resolveColors(color, opts);
    const aoBot = opts?.aoBot ?? 1;
    const aoTop = opts?.aoTop ?? 1;
    const noGAO = opts?.noGroundAO ?? false;
    const rot = opts?.rotY ?? 0;
    const flat = opts?.flat ?? false;
    const sx = opts?.rxScale ?? 1;
    const sz = opts?.rzScale ?? 1;

    const minY = profile[0][1];
    const maxY = profile[profile.length - 1][1];
    const spanY = Math.max(1e-4, maxY - minY);

    for (let k = 0; k < profile.length - 1; k++) {
      const [r0, ly0] = profile[k];
      const [r1, ly1] = profile[k + 1];
      const t0 = (ly0 - minY) / spanY;
      const t1 = (ly1 - minY) / spanY;
      const cr0 = rb + (rt - rb) * t0, cg0 = gb + (gt - gb) * t0, cb0 = bb + (bt - bb) * t0;
      const cr1 = rb + (rt - rb) * t1, cg1 = gb + (gt - gb) * t1, cb1 = bb + (bt - bb) * t1;
      const a0v = aoBot + (aoTop - aoBot) * t0;
      const a1v = aoBot + (aoTop - aoBot) * t1;
      const dr = r1 - r0;
      const dy = ly1 - ly0;
      // Outward tangent in (r, y) is (dr, dy) => outward normal is (dy, -dr)
      const nLen = Math.hypot(dy, dr) || 1;
      const nr = dy / nLen;
      const ny = -dr / nLen;

      for (let i = 0; i < segs; i++) {
        const ang0 = rot + (i / segs) * Math.PI * 2;
        const ang1 = rot + ((i + 1) / segs) * Math.PI * 2;
        const c0 = Math.cos(ang0), s0 = Math.sin(ang0);
        const c1 = Math.cos(ang1), s1 = Math.sin(ang1);
        const am = (ang0 + ang1) * 0.5;
        const cm = Math.cos(am), sm = Math.sin(am);

        const x00 = cx + c0 * r0 * sx, z00 = cz + s0 * r0 * sz;
        const x10 = cx + c1 * r0 * sx, z10 = cz + s1 * r0 * sz;
        const x01 = cx + c0 * r1 * sx, z01 = cz + s0 * r1 * sz;
        const x11 = cx + c1 * r1 * sx, z11 = cz + s1 * r1 * sz;

        const nx0 = (flat ? cm : c0) * nr, nz0 = (flat ? sm : s0) * nr;
        const nx1 = (flat ? cm : c1) * nr, nz1 = (flat ? sm : s1) * nr;

        if (r1 < 1e-4 && r0 > 1e-4) {
          const v0 = b.vertex(x00, y0 + ly0, z00, nx0, ny, nz0, cr0, cg0, cb0, a0v, noGAO);
          const v1 = b.vertex(cx, y0 + ly1, cz, cm * nr, ny, sm * nr, cr1, cg1, cb1, a1v, noGAO);
          const v2 = b.vertex(x10, y0 + ly0, z10, nx1, ny, nz1, cr0, cg0, cb0, a0v, noGAO);
          b.tri(v0, v1, v2);
        } else if (r0 < 1e-4 && r1 > 1e-4) {
          const v0 = b.vertex(cx, y0 + ly0, cz, cm * nr, ny, sm * nr, cr0, cg0, cb0, a0v, noGAO);
          const v1 = b.vertex(x01, y0 + ly1, z01, nx0, ny, nz0, cr1, cg1, cb1, a1v, noGAO);
          const v2 = b.vertex(x11, y0 + ly1, z11, nx1, ny, nz1, cr1, cg1, cb1, a1v, noGAO);
          b.tri(v0, v1, v2);
        } else if (r0 > 1e-4 || r1 > 1e-4) {
          const v0 = b.vertex(x00, y0 + ly0, z00, nx0, ny, nz0, cr0, cg0, cb0, a0v, noGAO);
          const v1 = b.vertex(x01, y0 + ly1, z01, nx0, ny, nz0, cr1, cg1, cb1, a1v, noGAO);
          const v2 = b.vertex(x11, y0 + ly1, z11, nx1, ny, nz1, cr1, cg1, cb1, a1v, noGAO);
          const v3 = b.vertex(x10, y0 + ly0, z10, nx1, ny, nz1, cr0, cg0, cb0, a0v, noGAO);
          b.tri(v0, v1, v2);
          b.tri(v0, v2, v3);
        }
      }
    }
  }

  /** Hemispherical or pointed cupola dome. */
  dome(
    cx: number,
    y0: number,
    cz: number,
    r: number,
    h: number,
    segs: number,
    rings: number,
    color: number,
    opts?: ShadeOpts & { rotY?: number; flat?: boolean; pointed?: number }
  ): void {
    const profile: Array<[number, number]> = [];
    const pointed = opts?.pointed ?? 0;
    for (let i = 0; i <= rings; i++) {
      const a = (i / rings) * Math.PI * 0.5;
      const cr = Math.pow(Math.cos(a), 1 + pointed * 0.45) * r;
      const cy = Math.sin(a) * h;
      profile.push([i === rings ? 0 : cr, cy]);
    }
    this.lathe(cx, y0, cz, profile, segs, color, opts);
  }

  /**
   * Build a sculptural arched portal/window bay projecting forward from wallZ along +Z
   * (so solid wall geometry at wallZ never occludes the recessed door, glass, or arch void).
   */
  archedPortal(
    cx: number,
    y0: number,
    wallZ: number,
    openW: number,
    openH: number,
    recessDepth: number,
    frameW: number,
    frameCol: number,
    doorCol: number,
    opts?: {
      yaw?: number;
      archSegs?: number;
      glass?: boolean;
      glow?: boolean;
      keystoneCol?: number;
      darkVoidCol?: number;
      mullionCol?: number;
      mullions?: number;
      pediment?: 'none' | 'triangle' | 'broken' | 'segment';
      pedimentCol?: number;
    }
  ): void {
    const segs = opts?.archSegs ?? 8;
    const halfW = openW * 0.5;
    const archR = Math.min(halfW, openH * 0.42);
    const springY = y0 + openH - archR;
    const depth = Math.max(0.22, recessDepth);
    // Keep recessed door/glass slightly proud of wallZ so the solid wall behind never Z-fights or hides it
    const zPanel = wallZ + 0.04;
    const zFront = wallZ + depth;
    const darkVoid = opts?.darkVoidCol ?? 0x1a191c;

    // Recessed door / glazed panel at back of arch reveal
    const panelBucket: Bucket = opts?.glow ? 'glow' : opts?.glass ? 'gloss' : 'matte';
    const panelPts: Array<[number, number]> = [
      [cx - halfW, y0],
      [cx + halfW, y0],
    ];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI;
      panelPts.push([cx + Math.cos(a) * halfW, springY + Math.sin(a) * archR]);
    }
    this.extrudeZ(panelPts, zPanel - 0.02, zPanel + 0.05, doorCol, {
      bucket: panelBucket,
      aoBot: 0.78,
      aoTop: 0.96,
      noGroundAO: true,
    });

    // Deep projecting jambs & arched archivolt surround creating real recessed 3D shadow
    const jambT = Math.max(0.1, frameW);
    const topY = y0 + openH + jambT * 1.05;
    const revealMidZ = (zPanel + zFront) * 0.5;
    // Left & right stone jambs
    this.box(cx - halfW - jambT * 0.5, y0, revealMidZ, jambT, springY - y0 + 0.04, depth, frameCol, {
      aoBot: 0.86,
      aoTop: 1.0,
    });
    this.box(cx + halfW + jambT * 0.5, y0, revealMidZ, jambT, springY - y0 + 0.04, depth, frameCol, {
      aoBot: 0.86,
      aoTop: 1.0,
    });
    // Dark shadowed inner reveal cheeks
    this.box(cx - halfW + 0.02, y0, revealMidZ, 0.05, springY - y0, depth * 0.92, darkVoid, { noGroundAO: true });
    this.box(cx + halfW - 0.02, y0, revealMidZ, 0.05, springY - y0, depth * 0.92, darkVoid, { noGroundAO: true });

    // Arched archivolt molding / spandrel pieces around arch curve
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI;
      const a1 = ((i + 1) / segs) * Math.PI;
      const inner0: [number, number] = [cx + Math.cos(a0) * halfW, springY + Math.sin(a0) * archR];
      const inner1: [number, number] = [cx + Math.cos(a1) * halfW, springY + Math.sin(a1) * archR];
      const outer0: [number, number] = [cx + Math.cos(a0) * (halfW + jambT), springY + Math.sin(a0) * (archR + jambT)];
      const outer1: [number, number] = [cx + Math.cos(a1) * (halfW + jambT), springY + Math.sin(a1) * (archR + jambT)];
      this.extrudeZ([inner0, outer0, outer1, inner1], zPanel, zFront + jambT * 0.16, frameCol, {
        noGroundAO: true,
      });
      // Shadowed arch soffit ring slightly recessed inside
      const soff0: [number, number] = [cx + Math.cos(a0) * (halfW - 0.03), springY + Math.sin(a0) * (archR - 0.03)];
      const soff1: [number, number] = [cx + Math.cos(a1) * (halfW - 0.03), springY + Math.sin(a1) * (archR - 0.03)];
      this.extrudeZ([soff0, inner0, inner1, soff1], zPanel, zFront - depth * 0.12, darkVoid, {
        noGroundAO: true,
      });
    }

    // Keystone at crown
    if (opts?.keystoneCol !== undefined) {
      this.box(cx, y0 + openH - 0.02, zFront + jambT * 0.12, jambT * 0.88, jambT * 1.25, jambT * 0.55, opts.keystoneCol, {
        taperX: 1.28,
        noGroundAO: true,
      });
    }

    // Optional mullions for glazed windows or paneled timber doors
    if (opts?.mullions && opts.mullions > 0) {
      const mCol = opts.mullionCol ?? frameCol;
      const mT = Math.max(0.055, openW * 0.048);
      // Central vertical stile
      this.box(cx, y0, zPanel + 0.09, mT, openH - 0.04, 0.08, mCol, { noGroundAO: true });
      // Horizontal transoms
      for (let m = 1; m <= opts.mullions; m++) {
        const ty = y0 + (openH - archR * 0.45) * (m / (opts.mullions + 1));
        this.box(cx, ty, zPanel + 0.09, openW - 0.04, mT, 0.08, mCol, { noGroundAO: true });
      }
    }

    // Optional classical pediment
    const ped = opts?.pediment ?? 'none';
    const pedCol = opts?.pedimentCol ?? frameCol;
    const pedW = openW + jambT * 2.8;
    const pedH = Math.min(openW * 0.36, jambT * 2.6);
    if (ped === 'triangle') {
      this.box(cx, topY, revealMidZ + 0.08, pedW, jambT * 0.42, depth + jambT * 0.45, pedCol, { noGroundAO: true });
      this.extrudeZ(
        [
          [cx - pedW * 0.5, topY + jambT * 0.38],
          [cx + pedW * 0.5, topY + jambT * 0.38],
          [cx, topY + jambT * 0.38 + pedH],
        ],
        zPanel,
        zFront + jambT * 0.35,
        pedCol,
        { noGroundAO: true }
      );
    } else if (ped === 'broken') {
      this.box(cx, topY, revealMidZ + 0.08, pedW, jambT * 0.4, depth + jambT * 0.42, pedCol, { noGroundAO: true });
      // Left and right scrolled halves with central finial gap
      this.extrudeZ(
        [
          [cx - pedW * 0.52, topY + jambT * 0.35],
          [cx - pedW * 0.14, topY + jambT * 0.35],
          [cx - pedW * 0.12, topY + jambT * 0.35 + pedH],
          [cx - pedW * 0.44, topY + jambT * 0.35 + pedH * 0.55],
        ],
        zPanel,
        zFront + jambT * 0.38,
        pedCol,
        { noGroundAO: true }
      );
      this.extrudeZ(
        [
          [cx + pedW * 0.14, topY + jambT * 0.35],
          [cx + pedW * 0.52, topY + jambT * 0.35],
          [cx + pedW * 0.44, topY + jambT * 0.35 + pedH * 0.55],
          [cx + pedW * 0.12, topY + jambT * 0.35 + pedH],
        ],
        zPanel,
        zFront + jambT * 0.38,
        pedCol,
        { noGroundAO: true }
      );
      // Central finial pedestal
      this.box(cx, topY + jambT * 0.35, zFront + jambT * 0.12, jambT * 0.9, pedH * 0.9, jambT * 0.65, pedCol, {
        noGroundAO: true,
      });
    } else if (ped === 'segment') {
      this.box(cx, topY, revealMidZ + 0.08, pedW, jambT * 0.36, depth + jambT * 0.4, pedCol, { noGroundAO: true });
      const segPts: Array<[number, number]> = [[cx - pedW * 0.48, topY + jambT * 0.32]];
      for (let i = 0; i <= 6; i++) {
        const t = i / 6;
        const x = cx - pedW * 0.48 + pedW * 0.96 * t;
        const y = topY + jambT * 0.32 + Math.sin(t * Math.PI) * pedH * 0.85;
        segPts.push([x, y]);
      }
      segPts.push([cx + pedW * 0.48, topY + jambT * 0.32]);
      this.extrudeZ(segPts, zPanel, zFront + jambT * 0.34, pedCol, { noGroundAO: true });
    }
  }

  /**
   * Circular relief medallion / coat of arms / clock face oriented vertically facing +Z.
   */
  medallionZ(
    cx: number,
    cy: number,
    zBack: number,
    radius: number,
    depth: number,
    segs: number,
    color: number,
    opts?: ShadeOpts
  ): void {
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push([cx + Math.cos(a) * radius, cy + Math.sin(a) * radius]);
    }
    this.extrudeZ(pts, zBack, zBack + depth, color, { noGroundAO: true, ...opts });
  }

  /**
   * Open 4-sided arched belfry spandrel header (creates true arched tops instead of square slots).
   */
  belfryArch(
    cx: number,
    ySpring: number,
    yTop: number,
    cz: number,
    spanW: number,
    spanD: number,
    wallThick: number,
    color: number
  ): void {
    const segs = 6;
    const archH = Math.max(0.25, (yTop - ySpring) * 0.78);
    const makeArch = (halfSpan: number): Array<[number, number]> => {
      const pts: Array<[number, number]> = [
        [-halfSpan, yTop],
        [-halfSpan, ySpring],
      ];
      for (let i = 0; i <= segs; i++) {
        const a = Math.PI - (i / segs) * Math.PI;
        pts.push([Math.cos(a) * halfSpan, ySpring + Math.sin(a) * archH]);
      }
      pts.push([halfSpan, yTop]);
      return pts;
    };
    // +Z and -Z faces
    const zPts = makeArch(spanW * 0.5).map(([x, y]): [number, number] => [cx + x, y]);
    this.extrudeZ(zPts, cz + spanD * 0.5 - wallThick, cz + spanD * 0.5, color, { noGroundAO: true });
    this.extrudeZ(zPts, cz - spanD * 0.5, cz - spanD * 0.5 + wallThick, color, { noGroundAO: true });
    // +X and -X faces
    const xPts = makeArch(spanD * 0.5).map(([z, y]): [number, number] => [cz + z, y]);
    this.extrudeX(xPts, cx + spanW * 0.5 - wallThick, cx + spanW * 0.5, color, { noGroundAO: true });
    this.extrudeX(xPts, cx - spanW * 0.5, cx - spanW * 0.5 + wallThick, color, { noGroundAO: true });
  }

  /**
   * Rectangular recessed architectural window on any cardinal face (+Z, -Z, +X, -X).
   */
  window(
    cx: number,
    y0: number,
    cz: number,
    w: number,
    h: number,
    face: '+z' | '-z' | '+x' | '-x',
    opts: {
      frameCol: number;
      glassCol?: number;
      sillCol?: number;
      mullionCol?: number;
      pediment?: boolean;
      balcony?: boolean;
      ironCol?: number;
      glow?: boolean;
    }
  ): void {
    const glassCol = opts.glassCol ?? 0x263844;
    const sillCol = opts.sillCol ?? opts.frameCol;
    const mulCol = opts.mullionCol ?? opts.frameCol;
    const alongZ = face === '+x' || face === '-x';
    const dir = face === '+z' || face === '+x' ? 1 : -1;
    const t = Math.max(0.08, w * 0.1);
    const out = 0.14;

    const place = (u: number, y: number, nOff: number, sw: number, sh: number, sd: number, col: number, bucket: Bucket = 'matte') => {
      if (alongZ) {
        this.box(cx + dir * nOff, y, cz + u, sd, sh, sw, col, { bucket, noGroundAO: true });
      } else {
        this.box(cx + u, y, cz + dir * nOff, sw, sh, sd, col, { bucket, noGroundAO: true });
      }
    };

    // Recessed glass pane
    place(0, y0 + 0.05, 0.02, w - t * 0.8, h - 0.1, 0.06, glassCol, opts.glow ? 'glow' : 'gloss');
    // Vertical & horizontal mullions
    place(0, y0 + 0.05, 0.06, Math.max(0.045, w * 0.04), h - 0.1, 0.05, mulCol);
    place(0, y0 + h * 0.54, 0.06, w - t * 0.8, Math.max(0.045, w * 0.04), 0.05, mulCol);
    // Side pilasters/frames
    place(-(w * 0.5), y0, out * 0.5, t, h, out, opts.frameCol);
    place(w * 0.5, y0, out * 0.5, t, h, out, opts.frameCol);
    // Sill & lintel
    place(0, y0 - t * 0.7, out * 0.9, w + t * 2.2, t * 0.85, out * 1.9, sillCol);
    place(0, y0 + h, out * 0.85, w + t * 2.2, t * 0.95, out * 1.8, opts.frameCol);

    if (opts.pediment) {
      place(0, y0 + h + t * 0.95, out * 0.95, w + t * 1.2, t * 0.9, out * 1.5, sillCol);
    }
    if (opts.balcony) {
      const iron = opts.ironCol ?? 0x242a2e;
      const bDepth = Math.min(0.55, w * 0.34);
      const bH = Math.min(0.82, h * 0.32);
      place(0, y0 - t * 0.9, bDepth * 0.5, w + t * 2.4, t * 0.85, bDepth, sillCol);
      place(0, y0 + bH, bDepth - 0.04, w + t * 2.2, 0.06, 0.07, iron, 'gloss');
      const bars = Math.max(3, Math.min(5, Math.round(w / 0.42)));
      for (let i = 0; i <= bars; i++) {
        const u = -w * 0.52 + (w * 1.04) * (i / bars);
        place(u, y0, bDepth - 0.04, 0.04, bH, 0.04, iron, 'gloss');
      }
      place(-w * 0.52, y0 + bH, bDepth * 0.5, 0.05, 0.06, bDepth, iron, 'gloss');
      place(w * 0.52, y0 + bH, bDepth * 0.5, 0.05, 0.06, bDepth, iron, 'gloss');
    }
  }

  /**
   * Stepped staircase rising from y0 at zStart to y1 at zEnd (can face any yaw or cardinal +Z).
   */
  stairs(
    cx: number,
    y0: number,
    y1: number,
    zFront: number,
    zBack: number,
    width: number,
    steps: number,
    color: number,
    cheekCol?: number
  ): void {
    const n = Math.max(2, steps);
    const totalH = y1 - y0;
    const totalD = zFront - zBack; // zFront > zBack means stairs climb toward -Z (entry from +Z street)
    if (totalH <= 0.02 || Math.abs(totalD) <= 0.05) return;
    for (let i = 0; i < n; i++) {
      const t0 = i / n;
      const t1 = (i + 1) / n;
      const stepY = y0 + totalH * t1;
      const zA = zFront - totalD * t0;
      const zB = zBack;
      const cz = (zA + zB) * 0.5;
      const d = Math.abs(zA - zB);
      this.box(cx, y0 + totalH * t0, cz, width, totalH / n, d, color, {
        jitter: 0.02,
        seed: 700 + i,
      });
      if (i === n - 1 && stepY < y1 - 0.01) {
        this.box(cx, stepY, cz, width, y1 - stepY, d, color);
      }
    }
    if (cheekCol !== undefined) {
      const cw = Math.max(0.24, Math.min(0.6, width * 0.08));
      const cz = (zFront + zBack) * 0.5;
      const d = Math.abs(totalD);
      this.box(cx - width * 0.5 - cw * 0.5, y0, cz, cw, totalH + 0.45, d, cheekCol);
      this.box(cx + width * 0.5 + cw * 0.5, y0, cz, cw, totalH + 0.45, d, cheekCol);
    }
  }

  /**
   * Classical rooftop or terrace balustrade between two XZ points.
   */
  balustrade(
    x0: number, z0: number,
    x1: number, z1: number,
    y0: number,
    h: number,
    color: number,
    opts?: { thickness?: number; spacing?: number; posts?: number; bucket?: Bucket }
  ): void {
    const dx = x1 - x0, dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len < 0.2 || h < 0.1) return;
    const yaw = Math.atan2(-dz, dx);
    const th = opts?.thickness ?? Math.min(0.24, h * 0.25);
    const mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5;
    const bucket = opts?.bucket ?? 'matte';

    // Bottom plinth & top coping rail
    this.box(mx, y0, mz, len, h * 0.16, th, color, { yaw, bucket, noGroundAO: true });
    this.box(mx, y0 + h * 0.84, mz, len, h * 0.16, th * 1.18, color, { yaw, bucket, noGroundAO: true });

    const spacing = opts?.spacing ?? Math.max(0.32, h * 0.42);
    const count = Math.max(2, Math.floor(len / spacing));
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const px = x0 + dx * t;
      const pz = z0 + dz * t;
      const isEnd = i === 0 || i === count;
      const isPier = opts?.posts ? (i % Math.max(1, Math.round(count / opts.posts)) === 0) : false;
      const w = isEnd || isPier ? th * 1.25 : th * 0.48;
      this.box(px, y0 + h * 0.16, pz, w, h * 0.68, w, color, {
        yaw,
        bucket,
        taperX: isEnd || isPier ? 1 : 0.78,
        taperZ: isEnd || isPier ? 1 : 0.78,
        noGroundAO: true,
      });
    }
  }

  /**
   * Low-poly faceted botanical foliage cluster / hanging garden cascade.
   */
  foliage(
    cx: number,
    y0: number,
    cz: number,
    rx: number,
    ry: number,
    rz: number,
    seed: number,
    opts?: { palette?: number[]; count?: number; drape?: number }
  ): void {
    const palette = opts?.palette ?? [0x2d5b32, 0x3f7038, 0x52823e, 0x264c2b, 0x628c44];
    const count = opts?.count ?? 4, first = this.matte.idx.length;
    for (let i = 0; i < count; i++) {
      const s = seed * 31 + i * 17;
      const ox = (hash01(s + 1) * 2 - 1) * rx * 0.55;
      const oy = hash01(s + 2) * ry * 0.45;
      const oz = (hash01(s + 3) * 2 - 1) * rz * 0.55;
      const r = Math.max(0.18, (0.45 + hash01(s + 4) * 0.45) * Math.min(rx, rz));
      const h = Math.max(0.18, (0.55 + hash01(s + 5) * 0.45) * ry);
      const col = palette[Math.floor(hash01(s + 6) * palette.length) % palette.length];
      const botCol = palette[0];
      // Crisp faceted pentagonal botanical tuft (15 tris instead of 36)
      this.lathe(
        cx + ox,
        y0 + oy,
        cz + oz,
        [
          [r * 0.58, 0],
          [r, h * 0.45],
          [0, h],
        ],
        5,
        col,
        {
          botColor: botCol,
          flat: true,
          rotY: hash01(s + 7) * Math.PI,
          noGroundAO: true,
          rxScale: rx / Math.max(0.01, Math.min(rx, rz)),
          rzScale: rz / Math.max(0.01, Math.min(rx, rz)),
        }
      );
    }
    // Optional hanging vine / terrace cascade
    const drape = opts?.drape ?? 0, hang = this.matte.idx.length;
    if (drape > 0.1) {
      const strands = Math.max(2, Math.min(3, Math.round(rx * 1.4)));
      for (let i = 0; i < strands; i++) {
        const s = seed * 53 + i * 19;
        const ux = -rx * 0.72 + (rx * 1.44) * (i / Math.max(1, strands - 1));
        const len = drape * (0.55 + hash01(s + 1) * 0.45);
        const w = Math.max(0.16, rx * 0.26);
        const col = palette[Math.floor(hash01(s + 2) * palette.length) % palette.length];
        this.box(cx + ux, y0 - len, cz + rz * 0.55, w, len + 0.12, Math.max(0.12, rz * 0.25), col, {
          botColor: 0x204224,
          taperX: 1.35,
          noGroundAO: true,
        });
      }
    }
    this.green.push([first, hang, this.matte.idx.length]);
  }

  /**
   * Peruvian national flag (crimson - white - crimson) on a slender pole with gold orb finial.
   */
  flag(cx: number, y0: number, cz: number, poleH: number, dirX = 1): void {
    const r = Math.max(0.085, poleH * 0.025);
    this.cylinder(cx, y0 - 0.15, cz, r * 2.2, r * 1.4, 0.35, 6, 0x8f969c, { bucket: 'gloss', noGroundAO: true });
    this.cylinder(cx, y0, cz, r * 1.25, r * 0.85, poleH, 6, 0xd8dce0, { bucket: 'gloss', noGroundAO: true });
    this.dome(cx, y0 + poleH - r, cz, r * 2.0, r * 2.5, 6, 3, 0xd9ad42, { bucket: 'gloss', noGroundAO: true });
    const fw = Math.min(poleH * 0.62, 3.0);
    const fh = fw * 0.6;
    const fy = y0 + poleH - fh - r * 2.6;
    const stripe = fw / 3;
    const cols = [0xbe1e2a, 0xf4f1eb, 0xbe1e2a];
    for (let i = 0; i < 3; i++) {
      const wave = i === 1 ? 0.08 : 0;
      const sx = cx + dirX * (r + stripe * (i + 0.5));
      this.box(sx, fy + (i === 2 ? -0.05 : 0), cz + wave, stripe + 0.015, fh, 0.08, cols[i], {
        noGroundAO: true,
      });
    }
  }

  /**
   * Simple gilded cross finial (for cathedrals & towers).
   */
  cross(cx: number, y0: number, cz: number, h: number, color = 0xdcb24c): void {
    const t = Math.max(0.07, h * 0.11);
    this.box(cx, y0, cz, t, h, t, color, { bucket: 'gloss', noGroundAO: true });
    this.box(cx, y0 + h * 0.58, cz, h * 0.62, t * 0.95, t * 0.95, color, { bucket: 'gloss', noGroundAO: true });
  }

  /**
   * Build the final THREE.Group with strict footprint fit (`[-width/2, +width/2]`, `[-depth/2, +depth/2]`)
   * and exact ground alignment (`minY = 0`), merging into at most 3 drawcalls.
   */
  finalize(name: string, width: number, depth: number): THREE.Group {
    const buckets: Array<{ key: Bucket; data: MeshBucket }> = [
      { key: 'matte', data: this.matte },
      { key: 'gloss', data: this.gloss },
      { key: 'glow', data: this.glow },
    ];

    // Measure current bounds across all buckets to ensure exact ground zero and zero overflow
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    let minZ = Infinity, maxZ = -Infinity;
    for (const { data } of buckets) {
      const p = data.pos;
      for (let i = 0; i < p.length; i += 3) {
        if (p[i] < minX) minX = p[i];
        if (p[i] > maxX) maxX = p[i];
        if (p[i + 1] < minY) minY = p[i + 1];
        if (p[i + 1] > maxY) maxY = p[i + 1];
        if (p[i + 2] < minZ) minZ = p[i + 2];
        if (p[i + 2] > maxZ) maxZ = p[i + 2];
      }
    }

    if (Number.isFinite(minX) && maxX > minX && maxZ > minZ) {
      const halfW = width * 0.5;
      const halfD = depth * 0.5;
      const curW = maxX - minX;
      const curD = maxZ - minZ;
      const cx = (minX + maxX) * 0.5;
      const cz = (minZ + maxZ) * 0.5;
      // Scale X/Z only if needed to fit strictly within [-halfW, halfW] x [-halfD, halfD]
      // or close tiny sub-percent gaps so the footprint fits cleanly.
      const sx = curW > width || curW < width * 0.985 ? width / curW : 1;
      const sz = curD > depth || curD < depth * 0.985 ? depth / curD : 1;
      const shiftY = -minY;
      const needAdjust =
        Math.abs(cx) > 1e-4 ||
        Math.abs(cz) > 1e-4 ||
        Math.abs(shiftY) > 1e-4 ||
        sx !== 1 ||
        sz !== 1;

      if (needAdjust) {
        for (const { data } of buckets) {
          const p = data.pos;
          const n = data.nrm;
          for (let i = 0; i < p.length; i += 3) {
            p[i] = Math.max(-halfW, Math.min(halfW, (p[i] - cx) * sx));
            p[i + 1] = Math.max(0, p[i + 1] + shiftY);
            p[i + 2] = Math.max(-halfD, Math.min(halfD, (p[i + 2] - cz) * sz));
            if (sx !== 1 || sz !== 1) {
              const nx = n[i] / sx, ny = n[i + 1], nz = n[i + 2] / sz;
              const nl = Math.hypot(nx, ny, nz) || 1;
              n[i] = nx / nl;
              n[i + 1] = ny / nl;
              n[i + 2] = nz / nl;
            }
          }
        }
      }
    }

    const group = new THREE.Group();
    group.name = name;
    if (this.green.length) group.userData.green = this.green;

    const matteGeo = this.matte.buildGeometry();
    if (matteGeo) {
      const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
      const mesh = new THREE.Mesh(matteGeo, mat);
      mesh.name = `${name}-matte`;
      group.add(mesh);
    }

    const glossGeo = this.gloss.buildGeometry();
    if (glossGeo) {
      const mat = new THREE.MeshPhongMaterial({
        vertexColors: true,
        shininess: 68,
        specular: new THREE.Color(0x6c7c88),
      });
      const mesh = new THREE.Mesh(glossGeo, mat);
      mesh.name = `${name}-gloss`;
      group.add(mesh);
    }

    const glowGeo = this.glow.buildGeometry();
    if (glowGeo) {
      const mat = new THREE.MeshLambertMaterial({
        vertexColors: true,
        emissive: new THREE.Color(0x52391c),
        emissiveIntensity: 0.65,
      });
      const mesh = new THREE.Mesh(glowGeo, mat);
      mesh.name = `${name}-glow`;
      group.add(mesh);
    }

    return group;
  }
}
