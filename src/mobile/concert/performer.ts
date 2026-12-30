import * as T from 'three';
import {ik2} from '../../actors/pose';
import {J} from '../../actors/skel';
import type {Human} from '../../actors/human';
import type {Actor} from '../../core/types';
import type {P3} from '../../game/types';
import type {MobilePerson} from '../models';
import type {Action, Motion} from '../models/motion';

const unit=new T.Vector3(1,1,1),xAxis=new T.Vector3(1,0,0);
const p=new T.Vector3(),v=new T.Vector3(),q=new T.Quaternion(),rotation=new T.Quaternion();
const worldToBody=new T.Quaternion(),matrix=new T.Matrix4();
const delta=Array.from({length:22},()=>new T.Matrix4());
const wp=new Float32Array(22*3),wq=new Float32Array(22*4);
const palm=[new T.Quaternion(-.5,.5,-.5,.5).invert(),new T.Quaternion(.5,.5,.5,.5).invert()];
const shoe=new T.Quaternion(.5,-.5,-.5,.5);
const aim=new T.Euler(0,0,0,'YXZ');

// Mobile and full rigs share indices, bind axes and grip sockets. Sample the
// phone clip first, then solve only the chains with a choreographed target.
// Never edit a shared mesh or the animation clips used by the street crowd.
function moveLimb(m:Motion,actor:Human,right:boolean,leg:boolean,keyboard=false){
  const target=leg?right?actor.ikFootR:actor.ikFootL:right?actor.ikR:actor.ikL;
  const goal=leg?right?actor.ikFootRq:actor.ikFootLq:right?actor.ikRq:actor.ikLq;
  if(!target||!goal)return;
  const shoulder=leg?right?J.thigh_r:J.thigh_l:right?J.upperarm_r:J.upperarm_l;
  const side=right?-1:1,origin=actor.pos;
  p.set(target[0]-origin[0],target[1]-origin[1],target[2]-origin[2])
    .applyQuaternion(worldToBody).divideScalar(actor.scale);
  q.fromArray(goal).premultiply(worldToBody).multiply(leg?shoe:palm[+right]).normalize();
  // A compact hand has no phalange joints. Aim the whole hand along the
  // keys and solve from the finger pads, clear of the keybed on release.
  if(keyboard)q.copy(piano[+right]);
  v.set(leg?.102:keyboard?.122:.08,leg?.055:.022,0).applyQuaternion(q);
  p.sub(v);
  if(!leg){
    // For far frets, kit cymbals and the lower cajón stroke the shoulder
    // comes forward. The upper arm and forearm keep their measured lengths.
    const k=shoulder*3,local=m.rig.local;
    const reach=Math.hypot(local[k+3],local[k+4],local[k+5])+Math.hypot(local[k+6],local[k+7],local[k+8]);
    v.fromArray(wp,k).sub(p);
    const help=Math.max(0,Math.min(.093,v.length()-reach*.94));
    if(help){
      v.normalize().multiplyScalar(-help);
      for(let j=k;j<=k+6;j+=3){
        wp[j]+=v.x;wp[j+1]+=v.y;wp[j+2]+=v.z;
      }
    }
  }
  const raised=T.MathUtils.smoothstep(p.y-wp[shoulder*3+1],-.08,.31);
  ik2(wp,wq,shoulder,shoulder+1,shoulder+2,p.x,p.y,p.z,1,
    side*(leg?.49:.46+.47*raised),leg?.43:-.83+.55*raised,leg?1:-.31+.17*raised,leg?.93:.72,.012);
  q.toArray(wq,(shoulder+2)*4);
}

function pose(m:Motion,a:Human,keyboard:boolean){
  m.evaluate();
  for(let j=0;j<22;j++){
    p.setFromMatrixPosition(m.world[j]).toArray(wp,j*3);
    q.setFromRotationMatrix(m.world[j]).toArray(wq,j*4);
  }
  worldToBody.setFromAxisAngle(T.Object3D.DEFAULT_UP,-a.yaw);
  const tilt=a.slouch||0;
  const lift=a.sitting?(a.seatH??.48)/a.scale+.112-wp[1]:-a.gait.crouch*.135;
  rotation.setFromAxisAngle(xAxis,tilt);
  v.fromArray(wp);
  for(let j=0;j<14;j++){
    p.fromArray(wp,j*3).sub(v).applyQuaternion(rotation).add(v);
    p.y+=lift;p.toArray(wp,j*3);
    q.fromArray(wq,j*4).premultiply(rotation).toArray(wq,j*4);
  }
  if(a.lookAt){
    const at=a.lookAt;
    p.set(at[0]-a.pos[0],at[1]-a.pos[1],at[2]-a.pos[2]).applyQuaternion(worldToBody)
      .divideScalar(a.scale).sub(v.fromArray(wp,3*J.head));
    aim.y=T.MathUtils.clamp(Math.atan2(p.x,p.z),-.79,.79)*.56;
    aim.x=T.MathUtils.clamp(-Math.atan2(p.y,Math.hypot(p.x,p.z)),-.39,.69)*.66-tilt*.41;
    rotation.setFromEuler(aim);
    q.fromArray(wq,J.head*4).premultiply(rotation).toArray(wq,J.head*4);
  }
  for(let side=0;side<2;side++){
    const hip=side?J.thigh_r:J.thigh_l;
    wp[hip*3+1]+=lift;
    if(a.sitting)moveLimb(m,a,!!side,true);
    else if(lift){
      const k=(hip+2)*3;
      ik2(wp,wq,hip,hip+1,hip+2,wp[k],wp[k+1],wp[k+2],1,side?-.18:.18,0,1,.66,.002);
    }
    moveLimb(m,a,!!side,false,keyboard);
  }
  // Preserve the relative pose of toes, twist helpers and the lead's fingers.
  for(let j=0;j<m.n;j++){
    const bone=m.world[j];
    if(j===J.toe_l||j===J.toe_r||j>=22){
      let parent=m.rig.parent[j];
      while(parent>=22)parent=m.rig.parent[parent];
      bone.premultiply(delta[parent]);
    }else{
      const change=delta[j].copy(bone).invert();
      bone.compose(p.fromArray(wp,j*3),q.fromArray(wq,j*4),unit);
      change.premultiply(bone);
    }
    matrix.multiplyMatrices(bone,m.rig.bind[j]).toArray(m.matrices,j*16);
  }
}

// The close-up crowd rig ends at the wrists. Bend its fingers once around
// the grip sockets, in hand-local space, on the performer's own near LOD.
// A stick, microphone or fretboard stays in the same hand for the whole set.
function grip(source:T.BufferGeometry,m:Motion,left:boolean,right:boolean){
  const geometry=source.clone();
  const {joints,weights,position,normal}=geometry.attributes;
  for(const j of [J.hand_l,J.hand_r]){
    if(!(j===J.hand_l?left:right))continue;
    const bind=m.rig.bind[j],back=matrix.copy(bind).invert();
    for(let i=0;i<position.count;i++){
      if(joints.getX(i)!==j||weights.getX(i)<.6)continue;
      p.fromBufferAttribute(position,i).applyMatrix4(bind);
      if(p.x<=.074)continue;
      // The thumb wraps across the front, opposite the four fingers.
      const thumb=(j===J.hand_l?-p.z:p.z)>.038&&p.x<.106;
      if(thumb){
        p.z*=.82;p.y+=.009;
      }else{
        const angle=Math.min(2.76,(p.x-.074)*29);
        const radius=Math.max(.013,.041-p.y);
        p.x=.074+radius*Math.sin(angle);p.y=.041-radius*Math.cos(angle);
        v.fromBufferAttribute(normal,i).transformDirection(bind)
          .applyAxisAngle(fingerAxis,angle).transformDirection(back);
        normal.setXYZ(i,v.x,v.y,v.z);
      }
      p.applyMatrix4(back);position.setXYZ(i,p.x,p.y,p.z);
    }
  }
  return geometry;
}
const fingerAxis=new T.Vector3(0,0,1);
const piano=palm.map((socket,side)=>new T.Quaternion()
  .setFromEuler(new T.Euler(.32,0,side?-1.47:1.47,'YXZ')).multiply(socket));

export class Performer{
  readonly a:Actor;
  readonly alive=true;
  private action:Action='idle';
  private tempo=1;
  private hands?:T.BufferGeometry;
  material!:T.MeshPhongMaterial;
  constructor(readonly person:MobilePerson,readonly pos:P3,yaw:number,private keyboard=false){
    const {root}=person;
    root.position.fromArray(pos);root.rotation.y=yaw;
    root.traverse(child=>{
      if(child instanceof T.Mesh&&child.material instanceof T.MeshPhongMaterial)this.material=child.material;
    });
    this.a={
      pos,yaw,scale:root.scale.y,gait:{crouch:0},grasp:[null,null],
      play:({clip,speed}:{clip:string;speed?:number})=>{
        this.action=clip.includes('dance')||clip.includes('dancing')?'dance':clip.includes('sit')?'sit':'wave';
        this.tempo=speed??1;
      },
    } as unknown as Actor;
  }
  clip(label:string){return label;}
  animate(dt:number){
    const a=this.a as Human;
    this.person.update(dt*this.tempo,0,a.sitting?'sit':this.action);
    const {motion,root}=this.person;
    if((a.ikR||a.ikL)&&motion){
      if(!this.hands&&motion.n===26&&a.grasp?.includes('fore')){
        root.traverse(child=>{
          if(this.hands||!(child instanceof T.Mesh)||child.material!==this.material)return;
          child.geometry=this.hands=grip(child.geometry,motion,a.grasp![0]==='fore',a.grasp![1]==='fore');
        });
      }
      pose(motion,a,this.keyboard);
    }
  }
  dispose(){this.hands?.dispose();this.person.dispose();}
}
