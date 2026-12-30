import * as T from 'three';
import { loadGBin, type GBin } from '../core/gbin';
import { Batch, staticMesh } from '../mobile/world/geometry';
import { building, footprint, hits, type Block } from '../mobile/world/buildings';
import { Materials } from '../mobile/world/materials';
import { Furniture, type PropData } from '../mobile/world/props';
import { Obstacles } from '../mobile/world/collision';
import { Signs } from '../mobile/world/signs';
import { type District, type Ground, type P2, type Ride, groundY as Y, project } from './data';
import { anchorRing, lotAt, pave, pothole, silhouette, stripes, type RecordAt } from './scenery';
import { landmark } from './landmarks';

const key=(i:number,j:number)=>i+j*4096;
const index=(x:number,z:number)=>key(Math.floor(x/128),Math.floor(z/128));
const altitude=()=>Y;
type Strip=[P2,P2,number,number,number,number,boolean];
type Cell={
  x:number;z:number;ground?:Ground; land:Block[]; lots:number[]; edges:Strip[]; roads:number[];
  holes:[number,number,number][];props:PropData;
};
/** The trees of the Ultra level: they stand where the map puts them and are drawn by the kit. */
export interface Woods {owns(type:string):boolean;plants(data:PropData,at:(x:number,z:number)=>number):{dispose():void}}
type Stream={
  object:T.Group;level:number;cell:Cell;signs?:Signs;furniture?:Furniture;trunks?:Furniture;woods?:{dispose():void};
  lotRecords:RecordAt[];
};

export class TripWorld {
  private cells=new Map<number,Cell>();
  private near=new Map<number,Stream>();
  private mats=new Materials();
  private obstacles=new Obstacles();
  private woods?:Woods;
  /** how far whole houses and their outlines reach, in metres */
  private reach=[130,270];
  private lastX=Infinity;
  private lastZ=Infinity;
  private quality=-1;
  private pending:{id:number;cell:Cell;level:number;d:number}[]=[];
  private paints=new Map<string,T.Material>();
  private shadows=new Map<string,T.Texture>();
  readonly group=new T.Group();
  readonly data:District;
  readonly landmarks:T.Group[]=[];
  private constructor(scene:T.Group,private packet:GBin,private bank:GBin,readonly ride:Ride,readonly future:boolean){
    const d=this.data=packet.meta as District;
    scene.add(this.group);
    const cell=(id:number)=>{
      let c=this.cells.get(id);
      if(!c){
        const j=Math.round(id/4096),i=id-j*4096;
        c={x:i*128+64,z:j*128+64,land:[],lots:[],roads:[],edges:[],holes:[],props:{types:d.props.types,p:[],names:{}}};
        this.cells.set(id,c);
      }
      return c;
    };
    for(const g of d.ground){
      const c=cell(key(g[0],g[1]));c.ground=g;
      for(const [use,poly,...holes]of g[2])if(use===21)c.land.push(footprint({poly,holes}));
    }
    for(let n=0;n<d.lots.length;n++) {
      // Use the authored monument and its own bounds instead of a generic
      // office on the matching footprint. Preserve other directory indices.
      if(d.monumentLots?.includes(n))continue;
      const [poly,,,,,holes]=d.lots[n];
      const b=footprint({poly,holes});
      this.obstacles.index(b,true);
      cell(index((b.x0+b.x1)*.5,(b.z0+b.z1)*.5)).lots.push(n);
    }
    for(const a of d.models){
      const [id,x,z,w,depth,h,yaw]=a,model=landmark(id,w,depth,h);
      model.position.set(x,Y,z);model.rotation.y=yaw;
      this.obstacles.index(footprint({poly:anchorRing(a)}),true);
      this.landmarks.push(model);this.group.add(model);
    }
    for(let i=0;i<d.props.p.length;i++){
      const p=d.props.p[i];
      const c=cell(index(p[1],p[2])),names=d.props.names?.[i];
      if(names)c.props.names![c.props.p.length]=names;
      c.props.p.push(p);
    }
    for(let i=0;i<d.roads.length;i++){
      const [w,one,name,r]=d.roads[i];let full=0;
      for(let j=1;j<r.length;j++)full+=Math.hypot(r[j][0]-r[j-1][0],r[j][1]-r[j-1][1]);
      let offset=0;
      const ids=new Set<number>();
      for(let j=1;j<r.length;j++){
        const [x,z]=r[j-1],[u,v]=r[j],l=Math.hypot(u-x,v-z),pieces=Math.ceil(l/24);
        for(let t=0;t<pieces;t++){
          const point=(k:number):P2=>[x+(u-x)*k/pieces,z+(v-z)*k/pieces];
          const a=point(t),b=point(t+1),id=index((a[0]+b[0])/2,(a[1]+b[1])/2);
          cell(id).edges.push([a,b,w,one,offset+l*t/pieces,full,!!name&&w>5.6]);
          ids.add(id);
        }
        offset+=l;
      }
      for(const id of ids)cell(id).roads.push(i);
    }
    for(const p of d.pits)cell(index(p[0],p[1])).holes.push(p);
  }
  static async load(root:T.Group,ride:Ride,quality:number,future:boolean){
    const [data,props]=await Promise.all([loadGBin('mobile/trips/'+ride.area+'.gbin',12),loadGBin('mobile/world/props.gbin',11)]);
    if(data.meta.id!==ride.area||!data.meta.routes[ride.id])throw Error('Invalid district map');
    const world=new TripWorld(root,data,props,ride,future);
    await world.mats.prepare(quality);
    return world;
  }
  /** Build every block again with the trees and the range of another level. */
  dressing(woods?:Woods,reach=[130,270]){
    this.woods=woods;this.reach=reach;
    for(const t of this.near.values())this.drop(t);
    this.near.clear();this.lastX=Infinity;
  }
  ready(x:number,z:number){return Number.isFinite(x)&&Number.isFinite(z);}
  height(x:number,z:number,hint?:number){
    const cell=this.cells.get(index(x,z));
    if(!cell)return 0;
    for(const b of cell.land)if(hits(b,x,z,.012))return Y;
    return 0;
  }
  blocked(x:number,z:number,r:number){
    return Math.abs(x)>this.data.w-r||Math.abs(z)>this.data.h-r||!this.height(x,z)||this.obstacles.blocked(x,z,r);
  }
  get visible(){return this.near.size;}
  roadsAround(x:number,z:number,radius=135) {
    const r=new Set<number>();
    for(let j=Math.floor((z-radius)/128);j<=Math.floor((z+radius)/128);j++)
      for(let i=Math.floor((x-radius)/128);i<=Math.floor((x+radius)/128);i++)
        for(const ri of this.cells.get(key(i,j))?.roads??[])r.add(ri);
    return r;
  }
  nearRoad(x:number,z:number,named=false){
    let best=Infinity,px=0,pz=0,yaw=0,name='',width=0,road=-1;
    for(const i of this.roadsAround(x,z,named?140:72)){
      const [w,,n,pts]=this.data.roads[i];
      if(named&&!n)continue;
      for(let j=1;j<pts.length;j++){
        const a=project(x,z,pts[j-1],pts[j]);
        if(a.d<best) {best=a.d;name=n;px=a.x;pz=a.z;yaw=a.yaw;width=w;road=i;}
      }
    }
    return {x:px,z:pz,y:Y,distance:Math.sqrt(best),name,yaw,width,road};
  }
  /** Pick a lane with clearance along the entire car, including both ends.
   * The nearest segment can be a dead end or blocked by a parked vehicle. */
  arrival(x:number,z:number,radius=100){
    const candidates:ReturnType<TripWorld['nearRoad']>[]=[];
    for(const road of this.roadsAround(x,z,radius)){
      const [width,,name,line]=this.data.roads[road];
      if(width<2.8)continue;
      for(let k=1;k<line.length;k++){
        const p=project(x,z,line[k-1],line[k]);
        if(p.d>radius*radius)continue;
        for(const step of [0,4,-4,10,-10]){
          const u=p.x+Math.sin(p.yaw)*step,v=p.z+Math.cos(p.yaw)*step;
          const a=project(u,v,line[k-1],line[k]);
          const distance=Math.hypot(x-a.x,z-a.z);
          if(distance<=radius)candidates.push({x:a.x,z:a.z,y:Y,distance,name,yaw:a.yaw,width,road});
        }
      }
    }
    candidates.sort((a,b)=>a.distance-b.distance||b.width-a.width);
    return candidates.find(a=>[0,1.55,-1.55,2.6,-2.6].every(t=>
      !this.blocked(a.x+Math.sin(a.yaw)*t,a.z+Math.cos(a.yaw)*t,1.13)));
  }
  nearbyDoor(x:number,z:number) {
    let closest=3.3**2,door:RecordAt|undefined;
    for(const t of this.near.values()) {
      if(Math.abs(x-t.cell.x)>140||Math.abs(z-t.cell.z)>140)continue;
      for(const b of t.lotRecords){
        const p=b.poly[b.front],q=b.poly[(b.front+1)%b.poly.length];
        const d=((p[0]+q[0])*.5-x)**2+((p[1]+q[1])*.5-z)**2;
        if(d<closest){door=b;closest=d;}
      }
    }
    return door;
  }
  bump(x:number,z:number,yaw:number) {
    const si=Math.sin(yaw),co=Math.cos(yaw);
    const c=this.cells.get(index(x,z));
    if(!c)return;
    for(const h of c.holes){
      const dx=x-h[0],dz=z-h[1];
      if(Math.abs(dx)>2||Math.abs(dz)>2)continue;
      if(Math.abs(Math.abs(co*dx-si*dz)-.65)<h[2]+.09&&Math.abs(si*dx+co*dz)<h[2]*.78+.24)return h;
    }
  }
  private street(c:Cell){
    const x=Math.floor(c.x/512)*512,z=Math.floor(c.z/512)*512,id=x+','+z;
    const data=this.packet.arr[id] as Uint8Array|undefined;
    if(!this.paints.has(id)){
      const texture=new T.DataTexture(data??new Uint8Array(1),data?512:1,data?512:1,T.RedFormat);
      texture.minFilter=texture.magFilter=T.LinearFilter;texture.needsUpdate=true;
      this.shadows.set(id,texture);
      this.paints.set(id,this.mats.street(texture,x,z));
    }
    return this.paints.get(id)!;
  }
  private build(c:Cell,level:number,q:number){
    const object=new T.Group(),g=new Batch(),b=new Batch(),signs=new Signs();
    const t:Stream={cell:c,object,level,lotRecords:[]};
    if(c.ground)pave(g,c.ground);
    for(const e of c.edges)stripes(g,...e);
    for(const h of c.holes)pothole(g,...h);
    for(const i of c.lots){
      const record=lotAt(this.data.id,this.ride.id==='costa'?'Barranco':this.ride.name,i,this.data.lots[i],this.future,this.data);
      if(level===2) {
        building(b,record,altitude,signs);
        t.lotRecords.push(record);
      } else silhouette(b,record);
    }
    if(level===2){
      t.signs=signs;
      const kit=this.woods,part=(mine:boolean):PropData=>{
        const names:Record<number,string[]>={},p=c.props.p.filter(a=>kit!.owns(c.props.types[a[0]])===mine);
        let n=0;c.props.p.forEach((a,i)=>{if(kit!.owns(c.props.types[a[0]])!==mine)return;const s=c.props.names?.[i];if(s)names[n]=s;n++;});
        return {types:c.props.types,p,names};
      };
      t.furniture=new Furniture(this.bank,kit?part(false):c.props,altitude,signs);
      t.furniture.index(this.obstacles,true);
      if(kit){t.trunks=new Furniture(this.bank,part(true),altitude,signs);t.trunks.index(this.obstacles,true);}
      signs.build(object,q);
    }
    if(g.idx.length)object.add(staticMesh(g.geometry(),this.street(c)));
    if(b.idx.length)object.add(staticMesh(b.geometry(),this.mats.walls));
    t.woods=this.woods?.plants(c.props,altitude);
    this.group.add(object);
    return t;
  }
  private drop(t:Stream){
    t.furniture?.index(this.obstacles,false);
    t.trunks?.index(this.obstacles,false);t.woods?.dispose();
    t.furniture?.dispose();t.signs?.dispose();
    t.object.removeFromParent();
    for(const item of t.object.children)if(item instanceof T.Mesh)item.geometry.dispose();
  }
  update(x:number,z:number,q:number,immediate=false) {
    const quick=immediate||Math.hypot(x-this.lastX,z-this.lastZ)>77;
    if(quick||q!==this.quality||(x-this.lastX)**2+(z-this.lastZ)**2>9**2){
      this.lastX=x;this.lastZ=z;this.quality=q;this.pending.length=0;
      for(const [id,c] of this.cells) {
        // Distance to the nearest point of a block, so a turn at a tile edge
        // pulls both adjoining blocks before the vehicle can reach them.
        const d=Math.hypot(Math.max(0,Math.abs(x-c.x)-64),Math.max(0,Math.abs(z-c.z)-64));
        const old=this.near.get(id);
        const detail=(q===0?71:q===1?100:this.reach[0])+(old?.level===2?19:0);
        const level=d>this.reach[1]+(old?22:0)?0:d<detail?2:1;
        if(!level&&old){this.drop(old);this.near.delete(id);}
        if(level&&level!==old?.level)this.pending.push({id,cell:c,d,level});
      }
      this.pending.sort((a,b)=>a.d-b.d);
    }
    let refresh=quick;
    const start=performance.now();
    while(this.pending.length&&(quick||this.pending[0].d<20||performance.now()-start<3.2)){
      const {id,cell,level}=this.pending.shift()!;
      const prev=this.near.get(id);if(prev)this.drop(prev);
      this.near.set(id,this.build(cell,level,q));
      refresh=true;
    }
    for(const a of this.landmarks)a.visible=Math.hypot(x-a.position.x,z-a.position.z)<475;
    const local=this.mats.local,draw=local.begin(x,z,refresh);
    for(const t of this.near.values())if(t.furniture){
      if(draw)t.furniture.shadows(local);
      t.furniture.update(x,z,t.object,this.mats.objects,q);
    }
  }
  dispose() {
    for(const t of this.near.values())this.drop(t);
    this.near.clear();this.group.removeFromParent();
    for(const model of this.landmarks)model.traverse(item=>{
      if(item instanceof T.Mesh) {
        item.geometry.dispose();
        for(const material of [item.material].flat())material.dispose();
      }
    });
    for(const p of this.paints.values())p.dispose();
    for(const t of this.shadows.values())t.dispose();
    this.mats.dispose();
  }
}
