// Stream and check the destination while the map covers the old position.
// Nothing changes in the simulation until the chosen landing spot is solid.
import { vehicleWillOverlap } from './vehicleSpace';
import { LAYER, type Vehicle } from '../core/types';
import { tidxAt } from '../world/stream/grid';
import type { Game } from './game';
import type { L, P3 } from './types';
import { T, ahead, floorAt, seaY } from './util';

type Spot = { p: P3; yaw: number };
const inCity = (x: number, z: number) => Number.isFinite(x) && Number.isFinite(z) && tidxAt(x, z) >= 0;
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const order = ['main', 'shop', 'gate', 'back', 'garage'];
const rank = (k: string) => { const i = order.indexOf(k); return i < 0 ? order.length : i; };

/** Solid parts that begin below 2.2 m, each as middle x, z and half width x, z. Null: a shape this cannot read. */
function lowParts(c: any): number[][] | null {
  const out: number[][] = [];
  for (const p of c.type === 'compound' ? c.parts ?? [] : [c]) {
    if (p.type === 'cyl' && p.axis === 'y') { if (p.c[1] - p.hh < 2.2) out.push([p.c[0], p.c[2], p.r, p.r]); }
    else if (p.type === 'box' && p.h) { if (p.c[1] - p.h[1] < 2.2) out.push([p.c[0], p.c[2], p.h[0], p.h[2]]); }
    else return null;
  }
  return out.length ? out : null;
}

export class Travel {
  private active: AbortController | null = null;
  private committed = false;
  error: L | null = null;
  constructor(private g: Game) {}
  get busy() { return !!this.active; }

  blocked(): L | null {
    const g = this.g, P: any = g.ctx.player;
    if (g.online?.racing) return T('Termina el reto en línea para viajar', 'Finish your online challenge to fast travel');
    if (this.busy) return T('Ya estás viajando', 'Already on the way');
    if (!P?.ent || !g.started || g.isLoading) return T('Espera a que cargue la ciudad', 'Wait until the city has loaded');
    if (P.vitals?.dead || P.vitals?.busted || g.downReason) return T('Ahora no', 'Not right now');
    if (g.cine.active || g.hud.black || g.holds.size || P.leads?.switching || P.control === false || P.locks?.size)
      return T('Espera a que termine la escena', 'Wait until the scene is over');
    if (P.ride && P.state === P.ride && P.ride.phase !== 'drive')
      return T('Termina de subir o bajar del vehículo', 'Finish getting in or out first');
    return null;
  }

  /** Cancel before placement. After placement, dismiss just the texture wait. */
  cancel() {
    const move = this.active;
    if (!move) return;
    move.abort();
    this.finish(move);
  }

  private finish(move: AbortController) {
    if (move !== this.active) return;
    this.active = null;
    this.g.holds.delete('travel');
  }

  async to(x: number, z: number): Promise<boolean> {
    const g = this.g, c = g.ctx, P: any = c.player, w = c.world, B: any = c.buildings;
    if (this.blocked()) return false;
    this.error = null;
    if (!inCity(x, z) || !w) {
      this.error = T('Ese punto queda fuera del mapa', 'That point is outside the map');
      return false;
    }
    const move = this.active = new AbortController();
    this.committed = false;
    const signal = move.signal, lead = P.ent, v: Vehicle | null = P.vehicle && P.ride?.seat === 0 ? P.vehicle : null;
    const before = P.vehicle;
    const current = () => this.active === move && !signal.aborted && g.started && !g.isLoading &&
      P.ent === lead && !g.downReason && !P.vitals?.dead && !P.vitals?.busted && !g.cine.active;
    const canPlace = () => current() && P.vehicle === before && (!v || !v.removed);
    g.holds.add('travel');
    let timer: ReturnType<typeof setTimeout> | undefined;
    const aborted = new Promise<false>(resolve => signal.addEventListener('abort', () => resolve(false), { once: true }));
    timer = setTimeout(() => {
      if (this.active !== move || this.committed) return;
      this.error = T('La zona aún no ha cargado. Inténtalo de nuevo.', 'The area is still loading. Try again.');
      move.abort();
    }, 24000);
    // A fast terrain load may finish several frames before the buildings.
    // Keep both requests alive until the player has become the new focus.
    const releases: (() => void)[] = [];
    const load = async (p: P3, r: number) => {
      if (!canPlace() || !p.every(Number.isFinite) || !inCity(p[0], p[2])) return false;
      if (w.retain) releases.push(w.retain(p));
      if (B?.retain) releases.push(B.retain(p));
      await Promise.race([Promise.all([w.whenReady(p, r, 800, signal), B?.whenReady?.(p, r, signal)]), aborted]);
      return canPlace() && w.ready(p, Math.min(18, r)) && (B?.ready?.(p, Math.min(15, r)) ?? true);
    };
    try {
      const at: P3 = [x, w.groundY(x, z), z];
      const sea = seaY(c, x, z), water = at[1] < sea - 1.5;
      const road = v && !['boat', 'heli', 'glider'].includes(v.type);
      // Keep the driver in the same vehicle. A passenger leaves the other
      // driver's vehicle where it was, as do pilots landing on foot.
      let spot: Spot | null = null;
      if (v && road) {
        const k = g.kerb([x, NaN, z]);
        if (await load(k.pos, 48)) spot = this.gap(k.pos, k.yaw, v);
        if (!spot && canPlace()) this.error = T('No hay una vía libre aquí. Prueba en otra calle.', 'No clear road here. Try a nearby street.');
      } else {
        if (await load(at, 38)) {
          if (v?.type === 'boat' && water) {
            const p: P3 = [x, sea, z];
            if (this.clearVehicle(p, P.yaw, v, true)) spot = { p, yaw: P.yaw };
          } else {
            const found = await Promise.race([this.spot(x, z), aborted]);
            if (found && canPlace()) {
              const d = Math.hypot(found.p[0] - x, found.p[2] - z);
              if (d < 24 || await load(found.p, 20)) spot = found;
            }
          }
        }
      }
      if (!canPlace()) return false;
      if (!spot) {
        this.error ??= T('No hay espacio libre en ese punto. Prueba al lado.', 'No safe landing here. Try a spot nearby.');
        return false;
      }
      this.committed = true;
      const { p, yaw } = spot;
      if (v && (road || (v.type === 'boat' && water))) this.shift(v, p, yaw);
      else {
        P.ride?.cancel?.();
        P.intent?.cancel?.();
        await P.teleport(p, yaw, { ready: true, air: true, valid: current });
      }
      if (!current()) return false;
      // Whatever turns solid or drives up while the picture opens must not hurt.
      if (P.vitals) P.vitals.invul = Math.max(P.vitals.invul, 3);
      c.camera?.snap?.();
      c.events.emit('teleport', { pos: [...P.pos] });
      c.gfx?.resetHistory?.();
      // Give the new view time to submit its texture requests. Never block
      // the return to play on a background job elsewhere in the city.
      for (let t = 0; t < 20 && current(); t++) {
        await wait(50);
        if (t >= 3 && c.jobs.pending < 3 && ((c.gfx as any).tex?.stats?.().pending ?? 0) < 30) break;
      }
      return current();
    } finally {
      for (const release of releases) release();
      clearTimeout(timer);
      move.abort();
      this.finish(move);
    }
  }

  private shift(v: any, p: P3, yaw: number) {
    const P: any = this.g.ctx.player;
    v.toSim?.();
    v.teleport(p, yaw);
    v.wake?.();
    // Ride.moved resets controls and anchors both interpolation samples to
    // the actual driver seat, including its offset from the car centre.
    P.ride.moved();
    P.cam.yaw = yaw;
    P.cam.pitch = -.08;
    P.cam.snap();
  }

  private clearVehicle(p: P3, yaw: number, me: Vehicle, boat: boolean): boolean {
    const c = this.g.ctx, [width, height, length] = me.spec?.dims ?? [1.8, 1.5, 4.4];
    if (!boat) c.vehicles?.parking?.wakeNear(p, length * .5 + 6);
    for (const v of c.vehicles?.all ?? []) {
      if (v === me || v.removed || Math.abs(v.pos[1] - p[1]) > 3) continue;
      const clearance = (length + (v.spec?.dims?.[2] ?? 4.5)) * .5 + .45;
      if (Math.hypot(v.pos[0] - p[0], v.pos[2] - p[2]) < clearance) return false;
    }
    if (!boat) for (let n = Math.ceil(length / 1.2), i = 0; i <= n; i++) for (const side of [-.4, 0, .4]) {
      const [x, , z] = ahead(p, yaw, (i / n - .5) * length, side * width);
      if (this.furnished(x, z, .15, 1.5)) return false;
    }
    // Sample the entire footprint, including the nose of long vehicles.
    for (const f of [0, -.42, .42]) for (const side of [0, -.4, .4]) {
      const [x, y, z] = ahead(p, yaw, f * length, side * width);
      if (!inCity(x, z)) return false;
      const bottom = c.world!.groundY(x, z);
      if (boat) {
        if (bottom > y - 1.2) return false;
      } else {
        const ground = floorAt(c, x, z, y + .95);
        if (Math.abs(ground - y) > .75 || ground < seaY(c, x, z) - .1) return false;
        if (c.physics && !c.physics.raycast([x, ground + .65, z], [0, -1, 0], 1.25, LAYER.world)) return false;
      }
      for (const h of [.77, Math.max(1, height - .35)]) {
        for (const b of c.physics?.overlap([x, y + h, z], .38, LAYER.world | LAYER.vehicle | LAYER.glass | LAYER.character) ?? [])
          if (b !== me.body && b !== c.player?.ent.body) return false;
      }
    }
    return true;
  }

  /** Search along the actual lane and recheck the snapped pose. */
  private gap(p: P3, yaw: number, me: Vehicle): Spot | null {
    for (const f of [0, 6, -6, 12, -12, 18, -18, 25, -25, 33, -33]) {
      const q = ahead(p, yaw, f), k = this.g.kerb([q[0], NaN, q[2]], yaw);
      if (Math.hypot(k.pos[0] - q[0], k.pos[2] - q[2]) > 4 || !Number.isFinite(k.yaw)) continue;
      const [x, y, z] = k.pos, h = floorAt(this.g.ctx, x, z, y + .85);
      if (!Number.isFinite(h) || Math.abs(y - h) > 1.5) continue;
      const pos: P3 = [x, h + .06, z];
      if (this.clearVehicle(pos, k.yaw, me, false)) return { p: pos, yaw: k.yaw };
    }
    return null;
  }

  private async spot(x: number, z: number): Promise<Spot | null> {
    const c = this.g.ctx, P: any = c.player, B: any = c.buildings, w: any = c.world;
    let from: P3 = [x, 0, z], yaw = P.yaw;
    // Landmark pins often sit at the centre of a tower or on its wall.
    // Use the authored approach so the player has a clear view of the entry.
    const landmark = w.places?.list?.find((m: any) => Math.hypot(x - m.pos[0], z - m.pos[2]) < 5);
    const door = landmark && this.g.places.anchor(landmark.id, 'door');
    const b = B?.at?.(x, z);
    if (door) {
      from = ahead(door.p, door.yaw, -2.5);
      yaw = door.yaw;
    } else if (b?.id) {
      const entrances: any[] = await B.entrances(b.id);
      const dist = (e: any) => Math.hypot(e.pos[0] - x, e.pos[2] - z);
      const e = entrances.filter(q => q.level === 0).sort((a, d) => rank(a.kind) - rank(d.kind) || dist(a) - dist(d))[0];
      if (e) { from = ahead(e.pos, e.yaw, -1.7); yaw = e.yaw; }
    } else {
      // Arrive as a customer: in front of the cart, not behind its cook.
      for (const q of this.stands()) if (Math.hypot(q.x - x, q.z - z) < 2.4) { from = ahead([q.x, 0, q.z], q.yaw, 2.7); break; }
    }
    for (const r of [0, .8, 1.6, 2.6, 4, 6, 8.5, 12, 16, 22, 30, 36]) {
      const n = r ? Math.min(32, 8 + Math.round(r)) : 1;
      for (let k = 0; k < n; k++) {
        const a = k / n * Math.PI * 2, p = this.landing(from[0] + Math.sin(a) * r, from[2] + Math.cos(a) * r);
        if (!p) continue;
        // Beside a pin that stands on something: look at it.
        const d = Math.hypot(x - p[0], z - p[2]);
        return { p, yaw: b || door || d > .6 && d < 6 ? Math.atan2(x - p[0], z - p[2]) : yaw };
      }
    }
    return null;
  }

  /** Where somebody wakes up whose place on the map is x, z: on the pavement,
   * outside the door if a house stands there, looking at the street. */
  async outside(x: number, z: number, valid: () => boolean = () => true, seconds = 20): Promise<Spot | null> {
    const g = this.g, w: any = g.ctx.world, B: any = g.ctx.buildings, at: P3 = [x, w?.groundY?.(x, z), z];
    if (!w?.whenReady || !at.every(Number.isFinite)) return null;
    const stop = new AbortController(), kept: any[] = [], timer = setTimeout(() => stop.abort(), seconds * 1000);
    const late = new Promise<void>(done => stop.signal.addEventListener('abort', () => done(), { once: true }));
    const load = async (p: P3, r: number) => {
      kept.push(w.retain?.(p), B?.retain?.(p));
      await Promise.race([Promise.all([w.whenReady(p, r, 800, stop.signal), B?.whenReady?.(p, r, stop.signal)]), late]);
      return valid() && !stop.signal.aborted;
    };
    try {
      if (!await load(at, 38)) return null;
      const s = await this.spot(x, z);
      if (!s || !valid()) return null;
      // The door may lie behind a garden gate or in a yard: on to the public pavement.
      const ped = (g.ctx.nav as any)?.ped, way = [['sidewalk'], ['path', 'plaza', 'promenade']]
        .reduce((q: any, types) => q ?? ped?.nearest?.(s.p[0], s.p[2], 60, (e: number) => types.includes(ped.types[ped.type[e]]), s.p[1]), null);
      let p = s.p;
      if (way) {
        // Even if that takes too long: beside() only accepts ground that is there.
        if (Math.hypot(way.x - x, way.z - z) > 24) await load([way.x, way.y, way.z], 20);
        p = this.beside(way) ?? p;
      }
      if (!valid()) return null;
      const k = g.kerb([p[0], NaN, p[2]])?.pos, d = k ? Math.hypot(k[0] - p[0], k[2] - p[2]) : 0;
      // The kerb may lie behind the house: then simply away from the door.
      let open = !!k && d > .5 && d < 40;
      for (let i = 1; open && i < d; i++) if (B?.at?.(p[0] + (k![0] - p[0]) * i / d, p[2] + (k![2] - p[2]) * i / d)) open = false;
      return { p, yaw: open ? Math.atan2(k![0] - p[0], k![2] - p[2]) : B?.at?.(x, z) ? Math.atan2(p[0] - x, p[2] - z) : s.yaw };
    } finally {
      clearTimeout(timer);
      for (const free of kept) free?.();
    }
  }

  /** Free ground on a footway, close to a point of it and never off to the side, where a garden may lie. */
  private beside(way: { x: number; z: number; tx: number; tz: number }): P3 | null {
    for (const along of [0, 1, -1, 2, -2, 3.5, -3.5, 5, -5, 7, -7]) for (const side of [0, .5, -.5]) {
      const p = this.landing(way.x + way.tx * along + way.tz * side, way.z + way.tz * along - way.tx * side);
      if (p) return p;
    }
    return null;
  }

  /** Food carts and the player's own stands: they are set up, solid, once
   * the player is near, so the physics cannot know them before. */
  private *stands(): Generator<{ x: number; z: number; yaw: number }> {
    for (const s of ((this.g as any).live?.services ?? []) as any[]) {
      for (const q of s.stalls?.list ?? []) yield { x: q.def.pos[0], z: q.def.pos[1], yaw: q.def.yaw };
      for (const q of s.stands?.() ?? []) yield q;
    }
  }

  /** Street furniture turns solid after the ground does, and the carts and
   * tables of the missions (game/fixtures.ts) are only put down once the
   * player is near. The tables know them all: never put anybody inside. */
  private furnished(x: number, z: number, gap = .45, stand = 2.4): boolean {
    const g: any = this.g;
    for (const q of this.stands()) if (Math.hypot(q.x - x, q.z - z) < stand) return true;
    for (const r of Object.values(g.places.raw ?? {}) as any[]) if (r.m && Math.hypot(r.p[0] - x, r.p[2] - z) < .85 + gap) return true;
    for (const q of g.ctx.world.propsNear?.([x, 0, z], 5) ?? []) {
      const dx = x - q.pos[0], dz = z - q.pos[2], k = q.scale ?? 1;
      if (q.tree) { if (Math.hypot(dx, dz) < q.tree.trunkRadius + gap) return true; continue; }
      const size = q.def?.size;
      if (!size || !q.def.collider || size[1] * k < .3) continue;
      const cy = Math.cos(q.yaw), sy = Math.sin(q.yaw);
      const u = dx * cy - dz * sy, v = dx * sy + dz * cy;
      if (Math.abs(u) >= size[0] * k / 2 + gap + 2 || Math.abs(v) >= size[2] * k / 2 + gap + 2) continue;
      // The arm of a lamp post or a crown of shades hangs far above the road:
      // of tall things only what is solid below head height stands in the way.
      const low = size[1] * k > 3 && lowParts(q.def.collider);
      if (low) {
        if (low.some(h => Math.abs(u - h[0] * k) < h[2] * k + gap && Math.abs(v - h[1] * k) < h[3] * k + gap)) return true;
      } else if (Math.abs(u) < size[0] * k / 2 + gap && Math.abs(v) < size[2] * k / 2 + gap) return true;
    }
    return false;
  }

  /** A precise on-foot landing on already loaded terrain. */
  landing(px: number, pz: number): P3 | null {
    const c = this.g.ctx, P: any = c.player, B: any = c.buildings, w: any = c.world;
    if (!inCity(px, pz) || B?.at?.(px, pz)) return null;
    const ground = w.groundY(px, pz), sea = seaY(c, px, pz);
    if (!Number.isFinite(ground)) return null;
    const y = floorAt(c, px, pz, Math.max(ground, sea) + 1.3);
    if (!Number.isFinite(y)) return null;
    const swimming = y < sea - 1.5;
    let feet = swimming ? sea - 1.35 : y + .03;
    if (!swimming && c.physics) {
      // A height-grid sample can bridge an actual opening (a tunnel mouth,
      // light well or the footprint of a model). Require a physical floor.
      const hit = c.physics.raycast([px, y + .65, pz], [0, -1, 0], 1.25, LAYER.world);
      if (!hit || (hit.normal && hit.normal[1] < .76)) return null;
      feet = hit.point[1] + .03;
      for (const [dx, dz] of [[.22, 0], [-.22, 0], [0, .22], [0, -.22]]) {
        if (!c.physics.raycast([px + dx, feet + .3, pz + dz], [0, -1, 0], .68, LAYER.world)) return null;
      }
    }
    if (!swimming && (Math.abs(y - ground) > 2.4 || w.normal?.(px, pz)?.[1] < .8)) return null;
    if (c.physics?.raycast?.([px, feet + .4, pz], [0, 1, 0], 1.6, LAYER.world)) return null;
    if (P.fits && !P.fits(px, feet + .03, pz, 1.72, .34)) return null;
    if (vehicleWillOverlap(c, [px, feet, pz], .95)) return null;
    if (!swimming && this.furnished(px, pz)) return null;
    return [px, feet, pz];
  }
}
