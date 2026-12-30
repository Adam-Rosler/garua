import {quat,smooth} from '../../core/math';
import {thing,type Thing} from '../../game/acts/shapes';
import type {P3} from '../../game/types';
import {ahead,yawTo} from '../../game/util';
import {guitar,cajon,caseModel,coin} from '../../game/live/pena/luthier';
import {clap,FRONT,percussion,sit,strum,stroke} from '../../game/live/pena/motion';
import {BAR,BEAT,wrap,type Part,type Round,type Side,type Voice} from '../../game/live/pena/score';
import {hand} from '../../game/live/rock/movement';
import {venues,type VenueId} from './guide';
import type {Performer} from './performer';
import type {Stage} from './stage';
import type {Lens} from './lens';

const face=(y:number,p=0,r=0)=>quat.euler([0,0,0,1],y,p,r);
export const fans:[number,number,string,string][]=[
  [1.73,-.71,'f_adult_01','mustard'],[-1.76,-1.27,'m_adult_08','coral'],
  [2.06,1.61,'m_adult_06','teal'],[-2.21,1.65,'f_adult_17','plum'],
];

export class Pena {
  private neck:Thing;
  private box:Thing;
  private second?:Thing;
  private tipCase:Thing;
  private change:Thing[]=[];
  private tipIndex=0;
  private coin?:Thing;
  private guitarist:Performer;
  private cajonero:Performer;
  private guest?:Performer;
  private fans:Performer[]=[];
  private strikes:Record<Side,{at:number;voice:Voice}>={[-1]:{at:-10,voice:'bass'},1:{at:-10,voice:'edge'}};
  private last=-10;
  private cheer=0;
  private yaw:number;
  private listener:P3;
  constructor(private stage:Stage,private lens:Lens,id:VenueId,private lead:'maca'|'teo'){
    const spot=venues[id],front=spot.yaw+Math.PI,g=stage.game;
    this.listener=stage.floor([spot.x,0,spot.z]);
    this.yaw=spot.yaw;
    const cast=(name:string,x:number,z:number,angle:number,model:string,upper:string,scale:number)=>
      stage.spawn(name,this.foot(x,z),angle,{name,model,palette:{upper,scale}});
    this.guitarist=cast('Violeta',.574,0,front-.17,'f_adult_05','red',.95);
    this.cajonero=cast('Mauro',-.639,.039,front+.19,'m_adult_13','teal',.963);
    sit(this.cajonero.a);
    this.neck=thing(g,guitar(g),this.guitarist.pos);
    const b=this.cajonero.a;
    this.box=thing(g,cajon(g),ahead(b.pos,b.yaw,FRONT),face(b.yaw));
    this.tipCase=thing(g,caseModel(g),this.foot(-.086,.834),face(front+.108));
    for(const [i,[x,z,model,color]] of fans.entries()){
      const angle=yawTo(this.foot(x,z),this.loc(0,.4));
      const member=cast('público '+i,x,z,angle,model,color,.94+.015*i);
      if(i%2===0)member.a.play({clip:'dance',loop:true,speed:.92+.055*i});
      this.fans.push(member);
    }
    this.invite();
  }
  private loc(x:number,z:number,h=0){return ahead(this.listener,this.yaw,2-z,x,h);}
  private foot(x:number,z:number){return this.stage.floor(this.loc(x,z));}
  private clear(){
    if(this.guest)this.stage.drop(this.guest);
    this.guest=undefined;this.second?.remove();this.second=undefined;
    this.coin?.remove();this.coin=undefined;
    this.last=-10;this.strikes[-1].at=this.strikes[1].at=-10;
  }
  invite(){
    this.clear();
    this.lens.take({from:this.loc(-.57,2.58,1.22),to:this.loc(.44,2.67,1.25),
      look:this.loc(.04,0,1.07),dur:8,fov:41},1.47);
  }
  join(part:Part){
    this.clear();
    const box=part==='cajon',angle=this.yaw+Math.PI+(box?.53:1.13);
    const guest=this.guest=this.stage.lead(this.lead,this.foot(-1.56,box?.64:.86),angle);
    guest.a.lookAt=this.loc(.46,0,1.36);
    if(box){
      const g=this.stage.game;
      this.second=thing(g,cajon(g,true),ahead(guest.pos,angle,FRONT),face(angle));
      sit(guest.a);
    }
    this.lens.take({from:this.loc(.45,3.49,1.31),to:this.loc(-.56,3.36,1.26),
      look:this.loc(-.51,.17,box?.78:.91),lookTo:this.loc(-.52,.21,box?.76:.89),dur:21.5,fov:39},1.65);
  }
  tip(){
    this.clear();
    const p=this.foot(-.28,1.68),angle=yawTo(p,this.tipCase.pos);
    this.guest=this.stage.lead(this.lead,p,angle);
    this.guest.a.lookAt=this.tipCase.pos;
    const g=this.stage.game;
    this.coin=thing(g,coin(g),p);
    this.lens.take({from:this.loc(.79,1.98,1.03),to:this.loc(.55,1.47,.56),
      look:this.loc(-.19,1.34,.79),lookTo:this.tipCase.pos as P3,dur:1.13,fov:48},1.14);
  }
  toss(age:number){
    if(!this.guest||!this.coin)return;
    const a=this.guest.a,idx=this.tipIndex%10;
    const u=smooth(0,.52,age),handPos=ahead(a.pos,a.yaw,.27+.29*u,.21-.079*u,1.08-.32*u);
    hand(a,-1,handPos,face(a.yaw,1.1,.73),'open');
    const end=ahead(this.tipCase.pos,this.yaw,(idx%2?1:-1)*(.077+.008*idx),-.252+.046*Math.floor(idx*.5),.031);
    const f=Math.min(1,Math.max(0,(age-.52)/.59));
    const p=handPos.map((v,i)=>v+(end[i]-v)*f) as P3;
    p[1]+=1.44*f*(1-f);
    this.coin.set(p,face(a.yaw,f*4*Math.PI));
    if(f<1)return false;
    this.tipIndex++;
    if(this.change.length>=10)this.change.shift()?.remove();
    this.change.push(this.coin);this.coin=undefined;
    this.clear();this.cheer=2;
    this.lens.take({from:this.loc(-.35,1.4,1.42),to:this.loc(.22,1.52,1.39),
      look:this.loc(.41,0,1.34),dur:2.65,fov:39},1.25);
    return true;
  }
  hit(round:Round,side:Side,voice:Voice){
    this.strikes[side]={at:round.time,voice};
    this.last=round.time;
    if(round.streak>0&&round.streak%6===0)this.cheer=1.39;
  }
  finish(won:boolean){
    if(won)this.cheer=2.4;
    this.lens.take({from:this.loc(.42,3.37,1.26),to:this.loc(.83,3.71,1.25),
      look:this.loc(-.48,.19,.92),dur:3.25,fov:40},1.64);
  }
  update(dt:number,time:number,round?:Round){
    const audience=this.loc(.12,2.24,1.53);
    strum(this.guitarist.a,this.neck,time,audience);
    percussion(this.cajonero.a,time,wrap(time,4*BAR)>3*BAR?this.loc(.58,0,1.43):audience);
    const guest=this.guest?.a;
    if(guest&&round){
      if(round.part==='palmas'){
        const until=Math.abs((round.next?.at??Infinity)-time);
        const ready=.23-.125*(1-smooth(0,.18,until)),elapsed=time-this.last;
        clap(guest,time,elapsed<.045?.11*(1-smooth(0,.045,elapsed)):Math.min(ready,elapsed-.045));
      }else for(const side of [-1,1] as const){
        const {at,voice}=this.strikes[side],u=time-at;
        stroke(guest,side,voice,smooth(0,.04,u)*(1-smooth(.04,.247,u)),time);
      }
    }
    this.cheer=Math.max(0,this.cheer-dt);
    for(let i=1;i<this.fans.length;i+=2){
      const t=wrap(time-.013*i,BAR);
      const gap=this.cheer?wrap(t+BEAT/4,BEAT/2)-BEAT/4:t<BEAT*1.5?t-BEAT:t-2*BEAT;
      clap(this.fans[i].a,time,gap,!!this.cheer);
    }
  }
  dispose(){
    this.clear();
    for(const piece of [this.neck,this.box,this.tipCase,...this.change])piece.remove();
  }
}
