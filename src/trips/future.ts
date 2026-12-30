import * as T from 'three';
import type { Pose } from '../mobile/navigation';
import type { Graphics } from '../mobile/graphics';
import type { Fleet } from './moto';
import { groundY, hash } from './data';
import type { TripWorld } from './world';
import type { MobileCar } from '../mobile/models';

/** Optional speculative night. Meshes are aligned with the same local public
 * footprints. Traffic aloft has its own paths and never blocks ground lanes. */
export class Future {
  private layer=new T.Group();
  private taxi:MobileCar[]=[];
  private base=new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.89,depthWrite:false,blending:T.AdditiveBlending});
  private frame=new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.58,depthWrite:false,blending:T.AdditiveBlending});
  private traces:T.LineSegments;
  private tail:T.Mesh;
  private light=new T.PointLight(0x17e4ea,35,11,1.6);
  private glow=new T.PointLight(0xf23577,23,8,1.5);
  private lastX=Infinity;
  private lastZ=Infinity;
  constructor(private g:Graphics,private world:TripWorld,private fleet:Fleet){
    this.traces=new T.LineSegments(new T.BufferGeometry(),this.frame);
    this.traces.frustumCulled=false;
    this.tail=new T.Mesh(new T.BufferGeometry(),this.base);
    this.tail.frustumCulled=false;
    this.layer.add(this.traces,this.tail,this.light,this.glow);
    for(let n=0;n<5;n++){
      const car=fleet.car(n%2?3:0);
      this.taxi.push(car);this.layer.add(car.root);
    }
    g.root.add(this.layer);
  }
  private rebuild(x:number,z:number){
    this.lastX=x;this.lastZ=z;
    const pos:number[]=[],col:number[]=[],rgb=new T.Color();
    for(let i=0;i<this.world.data.lots.length;i++){
      const [r,,h,side]=this.world.data.lots[i];
      if(Math.abs(r[0][0]-x)>240||Math.abs(r[0][1]-z)>240)continue;
      const n=hash(i+193);
      rgb.setHex([0x1bcac4,0x3e89ff,0xe481ff,0xff3664,0x4ff3df][n%5]);
      const y=groundY+h+.21;
      const [a,b]=r[side],[c,d]=r[(side+1)%r.length];
      for(let k=0;k<3;k++){
        pos.push(a,y+k*.061,b,c,y+k*.061,d);col.push(rgb.r,rgb.g,rgb.b,rgb.r,rgb.g,rgb.b);
      }
      if(n%3===0){
        pos.push(a,y,b,a,y+6+(n%14),b);col.push(rgb.r,rgb.g,rgb.b,rgb.r,rgb.g,rgb.b);
      }
      if(n%9===1&&h>6){
        const dx=c-a,dz=d-b,len=Math.hypot(dx,dz)||1;
        for(const y0 of [2.54,2.62,2.7,2.78]){
          pos.push(a+dz/len*.8,y0+groundY,b-dx/len*.8,c+dz/len*.8,y0+groundY,d-dx/len*.8);
          col.push(rgb.r,rgb.g,rgb.b,rgb.r,rgb.g,rgb.b);
        }
      }
    }
    const o=new T.BufferGeometry();o.setAttribute('position',new T.Float32BufferAttribute(pos,3));o.setAttribute('color',new T.Float32BufferAttribute(col,3));
    this.traces.geometry.dispose();this.traces.geometry=o;
  }
  update(p:Pose,time:number,dt:number) {
    if(Math.hypot(p.x-this.lastX,p.z-this.lastZ)>62)this.rebuild(p.x,p.z);
    this.g.sun.color.setHex(0x50f4ff);
    this.light.position.set(p.x+Math.sin(p.yaw)*3,groundY+1.2,p.z+Math.cos(p.yaw)*3);
    this.glow.position.set(p.x-Math.sin(p.yaw)*1.6,groundY+1.4,p.z-Math.cos(p.yaw)*1.6);
    const pos:number[]=[],col:number[]=[],rgb=new T.Color();
    this.taxi.forEach((car,i)=>{
      const t=time*(16+i*3),heading=.32+i*1.34,s=Math.sin(heading),c=Math.cos(heading);
      const dir=(p.x*s+p.z*c),depth=(p.x*c-p.z*s);
      const u=(t+i*29)-Math.round((t+i*29-dir)/210)*210;
      const v=(i-2)*19+Math.round((depth-(i-2)*19)/130)*130;
      const x=u*s+v*c,z=u*c-v*s,y=14+i*3.6+Math.sin(.7*time+i);
      car.root.position.set(x,y,z);car.root.rotation.y=heading;car.update(dt,16+i*3,0,false,true);
      rgb.setHex(i%2?0xff5a95:0x4de6fc);
      for(const dx of [-.62,.62]){
        for(const [b,d] of [[0,0],[0,.12],[10,0],[0,.12],[10,.12],[10,0]]){
          pos.push(x-(b+1.72)*s+dx*c,y+.54+d,z-(b+1.72)*c-dx*s);
          const a=b===0?1:.025;col.push(rgb.r*a,rgb.g*a,rgb.b*a);
        }
      }
    });
    if(!this.tail.geometry.getAttribute('position')){
      this.tail.geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));this.tail.geometry.setAttribute('color',new T.Float32BufferAttribute(col,3));
    }else{
      const v=this.tail.geometry.getAttribute('position');v.array.set(pos);v.needsUpdate=true;
    }
  }
  dispose(){
    this.layer.removeFromParent();this.tail.geometry.dispose();this.traces.geometry.dispose();
    this.frame.dispose();this.base.dispose();for(const a of this.taxi)a.dispose();
  }
}
