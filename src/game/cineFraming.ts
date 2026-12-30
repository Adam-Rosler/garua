// Dialogue framing in screen space. All field angles in the screenplay are
// vertical, in degrees. A 2.35:1 matte can cover 12.6% at either edge.
import type { Entity, V3Like } from '../core/types';
import { clamp } from '../core/math';

export const rad = Math.PI / 180;
export const isPerson = (a: Entity | null | undefined) => a?.kind === 'ped' || a?.kind === 'player';
export const distance = (p: V3Like, q: V3Like) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
export type Axis = { x: number; z: number; nx: number; nz: number };
export type Composition = {
  // The half-plane containing all reverse angles in a conversation.
  axis?: Axis;
  // A signed fraction of the full screen width, measured from centre.
  offset?: number;
  height: number;
  // Keep the full cast in frame as they come to a stop.
  ensemble?: boolean;
};

export function eye(e: Entity, out: number[] = [0, 0, 0]) {
  // Before the mesh is resident there is no skinned pose to sample.
  // Looking up a bone then can cache a bind pose at the spawn position.
  if (isPerson(e) && e.inst !== -1 && typeof e.bonePos === 'function') {
    try {
      e.bonePos('head', out);
      // A move to a mark can precede the next skeleton evaluation. A
      // standing person's head is never metres away from their capsule.
      const reach = e.seat ? 1.25 : .8;
      if (Math.abs(out[1] - e.pos[1]) < 2.5 && Math.hypot(out[0] - e.pos[0], out[2] - e.pos[2]) < reach) {
        out[1] += .06;
        return out;
      }
    } catch { /* The rig may be loading or swapping leads. */ }
  }
  out[0] = e.pos[0];
  out[1] = e.pos[1] + (e.kind === 'vehicle' ? Math.min(1.1, (e.height ?? 1.5) * .7) : (e.height ?? 1.7) * .92);
  out[2] = e.pos[2];
  return out;
}

export function axisOf(a: Entity, b: Entity | undefined, side: number): Axis {
  const p = a.pos, q = b?.pos ?? p;
  let x = q[0] - p[0], z = q[2] - p[2];
  if (Math.hypot(x, z) < .05) { x = Math.sin(a.yaw ?? 0); z = Math.cos(a.yaw ?? 0); }
  const k = side / Math.hypot(x, z);
  return { x: (p[0] + q[0]) * .5, z: (p[2] + q[2]) * .5, nx: -z * k, nz: x * k };
}

export function sideOf(p: V3Like, a: Axis) {
  return (p[0] - a.x) * a.nx + (p[2] - a.z) * a.nz;
}

/** A shorter arm needs a wider lens to preserve framing. A linear multiplier
 * over-compensates on wide lenses and crops faces in very small spaces. */
export function widen(fov: number, ratio: number) {
  return 2 * Math.atan(Math.tan(fov * rad * .5) * ratio) / rad;
}

/** Place the eyes against the actual projection after collision correction.
 * The subject is on the near third, with space to look toward the listener.
 * A manual cutaway keeps its authored aim. */
export function compose(
  p: number[], l: number[], fov: number, aspect: number,
  faces: number[][], framing?: Composition,
) {
  if (!faces.length) return fov;
  const dx = l[0] - p[0], dy = l[1] - p[1], dz = l[2] - p[2];
  const d = Math.hypot(dx, dy, dz), r = Math.hypot(dx, dz);
  if (d < .1 || r < .01) return fov;
  let yaw = Math.atan2(dx, dz), pitch = Math.atan2(dy, r), tan = Math.tan(fov * rad * .5);
  const group = framing?.ensemble, height = framing?.height ?? .40;
  if (framing) {
    // Project each face onto the lens axis. Take the angular midpoint, not
    // the world-space midpoint, so the nearer actor cannot crowd the edge.
    let lo = Infinity, hi = -Infinity, top = -Infinity, bottom = Infinity, closest = Infinity;
    for (const h of faces) {
      const x = h[0] - p[0], z = h[2] - p[2], y = h[1] - p[1];
      const depth = (x * dx + z * dz) / r;
      if (depth < .1) continue;
      const a = Math.atan2(z * dx - x * dz, depth * r);
      const elevation = Math.atan2(y, depth);
      lo = Math.min(lo, a); hi = Math.max(hi, a);
      top = Math.max(top, elevation); bottom = Math.min(bottom, elevation);
      closest = Math.min(closest, depth);
    }
    if (closest < Infinity) {
      if (group) {
        yaw -= (lo + hi) * .5;
        tan = Math.max(tan, (Math.tan((hi - lo) * .5) + .16 / closest) / (.83 * aspect));
        tan = Math.max(tan, (Math.tan((top - bottom) * .5) + .19 / closest) / .49);
      } else {
        // Leave room for hair above the top matte even at the end of a push.
        tan = Math.max(tan, .375 / closest);
        const off = (framing.offset ?? 0) * Math.min(aspect, 2.05);
        yaw += Math.atan(2 * tan * off);
      }
      pitch = (top + bottom) * .5 - Math.atan((1 - 2 * height) * tan);
    }
  }
  // Check the actual camera heading after the horizontal adjustment. The
  // closest head can now be higher in the frame, particularly on stairs.
  // Keep the authored pitch unless a head would touch the matte.
  const co = Math.cos(yaw), si = Math.sin(yaw);
  let high = -Infinity, low = Infinity;
  for (const [x, y, z] of faces) {
    const depth = (x - p[0]) * si + (z - p[2]) * co;
    if (depth <= .1) continue;
    high = Math.max(high, Math.atan2(y + .20 - p[1], depth));
    low = Math.min(low, Math.atan2(y - .21 - p[1], depth));
  }
  if (high > low) {
    tan = Math.max(tan, Math.tan((high - low) * .5) / .62);
    pitch = clamp(pitch, high - Math.atan(.665 * tan), low + Math.atan(.635 * tan));
  }
  const cp = Math.cos(pitch);
  l[0] = p[0] + Math.sin(yaw) * cp * d;
  l[1] = p[1] + Math.sin(pitch) * d;
  l[2] = p[2] + Math.cos(yaw) * cp * d;
  return Math.min(78, Math.atan(tan) * 2 / rad);
}
