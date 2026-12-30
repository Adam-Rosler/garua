// One camera position with angles. pitch + = up. Every camera kind fills one of these, the rig blends and shakes them.
import { clamp, sat, wrapAngle } from '../../core/math';
export interface Pose { p: number[]; yaw: number; pitch: number; roll: number; fov: number; near: number }
export const pose = (): Pose => ({ p: [0, 0, 0], yaw: 0, pitch: 0, roll: 0, fov: .75, near: .08 });
export const copyPose = (o: Pose, a: Pose) => { o.p[0] = a.p[0]; o.p[1] = a.p[1]; o.p[2] = a.p[2]; o.yaw = a.yaw; o.pitch = a.pitch; o.roll = a.roll; o.fov = a.fov; o.near = a.near; return o; };
export const dirOf = (yaw: number, pitch: number, o: number[]) => { const c = Math.cos(pitch); o[0] = Math.sin(yaw) * c; o[1] = Math.sin(pitch); o[2] = Math.cos(yaw) * c; return o; };
/** aim a pose at a point */
export const aimAt = (o: Pose, t: ArrayLike<number>) => { const x = t[0] - o.p[0], y = t[1] - o.p[1], z = t[2] - o.p[2]; o.yaw = Math.atan2(x, z); o.pitch = Math.atan2(y, Math.hypot(x, z)); return o; };
/** blend; far apart angles take the short way */
export function mixPose(o: Pose, a: Pose, b: Pose, k: number) { k = sat(k); for (let i = 0; i < 3; i++) o.p[i] = a.p[i] + (b.p[i] - a.p[i]) * k; o.yaw = wrapAngle(a.yaw + wrapAngle(b.yaw - a.yaw) * k); o.pitch = a.pitch + (b.pitch - a.pitch) * k; o.roll = a.roll + wrapAngle(b.roll - a.roll) * k; o.fov = a.fov + (b.fov - a.fov) * k; o.near = Math.min(a.near, b.near) + (b.near - Math.min(a.near, b.near)) * (k >= 1 ? 1 : 0); return o; }
export const clampPitch = (p: number) => clamp(p, -1.32, 1.22);
