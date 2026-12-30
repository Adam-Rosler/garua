import type { Actor } from './types';
import type { PaneInfo } from '../vehicles/mesh';
import type { Veh } from '../vehicles/vehicle';

/** Window crossed on the way out, -1 for bodywork, null for an open seat. */
export function driveByPane(seat: Actor['seat'], point: number[]): number | null {
  if (!seat) return null;
  const v = seat.v as unknown as Veh;
  if (v.type !== 'car' && v.type !== 'truck' && v.type !== 'bus') return null;
  const panes: PaneInfo[] | undefined = v.model?.mesh?.data.panes, hip = v.spec?.seats[seat.i]?.pos;
  if (!panes?.length || !hip) return null;
  // Test from the shoulder. A muzzle attached to an extended arm can already be outside.
  const p = v.toLocal([0, 0, 0], point);
  const x = hip[0], y = hip[1] + .5, z = hip[2];
  const dx = p[0] - x, dy = p[1] - y, dz = p[2] - z;
  let nearest = 1, pane = -1;
  for (let i = 0; i < panes.length; i++) {
    const { c, n, u, w, h } = panes[i];
    const den = n[0] * dx + n[1] * dy + n[2] * dz;
    if (Math.abs(den) < 1e-5) continue;
    const t = ((c[0] - x) * n[0] + (c[1] - y) * n[1] + (c[2] - z) * n[2]) / den;
    if (t <= 0 || t >= nearest) continue;
    const a = x + t * dx - c[0], b = y + t * dy - c[1], k = z + t * dz - c[2];
    if (Math.abs(a * u[0] + b * u[1] + k * u[2]) > w / 2 + .035) continue;
    const height = a * (n[1] * u[2] - n[2] * u[1]) + b * (n[2] * u[0] - n[0] * u[2]) + k * (n[0] * u[1] - n[1] * u[0]);
    if (Math.abs(height) > h / 2 + .035) continue;
    nearest = t; pane = i;
  }
  return pane;
}
