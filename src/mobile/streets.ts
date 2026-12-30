import * as T from 'three';
import { Stunt } from '../vehicles/street';
import type { MobileModels,MobilePerson,MobileCar } from './models';
import type { TravelSurface } from './world/surface';
import type { Pose,Trip,Site } from './navigation';
import { clamp,delta,lerp,smooth } from './graphics';
import { within } from './profile';
import { TRAFFIC_TUNING, type TrafficPreset } from '../ai/traffic/preset';
import { S_AMBER, S_RED } from '../ai/nav/signals';
import type { MobileSignals } from './signals';

export const distance=(a:Site,b:Site)=>Math.hypot(a.x-b.x,a.z-b.z);
export const aim=(a:Site,b:Site)=>Math.atan2(b.x-a.x,b.z-a.z);
export const along=(p:Pose,d:number,side=0)=>({
  x:p.x+Math.sin(p.yaw)*d-Math.cos(p.yaw)*side,z:p.z+Math.cos(p.yaw)*d+Math.sin(p.yaw)*side,
});
type Actor = Pose & {trip?:Trip; index:number; speed:number; blockedFor:number; stale:boolean};
type Walker = Actor & {from?:Site; vx?:number; vz?:number; model:MobilePerson; down:number; flee:number; anger:number; punch:number};
export type Car = Actor & {stunt?:Stunt; rider?:MobilePerson; shock?:number; careless?:boolean; /** when it hooted at the player, and last had the player ahead */ hooted?:number; ahead?:number; model:MobileCar; variant:number; steering:number; brake:boolean; pinned:boolean; tilt:number; chase:boolean; yieldUntil?:number; backUntil?:number; yieldTo?:number; /** part of a street scene: nobody else gets in */ locked?:boolean; temporary?:boolean};
type Damage = (severity:number)=>void;
const newActor=(p:Pose):Actor=>({x:p.x,y:p.y,z:p.z,yaw:p.yaw,index:3,speed:0,blockedFor:0,stale:false});

// Distance from a point to the oriented car footprint. This keeps the doors
// usable on both sides, including when the opposite side is against a wall.
export function gap(car:Car,x:number,z:number) {
  const dx=x-car.x, dz=z-car.z,s=Math.sin(car.yaw),c=Math.cos(car.yaw);
  const u=Math.abs(dx*c-dz*s)-car.model.width*.49;
  const v=Math.abs(dx*s+dz*c)-car.model.length*.485;
  return Math.hypot(Math.max(0,u),Math.max(0,v));
}

// Like gap, but negative inside: how far it is to the nearest side.
function edge(car:Car,x:number,z:number) {
  const dx=x-car.x,dz=z-car.z,s=Math.sin(car.yaw),c=Math.cos(car.yaw);
  const u=Math.abs(dx*c-dz*s)-car.model.width*.49,v=Math.abs(dx*s+dz*c)-car.model.length*.485;
  return u<0&&v<0 ? Math.max(u,v) : Math.hypot(Math.max(0,u),Math.max(0,v));
}

// Signed separation of two city vehicle footprints. A negative gap means
// penetration. Check both sets of axes, including when only a corner touches.
function clearance(c:Car,x:number,z:number,yaw:number,b:Car) {
  const dx=b.x-x,dz=b.z-z;
  const l=c.model.length*.5,w=c.model.width*.5,bl=b.model.length*.5,bw=b.model.width*.5;
  const bound=l+w+bl+bw+1;
  if(Math.abs(dx)>bound||Math.abs(dz)>bound||Math.abs(c.y-b.y)>2.1)return Infinity;
  const s=Math.sin(yaw),co=Math.cos(yaw),u=Math.sin(b.yaw),v=Math.cos(b.yaw);
  const dot=Math.abs(s*u+co*v),cross=Math.abs(co*u-s*v);
  return Math.max(Math.abs(dx*s+dz*co)-l-dot*bl-cross*bw,
    Math.abs(dx*co-dz*s)-w-dot*bw-cross*bl,
    Math.abs(dx*u+dz*v)-bl-dot*l-cross*w,
    Math.abs(dx*v-dz*u)-bw-dot*w-cross*l);
}

export type TargetLock = { x:number; y:number; z:number; hostile:boolean; distance:number };
export type StrikeResult = Site & { y?:number; legal?:boolean; hostile?:boolean; ko?:boolean };

export class Streets {
  readonly cars:Car[]=[];
  impact?:(speed:number)=>void;
  potholes?:{aheadOf(x:number,y:number,z:number,tx:number,tz:number,halfWidth:number):{gap:number;lat:number}|null};
  private people:Walker[]=[];
  private queue:Trip[]=[];
  private time=0;
  private lastPlayer?:Site;
  private low=false;
  private alarm=0;
  onStrike?:(yaw:number,metres:number)=>void;
  /** A driver who will not stop hoots at the player this many metres ahead. */
  onHorn?:(metres:number)=>void;
  /** Seconds in which no traffic vehicle may run the player down: after a start, a trip, a ride or a hit. */
  private calm=20;
  private incident=0;
  private taxiRetry=0;
  /** Street scenes: who may be struck besides the crowd, and where cars wait. */
  scene?:{strike(p:Pose,range:number,cone:number,hard:boolean):StrikeResult|null;peek?(p:Pose,range:number,cone:number):TargetLock|null;holds:readonly Site[];/** its own people, who take the place of as many passers-by */ crowd?:number;blocks(x:number,z:number,y:number,r:number):boolean};
  private hornTime=0;
  signal(){this.hornTime=2.3;}
  // An observer anchors streaming but occupies no road space.
  constructor(private container:T.Group, private world:TravelSurface,private models:MobileModels,readonly spectator=false) {}
  caps?:{cars:number;walkers:number};
  trafficPreset:TrafficPreset='normal';
  signals?:MobileSignals;
  camera?:T.PerspectiveCamera;
  private readonly view=new T.Frustum();
  private readonly vp=new T.Matrix4();
  private readonly bounds=new T.Sphere();
  private inView(c:Car) {
    if(!this.camera)return false;
    this.bounds.center.set(c.x,c.y+1,c.z);
    this.bounds.radius=c.model.length*.6+2;
    return this.view.intersectsSphere(this.bounds);
  }
  private get maxCars(){const t=TRAFFIC_TUNING[this.trafficPreset];return this.caps?.cars??(this.low?t.mobileCarsLow:t.mobileCarsNormal);}
  get population(){return {cars:this.cars.length,walkers:this.people.length};}
  addCar(p:Pose,variant:number,pinned=false) {
    const model=this.models.car(variant);
    const car:Car={...newActor(p),variant,model,steering:0,tilt:0,brake:false,pinned,chase:false};
    if(variant===57 && model.seat) car.stunt=new Stunt();
    model.root.position.set(p.x,p.y,p.z);model.root.rotation.y=p.yaw;
    this.container.add(model.root);this.cars.push(car);
    return car;
  }
  /** `still`: only cars one can walk up to, so traffic passing closer doesn't hide the parked one. */
  nearest(p:Pose,range=2.45,still=false) {
    let result:Car|undefined;
    for(const car of this.cars) {
      if (car.locked || Math.abs(car.y-p.y)>2.1 || car.speed>6 || still&&(car.speed||car.trip?.speed)) continue;
      const d=gap(car,p.x,p.z);
      if (d>range) continue;
      let visible=true;
      const len=distance(p,car);
      for (let k=.3;k<len;k+=.33) {
        const t=k/len;
        if (this.world.blocked(lerp(p.x,car.x,t),lerp(p.z,car.z,t),.08,p.y)){visible=false;break;}
      }
      if (visible) {result=car;range=d;}
    }
    return result;
  }
  walkerNear(p:Pose){return this.people.some(w=>distance(w,p)<1);}
  hitCar(x:number,z:number,y:number,r:number,except?:Car) {
    for (const c of this.cars) {
      if(c===except || Math.abs(c.y-y)>2.1 || Math.abs(x-c.x)>r+c.model.length || Math.abs(z-c.z)>r+c.model.length) continue;
      if(gap(c,x,z)<r) return c;
    }
    return null;
  }
  /** For somebody a car already overlaps: a step to x, z takes them no deeper into any car. */
  eases(x:number,z:number,p:Pose,r:number) {
    return this.cars.every(c=>{
      if(Math.abs(c.y-p.y)>2.1)return true;
      const d=edge(c,x,z),was=edge(c,p.x,p.z);
      return d>=r || was<r&&d>=was-1e-6;
    });
  }
  /** The nearest free pavement or road beside the car that stands on p. Never through a wall or a railing, off an edge or into water. */
  wayOut(p:Pose,r=.31):Site|null {
    const car=this.hitCar(p.x,p.z,p.y,r);
    if(!car)return null;
    const s=Math.sin(car.yaw),c=Math.cos(car.yaw),dx=p.x-car.x,dz=p.z-car.z;
    const u=dx*c-dz*s,v=dx*s+dz*c,w=car.model.width*.49+r+.04,l=car.model.length*.485+r+.04;
    const spots:Site[]=[];
    const add=(a:number,b:number)=>spots.push({x:car.x+a*c+b*s,z:car.z-a*s+b*c});
    for(const side of [-w,w])for(const along of [0,.5,-.5,1,-1,1.6,-1.6,2.4,-2.4])add(side,clamp(v+along,-l,l));
    for(const end of [-l,l])for(const across of [-w,0,w])add(across,end);
    for(const end of [-l,l])add(clamp(u,-w,w),end);
    return spots.sort((a,b)=>distance(a,p)-distance(b,p)).find(q=>{
      if(this.hitCar(q.x,q.z,p.y,r)||this.world.blocked(q.x,q.z,.30,p.y)||this.scene?.blocks(q.x,q.z,p.y,.27))return false;
      const n=Math.ceil(distance(p,q)/.15);
      let y=p.y;
      for(let k=1;k<=n;k++) {
        const x=lerp(p.x,q.x,k/n),z=lerp(p.z,q.z,k/n);
        if(!within(x,z)||!this.world.ready(x,z)||this.world.blocked(x,z,.2,y)||this.hitCar(x,z,p.y,.2,car))return false;
        const h=this.world.height(x,z,y);
        if(!Number.isFinite(h)||h<.06||Math.abs(h-y)>.46)return false;
        y=h;
      }
      return true;
    })??null;
  }
  clearCar(p:Pose,halfLength:number,r:number,car?:Car) {
    const {world}=this;
    if(car&&(this.caps?!this.canAdvance(car,p.x,p.z,p.yaw):
        this.obstacle(car,p.x,p.z,p.yaw,car.x,car.z,car.yaw)))return false;
    const s=Math.sin(p.yaw)*halfLength,c=Math.cos(p.yaw)*halfLength;
    for(let k=-1;k<=1;k++) {
      const x=p.x+k*s,z=p.z+k*c;
      if(!within(x,z) || !world.ready(x,z) || world.blocked(x,z,r,p.y) || (!car&&this.hitCar(x,z,p.y,r,car))) return false;
      const h=world.height(x,z,p.y);
      if(!Number.isFinite(h) || h<.06 || Math.abs(p.y-h)>1.15) return false;
    }
    return true;
  }
  // Search along the lane first. If no route is available yet, try a dry,
  // level clearing in front of the player. Never place a cab on the player.
  findCarSpace(p:Pose,lane?:Pose,except?:Car,minimum=2.9,onlyRoad=false,dims?:{reach:number;width:number}) {
    const test=(q:Pose)=>{
      if(distance(p,q)<minimum || !this.world.ready(q.x,q.z)) return;
      q.y=this.world.height(q.x,q.z,q.y);
      const reach=dims?.reach ?? (except ? except.model.length*.30 : 1.38);
      const width=dims?.width ?? (except ? except.model.width*.5 : 1.01);
      if (Math.abs(q.y-p.y)<(onlyRoad?5:3) && this.clearCar(q,reach,width,except)) return q;
    };
    if(lane && (onlyRoad || distance(p,lane)<25)) for(const n of [0,4.2,-4.2,8,-8,13,-13]) {
      const q=test({...lane,...along(lane,n)});if(q)return q;
    }
    if(onlyRoad)return;
    for(const r of [4.7,7,10,14,20]) for(let k=0;k<14;k++) {
      const yaw=p.yaw+(k%2?-1:1)*Math.ceil(k/2)*Math.PI/7;
      const q=test({...p,...along({...p,yaw},r),yaw:p.yaw});if(q)return q;
    }
  }
  /** A place on the lane for a car that got stuck: room for all of it, nobody in it, and nothing solid in the next metres. */
  freeSpot(car:Car,lane:Pose,others:readonly{x:number;z:number}[]=[]):Pose|undefined {
    const {length,width}=car.model,r=width*.5,reach=length*.5-r;
    for(const n of [0,4.2,-4.2,8,-8,13,-13,18,-18]) {
      const q={...lane,...along(lane,n)};
      if(!this.world.ready(q.x,q.z))continue;
      q.y=this.world.height(q.x,q.z,lane.y);
      if(Math.abs(q.y-lane.y)>3||!this.clearCar(q,reach,r,car)||this.people.some(w=>Math.abs(w.y-q.y)<2&&gap({...car,...q} as Car,w.x,w.z)<.5))continue;
      if(others.some(o=>distance(o,q)<length*.5+3)||[-reach,0,reach].some(d=>{const a=along(q,d);return this.scene?.blocks(a.x,a.z,q.y,r);}))continue;
      let open=true;
      for(let d=1.5;d<=6&&open;d+=1.5){const a=along(q,reach+d);open=this.world.ready(a.x,a.z)&&!this.world.blocked(a.x,a.z,r,q.y);}
      if(open)return q;
    }
  }
  exitPoint(car:Car) {
    const side=car.model.width*.5+.65, end=car.model.length*.5+.68;
    for(const [d,s] of [[.17,-side],[.17,side],[-1,-side],[-1,side],[-end,0],[end,0],[.65,-side-.4],[.65,side+.4]]) {
      const q=along(car,d,s);
      const y=this.world.height(q.x,q.z,car.y);
      if(!this.world.ready(q.x,q.z)||this.world.blocked(q.x,q.z,.36,y)||this.hitCar(q.x,q.z,y,.34,car)||y<.1||Math.abs(y-car.y)>.8) continue;
      let clear=true;
      for(let t=.25;t<1;t+=.18) if (this.world.blocked(lerp(car.x,q.x,t),lerp(car.z,q.z,t),.2,car.y)) {clear=false;break;}
      if(clear) return {...q,y,yaw:car.yaw};
    }
  }
  take(car:Car) {
    car.rider?.dispose();car.rider=undefined;car.careless=false;car.shock=0;
    if(car.stunt)car.stunt=new Stunt();
    car.trip=undefined;car.stale=false;car.chase=false;car.pinned=true;
    car.speed=0;car.steering=0;car.brake=false;
  }
  drop(car:Car) {
    car.speed=0;car.steering=0;car.brake=false;car.pinned=false;
    if(car.stunt){car.stunt=new Stunt();this.place(car,0,false);}
    else car.model.update(0,0,0,false,false);
  }
  enqueue(trips:Trip[],p:Pose) {
    const first=!this.lastPlayer || distance(this.lastPlayer,p)>90;
    this.lastPlayer={x:p.x,z:p.z};
    const dist=(t:Trip)=>(t.points[0]-p.x)**2+(t.points[2]-p.z)**2;
    this.queue=trips.filter(t=>dist(t)>(this.caps&&t.kind!=='person'?(first?93:685):first?14:300)).sort((a,b)=>dist(a)-dist(b));
  }
  /** How many passers-by there may be. A few stay even beside a large scene. */
  private get room(){const most=this.caps?.walkers??(this.low?9:18);return Math.max(Math.min(3,most),most-(this.scene?.crowd??0));}
  private spawn(p:Pose,wanted:number) {
    let budget=3;
    const maxCars=this.maxCars,maxPeople=this.room;
    // A dense row of candidates for a full lane shouldn't starve the pavements.
    // Bound both cheap rejects and the more expensive model allocations.
    let scan=32;
    while(this.queue.length && budget>0 && scan-->0) {
      if(this.people.length>=maxPeople&&this.cars.length>=maxCars)break;
      const trip=this.queue.shift()!,ped=trip.kind==='person';
      if(ped?this.people.length>=maxPeople:this.cars.length>=maxCars) continue;
      const x=trip.points[0],z=trip.points[2],yaw=trip.yaw;
      if (!this.world.ready(x,z)||!within(x,z)) continue;
      const y=this.world.height(x,z,trip.points[1]);
      const q={x,y,z,yaw};
      if (!Number.isFinite(y)||y<.1||Math.abs(y-trip.points[1])>3.6||distance(p,q)<(ped?3.5:6)) continue;
      if (ped) {
        if (this.world.blocked(x,z,.28,y)||this.hitCar(x,z,y,.48)||this.people.some(a=>distance(q,a)<2.7)) continue;
        budget--;
        const model=this.models.person(trip.variant);
        this.container.add(model.root);
        this.people.push({...newActor(q),model,trip,down:0,flee:0,anger:0,punch:0});
      } else {
        if (!this.clearCar(q,1.42,.96)||this.cars.some(a=>distance(q,a)<5.4)) continue;
        budget--;
        const chase=wanted>0 && trip.kind==='car' && this.cars.filter(c=>c.chase).length<wanted;
        // 56 and 57 are free above the four ordinary paint blocks. Keep
        // bespoke trips, police and reserved cars on their original models.
        const draw=(Math.imul(trip.id,0x9e3779b1)>>>0)/4294967296;
        const bike=!this.caps && this.models.barrioReady && draw<.074;
        const small=!this.caps && draw>=.074 && draw<.096;
        if(small && this.models.luceroReady===false && this.time>=this.taxiRetry) {
          this.taxiRetry=this.time+60;
          void this.models.loadLucero().catch(()=>undefined);
        }
        const patrol=!chase && this.incident>0 && trip.kind==='car';
        const car=this.addCar(q,chase||patrol?8:bike?57:small&&this.models.luceroReady?56:trip.variant+(trip.id%4)*16);
        if(this.caps?!this.canAdvance(car,x,z,yaw):this.obstacle(car,x,z,yaw)){car.model.dispose();this.cars.pop();continue;}
        if(patrol)this.incident=0;
        if(car.stunt && trip.kind==='car'){
          const rider=car.rider=this.models.person(1+trip.id%31);
          car.model.root.add(rider.root);
          rider.root.position.fromArray(car.model.seat!);
          rider.update(0,0,'moto',car.model.seat![1]);
        }
        car.careless=!this.caps && car.variant%8===7 && draw>.77;
        car.trip=trip;
        car.chase=chase;
        car.speed=Math.min(trip.speed,this.signalLimit(car));
      }
    }
  }
  // Follow consecutive samples in metres. Consume short junction connectors
  // without ever normalising a zero vector or interpolating through a building.
  private follow(a:Actor,amount:number,person:boolean) {
    if (!a.trip) return;
    const path=a.trip.points;
    while(amount>1e-5 && a.index<path.length) {
      const i=a.index,dx=path[i]-a.x,dz=path[i+2]-a.z,len=Math.hypot(dx,dz);
      if(len<.03) {a.index+=3;continue;}
      const d=Math.min(len,amount);
      const x=a.x+dx*d/len,z=a.z+dz*d/len;
      const y=this.world.height(x,z,a.y);
      if(!within(x,z)||!this.world.ready(x,z)||y<.05||Math.abs(y-a.y)>.90||this.world.blocked(x,z,person?.22:.69,y)) {
        a.stale=true;return;
      }
      a.x=x;a.z=z;a.y=y;
      a.yaw+=delta(a.yaw,Math.atan2(dx,dz))*Math.min(1,d/(person?.23:1.24));
      if(d===len) a.index+=3;
      amount-=d;
    }
    if(a.index>=path.length) a.stale=true;
  }
  punch(p:Pose) {
    return !!this.strikeTarget(p,2.05,1.28,false);
  }
  clearSight(p:Site&{y?:number},w:Site,d:number){
    for(let s=.6;s<d-.3;s+=.85){
      const t=s/d;
      if(this.world.blocked(lerp(p.x,w.x,t),lerp(p.z,w.z,t),.12,p.y))return false;
    }
    return true;
  }
  private pickWalker(p:Pose,range:number,cone:number):{actor:Walker;distance:number}|null {
    let actor:Walker|undefined, best=range;
    for(const w of this.people) {
      const d=distance(w,p);
      if(d>best||w.down>0||Math.abs(w.y-p.y)>1.6 || Math.abs(delta(p.yaw,aim(p,w)))>cone) continue;
      if(!this.clearSight(p,w,d))continue;
      actor=w;best=d;
    }
    return actor ? {actor,distance:best} : null;
  }
  /** Non-mutating preview of the exact actor who will be hit by strikeTarget. */
  peekTarget(p:Pose,range:number,cone:number):TargetLock|null {
    const sceneTarget=this.scene?.peek?.(p,range,cone);
    if(sceneTarget)return sceneTarget;
    const found=this.pickWalker(p,range,cone);
    if(!found)return null;
    const {actor}=found;
    return {x:actor.x,y:actor.y,z:actor.z,hostile:actor.anger>0,distance:found.distance};
  }
  strikeTarget(p:Pose,range:number,cone:number,knockdown:boolean):StrikeResult|null {
    const cause=this.scene?.strike(p,range,cone,knockdown);
    if(cause)return {...cause,legal:true};
    const found=this.pickWalker(p,range,cone);
    if (!found) return null;
    const {actor}=found;
    p.yaw=aim(p,actor);
    const ko=knockdown || actor.anger>0 || actor.flee>0;
    if(ko) {actor.down=knockdown?7:5;actor.flee=0;actor.anger=0;}
    else if((actor.trip!.id%3)===0) {actor.anger=7; actor.punch=1.1;}
    else actor.flee=4;
    return {x:actor.x,y:actor.y,z:actor.z,hostile:actor.anger>0,ko};
  }
  private floor=(x:number,z:number,hint:number)=>this.world.height(x,z,hint);
  private moveWalker(w:Walker,p:Pose,driver:Car|undefined,dt:number,harm:Damage,injure:()=>void) {
    const d=distance(w,p);
    if(w.down<=0){
      let hit:Car|undefined;
      if(driver && Math.abs(driver.speed)>3 && d<4 && Math.abs(w.y-driver.y)<1.8 && gap(driver,w.x,w.z)<.36)hit=driver;
      // Only ordinary city combis. A boarding scene or a separate trip must
      // never knock over its own queue. Reject other bridge levels first.
      if(!hit && !this.caps)for(const c of this.cars){
        if(c===driver || c.variant%8!==7 || c.speed<=3 || c.trip?.kind!=='car' || c.locked ||
           Math.abs(w.y-c.y)>1.65 || Math.abs(w.x-c.x)>4 || Math.abs(w.z-c.z)>4)continue;
        if(gap(c,w.x,w.z)<.32){hit=c;break;}
      }
      if(hit){
        const f=Math.sin(hit.yaw),z=Math.cos(hit.yaw),side=(w.x-hit.x)*z-(w.z-hit.z)*f;
        const push=clamp(hit.speed*.7,-10,10),out=Math.sign(side||1)*Math.min(4,Math.abs(push)*.58);
        w.from=hit;
        w.vx=push*f+out*z;w.vz=push*z-out*f;
        w.yaw=Math.atan2(-w.vx,-w.vz);w.down=clamp(2+Math.abs(hit.speed)*.32,3,8);w.anger=w.flee=0;
        hit.speed*=hit.variant%8===7?.94:.84;
        if(hit===driver)injure();
        else {hit.shock=6;hit.brake=true;this.incident=9;}
      }
    }
    const model=w.model;
    if (w.down>0) {
      if(w.vx || w.vz){
        const x=w.x+(w.vx??0)*dt,z=w.z+(w.vz??0)*dt;
        const y=this.world.height(x,z,w.y);
        if(Math.abs(y-w.y)<.45 && this.world.ready(x,z) && !this.world.blocked(x,z,.20,y)){
          w.x=x;w.y=y;w.z=z;
          const drag=Math.exp(-2.55*dt);w.vx=(w.vx??0)*drag;w.vz=(w.vz??0)*drag;
        }else w.vx=w.vz=0;
      }
      w.down-=dt;w.speed=0;
      if(w.down<=0) w.flee=4;
    } else if (w.anger>0 || w.flee>0) {
      const flee=w.flee>0||!!driver;
      w.anger-=dt;w.flee-=dt;w.punch-=dt;
      w.yaw=aim(w,w.from??p)+(flee?Math.PI:0);
      w.speed=flee?3.75:d>1.28?2.25:0;
      const q=along(w,w.speed*dt);
      if(!this.world.blocked(q.x,q.z,.26,w.y) && !this.hitCar(q.x,q.z,w.y,.22)) {
        const y=this.world.height(q.x,q.z,w.y);
        if(Math.abs(w.y-y)<.6 && y>.08){w.x=q.x;w.z=q.z;w.y=y;}
      } else w.speed=0;
      if(!flee && d<1.65 && w.punch<=0) {harm(.11);w.punch=1.35;}
      if(w.anger<=0 && w.flee<=0) w.stale=true;
    } else {
      const q=along(w,.65);
      const stop=d<1.15 || this.hitCar(q.x,q.z,w.y,.43) || this.scene?.blocks(q.x,q.z,w.y,.3);
      w.speed=w.stale||stop?0:w.trip!.speed;
      this.follow(w,w.speed*dt,true);
    }
    model.root.position.set(w.x,w.y,w.z);model.root.rotation.y=w.yaw;
    // Close by, each shoe finds its own step. Further off nobody can tell.
    if(model.motion)model.motion.ground=d<14?this.floor:undefined;
    model.update(dt,w.speed,w.down>0?'down':w.anger>0&&w.punch>.84?'punch':w.speed>3?'run':w.speed>.1?'walk':'idle');
  }
  // The trip driver and the other cars must agree about every contact.
  // Testing just one car's axle samples can let a nose enter the other
  // car's corner, trapping even a reversing driver on the next frame.
  private canAdvance(c:Car,x:number,z:number,yaw:number){
    const s=Math.sin(yaw),co=Math.cos(yaw),l=c.model.length*.487,w=c.model.width*.48;
    for(const other of this.cars){
      if(other===c)continue;
      const dx=other.x-x,dz=other.z-z;
      // Six metres covers the combined half diagonals of the two longest pickups.
      if(dx*dx+dz*dz>36||Math.abs(c.y-other.y)>2)continue;
      const u=Math.sin(other.yaw),v=Math.cos(other.yaw),ol=other.model.length*.487,ow=other.model.width*.48;
      const dot=Math.abs(s*u+co*v),cross=Math.abs(co*u-s*v);
      if(Math.abs(dx*s+dz*co)<l+dot*ol+cross*ow&&Math.abs(dx*co-dz*s)<w+dot*ow+cross*ol&&
         Math.abs(dx*u+dz*v)<ol+dot*l+cross*w&&Math.abs(dx*v-dz*u)<ow+dot*w+cross*l)return false;
    }
    return true;
  }
  private obstacle(c:Car,x:number,z:number,yaw:number,oldX?:number,oldZ=0,oldYaw=0) {
    for(const other of this.cars){
      if(other===c)continue;
      const separation=clearance(c,x,z,yaw,other);
      if(separation>=.025)continue;
      // A scene can put a scripted vehicle against a bumper between ticks.
      // Always allow movement away, never another step into the other car.
      if(oldX!==undefined&&separation>clearance(c,oldX,oldZ,oldYaw,other)+1e-7)continue;
      return other;
    }
  }
  private advance(c:Car,amount:number,driver?:Car,walker?:Pose) {
    while(amount>0&&!c.stale){
      const x=c.x,z=c.z,y=c.y,yaw=c.yaw,j=c.index,step=Math.min(.46,amount);
      this.follow(c,step,false);
      const radius=.44*c.model.width,reach=.49*c.model.length-radius;
      const sx=reach*Math.sin(c.yaw),sz=reach*Math.cos(c.yaw);
      const wall=this.caps&&(this.world.blocked(c.x+sx,c.z+sz,radius,c.y)||this.world.blocked(c.x-sx,c.z-sz,radius,c.y));
      const city=!this.caps;
      const hit=city&&this.obstacle(c,c.x,c.z,c.yaw,x,z,yaw);
      const foot=walker&&Math.abs(walker.y-c.y)<1.8&&gap(c,walker.x,walker.z)<.34+c.model.length*.015;
      if(wall||hit||foot||!city&&!this.canAdvance(c,c.x,c.z,c.yaw)){
        c.x=x;c.z=z;c.y=y;c.yaw=yaw;c.index=j;c.stale=!!wall;
        if(hit&&hit===driver)this.impact?.(c.speed-driver.speed*Math.cos(yaw-driver.yaw));
        c.speed=0;c.brake=true;return;
      }
      amount-=step;
    }
  }
  // A late arrival at a blocked intersection may run out of braking room.
  // Make a little space, then wait. The route cursor stays on the same leg.
  private retreat(c:Car,driver:Car,dt:number) {
    const front=(driver.x-c.x)*Math.sin(c.yaw)+(driver.z-c.z)*Math.cos(c.yaw);
    if(front<0)return false;
    const room=clearance(c,c.x,c.z,c.yaw,driver);
    // A rolled-back 46 cm substep can leave up to 48.5 cm to the bumper.
    if(room>.95||room>.5&&!(c.backUntil>this.time))return false;
    if(room>=0&&c.blockedFor<.42&&!(c.backUntil>this.time))return false;
    const speed=Math.min(1.65,Math.max(.55,(.98-room)*3));
    const point=along(c,-speed*dt);
    const y=this.world.height(point.x,point.z,c.y);
    const radius=c.model.width*.44,reach=c.model.length*.49-radius;
    if(Math.abs(y-c.y)>.45||clearance(c,point.x,point.z,c.yaw,driver)<=room||
       !this.clearCar({...point,y,yaw:c.yaw},reach,radius,c))return false;
    c.x=point.x;c.z=point.z;c.y=y;c.brake=true;c.speed=-speed;
    c.backUntil=this.time+.2;c.yieldUntil=this.time+1;
    return true;
  }
  // Back out of a blocked crossing, or ease onto the shoulder. Follow a
  // slow steering arc, and test every step against the kerb and both cars.
  private giveWay(c:Car,driver:Car,dt:number) {
    const horn=!driver.trip&&this.hornTime>0;
    if(!horn&&!driver.trip&&driver.speed===0&&!(c.yieldUntil>this.time))return false;
    const s=Math.sin(driver.yaw),co=Math.cos(driver.yaw);
    const dx=c.x-driver.x,dz=c.z-driver.z,along=dx*s+dz*co,lat=dx*co-dz*s;
    if(along<-.9||along>(horn?11:8.6)||Math.abs(lat)>3.9)return false;
    const cross=Math.sin(c.yaw-driver.yaw),dot=Math.cos(c.yaw-driver.yaw);
    const clearance=(driver.model.width+Math.abs(dot)*c.model.width+Math.abs(cross)*c.model.length)*.5+.32;
    if(Math.abs(lat)>=clearance)return false;
    const crossing=Math.abs(cross)>.48;
    const side=Math.abs(lat)>.13?Math.sign(lat):crossing?Math.sign(cross):dot<0?1:-1;
    const move=Math.min(.16,dt*(horn?2.25:1.65));
    const forward=crossing?Math.sign(side*cross):Math.sign(dot);
    const radius=c.model.width*.44,reach=c.model.length*.49-radius;
    const out=(driver.model.width+c.model.width)*.5+.36-Math.abs(lat);
    const limit=move*.68/(c.model.length*.6);
    // If the kerb or another bumper blocks this arc, try the opposite
    // gear. Commit briefly so the car cannot oscillate on a tight corner.
    const backing=c.backUntil>this.time;
    for(let pass=0;pass<(backing?1:2);pass++){
      const reverse=backing||pass>0;
      const dir=reverse?-forward:forward;
      const heading=driver.yaw+(dot<0?Math.PI:0)+side*dir*Math.sign(dot)*clamp(.54*out,-.12,.43);
      const yaw=c.yaw+(crossing?0:clamp(delta(c.yaw,heading),-limit,limit));
      const slip=side*dir*dot*clamp(out*.5,0,.34);
      const x=c.x+dir*move*Math.sin(yaw+slip),z=c.z+dir*move*Math.cos(yaw+slip);
      if(!this.clearCar({x,z,y:c.y,yaw},reach,radius,c))continue;
      if(pass)c.backUntil=this.time+.72;
      c.x=x;c.z=z;c.yaw=yaw;c.brake=true;c.speed=dir*move/dt;
      const path=c.trip!.points;
      // Do not double back to a junction just passed while making room.
      if(dir>0&&c.index<path.length&&(path[c.index]-x)*Math.sin(yaw)+(path[c.index+2]-z)*Math.cos(yaw)<0)c.index+=3;
      c.stale=c.index>=path.length;
      c.yieldTo=driver.trip?.id;c.yieldUntil=this.time+1.55;return true;
    }
    return false;
  }
  /** Speed limit before the next active red/amber traffic light stop line along the car's track. */
  private signalLimit(c:Car):number {
    const stops=c.trip?.stops, sig=this.signals;
    if(!stops||!sig?.ready||c.chase)return Infinity;
    const pts=c.trip!.points;
    let best=Infinity;
    for(let k=0;k<stops.length;k+=2) {
      const stopIdx=stops[k];
      if(stopIdx<c.index)continue;
      const lane=stops[k+1];
      const state=sig.stateOfLane(lane);
      if(state!==S_RED && state!==S_AMBER)continue;
      // Follow the track through bends. Include comfortable stopping distance at 14 m/s.
      let rem=Math.hypot(pts[c.index]-c.x,pts[c.index+2]-c.z);
      for(let i=c.index;i<stopIdx && rem<32;i+=3) {
        rem+=Math.hypot(pts[i+3]-pts[i],pts[i+5]-pts[i+2]);
      }
      if(rem>31)break;
      const bumperToLine=rem-c.model.length*.5;
      // Once the front bumper has crossed the stop line (or too close on amber to brake smoothly), clear the intersection.
      if(bumperToLine<=0 || (state===S_AMBER && bumperToLine<c.speed*c.speed/10+.7))continue;
      const room=Math.max(0,bumperToLine-.85);
      best=Math.min(room*1.35,Math.sqrt(9*room));
      break;
    }
    return best;
  }
  private moveCar(c:Car,p:Pose,driver:Car|undefined,dt:number,wanted:number,harm:Damage) {
    if(c.shock && c.shock>0){c.shock-=dt;c.brake=true;c.speed=Math.max(0,c.speed-dt*9);this.advance(c,c.speed*dt,driver,!driver&&!this.spectator?p:undefined);return;}
    const cruise=c.trip!.speed*(c.careless?1.24:1);
    const dist=distance(c,p);
    const s=Math.sin(c.yaw),z=Math.cos(c.yaw);
    let v=cruise,waiting:Car|undefined;
    const oldYaw=c.yaw;
    if(c.chase && !wanted) c.chase=false;
    const limit=this.signalLimit(c);
    v=Math.min(v,limit);
    // Stop behind a queue. Give the player time to board a slowing car.
    for (const other of this.cars) {
      if(other===c || Math.abs(other.y-c.y)>2.2) continue;
      const dx=other.x-c.x,dz=other.z-c.z;
      const forward=dx*s+dz*z,side=dx*z-dz*s;
      if(this.caps||other===driver||other.trip){
        if(dx*dx+dz*dz>22*22)continue;
        const os=Math.sin(other.yaw),oc=Math.cos(other.yaw),cross=os*z-oc*s,dot=os*s+oc*z;
        // Do not disturb a normal stop-and-go queue. At a deadlock only one
        // driver moves first. If opposing cars stay locked, both can back up.
        if(c.blockedFor>1.6&&other.trip?.kind==='car'&&dot<.68){
          // Finish one retreat even when the oncoming car starts to move.
          // Otherwise it nudges forward each time the yielding car stops.
          const yielding=dot<-.8&&c.yieldUntil>this.time&&c.yieldTo===other.trip.id;
          if(yielding||other.blockedFor>1.6&&dx*dx+dz*dz<43&&
             ((dot<-.7&&c.blockedFor>4.5)||c.trip!.id>other.trip.id))waiting=other;
        }
        if(Math.abs(cross)>.38){
          // Distances to the crossing, measured from each front bumper.
          // Once inside the intersection, finish crossing before stopping.
          const theirs=-side/cross,ours=forward+dot*theirs;
          const a=c.model.length*.5+(other.model.width+Math.abs(dot)*c.model.width)*.5/Math.abs(cross);
          const b=other.model.length*.5+(c.model.width+Math.abs(dot)*other.model.width)*.5/Math.abs(cross);
          if(ours<a-.25||ours>a+13||theirs < -b||theirs>b+15)continue;
          const arrival=(ours-a)/Math.max(c.speed,1.5),otherArrival=(theirs-b)/Math.max(other.speed,1.5);
          if(otherArrival>arrival+(other===driver ? .64 : .001)||otherArrival>2.15||(theirs>b+1&&other.speed<.5))continue;
          if(Math.abs(otherArrival-arrival)<=.001&&other!==driver&&c.trip!.id<(other.trip?.id??0))continue;
          v=Math.min(v,Math.max(0,(ours-a-.88)*1.4));
          continue;
        }
        if(Math.abs(side)>(c.model.width+other.model.width)*.5+.06)continue;
      }else if(Math.abs(side)>1.85)continue;
      if(forward<=0 || forward>16) continue;
      v=Math.min(v,Math.max(0,(forward-(c.model.length+other.model.length)*.5-1.35)*1.45));
    }
    if(this.scene)for(const h of this.scene.holds) {
      const dx=h.x-c.x,dz=h.z-c.z,front=dx*s+dz*z;
      if(front>0&&front<20&&Math.abs(dx*z-dz*s)<2.3)v=Math.min(v,Math.max(0,(front-c.model.length*.5-1.5)*1.3));
    }
    const pit=this.potholes?.aheadOf(c.x,c.y,c.z,s,z,c.model.width*.48);
    if(pit)v=Math.min(v,pit.gap<5?4.4:5.4);
    if(!this.caps && c.variant%8===7 && !c.careless) for(const w of this.people){
      const dx=w.x-c.x,dz=w.z-c.z,front=dx*s+dz*z;
      if(front>0 && front<15 && Math.abs(w.y-c.y)<1.6 && Math.abs(dx*z-dz*s)<c.model.width*.5+.36)
        v=Math.min(v,Math.max(0,(front-c.model.length*.5-.76)*1.3));
    }
    if(!this.spectator && !driver && dist<32 && Math.abs(c.y-p.y)<1.8) {
      const front=(p.x-c.x)*s+(p.z-c.z)*z;
      const across=Math.abs((p.x-c.x)*z-(p.z-c.z)*s), near=front-c.model.length*.5;
      // The player gets the horn first and time to step aside. On the
      // pavement, soon after a start or without that warning, it brakes.
      const rash=!!c.careless && c.speed>3 && this.calm<=0 && this.world.roadway?.(p.x,p.z)!==false;
      if(front>0 && across<c.model.width*.5+.55){
        if(this.time-(c.ahead??0)>3)c.hooted=undefined;
        c.ahead=this.time;
        if(rash && c.hooted===undefined && near<c.speed*2.1){
          // Too close for a fair warning: hoot and brake as hard as it can.
          c.hooted=near>c.speed*1.1?this.time:Infinity;this.onHorn?.(dist);
        }
      }
      const warned=rash && c.hooted!==undefined && this.time-c.hooted>=1;
      if(warned && front>0 && gap(c,p.x,p.z)<.34+c.model.length*.015+c.speed*dt && this.alarm<=0) {
        this.onStrike?.(c.yaw,Math.min(2.4,c.speed*.2));
        harm(clamp(c.speed*.022,.08,.48));
        this.alarm=2;this.calm=30;c.shock=5;this.incident=9;
      }
      if(!(rash && c.hooted! < Infinity) && dist<18 && front>=0&&across<c.model.width*.5+.7) v=Math.min(v,Math.max(0,(front-c.model.length*.5-1.4)*1.5));
    }
    if(c.yieldUntil>this.time)c.speed=v=0;
    c.brake=c.speed>v+.6||v===0;
    c.speed=clamp(v,Math.max(0,c.speed-dt*13),c.speed+dt*3.3);
    if(c.chase && dist<8 && this.alarm<=0 && Math.abs(c.y-p.y)<2) {harm(.14);this.alarm=2;}
    if(c.stale) c.speed=0;
    if(c.speed<.43)c.blockedFor+=dt;else c.blockedFor=0;
    if(this.caps){
      const pull=driver&&dist<12&&c.speed<2.2&&(c.blockedFor>.42||this.hornTime>0)&&
        (!c.chase||c.blockedFor>1.75)&&this.giveWay(c,driver,dt);
      const unjam=!pull&&waiting&&c.speed<.43&&this.giveWay(c,waiting,dt);
      if(!pull&&!unjam)this.advance(c,c.speed*dt);
    }else {
      const near=driver&&dist<14;
      const back=near&&this.retreat(c,driver,dt);
      const pull=!back&&limit===Infinity&&near&&this.hornTime>0&&c.speed<2.2&&this.giveWay(c,driver,dt);
      const unjam=!back&&!pull&&limit===Infinity&&waiting&&c.speed<.43&&this.giveWay(c,waiting,dt);
      if(!back&&!pull&&!unjam)this.advance(c,c.speed*dt,driver,!driver&&!this.spectator?p:undefined);
    }
    c.steering=clamp(delta(oldYaw,c.yaw)*1.55/dt,-1,1);
  }
  place(c:Car,dt:number,night:boolean) {
    if (c.speed!==0 || c.tilt===0) {
      const reach=c.model.length*.285, front=along(c,reach),rear=along(c,-reach);
      const slope=(this.world.height(front.x,front.z,c.y)-this.world.height(rear.x,rear.z,c.y))/(2*reach);
      c.tilt=lerp(c.tilt,clamp(-Math.atan(slope),-.32,.32),smooth(14,dt));
    }
    const root=c.model.root;
    root.position.set(c.x,c.y+.018,c.z);root.rotation.set(c.tilt,c.yaw,0,'YXZ');
    if(c.stunt){
      const seat=c.model.seat!;
      if(c.rider){
        c.stunt.step(dt,c.speed,c.steering,c.brake,(c.trip!.id%101)/101);
        c.rider.update(dt,c.speed,'moto',seat[1]);
      }
      const angle=c.stunt.angle, rear=c.model.wheels![2];
      // Preserve the rear hub on the slope, even while crossing a crest.
      root.translateY(rear[1]);root.translateZ(rear[2]);root.rotateX(-angle);
      root.translateZ(-rear[2]);root.translateY(-rear[1]);
      const lean=-clamp(c.steering*c.speed*.018,-.32,.32);
      root.rotateZ(lean);
      c.model.roadContact?.(angle,lean);
    }
    c.model.update(dt,c.speed,c.steering,c.brake,night);
  }
  update(p:Pose,driver:Car|undefined,dt:number,night:boolean,wanted:number,harm:Damage,injure:()=>void,low:boolean) {
    this.incident-=dt;this.time+=dt;this.calm=driver?Math.max(this.calm,5):this.calm-dt;this.low=low;this.alarm-=dt;this.hornTime-=dt;
    this.spawn(p,wanted);
    if(this.camera){
      this.camera.updateMatrixWorld();
      this.view.setFromProjectionMatrix(this.vp.multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse));
    }
    let spareCars=this.cars.length-this.maxCars;
    for(let i=this.cars.length-1;i>=0;i--) {
      const car=this.cars[i],d=distance(p,car);
      if(car===driver) continue;
      const trim=spareCars>0 && d>58 && !car.chase;
      if(!car.pinned && (trim||d>139||car.stale&&d>46) && !this.inView(car)){
        spareCars--;
        car.rider?.dispose();car.model.dispose();this.cars.splice(i,1);continue;
      }
      if(car.trip && car.trip.speed>0) this.moveCar(car,p,driver,dt,wanted,harm);
      this.place(car,dt,night);
    }
    let spare=this.people.length-this.room;
    for(let i=this.people.length-1;i>=0;i--) {
      const w=this.people[i],d=distance(w,p);
      // One too many beside a street scene: whoever is out of the picture goes home.
      const leave=spare>0&&d>14&&w.down<=0&&!!w.model.motion?.unseen;
      if(leave)spare--;
      if(leave||d>88||w.stale&&d>29) {w.model.dispose();this.people.splice(i,1);continue;}
      this.moveWalker(w,p,driver,dt,harm,injure);
    }
  }
  // Passing traffic can cross the spring arm. Avoid looking out from inside
  // another person's mesh or an opaque cabin while the camera passes through.
  clearLens(eye:T.Vector3,driver?:Car) {
    for(const car of this.cars) {
      if(car===driver)continue;
      car.model.root.visible=eye.y>car.y+2.12||eye.y<car.y-.2||
        Math.abs(eye.x-car.x)>4||Math.abs(eye.z-car.z)>4||gap(car,eye.x,eye.z)>.14;
    }
    for(const w of this.people) {
      w.model.root.visible=eye.y>w.y+1.97||eye.y<w.y|| (w.x-eye.x)**2+(w.z-eye.z)**2>.42**2;
    }
  }
  clear(keep?:Car) {
    for(const c of this.cars) if(c!==keep){c.rider?.dispose();c.model.dispose();}
    for(const w of this.people) w.model.dispose();
    this.cars.length=0;this.people.length=0;this.queue.length=0;
    if(keep)this.cars.push(keep);
    this.incident=0;this.lastPlayer=undefined;this.calm=20;
  }
}
