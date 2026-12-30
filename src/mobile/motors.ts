import { Siren } from '../audio/siren';
import type { Car } from './streets';

type Point = {x:number; z:number};
type Motor = readonly [idle:number, red:number, cylinders:number, first:number, edge:number, rough:number, horn:number, diesel?:boolean];
const sedan:Motor=[740,6350,4,10,.46,.07,1];
const taxi:Motor=[835,5900,4,9,.66,.28,1.09];
const small:Motor=[850,6150,3,10,.59,.16,1.18];
const combi:Motor=[780,4230,4,7,.79,.54,.8,true];
const heavy:Motor=[630,2800,6,6,.59,.23,.67,true];
const bike:Motor=[1430,9400,1,10,.86,.29,1.32];
const trike:Motor=[1380,8200,1,7,.68,.51,1.23];
const sports:Motor=[860,7400,6,14,.74,.09,.93];
export function family(v:Car):Motor {
  const n=v.model.root.name.toLowerCase();
  if(/mototaxi|trimoto/.test(n))return trike;
  if(/moto|bike/.test(n)||v.variant===57)return bike;
  if(/bus|truck|micro/.test(n))return heavy;
  if(/rutero|combi|van|pickup/.test(n))return combi;
  if(/lucero|wawa/.test(n)||v.variant===56)return small;
  if(/taxi|old_sedan/.test(n))return taxi;
  return n.includes('sports')?sports:sedan;
}

function gain(c:AudioContext,out:AudioNode){
  const g=c.createGain();g.gain.value=0;g.connect(out);return g;
}
function retire(c:AudioContext,g:GainNode,...sources:AudioScheduledSourceNode[]){
  g.gain.setTargetAtTime(0,c.currentTime,.026);
  for(const s of sources)s.stop(c.currentTime+.15);
  sources[0].onended=()=>g.disconnect();
}
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const ratios=[1,.59,.398,.291,.226,.18];
class Engine {
  readonly voice:OscillatorNode;
  readonly volume:GainNode;
  private tone:BiquadFilterNode;
  private air:BiquadFilterNode;
  private hiss:GainNode;
  private noise:AudioBufferSourceNode;
  private gear=0;
  private shift=0;
  private speed:number;
  private airAt=-1;
  private rolling=false;
  private last:number;
  private age=0;
  readonly spec:Motor;
  constructor(private c:AudioContext,out:AudioNode,readonly car:Car,buffer:AudioBuffer){
    const [,red,count,first,edge,rough]=this.spec=family(car);
    this.last=c.currentTime;this.speed=Math.abs(car.speed);
    while(this.gear<5&&this.speed*ratios[this.gear]>first*.82)this.gear++;
    this.volume=gain(c,out);
    this.voice=c.createOscillator();
    // One 720-degree cycle. Add the spectrum of every firing separately
    // so uneven cylinders also leave half-orders between the main peaks.
    const re=new Float32Array(73),im=new Float32Array(73);
    for(let k=1;k<re.length;k++){
      const roll=(1-Math.exp(-k*.52))*Math.exp(-k/(edge*19+count*2));
      for(let j=0;j<count;j++){
        const phase=2*Math.PI*k*(j+.002*rough*j*j)/count;
        const amp=roll*(1+rough*Math.cos(j*2.1))/(1+.18*k);
        re[k]+=amp*Math.cos(phase);im[k]+=amp*Math.sin(phase);
      }
    }
    this.voice.setPeriodicWave(c.createPeriodicWave(re,im));
    this.voice.frequency.value=Math.min(red,this.spec[0]+this.speed*red/first*ratios[this.gear])/120;
    this.tone=c.createBiquadFilter();this.tone.Q.value=1;
    this.voice.connect(this.tone).connect(this.volume);
    this.noise=c.createBufferSource();this.noise.buffer=buffer;this.noise.loop=true;
    this.air=c.createBiquadFilter();this.air.type='bandpass';this.air.Q.value=.72;
    this.hiss=gain(c,this.volume);
    this.noise.connect(this.air).connect(this.hiss);
    this.noise.start();this.voice.start();
  }
  update(level:number,gas:number|undefined,cabin:boolean,doppler=1){
    const now=this.c.currentTime,dt=Math.min(.2,Math.max(.016,now-this.last));this.last=now;
    const [idle,red,,first,edge,rough,,diesel]=this.spec;
    const v=Math.abs(this.car.speed),reverse=this.car.speed<-.1;
    const accel=(v-this.speed)/dt;this.speed=v;this.age+=dt;
    let load=reverse?clamp(.34+accel*.2):this.car.brake?0:clamp(gas??(v>.1?.18+accel*.23:0));
    const ratio=v/first;
    if(reverse)this.gear=0;
    else if(now>this.shift){
      const rev=ratio*ratios[this.gear];
      if(rev>.66+.29*load&&this.gear<5){this.gear++;this.shift=now+(diesel?.31:.18)}
      else if(rev<.27&&this.gear>0){this.gear--;this.shift=now+.13}
    }
    if(now<this.shift)load*=.07;
    if(v>4)this.rolling=true;
    if(this.rolling&&v<.45){this.rolling=false;if(this.spec===heavy)this.airAt=now}
    const flutter=rough*(Math.sin(this.age*13.1)+.6*Math.sin(this.age*18.4));
    const rpm=Math.min(red,Math.max(idle*(1+1.1*load),red*ratio*ratios[this.gear]));
    const rev=rpm/red;
    this.voice.frequency.setTargetAtTime(rpm/120*(1+.028*flutter)*doppler,now,.055);
    this.tone.frequency.setTargetAtTime((cabin?.52:1)*(260+rev*780+edge*load*1700),now,.048);
    const release=this.airAt<0?0:Math.exp((this.airAt-now)*4.4);
    this.air.frequency.setTargetAtTime(release>.1?2800:reverse?1650:diesel?1080:640+27*v,now,.05);
    this.hiss.gain.setTargetAtTime(.016+clamp(v/27)*.15+rough*.14*(1+.6*flutter)+release*1.12+(reverse?.11:0),now,.03);
    this.volume.gain.setTargetAtTime(level*(.074+.105*load+.048*rev)*(1+flutter*.07)*(cabin?.84:1),now,.042);
  }
  stop(){retire(this.c,this.volume,this.voice,this.noise)}
}

class Pursuit {
  private osc:OscillatorNode;
  private volume:GainNode;
  private pattern:Siren;
  private last:number;
  private start:number;
  constructor(private c:AudioContext,out:AudioNode,seed:number){
    this.last=this.start=c.currentTime;
    this.pattern=new Siren(seed,'siren_police');
    this.volume=gain(c,out);
    this.osc=c.createOscillator();
    this.osc.setPeriodicWave(c.createPeriodicWave(new Float32Array(6),new Float32Array([0,1,.21,.17,.04,.05])));
    this.osc.frequency.value=this.pattern.advance(0);
    this.osc.connect(this.volume);this.osc.start();
    // One subdued street return. The light client has no acoustic ray casts.
    const echo=c.createDelay(.12),send=c.createGain();
    send.gain.value=.16;echo.delayTime.value=.068;
    this.volume.connect(echo).connect(send).connect(out);
  }
  update(distance:number,rate:number,muffle:boolean){
    const now=this.c.currentTime,dt=Math.min(.2,now-this.last);this.last=now;
    const f=this.pattern.advance(dt)*rate;
    this.osc.frequency.setTargetAtTime(f,now,.026);
    const g=.052*(muffle?.58:1)*Math.min(1,13/Math.max(distance,1));
    this.volume.gain.setTargetAtTime(g*(1-.47*clamp((now-this.start)/14)),now,.085);
  }
  stop(){retire(this.c,this.volume,this.osc)}
}

/** At most one nearby engine in addition to the player's, one pursuit
 * voice across the whole convoy. The same small noise buffer feeds both. */
export class Motors {
  engine?:Engine;
  siren?:Pursuit;
  private passing?:Engine;
  private noise:AudioBuffer;
  private last=0;
  private cop?:Car;
  private copDistance=0;
  private passDistance=0;
  private serial=941;
  constructor(private c:AudioContext,private out:AudioNode){
    this.noise=c.createBuffer(1,24011,24000);
    const x=this.noise.getChannelData(0);
    for(let i=0;i<x.length;i++)x[i]=(Math.random()*2-1)*Math.min(1,i/48,(x.length-1-i)/48);
  }
  update(car:Car|undefined,cars:readonly Car[],ear:Point,first:boolean,low:boolean,gas:number|undefined,wanted:boolean,inside:boolean){
    const now=this.c.currentTime,dt=Math.max(.025,now-this.last);
    this.last=now;
    const cabin=!!car&&first&&family(car)!==bike&&family(car)!==trike;
    if(car!==this.engine?.car){
      this.engine?.stop();
      this.engine=car?new Engine(this.c,this.out,car,this.noise):undefined;
    }
    this.engine?.update(1,gas,cabin);
    let pass:Car|undefined,cop:Car|undefined,near=22,best=22,dist=Infinity;
    for(const v of cars){
      if(v===car)continue;
      const x=v.x-ear.x,z=v.z-ear.z,r2=x*x+z*z;
      if(wanted&&v.chase&&r2<dist*dist){cop=v;dist=Math.sqrt(r2)}
      if(!inside&&!(low&&car)&&Math.abs(v.speed)>1&&r2<22*22){
        const r=Math.sqrt(r2);
        const score=r*(v===this.passing?.car ? .8 : 1);
        if(score<best){best=score;pass=v;near=r}
      }
    }
    const rate=(d:number)=>343/(343+Math.max(-42,Math.min(42,d/dt)));
    if(pass!==this.passing?.car){
      this.passing?.stop();
      this.passing=pass?new Engine(this.c,this.out,pass,this.noise):undefined;
      this.passDistance=near;
    }
    this.passing?.update((car?.32:.68)*clamp((22-near)/18),undefined,cabin,rate(near-this.passDistance));
    this.passDistance=near;
    if(wanted){
      this.siren??=new Pursuit(this.c,this.out,++this.serial);
      if(!cop)dist=36;
      this.siren.update(dist,cop===this.cop?rate(dist-this.copDistance):1,cabin||inside);
      this.cop=cop;this.copDistance=dist;
    }else if(this.siren){this.siren.stop();this.siren=undefined;this.cop=undefined}
  }
  pitch(key:string,pitch:number){
    const f=this.engine?.spec;
    if(!f)return pitch;
    if(key==='horn_taxi_1')return f[6];
    if(key==='crash_medium_1'||key==='cardoor_close_2')return pitch*(f[7]?.86:f===small?1.13:1);
    return pitch;
  }
}
