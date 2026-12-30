import * as THREE from 'three';
import { loadGBin, type GBin } from '../../core/gbin';
import { floorIndex, Floors, type FloorSet } from '../../world/stream/floor';
import { BASE, type Materials } from './materials';
import { staticMesh } from './geometry';
import { street } from './ground';
import type { Disk, Obstacles } from './collision';

interface Place {
  id: string;
  box: number[];
  pos?: number[];
  yaw?: number;
  deck?: 'foot'|'road'|'tunnel';
  span: boolean;
}
interface LivePlace {
  floor: FloorSet|null;
  mesh: THREE.Mesh;
  owner: Floors;
  solid?: Disk;
}

function distance(p: Place,x: number,z: number) {
  const b=p.box;
  return Math.hypot(Math.max(0,b[0]-x,x-b[3]),Math.max(0,b[2]-z,z-b[5]));
}

/** The light on a surface follows the side that is seen (materials.ts), and the card tells the sides apart by the winding. A few triangles
 * in a thousand are wound against their own normal: turn those once, here, so that no pixel has to find out. */
export function wind(P: ArrayLike<number>,N: ArrayLike<number>,I: Uint16Array|Uint32Array) {
  let turned=0;
  for(let t=0;t<I.length;t+=3) {
    const a=I[t]*3,b=I[t+1]*3,c=I[t+2]*3;
    const ux=P[b]-P[a],uy=P[b+1]-P[a+1],uz=P[b+2]-P[a+2],vx=P[c]-P[a],vy=P[c+1]-P[a+1],vz=P[c+2]-P[a+2];
    if((uy*vz-uz*vy)*(N[a]+N[b]+N[c])+(uz*vx-ux*vz)*(N[a+1]+N[b+1]+N[c+1])+(ux*vy-uy*vx)*(N[a+2]+N[b+2]+N[c+2])>=0)continue;
    const k=I[t+1];I[t+1]=I[t+2];I[t+2]=k;turned++;
  }
  return turned;
}

function landmark(data: GBin) {
  const a=data.arr;
  const {base,span}=data.meta;
  const P=new Float32Array(a.pos.length);
  for(let i=0;i<P.length;i+=3) {
    P[i]=a.pos[i]*span[0]/65535+base[0];
    P[i+1]=a.pos[i+1]*span[1]/65535+base[1];
    P[i+2]=a.pos[i+2]*span[2]/65535+base[2];
  }
  wind(P,a.nrm,a.idx);
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(P,3));
  geo.setAttribute('normal',new THREE.BufferAttribute(a.nrm,3,true));
  geo.setAttribute('color',new THREE.BufferAttribute(a.col,3,true));
  geo.setAttribute('uv',new THREE.BufferAttribute(a.uv,2,true));
  geo.setAttribute('skin',new THREE.BufferAttribute(a.skin,1));
  geo.setIndex(new THREE.BufferAttribute(a.idx,1));
  return geo;
}

/** Keep stacked roads separate from the ground so a player may cross a bridge or
 * travel beneath it. The floor data for landmarks is the game's public walk mesh. */
export class Places {
  private places: Place[]=[];
  private live=new Map<Place,LivePlace>();
  private pending=new Map<Place,Promise<void>>();
  private retry=new Map<Place,{at:number;delay:number}>();
  private spans=new Floors();
  private floors=new Floors();
  private dead=false;
  private focusGen=0;
  private x=0;
  private z=0;

  constructor(private group: THREE.Object3D,private mats: Materials,private obstacles: Obstacles) {}

  async load() {
    this.places=(await loadGBin(BASE+'places.gbin',95)).meta.places;
  }

  private ensure(p: Place,priority: number) {
    if(this.live.has(p))return Promise.resolve();
    const pending=this.pending.get(p);
    if(pending)return pending;
    const task=this.make(p,priority).finally(()=>{this.pending.delete(p);});
    this.pending.set(p,task);
    return task;
  }

  private async make(p: Place,priority: number) {
    const [data,walk]=await Promise.all([
      loadGBin(BASE+'places/'+p.id+'.gbin',priority),
      p.deck?null:loadGBin('data/stream/lm/'+p.id+'_w.gbin',priority),
    ]);
    if(this.dead || distance(p,this.x,this.z)>310)return;
    // The stepped archaeological site is open terrain and can be landed on
    // from the map, just like an elevated walkway.
    const owner=p.span||p.id==='huaca_pucllana'?this.spans:this.floors;
    let mesh: THREE.Mesh;
    let floor: FloorSet|null;
    if(walk) {
      const a=walk.arr;
      const c=Math.cos(p.yaw!),s=Math.sin(p.yaw!);
      for(let i=0;i<a.pos.length;i+=3) {
        const x=a.pos[i],z=a.pos[i+2];
        a.pos[i]=c*x+s*z;a.pos[i+2]=c*z-s*x;
      }
      const leaves=data.arr.skin.includes(103);
      mesh=staticMesh(landmark(data),leaves?this.mats.objects:this.mats.architecture);
      floor=owner.add(floorIndex(a.pos,a.idx,a.ps,2),p.pos!,p.id);
    } else {
      const {geometry}=street(data,new Uint8Array(0),true);
      mesh=staticMesh(geometry,this.mats.walls);
      const indices=new Uint32Array(data.arr.idx.subarray(0,data.meta.top));
      floor=owner.add(floorIndex(data.arr.pos,indices,new Uint8Array(indices.length/3),2),[0,0,0],p.id);
    }
    mesh.name=p.id;
    // The lighthouse shaft is part of a park and has no separate building
    // record. Leave the surrounding circular plaza open.
    const solid=p.id==='faro_marina'?{x:p.pos![0],z:p.pos![2],body:2.62}:undefined;
    if(solid)this.obstacles.index(solid,true);
    this.live.set(p,{owner,floor,mesh,solid});
    this.retry.delete(p);
    this.group.add(mesh);
  }

  private remove(p: Place,d: LivePlace) {
    if(d.solid)this.obstacles.index(d.solid,false);
    d.mesh.removeFromParent();d.mesh.geometry.dispose();
    d.owner.remove(d.floor);this.live.delete(p);
  }

  private failed(p: Place,error: unknown) {
    if(this.dead)return;
    const delay=Math.min(60000,(this.retry.get(p)?.delay??2000)*2);
    this.retry.set(p,{at:performance.now()+delay,delay});
    console.warn('[mobile] Place unavailable',p.id,error);
  }

  async focus(x: number,z: number) {
    this.x=x;this.z=z;
    const gen=++this.focusGen;
    for(const [p,d] of this.live)if(distance(p,x,z)>310)this.remove(p,d);
    const near=this.places.filter(p=>distance(p,x,z)<91);
    const attempt=(list: Place[])=>Promise.all(list.map(p=>
      this.ensure(p,80).then(()=>null,error=>({p,error}))
    ));
    let misses=(await attempt(near)).filter((r): r is {p:Place;error:unknown}=>r!==null);
    if(this.dead||gen!==this.focusGen||!misses.length)return;
    await new Promise(resolve=>setTimeout(resolve,350));
    if(this.dead||gen!==this.focusGen)return;
    misses=(await attempt(misses.map(m=>m.p))).filter((r): r is {p:Place;error:unknown}=>r!==null);
    if(this.dead||gen!==this.focusGen||!misses.length)return;
    const required=misses.find(m=>distance(m.p,x,z)<5);
    if(required)throw required.error;
    for(const {p,error} of misses)this.failed(p,error);
  }

  update(x: number,z: number) {
    this.x=x;this.z=z;
    for(const [p,d] of this.live)if(distance(p,x,z)>310)this.remove(p,d);
    if(this.pending.size>=2)return;
    let candidate: Place|undefined, best=247;
    const now=performance.now();
    for(const p of this.places) {
      if(this.live.has(p)||this.pending.has(p)||(this.retry.get(p)?.at??0)>now)continue;
      const d=distance(p,x,z);
      if(d<best){candidate=p;best=d;}
    }
    if(candidate) {
      const p=candidate;
      void this.ensure(p,best<70?80:15).catch(error=>this.failed(p,error));
    }
  }

  height(x: number,z: number,ground: number,hint: number | undefined,cutout: boolean) {
    const prior=Number.isFinite(hint);
    // Without a level to start from, a terrace too low to stand under (Makaha: 1.9 m) is the floor, not a roof.
    const ceiling=prior?hint!+.89:ground+2.05;
    const floor=this.floors.y(x,ceiling,z);
    // An elevated road rather than a roof is the default landing on a span.
    const span=this.spans.y(x,prior?ceiling:1e6,z);
    const top=Math.max(floor,span);
    if(top<-1e8)return ground;
    // In authored cutouts such as the sunken amphitheatre the district raster
    // has no physical surface. Prefer the actual floor even when it is lower.
    if(cutout||(prior&&ground>ceiling))return top;
    return Math.max(ground,top);
  }

  ready(x: number,z: number) {
    for(const p of this.places) {
      if(!this.live.has(p)&&distance(p,x,z)<5)return false;
    }
    return true;
  }

  dispose() {
    this.dead=true;
    for(const [p,d] of this.live)this.remove(p,d);
  }
}
