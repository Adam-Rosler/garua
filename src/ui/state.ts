/** Everything the HUD shows, read once per frame from whatever services exist. The rest of the UI never touches other systems' internals. */
import type { Ctx, Entity, Vehicle } from '../core/types';
import { clamp } from '../core/math';
const pct = (v: any, d = 1) => v == null || !isFinite(v) ? d : clamp(v > 1.001 ? v / 100 : v, 0, 1);
export interface Wanted { level: number; heat: number; state: 'clear' | 'called' | 'pursuit' | 'search' | 'arrest'; seen: boolean; pos: number[] | null; r: number; left: number; arrest: number; units: any[]; witness: any[]; crimes: any[] }
export interface HudState {
  ready: boolean; p: number[]; yaw: number; cam: number; fwdY: number; who: 'maca' | 'teo'; mode: string; inside: string | null; room: any; hp: number; armor: number; stamina: number; energy: number; breath: number; alive: boolean; aiming: number; speed: number;
  arms: any; wanted: Wanted; veh: Vehicle | null; seat: number; air: any; money: number; tod: number; weather: string; temp: number; street: string; zone: string; time: number; started: boolean; cutscene: boolean;
}
export const emptyState = (): HudState => ({ ready: false, p: [0, 0, 0], yaw: 0, cam: 0, fwdY: 0, who: 'maca', mode: 'foot', inside: null, room: null, hp: 1, armor: 0, stamina: 1, energy: 0, breath: 1, alive: true, aiming: 0, speed: 0, arms: null, wanted: { level: 0, heat: 0, state: 'clear', seen: false, pos: null, r: 0, left: 0, arrest: 0, units: [], witness: [], crimes: [] }, veh: null, seat: 0, air: null, money: 0, tod: 12, weather: 'clear', temp: 19, street: '', zone: '', time: 0, started: false, cutscene: false });
/** 19.4 °C mean, sea breeze by day, colder under the grey sky; used when env offers no temperature */
const guessTemp = (tod: number, weather: string, day: number) => { const season = Math.cos((day - 45) / 365 * Math.PI * 2) * 3.6; const daily = Math.cos((tod - 14.5) / 24 * Math.PI * 2) * 2.4; const w = weather === 'garua' ? -2 : weather === 'overcast' || weather === 'fog' ? -1.2 : weather === 'clear' ? 1.2 : 0; return 19.6 + season + daily + w; };
let slow = 0;
export function poll(c: Ctx, s: HudState, dt: number) {
  const pl = c.player, v = c.view, e: any = c.env; const cam = Math.atan2(v.fwd[0], v.fwd[2]); s.cam = cam; s.fwdY = v.fwd[1]; s.time += dt;
  s.ready = !!pl?.ent; if (pl?.ent) { const q = pl.pos ?? pl.ent.pos; s.p[0] = q[0]; s.p[1] = q[1]; s.p[2] = q[2]; s.yaw = pl.yaw ?? (pl.ent as any).yaw ?? cam; s.who = pl.who ?? 'maca'; s.mode = pl.mode ?? 'foot'; s.inside = pl.inside ?? null; s.hp = pct(pl.ent.hp); s.armor = pct(pl.ent.armor, 0); s.stamina = pct(pl.stamina); s.energy = (pl as any).energy ?? 0; s.breath = pct((pl as any).breath); s.alive = pl.mode !== 'dead' && pl.ent.alive !== false; s.speed = (pl as any).speed ?? 0; s.veh = pl.mode === 'vehicle' ? pl.vehicle : null; s.air = pl.mode === 'glide' ? (pl as any).glider ?? null : null; s.cutscene = pl.mode === 'cutscene'; const seats = s.veh?.seats; s.seat = seats ? Math.max(0, seats.indexOf(pl.ent as any)) : 0; }
  else { s.p[0] = v.pos[0]; s.p[1] = v.pos[1]; s.p[2] = v.pos[2]; s.yaw = cam; }
  const h = (c.combat as any)?.hud; s.arms = h ?? null; s.aiming = h?.aim ?? ((pl as any)?.aiming ? 1 : 0);
  const po: any = c.police, w = s.wanted, ph = po?.hud; w.level = ph?.level ?? po?.level ?? 0; w.heat = clamp(ph?.heat ?? 0, 0, 1); w.state = ph?.state ?? po?.state ?? (w.level > 0 ? 'pursuit' : 'clear'); w.seen = ph?.seen ?? w.state === 'pursuit'; w.pos = ph?.searchPos ?? null; w.r = ph?.searchR ?? 0; w.left = ph?.timeLeft ?? 0; w.arrest = ph?.arrest ?? 0; w.units = ph?.units ?? []; w.witness = ph?.witness ?? []; w.crimes = ph?.crimes ?? [];
  s.money = c.game?.money ?? 0; s.started = c.game?.started ?? false; s.tod = e.tod ?? 12; s.weather = e.weather ?? 'clear'; s.temp = e.temperature ?? e.temp ?? guessTemp(s.tod, s.weather, e.day ?? 28);
  if ((slow -= dt) <= 0) { slow = .3; s.street = c.world?.streets?.nameAt(s.p[0], s.p[2]) ?? ''; s.zone = c.world?.zoneAt?.(s.p[0], s.p[2], true) ?? ''; s.room = null; try { s.room = c.interiors?.at?.(s.p) ?? null; } catch { } if (s.room) s.inside = s.room.bldg; }
}
/** world point → screen (css px); z < 0 = behind the camera */
export function project(c: Ctx, p: ArrayLike<number>, out: number[]): boolean {
  const v = c.view, f = v.fwd, up = v.up ?? [0, 1, 0]; const fl = Math.hypot(f[0], f[1], f[2]) || 1, fx = f[0] / fl, fy = f[1] / fl, fz = f[2] / fl; let rx = fy * up[2] - fz * up[1], ry = fz * up[0] - fx * up[2], rz = fx * up[1] - fy * up[0]; const rl = Math.hypot(rx, ry, rz) || 1; rx /= rl; ry /= rl; rz /= rl; const ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;
  const dx = p[0] - v.pos[0], dy = p[1] - v.pos[1], dz = p[2] - v.pos[2]; const z = dx * fx + dy * fy + dz * fz, x = dx * rx + dy * ry + dz * rz, y = dx * ux + dy * uy + dz * uz; const k = innerHeight / 2 / Math.tan(v.fov / 2); const zz = Math.max(Math.abs(z), .05); out[0] = innerWidth / 2 + x / zz * k * (z < 0 ? 1 : 1); out[1] = innerHeight / 2 - y / zz * k; out[2] = z; return z > .05;
}
export const posOf = (p: any): ArrayLike<number> => typeof p === 'function' ? p() : p;
export const entName = (e: Entity | null | undefined) => e?.name ?? '';
