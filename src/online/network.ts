import { START } from '../game/ahora/ideas';
import type { Adapter, Marker, Peer, Pose } from './api';
import { packLook, toLook, type Look } from './look';
import { STRANGER } from './names';
import { calls, colors, circuits, decodePose, encodePose, inCity, isInt, limit, relayIndex, validCode, validPose, words } from './protocol';

import { base } from './relay';
export { invitation } from './invitation';
export const nameOf=(id:number)=>calls[id-1]??'';
export const colorOf=(id:number)=>colors[id-1]??0xffe55c;
export const hex=(id:number)=>'#'+colorOf(id).toString(16).padStart(6,'0');
export const validId=(n:unknown): n is number => isInt(n,1,limit);
export const seconds=(t:number)=>Math.floor(Math.max(0,t)/60000)+':'+(Math.max(0,t)%60000/1000).toFixed(1).padStart(4,'0');
export type Result = {id:number;gate:number;time:number};
export type Race = {track:number;owner:number;start:number|null;members:Result[];ended:boolean;last:number};
type Frame={p:Pose;t:number};
type Guest={list:Frame[];phrase?:string;until?:number};
export const errors={
  capacity:['Se llenó el cupo gratuito. Puedes seguir jugando en solitario.', 'The free service is at capacity. Solo play is still available.'],
  expired:['Venció la conexión. Vuelve a entrar.', 'Session expired. Rejoin to continue.'],
  invalid:['Actualiza el juego y prueba otra vez.', 'Reload the game and try again.'],
  missing:['La sala ya cerró. Pídele otro enlace a tu causa.', 'That room closed. Ask your friend for a fresh link.'],
  full:['La sala ya tiene ocho personas.', 'All eight places are taken.'],
  gate:['Falta gente en la partida. Júntense en la marca.', 'Get the whole group to the start marker.'],
  slow:['Un toque, causa…', 'Give it a moment…'],
  roam:['Vuelve a la calle en modo libre.', 'Head outside in free roam.'],
  busy:['Ya hay un reto en marcha.', 'A challenge is already running.'],
  people:['Para arrancar se necesitan dos o más.', 'Get at least two players together to start.'],
  lost:['Se cortó la conexión. Puedes volver a entrar o seguir tu partida.', 'Connection lost. Rejoin or keep playing solo.']
} as const;
export type Reason = keyof typeof errors;
const reason=(key:unknown):Reason=>typeof key==='string'&&Object.hasOwn(errors,key)?key as Reason:'lost';
interface Hooks {
  change():void;
  notify(s:string):void;
  text(es:string,en:string):string;
}
export class Room {
  id=0;
  host=0;
  members:number[]=[];
  code='';
  plaza=false;
  pending=false;
  lastRoom='';
  error='';
  private shared?:Race;
  private practice?:Race;
  best=0;
  get race(){return this.practice??this.shared;}
  get training(){return !!this.practice;}
  private meet=false;
  private redirect='';
  private landingAt=0;
  private opening?:Pose;
  pin?:Marker & {id:number};
  private socket?:WebSocket;
  private timers:number[]=[];
  private peers=new Map<number,Guest>();
  private looks=new Map<number,Look>();
  private sent=false;
  private next=0;
  private lastPacket='';
  private lastSent=0;
  private hiddenAt=0;
  private lastSeen=0;
  private gps='';
  private local:Pose|null=null;
  private pulse=0;
  private first=false;
  private mine:Look|null=null;
  /** The relay passes on what somebody has in the hand. */
  private gear=false;
  constructor(readonly adapter:Adapter,readonly ui:Hooks) {}
  get active(){return this.id>0;}
  get self(){return this.race?.members.find(m=>m.id===this.id);}
  get racing(){return !!this.self && !!this.race?.start && !this.self.time && !this.race.ended;}
  get available(){return !!this.local;}
  /** The name of an own character, or the callsign of the place. Two with the same name are told apart by it. */
  name(id:number){
    const own=this.looks.get(id)?.name;
    if(!own)return nameOf(id);
    if(own===STRANGER)return STRANGER+' '+id;
    for(const [other,l] of this.looks)if(other!==id&&l.name.toLowerCase()===own.toLowerCase())return own+' · '+nameOf(id);
    return own;
  }
  look(id:number){return this.looks.get(id);}
  position(id:number){return id===this.id?this.local:this.peers.get(id)?.list.at(-1)?.p;}
  distance(id:number){const p=this.position(id),s=this.local;return p&&s?Math.round(Math.hypot(s.x-p.x,s.z-p.z)):null;}
  private handleError(key:unknown){
    this.error=this.ui.text(...errors[reason(key)] as [string,string]);
    this.ui.notify(this.error);
  }
  join(to:string,meet=false,redirect=''){
    if(this.pending||this.id||(!validCode(to)&&to!=='new'&&to!=='plaza'))return;
    this.meet=meet;this.redirect=redirect;
    this.opening=meet?this.adapter.sample()??undefined:undefined;
    this.error='';this.pending=true;this.lastRoom=to;this.ui.change();
    if(!base){ this.leave('lost'); return; }
    // The look goes with the address: no message of its own, and a relay of
    // the first version simply does not read it.
    const mine=this.adapter.look?.()??null;
    this.mine=mine?toLook(packLook(mine)):null;
    const extra=this.mine?'&look='+encodeURIComponent(JSON.stringify(packLook(this.mine))):'';
    let w:WebSocket;
    try{this.gear=false;w=this.socket=new WebSocket(base+'/v1/sala?room='+to+'&gear=1'+extra);}catch{this.leave('lost');return;}
    w.onmessage=e=>{
      if(this.socket!==w||typeof e.data!=='string'||e.data.length>1024)return;
      let pkt:unknown;
      try{pkt=JSON.parse(e.data);}catch{return;}
      if(!Array.isArray(pkt)||!pkt.length)return;
      this.lastSeen=performance.now();this.receive(pkt,this.lastSeen);
    };
    w.onclose=e=>{
      if(w!==this.socket)return;
      // Only an explicitly accepted invitation can fall back. Never loop or
      // retry on network failures, overload or a deliberate leave.
      if(this.pending&&meet&&validCode(to)&&(e.reason==='full'||e.reason==='missing')){
        const note=e.reason==='full'?this.ui.text('Se llenó esa sala.','That room is full.')
          :this.ui.text('Esa sala ya cerró.','That room closed.');
        this.leave();this.join('plaza',true,note);return;
      }
      this.leave(e.reason||'lost');
    };
    w.onerror=()=>{ /* onclose follows, including failed handshakes */ };
    this.timers.push(window.setTimeout(()=>{if(this.socket===w&&this.pending)this.leave('lost');},10500));
    this.timers.push(window.setInterval(()=>{
      if(!this.active||this.socket!==w)return;
      if(performance.now()-this.lastSeen>46000){this.leave('lost');return;}
      this.send('beat');
    },11200));
  }
  leave(why?:string){
    const w=this.socket;this.socket=undefined;
    if(w){w.onclose=w.onmessage=w.onerror=null;try{w.close(1000,'left');}catch{}}
    for(const t of this.timers)window.clearTimeout(t);
    this.timers=[];this.peers.clear();this.looks.clear();this.members=[];this.code='';this.plaza=false;
    this.id=this.host=0;this.pending=false;this.sent=false;this.first=false;
    this.opening=undefined;this.meet=false;this.landingAt=0;
    this.local=null;this.pin=this.shared=this.practice=undefined;this.next=this.pulse=this.hiddenAt=0;this.lastPacket='';
    this.adapter.clearWaypoint?.();this.gps='';
    if(w)this.adapter.draw([],0);
    if(why==='missing')this.lastRoom='';
    if(why)this.handleError(why);else this.error='';
    if(why&&this.redirect){this.error=this.redirect+' '+this.error;this.ui.notify(this.error);}
    this.redirect='';
    this.ui.change();
  }
  send(op:string,arg?:number|number[]){
    if(this.socket?.readyState!==1||this.socket.bufferedAmount>65536)return false;
    try{this.socket.send(JSON.stringify(arg===undefined?[op]:[op,arg]));return true;}catch{return false;}
  }
  private receive(msg:unknown[],now:number){
    const [op,a,b,c,d,e,f]=msg;
    if(op==='hello'&&this.pending)this.gear=d===1;
    const txt=this.ui.text;
    if(op==='hello'&&this.pending&&validId(a)&&typeof b==='string'&&validCode(b)&&typeof c==='boolean'){
      this.id=a;this.code=b;this.plaza=!!c;this.pending=false;this.lastRoom=b;
      if(this.mine)this.looks.set(a,this.mine);
      if(this.meet)this.landingAt=now+100;else this.capture(now);
      this.ui.notify(this.redirect?this.redirect+txt(' Entraste a la plaza.',' Joined a public room.'):
        this.meet?'Parque Kennedy · '+txt('Eres ','You’re ')+this.name(a):txt('Entraste como ','You’re ')+this.name(a));
      this.redirect='';
    } else if(!this.id)return;
    else if(op==='look'&&validId(a)&&a!==this.id){
      const l=toLook(b);
      if(l)this.looks.set(a,l);else this.looks.delete(a);
      if(!this.members.includes(a))return;
    }
    else if(op==='roll'&&validId(a)&&Array.isArray(b)&&b.length<=limit&&b.every(validId)&&b.includes(a)&&b.includes(this.id)&&new Set(b).size===b.length){
      if(this.first){
        for (const id of b)if(id!==this.id&&!this.members.includes(id))this.ui.notify(this.name(id)+txt(' llegó',' joined'));
        for (const id of this.members)if(!b.includes(id))this.ui.notify(this.name(id)+txt(' se fue',' left'));
      }
      this.first=true;this.host=a;this.members=b;
      for(const id of this.peers.keys())if(!b.includes(id))this.peers.delete(id);
      for(const id of this.looks.keys())if(!b.includes(id))this.looks.delete(id);
    }else if(op==='p'&&validId(a)&&a!==this.id&&this.members.includes(a)&&validPose(b,true)){
      const g=this.peers.get(a)??{list:[] as Frame[]};
      const p=decodePose(b),v=g.list.at(-1);
      if(v&&(p.lead!==v.p.lead||p.kind!==v.p.kind||now-v.t>1700||Math.hypot(p.x-v.p.x,p.y-v.p.y,p.z-v.p.z)>36))g.list=[];
      const first=!g.list.length;
      g.list.push({p,t:now});if(g.list.length>5)g.list.shift();this.peers.set(a,g);
      if(!first)return;
    }else if(op==='gone'&&validId(a)){this.peers.delete(a);}
    else if(op==='say'&&validId(a)&&isInt(b,0,words.length-1)){
      const g=this.peers.get(a),line=txt(...words[b] as unknown as [string,string]);
      if(g){g.phrase=line;g.until=now+3800;}
      this.ui.notify(this.name(a)+' · '+line);return;
    }else if(op==='pin'){
      this.pin=validId(a)&&inCity(b,c)?{id:a,x:Number(b)/10,z:Number(c)/10,color:colorOf(a),label:txt('Encuentro · ','Meet · ')+this.name(a)}:undefined;
      if(this.pin)this.ui.notify(this.pin.label);
    }else if(op==='lap'){
      const prev=this.shared,before=prev?.members.find(m=>m.id===this.id);
      if(a===null){this.shared=undefined;if(before)this.ui.notify(txt('Reto cerrado','Challenge closed'));}
      else {
        if(!isInt(a,0,circuits.length-1)||!validId(b)||!(c===null||isInt(c,-900000,5000))||
          !Array.isArray(d)||d.length>limit||typeof e!=='boolean'||!isInt(f,0,limit))return;
        if(!d.every(row=>Array.isArray(row)&&validId(row[0])&&isInt(row[1],1,circuits[a].points.length)&&isInt(row[2],0,900000)))return;
        const start=c===null?null:prev?.start&&prev.track===a&&!prev.ended?prev.start:now+Number(c);
        this.shared={track:a,owner:b,start,members:d.map(([id,gate,time])=>({id,gate,time})),ended:e,last:f};
        if(this.practice){
          if(!start&&!e)this.ui.notify(txt('Hay reto en la sala. Sal de la práctica para unirte.','Challenge in the room. End practice to join.'));
          return;
        }
        const l=this.self;
        if(before&&!l&&start&&!prev?.start)this.ui.notify(txt('La carrera empezó sin ti. No llegaste a la salida.','The race started without you. You missed the start.'));
        else if(l?.time&&!before?.time)this.ui.notify(txt('¡Meta! ','Finished! ')+seconds(l.time));
        else if(!prev||prev.ended)this.ui.notify(this.name(b)+' · '+txt(...circuits[a].title as unknown as [string,string]));
      }
      this.route();
    }else if(op==='err'){this.handleError(a);return;}
    else return;
    this.ui.change();
  }
  // Local warm-up on the very same course. It neither takes the room's
  // challenge slot nor asks an older relay to start a one-person race.
  train(){
    if(!this.id||this.shared&&!this.shared.ended||this.practice)return;
    this.practice={track:0,owner:this.id,start:null,ended:false,last:0,members:[{id:this.id,gate:1,time:0}]};
    this.route();this.ui.change();
  }
  stopTraining(){
    this.practice=undefined;this.route();this.ui.change();
  }
  private advance(now:number){
    const r=this.practice,p=this.local;
    if(!r||!p)return;
    const lap=r.members[0],points=circuits[0].points;
    const [x,z]=points[r.start?lap.gate:0];
    if(Math.hypot(p.x-x,p.z-z)>22)return;
    if(!r.start)r.start=now+3000;
    else if(now>r.start&&++lap.gate===points.length){
      const time=Math.round(now-r.start);
      this.best=Math.min(this.best||Infinity,time);
      this.stopTraining();
      this.ui.notify(this.ui.text('¡Meta! ','Finish! ')+seconds(time)+this.ui.text(' · Mejor ',' · Best ')+seconds(this.best));
      return;
    }
    this.route();this.ui.change();
  }
  private land(){
    const p=this.adapter.sample(),start=this.opening;
    this.landingAt=0;this.opening=undefined;
    // A slow handshake must never yank a player back after they have moved.
    if(!start||!p||p.kind!=='foot'||Math.hypot(p.x-start.x,p.z-start.z)>1||
      Math.hypot(p.x-START.p[0],p.z-START.p[2])>8||!this.adapter.land)return;
    // Opposing pairs, looking inwards. Slots are local constants, never
    // network coordinates. Other poses can only veto an occupied spot.
    // Stay in the loaded plaza and clear the railing corner near (-77.5,-4.5).
    const yaw=START.yaw-.26+[0,4,2,6,1,5,3,7][this.id-1]*Math.PI/4;
    for(const radius of [2.8,3.2,2.2])for(const offset of [0,.06,-.06]){
      const a=yaw+offset,x=START.p[0]-radius*Math.sin(a),z=START.p[2]-radius*Math.cos(a);
      if(this.members.some(id=>{
        const q=this.position(id);
        return id!==this.id&&q&&Math.hypot(q.x-x,q.z-z)<(q.kind==='foot'?1.25:4);
      }))continue;
      if(this.adapter.land(x,z,a))return;
    }
  }
  target():Marker|undefined{
    const r=this.race,s=this.self;
    if(!r||!s||s.time||r.ended)return this.pin;
    const track=circuits[r.track],i=r.start?s.gate:0,pt=track.points[i];
    if(!pt)return;
    const label=!i?this.ui.text('Partida','Start'):r.track===relayIndex&&r.last===this.id?this.ui.text('Le toca a tu causa','Friend’s turn'):
      i===track.points.length-1?this.ui.text('Meta','Finish'):this.ui.text('Pase ','Gate ')+i+' / '+(track.points.length-1);
    return {x:pt[0],z:pt[1],label,color:0xffd662};
  }
  private route(){
    const t=this.target(),key=t&&t!==this.pin?t.x+','+t.z:'';
    if(!this.local&&key || key===this.gps)return;
    if(!key)this.adapter.clearWaypoint?.();else if(t)this.adapter.waypoint(t.x,t.z);
    this.gps=key;
  }
  private capture(now:number){
    const p=this.adapter.sample(),out=p&&encodePose(p,this.gear);
    this.local=p&&validPose(out,true)?p:null;
    if(!this.local){
      this.gps='';
      if(this.sent&&this.send('gone')){this.sent=false;this.lastPacket='';this.hiddenAt=now;}
      return;
    }
    // The relay may ignore early poses after a hide. Resend once even
    // when the player stands still on the destination marker.
    if(this.hiddenAt && now-this.hiddenAt>=500){this.hiddenAt=0;this.sent=false;}
    const packet=out!.join(',');
    const wait=this.members.length<2?1700:195;
    if(this.sent&&now-this.lastSent<(packet===this.lastPacket?3200:wait))return;
    if(this.send('p',out!)){this.lastSent=now;this.sent=true;this.lastPacket=packet;}
  }
  private smooth(id:number,g:Guest,now:number):Peer{
    const list=g.list, end=list.at(-1)!,at=now-210;
    let a=list[0], b=a;
    for(const v of list){b=v;if(v.t>=at)break;a=v;}
    const p={...a.p};
    if(a!==b){
      const t=Math.max(0,Math.min(1,(at-a.t)/Math.min(380,Math.max(1,b.t-a.t))));
      p.x+=(b.p.x-p.x)*t;p.y+=(b.p.y-p.y)*t;p.z+=(b.p.z-p.z)*t;p.speed+=(b.p.speed-p.speed)*t;
      const dy=b.p.yaw-p.yaw;p.yaw+=Math.atan2(Math.sin(dy),Math.cos(dy))*t;
      if(t>.5){p.action=b.p.action;p.gear=b.p.gear;}
    }else if(at>b.t&&p.action!=='away'){
      const d=Math.min(.11,(at-b.t)/1000)*Math.max(-55,Math.min(55,p.speed));
      p.x+=Math.sin(p.yaw)*d;p.z+=Math.cos(p.yaw)*d;
      if(at-b.t>900&&Math.abs(p.speed)>.5){p.speed=0;p.action='away';}
    }
    return {...p,id,color:colorOf(id),name:this.name(id),look:this.looks.get(id),phrase:(g.until??0)>now?g.phrase??'':'',age:(now-end.t)/1000};
  }
  frame(dt:number){
    if(!this.active)return;
    const now=performance.now();
    if(this.landingAt){
      if(now<this.landingAt)return;
      this.land();
    }
    if(now>=this.next){this.next=now+45;this.capture(now);if(this.practice)this.advance(now);}
    const out: Peer[]=[];
    if(this.local)for(const [id,g] of this.peers)if(now-g.list.at(-1)!.t<16000)out.push(this.smooth(id,g,now));
    this.adapter.draw(out,dt,this.local?this.target():undefined);
    if(now>=this.pulse){this.pulse=now+1000;this.route();}
  }
}
