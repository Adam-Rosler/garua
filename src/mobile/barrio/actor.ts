import * as T from 'three';
import {ik2} from '../../actors/pose';
import {J} from '../../actors/skel';
import type {MobileModels,MobilePerson,Part} from '../models';
import type {Action,Motion} from '../models/motion';
import type {PropId} from '../models/props';
import type {TravelSurface} from '../world/surface';
import type {Pose,Site} from '../navigation';
import {aim,distance} from '../streets';
import {delta,smooth} from '../graphics';

const skull=[.53647,.46065,.53647,-.46066],torso=[.48971,.51008,.48971,-.51008];
type Socket={joint:number;p:number[];q:number[]};
// The desktop's sockets: the compact rig shares the first 26 joints.
const sockets={
  right:{joint:J.hand_r,p:[.08,.022,0],q:[.5,.5,.5,.5]},
  left:{joint:J.hand_l,p:[.08,.022,0],q:[-.5,.5,-.5,.5]},
  palm:{joint:J.hand_r,p:[.085,.018,-.004],q:[-.5,-.5,-.5,.5]},
  head:{joint:J.head,p:[.205,-.028,0],q:skull},
  mouth:{joint:J.head,p:[.038,.093,0],q:skull},
  neck:{joint:J.neck,p:[.0279,.0228,0],q:[.56864,.4203,.56864,-.4203]},
  chest:{joint:J.spine3,p:[.047,.13,0],q:torso},
  back:{joint:J.spine3,p:[.042,-.121,0],q:torso},
} satisfies Record<string,Socket>;
export type Grip=keyof typeof sockets;
const one=new T.Vector3(1,1,1),v=new T.Vector3(),q=new T.Quaternion(),m=new T.Matrix4();
const wp=new Float32Array(66),wq=new Float32Array(88),change=[new T.Matrix4(),new T.Matrix4(),new T.Matrix4()];

/** Plate on one palm, held in front of the chest. */
export function carryPlate(motion:Motion){reach(motion,false,.13,1.08,.31);}

/** Things in somebody's hands or on their head. Works for the crowd and for
 * the player's own model, also after a change of clothes. */
export class Hold {
  private readonly kept=new Map<Grip,{mesh:T.Mesh;offset:T.Matrix4;level:boolean}>();
  constructor(private models:MobileModels,private of:()=>MobilePerson) {}
  put(grip:Grip,id:PropId,at:[number,number,number]=[0,0,0],turn:[number,number,number]=[0,0,0],scale=1,level=false) {
    this.take(grip);
    if(!this.models.barrioReady)return;
    const mesh=this.models.prop(id);
    mesh.matrixAutoUpdate=false;
    const offset=new T.Matrix4().compose(new T.Vector3(...at),new T.Quaternion().setFromEuler(new T.Euler(...turn,'YXZ')),new T.Vector3(scale,scale,scale));
    this.kept.set(grip,{mesh,offset,level});
    this.of().root.add(mesh);
  }
  take(grip:Grip) {
    this.kept.get(grip)?.mesh.removeFromParent();
    this.kept.delete(grip);
  }
  has(grip:Grip){return this.kept.has(grip);}
  update() {
    if(!this.kept.size)return;
    const {root,motion}=this.of();
    if(!motion||!root.visible)return;
    motion.evaluate();
    for(const [grip,{mesh,offset,level}] of this.kept) {
      if(mesh.parent!==root)root.add(mesh);
      const s=sockets[grip];
      mesh.matrix.compose(v.fromArray(s.p),q.fromArray(s.q),one).premultiply(motion.world[s.joint]);
      // A plate rests on the palm and stays level, whatever the wrist does.
      if(level)mesh.matrix.makeTranslation(v.setFromMatrixPosition(mesh.matrix));
      mesh.matrix.multiply(offset);
      mesh.matrixWorldNeedsUpdate=true;
    }
  }
  clear(){for(const grip of [...this.kept.keys()])this.take(grip);}
}

/** Bend one arm so the palm meets a point given in the actor's own space. */
export function reach(motion:Motion,right:boolean,x:number,y:number,z:number) {
  motion.evaluate();
  const a=right?J.upperarm_r:J.upperarm_l;
  for(let j=a;j<a+3;j++) {
    v.setFromMatrixPosition(motion.world[j]).toArray(wp,j*3);
    q.setFromRotationMatrix(motion.world[j]).toArray(wq,j*4);
  }
  ik2(wp,wq,a,a+1,a+2,x,y,z,1,right?-.6:.6,-.7,-.35,.9,.012);
  for(let k=0;k<3;k++) {
    const j=a+k,bone=motion.world[j],d=change[k].copy(bone).invert();
    bone.compose(v.fromArray(wp,j*3),q.fromArray(wq,j*4),one);
    d.premultiply(bone);
    m.multiplyMatrices(bone,motion.rig.bind[j]).toArray(motion.matrices,j*16);
  }
  for(let j=22;j<motion.n;j++) {
    // Fingers hang on fingers: follow them up to the arm, or their tips stay behind.
    let k=motion.rig.parent[j];
    while(k>a+2)k=motion.rig.parent[k];
    if(k<a)continue;
    motion.world[j].premultiply(change[k-a]);
    m.multiplyMatrices(motion.world[j],motion.rig.bind[j]).toArray(motion.matrices,j*16);
  }
}

export type Role=Part&{name:string;who?:string};
/** One person of a street scene: walks where told, holds things, may ride. */
export class Extra implements Pose {
  x:number;y:number;z:number;yaw:number;
  speed=0;
  action?:Action;
  /** Seconds on the ground; nobody in these scenes is hurt for good. */
  down=0;
  private mount?:Pose&{speed:number};
  get mounted(){return !!this.mount;}
  goal?:{at:Site;pace:number;near:number};
  look?:Site;
  /** Last touch on the sampled pose: a plate held level, clubs in the air. */
  pose?:(motion:Motion)=>void;
  readonly person:MobilePerson;
  readonly hold:Hold;
  private stuck=0;
  private dodge=0;
  constructor(readonly role:Role,at:Pose,private world:TravelSurface,models:MobileModels,readonly group:T.Object3D,seed=0) {
    this.x=at.x;this.y=at.y;this.z=at.z;this.yaw=at.yaw;
    this.person=models.storyActor(role.name,role,seed);
    this.hold=new Hold(models,()=>this.person);
    group.add(this.person.root);
    this.place();
  }
  get name(){return this.role.name;}
  /** Walk to a point. `near` metres away counts as there. */
  go(at:Site,pace=1.35,near=.35){this.goal={at,pace,near};this.stuck=0;}
  get arrived(){return !this.goal;}
  stop(){this.goal=undefined;this.speed=0;}
  /** Up on a motorbike. The seat carries the actor from here on. */
  ride(bike:Pose&{speed:number;model:{root:T.Object3D}},seat:number[]) {
    const {root}=this.person;
    this.stop();this.mount=bike;
    bike.model.root.add(root);
    root.position.set(seat[0],seat[1],seat[2]);root.rotation.set(0,0,0);
  }
  /** Down on the pavement again. */
  alight(at:Pose) {
    this.mount=undefined;
    this.group.add(this.person.root);
    this.x=at.x;this.y=at.y;this.z=at.z;this.yaw=at.yaw;
    this.place();
  }
  private place(){this.person.root.position.set(this.x,this.y+.012,this.z);this.person.root.rotation.y=this.yaw;}
  private step(yaw:number,d:number,loose=false) {
    const x=this.x+Math.sin(yaw)*d,z=this.z+Math.cos(yaw)*d;
    if(!this.world.ready(x,z)||!loose&&this.world.blocked(x,z,.24,this.y))return false;
    const y=this.world.height(x,z,this.y);
    if(!Number.isFinite(y)||Math.abs(y-this.y)>.85)return false;
    this.x=x;this.y=y;this.z=z;
    return true;
  }
  update(dt:number,visible=true) {
    if(this.mount){
      this.x=this.mount.x;this.y=this.mount.y;this.z=this.mount.z;this.yaw=this.mount.yaw;
      this.person.update(dt,this.mount.speed,this.action??'moto',this.person.root.position.y);
      if(visible)this.hold.update();
      return;
    }
    if(this.down>0) {
      this.down-=dt;this.speed=0;
      this.person.update(dt,0,'down');
    } else {
      const {goal}=this;
      if(goal) {
        const d=distance(this,goal.at);
        if(d<=goal.near||this.stuck>3){this.stop();}
        else {
          const want=aim(this,goal.at),pace=Math.min(goal.pace,.7+d*2.4);
          this.dodge=Math.max(0,this.dodge-dt);
          let moved=false;
          for(const turn of [0,.6,-.6,1.2,-1.2,1.75,-1.75])if(this.step(want+turn,pace*dt)) {
            this.yaw+=delta(this.yaw,want+turn)*smooth(9,dt);moved=true;break;
          }
          this.speed=moved?pace:0;
          this.stuck=moved&&d<distance({x:this.x-Math.sin(want)*pace*dt,z:this.z-Math.cos(want)*pace*dt},goal.at)+.01?Math.max(0,this.stuck-dt*.25):this.stuck+dt;
        }
      } else {
        this.speed=0;
        if(this.look)this.yaw+=delta(this.yaw,aim(this,this.look))*smooth(6,dt);
      }
      this.person.update(dt,this.speed,this.speed>.05?undefined:this.action);
    }
    this.place();
    if(!visible)return;
    if(this.pose&&this.speed<.05&&this.down<=0&&this.person.motion)this.pose(this.person.motion);
    this.hold.update();
  }
  dispose(){this.hold.clear();this.person.dispose();}
}
