import * as THREE from 'three';
import type { GBin } from '../../core/gbin';
import { TILE, TX0, TZ0, NTX, vnoise } from '../../world/stream/grid';
import { tint } from './geometry';

// Surface number, texture slot and tile size in metres match the desktop GBINs.
const finish = new Uint8Array([
  21, 0,1,2,3,4,8,8,9,9, 5,7,11,12,13,14,15,16,9,9,
  16,16,0,2,9,11,18,18,17,20, 21,62,12,11,19,0,0,0,0,0, 1,1,
]);
const metres = [
  4, 3.8,4.5,4.1,3.2,2.4,2,2,3.6,3.6, 2.8,3.2,4,4,3.7,6,5,3.7,4,3.5,
  4,4,4,5,4,3,3,3,3.4,1.2, 3.4,4.4,5.4,3.5,4,1,1,1,1,1, 3,3,
];
const palette = [
  0xa29a8a,0x63666b,0x737372,0x96958e,0xc2bcaf,0xb58a75,0xcfcabb,0xeeba43,0x81a452,0x789c4b,
  0xb4a995,0xc4bdb0,0x917451,0xcdad82,0x998677,0xae8964,0x6e813d,0x4e9584,0x749040,0x50803c,
  0x49847a,0xb76548,0x83827d,0xb5ab99,0x788f43,0xb78458,0x66b3be,0x5c999d,0xb0815a,0xeeb944,
  0xbab7ab,0xa0998c,0x9b8460,0x714932,0xb0a193,0,0,0,0,0,0xe6e1cf,0xf5c553,
];

function measured(s: number, rgb: number, value: number, light: number) {
  if (s>=40) return tint(rgb, 1 - value*.000004);
  if (!value || (s>6 && s!==10 && s!==11 && s!==22 && s!==23)) return tint(rgb,light);
  const r=(value>>11)*8.23, g=(value>>5&63)*4.05, b=(value&31)*8.23;
  const weight = s<4 ? .23 : .29;
  const boost = s<4 ? 0 : 26;
  const sat = Math.max(.89,Math.min(1.1,(r+g+b)/370));
  return (Math.min(255,((rgb>>16)*(1-weight)+(r+boost)*weight)*light*sat)<<16)
    | (Math.min(255,((rgb>>8&255)*(1-weight)+(g+boost)*weight)*light*sat)<<8)
    | Math.min(255,((rgb&255)*(1-weight)+(b+boost)*weight)*light*sat);
}

type Index = Uint16Array | Uint32Array;

/** A compact two-pass grid over the visible top triangles. The mesh is also the
 * height source, so neither curbs nor 3D road banking require a second raster. */
export class StreetFloor {
  private offsets = new Uint32Array(1025);
  private list: Uint32Array;
  last = -1;

  constructor(readonly x: number, readonly z: number, private p: Float32Array, private indices: Index,
              private surfaces: Uint8Array, count: number) {
    const ranges = new Uint8Array(count/3*4);
    const off=this.offsets;
    for (let i=0,k=0;i<count;i+=3,k+=4) {
      const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
      const cross=(p[b+2]-p[a+2])*(p[c]-p[a])-(p[b]-p[a])*(p[c+2]-p[a+2]);
      if (cross < 1.e-7) { ranges[k]=255; continue; }
      const i0=ranges[k]=Math.max(0,((Math.min(p[a],p[b],p[c])-x)*.25)|0);
      const i1=ranges[k+1]=Math.min(31,((Math.max(p[a],p[b],p[c])-x)*.25)|0);
      const j0=ranges[k+2]=Math.max(0,((Math.min(p[a+2],p[b+2],p[c+2])-z)*.25)|0);
      const j1=ranges[k+3]=Math.min(31,((Math.max(p[a+2],p[b+2],p[c+2])-z)*.25)|0);
      for (let j=j0;j<=j1;j++) for(let a=i0;a<=i1;a++) off[j*32+a+1]++;
    }
    for(let i=0;i<1024;i++) off[i+1]+=off[i];
    const cursor=off.slice();
    this.list=new Uint32Array(off[1024]);
    for(let i=0,k=0;i<count;i+=3,k+=4) {
      for(let j=ranges[k+2];j<=ranges[k+3];j++) for(let a=ranges[k];a<=ranges[k+1];a++) {
        this.list[cursor[j*32+a]++]=i;
      }
    }
  }

  // Motion tolerates submillimetre gaps. A baked prop must not snap up
  // onto a retaining wall just beyond the footprint of its triangle.
  at(x: number,z: number,tolerance=.00025) {
    const i=Math.max(0,Math.min(31,((x-this.x)*.25)|0));
    const j=Math.max(0,Math.min(31,((z-this.z)*.25)|0));
    const cell=j*32+i, p=this.p, idx=this.indices;
    let best=-Infinity;
    this.last=-1;
    for(let k=this.offsets[cell]; k<this.offsets[cell+1]; k++) {
      const t=this.list[k], a=idx[t]*3,b=idx[t+1]*3,c=idx[t+2]*3;
      const qx=x-p[a], qz=z-p[a+2], bx=p[b]-p[a], bz=p[b+2]-p[a+2];
      const cx=p[c]-p[a], cz=p[c+2]-p[a+2], det=bx*cz-bz*cx;
      const u=(qx*cz-qz*cx)/det, v=(bx*qz-bz*qx)/det;
      if(u< -tolerance || v< -tolerance || u+v>1+tolerance) continue;
      const h=p[a+1]+(p[b+1]-p[a+1])*u+(p[c+1]-p[a+1])*v;
      if (h>best) { best=h; this.last=this.surfaces[idx[t]]; }
    }
    return best;
  }
}

export function street(g: GBin, grid: Uint8Array, deck = false) {
  const m=g.meta, source=g.arr.pos, N=g.arr.nrm, ids=g.arr.idx as Index;
  const count=ids.length;
  const p=new Float32Array(count*3), normals=new Int8Array(count*3);
  const colors=new Uint8Array(count*3), uv=new Float32Array(count*2);
  const f=new Uint8Array(count), srf=new Uint8Array(count);
  const lut=new Uint32Array(source.length/(deck?3:4));
  const index=count<=65535?new Uint16Array(count):new Uint32Array(count);
  let nv=0, solid=count;
  const a = deck ? 0 : grid[((m.tz-TZ0)*16+8)*NTX*16+(m.tx-TX0)*16+8]*Math.PI/360;
  const sin=Math.sin(a), cos=Math.cos(a);
  for(const {surface:s,start,count:len} of m.groups) {
    const base=nv;
    if(s>=40)solid=Math.min(start,solid);
    // Reuse vertices within a surface, split shared vertices at material borders.
    for(let k=start;k<start+len;k++) {
      const id=ids[k];
      const old=lut[id];
      if(old>base) {index[k]=old-1; continue;}
      index[k]=nv;
      lut[id]=nv+1;
      const n=id*4;
      const x=deck?source[id*3]:m.ox+source[n]*m.qxz;
      const y=deck?source[id*3+1]:m.y0+source[n+1]*m.qy;
      const z=deck?source[id*3+2]:m.oz+source[n+2]*m.qxz;
      const mark=deck?0:source[n+3];
      const steep=Math.abs(N[n+1])<84;
      const paved=(s>=3&&s<=7)||s===10||s===11||s===23||s===29;
      const t=nv*3;
      p[t]=x; p[t+1]=y+(s>=40?.014:0); p[t+2]=z;
      normals[t]=N[n];normals[t+1]=N[n+1];normals[t+2]=N[n+2];
      const u=steep?(Math.abs(N[n])>Math.abs(N[n+2])?z:x):paved?x*cos-z*sin:x;
      const v=steep?-y:paved?z*cos+x*sin:z;
      uv[nv*2]=u/metres[s]; uv[nv*2+1]=v/metres[s];
      const light=steep?.81:.88+.205*vnoise(x*.085,z*.085);
      const rgb=measured(s,palette[s],mark,light);
      colors[t]=rgb>>16; colors[t+1]=rgb>>8; colors[t+2]=rgb;
      f[nv]=finish[s];srf[nv]=s;nv++;
    }
  }
  const geo=new THREE.BufferGeometry();
  const vertices=p.slice(0,nv*3);
  geo.setAttribute('position',new THREE.BufferAttribute(vertices,3));
  geo.setAttribute('normal',new THREE.BufferAttribute(normals.slice(0,nv*3),3,true));
  geo.setAttribute('color',new THREE.BufferAttribute(colors.slice(0,nv*3),3,true));
  geo.setAttribute('uv',new THREE.BufferAttribute(uv.slice(0,nv*2),2));
  geo.setAttribute('finish',new THREE.BufferAttribute(f.slice(0,nv),1));
  geo.setIndex(new THREE.BufferAttribute(index,1));
  return { geometry:geo, floor:deck?null:new StreetFloor(m.tx*TILE,m.tz*TILE,vertices,index,srf.slice(0,nv),solid) };
}
