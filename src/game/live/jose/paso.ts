import type { Human } from '../../../actors/human';
import { quat, smooth } from '../../../core/math';
import type { Body } from '../../cast';
import type { P3 } from '../../types';
import { HALL, RISE, TREAD } from '../casino/plan';

/** José's walk down the stairs of his own house: slowly, one hand sliding on
 * the rail, a stop on the fourth step above his guests, then the other hand
 * opens to the hall. The chapter and the trailer play the same thing.
 * f = metres into the hall, r = to the right of somebody who comes in. */
export const SITIO={f:HALL.foot+TREAD*3+.188,r:-.92}, PASO=.95;
/** «La casa soy yo» begins this long after the first word (his recording) */
export const GESTO=1.62;
const {foot,edge,gallery}=HALL, RAIL=-1.34, A=foot+TREAD*.5, YA=RISE+.93, YB=gallery+.965;
/** upper edge of the wooden rail */
export const railAt=(f:number)=>YA+(Math.max(A,Math.min(edge,f))-A)/(edge-A)*(YB-YA)+.034;
type Mark={at(f:number,r:number,h?:number):P3;yaw:number};
const unit=(v:P3):P3=>{const l=Math.hypot(...v)||1;return [v[0]/l,v[1]/l,v[2]/l];};
const cross=(a:P3,b:P3):P3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
/** a hand from two directions: where the fingers point and where the palm looks */
const palm=(side:1|-1,fingers:P3,to:P3)=>{const z=unit(fingers),x0:P3=side>0?[-to[0],-to[1],-to[2]]:to,y=unit(cross(z,x0)),x=cross(y,z);return quat.basis([0,0,0,1],x,y,z) as number[];};
/** shares of his own directions (left, up, ahead) → world */
const turned=(yaw:number,l:number,u:number,a:number):P3=>[Math.cos(yaw)*l+Math.sin(yaw)*a,u,-Math.sin(yaw)*l+Math.cos(yaw)*a];

export class Paso {
  private right:P3=[0,0,0]; private left:P3=[0,0,0]; private rest:P3|null=null; private t=0; private opening=-1; private closing=-1; private grip=0; private over=false;
  constructor(private room:Mark,readonly b:Body){}
  private get h(){return this.b.a as unknown as Human;}
  /** metres into the hall and to the right */
  private get here(){const o=this.room.at(0,0),y=this.room.yaw,x=this.b.pos[0]-o[0],z=this.b.pos[2]-o[2];return {f:x*Math.sin(y)+z*Math.cos(y),r:-(x*Math.cos(y)-z*Math.sin(y))};}
  /** put him on the stairs at `f` and let him come down to his place */
  async down(f:number,speed=PASO){const y=this.room.yaw+Math.PI;this.b.stop();this.b.put(this.room.at(f,SITIO.r),y);return this.b.goTo(this.room.at(SITIO.f,SITIO.r),{straight:true,speed,stop:.05,yaw:y-.16});}
  open(){if(this.opening<0)this.opening=this.t;}
  close(){if(this.opening>=0&&this.closing<0)this.closing=this.t;}
  /** once a picture */
  update(dt:number){
    if(this.over||!dt)return;
    const h=this.h,{f,r}=this.here,yaw=this.b.a.yaw??0,k=h.scale??1,p=this.b.pos;this.t+=dt;
    // right: palm down on the wood, a little ahead of him, fingers along the slope
    const on=f>foot+.25&&f<edge+.1&&Math.abs(r-SITIO.r)<.35;this.grip+=((on?1:0)-this.grip)*Math.min(1,dt*9);
    if(on){
      const g=f-.2,q=this.room.at(g,RAIL+.012,0),slope=(YB-YA)/(edge-A),y=this.room.yaw+Math.PI;
      this.right[0]=q[0];this.right[1]=q[1]+railAt(g)+.012;this.right[2]=q[2];
      h.ikR=this.right;h.ikRq=palm(-1,turned(y,-.1,-slope,1),turned(y,.18,-1,0));if(h.grasp)h.grasp[1]='fore';
    }else if(h.ikR===this.right){h.ikR=null;h.ikRq=null;if(h.grasp)h.grasp[1]=null;}
    // left: from beside the hip in an arc in front of him, out to the room, palm up
    if(this.opening>=0){
      const u=this.t-this.opening,away=this.closing<0?0:smooth(0,.7,this.t-this.closing),e=smooth(0,.82,u)*(1-away);
      const put=(l:number,up:number,a:number):P3=>{const v=turned(yaw,l*k,up*k,a*k);return [p[0]+v[0],p[1]+v[1],p[2]+v[2]];};
      if(!this.rest){const w:number[]=[0,0,0];try{h.bonePos('grip_l',w);}catch{/* no skeleton yet */}const x=w[0]-p[0],z=w[2]-p[2],c=Math.cos(yaw),s=Math.sin(yaw);this.rest=Math.hypot(x,w[1]-p[1]-.8,z)<.7?[(x*c-z*s)/k,(w[1]-p[1])/k,(x*s+z*c)/k]:[.27,.78,.06];}
      const a=this.rest,m:P3=[.2,1.08,.4],z:P3=[.62+.012*Math.sin(u*1.7),1.25+.01*Math.sin(u*1.3),.25],i=1-e,q=[0,1,2].map(n=>i*i*a[n]+2*i*e*m[n]+e*e*z[n]);
      const w=put(q[0],q[1],q[2]);this.left[0]=w[0];this.left[1]=w[1];this.left[2]=w[2];
      if(away>=1){h.ikL=null;h.ikLq=null;if(h.grasp)h.grasp[0]=null;this.opening=this.closing=-1;this.rest=null;}
      else{h.ikL=this.left;h.ikLq=quat.slerp([0,0,0,1],palm(1,turned(yaw,.1,-1,.2),turned(yaw,-1,0,-.1)),palm(1,turned(yaw,.82,.2,.5),turned(yaw,-.1,.86,.5)),e);if(h.grasp)h.grasp[0]='open';}
      if(e>.75)this.b.a.expression='smile';
    }
    // upright, chest out
    h.slouch=-.07*this.grip;
  }
  /** hands and back are his own again */
  end(){if(this.over)return;this.over=true;const h=this.h;if(h.ikR===this.right){h.ikR=null;h.ikRq=null;}if(h.ikL===this.left){h.ikL=null;h.ikLq=null;}if(h.grasp)h.grasp[0]=h.grasp[1]=null;h.slouch=0;if(this.b.a.expression==='smile')this.b.a.expression=undefined;}
}
