/** Street story direction. A cutscene may be skipped, so gameplay state,
 * item handoffs, vehicle seating and every choice live outside camera takes. */
import type { Actor, V3Like, Vehicle } from '../../core/types';
import type { Body } from '../cast';
import { Cancelled } from '../flow';
import { Fail, type NpcOpt, type Scr } from '../script';
import type { L, P3 } from '../types';
import { ahead, d2, floorAt, T, yawTo } from '../util';
import { adultsOnly, lamp } from './deuda/kit';

export function check(s:Scr) {
  if(!s.f.alive)throw new Cancelled(s.f.why);
  if(s.st.failed||s.g.downReason)throw new Fail(s.st.failed||s.g.downReason);
}
export function ground(s:Scr,x:number,z:number,ref?:number):P3{
  const y=s.ctx.world?.groundY?.(x,z);
  const base=ref??(Number.isFinite(y)?y:s.pos[1]);
  return [x,floorAt(s.ctx,x,z,base+1),z];
}
export function near(s:Scr,p:V3Like,yaw:number,f:number,r=0):P3{
  const pt=ahead(p,yaw,f,r);return ground(s,pt[0],pt[2],pt[1]);
}
export async function prepare(s:Scr,at:P3,yaw:number,hour:number,weather:string,names:Record<string,string>){
  check(s);
  if(s.car||s.me.ragdoll||s.ctx.player?.inside)throw new Fail(T('Sal a la calle y acércate a pie.', 'Head outside and approach on foot.'));
  const env=s.ctx.env,tempo=env.timeScale,police=s.ctx.police as any,me=s.me;
  s.vars.names=names;
  const initial=s.g.hud.fadeSerial;
  s.f.defer(()=>{
    if(s.ctx.player?.ent===me)me.lookAt=null;
    env.timeScale=tempo;env.setWeather('auto',2);
    police?.suspend?.(false);
    // A cancelled loading shot has no scene of its own to lift the curtain.
    if(s.g.hud.black&&s.g.hud.fadeSerial!==initial&&!s.g.isLoading&&!s.g.downReason)
      void s.g.hud.releaseFade(s.g.hud.fadeSerial,.28);
  });
  await s.black(true,.32);
  s.hour(hour);env.setWeather(weather,.55,3);env.timeScale=4;
  police?.suspend?.(true);
  await s.place(at,yaw,{fade:false});check(s);
  s.f.defer(s.g.hush(at,62));adultsOnly(s);
  s.sfx('ui_checkpoint',undefined,{bus:'ui',gain:.27,pitch:.78});
}
export const face=(s:Scr,actor:Body,p:V3Like,target:V3Like=s.pos)=>{
  actor.stop();actor.leaveSeat();actor.put(p,yawTo(p,target));actor.gaze(target);
  return actor;
};
export function performer(s:Scr,key:string,pos:P3,opt:NpcOpt={},target:V3Like=s.pos){
  const b=s.npc(key,key,pos,yawTo(pos,target),{tough:true,age:'adult',name:s.vars.names?.[key],...opt});
  face(s,b,b.pos,target);return b;
}
export function practical(s:Scr,p:V3Like,yaw:number,warm=true){
  // Amber street lamp plus a soft blue sky from the vacant side of the road.
  const off=lamp(s,ahead(p,yaw,-1.1,1.55,2.9),warm?[21,14,8]:[10,16,20],6.5);
  const fill=lamp(s,ahead(p,yaw,.9,-2.5,2.5),[5.7,8.2,10.4],5);
  return ()=>{off();fill();};
}
export function look(s:Scr,b:Body){
  s.me.lookAt=ahead(b.pos,b.a.yaw,0,0,1.49);b.gaze(s.me);
}
export function frame(s:Scr,people:(Actor|Body)[],side=1){
  const actors=people.map(q=>(q as Body).a??q as Actor);
  s.cine.cover(actors,{wideFirst:false,side});
}
export function introduce(s:Scr,p:V3Like,y:number,side=1,subjects:Actor[]=[s.me],seconds=3.5){
  s.shot({from:ahead(p,y,-5.4,side*4.1,1.07),to:ahead(p,y,-1.5,side*3.1,1.67),
    look:ahead(p,y,.84,0,1.26),lookTo:ahead(p,y,.8,0,1.49),subjects,
    fov:34,fovTo:28,dur:seconds,hand:.045,ease:'io',aperture:3.4});
}
export async function decision(s:Scr,key:string,b:Body,q:L,choices:L[]){
  let chosen=0;
  await s.scene(key,async u=>{
    look(u,b);u.shot(u.cine.single(u.me,b.a,{close:true,dur:6}));
    chosen=await u.choice(q,choices,{who:b.a.name,fallback:0,label:key});
  },{skip:false});
  check(s);return Math.max(0,Math.min(choices.length-1,chosen));
}
/** Cut to a new mark while the player is on foot. Callers explicitly reveal
 * the frame in their next shot, after the world has finished streaming. */
export async function move(s:Scr,at:P3,yaw:number){
  await s.black(true,.34);check(s);
  await s.place(at,yaw,{fade:false});check(s);
  s.f.defer(s.g.hush(at,38));
}
export async function drive(s:Scr,car:Vehicle,other:Body,seat=1){
  if(!other.sitIn(car,seat))s.fail(T('El asiento está ocupado.', 'That seat is taken.'));
  s.f.defer(()=>{if(other.a.seat?.v===car)other.leaveSeat();});
  await s.takeWheel(car);check(s);
  s.failIf(()=>!other.alive,T('Perdiste a tu acompañante.', 'You lost your passenger.'));
}
export async function park(s:Scr,car:Vehicle,passenger:Body,spot:P3,yaw:number){
  if(s.car!==car)await s.getIn(car);
  await s.brake();check(s);
  await s.getOut(T('Baja del carro.', 'Get out of the car.'));check(s);
  await s.black(true,.32);passenger.leaveSeat();
  await s.place(spot,yaw,{fade:false});check(s);
  face(s,passenger,near(s,s.pos,yaw,1.9,.36));
  s.f.defer(s.g.hush(s.pos,28));
}
export const label=(s:Scr,text:L,n:number,m:number)=>{
  s.g.hud.toast(text,{title:T('Indicio '+n+' de '+m,'Clue '+n+' of '+m),kind:'good',icon:'photo',dur:4});
  s.sfx('ui_checkpoint',undefined,{bus:'ui',gain:.52});
};
export async function interact(s:Scr,p:V3Like,what:L,r=2.2){
  await s.use(p,what,{goal:what,r,hold:.55,mark:true});
  check(s);
  s.sfx('ui_checkpoint',undefined,{bus:'ui',gain:.45});
}
export function limitRange(s:Scr,at:V3Like,d:number){
  s.failIf(()=>d2(at,s.pos)>d,T('Te alejaste de la conversación.', 'You left the conversation.'));
}
