import type {Graphics} from '../graphics';
import type {MobileCar,MobileModels,MobilePerson} from '../models';
import type {Pose} from '../navigation';
import type {MobileWorld} from '../world';
import {aim,distance} from '../streets';
import {cast} from './cast';
import {smoke} from './smoke';
import {release,rooftop,scenery,terrace,type SetMesh} from './scenery';
import {offset,type Step} from './script';
import type {Pursuit} from './pursuit';

export const roofWall=(x:number,z:number,r:number)=>Math.abs(x-rooftop.x)>rooftop.w/2-r-.18||
  Math.abs(z-rooftop.z)>rooftop.d/2-r-.18||x<rooftop.x-1.45+r&&z>rooftop.z+6.64-r;
export class Scene {
  private step?:Step;
  private actors:MobilePerson[]=[];
  private car?:MobileCar;
  private escort?:MobileCar;
  private prop?:SetMesh;
  private plume?:ReturnType<typeof smoke>;
  private roof?:SetMesh;
  private height=0;
  private heading=0;
  private base?:Pose;
  private angle=0;
  private clock=0;
  constructor(private g:Graphics,private world:MobileWorld,private models:MobileModels){}
  station(place:Pose){this.base=place;}
  deck(){
    const {world}=this,{x,z}=rooftop;
    if(!this.roof){
      const tall=world.buildingsNear(x,z,14).reduce((h,b)=>Math.max(h,b.h??0),0);
      const y=world.height(x,z)+Math.max(22,tall+1);
      this.roof=terrace();
      this.roof.position.set(x,y,z);
      this.g.root.add(this.roof);
    }
    return this.roof.position.y;
  }
  ground(){
    release(this.roof);this.roof=undefined;
  }
  private setUp(step:Step,player:Pose){
    const {world,g,models}=this;
    this.step=step;
    const heading=this.heading=aim(step,player);
    const {x,z}=step;
    const deck=step.elevation;
    this.height=deck??world.height(x,z,player.y);
    if(step.cast){
      for(const [i,id] of step.cast.entries()){
        const actor=models.storyActor(id,cast[id],.25+i*.21);
        this.actors.push(actor);
        const side=i===0?0:i===1?1.15:-1.15;
        const [a,b]=offset([x,z],heading,i>0?-.25:0,side);
        const point=deck!==undefined?{x:a,z:b}:world.nearestOpen(a,b,.31,this.height);
        const y=step.art==='podium'?this.height:deck??world.height(point.x,point.z,this.height);
        actor.root.position.set(point.x,y+.015+(step.art==='podium'?.095:0),point.z);
        actor.root.rotation.y=aim(point,player);
        g.root.add(actor.root);
      }
    }
    const vehicle=step.chase?.kind==='runner'?undefined:step.chase?.kind??(step.art==='truck'||step.art==='van'?step.art:undefined);
    if(vehicle){
      const truck=vehicle==='truck'?models.roomCar('truck',0):undefined;
      this.car=truck??models.car(vehicle==='pickup'?4:7);
      g.root.add(this.car.root);
      if(truck){
        this.prop=scenery('truck');
        if(this.prop)this.car.root.add(this.prop);
        if(!step.chase){this.plume=smoke();this.car.root.add(this.plume.mesh);}
      }
      if(step.shield&&g.detail>0){
        this.escort=models.car(12);
        g.root.add(this.escort.root);
      }
      if(!step.chase){
        const angle=this.base?.yaw??.69;
        this.base??={x,z,y:this.height,yaw:angle};
        const p=this.base;
        this.car.root.position.set(p.x,p.y,p.z);
        this.car.root.rotation.y=angle;
      }
    }else if(step.art){
      this.prop=scenery(step.art);
      if(this.prop){
        const front=step.art==='podium'?.12:step.cast?.length?.83:0;
        const side=step.art==='podium'?(step.cast?.length===2?.575:0):step.cast?.length?-.57:0;
        const [u,v]=offset([x,z],heading,front,side);
        const y=step.art==='podium'?this.height:deck??world.height(u,v,this.height);
        this.prop.position.set(u,y+.014,v);
        this.prop.rotation.y=heading;
        g.root.add(this.prop);
      }
    }
  }
  update(dt:number,p:Pose,step:Step|undefined,chase?:Pursuit,punch=0){
    this.clock+=dt;
    if(!step||distance(p,step)>96||!this.world.ready(step.x,step.z)){
      if(this.step)this.clear();
      return;
    }
    if(this.step!==step){
      this.clear();this.setUp(step,p);
    }
    const moving=chase?.step===step?chase:undefined;
    if(moving){
      this.height=this.world.height(step.x,step.z,this.height);
      this.angle=moving.yaw;
      if(this.car){
        const y=this.height+.02;
        this.car.root.position.set(step.x,y,step.z);
        this.car.root.rotation.y=this.angle;
        this.base={x:step.x,z:step.z,y,yaw:this.angle};
        if(this.escort){
          const [x,z]=offset([step.x,step.z],this.angle,1+3*Math.sin(this.clock*.72),-3.34);
          const h=this.world.height(x,z,this.height);
          this.escort.root.visible=moving.progress>.11&&moving.progress<.94&&Math.abs(this.height-h)<1;
          if(this.escort.root.visible){
            this.escort.root.position.set(x,h+.02,z);this.escort.root.rotation.y=this.angle;
            this.escort.update(dt,moving.speed,0,false,true);
          }
        }
      }
    }
    this.car?.update(dt,moving?.speed??0,0,!moving?.speed,this.g.day<.6);
    this.plume?.advance(this.clock);
    for(const a of this.actors){
      const speed=moving?.speed??0;
      if(moving)a.root.position.set(step.x,this.height+.02,step.z);
      a.root.rotation.y=speed>0?this.angle:aim(a.root.position,p);
      a.update(dt,speed,punch>0?'punch':speed>2?'run':speed>.2?'walk':'idle');
    }
  }
  private clear(){
    for(const actor of this.actors)actor.dispose();
    this.actors.length=0;
    release(this.prop);this.prop=undefined;
    this.plume?.dispose();this.plume=undefined;
    this.car?.dispose();this.escort?.dispose();this.car=this.escort=undefined;
    this.step=undefined;
  }
  dispose(){
    this.clear();this.base=undefined;this.ground();
  }
}
