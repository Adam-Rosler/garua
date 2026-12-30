import * as THREE from 'three';
import { loadGBin, type GBin } from '../../core/gbin';
import { TX0, TX1, TZ0, TZ1, tidx } from '../../world/stream/grid';
import { Batch, staticMesh, tint, type Ring, type Sector } from './geometry';
import { BASE, Materials, mapTexture } from './materials';

export const districtKey = (x: number, z: number) => Math.floor(x/512)+'_'+Math.floor(z/512);

function surfaceColor(s: number) {
  if (s===1||s===2||s===3||s===22) return 0x696866;
  if (s===8||s===9||s===18||s===19||s===24||s===33) return 0x739445;
  if (s===16) return 0x696f38;
  if (s===13||s===14||s===15||s===32) return 0xb69470;
  return 0xb1aa96;
}

/** An 8 m preview around the ring of active 128 m tiles, with the actual block
 * outlines and roof heights. Swapping one tile only changes its index range. */
export class District {
  readonly x: number; readonly z: number;
  readonly mesh: THREE.Mesh;
  private shadow?: THREE.Texture;
  private painted?: THREE.MeshLambertMaterial;
  private offsets: number[]=[];
  private bounds: THREE.Box3[]=[];
  private visible: Sector[]=[];
  private indices: Uint32Array;
  private mask=-1;

  constructor(private data: GBin, private mats: Materials, x: number,z: number) {
    this.x=x; this.z=z;
    const b=new Batch(),vertices:number[]=[];
    for(let k=0;k<16;k++) {
      vertices.push(b.p.length);
      this.offsets.push(b.idx.length);
      const tx=x/128+(k&3), tz=z/128+(k>>2);
      if(tx<TX0||tx>TX1||tz<TZ0||tz>TZ1)continue;
      this.build(b,k);
    }
    this.offsets.push(b.idx.length);
    this.indices=new Uint32Array(b.idx);
    const geo=b.geometry();
    geo.index!.setUsage(THREE.DynamicDrawUsage);
    const p=geo.attributes.position.array;
    for(let i=0;i<16;i++)this.bounds.push(new THREE.Box3().setFromArray(p.subarray(vertices[i],vertices[i+1])));
    this.mesh=staticMesh(geo,mats.walls,this.visible);
    this.mesh.name='Lima skyline';
    this.mesh.renderOrder=4;
  }

  get street() {
    // Distant skyline sectors only need the height and silhouette preview.
    if(!this.data.meta.shadows)return this.mats.walls;
    if(!this.painted){
      this.shadow=mapTexture('zones/'+districtKey(this.x,this.z)+'.webp');
      this.painted=this.mats.street(this.shadow,this.x,this.z);
    }
    return this.painted;
  }

  static async load(x: number,z: number,mats: Materials,priority: number) {
    const data=await loadGBin(BASE+'zones/'+districtKey(x,z)+'.gbin',priority);
    return new District(data,mats,Math.floor(x/512)*512,Math.floor(z/512)*512);
  }

  private build(b: Batch,k: number) {
    const {h,s,offsets,blocks:r}=this.data.arr;
    const u=(k&3)*16, v=(k>>2)*16;
    for(let j=0;j<=16;j++)for(let i=0;i<=16;i++){
      const p=(v+j)*65+u+i, x=this.x+(u+i)*8,z=this.z+(v+j)*8;
      const n=b.finish.length;
      b.vertex(x,h[p]*.05-.2,z,0,1,0,surfaceColor(s[p]));
      if(i&&j)b.idx.push(n-18,n-1,n,n,n-17,n-18);
    }
    for(let t=offsets[k];t<offsets[k+1];){
      const count=r[t++],y=r[t++]*.05,height=r[t++]*.05,fl=r[t++];
      const rgb=(r[t++]<<16)|(r[t++]<<8)|r[t++], roof=y+height;
      const ring: Ring=[];
      for(let i=0;i<count;i++)ring.push([r[t++]*.5,r[t++]*.5]);
      for(let i=0,j=count-1;i<count;j=i++) {
        const [x,z]=ring[j],[x1,z1]=ring[i];
        const len=Math.hypot(x1-x,z1-z);
        if(len<.02)continue;
        b.wall(x,z,x1,z1,y-2,roof,(z-z1)/len,(x1-x)/len,rgb,
          len>2?32:63,Math.round(len/3.4),fl,tint(rgb,.71));
      }
      b.roof(ring,[],roof,tint(rgb,.83),63);
    }
  }

  height(x: number,z: number) {
    const fx=Math.max(0,Math.min(63.999,(x-this.x)*.125)), fz=Math.max(0,Math.min(63.999,(z-this.z)*.125));
    const i=fx|0,j=fz|0,u=fx-i,v=fz-j;
    const o=j*65+i, h=this.data.arr.h;
    return ((h[o]*(1-u)+h[o+1]*u)*(1-v)+(h[o+65]*(1-u)+h[o+66]*u)*v)*.05;
  }

  reveal(x: number,z: number,near: Map<number,unknown>) {
    let mask=0;
    for(let k=0;k<16;k++) {
      const tx=this.x/128+(k&3),tz=this.z/128+(k>>2);
      if(!near.has(tidx(tx,tz)) && (tx*128+64-x)**2+(tz*128+64-z)**2<365*365)mask|=1<<k;
    }
    if(mask===this.mask)return;
    this.mask=mask;
    const geo=this.mesh.geometry, target=geo.index!;
    let n=0;
    this.visible.length=0;
    for(let k=0;k<16;k++)if(mask&(1<<k)) {
      const part=this.indices.subarray(this.offsets[k],this.offsets[k+1]);
      if(!part.length)continue;
      this.visible.push({box:this.bounds[k],start:n,end:n+part.length});
      target.array.set(part,n);
      n+=part.length;
    }
    target.clearUpdateRanges();
    if(n)target.addUpdateRange(0,n);
    target.needsUpdate=true;
    geo.setDrawRange(0,n);
    this.mesh.visible=n>0;
  }

  releaseShadow(){this.shadow?.dispose();}
  dispose() {
    this.mesh.removeFromParent(); this.mesh.geometry.dispose();
    this.releaseShadow();
    this.painted?.dispose();
  }
}
