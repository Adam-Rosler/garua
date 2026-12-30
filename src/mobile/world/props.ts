import * as THREE from 'three';
import type { GBin } from '../../core/gbin';
import { staticMesh, sectorKey, type Sector } from './geometry';
import type { HeightFn } from './buildings';
import type { Signs } from './signs';
import type { ContactLight } from './contact';
import type { Obstacles } from './collision';

// First vertex, vertex count, first index, index count, plant, radius, height.
type Model = [number,number,number,number,number,number,number];
interface Prop {
  x: number; y: number; z: number; c: number; s: number; scale: number;
  head?:string; model: Model; close?: Model; far?: Model; active?: Model;
  radius2: number; light: number; body: number; crown: number; shade: number; lamp: boolean;
}
export interface PropData {
  types: string[]; p: number[][]; names?: Record<number,string[]>;
}

interface Layout extends PropData { source?: number[]; heights?: Record<number,number> }

/** Sparse corrections are attached to the model bank. A tile can be loaded
 * before its landmark mesh, and the original row still identifies a signal. */
export function propLayout(bank: GBin,data: PropData,tile: string): Layout {
  const edit=bank.meta.placements?.[tile];
  if(!edit)return data;
  if(!edit.add.length&&!Object.values(edit.floors).includes(null))return {...data,heights:edit.floors};
  const types=data.types.slice(),p:number[][]=[],source:number[]=[],heights:number[]=[];
  for(let i=0;i<data.p.length;i++) {
    const y=edit.floors[i];
    if(y===null)continue;
    p.push(data.p[i]);source.push(i);heights.push(y);
  }
  for(const [name,x,z,yaw,scale,variant,y] of edit.add) {
    let key=types.indexOf(name);
    if(key<0)key=types.push(name)-1;
    p.push([key,x,z,yaw,scale,variant]);source.push(-1);heights.push(y);
  }
  return {types,p,source,heights,names:data.names};
}

// Tree stem and crown radii in the public vegetation manifest, before instance scale.
const trunks: Record<string,[number,number]>={
  ficus:[.51,4.775],ficus_topiary:[.088,1.083],molle_costeno:[.307,3.425],tipa:[.417,6.2],
  jacaranda:[.25,4.475],ponciana:[.268,5.2],ceibo:[.562,4.7],grevillea:[.276,2.967],
  eucalyptus:[.36,4],olive:[.484,2.767],tecoma:[.126,1.9],cypress:[.215,1.16],araucaria:[.207,3.2],
  palm_phoenix:[.5,4.27],palm_washingtonia:[.26,1.95],palm_royal:[.24,3.3],banana:[.12,1.9],young_tree:[.036,.773],
};

function obstacle(name:string) {
  if(trunks[name])return trunks[name][0];
  if(/^(street_lamp|telephone_pole|utility_pole|traffic_light_(pole|mast)|ped_signal$|sign_|umbrella|flagpole|parking_meter)/.test(name))return .11;
  if(/^(bin_|hydrant|bollard_|post_park)/.test(name))return .16;
  if(/^(kiosk_|guard_booth|fountain_)/.test(name))return .88;
  if(/^(planter_|bench_|cart_|payphone|telecom_cabinet|electric_cabinet|sculpture_plinth|totem_info)/.test(name))return .32;
  return 0;
}

/** One cutout batch per tile. Re-evaluate its LODs only as the observer crosses
 * the block, and cap the leaf budget even in the very dense gardens by the cliffs. */
export class Furniture {
  private mesh?: THREE.Mesh;
  private items: Prop[]=[];
  readonly heads: Prop[]=[];
  private sectors: Prop[][];
  private lastX=Infinity;
  private lastZ=Infinity;
  private quality=-1;

  constructor(private bank: GBin, raw: PropData,at: HeightFn,signs: Signs,tile='') {
    const data=propLayout(bank,raw,tile);
    const all: Record<string,Model>=bank.meta.models;
    const sectors:Prop[][]=[];
    for(let i=0;i<data.p.length;i++) {
      const [key,x,z,yaw,scale,variant]=data.p[i];
      const name=data.types[key];
      const model=all[name];
      if(!model)continue;
      const rise=name==='tree_grate'||name.startsWith('manhole')||name==='storm_drain'?.018:0;
      const idInFile=data.source?.[i]??i;
      const y=(data.heights?.[i]??at(x,z))+rise;
      if(name==='sign_street_name'&&data.names?.[idInFile])signs.street(x,y,z,yaw,scale,data.names[idInFile]);
      const h=model[6]*scale;
      const far=all[name+'-'];
      const radius=far?56:h>5?132:h>2.8?86:h<.3?34:name.startsWith('bench')||name.startsWith('railing')?68:47;
      const body=obstacle(name)*scale, crown=(trunks[name]?.[1]??0)*scale;
      const shade=name.startsWith('umbrella')?1.39*scale:body>0?Math.min(1.6,model[5]*scale):0;
      const p={x,y,z,c:Math.cos(yaw),s:Math.sin(yaw),scale,model,close:all[name+'+'],far,
        radius2:radius*radius,light:model[4] ? .92+((variant??0)%6)*.028 : 1,
        body,crown,shade,lamp:name.startsWith('street_lamp')};
      if(name.startsWith('traffic_light_')){
        (p as Prop).head=tile+'/'+idInFile;
        this.heads.push(p);
      }
      this.items.push(p);
      const id=sectorKey(Math.floor(x/16),Math.floor(z/16));
      (sectors[id]??=[]).push(p);
    }
    // Preserve the original LOD priority, but emit neighbours together.
    this.sectors=sectors.filter(Boolean);
  }

  index(map: Obstacles, add: boolean) {
    for(const p of this.items)if(p.body>0)map.index(p,add);
  }

  shadows(contact:ContactLight) {
    for(const p of this.items) {
      if(p.body>0)contact.cast(p.x,p.z,p.body,p.scale*p.model[6],p.crown,p.shade);
      else if(p.model[4])contact.cast(p.x,p.z,Math.min(.62,p.model[5]*p.scale),0,0,0);
      if(p.lamp)contact.light(p.x,p.z,p.model[6]*p.scale);
    }
  }

  update(x: number,z: number,group: THREE.Object3D,material: THREE.Material,q: number) {
    if(this.quality===q&&(x-this.lastX)**2+(z-this.lastZ)**2<7**2)return;
    this.quality=q;
    this.lastX=x;this.lastZ=z;
    let nv=0,ni=0,changed=false;
    let fullPlants=0,closeTrees=0;
    const range=q===0?.48:q===2?1.34:1;
    const plants=q===0?9**2:q===2?22**2:16**2;
    const close=q===0?11**2:q===2?23**2:17**2;
    for(const p of this.items) {
      const dist=(p.x-x)**2+(p.z-z)**2;
      let model: Model|undefined;
      if(dist<p.radius2*range){
        model=p.model;
        if(p.far) {
          if(dist>plants||fullPlants>32000*range)model=p.far;
          else fullPlants+=model[3];
        } else if(p.close&&dist<close&&closeTrees<46000*range){
          model=p.close;
          closeTrees+=model[3];
        }
        nv+=model[1];ni+=model[3];
      }
      if(model!==p.active){p.active=model;changed=true;}
    }
    if(!changed)return;
    this.dispose();
    if(!nv)return;
    const P=new Float32Array(nv*3), N=new Int8Array(nv*3), C=new Uint8Array(nv*3), U=new Uint16Array(nv*2);
    const skin=new Uint8Array(nv);
    const index=nv>65535?new Uint32Array(ni):new Uint16Array(ni);
    const a=this.bank.arr,src=a.pos,nrm=a.nrm,col=a.col;
    let v=0,t=0;
    const parts:Sector[]=[];
    for(const sector of this.sectors) {
      const start=t,base=v;
      for(const p of sector) {
        if(!p.active)continue;
        const [v0,n,t0,count]=p.active;
        const co=p.c,s=p.s,k=p.scale/1024,mod=p.light;
        U.set(a.uv.subarray(v0*2,(v0+n)*2),v*2);
        skin.set(a.skin.subarray(v0,v0+n),v);
        for(let w=v0*3,j=v*3;w<(v0+n)*3;w+=3,j+=3) {
          P[j]=p.x+(co*src[w]+s*src[w+2])*k;
          P[j+1]=p.y+src[w+1]*k;
          P[j+2]=p.z+(co*src[w+2]-s*src[w])*k;
          N[j]=co*nrm[w]+s*nrm[w+2];N[j+1]=nrm[w+1];N[j+2]=co*nrm[w+2]-s*nrm[w];
          C[j]=Math.min(255,col[w]*mod);C[j+1]=Math.min(255,col[w+1]*mod);C[j+2]=Math.min(255,col[w+2]*mod);
        }
        for(let i=t0;i<t0+count;i++)index[t++]=a.idx[i]+v;
        v+=n;
      }
      if(start<t)parts.push({start,end:t,box:new THREE.Box3().setFromArray(P.subarray(base*3,v*3))});
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.BufferAttribute(P,3));
    g.setAttribute('normal',new THREE.BufferAttribute(N,3,true));
    g.setAttribute('color',new THREE.BufferAttribute(C,3,true));
    g.setAttribute('uv',new THREE.BufferAttribute(U,2,true));
    g.setAttribute('skin',new THREE.BufferAttribute(skin,1));
    g.setIndex(new THREE.BufferAttribute(index,1));
    this.mesh=staticMesh(g,material,parts);
    this.mesh.name='Street furniture and vegetation';
    this.mesh.renderOrder=1;
    group.add(this.mesh);
  }

  dispose() {
    if(this.mesh) {
      this.mesh.removeFromParent();this.mesh.geometry.dispose();this.mesh=undefined;
    }
  }
}
