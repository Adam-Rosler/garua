import * as THREE from 'three';
import type { AddressLayer } from '../../core/addressLayer';
import type { DoorRecord } from '../../core/addressforall';
import { staticMesh, type Edge } from './geometry';

const W = 320, H = 56;

interface Sign {
  ax: number; az: number; bx: number; bz: number; y: number; h: number;
  label: string; bg: number; fg: number; type: number;
}

function css(rgb: number) { return '#' + rgb.toString(16).padStart(6,'0'); }

/** One canvas and one draw per occupied block. Source strings go to fillText only. */
export class Signs {
  private signs: Sign[] = [];
  private plates = new Map<DoorRecord, Sign | null>();
  private revision = -1;
  constructor(private readonly addresses?: AddressLayer) {}

  number(e: Edge, a: number, b: number, y: number, h: number, d: number,
         record: DoorRecord, bg: number, fg: number) {
    if (!this.addresses) {
      if (record.num) this.board(e,a,b,y,h,d,String(record.num),bg,fg,0);
      return;
    }
    if (!record.street && !record.num) return;
    // If two component walls claim the same door, keep both unlabelled.
    this.plates.set(record, this.plates.has(record) ? null : {
      ax:e.X(a,d),az:e.Z(a,d),bx:e.X(b,d),bz:e.Z(b,d),y,h,label:'',bg,fg,type:0,
    });
  }
  private mesh?: THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>;
  private texture?: THREE.CanvasTexture;
  private canvas?: HTMLCanvasElement;

  board(e: Edge, a: number, b: number, y: number, h: number, d: number, label: string,
        bg: number, fg: number, type: number) {
    if (!label || b-a<.27 || h<.07 || this.signs.length>=140) return;
    this.signs.push({ax:e.X(a,d),az:e.Z(a,d),bx:e.X(b,d),bz:e.Z(b,d),y,h,label,bg,fg,type});
  }

  street(x: number,y: number,z: number,yaw: number,scale: number,names: string[]) {
    if(!names?.length)return;
    // Positions of the four printed blades in sign_street_name's local frame.
    for(let k=0;k<4;k++) {
      const label=names[k>>1];if(!label)continue;
      const a=yaw+(k===1?Math.PI:k===2?Math.PI/2:k===3?-Math.PI/2:0);
      const c=Math.cos(a),s=Math.sin(a);
      const px=x+(-.128*c+.055*s)*scale,pz=z+(.128*s+.055*c)*scale;
      this.signs.push({ax:px-.31*c*scale,az:pz+.31*s*scale,bx:px+.31*c*scale,bz:pz-.31*s*scale,
        y:y+((k<2?2.888:2.618)-.061)*scale,h:.125*scale,label,bg:0x125945,fg:0xf6f2df,type:0});
    }
  }

  build(parent: THREE.Object3D, _quality?: number) {
    const version = this.addresses?.revision ?? 0;
    if (this.revision === version) return;
    this.dispose();
    this.revision = version;
    const signs = this.signs.slice();
    if (this.addresses) for (const [record,plate] of this.plates) {
      if (!plate || signs.length >= 140) continue;
      const number = this.addresses.number(record);
      if (number) signs.push({ ...plate, label:String(number) });
    }
    if (!signs.length) return;
    const canvas=this.canvas=document.createElement('canvas');
    const cols=signs.length<=2?1:signs.length<=40?2:4;
    const width=W*cols,height=H*Math.ceil(signs.length/cols);
    canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d',{alpha:false})!;
    const positions:number[]=[], uv:number[]=[],idx:number[]=[];
    ctx.textAlign='center'; ctx.textBaseline='middle';
    signs.forEach((s,i) => {
      const {ax,az,bx,bz,y,h,label,bg,fg,type}=s;
      const x0=(i%cols)*W,y0=Math.floor(i/cols)*H;
      ctx.save();ctx.translate(x0,y0);
      ctx.fillStyle=css(bg);ctx.fillRect(0,0,W,H);
      ctx.fillStyle=css(fg);
      if(type%3===1) {
        ctx.globalAlpha=.75;
        ctx.fillRect(7,6,W-14,1.25);ctx.fillRect(7,H-8,W-14,1.25);
        ctx.globalAlpha=1;
      }
      const text=type%3===2?label.toLocaleUpperCase('es'):label;
      const w=Math.hypot(ax-bx,az-bz), ratio=w/h, cap=type===0?.76:.68;
      const font=type%3===1?'bold italic 38px Georgia, serif':'800 36px Arial, sans-serif';
      ctx.font=font;
      const metrics=ctx.measureText(text);
      const sx=Math.min((W-24)/Math.max(1,metrics.width),W/ratio/36*cap);
      ctx.translate(W/2,H*.53);
      ctx.scale(sx,Math.min(cap*H/36,sx*ratio*H/W*1.48));
      ctx.fillText(text,0,0);
      ctx.restore();
      positions.push(ax,y,az,bx,y,bz,bx,y+h,bz,ax,y+h,az);
      const left=(x0+2)/width,right=(x0+W-2)/width;
      const top=(y0+2)/height,btm=(y0+H-2)/height;
      uv.push(left,btm,right,btm,right,top,left,top);
      idx.push(i*4,i*4+1,i*4+2,i*4,i*4+2,i*4+3);
    });
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geo.setIndex(idx);
    const map=this.texture=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    map.flipY=false;
    map.anisotropy=2;
    const mat=new THREE.MeshBasicMaterial({map,color:0xe8e5e1});
    this.mesh=staticMesh(geo,mat) as THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>;
    this.mesh.name='Shop and street names';
    parent.add(this.mesh);
  }

  dispose() {
    this.revision = -1;
    if(!this.mesh)return;
    this.mesh.removeFromParent();this.mesh.geometry.dispose();this.mesh.material.dispose();
    this.texture?.dispose();
    // Release the backing store immediately on iOS rather than waiting for GC.
    if(this.canvas) this.canvas.width=this.canvas.height=0;
    this.mesh=undefined; this.texture=undefined; this.canvas=undefined;
  }
}
