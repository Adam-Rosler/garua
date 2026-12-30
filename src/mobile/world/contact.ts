import * as THREE from 'three';
import { vnoise } from '../../world/stream/grid';

// Additional high-frequency soft contact lighting around the player. Updating
// the two channels with prefiltered stamps avoids extra geometry and draw calls.
const N=768, COVER=96, PX=N/COVER, SIDE=96;
function stamp(crown: boolean) {
  const out=new Uint8Array(SIDE*SIDE);
  for(let j=0;j<SIDE;j++)for(let i=0;i<SIDE;i++){
    const x=(i+.5)*2/SIDE-1,z=(j+.5)*2/SIDE-1;
    const r=Math.hypot(x,z);
    if(crown) {
      const leaf=.34*vnoise(x*19,z*19)+.38*vnoise(x*7,z*7)+.28*vnoise(x*3,z*3);
      const edge=Math.max(0,Math.min(1,(.68-r+.47*leaf)*3.3));
      out[j*SIDE+i]=Math.min(255,255*edge*Math.max(0,(leaf-.15)*2));
    } else out[j*SIDE+i]=255*Math.max(0,1-r*r)**2;
  }
  return out;
}

export class ContactLight {
  private data=new Uint8Array(N*N*2);
  private soft=stamp(false);
  private crown=stamp(true);
  readonly map=new THREE.DataTexture(this.data,N,N,THREE.RGFormat);
  readonly origin=new THREE.Vector2(Infinity,Infinity);
  constructor() {
    this.map.magFilter=THREE.LinearFilter;
    this.map.minFilter=THREE.LinearMipmapLinearFilter;
    this.map.generateMipmaps=true;
    this.map.needsUpdate=true;
  }

  begin(x:number,z:number,force=false) {
    const u=Math.round(x/12)*12-COVER*.5,v=Math.round(z/12)*12-COVER*.5;
    if(!force&&this.origin.x===u&&this.origin.y===v)return false;
    this.origin.set(u,v);
    this.data.fill(0);
    this.map.needsUpdate=true;
    return true;
  }

  private mark(x:number,z:number,r:number,a:number,t=this.soft,channel=0) {
    const x0=Math.max(0,Math.ceil(x-r)),z0=Math.max(0,Math.ceil(z-r));
    const x1=Math.min(N-1,Math.floor(x+r)),z1=Math.min(N-1,Math.floor(z+r));
    const f=(SIDE-1)/(r*2);
    for(let j=z0;j<=z1;j++) {
      const offset=((j-z+r)*f|0)*SIDE;
      for(let i=x0;i<=x1;i++) {
        const k=(j*N+i)*2+channel,amount=t[offset+((i-x+r)*f|0)]*a;
        if(this.data[k]<amount)this.data[k]=amount;
      }
    }
  }

  light(wx:number,wz:number,h:number) {
    const x=(wx-this.origin.x)*PX-.5,z=(wz-this.origin.y)*PX-.5;
    this.mark(x,z,Math.min(9,h*1.13)*PX,.9,this.soft,1);
  }

  cast(wx:number,wz:number,r:number,h:number,crown:number,shade:number) {
    const x=(wx-this.origin.x)*PX-.5,z=(wz-this.origin.y)*PX-.5;
    if(x<-96||z<-96||x>N+96||z>N+96)return;
    const footprint=Math.max(.43,r*1.54)*PX;
    this.mark(x,z,footprint,.99);
    this.mark(x,z,footprint*2.25,.46);
    if(h>.3) {
      const rise=(crown>0?.64:.83)*h*PX;
      const dx=rise*.63,dz=-rise*.48;
      const width=Math.max(1.65,Math.min(.42,r)*PX+.7);
      const steps=Math.ceil((Math.abs(dx)+Math.abs(dz))/(width*.88));
      for(let i=0;i<steps;i++) {
        const u=i/steps;
        this.mark(x+u*dx,z+u*dz,width*(1+u*.75),.63-.24*u);
      }
      if(crown>.27) {
        this.mark(x+dx,z+dz,crown*PX*1.17,.91,this.crown);
        this.mark(x+dx*.64,z+dz*.64,crown*PX*1.39,.44);
      } else if(shade>.3) {
        this.mark(x+dx,z+dz,shade*PX*1.35,.95);
      }
    }
  }
}
