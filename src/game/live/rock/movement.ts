import type { Actor, V3Like } from '../../../core/types';
import type { Human } from '../../../actors/human';
import { lerp, quat, smooth, v3 } from '../../../core/math';
import { ahead } from '../../util';
import type { P3 } from '../../types';
import { along, type Thing } from '../../acts/shapes';
import { kitMarks, type Drum } from './instruments';
import { tau } from './build';
import { phase } from './show';
import { beats, PER } from './clock';
import { handover, section } from './track';
import { keyboardAt, parts, passage, pickAt } from './parts';

export type Side=-1|1;
const local=(a:Actor,x:number,y:number,z:number)=>ahead(a.pos,a.yaw,z,-x,y);
const rot=(yaw:number,pitch=0,roll=0)=>quat.euler([0,0,0,1],yaw,pitch,roll);
export function hand(a:Actor,side:Side,p:P3,q:ArrayLike<number>,grip='relaxed'){
  const h=a as Human;
  if(side===-1){h.ikR=p;h.ikRq=q;}else{h.ikL=p;h.ikLq=q;}
  if(h.grasp)h.grasp[side===1?0:1]=grip;
}
const scale=(a:Actor)=>(a as Human).scale??1;
const vector=(p:V3Like,q:V3Like)=>[q[0]-p[0],q[1]-p[1],q[2]-p[2]];
const pulse=(t:number,period:number)=>.5+.5*Math.cos(t/period*tau);
export function strings(a:Actor,inst:Thing,t:number,look:P3,bass:boolean,playing:boolean,live:boolean,chords=false){
  const sc=scale(a),beat=beats(t,live),bar=beat/PER;
  const solo=!bass&&!chords&&live&&section(bar)==='solo';
  const score=live&&!chords?pickAt(beat*4,bass):undefined;
  const bob=pulse(beat,1), swing=Math.sin(beat*Math.PI*.5), groove=playing?1:.16;
  const roll=(bass?.233:.138)+swing*.057*groove+(solo?.243:0)+(score?.bend??0)*.047;
  // Hang the lower bout below the elbow and lean the top edge into the
  // player. This gives the picking arm a clear path over the waist.
  const p=local(a,(-.076+.029*swing)*sc,(.937-.033*groove*bob)*sc,.171*sc);
  const q=rot(a.yaw+swing*.061,-.268,roll);
  const at=(x:number,y:number,z:number):P3=>{
    const d=v3.rot([0,0,0],[x,y,z],q);
    return [p[0]+d[0],p[1]+d[1],p[2]+d[2]];
  };
  inst.set(p,q);
  const step=Math.floor(beat),stop=(k:number)=>[3,3,5,7,5,5,8,7][k%8];
  const f=score?.fret??(stop(step)+(stop(step+1)-stop(step))*smooth(.62,.99,beat-step));
  const fret=(bass?-.156:-.132)+(bass?.798:.637)*2**(-f/12);
  // Above the octave the little finger plays the highest notes. Turn
  // the wrist out and keep the centre of the palm clear of the heel.
  const high=smooth(12,22,f);
  hand(a,1,at(fret+.035*high,-.033+.021*high+.012*(score?.bend??0),.023+.01*high),
    quat.mul([0,0,0,1],q,rot(.55-.35*high,-.71+.11*high,-.98)),'fore');
  const strum=playing?score?.strum??((bass?.022:.069)*Math.sin(beat*tau-.12)):.031;
  hand(a,-1,at(-.071-strum*.33,strum+.013,.108+Math.abs(strum)*.13),
    quat.mul([0,0,0,1],q,rot(2.72,1.06-strum*2.2,.63)),bass?'relaxed':'fore');
  a.lookAt=solo||phase(bar,4)<.29?at(fret,0,.038):look;
  a.gait.crouch=groove*(.036+.135*bob);
}

export function seat(a:Actor) {
  const h=a as Human;
  h.sitting=true;h.seatH=.5;h.slouch=.19;
  a.play({clip:'sit_chair_idle_neutral_01',loop:true,fade:.14});
  h.ikFootL=local(a,.355,.033,.37);
  h.ikFootR=local(a,-.167,.026,.364);
  h.ikFootLq=rot(a.yaw+.36);
  h.ikFootRq=rot(a.yaw-.18);
}
type Metal=Record<'hat'|'ride'|'crash',Thing>;
/** The line check has its own backbeat. The performance uses each stick's
 * written attacks, with lower rebounds on ghost notes and fast rolls. */
function strike(a:Actor,side:Side,stick:Thing,t:number,live:boolean,playing:boolean) {
  const beat=beats(t,live),step=beat*4;
  const score=live?passage(side===1?parts().left:parts().right,step):undefined;
  const unit=side===1?2:8;
  const target:Drum=score?.now.target??(side===1?'hat':'snare');
  const age=score?.age??phase(step-(side===1?0:4),unit)*unit;
  const left=score?.left??unit-age;
  const a0=kitMarks[target],b0=kitMarks[score?.next.target??target];
  const ease=left<2.7?1-smooth(.14,Math.min(left+age,2.7)*.9,left):0;
  const [x,y,z]=a0.map((v,i)=>v+(b0[i]-v)*ease);
  const span=Math.min(age+left,3.2);
  const u=Math.min(age,left,span*.5)/span;
  const rebound=lerp(score?.now.ghost?.46:1,score?.next.ghost?.46:1,smooth(-.6,.6,age-left));
  const rise=playing?Math.sin(u*Math.PI)*Math.min(1,span*.57)*rebound:.53;
  const tip=local(a,x*.946,y+.009+rise*.239,z-.069*rise);
  const aim=local(a,side*(.204+.049*rise),Math.max(.789,y+.073)+rise*.121,.204+.064*rise);
  const d=vector(aim,tip),l=Math.hypot(...d)||1;
  const grip=tip.map((v,i)=>v-.283*d[i]/l) as P3;
  stick.set(grip,along(d));
  hand(a,side,grip,rot(a.yaw-side*.23,1.33-rise*.24,side*.43),'fore');
  return {age:age/4,target};
}
export function playKit(a:Actor,sticks:Thing[],metal:Metal,t:number,look:P3,playing:boolean,live:boolean) {
  const b=beats(t,live), hit=playing;
  const l=strike(a,1,sticks[0],t,live,hit);
  const r=strike(a,-1,sticks[1],t,live,hit);
  for(const key of ['hat','ride','crash'] as const){
    const [x,y,z]=kitMarks[key];
    const k=l.target===key?l:r.target===key?r:null;
    const age=k?.age??1;
    const roll=hit&&age<1?Math.sin(age*31)*Math.exp(-9*age)*.215:0;
    metal[key].set(local(a,x,y,z),rot(a.yaw,key==='ride'?-.185:-.051,roll));
  }
  a.lookAt=b%8<2?look:local(a,0,.766,.644);
  (a as Human).slouch=.18+(playing?.068:0)*pulse(b,1);
  const kick=live?passage(parts().kick,b*4):undefined;
  const up=kick?smooth(0,.68,Math.min(kick.age,kick.left)):1-pulse(b,1);
  (a as Human).ikFootR=local(a,-.167,.029+(playing?.032:0)*up,.364);
}

export function playKeys(a:Actor,t:number,look:P3,playing:boolean,live:boolean){
  const b=beats(t,live);
  for(const side of [-1,1] as const) {
    const beat=b*(side<0?2:1);
    const line=live?keyboardAt(b*4,side):undefined;
    const x=line?.x??(side*(.139+.069*Math.sin(.82*b))+.073*Math.sin(beat*Math.PI*.5));
    const press=playing?line?.hold??pulse(beat,1):0;
    const p=local(a,x,1.018-.047*press,.323+.028*Math.cos(beat*Math.PI*.5));
    hand(a,side,p,rot(a.yaw,1.517,side*1.47),'relaxed');
  }
  a.lookAt=phase(b,12)<.235?look:local(a,.19,.961,.526);
  (a as Human).slouch=.23+.065*pulse(b,2);
  a.gait.crouch=playing?.045*pulse(b,1):0;
}
export function host(a:Actor,mic:Thing,t:number,look:P3,calling:boolean,solo:boolean,live=false){
  const sc=scale(a),b=beats(t,live),sway=Math.sin(b*Math.PI*.5);
  // Sol opens the floor to Jimena during the instrumental. She offers the
  // crowd the mic on the downbeat instead of miming a vocal over the solo.
  const [from,to]=handover(b);
  const offer=solo?smooth(0,.58,b-from)*smooth(0,.75,to-b):0;
  // Whoever sings, the capsule goes to that person's own mouth.
  const lips=calling?(a as any).bonePos?.('mouth',[0,0,0])??null:null; // the phone's light figures have no mouth bone
  const p=lips?ahead(lips,a.yaw,.125,.045,-.105):local(a,(-.081+.023*sway-.135*offer)*sc,(calling?1.397:1.18+.244*offer)*sc,(.225+.25*offer)*sc);
  const tip=lips?ahead(lips,a.yaw,.04,.01,-.02):local(a,(-.014-.23*offer)*sc,(calling?1.49:1.275+.18*offer)*sc,(.159+.424*offer)*sc);
  // Two bars at a time: calls to the crowd, then a laugh.
  if(live){
    const on=calling&&section(b/PER)!=='ring',call=on&&phase(b+4,8)<.62;
    a.speaking=call?.75:0;a.expression=on&&!call?'laugh':'happy';
  }else if(a.speaking===.75)a.speaking=0; // the show ended in the middle of a call
  mic.set(p,along(vector(p,tip)));
  hand(a,-1,p,rot(a.yaw-.11,.35,-.96),'fore');
  const v=calling?.5+.5*Math.sin(b*Math.PI*.5):offer*(.86+.125*sway);
  hand(a,1,local(a,(.285+.164*(1-v)+offer*sway*.122)*sc,(.958+.787*v)*sc,(.153+.15*v)*sc),
    rot(a.yaw+.48,.5-v*2.14,.81),'open');
  a.gait.crouch=.06*pulse(b,1);
  a.lookAt=look;
}
