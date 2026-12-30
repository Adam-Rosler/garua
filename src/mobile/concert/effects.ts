import * as T from 'three';
import type {P3} from '../../game/types';
import type {Performer} from './performer';

type Lamp={pos:P3;color:P3;dir?:P3;inner?:number;outer?:number};
const axis=new T.Vector3(0,-1,0);
const dummy=new T.Object3D(),beam=new T.Vector3(),tint=new T.Color(),pos=new T.Vector3();
const palette=[0xffc861,0x6feeff,0xff69aa,0xfff5cf,0xff9047];

// The eight moving lamps share one draw. Project each lamp's falloff onto
// the cast once per person instead of eight dynamic lights per city pixel.
export class Effects{
  private lamps:Lamp[]=[];
  readonly lights={
    add:(lamp:Lamp)=>{this.lamps.push(lamp);return lamp;},
    remove:(lamp:Lamp)=>{this.lamps=this.lamps.filter(l=>l!==lamp);},
  };
  private cones:T.InstancedMesh;
  private paper:T.InstancedMesh;
  private launches:{origin:P3;scale:number;side:number}[]=[];
  private age=10;
  constructor(scene:T.Scene,low:boolean,private reduced:boolean){
    const shape=new T.CylinderGeometry(.069,.83,1,14,5,true).translate(0,-.5,0);
    const points=shape.getAttribute('position'),brightness=new Float32Array(points.count*3);
    for(let j=0;j<points.count;j++)brightness.fill((1+points.getY(j))**1.6,j*3,j*3+3);
    shape.setAttribute('color',new T.BufferAttribute(brightness,3));
    const shafts=new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.208,
      depthWrite:false,blending:T.AdditiveBlending,side:T.FrontSide});
    this.cones=new T.InstancedMesh(shape,shafts,8);
    const n=low||reduced?68:168;
    this.paper=new T.InstancedMesh(new T.PlaneGeometry(.027,.074),
      new T.MeshBasicMaterial({side:T.DoubleSide}),n);
    for(let i=0;i<n;i++)this.paper.setColorAt(i,tint.setHex(palette[i%palette.length]));
    for(const m of [this.cones,this.paper]){
      m.frustumCulled=false;
      m.visible=false;
      scene.add(m);
    }
  }
  burst=(_type:string,origin:P3,{scale,dir}:{scale:number;dir:P3})=>{
    if(this.age>0)this.launches.length=0;
    this.age=0;
    this.launches.push({origin,scale,side:Math.sign(dir[2])});
  };
  private confetti(dt:number){
    const cloud=this.paper,t=this.age+=dt;
    cloud.visible=t<3.9&&!!this.launches.length;
    if(!cloud.visible)return;
    const count=cloud.instanceMatrix.count;
    let n=0;
    for(let i=0;i<count;i++){
      const {origin,scale,side}=this.launches[i%this.launches.length];
      const u=t-.18*(i%12)/12;
      if(u<0)continue;
      // Drag slows the ascent. After the apex each strip flutters down.
      const air=(1-Math.exp(-2.35*u))/2.35;
      const y=(6.8+4.12*(i%17)/17)*air-1.47*u;
      if(y<-.39)continue;
      const strength=(this.reduced?.66:1)*(.87+.14*scale);
      dummy.position.set(origin[0]+(1.54+Math.cos(i*37)*2.3)*air+.13*u*Math.sin(u*4+i),
        origin[1]+strength*y,origin[2]+side*(3.44+Math.sin(i*19)*3.28)*air+.115*u*Math.cos(u*5+i));
      dummy.rotation.set(u*(5+i%4)+i,u*9-i,i+u*4);
      dummy.scale.setScalar(.73+.45*(i%7)/7);
      dummy.updateMatrix();cloud.setMatrixAt(n++,dummy.matrix);
    }
    cloud.count=n;cloud.instanceMatrix.needsUpdate=true;
  }
  update(dt:number,actors:Set<Performer>){
    let n=0;
    for(const lamp of this.lamps){
      if(!lamp.dir)continue;
      const d=beam.fromArray(lamp.dir),rear=lamp.outer!<.4;
      dummy.quaternion.setFromUnitVectors(axis,d);
      dummy.position.fromArray(lamp.pos).addScaledVector(d,.148);
      dummy.scale.set(rear?.89:1.18,rear?5.1:3.51,rear?.89:1.18);
      dummy.updateMatrix();
      this.cones.setMatrixAt(n,dummy.matrix);
      this.cones.setColorAt(n++,tint.fromArray(lamp.color).multiplyScalar(rear?.014:.008));
    }
    this.cones.visible=!!n;
    if(n){
      this.cones.count=n;this.cones.instanceMatrix.needsUpdate=true;
      this.cones.instanceColor!.needsUpdate=true;
    }
    for(const b of actors){
      if(!b.material)continue;
      const hue=b.material.color;
      hue.setRGB(.91,.89,.93);
      for(const lamp of this.lamps){
        pos.fromArray(b.pos);pos.y+=1.2;pos.sub(beam.fromArray(lamp.pos));
        const distance=pos.length();
        let power=1/(9+distance*distance);
        if(lamp.dir){
          const dot=pos.dot(beam.fromArray(lamp.dir))/distance;
          power*=T.MathUtils.smoothstep(dot,Math.cos(lamp.outer!+.08),Math.cos(lamp.inner!));
        }
        hue.add(tint.fromArray(lamp.color).multiplyScalar(power*.16));
      }
    }
    this.confetti(dt);
  }
  dispose(){
    for(const m of [this.paper,this.cones]){
      m.removeFromParent();m.geometry.dispose();(m.material as T.Material).dispose();m.dispose();
    }
  }
}
