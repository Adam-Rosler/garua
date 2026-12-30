// What the wheels stand on: closest hit of the physics world, water level for amphibious wheels, streamed terrain as a safety net.
import type { Ctx } from '../core/types';
import { LAYER, GROUND_PS, PS } from '../core/types';
import type { Phys } from '../phys/service';
import type { Ground } from './dyn';
const MASK = LAYER.world | LAYER.dynamic | LAYER.vehicle | LAYER.ragdoll;
export class PhysGround implements Ground {
  nx = 0; ny = 1; nz = 0; surf = 1; body = 0; vx = 0; vy = 0; vz = 0; grip = 1; bump = 1; /** body of the vehicle itself */ self = 0; /** collision under the vehicle is not resident: use the height function */ soft = false; /** pothole hit for the last raycast and deepest hit across the current vehicle step */ pitId = -1; pitDepth = 0; hitPitId = -1; hitPitDepth = 0; hitPitPos = [0, 0, 0]; private pitDhx = 0; private pitDhz = 0; private o = 0; private flat = false; casts = 0; private v = [0, 0, 0]; private q = [0, 0, 0];
  constructor(private ctx: Ctx, public P: Phys) { }
  beginVehicle() { this.hitPitId = -1; this.hitPitDepth = 0; }
  private applyPit(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, t: number, max: number, isWorld: boolean): number {
    if (!isWorld || dy >= -.25 || (this.surf !== PS.asphalt && this.surf !== PS.concrete)) return t;
    const pits = (this.ctx.world as any)?.potholes;
    if (!pits?.active) return t;
    const hx = ox + dx * t, hy = oy + dy * t, hz = oz + dz * t;
    const hit = pits.sample(hx, hy, hz);
    if (!hit || hit.depth <= 0) return t;
    const dep = hit.depth, lowered = t + dep / -dy;
    if (lowered > max) return -1;
    this.pitId = hit.pit.id; this.pitDepth = dep; this.pitDhx = hit.dhx; this.pitDhz = hit.dhz;
    this.grip *= .84; this.bump = 2.6;
    if (dep > this.hitPitDepth) { this.hitPitDepth = dep; this.hitPitId = hit.pit.id; this.hitPitPos[0] = hx; this.hitPitPos[1] = hy - dep; this.hitPitPos[2] = hz; }
    return lowered;
  }
  cast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): number {
    const P = this.P, U = P.U, F = P.F, io = P.io; this.casts++; this.pitId = -1; this.pitDepth = 0; this.pitDhx = 0; this.pitDhz = 0; this.bump = 1; U[io] = this.self; let n = P.n.ray(ox, oy, oz, dx * max, dy * max, dz * max, MASK, this.self ? 1 : 0); const o = this.o = io + 1024; this.flat = false;
    // a ray that starts inside a solid thing sees through it (a box between the wheels is not a floor)
    if (n && F[o + 1] < 1e-4) { U[io] = this.self; U[io + 1] = U[o]; n = P.n.ray(ox, oy, oz, dx * max, dy * max, dz * max, MASK, 2); if (n && F[o + 1] < 1e-4) n = 0; }
    if (n) { this.body = U[o]; this.surf = U[o + 5]; this.grip = 1; if (!(this.ctx.world as any)?.potholes?.active) return F[o + 1] * max; const isWorld = !this.body || P.layerOf(this.body) === LAYER.world; return this.applyPit(ox, oy, oz, dx, dy, dz, F[o + 1] * max, max, isWorld); }
    if (this.soft && this.ctx.world) { const y = this.ctx.world.groundY(ox, oz), t = (oy - y) / Math.max(.2, -dy); if (t >= -1.5 && t <= max) { this.flat = true; this.body = 0; this.surf = GROUND_PS[this.ctx.world.surface(ox, oz)] ?? PS.asphalt; this.grip = 1; return this.applyPit(ox, oy, oz, dx, dy, dz, Math.max(0, t), max, true); } }
    return -1; }
  normal() {
    this.vx = this.vy = this.vz = 0;
    if (this.flat) { this.nx = 0; this.ny = 1; this.nz = 0; }
    else {
      const F = this.P.F, o = this.o; this.nx = F[o + 2]; this.ny = F[o + 3]; this.nz = F[o + 4];
      const id = this.body; if (id && this.P.layerOf(id) !== LAYER.world) { const q = this.q; q[0] = F[o + 8]; q[1] = F[o + 9]; q[2] = F[o + 10]; this.P.velAt(id, q, this.v); this.vx = this.v[0]; this.vy = this.v[1]; this.vz = this.v[2]; }
    }
    if (this.pitId >= 0) {
      const nx = this.nx - this.ny * this.pitDhx, ny = this.ny, nz = this.nz - this.ny * this.pitDhz;
      const inv = 1 / (Math.hypot(nx, ny, nz) || 1);
      this.nx = nx * inv; this.ny = ny * inv; this.nz = nz * inv;
    }
  }
}
