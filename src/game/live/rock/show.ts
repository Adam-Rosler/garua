import { T } from '../../util';
import { track } from './track';
import { BAR, BEAT, barTime } from './clock';
import { real } from './real';
import map from './real-map.json';
import type { Action } from '../../../core/input';
import type { L } from '../../types';

export const title=T('Sube el volumen','Turn It Up');
export const id='tributo_rock';
export { BAR, BEAT };
export const channels=['drums','bass','keys','guitar'] as const;
export type Part=typeof channels[number];
/** A finished mix has no separate channels. Its soundcheck balances four
 * bands of the mix, which add up to exactly the recording. */
export const names:Record<Part,L>=real?{
  drums:T('Graves','Low end'), bass:T('Cuerpo','Body'), keys:T('Voz y guitarras','Vocals & guitars'), guitar:T('Brillo','Shine'),
}:{
  drums:T('Batería','Drums'), bass:T('Bajo','Bass'), keys:T('Teclado','Keys'), guitar:T('Guitarra','Guitar'),
};
export const clamp=(n:number,lo=0,hi=1)=>Math.min(hi,Math.max(lo,n));
export const phase=(time:number,period:number)=>time/period-Math.floor(time/period);

export const LOW=-12,HIGH=-6;
export const safe=(n:number)=>n>=LOW&&n<=HIGH;
const settings=[-2,-20,-17,-.5];
export type CheckInput={axis:number; store:boolean; solo:boolean};
/** Trim the input of each player while actually listening to that line.
 * PFL solos it in the monitor. Confirmed channels remain in the mix. */
export class Check {
  index=0;
  elapsed=0;
  age=0;
  solo=false;
  issue=0;
  bad=0;
  readonly source:number[];
  readonly trim=[0,0,0,0];
  constructor(take=0) {
    this.source=settings.map((v,i)=>Math.min(-.5,v+Math.round(5*Math.sin(3+take*7+i*3.6))*.5));
  }
  get done() { return this.index>=channels.length; }
  get part() { return channels[Math.min(3,this.index)]; }
  level(i=this.index) { return this.trim[i]+this.source[i]; }
  get balanced(){return !this.done&&safe(this.level());}
  update(dt:number,input:CheckInput) {
    if(this.done || dt<=0)return;
    this.elapsed+=dt;this.age+=dt;
    this.issue=Math.max(this.issue-dt,0);
    if(input.solo)this.solo=!this.solo;
    this.trim[this.index]=clamp(this.trim[this.index]+clamp(input.axis,-1,1)*dt*8,-18,18);
    if(this.age<.24 || !input.store)return;
    if(!this.balanced){this.issue=1.2;this.bad++;return;}
    this.index++;this.age=0;this.issue=0;this.solo=false;
  }
  monitor(i:number) {
    return i>this.index || this.solo&&i!==this.index ? 0 :
      .82*10**(Math.min(4,this.level(i)+9)/20);
  }
  /** The game's bot is a player of the console, including thumb travel. */
  guide(): CheckInput {
    const delta=-9-this.level();
    return {axis:Math.abs(delta)>.48?Math.sign(delta):0,store:Math.abs(delta)<=.48,solo:false};
  }
}

export const pads=['spot','crowd','jets'] as const;
export type Pad=typeof pads[number];
export const controls:Record<Pad,Action>={spot:'use',crowd:'jump',jets:'sprint'};
export const labels:Record<Pad,L>={
  spot:T('Seguidor','Spotlight'),crowd:T('Tribuna','House lights'),jets:T('Cañones','Confetti'),
};
export const colours:Record<Pad,string>={spot:'#8ae5ff',crowd:'#ffb940',jets:'#ff7496'};
export type Cue={bar:number; pad:Pad; feature:Part|'voice'; action:L; status?:'hit'|'late'|'miss'; corrected?:boolean};
const design:Cue[]=real?map.cues.map(c=>({...c,action:T(c.action[0],c.action[1])}) as Cue):[
  {bar:2,pad:'spot',feature:'guitar',action:T('Al riff de guitarra','Catch the guitar riff')},
  {bar:4,pad:'jets',feature:'drums',action:T('¡Entra toda la banda!','Bring the band in!')},
  {bar:8,pad:'spot',feature:'keys',action:T('Luz al teclado','Light the keys')},
  {bar:12,pad:'crowd',feature:'voice',action:T('Que se vean esas manos','Light up those hands')},
  {bar:16,pad:'jets',feature:'guitar',action:T('Arriba el primer coro','Lift the first chorus')},
  {bar:20,pad:'crowd',feature:'voice',action:T('Prende la pista','Bring the floor to life')},
  {bar:24,pad:'spot',feature:'bass',action:T('Marca al bajo','Pick out the bass')},
  {bar:28,pad:'spot',feature:'guitar',action:T('Es el solo','Follow the solo')},
  {bar:32,pad:'crowd',feature:'voice',action:T('Luz a la primera fila','Find the front row')},
  {bar:36,pad:'spot',feature:'drums',action:T('Al redoble','Follow the drum fill')},
  {bar:40,pad:'jets',feature:'guitar',action:T('Que estalle el coro','Ignite the chorus')},
  {bar:44,pad:'crowd',feature:'voice',action:T('Todo El Suche','All of El Suche')},
  {bar:47,pad:'jets',feature:'voice',action:T('¡Cierre a lo grande!','Big finish!')},
];
/** A programmer's cue stack. Queue a look in advance. It fires at the
 * downbeat, so a human has a whole phrase to choose it, even at low FPS. */
export class Concert {
  readonly cues:Cue[];
  time=0;
  private pointer=0;
  last?:Cue;
  lastAt=-20;
  armed?:Pad;
  private armedAt=0;
  pressed?:Pad;
  pressAt=-10;
  points=0;
  streak=0;
  best=0;
  constructor(readonly watching=false) {
    this.cues=design.map(c=>({...c}));
  }
  get length(){return track.duration;}
  get over(){return this.time>=this.length;}
  get next():Cue|undefined{return this.cues[this.pointer];}
  get left(){return this.next?barTime(this.next.bar)-this.time:Infinity;}
  /** Seconds a cue is announced ahead: 1.8 bars, for any song 3 to 5 s. */
  get notice(){
    if(!real||!this.next)return BAR*1.8;
    const bar=this.next.bar;
    return clamp((barTime(bar)-barTime(bar-1))*1.8,3,5);
  }
  get open(){return this.left<=this.notice;}
  get active(){return this.last && this.last.status!=='miss' && this.time-this.lastAt<2.5*BAR ? this.last:undefined;}
  get percent(){return Math.round(this.points/this.cues.length);}
  get energy(){return this.watching?.95:clamp(.26+.15*this.streak+this.points/this.cues.length*.0025);}
  advance(time:number,press?:Pad):Cue|undefined {
    if(time<this.time||this.over)return;
    this.time=time;
    this.pressed=press;
    if(press)this.pressAt=time;
    if(this.next&&this.open&&this.left> -BEAT*2&&press&&!this.watching) {
      if(press!==this.next.pad)this.next.corrected=true;
      if(this.armed!==press)this.armedAt=time;
      this.armed=press;
    }
    let fired:Cue|undefined;
    while(this.next&&this.left<=0){
      const c=this.next;
      const armed=this.watching||this.armed===c.pad;
      if(!armed&&this.left>-BEAT*2)break;
      c.status=armed?(this.watching || this.armedAt-barTime(c.bar)<.24?'hit':'late'):'miss';
      const value=c.status==='hit'?(c.corrected?85:100):c.status==='late'?58:0;
      this.points+=value;
      this.streak=value?this.streak+1:0;
      this.best=Math.max(this.best,this.streak);
      this.last=c;this.lastAt=time;
      if(value)fired=c;
      this.pointer++;this.armed=undefined;
    }
    return fired;
  }
}
