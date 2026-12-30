// Where the leads wake up. Real spots of the district (street side of health posts and police stations), neutral names only.
export interface Place { x: number; z: number; yaw: number; kind: 'clinic' | 'police' }
const CLINIC = [66, -901, -449, -925, 1218, 736, -631, 469, 521, -869, -132, -1966, 168, -1299, 734, -337, -859, -282, 2327, -1679, 1944, -1701, 3277, -1027, 1668, 630, 330, 1441, 987, -238, -1124, -1343, -2290, -1364];
const POLICE = [82, -740, 712, -312, 1952, -732, 3239, -1781, 2822, 2630, -3097, -1848, -11, -376, 545, -186, 2722, 788, 2557, 1758, -2262, -1460, 430, -1249, 660, -1577, 2363, -843, 1379, -590, 1084, -1372];
function near(l: number[], p: ArrayLike<number>, kind: Place['kind']): Place { let b = 0, bd = 1e18; for (let i = 0; i < l.length; i += 2) { const d = (l[i] - p[0]) ** 2 + (l[i + 1] - p[2]) ** 2 + (Math.hypot(l[i] - p[0], l[i + 1] - p[2]) < 40 ? 1e4 : 0); if (d < bd) { bd = d; b = i; } } return { x: l[b], z: l[b + 1], yaw: Math.atan2(p[0] - l[b], p[2] - l[b + 1]), kind }; }
export const clinicNear = (p: ArrayLike<number>) => near(CLINIC, p, 'clinic'), policeNear = (p: ArrayLike<number>) => near(POLICE, p, 'police');
/** the post or station within 90 m */
export function wardNear(p: ArrayLike<number>): { x: number; z: number } | null {
  let best: { x: number; z: number } | null = null, d = 90;
  for (const l of [CLINIC, POLICE]) for (let i = 0; i < l.length; i += 2) { const q = Math.hypot(l[i] - p[0], l[i + 1] - p[2]); if (q < d) { d = q; best = { x: l[i], z: l[i + 1] }; } }
  return best;
}
/** paraglider lawn on the malecón: launches face the sea */
export const PARAPUERTO = { x: -925, z: 500, yaw: -.913268, r: 26 };
