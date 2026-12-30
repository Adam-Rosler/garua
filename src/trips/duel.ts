import type { Ride } from './data';
import { DuelView, type Problem } from './duelView';
import { decodeFrame, issue, readCode, type Course, type DuelFrame } from './duelSignal';
export type { DuelFrame } from './duelSignal';

type CloseReason='cancel'|'left'|'lost'|'closed';
export type DuelOptions={
  root:HTMLElement; ride:Ride; es:boolean; future:boolean;
  onStart:()=>void; onFrame:(frame:DuelFrame)=>void; onClose:(reason:CloseReason)=>void;
};
export interface Duel {
  readonly active:boolean; readonly elapsed:number;
  readonly name:string; readonly peer:string;
  send(frame:DuelFrame):void;
  close():void;
}

const label='garua.versus.1';
const now=()=>performance.now();
const nickname=(s:unknown)=>typeof s==='string'&&s.length<=16&&/^[\p{L}\p{N} ._'-]+$/u.test(s)&&s.trim()===s;
const roomId=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('');
const codeError=(e:unknown):Problem=>e instanceof Error&&['course','local','remote','room'].includes(e.message)?e.message as Problem:'code';

// The browser owns ICE and the encrypted data transport. No discovery, media,
// signalling service or persistent player identifier. Each attempt is disposable.
export function openDuel(options:DuelOptions):Duel {return new Session(options);}

class Session implements Duel {
  private view:DuelView;
  private listeners=new AbortController();
  private pc?:RTCPeerConnection;
  private channel?:RTCDataChannel;
  private course:Course;
  private room='';
  private host=true;
  private state:'setup'|'gather'|'reply'|'connect'|'lobby'|'count'|'live'|'closed'='setup';
  private timer=0;
  private expires=0;
  private lastReceive=0;
  private burst=0;
  private windowAt=0;
  private ready=false;
  private otherReady=false;
  private sentHello=false;
  private sample=0;
  private stamp=0;
  private rtt=Infinity;
  private confirmed=false;
  private startAt=0;
  private countdown=0;
  private nextFrame=0;
  private final?:number;
  private remote?:DuelFrame;
  name='';
  peer='';
  get active(){return this.state==='live';}
  get elapsed(){return this.final??(this.active?Math.max(0,(now()-this.startAt)/1000):0);}

  constructor(private options:DuelOptions){
    this.view=new DuelView(options,this);
    const signal=this.listeners.signal;
    window.addEventListener('pagehide',()=>this.close(),{signal});
    document.addEventListener('visibilitychange',()=>{
      // Switching apps to paste codes is normal. Once both are ready, losing
      // the foreground must not silently start a race for an absent player.
      if(document.hidden&&this.ready&&!this.active)this.problem('hidden');
    },{signal});
  }

  async prepare(host:boolean,online:boolean,input:string,code:string) {
    if(this.state!=='setup')return;
    this.host=host;
    this.name=input.trim().normalize('NFC')||(host?'P1':'P2');
    if(!nickname(this.name)){this.view.error('name');return;}
    const course=this.course={id:this.options.ride.id,future:this.options.future,online};
    let invite:ReturnType<typeof readCode>|undefined;
    if(!host){
      try{invite=readCode(code,'offer',course);}
      catch(e){this.view.error(codeError(e));return;}
    }
    this.state='gather';
    this.view.busy('gather');
    let pc:RTCPeerConnection;
    try{
      this.room=invite?.room??roomId();
      pc=this.pc=new RTCPeerConnection({
        // A code can never set the server or opt someone into internet mode.
        iceServers:online?[{urls:'stun:stun.cloudflare.com:3478'}]:[],
        iceCandidatePoolSize:0,
      });
    } catch {this.problem('unsupported');return;}
    this.expires=now()+14000;
    this.timer=window.setInterval(()=>this.check(),1000);
    const failed=()=>{
      if(this.pc===pc&&(pc.connectionState==='failed'||pc.iceConnectionState==='failed'))this.problem('network');
    };
    pc.onconnectionstatechange=pc.oniceconnectionstatechange=failed;
    pc.ondatachannel=e=>{
      const c=e.channel;
      if(this.pc!==pc||this.host||this.channel||c.label!==label||!c.ordered||c.maxRetransmits!=null||c.maxPacketLifeTime!=null){
        c.close();return;
      }
      this.bind(c);
    };
    try {
      if(invite)await pc.setRemoteDescription(invite.description);
      else this.bind(pc.createDataChannel(label,{ordered:true}));
      if(this.pc!==pc)return;
      pc.onicegatheringstatechange=()=>{
        if(pc.iceGatheringState==='complete')this.gathered(pc);
      };
      await pc.setLocalDescription(host?await pc.createOffer():await pc.createAnswer());
      if(pc.iceGatheringState==='complete')this.gathered(pc);
    }catch{if(this.pc===pc)this.problem('network');}
  }
  private gathered(pc:RTCPeerConnection){
    if(this.pc!==pc||this.state!=='gather'||!pc.localDescription)return;
    pc.onicegatheringstatechange=null;
    let code:string;
    try{code=issue(pc.localDescription,this.course,this.room);}
    catch{this.problem('network');return;}
    this.state=this.host?'reply':'connect';
    // A guest may need to switch apps to send a reply, but a blocked network
    // should never leave their waiting screen open for a full invitation cycle.
    this.expires=now()+(this.host?300000:90000);
    this.view.exchange(this.host,code);
  }
  async answer(code:string){
    const pc=this.pc;
    if(!pc||this.state!=='reply')return;
    let response:ReturnType<typeof readCode>;
    try{response=readCode(code,'answer',this.course,this.room);}
    catch(e){this.view.error(codeError(e));return;}
    this.state='connect';
    this.view.busy('connect');
    this.expires=now()+25000;
    try{await pc.setRemoteDescription(response.description);}
    catch{if(this.pc===pc)this.problem('network');}
  }
  private bind(c:RTCDataChannel){
    this.channel=c;
    const opened=()=>{
      if(c!==this.channel||this.sentHello)return;
      this.sentHello=true;
      this.lastReceive=this.windowAt=now();
      this.expires=now()+15000;
      this.write(['hello',this.room,this.name]);
    };
    c.onopen=opened;
    c.onmessage=e=>{if(c===this.channel)this.receive(e.data);};
    c.onclose=c.onerror=()=>{if(c===this.channel)this.problem('network');};
    if(c.readyState==='open')opened();
  }
  private check(){
    const t=now();
    if(this.state!=='live'&&t>this.expires){this.problem(this.state==='reply'?'expired':'network');return;}
    if(!this.sentHello)return;
    if(t-this.lastReceive>30000){this.problem('network');return;}
    if(t-this.lastReceive>3000)this.write(['ping']);
  }
  private write(packet:unknown[]){
    const dc=this.channel;
    if(!dc||dc.readyState!=='open'||dc.bufferedAmount>65536){this.problem('network');return false;}
    try{dc.send(JSON.stringify(packet));return true;}
    catch{this.problem('network');return false;}
  }
  private receive(data:unknown){
    const t=now();
    if(t-this.windowAt>=1000){this.windowAt=t;this.burst=0;}
    if(++this.burst>96||typeof data!=='string'||data.length>256){this.problem('invalid');return;}
    let m:unknown;
    try{m=JSON.parse(data);}catch{this.problem('invalid');return;}
    if(!Array.isArray(m)){this.problem('invalid');return;}
    this.lastReceive=t;
    const [tag,n,alias]=m;
    if(tag==='bye'&&m.length===1){this.problem('left');return;}
    if(tag==='hello'&&m.length===3&&n===this.room&&nickname(alias)&&!this.peer&&this.state==='connect'){
      this.peer=alias;
      this.state='lobby';this.expires=t+300000;
      this.lobby();
      return;
    }
    if(!this.peer){this.problem('invalid');return;}
    if(tag==='ping'&&m.length===1){this.write(['pong']);return;}
    if(tag==='pong'&&m.length===1)return;
    if(tag==='ready'&&m.length===1&&this.state==='lobby'&&!this.otherReady){
      this.otherReady=true;this.lobby();return;
    }
    if(this.ready&&this.otherReady&&this.state==='lobby'){
      if(!this.host&&tag==='probe'&&m.length===2&&n===this.sample+1&&n<=3){
        this.sample=n;this.write(['echo',n]);return;
      }
      if(this.host&&tag==='echo'&&m.length===2&&n===this.sample&&n>0){
        this.rtt=Math.min(this.rtt,t-this.stamp);
        if(n<3)this.probe();
        else if(this.rtt>1500)this.problem('network');
        else if(this.write(['go',3400-Math.round(this.rtt/2)]))this.schedule(t+3400);
        return;
      }
      if(!this.host&&tag==='go'&&m.length===2&&this.sample===3&&Number.isInteger(n)&&n>=2650&&n<=3400){
        this.confirmed=true;
        if(this.write(['ack']))this.schedule(t+n);
        return;
      }
    }
    if(this.state==='count'&&this.host&&tag==='ack'&&m.length===1&&!this.confirmed){this.confirmed=true;return;}
    if((this.active||this.state==='count')&&tag==='p'){
      const next=decodeFrame(m);
      if(next&&(!this.remote||(!this.remote.finished&&next.stage>=this.remote.stage&&next.time>=this.remote.time))){
        this.remote=next;
        if(this.active)this.options.onFrame(next);
        return;
      }
    }
    this.problem('invalid');
  }
  arm(){
    if(this.state!=='lobby'||this.ready||document.hidden)return;
    this.ready=true;
    if(this.write(['ready']))this.lobby();
  }
  private lobby(){
    this.view.lobby(this.name,this.peer,this.ready,this.otherReady);
    if(this.ready&&this.otherReady){
      this.expires=now()+12000;
      if(this.host)this.probe();
    }
  }
  // Estimate one-way travel from the lowest of three round trips. Each device
  // uses its own monotonic clock, so unequal wall-clock settings are harmless.
  private probe(){
    this.stamp=now();
    this.write(['probe',++this.sample]);
  }
  private schedule(startAt:number){
    this.startAt=startAt;this.state='count';
    const countdown=()=>{
      if(this.state!=='count')return;
      const left=this.startAt-now();
      if(left<=0){
        if(!this.confirmed||document.hidden||left< -750){this.problem('network');return;}
        this.state='live';
        this.view.remove();
        this.options.onStart();
        if(this.active&&this.remote)this.options.onFrame(this.remote);
        return;
      }
      const value=Math.ceil(left/1000);
      if(value<=3)this.view.count(value);
      this.countdown=window.setTimeout(countdown,Math.max(1,left-(value-1)*1000));
    };
    countdown();
  }
  send(f:DuelFrame){
    if(!this.active||this.final!==undefined)return;
    const t=now();
    // Latest regular samples may be skipped under backpressure. Always send
    // the one terminal result, even in the same frame as the previous sample.
    if(!f.finished&&(t<this.nextFrame||(this.channel?.bufferedAmount??0)>8192))return;
    const packet=['p',f.x,f.z,Math.atan2(Math.sin(f.yaw),Math.cos(f.yaw)),f.speed,f.stage,f.time,f.driving,f.finished];
    if(!decodeFrame(packet)||!this.write(packet))return;
    this.nextFrame=t+60;
    if(f.finished)this.final=f.time;
  }
  private release(){
    clearInterval(this.timer);clearTimeout(this.countdown);
    const pc=this.pc,c=this.channel;
    this.channel=undefined;this.pc=undefined;
    if(c){
      c.onopen=c.onclose=c.onmessage=c.onerror=null;
      if(c.readyState==='open')try{c.send('["bye"]');}catch{}
      c.close();
    }
    if(pc){
      pc.ondatachannel=pc.onicegatheringstatechange=pc.oniceconnectionstatechange=pc.onconnectionstatechange=null;
      pc.close();
    }
    this.room='';
  }
  private problem(issue:Problem){
    if(this.state==='closed')return;
    if(this.active){this.finish(issue==='left'?'left':'lost');return;}
    this.reset();
    this.view.error(issue);
  }
  reset(){
    if(this.active||this.state==='closed')return;
    this.release();
    this.state='setup';this.peer='';
    this.sample=this.burst=0;this.rtt=Infinity;
    this.ready=this.otherReady=this.sentHello=this.confirmed=false;
    this.remote=undefined;
    this.view.setup(this.host);
  }
  private finish(reason:CloseReason){
    if(this.state==='closed')return;
    this.state='closed';
    this.listeners.abort();this.release();this.view.remove();
    this.options.onClose(reason);
  }
  cancel(){this.finish('cancel');}
  close(){this.finish('closed');}
}
