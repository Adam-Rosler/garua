import { assetURL } from '../core/gbin';
import type { CausaRadio, RadioMode, RadioLine } from './radio';
import type { Car } from './streets';
import type { Motors } from './motors';
export type { RadioMode, RadioLine, RadioNow } from './radio';

type Effects = 'cardoor_close_2'|'door_open_2'|'crash_medium_1'|'horn_taxi_1'|'land_concrete_1'|
  'foot_concrete_1'|'foot_concrete_3'|'punch_whoosh_1'|'punch_2'|'ui_checkpoint'|'ui_cash_in_1'|'ui_objective';
type Clip = Effects|'tyre_skid_asphalt'|'ocean_mid'|'city_day'|'calm'|'race'|'night';
export type SynthCue = 'heal'|'fare'|'reverse'|'bat'|'stun'|'shot'|'reload'|'hit';
class Station {
  mode:RadioMode='car';
  volume=1;
  hour?:number;
  weather?:string;
  onLine?:(line:RadioLine)=>void;
  private station?:CausaRadio;
  private pending=false;
  private retry=0;
  get now(){return this.station?.now}
  next(){this.station?.next()}
  online(){this.retry=0;this.station?.online()}
  dispose(){this.station?.dispose()}
  update(ctx:AudioContext,out:AudioNode,driving:boolean,night:boolean,speech:boolean){
    const s=this.station;
    if(!s){
      if(this.mode==='off'||this.mode==='car'&&!driving||ctx.currentTime<this.retry)return false;
      if(!this.pending){
        this.pending=true;
        void import('./radio').then(({CausaRadio})=>{this.station=new CausaRadio()})
          .catch(()=>{this.retry=ctx.currentTime+10}).finally(()=>{this.pending=false});
      }
      return true;
    }
    s.mode=this.mode;s.volume=this.volume;s.hour=this.hour;s.weather=this.weather;s.onLine=this.onLine;
    return s.update(ctx,out,driving,night,speech);
  }
}
type Loop = {source:AudioBufferSourceNode; gain:GainNode; volume:number};

// A single AudioContext, unlocked synchronously in the Play tap. Only the active
// music bed stays decoded. Suspension pauses the sample clocks as well as audio.
export class Sound {
  /** Causa FM. Set `radio.mode` to 'off', 'car' (default) or 'always'. */
  // Keep station controls available on the title screen without fetching
  // the programme player until a station actually has something to play.
  readonly radio = new Station();
  private motors?:Motors;
  private loading=false;
  private retryAt=0;
  private age=0;
  private ctx?:AudioContext;
  private out?:GainNode;
  private cache = new Map<Clip, Promise<AudioBuffer>>();
  private retries = new Map<Clip,{at:number;delay:number}>();
  private loops = new Map<Clip,Loop>();
  private creating = new Set<Clip>();
  private enabled = false;
  private paused = false;
  private noMusic = typeof location !== 'undefined' && new URLSearchParams(location.search).has('nomusic');
  private lastMusic?:Clip;
  private stepTime=0;
  private right=false;
  private frame=0;
  private dead=false;
  private speech?:AudioBufferSourceNode;
  private onStage=false;
  private request?:AbortController;
  set(enabled:boolean,paused=this.paused) {
    this.enabled=enabled; this.paused=paused;
    if(this.dead) return;
    try {
      if(!enabled)this.stopVoice();
      if (!enabled||paused) { void this.ctx?.suspend().catch(()=>{}); return; }
      if(!this.ctx) {
        let ctx:AudioContext;
        try {ctx=new AudioContext({latencyHint:'interactive',sampleRate:32000});}
        catch {ctx=new AudioContext();}
        this.ctx=ctx;
        this.out=ctx.createGain();
        this.out.gain.value=.78;
        this.out.connect(ctx.destination);
        const silence=ctx.createBufferSource();
        silence.buffer=ctx.createBuffer(1,1,ctx.sampleRate); silence.connect(ctx.destination); silence.start();
      }
      void this.ctx.resume().catch(()=>{});
    } catch { this.enabled=false; }
  }
  /** Resume a WebKit context left in "interrupted" after a phone call or Siri. */
  touch() {
    if(this.enabled && !this.paused && !this.dead && this.ctx && this.ctx.state!=='running') {
      void this.ctx.resume().catch(()=>{});
    }
  }
  // A show borrows the unlocked audio clock. Quiet all street sources,
  // including always-on radio, without changing the listener’s presets.
  concert(on:boolean) {
    this.onStage=on;
    const ctx=this.ctx,out=this.out;
    if(!ctx||!out||this.dead)return;
    // The context keeps running for the set. Hold the dialogue playhead
    // at its sample so a character can finish the line on return.
    if(this.speech)this.speech.playbackRate.value=on?0:1;
    out.gain.cancelScheduledValues(ctx.currentTime);
    out.gain.setTargetAtTime(on?0:.78,ctx.currentTime,.04);
    return on&&this.enabled&&!this.noMusic?ctx:undefined;
  }
  // Use the context unlocked on Play. An Audio element created at a later
  // objective can require another gesture on iOS. Keep only this line in RAM.
  async voice(path:string) {
    this.stopVoice();
    const ctx=this.ctx;
    if(!this.enabled||!ctx||this.dead)return 0;
    const req=this.request=new AbortController();
    try {
      const response=await fetch(assetURL(path),{signal:req.signal});
      if(!response.ok)return 0;
      const clip=await ctx.decodeAudioData(await response.arrayBuffer());
      if(this.dead||req.signal.aborted||!this.enabled)return 0;
      const line=this.speech=this.source(clip,1.08,1,false).source;
      if(this.onStage)line.playbackRate.value=0;
      // Music and radio come back once the line is over.
      line.addEventListener('ended',()=>{if(this.speech===line)this.speech=undefined;});
      return clip.duration;
    } catch {return 0;}
    finally {if(this.request===req)this.request=undefined;}
  }
  stopVoice() {
    this.request?.abort();this.request=undefined;
    if(this.speech){this.speech.stop();this.speech=undefined;}
  }
  online() {this.retryAt=0;this.retries.clear();this.radio.online();}
  private clip(key:Clip) {
    let pending=this.cache.get(key);
    if(!pending) {
      const retry=this.retries.get(key);
      if(navigator.onLine===false || (retry && performance.now()<retry.at))return;
      const ctx=this.ctx!;
      pending=fetch(assetURL('mobile/audio/'+key+'.mp3')).then(r=>{
        if(!r.ok) throw Error('Missing sound');
        return r.arrayBuffer();
      }).then(b=>ctx.decodeAudioData(b));
      this.cache.set(key,pending);
      // A cellular interruption must not permanently silence the engine or
      // music. Only retry a requested clip, with backoff while disconnected.
      void pending.then(()=>this.retries.delete(key),()=>{
        if(this.cache.get(key)!==pending)return;
        this.cache.delete(key);
        const delay=Math.min(60000,(retry?.delay??1500)*2);
        this.retries.set(key,{at:performance.now()+delay,delay});
      });
    }
    return pending;
  }
  private source(b:AudioBuffer,volume:number,pitch:number,loop:boolean) {
    const ctx=this.ctx!, gain=ctx.createGain(),source=ctx.createBufferSource();
    source.buffer=b; source.playbackRate.value=pitch;
    gain.gain.value=volume; source.loop=loop;
    source.connect(gain); gain.connect(this.out!); source.start();
    source.onended=()=>{ source.disconnect(); gain.disconnect(); };
    return {source,gain,volume};
  }
  async play(key:Effects,volume=.7,pitch=1) {
    if (!this.enabled || !this.ctx || this.paused || this.dead) return;
    const at=this.ctx.currentTime;
    try {
      const clip=await this.clip(key);
      if (clip && !this.dead && !this.paused && this.enabled && this.ctx.currentTime-at<.65) this.source(clip,volume,this.motors?.pitch(key,pitch)??pitch,false);
    } catch { /* Silent play is always possible. */ }
  }
  cue(kind:SynthCue) {
    if (!this.enabled || !this.ctx || !this.out || this.paused || this.dead) return;
    const ctx=this.ctx, now=ctx.currentTime;
    const tone=(freq:number,endFreq:number,dur:number,vol:number,type:OscillatorType='sine',delay=0)=>{
      const osc=ctx.createOscillator(), g=ctx.createGain();
      osc.type=type;
      osc.frequency.setValueAtTime(freq,now+delay);
      if(endFreq!==freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20,endFreq),now+delay+dur);
      g.gain.setValueAtTime(.0001,now+delay);
      g.gain.linearRampToValueAtTime(vol,now+delay+.012);
      g.gain.exponentialRampToValueAtTime(.0001,now+delay+dur);
      osc.connect(g); g.connect(this.out!);
      osc.start(now+delay); osc.stop(now+delay+dur+.02);
      osc.onended=()=>{osc.disconnect();g.disconnect();};
    };
    if (kind==='heal') {
      tone(523.25,659.25,.16,.18,'triangle',0);
      tone(659.25,880,.24,.16,'sine',.10);
    } else if (kind==='fare') {
      tone(1046,1318,.11,.14,'triangle',0);
      tone(1568,1568,.15,.11,'sine',.07);
    } else if (kind==='reverse') {
      tone(920,920,.14,.11,'square',0);
    } else if (kind==='bat') {
      tone(210,75,.12,.26,'triangle',0);
    } else if (kind==='stun') {
      tone(1450,420,.14,.17,'sawtooth',0);
      tone(980,260,.12,.12,'square',.04);
    } else if (kind==='shot') {
      const len=Math.floor(ctx.sampleRate*.11);
      const buf=ctx.createBuffer(1,len,ctx.sampleRate);
      const ch=buf.getChannelData(0);
      for(let i=0;i<len;i++) ch[i]=(Math.random()*2-1)*Math.exp(-i/(len*.24));
      const src=ctx.createBufferSource(), f=ctx.createBiquadFilter(), g=ctx.createGain();
      src.buffer=buf; f.type='bandpass'; f.frequency.value=1100; f.Q.value=.7;
      g.gain.setValueAtTime(.32,now); g.gain.exponentialRampToValueAtTime(.001,now+.11);
      src.connect(f); f.connect(g); g.connect(this.out!);
      src.start(now); src.onended=()=>{src.disconnect();f.disconnect();g.disconnect();};
      tone(180,55,.09,.24,'triangle',0);
    } else if (kind==='reload') {
      tone(420,280,.06,.12,'triangle',0);
      tone(760,980,.07,.14,'triangle',.09);
    } else if (kind==='hit') {
      tone(1320,880,.055,.16,'triangle',0);
    }
  }
  /** What sells without words: the baker's rubber horn and the ice cream seller's two-note whistle. */
  vendor(kind:'bread'|'ice'|'static',volume=1) {
    if(!this.enabled||!this.ctx||!this.out||this.paused||this.dead||volume<.02)return;
    const ctx=this.ctx,now=ctx.currentTime;
    const note=(at:number,dur:number,from:number,to:number,type:OscillatorType,gain:number,cut:number)=>{
      const osc=ctx.createOscillator(),f=ctx.createBiquadFilter(),g=ctx.createGain();
      osc.type=type;f.type='bandpass';f.frequency.value=cut;f.Q.value=.9;
      osc.frequency.setValueAtTime(from,now+at);osc.frequency.linearRampToValueAtTime(to,now+at+dur);
      g.gain.setValueAtTime(.0001,now+at);g.gain.linearRampToValueAtTime(gain*volume,now+at+.03);
      g.gain.setValueAtTime(gain*volume,now+at+dur*.7);g.gain.exponentialRampToValueAtTime(.0001,now+at+dur);
      osc.connect(f);f.connect(g);g.connect(this.out!);
      osc.start(now+at);osc.stop(now+at+dur+.03);
      osc.onended=()=>{osc.disconnect();f.disconnect();g.disconnect();};
    };
    if(kind==='bread'){note(0,.34,352,330,'sawtooth',.34,820);note(.42,.5,350,292,'sawtooth',.34,760);}
    else if(kind==='ice'){note(0,.2,1580,1980,'square',.11,1900);note(.26,.36,1980,1480,'square',.11,1900);note(.7,.2,1580,1980,'square',.11,1900);}
    else note(0,.12,2400,900,'sawtooth',.06,1700);
  }
  private mix(key:Clip,volume:number,pitch=1) {
    const loop=this.loops.get(key);
    if (!loop) {
      if (volume<=0 || this.creating.has(key)) return;
      const task=this.clip(key);
      if(!task)return;
      this.creating.add(key);
      void task.then(buf=>{
        if (!this.dead && this.cache.get(key)===task) this.loops.set(key,this.source(buf,0,pitch,true));
      }).catch(()=>{}).finally(()=>this.creating.delete(key));
      return;
    }
    const now=this.ctx!.currentTime;
    if(Math.abs(loop.volume-volume)>.002) {
      loop.gain.gain.setTargetAtTime(volume,now,.13);
      loop.volume=volume;
    }
    if(Math.abs(loop.source.playbackRate.value-pitch)>.01) loop.source.playbackRate.setTargetAtTime(pitch,now,.07);
  }
  update(dt:number,speed:number,driving:boolean,walking:boolean,coast:boolean,night:boolean,skid:boolean,wanted:boolean,inside:boolean,
         car?:Car,cars:readonly Car[]=[],ear={x:0,z:0},first=false,low=false,gas?:number) {
    if(!this.enabled || this.paused || !this.ctx || this.dead) return;
    this.stepTime-=dt;
    if(walking && this.stepTime<=0) {
      this.stepTime=speed>3 ? .265:.425; this.right=!this.right;
      void this.play(this.right?'foot_concrete_1':'foot_concrete_3',.28,.94+Math.random()*.13);
    }
    this.age+=dt;
    this.frame-=dt; if(this.frame>0) return;
    this.frame=.055;
    const radio=!this.noMusic && this.radio.update(this.ctx,this.out!,driving,night,!!this.speech);
    const song=radio ? undefined : driving ? 'race' : night ? 'night':'calm';
    if (this.lastMusic && this.lastMusic!==song) {
      const old=this.loops.get(this.lastMusic);
      if(old) {
        old.gain.gain.setTargetAtTime(0,this.ctx.currentTime,.2);
        old.source.stop(this.ctx.currentTime+.95); this.loops.delete(this.lastMusic);
      }
      this.cache.delete(this.lastMusic);
    }
    this.lastMusic=song;
    if(song&&!this.noMusic) this.mix(song,(driving?.41:.26)*(this.speech ? .46 : 1));
    this.mix('city_day',inside?.06:coast?.10:.33);
    this.mix('ocean_mid',coast && !inside?.46:0);
    if(!this.motors&&!this.loading&&this.age>=this.retryAt&&(driving||wanted||this.age>5&&cars.length)){
      this.loading=true;
      void import('./motors').then(({Motors})=>{
        if(!this.dead)this.motors=new Motors(this.ctx!,this.out!);
      }).catch(()=>{this.retryAt=this.age+3}).finally(()=>{this.loading=false});
    }
    this.motors?.update(driving?car:undefined,cars,ear,first,low,gas,wanted,inside);
    this.mix('tyre_skid_asphalt',skid?.33:0);
  }
  dispose() {
    this.stopVoice();
    this.dead=true; this.radio.dispose(); this.cache.clear(); this.loops.clear(); this.retries.clear();
    void this.ctx?.close().catch(()=>{});
  }
}
