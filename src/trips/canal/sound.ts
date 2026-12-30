import { assetURL } from '../../core/gbin';
import type { TripLine } from '../story';

// Use the already unlocked context. Nothing plays until the player turns
// the cab radio on. Losing signal, skipping a line and leaving all cancel
// in-flight decodes. No microphone or external media is used.
export class ReceiverSound {
  private generation=0;
  private voice?:AudioBufferSourceNode;
  private wire?:GainNode;
  private aerial?:AudioBufferSourceNode;
  private cancel?:AbortController;
  private bus?:GainNode;
  constructor(private context?:AudioContext){
    if(!context)return;
    const ctx=context;
    this.bus=ctx.createGain();
    this.bus.gain.value=.75;
    this.bus.connect(ctx.destination);
    const filter=ctx.createBiquadFilter();filter.type='bandpass';filter.frequency.value=1340;filter.Q.value=.69;
    const n=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate),data=n.getChannelData(0);
    let seed=42;
    for(let i=0;i<n.length;i++){seed=Math.imul(48271,seed)|0;data[i]=seed/2147483648;}
    this.wire=ctx.createGain();this.wire.gain.value=.003;
    this.aerial=ctx.createBufferSource();this.aerial.buffer=n;this.aerial.loop=true;
    this.aerial.connect(filter).connect(this.wire).connect(this.bus);this.aerial.start();
  }
  tune(signal:number,spark:boolean) {
    const ctx=this.context;
    if(!ctx||!this.bus||!this.wire)return;
    this.wire.gain.setTargetAtTime(.005+(1-signal)*.073,ctx.currentTime,.036);
    if(!spark)return;
    const hit=(t:number,f:number,d:number)=>{
      const src=ctx.createOscillator(),v=ctx.createGain(),a=ctx.currentTime+t;
      src.frequency.value=f;v.gain.setValueAtTime(0,a);v.gain.linearRampToValueAtTime(.09,a+.006);
      v.gain.exponentialRampToValueAtTime(.0001,a+d);src.connect(v).connect(this.bus!);
      src.start(a);src.stop(a+d);
    };
    if(signal===1){hit(0,622,.18);hit(.092,932,.25);}else hit(0,323+signal*225,.068);
  }
  stop(){
    this.generation++;this.cancel?.abort();this.cancel=undefined;
    this.voice?.stop();this.voice=undefined;
  }
  async line(line:TripLine,finished:()=>void){
    this.stop();
    const turn=this.generation;
    const ctx=this.context;if(!ctx||!this.bus||!line.file)return false;
    const abort=this.cancel=new AbortController();
    try{
      const resp=await fetch(assetURL(line.file),{signal:abort.signal});
      if(!resp.ok)return false;
      const b=await ctx.decodeAudioData(await resp.arrayBuffer());
      if(turn!==this.generation||!this.bus)return false;
      const src=this.voice=ctx.createBufferSource();src.buffer=b;
      const band=ctx.createBiquadFilter();band.type='highpass';band.frequency.value=line.who==='Teo'?90:235;
      const hi=ctx.createBiquadFilter();hi.type='lowpass';hi.frequency.value=line.who==='Teo'?10800:6200;
      src.connect(band).connect(hi).connect(this.bus);
      src.onended=()=>{if(turn===this.generation){this.voice=undefined;finished();}};
      src.start();return true;
    }catch{return false;}
  }
  dispose(){
    this.stop();this.aerial?.stop();this.aerial=undefined;this.bus?.disconnect();this.bus=undefined;
  }
}

