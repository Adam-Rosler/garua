import type { Player } from '../../../player/player';
import { quat, smooth } from '../../../core/math';
import { Cancelled } from '../../flow';
import { Fail, type Scr } from '../../script';
import type { P3 } from '../../types';
import { T, ahead, d3, yawTo } from '../../util';
import { award, MEDAL, medal, medalOf } from '../../acts/common';
import { thing } from '../../acts/shapes';
import { adultsOnly } from '../deuda/kit';
import { cajon, coin } from './luthier';
import { clap, FRONT, relax, sit, stroke } from './motion';
import { result, rhythm } from './hud';
import { aloud } from '../spoken';
import { GRACIAS } from './lines';
import { type Part, type Side, type Voice, Round } from './score';
import type { Stage } from './stage';

export const title=T('Peña al paso','Sidewalk peña');
const tipAmount=2;

function check(s:Scr,stage:Stage,lead:Scr['me']) {
  const p=s.ctx.player as Player;
  if(!s.f.alive || p.ent!==lead || s.g.downReason || s.me.ragdoll || !stage.safe || d3(stage.spot.pos,s.pos)>6)
    throw new Cancelled('show interrupted');
}

async function takePlace(s:Scr,stage:Stage,part:Part|'tip') {
  const {g,f,me}=s, P=s.ctx.player as Player;
  const tip=part==='tip', seated=part==='cajon';
  const p=tip?stage.foot(-.28,1.68):seated?stage.foot(-1.56,.64):stage.foot(-1.57,.86);
  const yaw=tip?yawTo(p,stage.estuche.pos):stage.spot.yaw+Math.PI+(seated?.53:1.13);
  const look=stage.loc(.46,0,1.4);
  if(d3(me.pos,p)>.27) {
    // Step around the case if approaching from behind either musician.
    // Cut wide while the lead walks through the invitation camera.
    s.shot({from:stage.loc(.57,4.26,1.61),to:stage.loc(.22,3.69,1.34),
      look:stage.loc(-.16,.5,1.02),dur:1.98,fov:39,clear:false,hand:.08,blend:.19});
    const front=stage.spot.yaw;
    const dx=me.pos[0]-stage.spot.pos[0], dz=me.pos[2]-stage.spot.pos[2];
    if(dx*Math.sin(front)+dz*Math.cos(front)>.7) {
      const offset=-dx*Math.cos(front)+dz*Math.sin(front);
      await s.walkMe(stage.foot(offset,1.6),front,1.75);
      check(s,stage,me);
    }
    await s.walkMe(p,yaw,2.8);
  }
  check(s,stage,me);
  P.warp?.(p,yaw);
  P.puppet?.(true);
  f.defer(()=>{if(P.ent===me) P.puppet?.(false);});
  const expression=me.expression;
  me.stop(undefined,.19);
  me.gait.speed=me.gait.turn=me.gait.strafe=me.gait.crouch=0;
  me.expression='happy';
  me.lookAt=look;
  f.defer(()=>{
    relax(me);
    me.stop(undefined,.24);
    me.expression=expression;
  });
  if(seated) {
    const second=thing(g,cajon(g,true),ahead(p,yaw,FRONT),quat.euler([0,0,0,1],yaw,0,0));
    f.defer(()=>second.remove());
    sit(me);
  }
}

/** A deliberately separate choice. Playing and replays always cost zero.
 * Commit the payment on landing, so a cancelled wind-up cannot charge. */
async function tip(s:Scr,stage:Stage) {
  const {g,f,me}=s;
  if(g.money<tipAmount) throw new Cancelled('not enough cash');
  await takePlace(s,stage,'tip');
  const end=stage.tipTarget();
  s.shot({from:stage.loc(.79,1.98,1.03),look:stage.loc(-.19,1.34,.79),
    to:stage.loc(.55,1.44,.56),lookTo:end,dur:1.13,blend:.27,clear:false,fov:48,hand:.1});
  me.lookAt=end;
  me.play({clip:'give_item',fade:.17,speed:1.1,upper:true});
  const money=thing(g,coin(g),[0,-800,0]);
  let kept=false, start:P3, elapsed=0;
  f.defer(()=>{if(!kept) money.remove(); else money.set(end,[0,0,0,1]);});
  await f.poll(dt=>{
    check(s,stage,me);
    elapsed+=dt;
    const u=Math.min(1,Math.max(0,(elapsed-.52)/.59));
    if(!start || u===0) {
      const hand=me.bonePos?.('grip_r',[0,0,0])??ahead(s.pos,me.yaw,.32,.19,1.06);
      start=[hand[0],hand[1],hand[2]];
    }
    const p=start.map((x,i)=>x+(end[i]-x)*u);
    p[1]+=.36*4*u*(1-u);
    money.set(p,quat.euler([0,0,0,1],me.yaw,u*4*Math.PI,0));
    return u===1;
  },'soles');
  if(g.money<tipAmount) throw new Cancelled('not enough cash');
  g.economy.add(-tipAmount,T('Propina para la peña','Tip for the musicians'));
  kept=true;
  stage.keepCoin(money);
  stage.cheer();
  s.sfx('coins',end,{gain:.53});
  let bounce=0;
  await f.poll(dt=>{
    const v=Math.min(1,(bounce+=dt)/.203);
    money.set([end[0],end[1]+.047*4*v*(1-v),end[2]],
      quat.euler([0,0,0,1],me.yaw,Math.sin(Math.PI*v)*1.53,0));
    return v===1;
  },'change');
  s.shot({from:stage.loc(-.35,1.4,1.42),look:stage.loc(.41,0,1.34),
    to:stage.loc(.22,1.52,1.39),dur:2.65,blend:.23,fov:39,clear:false,hand:.11});
  g.hud.speech('Violeta',GRACIAS,2.35);
  aloud(g,stage.guitarista.a,'violeta',GRACIAS);
  await f.sleep(2.19);
}

async function play(s:Scr,stage:Stage,part:Part) {
  const {g,f,me}=s,I=s.ctx.input, simple=part==='palmas';
  await takePlace(s,stage,part);
  const round=new Round(part), draw=rhythm(s,round);
  const music=stage.music, strikes:Record<Side,{time:number;voice:Voice}>={
    [-1]:{time:-10,voice:'bass'},1:{time:-10,voice:'edge'},
  };
  let auto:Voice|undefined, last=-10, spread=.23, atPress=spread;
  stage.round=round;
  music.start(part);
  f.defer(()=>{stage.round=undefined;music.finish();});
  const aim=stage.loc(-.28,.17,simple?.879:.71);
  const {width,height}=s.ctx.canvas;
  const expand=(vertical:number)=>2*Math.atan(Math.tan(vertical*Math.PI/360)*Math.max(1,1.73*height/Math.max(1,width)))*180/Math.PI;
  s.shot({from:stage.loc(.45,3.49,1.31),to:stage.loc(-.56,3.36,1.26),
    look:aim,lookTo:stage.loc(-.34,.21,simple?.87:.73),dur:21.5,fov:expand(simple?38:37.5),
    fovTo:expand(39),blend:.55,hand:.076,aperture:.54,clear:false});
  draw();
  await f.step('pena:'+part,f.poll(dt=>{
    if(dt<=0 || g.hud.busy) return;
    check(s,stage,me);
    if(I.pressed('enter')) throw new Cancelled('left the peña');
    round.advance(music.time);
    const v=auto??(I.pressed('jump')?(simple?'clap':'bass'):!simple&&I.pressed('use')?'edge':undefined);
    auto=undefined;
    if(v && !round.over) {
      const note=round.play(v);
      const side=note?.side??(v==='edge'?1:-1);
      strikes[side]={time:round.time,voice:v};
      atPress=spread;
      last=round.time;
      music.strike(v,ahead(me.pos,me.yaw,.39,-side*.06,simple?1.27:.39),simple?1.1:1.23);
      if(note && round.streak>0 && round.streak%6===0) stage.cheer();
    }
    if(simple) {
      // The lead prepares as each target approaches. Only a tap brings the
      // palms all the way together. The short closing motion covers the
      // time from input sampling to hearing the transient on the mixer.
      const until=Math.abs((round.next?.at??Infinity)-round.time);
      const ready=.23-.135*(1-smooth(0,.18,until));
      const elapsed=round.time-last;
      spread=elapsed<.045 ? atPress*(1-smooth(0,.045,elapsed)) : Math.min(ready,elapsed-.045);
      clap(me,round.time,spread);
    } else for(const side of [-1,1] as const){
      const h=strikes[side],u=round.time-h.time;
      const power=smooth(0,.04,u)*(1-smooth(.04,.247,u));
      stroke(me,side,h.voice,power,round.time);
    }
    draw();
    return round.over;
  },'vals'),{do:'script',tick:dt=>{
    // Bots take exactly the same scoring path as keyboard and pad input.
    const n=round.next;
    if(n && Math.abs(n.at-round.time-dt)<.07) auto=n.voice;
  }});
  return round;
}

async function finish(s:Scr,stage:Stage,round:Round): Promise<Part|undefined> {
  const {g,f,me}=s,I=s.ctx.input;
  const m=medal(round.percent,[88,68,43]), first=!medalOf(g,'pena');
  const record=g.acts.record('pena_'+round.part,round.percent);
  g.acts.record('pena',round.percent);
  award(g,'pena',m,[0,0,0],title);
  if(m && first) g.addRep(stage.spot.pos,1,'pena');
  result(s,round,MEDAL[m],record&&round.hit>0);
  if(m) {
    stage.cheer(true);
    s.sfx('cheer_small',stage.loc(.3,1.8,1.38),{gain:m===3?.51:.34});
  }
  s.shot({from:stage.loc(.42,3.37,1.26),to:stage.loc(.83,3.71,1.25),dur:3.25,blend:.64,
    look:stage.loc(-.33,.19,.92),fov:40,clear:false,hand:.072});
  let elapsed=0,next:Part|undefined;
  await f.poll(dt=>{
    if(dt<=0 || g.hud.busy) return;
    check(s,stage,me);
    elapsed+=dt;
    if(elapsed<.36) return;
    if(I.pressed('enter')) return true;
    if(I.pressed('use')) next=round.part;
    if(I.pressed('jump')) next=round.part==='palmas'?'cajon':'palmas';
    return !!next || elapsed>=3.62;
  },'encore');
  return next;
}

export async function perform(s:Scr,stage:Stage) {
  const {g,f,me}=s, P=s.ctx.player as Player;
  if(P.mode!=='foot' || P.vehicle || P.carrying || me.ragdoll || me.seat || d3(stage.spot.pos,s.pos)>3.65)
    throw new Fail(T('Acércate a pie y con las manos libres.','Come on foot with your hands free.'));
  P.lock('pena');
  f.defer(()=>{
    P.unlock('pena');
    s.ctx.input.clear?.(k=>k==='fwd'||k==='back'||k==='left'||k==='right');
    s.ctx.input.suppressPadUntilUp?.();
  });
  adultsOnly(s,14);
  f.defer(s.cine.take());
  s.shot({from:stage.loc(-.78,1.8,1.18),to:stage.loc(-.58,1.9,1.26),dur:6,
    look:stage.loc(.08,0,1.21),fov:47,blend:.4,hand:.13,clear:false});
  const choice=await s.choice(T('¿Te animas con un vals? Mauro te marca la entrada.',
    'Up for a waltz? Mauro will count you in.'),[
    T('Seguir con palmas · Un botón','Clap along · One button'),
    T('Segundo cajón · Dos golpes','Second cajón · Two strokes'),
    {...T('Dejar S/ 2 en el estuche','Leave S/ 2 in the case'),disabled:g.money<tipAmount},
    T('Me quedo escuchando','Just listen'),
  ],{who:'Violeta',label:'pena',fallback:3});
  check(s,stage,me);
  if(choice===3) throw new Cancelled('listening');
  if(choice===2) return tip(s,stage);
  let part:Part|undefined=choice===0?'palmas':'cajon';
  while(part) {
    const current=part;
    const round=await f.run('play',q=>play(s.on(q),stage,current));
    part=await f.run('finish',q=>finish(s.on(q),stage,round));
  }
}
