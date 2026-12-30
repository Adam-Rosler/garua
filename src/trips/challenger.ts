import * as T from 'three';
import { type Duel, type DuelFrame } from './duel';
import { clock, groundY } from './data';
import { type Fleet } from './moto';
import type { MobileCar, MobilePerson } from '../mobile/models';
import type { Pose } from '../mobile/navigation';
import { make } from './entry';

// Each client owns its driving simulation. A friend's vehicle is a
// non-colliding pace car, so jitter can never push you out of a lane.
export class Challenger {
  private car:MobileCar;
  private actor?:MobilePerson;
  private ring=new T.Mesh(new T.RingGeometry(1.29,1.42,32).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({color:0x70daff,transparent:true,opacity:.87,depthWrite:false}));
  private tag=make('div','tr-peer');
  private label=make('span','');
  private status=make('b','');
  private received=-1;
  private prior?:DuelFrame;
  private shown?:DuelFrame;
  private timer=0;
  frame?:DuelFrame;
  private result?:HTMLElement;
  private myTime=0;
  constructor(private scene:T.Group,layer:HTMLElement,private fleet:Fleet,variant:number,private es:boolean,private duel:Duel){
    this.car=fleet.car(variant+16);
    this.ring.visible=this.car.root.visible=false;
    this.scene.add(this.car.root,this.ring);
    this.label.textContent=duel.peer;
    this.tag.append(this.label,this.status);
    layer.append(this.tag);
  }
  standings(panel:HTMLElement,time:number){
    this.myTime=time;this.result=make('div','tr-versus tr-comparison');
    panel.append(this.result);this.score();
  }
  private score(){
    if(!this.result||!this.result.isConnected)return;
    const f=this.frame;
    const name=this.duel.peer;
    let msg=name+'   '+(this.es?'· En ruta':'· Racing');
    if(f?.finished){
      const gap=Math.floor(f.time*100)-Math.floor(this.myTime*100);
      const result=gap===0?(this.es?'Empate':'Tie'):gap>0?(this.es?'Ganaste':'You win'):(this.es?'Ganó tu rival':'Friend wins');
      msg=result+'   ·   '+name+'   '+clock(f.time)+'   /   '+(Math.abs(gap)*.01).toFixed(2)+' s';
    }
    if(this.result.textContent!==msg)this.result.textContent=msg;
  }
  receive(f:DuelFrame){
    if(this.frame?.finished||f.stage<(this.frame?.stage??1))return;
    this.prior=this.shown?{...this.shown}:undefined;
    this.frame=f;this.received=performance.now();
    if(f.finished)this.score();
  }
  send(p:Pose,stage:number,time:number,speed:number,driving:boolean){
    this.duel.send({x:p.x,z:p.z,yaw:Math.atan2(Math.sin(p.yaw),Math.cos(p.yaw)),stage,time,speed,driving,finished:stage===4});
  }
  draw(dt:number,p:Pose,night:boolean,eye:T.Vector3){
    const to=this.frame;
    if(!to)return;
    const tick=performance.now()-this.received;
    const a=this.prior??to;
    const t=Math.hypot(to.x-a.x,to.z-a.z)>15?1:Math.min(1,tick/82);
    const x=a.x+(to.x-a.x)*t,z=a.z+(to.z-a.z)*t;
    const yaw=a.yaw+Math.atan2(Math.sin(to.yaw-a.yaw),Math.cos(to.yaw-a.yaw))*t;
    this.shown={...to,x,z,yaw};
    const apart=Math.hypot(p.x-x,p.z-z),camera=Math.hypot(eye.x-x,eye.z-z);
    const show=!to.finished&&tick<3000&&apart<215&&camera>2.6;
    this.ring.position.set(x,groundY+.074,z);this.ring.visible=show;
    this.car.root.visible=show&&to.driving&&apart>2.1;
    if(this.car.root.visible){
      this.car.root.position.set(x,groundY+.018,z);
      this.car.root.rotation.y=yaw;
      this.car.update(dt,to.speed,0,Math.abs(to.speed)<.8,night);
    }
    if(show&&!to.driving&&!this.actor){this.actor=this.fleet.person(1);this.scene.add(this.actor.root);}
    if(this.actor){
      this.actor.root.visible=show&&!to.driving&&apart>.75;
      if(this.actor.root.visible){
        this.actor.root.position.set(x,groundY+.015,z);this.actor.root.rotation.y=yaw;
        this.actor.update(dt,to.speed,Math.abs(to.speed)>3?'run':Math.abs(to.speed)>.1?'walk':'idle');
      }
    }
    if((this.timer-=dt)<0){
      this.timer=.22;
      this.status.textContent=to.finished?'✓ '+clock(to.time):tick>3000?(this.es?'En pausa':'Paused'):
        (to.stage-1)+'/3   ·   '+Math.round(apart)+' m';
    }
  }
  dispose(){
    this.tag.remove();this.car.dispose();this.actor?.dispose();this.ring.removeFromParent();
    this.ring.geometry.dispose();this.ring.material.dispose();
    if(this.result&&!this.frame?.finished)this.result.textContent=this.duel.peer+(this.es?' se desconectó':' left');
  }
}

