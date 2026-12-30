import type { Ctx, Entity, Shape, V3Like, Vehicle } from '../../core/types';
import { LAYER, PS } from '../../core/types';
import type { Variant } from './proplib';

export const PARKING = 'parking_barrier';
const OPEN = .86, CLOSE = 1.35, HOLD = 1.8;
const UP = 85 * Math.PI / 180;

/** Only the supports stay bolted down. Both the authored collider and the
 * precomputed prop hull include the lowered boom and omit the receiving post. */
export function parkingSupports(s: number): Shape {
  const box = (x: number, y: number, z: number, a: number, b: number, c: number) =>
    ({ shape: { type: 'box' as const, half: [a*s, b*s, c*s] }, pos: [x*s,y*s,z*s] });
  return { type: 'compound', parts: [
    box(-1.62, .53, 0, .19, .53, .17),
    box(-1.62, .015, 0, .22, .035, .21),
    box(1.73, .47, .20, .04, .47, .06),
    box(1.73, .025, .20, .09, .025, .09),
  ] };
}

/** One street_furniture/parking_barrier arm. Its instance can be streamed
 * farther out than physical bodies, so each has its own lifetime. */
export class ParkingArm {
  readonly inst: number;
  body = 0;
  private readonly pivot: number[];
  private readonly center = [0,0,0];
  private readonly q: number[];
  private readonly c: number;
  private readonly s: number;
  private readonly cy: number;
  private readonly sy: number;
  private readonly people: Entity[] = [];
  private hold = 0;
  private scan = 0;
  private u = 0;

  constructor(private ctx: Ctx, node: Variant['nodes'][number], private base: number[],
      yaw: number, private scale: number, tint?: number[]) {
    this.c = Math.cos(yaw);
    this.s = Math.sin(yaw);
    this.cy = Math.cos(yaw/2);
    this.sy = Math.sin(yaw/2);
    const [x,y,z] = node.t;
    this.pivot = [base[0]+(x*this.c+z*this.s)*scale, base[1]+y*scale, base[2]+(z*this.c-x*this.s)*scale];
    this.q = [0,this.sy,0,this.cy];
    this.inst = ctx.gfx.scene.addInstance(node.h, { pos: this.pivot, quat: this.q, scale, tint, dynamic: true });
    this.pose(0);
  }

  attach(owner: Entity) {
    const ph = this.ctx.physics;
    if (!ph || this.body || this.inst < 0) return;
    // A car can already straddle the threshold when a tile comes into range.
    this.scan = 0;
    this.fixed(0);
    const s = this.scale;
    this.body = ph.add({ motion: 'kinematic', entity: owner, layer: LAYER.world, surface: PS.metal,
      shape: { type: 'box', half: [1.66*s,.06*s,.05*s] }, pos: this.center, quat: this.q });
    this.scan = 0;
  }

  detach() {
    if (this.body) this.ctx.physics?.remove(this.body);
    this.body = 0;
  }

  /** Predict when the leading corner crosses the arm plane, in either
   * direction. An adjacent lane and an overpass must not hold the arm up. */
  private arrival(p: V3Like, vel?: V3Like, car?: Vehicle) {
    const dx = p[0]-this.base[0], dz = p[2]-this.base[2];
    if (Math.abs(dx)>85 || Math.abs(dz)>85 || Math.abs(p[1]-this.base[1])>2.2) return Infinity;
    const x = dx*this.c-dz*this.s, z = dx*this.s+dz*this.c-.20*this.scale;
    let hw = .32, hl = .32, vx = vel?.[0] ?? 0, vz = vel?.[2] ?? 0;
    if (car) {
      const cy = Math.cos(car.yaw ?? 0), sy = Math.sin(car.yaw ?? 0);
      const a = Math.abs(cy*this.c+sy*this.s), b = Math.abs(sy*this.c-cy*this.s);
      const w = (car.spec?.dims?.[0] ?? car.spec?.width ?? 1.8)/2;
      const l = (car.spec?.dims?.[2] ?? car.spec?.length ?? 4.5)/2;
      hw = a*w+b*l;
      hl = a*l+b*w;
      if (!vx && !vz && car.speed) { vx = sy*car.speed; vz = cy*car.speed; }
    }
    const span = 1.71*this.scale + hw, gap = Math.abs(z)-hl;
    if (Math.abs(x)<span && gap<.18) return 0;
    if (car?.mode==='parked') return Infinity;
    const nearby = Math.abs(x)<span && gap<(car ? 3.4 : 2.15) ? OPEN : Infinity;
    const toward = -Math.sign(z)*(vx*this.s+vz*this.c);
    if (toward<=.1) return nearby;
    const t = Math.max(0,gap)/toward;
    return t<OPEN+.55 && Math.abs(x+(vx*this.c-vz*this.s)*t)<span+.12 ? Math.min(t,nearby) : nearby;
  }

  private approaching() {
    const p = this.ctx.player;
    let t = p?.vehicle ? this.arrival(p.vehicle.pos,p.vehicle.vel,p.vehicle) :
      p ? this.arrival(p.pos,p.ent?.vel) : Infinity;
    if (this.ctx.vehicles?.all) for (const car of this.ctx.vehicles.all) {
      if (t===0) break;
      if (!car.removed && car!==p?.vehicle && car.type!=='heli' && car.type!=='boat' && car.type!=='glider')
        t = Math.min(t, this.arrival(car.pos,car.vel,car));
    }
    if (t>0 && this.ctx.ents?.near) {
      for (const e of this.ctx.ents.near(this.base,10,['ped','animal'],this.people)) {
        if (!e.removed) t = Math.min(t, this.arrival(e.pos,e.vel));
      }
    }
    return t;
  }

  fixed(dt: number) {
    this.hold = Math.max(0,this.hold-dt);
    this.scan -= dt;
    let required = 0;
    if (this.scan<=0) {
      const t = this.approaching();
      // Track occupants until they leave. A fully raised arm can poll less
      // often during its dwell, but recheck each tick before it can move.
      this.scan = !this.body || (this.u===1 && this.hold>.2) ? .10 : 0;
      if (t<Infinity) {
        this.hold = HOLD;
        // Never sweep a late-streamed arm through somebody already in it.
        required = 1-t/OPEN;
      }
    }
    const next = this.hold>0 ? Math.min(1,this.u+dt/OPEN) : Math.max(0,this.u-dt/CLOSE);
    const u = Math.max(required,next);
    if (u===this.u) return;
    this.u = u;
    this.pose(u>next+.03 ? 0 : dt);
  }

  private pose(dt: number) {
    const a = UP*this.u*this.u*(3-2*this.u), b = Math.sin(a/2), d = Math.cos(a/2);
    // Yaw about world Y, then the model's local Z hinge. The model origin is
    // the pivot, while Jolt's box centre is 1.76 m along the raised arm.
    const q = this.q;
    q[0]=this.sy*b; q[1]=this.sy*d; q[2]=this.cy*b; q[3]=this.cy*d;
    const x = 1.76*Math.cos(a)*this.scale, z = .02*this.scale;
    this.center[0] = this.pivot[0]+x*this.c+z*this.s;
    this.center[1] = this.pivot[1]+1.76*Math.sin(a)*this.scale;
    this.center[2] = this.pivot[2]+z*this.c-x*this.s;
    if (this.inst>=0) this.ctx.gfx.scene.setTransform(this.inst,this.pivot,q,this.scale);
    if (this.body) {
      if (dt>0) this.ctx.physics!.moveKinematic(this.body,this.center,q,dt);
      else this.ctx.physics!.setPose(this.body,this.center,q);
    }
  }
}
