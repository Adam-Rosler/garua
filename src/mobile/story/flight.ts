import * as T from 'three';
import {clamp,lerp,smooth,type Graphics} from '../graphics';
import type {MobileInput} from '../hud';
import type {Driver} from '../player';
import type {MobileWorld} from '../world';
import type {Pose} from '../navigation';
import {release,Shape} from './scenery';
import type {Point} from './script';

type V=[number,number,number];
function wing(){
  const mesh=new Shape();
  // Tension lines, a curved leading edge, open cells and a double-skin canopy.
  const arc=(a:number,t:number,top:number):V=>{
    const u=(a-10)/10,k=1-Math.pow(Math.abs(u),3)*.46;
    return [u*5.44,4.86-1.82*u*u+.18*t+top*k*(.07+.32*t-.235*t*t),k*(t*2.2-1.14)-.75*u*u];
  };
  for(let i=0;i<20;i++){
    const stripe=i===1||i===18||i===8||i===11;
    const edge=i<2||i>17;
    for(let j=0;j<3;j++){
      const a=j/3,b=(j+1)/3;
      const color=edge?0x132e3c:stripe?0xfbe5b0:j===2?0xf3aa36:i%2?0xb82437:0xd83d3b;
      mesh.quad(arc(i,a,1),arc(i,b,1),arc(i+1,b,1),arc(i+1,a,1),color);
      mesh.quad(arc(i+1,a,0),arc(i+1,b,0),arc(i,b,0),arc(i,a,0),color);
    }
    mesh.quad(arc(i,1,0),arc(i,1,1),arc(i+1,1,1),arc(i+1,1,0),0xfac645);
    if(i%2===0)for(const side of [.12,.77]){
      const x=i>9?.31:-.31;
      const [a,b,c]=arc(i+1,side,0);
      mesh.quad([a,b,c],[a+.014,b,c],[x+.014,1,.05],[x,1,.05],0x303538);
    }
  }
  mesh.box(0,.6,-.16,.57,.61,.23,0x152630);
  mesh.box(0,.42,.05,.55,.09,.38,0x232832);
  return mesh.build();
}

export class Flight {
  private wing=wing();
  private geometry=new T.TorusGeometry(9,.27,6,40);
  private course:T.CatmullRomCurve3;
  private rings:{at:number;mesh:T.Mesh<T.TorusGeometry,T.MeshBasicMaterial>}[]=[];
  private center=new T.Vector3();
  private direction=new T.Vector3();
  private aim=new T.Vector3();
  private previous=0;
  private bank=0;
  private side=0;
  private lift=0;
  private progress=0;
  private first:boolean;
  readonly from:Pose;
  readonly arrival:Point;
  count=0;
  passed=0;
  elapsed=0;
  waiting=false;
  constructor(private g:Graphics,private player:Driver,private world:MobileWorld,to:Point){
    this.arrival=to;
    this.from={...player.pos};
    this.first=g.first;g.first=false;
    player.reset(this.from);
    const a=this.from;
    this.course=new T.CatmullRomCurve3([
      new T.Vector3(a.x,a.y+.05,a.z),new T.Vector3(-976,89,542),
      new T.Vector3(-1050,92,473),new T.Vector3(-1124,95,408),
      new T.Vector3(-1199,96,345),new T.Vector3(-1243,90,298),new T.Vector3(to[0],85,to[1])
    ]);
    this.course.arcLengthDivisions=86;
    const offsets=[-10.75,.5,11.4];
    for(const [i,at] of [.26,.49,.72].entries()){
      const mesh=new T.Mesh(this.geometry,new T.MeshBasicMaterial({color:0xffc343}));
      this.course.getPointAt(at,mesh.position);
      this.course.getTangentAt(at,this.direction);
      const angle=Math.atan2(this.direction.x,this.direction.z);
      mesh.rotation.y=angle;
      mesh.position.x-=Math.cos(angle)*offsets[i];mesh.position.z+=Math.sin(angle)*offsets[i];
      mesh.position.y+=[2.1,4.2,-.6][i];
      this.rings.push({at,mesh});g.root.add(mesh);
    }
    g.root.add(this.wing);
  }
  update(dt:number,input:MobileInput){
    const {g,player,world,arrival}=this;
    const pos=player.pos;
    this.waiting=this.progress>=.91&&!world.ready(...arrival);
    if(!this.waiting){
      this.elapsed+=dt;
      this.progress=clamp(this.progress+dt/27,0,1);
    }
    const u=this.progress,inAir=Math.min(1,u*8,(1-u)*5);
    this.course.getPointAt(u,this.center);
    this.course.getTangentAt(u,this.direction);
    this.bank=lerp(this.bank,input.x,smooth(4.2,dt));
    this.side=clamp(this.side+this.bank*dt*8.3,-22,22);
    this.lift=clamp(this.lift+input.y*dt*6,-8,8);
    const yaw=Math.atan2(this.direction.x,this.direction.z);
    this.previous=yaw;g.yaw=yaw;
    pos.x=this.center.x-Math.cos(yaw)*this.side*inAir;
    pos.z=this.center.z+Math.sin(yaw)*this.side*inAir;
    pos.y=this.center.y+this.lift*inAir;
    if(u>.90&&world.ready(...arrival)){
      const end=world.height(...arrival);
      pos.y=lerp(pos.y,end+.04,(u-.9)*10);
    }
    pos.yaw=yaw-this.bank*.24;
    const body=player.model.root;
    body.position.set(pos.x,pos.y,pos.z);
    body.rotation.set(.03,pos.yaw,this.bank*.17,'YXZ');
    player.model.update(dt,0,'sit',120);
    this.wing.position.copy(body.position);
    this.wing.rotation.set(.021,pos.yaw,this.bank*.24,'YXZ');
    const ring=this.rings[this.count];
    if(ring&&u>=ring.at){
      ring.mesh.visible=false;
      this.count++;
      const d=ring.mesh.position;
      if(Math.hypot(d.x-pos.x,d.y-pos.y-1.4,d.z-pos.z)<9.6)this.passed++;
    }
    return u>=1;
  }
  view(){
    const cam=this.g.camera,p=this.player.pos,yaw=this.previous;
    const reach=cam.aspect<1?12:10;
    cam.position.set(p.x-Math.sin(yaw)*reach,p.y+4.4,p.z-Math.cos(yaw)*reach);
    cam.lookAt(this.aim.set(p.x+Math.sin(yaw)*9,p.y+1.27,p.z+Math.cos(yaw)*9));
  }
  dispose(){
    this.player.model.root.rotation.set(0,this.player.pos.yaw,0);
    this.g.first=this.first;
    for(const {mesh} of this.rings){mesh.removeFromParent();mesh.material.dispose();}
    this.geometry.dispose();release(this.wing);
  }
}
