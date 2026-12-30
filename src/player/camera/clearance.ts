import type { Ctx, V3Like } from '../../core/types';
import { pip } from '../../world/buildings/poly';

/** The city mesh can reach the screen before a shop's walls have physics.
 * If a camera arm ends inside that mesh, stop it on the subject's side.
 * Real indoor shots, rooftops, courtyards and basements keep their framing. */
export function exteriorLimit(ctx: Ctx, start: V3Like, end: V3Like): number {
  const b = ctx.buildings?.at?.(end[0], end[2]);
  if (!b?.poly?.length || !Number.isFinite(b.y)) return 1;
  const floor = b.y - 1, roof = b.y + (b.h ?? 6);
  if (end[1] < floor || end[1] > roof) return 1;
  const rings = [b.poly, ...(b.holes ?? [])];
  if (start[1] >= floor && start[1] <= roof && pip(start[0], start[2], rings)) return 1;
  const x = end[0] - start[0], y = end[1] - start[1], z = end[2] - start[2];
  let lo = 0, hi = 1;
  for (let i = 0; i < 10; i++) {
    const k = (lo + hi) * .5, h = start[1] + k * y;
    if (h >= floor && h <= roof && pip(start[0] + k * x, start[2] + k * z, rings)) hi = k;
    else lo = k;
  }
  return Math.max(0, lo - .22 / Math.max(.01, Math.hypot(x, y, z)));
}

/** Large ficus roots and branches extend past the cylinder used by physics. */
export function inTrunk(t: any, p: V3Like, pad: number): boolean {
  if (!t.tree || t.state === 'down' || t.state === 'gone') return false;
  const h = p[1] - t.pos[1], r = t.tree.trunkRadius * (t.model === 'ficus' ? 2.1 : 1.15);
  return h >= -.45 && h <= t.tree.height && Math.hypot(p[0] - t.pos[0], p[2] - t.pos[2]) < pad + r;
}

/** Leaf cards have no physical collider. The tree manifest gives the
 * crown of each model variant as an ellipsoid in local coordinates. */
export function inCanopy(t: any, p: V3Like, pad = .08): boolean {
  if (!t.tree || t.state === 'down' || t.state === 'gone') return false;
  const crown = t.def?.variants?.[t.variant]?.canopy;
  if (!crown?.ellipsoid || !crown.c) return false;
  const [cx, cy, cz] = crown.c, [rx, ry, rz] = crown.ellipsoid, k = t.scale ?? 1;
  const co = Math.cos(t.yaw ?? 0), si = Math.sin(t.yaw ?? 0), x = p[0] - t.pos[0], z = p[2] - t.pos[2];
  const u = (x * co - z * si - cx * k) / (rx * k + pad);
  const v = (p[1] - t.pos[1] - cy * k) / (ry * k + pad);
  const w = (x * si + z * co - cz * k) / (rz * k + pad);
  return u * u + v * v + w * w <= 1;
}
