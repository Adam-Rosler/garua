import type {Pose,Site} from '../navigation';
import type {MobileCar,MobileModels} from '../models';
import type {TravelSurface} from '../world/surface';
import {along,distance,gap,type Car,type Streets} from '../streets';
import {clamp,delta,lerp,smooth} from '../graphics';

/** A line on the road, measured in metres. */
export class Track {
  readonly length:number;
  private readonly at:Float32Array;
  constructor(readonly points:Float32Array) {
    const n=points.length/3,at=this.at=new Float32Array(n);
    for(let i=1;i<n;i++)at[i]=at[i-1]+Math.hypot(points[i*3]-points[i*3-3],points[i*3+2]-points[i*3-1]);
    this.length=at[n-1]??0;
  }
  pose(s:number):Pose {
    const {at,points:p}=this;
    s=clamp(s,0,this.length);
    let lo=0,hi=at.length-1;
    while(hi-lo>1){const m=(lo+hi)>>1;if(at[m]<=s)lo=m;else hi=m;}
    const k=(s-at[lo])/Math.max(.001,at[hi]-at[lo]),a=lo*3,b=hi*3;
    return {x:lerp(p[a],p[b],k),y:lerp(p[a+1],p[b+1],k),z:lerp(p[a+2],p[b+2],k),yaw:Math.atan2(p[b]-p[a],p[b+2]-p[a+2])};
  }
  /** Heading of a vehicle this long, smooth through a corner. */
  heading(s:number,reach=1.2) {
    const a=this.pose(s-reach),b=this.pose(s+reach);
    return distance(a,b)>.05?Math.atan2(b.x-a.x,b.z-a.z):a.yaw;
  }
}

/** A motorbike of a street scene. It follows a line, leans into the bends
 * and threads past whatever stands in its way. */
export class Bike implements Pose {
  x=0;y=0;z=0;yaw=0;
  speed=0;
  /** What the rider wants, m/s. */
  want=0;
  s=0;
  /** Metres right of the line, where the rider would like to be. */
  side=0;
  lateral=0;
  stopped=0;
  fallen=false;
  private lean=0;
  readonly model:MobileCar&{pillion:number[]};
  constructor(public track:Track,models:MobileModels,private world:TravelSurface,private streets:Streets,group:{add(o:object):unknown},seed:number,start=0) {
    this.model=models.bike(seed);
    group.add(this.model.root);
    this.s=start;
    this.put();
  }
  get done(){return this.s>=this.track.length-.4;}
  private point(s:number,lateral:number){return along({...this.track.pose(s),yaw:this.track.heading(s)},0,lateral);}
  private clear(s:number,lateral:number,width=.62) {
    const q=this.point(s,lateral);
    return !this.world.blocked(q.x,q.z,width*.6,this.y)&&!this.streets.hitCar(q.x,q.z,this.y,width);
  }
  update(dt:number,night:boolean) {
    if(!this.fallen) {
      // Look one second ahead. Take the free side of a slower car, or wait.
      const ahead=clamp(this.speed*.95,4.5,14);
      let side=this.side,v=this.want;
      const open=(l:number)=>{for(let d=2.2;d<=ahead;d+=1.7)if(!this.clear(this.s+d,l))return d;return 99;};
      let room=open(side);
      if(room<99)for(const l of [side+1.5,side-1.5,side-2.4,side+2.4]) {
        const r=open(l);
        if(r>room+1){room=r;side=l;}
        if(r===99)break;
      }
      if(room<99)v=Math.min(v,Math.max(room<3?0:1.6,(room-2)*1.25));
      const turn=Math.abs(delta(this.track.heading(this.s+2),this.track.heading(this.s+7)));
      v=Math.min(v,lerp(this.want,6.2,clamp(turn/.8,0,1))||0);
      this.speed=clamp(v,this.speed-dt*9.5,this.speed+dt*4.6);
      this.lateral+=clamp(side-this.lateral,-2.7*dt,2.7*dt)*Math.min(1,this.speed/2.5);
      this.s=Math.min(this.track.length,this.s+this.speed*dt);
      this.stopped=this.speed<.25?this.stopped+dt:0;
    } else this.speed=0;
    this.put(dt);
    this.model.update(dt,this.speed,0,this.want<this.speed-1,night);
  }
  private put(dt=0) {
    const old=this.yaw,q=this.point(this.s,this.lateral),y=this.world.height(q.x,q.z,this.track.pose(this.s).y);
    const yaw=this.track.heading(this.s);
    this.yaw=dt?old+delta(old,yaw)*smooth(12,dt):yaw;
    this.x=q.x;this.z=q.z;
    if(Number.isFinite(y))this.y=dt&&Math.abs(y-this.y)<1?lerp(this.y,y,smooth(16,dt)):y;
    const rate=dt?delta(old,this.yaw)/dt:0;
    this.lean=lerp(this.lean,this.fallen?1.36:clamp(-rate*this.speed*.055,-.5,.5),dt?smooth(this.fallen?7:6,dt):1);
    const {root}=this.model;
    root.position.set(this.x,this.y+.018+(this.fallen?.13:0),this.z);
    root.rotation.set(0,this.yaw,this.lean,'YXZ');
  }
  /** Close enough to the player's own car to have been touched by it. */
  touched(car?:Car){return !!car&&Math.abs(car.y-this.y)<1.6&&(Math.abs(car.speed)>1.5||this.speed>3)&&gap(car,this.x,this.z)<.42;}
  dispose(){this.model.dispose();}
}

/** Drives a car of the street along a line; the usual traffic brakes for it. */
export class Haul {
  s=0;speed=0;want=0;
  constructor(readonly car:Car,public track:Track,private streets:Streets,private world:TravelSurface,start=0,public reverse=false){this.s=start;}
  get done(){return this.reverse?this.s<=.4:this.s>=this.track.length-.5;}
  private parked=false;
  update(dt:number) {
    const {car}=this,reach=car.model.length*.32,dir=this.reverse?-1:1;
    // Standing with nowhere to go: no need to look down the road in every frame.
    if(this.parked&&this.want===0)return;
    let v=this.want;
    for(let d=3.4;d<4+this.speed*1.1;d+=1.6) {
      const q=this.track.pose(this.s+dir*(d+reach));
      const hit=this.streets.hitCar(q.x,q.z,car.y,.95,car);
      if(hit||this.world.blocked(q.x,q.z,.5,car.y)){v=Math.min(v,Math.max(0,(d-3.2)*1.5));break;}
    }
    this.speed=clamp(v,this.speed-dt*10,this.speed+dt*4.2);
    this.s=clamp(this.s+dir*this.speed*dt,0,this.track.length);
    const q=this.track.pose(this.s),yaw=this.track.heading(this.s,2)+(this.reverse?0:0);
    const y=this.world.height(q.x,q.z,car.y);
    const old=car.yaw;
    car.x=q.x;car.z=q.z;if(Number.isFinite(y))car.y=y;
    car.yaw+=delta(car.yaw,yaw)*smooth(9,dt);
    car.speed=dir*this.speed;car.brake=this.want<this.speed-.4||this.want===0;
    car.steering=clamp(delta(old,car.yaw)/dt*1.4,-1,1);
    this.parked=this.want===0&&this.speed===0&&Math.abs(car.steering)<.01;
  }
}
export const midway=(a:Site,b:Site):Site=>({x:(a.x+b.x)/2,z:(a.z+b.z)/2});
