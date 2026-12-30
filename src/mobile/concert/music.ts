import {assetURL} from '../../core/gbin';
import {SR} from '../../audio/core';
import {lineTest} from '../../game/live/rock/audio';
import {channels,type Check} from '../../game/live/rock/show';
import {track} from '../../game/live/rock/track';
import {arrange} from '../../game/live/pena/music';
import {wrap,type Part,type Voice} from '../../game/live/pena/score';

type Source={node:AudioBufferSourceNode;level:GainNode;gain:number};
type Mode='check'|'master'|'listen'|Part;
function* lines(put:(name:string,x:Float32Array)=>void):Generator<void|'wait'>{
  for(const part of channels)put(part,yield* lineTest(part));
}

// Reuse the desk's actual isolated line tests and the original vals. Build
// them a few notes at a time, only for the show the player has entered.
export class Music{
  private ctx?:AudioContext;
  private bus?:GainNode;
  private tones=new Map<string,AudioBuffer>();
  private arrange?:Generator<void|'wait'>;
  private voices=new Map<string,Source>();
  private req?:AbortController;
  private mode?:Mode;
  private time=0;
  private epoch?:number;
  private silent=false;
  failed=false;
  constructor(private rock:boolean){}
  get pending(){return !!this.ctx&&this.rock&&!this.silent&&!this.tones.has('master');}
  get muted(){return !this.ctx||this.silent;}
  touch(){
    if(this.ctx&&this.ctx.state!=='running'&&!this.silent)void this.ctx.resume().catch(()=>{});
  }
  connect(ctx?:AudioContext){
    if(this.ctx===ctx)return;
    this.stop();
    this.bus?.disconnect();this.bus=undefined;
    this.ctx=ctx;
    if(!ctx)return;
    const bus=this.bus=ctx.createGain();
    bus.gain.value=.66;bus.connect(ctx.destination);
    if(!this.arrange&&!this.tones.size){
      const put=(name:string,pcm:Float32Array)=>{
        const buffer=ctx.createBuffer(1,pcm.length,SR);
        buffer.getChannelData(0).set(pcm);this.tones.set(name,buffer);
      };
      this.arrange=this.rock?lines(put):arrange(put);
    }
    if(this.pending&&!this.req)void this.load();
  }
  async load(){
    const ctx=this.ctx;
    if(!ctx||!this.pending||this.req)return;
    const req=this.req=new AbortController();
    this.failed=false;
    // A stuck codec can outlive the fetch. Free Retry even if the browser
    // never settles decodeAudioData, and discard a late answer below.
    const timeout=setTimeout(()=>{
      if(this.req!==req)return;
      this.req=undefined;this.failed=true;req.abort();
    },15000);
    try{
      const response=await fetch(assetURL(track.file),{signal:req.signal});
      if(!response.ok)throw Error('No recording');
      const buffer=await ctx.decodeAudioData(await response.arrayBuffer());
      if(buffer.duration<track.duration-.32)throw Error('Incomplete recording');
      if(this.req===req)this.tones.set('master',buffer);
    }catch{
      if(this.req===req)this.failed=true;
    }finally{
      clearTimeout(timeout);
      if(this.req===req)this.req=undefined;
    }
  }
  withoutSound(){
    this.silent=true;this.failed=false;
    this.req?.abort();this.req=undefined;
  }
  private voice(name:string,gain:number,loop=false,at=0,key=name){
    const ctx=this.ctx,clip=this.tones.get(name);
    if(!ctx||!clip||!this.bus||this.silent)return;
    const node=ctx.createBufferSource(),level=ctx.createGain();
    node.buffer=clip;node.loop=loop;
    level.gain.value=gain;
    node.connect(level);level.connect(this.bus);
    const source={node,level,gain};
    this.voices.set(key,source);
    node.onended=()=>{
      node.disconnect();level.disconnect();
      if(this.voices.get(key)===source)this.voices.delete(key);
    };
    node.start(ctx.currentTime,loop?wrap(at,clip.duration):Math.max(0,at));
    return source;
  }
  private serial=0;
  strike(voice:Voice){
    if(!this.ctx||this.voices.size>12)return;
    this.voice(voice,.89,false,0,'hand'+(++this.serial));
  }
  private update(){
    if(!this.mode||this.epoch!==undefined||this.silent||this.ctx?.state!=='running')return;
    if(this.mode==='master'){
      if(!this.tones.has('master'))return;
      this.voice('master',1,false,this.time);
    }else if(this.mode==='check'){
      if(!this.tones.has('guitar'))return;
      for(const part of channels)this.voice(part,0,true,this.time);
    }else{
      if(!this.tones.has('cajon'))return;
      this.voice('guitarra',.92,true,this.time);
      this.voice('cajon',this.mode==='cajon'?.38:.72,true,this.time);
    }
    this.epoch=this.ctx.currentTime-this.time;
  }
  monitor(check:Check){
    if(!this.ctx||check.done)return;
    for(let i=0;i<channels.length;i++){
      const source=this.voices.get(channels[i]),gain=check.monitor(i)*.64;
      if(!source||source.gain===gain)continue;
      source.gain=gain;
      source.level.gain.setTargetAtTime(gain,this.ctx.currentTime,.035);
    }
  }
  start(mode?:Mode,offset=0){
    this.stop();this.mode=mode;this.time=offset;
    this.update();
  }
  private stop(){
    this.time=this.now;
    this.epoch=undefined;
    for(const {node,level} of this.voices.values()){
      const now=node.context.currentTime;
      level.gain.cancelScheduledValues(now);
      level.gain.setTargetAtTime(0,now,.012);
      node.stop(now+.052);
    }
    this.voices.clear();
  }
  // Input and frames read the same absolute clock, including a two-bar
  // negative count-in. Muted sessions run on the game's own simulation dt.
  get now(){
    if(this.ctx&&this.epoch!==undefined)return Math.max(this.time,this.ctx.currentTime-this.epoch);
    return this.time;
  }
  tick(dt:number){
    if(this.arrange&&this.ctx){
      const end=performance.now()+1.65;
      do{
        const at=this.arrange.next();
        if(at.done)this.arrange=undefined;
        if(at.done||at.value==='wait')break;
      }while(performance.now()<end);
    }
    this.update();
    this.time=this.epoch===undefined?this.time+dt:this.now;
    return this.time;
  }
  dispose(){
    this.stop();this.req?.abort();this.req=undefined;
    this.bus?.disconnect();this.ctx=undefined;this.tones.clear();this.arrange=undefined;
  }
}
