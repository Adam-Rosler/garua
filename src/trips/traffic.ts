import { hash, project, type P2, type Ring, type Road, groundY as Y } from './data';
import type { TripWorld } from './world';
import type { Pose, Trip } from '../mobile/navigation';
import type { Car, Streets } from '../mobile/streets';
import type { MobileModels } from '../mobile/models';
import * as T from 'three';

function offset(r:Ring,j:number,d:number):P2 {
  const a=r[Math.max(0,j-1)],b=r[Math.min(r.length-1,j+1)],len=Math.hypot(b[0]-a[0],b[1]-a[1])||1;
  return [r[j][0]+d*(b[1]-a[1])/len,r[j][1]-d*(b[0]-a[0])/len];
}
/** Generate a directed lane or footpath, then fill it nearest the observer.
 * One-way roads may be split into two parallel carriageways in the map. */
function sample(r:Ring,dir:number,lat:number,at:number,t:number,x:number,z:number) {
  const points:number[]=[x,Y,z];
  let s=0;
  for(let j=at+(dir===1?1:0);j>=0&&j<r.length&&s<200;j+=dir){
    const [u,v]=offset(r,j,lat);
    const d=Math.hypot(u-x,v-z);if(d<.25)continue;
    if(s===0&&((u-x)*(r[at+1][0]-r[at][0])+(v-z)*(r[at+1][1]-r[at][1]))*dir<0)continue;
    points.push(u,Y,v);x=u;z=v;s+=d;
  }
  if(s<t)return;
  return {points:new Float32Array(points),yaw:Math.atan2(points[3]-points[0],points[5]-points[2])};
}
// Geodata splits continuous avenues at many intersections and changes of
// lane count. A driver who has only the current way stops *in* the junction.
// Extend over coincident road nodes, without treating grade crossings as turns.
type Exit={road:number;at:number;dir:1|-1};
const junction=([u,v]:P2)=>Math.round(u*100)*1e6+Math.round(v*100);
const laneOffset=(w:number)=>w<5.25?0:Math.min(w*.5-1.12,Math.max(2.04,w*.289));
class Lanes{
  private links=new Map<number,Exit[]>();
  constructor(private roads:Road[]){
    const keys=new Set<number>();
    for(const [,,,r]of roads){
      keys.add(junction(r[0]));keys.add(junction(r[r.length-1]));
    }
    roads.forEach(([,one,,r],road)=>{
      for(let at=0;at<r.length;at++){
        const k=junction(r[at]);if(!keys.has(k))continue;
        let a=this.links.get(k);if(!a)this.links.set(k,a=[]);
        if(at+1<r.length)a.push({road,at,dir:1});
        if(!one&&at>0)a.push({road,at,dir:-1});
      }
    });
  }
  path(road:number,dir:number,side:number,at:number,x:number,z:number){
    const points=[x,Y,z],lane=side===0?0:Math.sign(side);
    let length=0;
    for(let link=0;link<18&&length<244;link++){
      const [w,,name,line]=this.roads[road];
      let j=at;
      for(;j>=0&&j<line.length;j+=dir){
        const [u,v]=offset(line,j,side),d=Math.hypot(u-x,v-z);
        if(d<.22)continue;
        if(points.length===3){
          const start=line[at],end=line[at-dir];
          if((u-x)*(start[0]-end[0])+(v-z)*(start[1]-end[1])<0)continue;
        }
        points.push(u,Y,v);length+=d;x=u;z=v;
        if(length>244)break;
      }
      if(length>=244)break;
      const tail=line[j-dir],prev=line[j-dir-dir];
      if(!tail||!prev)break;
      const next=this.links.get(junction(tail));
      if(!next?.length)break;
      const ux=tail[0]-prev[0],uz=tail[1]-prev[1],n=Math.hypot(ux,uz)||1;
      let best:Exit|undefined,score=-Infinity;
      for(const opt of next){
        if(opt.road===road)continue;
        const [nw,,nn,curve]=this.roads[opt.road];
        const p=curve[opt.at+opt.dir],dx=p[0]-tail[0],dz=p[1]-tail[1];
        const dot=(dx*ux+dz*uz)/n/(Math.hypot(dx,dz)||1);
        if(dot<-.38)continue;
        const value=dot+.23*(nn===name&&name?1:0)-.026*Math.abs(nw-w);
        if(value>score){score=value;best=opt;}
      }
      if(!best)break;
      road=best.road;dir=best.dir;at=best.at;
      const [nw,one]=this.roads[road];
      const newSide=one?lane:dir===1?-1:1;
      // Move across a disappearing lane over a few metres, not sideways
      // at one shared junction coordinate.
      side=(newSide||-dir)*laneOffset(nw);
      if(points.length>6&&Math.hypot(x-points[points.length-6],z-points[points.length-4])<3.2){
        points.length-=3;x=points[points.length-3];z=points[points.length-1];
      }
      at+=dir;
    }
    if(length<102||points.length<6)return;
    return {points:new Float32Array(points),yaw:Math.atan2(points[3]-points[0],points[5]-points[2])};
  }
}
export class Traffic {
  volume=1;
  footfall=1;
  peak=false;
  private frame=0;
  private time=0;
  private next=0;
  private lanes:Lanes;
  private moto=false;
  private route:Ring;
  // Never put a parked vehicle in a turning arc or on top of the marked course.
  // A second road can cross the kerb even when the first road has room for parking.
  private parkingSpace(x:number,z:number,i:number){
    for(let n=1;n<this.route.length;n++){
      const a=this.route[n-1],b=this.route[n];
      if(x<Math.min(a[0],b[0])-4||x>Math.max(a[0],b[0])+4||
         z<Math.min(a[1],b[1])-4||z>Math.max(a[1],b[1])+4)continue;
      if(project(x,z,a,b).d<15.21)return false;
    }
    for(const k of this.world.roadsAround(x,z,12)){
      if(k===i)continue;
      const [w,,,r]=this.world.data.roads[k];
      for(let j=1;j<r.length;j++)if(project(x,z,r[j-1],r[j]).d<(w*.5+2.65)**2)return false;
    }
    return true;
  }
  constructor(private world:TripWorld,private streets:Streets){
    const id=world.ride.id;
    this.peak=id==='prado'||id==='centro';
    this.lanes=new Lanes(world.data.roads);
    this.route=world.data.routes[id].trace;
    this.moto=['carabayllo','olivos','sjl','ate','chaclacayo','trujillo'].includes(id);
    if(this.peak)this.volume=2;
    if(id==='costa')this.volume=this.footfall=0;
    if(id==='sjl'||id==='centro')this.footfall=2;
    this.setCaps(false);
  }
  get stats(){
    const traffic=this.streets.cars.filter(a=>a.trip&&a.trip.kind==='car');
    return {...this.streets.population,moving:traffic.length,
      stopped:traffic.filter(a=>Math.abs(a.speed)<1).length,
      pace:traffic.length?traffic.reduce((a,c)=>a+Math.abs(c.speed),0)/traffic.length*3.6:0};
  }
  private setCaps(low:boolean){
    this.streets.caps={
      cars:(low?[6,12,20]:[9,21,37])[this.volume],
      walkers:(low?[4,9,13]:[8,17,29])[this.footfall]
    };
  }
  change(cars:number,walk:number,peak:boolean,p:Pose,driver?:Car,low=false) {
    this.volume=cars;this.footfall=walk;this.peak=peak;
    // Keep the player's car even if the traffic study is changed on foot.
    const keep=driver??this.streets.cars.filter(c=>!c.trip).sort((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z))[0];
    this.streets.clear(keep);this.reset(p,low);
  }
  reset(p:Pose,low=false){this.next=0;this.pulse(.001,p,low);}
  pulse(dt:number,p:Pose,low:boolean){
    this.time+=dt;
    if((this.next-=dt)>0)return;
    this.setCaps(low);
    this.next=.86+hash(this.frame)%15*.013;
    const cars:Trip[]=[],people:Trip[]=[];
    const turn=++this.frame;
    for(const i of this.world.roadsAround(p.x,p.z,128)){
      const [w,one,name,r]=this.world.data.roads[i];
      if(r.length<2)continue;
      let min=130**2,j=0;
      for(let v=1;v<r.length;v++){
        const near=project(p.x,p.z,r[v-1],r[v]);
        if(near.d<min){min=near.d;j=v;}
      }
      if(!j)continue;
      const base=hash(i*47+turn*721);
      const create=(ped:boolean,dir:number,side:number,start:number,serial:number,park=false)=>{
        const seed=hash(base+serial);
        let n=j-1;
        const proj=project(p.x,p.z,r[n],r[n+1]);
        const step=start<0?-1:1;
        let rest=Math.abs(start),x=proj.x,z=proj.z;
        for(;;){
          const k=step===1?n+1:n;
          if(n<0||n+1>=r.length)return;
          const a=r[k],d=Math.hypot(a[0]-x,a[1]-z);
          if(d>rest){
            x+=(a[0]-x)*rest/d;z+=(a[1]-z)*rest/d;break;
          }
          rest-=d;x=a[0];z=a[1];n+=step;
        }
        const a=r[n],b=r[n+1],len=Math.hypot(b[0]-a[0],b[1]-a[1])||1;
        x+=side*(b[1]-a[1])/len;z-=side*(b[0]-a[0])/len;
        if(Math.hypot(p.x-x,p.z-z)>(ped?78:121))return;
        if(park&&!this.parkingSpace(x,z,i))return;
        if(!ped&&!park&&Math.abs(side)<.05&&Math.hypot(p.x-x,p.z-z)<15)return;
        const path=ped||park?sample(r,dir,side,n,ped?6:1,x,z):this.lanes.path(i,dir,side,n+(dir===1?1:0),x,z);
        if(!path)return;
        const speed=ped?(.94+seed%100*.006):park?0:
          (this.peak?(2.3+seed%47*.117):5.3+seed%76*.093);
        const variant=ped?(1+seed%24):this.moto&&seed%6===0?9:(w>=6.2&&seed%7===1?7:seed%7);
        (ped?people:cars).push({...path,kind:ped?'person':park?'parked':'car',variant,id:seed%90000,speed});
      };
      const crowded=this.volume===2&&w>=6.5;
      const stride=(crowded?8.3:this.volume===0?42:21);
      for(let s=-(crowded?12:5);s<=(crowded?12:5);s++){
        const m=s*stride+(base%27)*.5;
        if(Math.abs(m)>129)continue;
        const pos=laneOffset(w);
        create(false,1,-pos,m,s+220);
        if(w>5.25)create(false,one?1:-1,pos,m+stride*.59,s+120);
        if(w>=10.2&&one&&crowded)create(false,1,0,m+stride*.26,s+480);
        if(!one&&!this.peak&&w>8.2&&s%3===0)create(false,1,-w*.5-.16,m+4,s+890,true);
      }
      if(min>77**2||(!name&&w<5.2)||this.world.ride.id==='costa'&&name==='Circuito de Playas')continue;
      for(let s=-5;s<=5;s++){
        const pos=(s+base%17*.04)*(this.footfall===2?7.2:14.2);
        create(true,(s&1)?1:-1,w*.5+.98,pos,s+8900);
        create(true,(s&1)?-1:1,-w*.5-1.04,pos+4.4,s+2400);
      }
    }
    this.streets.enqueue([...cars,...people],p);
    // The head of a rush-hour queue brakes as the signals alternate.
    for(const c of this.streets.cars)if(c.trip?.kind==='car'&&!c.chase){
      const top=this.peak?5.6+(c.trip.id%13)*.4:5.7+(c.trip.id%57)*.095;
      const wave=this.time*.62+c.x*.032+c.z*.017;
      c.trip.speed=this.peak?Math.max(.03,top*(.65+.69*Math.sin(wave))):top;
    }
  }
}

/** Passengers actually walk to the curb-side door. The same staged actors
 * leave the vehicle at the next stop before the new fare can board. */
export class Boarding {
  private actors:{person:ReturnType<MobileModels['person']>;x:number;z:number;tx:number;tz:number;leave:boolean;delay:number}[]=[];
  private age=0;
  private count=0;
  constructor(private world:TripWorld,private scene:T.Group,private models:MobileModels){}
  start(c:Car,stage:number) {
    this.clear();
    const s=Math.sin(c.yaw),z=Math.cos(c.yaw);
    const doorX=c.x-z*(c.model.width*.5+.13),doorZ=c.z+s*(c.model.width*.5+.13);
    const entering=stage<3?2:0,leaving=stage>1?2:0;
    for(let i=0;i<leaving+entering;i++){
      const leave=i<leaving;
      const along=(leave?-1.2:1.25)*(1+i%2);
      let dx=doorX,dz=doorZ;
      for(const away of [2.55,1.7,1,.5]){
        const xx=doorX+s*along-z*away,zz=doorZ+z*along+s*away;
        if(!this.world.blocked(xx,zz,.26)){dx=xx;dz=zz;break;}
      }
      if(dx===doorX&&dz===doorZ)continue;
      const person=this.models.person(2+(stage*5+i)%22);
      person.root.visible=false;this.scene.add(person.root);
      this.actors.push({person,x:leave?doorX:dx,z:leave?doorZ:dz,tx:leave?dx:doorX,tz:leave?dz:doorZ,delay:i*.3,leave});
    }
    this.count=entering;this.age=0;
  }
  tick(dt:number) {
    this.age+=dt;
    let done=true;
    for(const a of this.actors){
      const t=(this.age-a.delay)/1.33;
      const f=Math.min(1,Math.max(0,t));
      if(t<1)done=false;
      a.person.root.visible=t>=0&&t<1;
      if(!a.person.root.visible)continue;
      a.person.root.position.set(a.x+(a.tx-a.x)*f,Y+.016,a.z+(a.tz-a.z)*f);
      a.person.root.rotation.y=Math.atan2(a.tx-a.x,a.tz-a.z);
      a.person.update(dt,1.69,'walk');
    }
    return done&&this.age>1.4;
  }
  clear(){for(const a of this.actors)a.person.dispose();this.actors.length=0;}
}
