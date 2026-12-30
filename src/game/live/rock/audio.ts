import type { AudioSystem, Snd } from '../../../audio';
import { SR } from '../../../audio/core';
import { T } from '../../../audio/dsp/layout';
import type { Tape } from '../../../audio/stream';
import type { Game } from '../../game';
import type { P3 } from '../../types';
import { BAR, BEAT, channels, type Check, type Part } from './show';
import { track } from './track';
import { band } from './mix';
import { band as artist, piece, real } from './real';

const prefix='#rock_prueba_';
const period=2*BAR;
const start=(t:number)=>Math.round(SR*t);

/** Four isolated, original two-bar soundcheck lines. They share no audio
 * with the finished studio master. The engineer can actually solo them. */
export function* lineTest(part:Part):Generator<void|'wait',Float32Array> {
  if(real)return yield* band(part);
  const buf=new Float32Array(start(period));
  let seed=782;
  const tone=(at:number,midi:number,duration:number,gain:number,decay:number)=>{
    const k=start(at), n=Math.min(buf.length-k,start(duration));
    const w=2*Math.PI*440*2**((midi-69)/12)/SR;
    const e=Math.exp(-1/(SR*decay)), m=2*Math.cos(w)*e;
    let a=0,b=Math.sin(w)*gain;
    for(let i=0;i<n;i++) {
      buf[k+i]+=b*Math.min(1,i/82,(n-i)/470);
      const c=m*b-e*e*a;a=b;b=c;
    }
  };
  const noise=(at:number,gain:number,decay:number,cut:number)=>{
    let lp=0;const d=Math.exp(-1/(SR*decay)),offset=start(at);
    for(let i=offset;i<buf.length&&gain>.0001;i++){
      seed=(Math.imul(seed,1664525)+1013904223)|0;
      const v=seed/2147483648;lp+=cut*(v-lp);
      buf[i]+=gain*(v-lp);gain*=d;
    }
  };
  for(let i=0;i<16;i++) {
    const t=i*.5*BEAT, beat=i%8;
    if(part==='drums') {
      noise(t,beat%2?.08:.149,.026,.59);
      if(beat===0||beat===3||beat===5){
        tone(t,35,.238,.64,.078);tone(t,50,.181,.24,.022);noise(t,.225,.008,.22);
      }
      if(beat===2||beat===6||i===15){
        tone(t,54,.225,.36,.059);noise(t,.565,.062,.164);
      }
    } else if(part==='bass'){
      const root=[28,28,35,38,40,35,35,31,33,33,36,38,40,38,35,31][i];
      tone(t,root,.243,.375,.242);tone(t,root+12,.186,.139,.09);
      tone(t,root+19,.144,.06,.043);noise(t,.044,.013,.6);
    } else if(part==='keys'&&(beat===0||beat===3||beat===6)){
      const chord=i<8?[52,59,62,67]:[57,60,64,67];
      for(const n of chord){
        tone(t,n,.454,.118,.55);tone(t,n+12,.439,.053,.58);
        tone(t,n+19,.411,.031,.42);
      }
    } else if(part==='guitar'&&![1,4,7,12].includes(i)){
      const n=[40,0,40,43,0,45,47,0,45,47,50,47,0,43,45,42][i];
      for(const j of [0,7,12]){
        tone(t,n+j,beat%2?.232:.237,.245,.157);
        tone(t,n+j+12,.214,.129,.122);
      }
      noise(t,.085,.011,.61);
    }
    yield;
  }
  if(part==='guitar'){
    // Asymmetric drive followed by a cabinet low-pass.
    let lo=0,mid=0;
    for(let i=0;i<buf.length;i++){
      const v=buf[i]*4.2;
      mid+=.411*(v/(1+Math.abs(v)*(v<0?1.4:1))-mid);
      lo+=.476*(mid-lo);buf[i]=lo*.581;
      if(i%32768===32767)yield;
    }
  }
  return buf;
}

type Bank=AudioSystem['bank'];
const jobs=new WeakMap<Bank,Generator<void|'wait'>>();
function* prepare(bank:Bank):Generator<void|'wait'>{
  for(const part of channels) {
    if(bank.has(prefix+part))continue;
    const x=yield* lineTest(part);
    bank.synth(prefix+part,x,{loop:true,gain:1,cat:'music',min:5,max:28});
  }
}
function ready(bank:Bank) {
  if(!bank.has(prefix+'guitar')){
    let job=jobs.get(bank);
    if(!job)jobs.set(bank,job=prepare(bank));
    const limit=performance.now()+.74;
    do{
      const at=job.next();
      if(at.done)jobs.delete(bank);
      if(at.done||at.value==='wait')break;
    }while(performance.now()<limit);
  }
  return channels.every(k=>bank.cache.get(prefix+k)?.state===2);
}

/** One streaming tape for the concert, with a separate mixer channel for
 * the line tests. No second audio context, external fetch or radio retune. */
export class Sound {
  private readonly engine?:AudioSystem;
  private monitor:Snd[]=[];
  private master?:Snd;
  private tape?:Tape;
  private testing=false;
  private stopped=false;
  private muted=false;
  private time=0;
  constructor(readonly g:Game,readonly inputs:P3[],readonly front:P3) {
    const a=g.ctx.audio as AudioSystem;
    if(!a?.ok||!a.bank?.synth||!a.deck?.tape||g.ctx.params?.has('nomusic'))return;
    this.engine=a;
    this.tape=a.deck.tape([{f:track.file,at:0,n:start(track.duration)}],{world:true})??undefined;
  }
  warm(){
    if(this.engine)ready(this.engine.bank);
  }
  // The console feeds the stage monitors directly. Preserve their width
  // and direction through cuts behind the desk, and keep the independent
  // room return in step with the music slider.
  private get send(){ return .46*(this.g.ctx.settings.user.music??.6); }
  check(state:Check){
    const a=this.engine;
    if(!a||!ready(a.bank)||this.stopped)return;
    for(let i=0;i<channels.length;i++){
      const gain=state.monitor(i)*.87;
      if(!this.monitor[i]?.playing) {
        this.monitor[i]=a.play(prefix+channels[i],{pos:this.inputs[i],bus:'music',world:true,
          min:5.8,max:28,clear:true,send:this.send,loop:true,prio:2,fade:.041,gain,start:state.elapsed%period}) as Snd;
      } else { this.monitor[i].gain(gain,.05); this.monitor[i].send=this.send; }
    }
  }
  stopTest(){for(const h of this.monitor)h.stop(.105);this.monitor.length=0;}
  get buffered(){return !this.tape||this.tape.ready(.64);}
  start() {
    this.stopTest();
    this.testing=this.g.testing;
    if(!this.tape||!this.engine||this.stopped)return;
    this.tape.start();
    this.master=this.engine.voices.gen(T.STREAM,{as:artist+' · '+piece,src:this.tape.k,
      pos:this.front,world:true,clear:true,send:this.send,prio:3,min:6.5,max:34,radius:1.65,gain:1,fade:.028},'music');
  }
  pause(on:boolean){
    if(this.muted===on)return;
    this.muted=on;
    this.tape?.pause(on);
    if(on)this.stopTest();
  }
  tick(dt:number){
    if(this.muted)return this.time;
    if(this.master)this.master.send=this.send;
    const prev=this.time;
    this.time+=dt;
    const t=this.tape;
    if(t?.started&&!this.testing&&this.engine?.actx.state==='running'&&t.pos>0){
      const drift=t.pos/SR-this.time;
      this.time=Math.max(prev,this.time+drift*(Math.abs(drift)>.09?1:Math.min(1,dt*13)));
    }
    return this.time;
  }
  remove(){
    if(this.stopped)return;
    this.stopped=true;
    this.stopTest();
    this.master?.stop(.08);
    this.tape?.close();
  }
}
