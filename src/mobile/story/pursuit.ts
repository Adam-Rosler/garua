import {clamp,delta} from '../graphics';
import type {Site} from '../navigation';
import {aim,distance} from '../streets';
import type {Speech} from '../story';
import type {Step} from './script';

// The actor and the HUD both sample the same measured world-space polyline.
// Losing sight of the actor gives a player time to read the map and catch up.
export class Pursuit {
  private path:Site[];
  private length:number[]=[0];
  private at=0;
  private segment=1;
  private message=0;
  private previous=0;
  private next=0;
  private last:Site;
  readonly car:boolean;
  readonly spec:NonNullable<Step['chase']>;
  speed=0;
  yaw=0;
  far=false;
  chasing=false;
  escort=0;
  gap=0;
  constructor(readonly step:Step,position:Site){
    const spec=this.spec=step.chase!;
    this.car=spec.kind!=='runner';
    this.last={x:position.x,z:position.z};
    this.path=spec.path.map(([x,z])=>({x,z}));
    for(let i=1;i<this.path.length;i++)this.length.push(this.length.at(-1)!+distance(this.path[i],this.path[i-1]));
    this.at=Math.min(this.car?18:1.9,this.length.at(-1)!*.20);
    this.sample();
  }
  get progress(){return this.at/this.length.at(-1)!}
  get finished(){return this.progress>=1}
  private sample(){
    while(this.at>this.length[this.segment])this.segment++;
    const {segment:i,path:p,length:l,step:s}=this;
    const f=(this.at-l[i-1])/(l[i]-l[i-1]);
    s.x=p[i-1].x+(p[i].x-p[i-1].x)*f;
    s.z=p[i-1].z+(p[i].z-p[i-1].z)*f;
    this.previous=aim(p[i-1],p[i]);
    this.next=i+1<p.length?aim(p[i],p[i+1]):this.previous;
    this.yaw=this.previous+delta(this.previous,this.next)*clamp(f-.5,0,1);
  }
  update(dt:number,position:Site,driving:boolean,spoken:(lines:Speech[])=>void){
    if(this.finished){this.speed=0;return}
    const d=this.gap=distance(position,this.step);
    const range=this.car?52:27;
    const movement=distance(position,this.last);
    this.last.x=position.x;this.last.z=position.z;
    if(movement>.5*dt&&driving===this.car)this.chasing=true;
    this.far=d>range;
    const running=!this.far&&this.chasing&&driving===this.car;
    const relative=this.car&&d<10?Math.max(this.spec.speed,movement/dt+1.2):this.spec.speed;
    this.speed=running?Math.min(32,relative)*clamp((range-d+2)/17,.15,1):0;
    const advance=this.speed*dt;
    if(this.step.shield&&d>=7&&d<=27)this.escort+=advance/this.length.at(-1)!;
    this.at=Math.min(this.length.at(-1)!,this.at+advance);
    this.sample();
    const message=this.spec.messages?.[this.message];
    if(message&&message.at<=this.progress){this.message++;spoken(message.lines);}
  }
}
