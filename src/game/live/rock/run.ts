import type { Actor } from '../../../core/types';
import type { Player } from '../../../player/player';
import type { Thing } from '../../acts/shapes';
import { MEDAL, medal, medalOf, award } from '../../acts/common';
import type { Game } from '../../game';
import { Cancelled } from '../../flow';
import { Fail,type Scr } from '../../script';
import type { L, P3 } from '../../types';
import { d2,d3,T } from '../../util';
import { adultsOnly } from '../deuda/kit';
import { relax } from '../pena/motion';
import { Band } from './band';
import { players } from './players';
import { Sound } from './audio';
import { Camera } from './camera';
import { credit,levels,live } from './hud';
import { Lights } from './lights';
import { hand } from './movement';
import { BAR, channels, Check, Concert, controls, id, pads, title, type CheckInput,type Pad } from './show';
import { recorded } from '../spoken';
import { dedication,GOLD,GOOD,HINT,HISTORY,hosts,MISSED,OFFER,singers,THANKS } from './lines';
import { guest } from './real';
import { capModel,deskX,padX,shuttle,turn,Venue,yaw } from './venue';

const sessions=new WeakMap<Game,Gig>();
export const session=(g:Game)=>sessions.get(g);
export {dedication};

/** Everything that occupies the passage belongs to this activity flow. */
class Gig {
  readonly venue:Venue;
  readonly band:Band;
  readonly camera:Camera;
  readonly lights:Lights;
  readonly sound:Sound;
  readonly hero:Actor;
  readonly caps:Thing[];
  check?:Check;
  show?:Concert;
  private house=0;
  private lx=deskX(0);
  private lz=.07;
  private rx=padX(1);
  constructor(readonly s:Scr){
    const {g,f}=s;
    this.hero=s.me;
    this.venue=new Venue(g);
    f.defer(()=>this.venue.remove());
    this.band=new Band(this.venue);
    f.defer(()=>this.band.remove());
    this.camera=new Camera(s,this.venue);
    this.lights=new Lights(this.venue,this.band);
    f.defer(()=>this.lights.remove());
    this.sound=new Sound(g,channels.map(k=>this.band.focus(k,1)),this.venue.put(0,1.257,2.55));
    f.defer(()=>this.sound.remove());
    this.caps=channels.map((_,i)=>this.venue.add(capModel(g),this.venue.atDesk(deskX(i),.961,.07)));
    sessions.set(g,this);
    f.defer(()=>sessions.delete(g));
    s.failIf(()=>!this.band.safe||s.me!==this.hero||s.me.ragdoll||d3(this.hero.pos,this.venue.desk)>3.1,
      T('Se cortó la función.','The show was interrupted.'));
    s.every(dt=>{
      if(this.check||this.show)return;
      this.sound.warm();
      this.house+=dt;
      this.update(dt,this.house);
    });
  }
  private operate(dt:number){
    const {venue:v,hero:a,check,show}=this;
    const k=Math.min(3,check?.index??2), u=Math.min(1,dt*12);
    if(check){
      for(let i=0;i<4;i++)this.caps[i].set(v.atDesk(deskX(i),.961,shuttle(check.trim[i])));
      this.lx+=(deskX(k)-this.lx)*u;
      this.lz+=(shuttle(check.trim[k])-this.lz)*u;
    }
    const button=show?.armed??show?.next?.pad;
    this.rx+=(padX(button?pads.indexOf(button):1)-this.rx)*u;
    const push=show?Math.max(0,1-(show.time-show.pressAt)*5.3):0;
    hand(a,1,v.atDesk(this.lx,1.025,this.lz+.024),turn(Math.PI,1.486,1.45),'relaxed');
    hand(a,-1,v.atDesk(this.rx,1.12-.108*push,.13),turn(Math.PI,1.51,-1.47),'relaxed');
    a.lookAt=show?this.band.focus(show.active?.feature??'voice'):check?v.atDesk(this.lx,.93,.014):this.band.focus('voice');
  }
  update(dt:number,time:number){
    this.operate(dt);
    this.band.update(dt,time,this.check,this.show);
    this.lights.update(dt,time,this.check,this.show);
  }
  active(dt:number) {
    const {s}=this;
    this.sound.pause(s.g.hud.busy);
    if(dt<=0||s.g.hud.busy)return false;
    if(s.ctx.input.pressed('enter'))throw new Cancelled('leave the gig');
    return true;
  }
  say(k:'voice'|'guitar'|'keys',text:L) {
    return this.s.g.dialog.speak(this.s.f,guest?null:this.band.crew[k].a,guest?hosts[k]??'Causa FM':players[k]!.name!,text,{skippable:true,gestures:false,id:recorded(singers[k],text.es)});
  }
}

async function soundcheck(s:Scr,gig:Gig) {
  const {g,f}=s,input=s.ctx.input;
  const state=gig.check=new Check(g.acts.times[id]??0);
  const draw=levels(s,state);
  f.defer(()=>{gig.sound.stopTest();gig.check=undefined;});
  gig.camera.desk(2.5);
  let auto:CheckInput|undefined, viewed=-1;
  draw();
  await f.step('tributo_rock:levels',f.poll(dt=>{
    if(!gig.active(dt))return;
    const i=state.index;
    state.update(dt,auto??{
      axis:input.axis('left','right'),store:input.pressed('use'),solo:input.pressed('jump'),
    });
    auto=undefined;
    gig.sound.check(state);
    gig.update(dt,state.elapsed);
    if(state.index>i){
      s.sfx('ui_checkpoint',undefined,{bus:'ui',gain:.25,pitch:1+i*.087});
      if(!state.done)gig.camera.desk(1.01);
    }
    if(viewed!==state.index&&!state.done&&state.age>(state.index?.66:1.15)){
      viewed=state.index;
      gig.camera.performer(state.part);
    }
    draw();
    return state.done;
  },'console'),{do:'script',tick:()=>{auto=state.guide();}});
  return state.bad;
}

async function concert(s:Scr,gig:Gig,watching:boolean){
  const state=gig.show=new Concert(watching);
  const input=s.ctx.input,draw=live(s,state);
  s.f.defer(()=>{gig.show=undefined;gig.sound.remove();});
  gig.sound.start();
  gig.camera.update(0);
  draw();
  let auto:Pad|undefined;
  await s.f.step('tributo_rock:'+(watching?'audience':'lights'),s.f.poll(dt=>{
    if(!gig.active(dt))return;
    const press=watching?undefined:auto??pads.find(p=>input.pressed(controls[p]));
    auto=undefined;
    const fired=state.advance(gig.sound.tick(dt),press);
    if(fired)gig.lights.fire(fired);
    gig.update(dt,state.time);
    gig.camera.update(state.time);
    draw();
    return state.over;
  },'set'),{do:'script',tick:()=>{
    if(!watching&&state.left<BAR&&!state.armed)auto=state.next?.pad;
  }});
  return state;
}

async function conclusion(s:Scr,gig:Gig,show:Concert,wrong:number) {
  const {g}=s;
  gig.band.cheer();
  if(show.watching) {
    gig.camera.shot('wide',3.6);
    await gig.say('voice',THANKS);
    return;
  }
  const m=medal(show.percent,[90,68,42]),first=!medalOf(g,id);
  g.acts.record(id,show.percent);
  award(g,id,m,[0,0,0],title);
  if(m&&first)g.addRep(gig.venue.desk,1,id);
  gig.camera.shot('floor',3.45);
  await s.f.run('results',async f=>{
    credit(s.on(f),MEDAL[m],show,wrong);
    await f.sleep(3.15);
  });
  gig.camera.shot('mic',4.5);
  await gig.say('voice',m===3?GOLD:
    m?GOOD:
      MISSED);
}

export async function run(s:Scr) {
  const {g,f,me}=s,P=s.ctx.player as Player;
  if(P.mode!=='foot'||P.carrying||P.vehicle||me.seat||me.ragdoll||P.inside)
    throw new Fail(T('Ven a pie y con las manos libres.','Come on foot with your hands free.'));
  P.lock(id);
  const expression=me.expression;
  const start=[...me.pos] as P3, angle=me.yaw;
  let booth:P3|undefined;
  f.defer(()=>{
    if(P.ent===me){
      relax(me);me.expression=expression;
      // Puppet mode copies its pose back into the capsule on exit. Return
      // through the gate only after it has released the player's transform.
      P.puppet?.(false);
      if(booth&&!g.downReason&&!me.ragdoll&&d3(me.pos,booth)<1.8)P.warp?.(start,angle);
    }
    P.unlock(id);
    s.ctx.input.clear?.(k=>k==='left'||k==='right'||k==='fwd'||k==='back');
    s.ctx.input.suppressPadUntilUp?.();
  });
  await s.black(true,.28);
  adultsOnly(s,18);
  f.defer(s.cine.take());
  const gig=new Gig(s);
  f.defer(g.hush(gig.venue.put(0,0,3.73),15.7));
  f.defer(g.hush(gig.venue.desk,18));
  // Clear ambient passers-by already inside El Suche or around the mixing desk
  // while the screen is black, so nobody stands inside the console during cuts.
  const clearPassers=()=>{
    const mid=gig.venue.put(0,0,4.5);
    for(const a of [...(s.ctx.actors?.all??[])] as Actor[]){
      if(a===me||a.removed||a.brain!=='peds')continue;
      if(d2(a.pos,mid)<10.5||d2(a.pos,gig.venue.desk)<5.5)(s.ctx.peds as any)?.remove?.(a);
    }
  };
  clearPassers();
  let sweepT=0;
  s.every(dt=>{if((sweepT-=dt)<=0){sweepT=1;clearPassers();}});
  booth=gig.venue.booth;
  P.warp?.(booth,-yaw);
  P.puppet?.(true);
  me.stop(undefined,.14);
  me.gait.speed=me.gait.strafe=me.gait.crouch=me.gait.turn=0;
  me.expression='happy';
  gig.camera.shot('poster',3.3);
  gig.update(0,0);
  await s.black(false,.443);
  let intro=0;
  const stopIntro=s.every(dt=>{
    if((intro+=dt)>2.05){gig.camera.shot('guitar',3.81);return false;}
  });
  await gig.say('guitar',HISTORY);
  stopIntro();
  gig.camera.shot('mic',5.3);
  const pick=await s.choice(OFFER,[
    T('Prueba de sonido y luces en vivo','Run soundcheck and lights'),
    T('Ver el concierto · Sin puntaje','Watch the concert · Unscored'),
    T('Otra noche','Another night'),
  ],{who:guest?hosts.voice:players.voice!.name,label:id,fallback:2});
  if(pick===2)throw new Cancelled('another night');
  const watching=pick===1;
  const wrong=watching?0:await f.run('check',p=>soundcheck(s.on(p),gig));
  gig.camera.shot('room',6.5);
  await gig.say('voice',dedication);
  if(!watching){
    gig.camera.desk(4.8);
    await gig.say('keys',HINT);
  }
  const waiting=f.t;
  await f.until(()=>gig.sound.buffered||f.t-waiting>3,'sound ready');
  const show=await f.run('show',p=>concert(s.on(p),gig,watching));
  await conclusion(s,gig,show,wrong);
  await s.black(true,.273);
}
