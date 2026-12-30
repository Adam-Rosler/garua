import type { Actor } from '../../../core/types';
import type { Body } from '../../cast';
import type { P3 } from '../../types';
import type { Thing } from '../../acts/shapes';
import { ahead, yawTo } from '../../util';
import { clap } from '../pena/motion';
import { model } from './build';
import { cymbal, drums, electric, keys, mic, standMic, stick } from './instruments';
import { hand, host, playKeys, playKit, seat, strings } from './movement';
import { BEAT, channels, phase, type Check, type Concert, type Part } from './show';
import { barAt, beats } from './clock';
import { guest, real } from './real';
import { players, type Member } from './players';
import { sounding } from './parts';
import { section, sung } from './track';
import { type Venue, turn, yaw } from './venue';

const audience:[string,string,number,number][]=[
  ['m_adult_09','indigo_denim',-1.39,4.39],
  ['f_adult_08','plum',1.267,4.3],
  ['f_adult_11','mustard',-.71,4.765],
  ['m_adult_02','forest',.49,4.667],
  ['f_adult_17','cream',-1.726,5.17],
  ['m_adult_14','teal',1.675,5.13],
  ['f_adult_02','navy',-.18,5.459],
  ['m_adult_11','maroon',.972,5.383],
  ['m_adult_06','slate',-1.043,5.664],
  // Leave space for the street tree beside the back row in El Suche.
  ['f_adult_01','red',-2.218,5.806],
  ['m_adult_04','cream',.284,6.033],
  ['f_adult_09','black',1.523,5.995],
  ['m_adult_01','brown',-.572,6.144],
  ['f_adult_05','teal',.912,6.245],
];
const phone=(v:Venue)=>model(v.g,'phone',b=>{
  b.block('ink',[0,0,0],[.153,.078,.012]);
  b.block('cyan',[0,0,-.007],[.138,.061,.001]);
  b.block('black',[0,0,-.008],[.125,.054,.001]);
  b.block('pink',[.056,.019,-.009],[.006,.006,.001]);
  b.rod('chrome',[-.055,.022,.005],[-.055,.022,.009],.011,12);
  b.rod('ink',[-.055,.022,.009],[-.055,.022,.01],.007,12);
});
export class Band {
  /** six with the real band, five with Doble Hoja */
  readonly crew:Record<Exclude<Member,'second'>,Body>&{second?:Body};
  readonly fans:Body[]=[];
  private dancing=false;
  private cheering=0;
  private instruments;
  private rhythm?:Thing;
  private camera;
  private phoneFan:Body;
  constructor(readonly v:Venue){
    const spawn=(id:string,model:string,palette:object,at:P3,angle:number,name?:string)=>{
      const seed=91374+id.split('').reduce((s,c)=>s*3+c.charCodeAt(0),0);
      const b=v.g.cast.spawn('rock_'+id,at,angle,{name,model,seed,sex:model[0]==='f'?'f':'m',age:'adult',
        palette});
      b.a.expression='happy';
      return b;
    };
    const put=v.put;
    const stand=(k:Member,at:P3,angle:number)=>{
      const p=players[k]!;
      return spawn(k,p.model,p.palette,at,angle,p.name);
    };
    this.crew={
      guitar:stand('guitar',put(-1.379,0,2.177),yaw+.237),
      bass:guest?stand('bass',put(1.68,0,2.02),yaw-.2):stand('bass',put(1.201,0,2.12),yaw-.344),
      drums:stand('drums',put(-.563,.114,.601),yaw),
      keys:stand('keys',put(guest?1.04:.973,0,.62),yaw-.243),
      voice:stand('voice',put(guest?-.2:-.04,0,2.704),yaw+.027),
    };
    // In the front line between singer and bass, at his own microphone.
    if(guest){
      const b=this.crew.second=stand('second',put(.64,0,2.29),yaw-.27);
      v.add(standMic(v.g,1.555*players.second!.palette.scale),ahead(b.pos,b.a.yaw,.44,0,0),turn(-.27));
    }
    const {keys:organ,drums:drummer}=this.crew;
    v.add(drums(v.g),[...drummer.pos] as P3);
    v.add(keys(v.g),[...organ.pos] as P3,turn(-.243));
    seat(drummer.a);
    // Black boots and gloves: the drummer's body comes in garden wear. The
    // phone's bodies have no tints of their own, theirs are in the picture.
    const look=(drummer.a as unknown as {look?:{tint?:Float32Array}}).look;
    if(guest&&look?.tint)look.tint.set([.045,.055,.13,0],12);
    if(this.crew.second)this.rhythm=v.add(electric(v.g,false,'ink'));
    this.instruments={
      guitar:v.add(electric(v.g)),bass:v.add(electric(v.g,true)),mic:v.add(mic(v.g)),
      sticks:[v.add(stick(v.g)),v.add(stick(v.g))],
      metal:{ride:v.add(cymbal(v.g,'ride')),hat:v.add(cymbal(v.g,'hat')),crash:v.add(cymbal(v.g,'crash'))},
    };
    const limit=v.g.ctx.settings.q.pedMax??65;
    const count=limit>=105?14:limit>=70?11:limit>=44?9:6;
    for(const [i,[model,color,x,z]] of audience.slice(0,count).entries()){
      const p=v.floor(x,z);
      const b=spawn('fan'+i,guest&&model==='m_adult_14'?'m_adult_08':model,{upper:color,lower:i%3?'black_denim':'indigo_denim',scale:.943+.026*(i%5)},p,yawTo(p,put(0,1.21,1.18)));
      b.a.lookAt=put(.1,1.5,2.41);
      this.fans.push(b);
    }
    this.camera=v.add(phone(v));
    this.phoneFan=this.fans[4];
    this.update(0,0);
  }
  get safe(){return Object.values(this.crew).every(b=>b.alive&&!b.a.ragdoll);}
  focus(k:Member,h=1.3):P3{
    const p=this.crew[k]!.pos;
    return [p[0]+.12,p[1]+h,p[2]];
  }
  private dance(b:Body,i:number){
    b.a.play({clip:b.clip(i%2?'dancing_cool':'dancing_neutral'),loop:true,fade:.22,speed:.9+.036*(i%6)});
  }
  cheer(){
    this.cheering=2.27;
    this.fans.forEach((b,i)=>{
      if(i%3===1 && b!==this.phoneFan)
        b.a.play({clip:b.clip(i%2?'cheer_01':'cheer_03'),fade:.17,loop:false});
    });
  }
  private film(a:Actor,time:number) {
    const t=time*.9,x=.054*Math.sin(t),h=1.681+.029*Math.cos(t),angle=a.yaw;
    const q=turn(angle-yaw,-.08);
    const loc=(side:number):P3=>[a.pos[0]+.296*Math.sin(angle)+(x+side)*Math.cos(angle),a.pos[1]+h,
      a.pos[2]+.296*Math.cos(angle)-(x+side)*Math.sin(angle)];
    this.camera.set(loc(0),q);
    for(const s of [-1,1] as const)hand(a,s,loc(s*.09),q,'fore');
  }
  update(dt:number,t:number,check?:Check,show?:Concert){
    const {guitar,bass,keys:organ,drums:drummer,voice}=this.crew;
    const inst=this.instruments,live=!!show;
    const bar=live?barAt(t):t/(BEAT*4),part=section(bar);
    // A finished mix has everybody in it from the first fader on.
    const plays=(k:Part)=>real?!!check||live&&sounding(k,beats(t,true)*4):
      check?channels.indexOf(k)<=check.index:
      live&&(k==='drums'?bar<47.9:bar<47.54&&(k==='guitar'?bar<25||bar>=27.47:
        k==='bass'?bar>=2:bar>=4));
    const look=this.v.put(.82*Math.sin(t*.77),1.12,4.725);
    strings(guitar.a,inst.guitar,t,look,false,plays('guitar'),live);
    // The second guitar chops chords and joins the tune in the choruses.
    if(this.crew.second&&this.rhythm)strings(this.crew.second.a,this.rhythm,t,look,false,
      check?plays('guitar'):live&&bar>=4&&plays('keys'),live,!(part==='chorus'||part==='final'));
    strings(bass.a,inst.bass,t,look,true,plays('bass'),live);
    playKeys(organ.a,t,look,plays('keys'),live);
    playKit(drummer.a,inst.sticks,inst.metal,t,look,plays('drums'),live);
    host(voice.a,inst.mic,t,look,check?real&&check.index>=2:!show||sung(t),
      live&&part==='solo',live);
    this.film(this.phoneFan.a,t);
    if(live&&!this.dancing){
      this.dancing=true;
      this.fans.forEach((b,i)=>{if(i%3&&b!==this.phoneFan)this.dance(b,i);});
    }
    if(this.cheering>0&&(this.cheering-=dt)<=0&&live){
      this.fans.forEach((b,i)=>{if(i%3===1&&b!==this.phoneFan)this.dance(b,i);});
    }
    for(let i=0;i<this.fans.length;i+=3){
      const delta=(phase(beats(t,live)+.013*i/BEAT,2)-.5)*BEAT*2;
      if(live||this.cheering>0)clap(this.fans[i].a,t,delta,this.cheering>0||i%2===0);
    }
  }
  remove(){
    for(const b of [...Object.values(this.crew),...this.fans])this.v.g.cast.drop(b);
  }
}
