import type { Actor } from '../../../core/types';
import type { Body } from '../../cast';
import type { NpcOpt, Scr } from '../../script';
import { Stealth } from '../../stealth';
import { hold, lamp } from '../../story/stagecraft';
import type { P3 } from '../../types';
import { T, ahead, d2, yawTo } from '../../util';
import type { Spot } from '../../acts';
import { gone } from '../deuda/kit';
import { GESTO, PASO, Paso, SITIO } from './paso';
import { check, decision, frame, interact, look, near, performer, practical, prepare } from '../sequence';
import { DOOR, mac, names, say, type Result } from './stage';

export { DOOR };
export const HOUR=22;
/** open paving in front of the park, where Tello waits for whoever ran */
const PLAZA:P3=[-80,86.6,-1.1];
/** a sign with this distance is never thrown out and never made coarse (src/gfx/signs.ts, `fixed`) */
const KEEP=1e9;
export type Room=Awaited<ReturnType<typeof import('../casino')['openGarza']>>;
const people={
  portero:{model:'m_business_02',sex:'m',seed:8611,palette:{upper:'black',lower:'black',build:.7}},
  tecnico:{model:'m_adult_18',sex:'m',seed:8612,palette:{upper:'slate',lower:'charcoal',build:-.4}},
  administrador:{model:'m_business_03',sex:'m',seed:8613,palette:{upper:'forest',lower:'black'}},
  permisos:{model:'m_business_04',sex:'m',seed:8614,palette:{upper:'camel',lower:'brown',build:.6,hair:[2.2,2.2,2.25]}},
  patrullas:{model:'m_adult_13',sex:'m',seed:8615,palette:{upper:'charcoal',lower:'black',build:.5}},
  garza_a:{model:'m_business_02',sex:'m',seed:8616,palette:{upper:'black',lower:'black',build:.8}},
  garza_seg:{model:'m_business_03',sex:'m',seed:8617,palette:{upper:'black',lower:'black',build:.6}},
  juega_a:{model:'f_adult_14',sex:'f',seed:8618,palette:{upper:'plum',lower:'charcoal'}},
  juega_b:{model:'m_adult_05',sex:'m',seed:8619,palette:{upper:'camel',lower:'brown'}},
  juega_c:{model:'f_adult_05',sex:'f',seed:8620,palette:{upper:'rose',lower:'black'}},
  crupier:{model:'f_business_03',sex:'f',seed:8621,palette:{upper:'white',lower:'black'}}
} satisfies Record<string,NpcOpt>;
type Role=keyof typeof people;
/** how people are called on screen: no names, no office, no institution */
export const called={...names,portero:'El de la puerta',tecnico:'El técnico',administrador:'El administrador',
  permisos:'El de los permisos',patrullas:'El de las patrullas',garza_a:'Seguridad',garza_seg:'Seguridad',
  juega_a:'Clienta',juega_b:'Cliente',juega_c:'Clienta',crupier:'La crupier'};

/** Somebody inside. The room's own marks already stand on its floor, so
 * nothing here asks the street below for its height. */
export function inside(s:Scr,key:Role|'jose',pos:P3,target:P3){
  const o:NpcOpt=key==='jose'?{}:people[key];
  const b=s.npc(key,key,pos,yawTo(pos,target),{tough:true,age:'adult',name:called[key],...o});
  b.stop();b.put(pos,yawTo(pos,target));b.gaze(target);return b;
}
/** Somebody new gets his picture only once his clothes are loaded, and then fades in as a dot pattern. Behind a cut
 * or a curtain: wait for all of them, never longer than two seconds, and have them there at once (a hair below 1, so
 * that the next frame writes it to the picture). */
export async function whole(s:Scr,...people:Body[]){
  const late=(b:Body)=>((b.a as {inst?:number}).inst??0)<0;
  if(people.some(late)){await s.any(q=>q.until(()=>!people.some(late),'people'),q=>q.wait(2));check(s);}
  for(const b of people)(b.a as {fade?:number}).fade=.999;
}
/** where José pays: sideways to the rail, his face to whoever hides below */
const PAGO=[13.55,-2.4] as const;
const HIDE=[10,-5.75] as const, FOOT=[6.15,-.6] as const;

/** The trailer moment, and the end of the visit: he comes down his stairs with
 * a hand on the rail, stops above his guests and opens the other hand to the
 * room. The golden heron hangs over that hand. One held take. `s` is a scene. */
export const LENS={from:[6.1,-.2,1.5],to:[6.25,-.24,1.55],look:[8.5,-.5,2.36],fov:41,fovTo:37} as const;
export async function escalera(s:Scr,room:Room,jose:Body,o:{words?:boolean;start?:number}={}){
  const mark=room.at(SITIO.f,SITIO.r), eye=room.at(...LENS.from), chin=room.at(LENS.from[0],LENS.from[1],LENS.from[2]+.1);
  const paso=new Paso(room,jose);let there=false;
  jose.gaze(null);s.f.every(dt=>{paso.update(dt);});s.f.defer(()=>paso.end());
  void paso.down(o.start??(o.words===false?9.6:12.6),o.words===false?PASO:1.12).then(()=>{there=true;});
  if(o.words!==false){
    // From below: his hand on the rail, in no hurry at all.
    s.shot({from:room.at(4.6,.95,.95),to:room.at(5.1,.7,1.15),look:()=>ahead(jose.pos,0,0,0,1.15),
      subjects:[jose.a],fov:36,fovTo:30,dur:4.6,hand:.05,ease:'io',clear:false});
    await s.wait(.7);await say(s,'casa_baja');
    await s.until(()=>there||d2(jose.pos,mark)<.8,'stairs');
  }
  s.shot({from:eye,to:room.at(...LENS.to),look:room.at(...LENS.look),subjects:[jose.a],focus:jose.a,
    fov:LENS.fov,fovTo:LENS.fovTo,dur:4.6,hand:.02,ease:'io',aperture:2,clear:false});
  jose.gaze(chin);
  await s.until(()=>there,'step');await s.wait(.15);
  s.side('open',async q=>{await q.wait(GESTO);paso.open();});
  await s.g.dialog.say(s.f,s.g.dialog.ids('jose_casa_suerte')[0],{gestures:false,body:()=>jose.a});
  await s.wait(.55);paso.close();await s.wait(.6);paso.end();
}

/** Everybody who belongs to the house, on their marks. */
function furnish(s:Scr,room:Room){
  const p=(f:number,r:number,h?:number)=>room.at(f,r,h);
  const a=inside(s,'garza_a',p(6.1,2.4),p(3,0)), b=inside(s,'garza_seg',p(9.6,-2.5),p(5,-3));
  const jose=inside(s,'jose',p(...PAGO),p(13.55,-3.4));
  const permisos=inside(s,'permisos',p(13.55,-3.4),p(...PAGO)), patrullas=inside(s,'patrullas',p(14.4,-2.9),p(...PAGO));
  const tecnico=inside(s,'tecnico',p(6.5,-5.35),p(6.5,-6.3)), jefe=inside(s,'administrador',p(5.55,-5.2),p(6.5,-5.35));
  const guests=[inside(s,'crupier',p(4.5,4.35),p(4.5,2)),
    inside(s,'juega_a',p(4.5,1.75),p(4.5,3)),inside(s,'juega_b',p(11.95,5.75),p(11.95,4.9)),inside(s,'juega_c',p(1.9,-2.3),p(1.9,-3.3))];
  return {a,b,jose,permisos,patrullas,tecnico,jefe,guests};
}

/** Walk through the hall. Whoever is noticed is shown politely to the door
 * and may try again at once: nothing said before is said twice. */
async function cross(s:Scr,room:Room,men:{a:Body;b:Body;tecnico:Body;jefe:Body}){
  const g=s.g,p=(f:number,r:number)=>room.at(f,r);
  const hidden=()=>{const me=s.pos;return [p(6.5,-4.6),p(9.6,-5.9),p(...HIDE)].some(q=>d2(q,me)<1.35);};
  let heard=false,said=false;
  for(let tries=0;;tries++){
    let seen=false;
    men.a.stop();men.a.put(p(6.1,2.4),room.yaw-Math.PI/2);men.b.stop();men.b.put(p(9.6,-2.5),room.yaw+Math.PI);
    await room.enter();check(s);
    s.me.lookAt=null;
    if(g.hud.black)await s.black(false,.45);
    if(!tries)s.toast('Camina entre las mesas. Junto a una máquina pareces un cliente más.','Move between the tables. Next to a machine you look like any other customer.',{kind:'info',icon:'eye',dur:6});
    const way=await s.any(
      async q=>{
        new Stealth(q,[
          {b:men.a,patrol:[p(6.1,2.4),p(6.4,.2),p(4.3,.9)],rest:3,range:8.5,cone:.62},
          {b:men.b,patrol:[p(9.6,-2.5),p(5.9,-1.9)],rest:4,range:7.5,cone:.6}
        ],{time:2.2,excuse:hidden,seen:()=>{seen=true;},label:T('Seguridad te mira','Security is watching you')});
        await q.until(()=>seen,'seen');
      },
      async q=>{
        if(!heard){
          await q.goTo(p(7.4,-4.55),{by:'foot',r:1.15,route:false,goal:T('Acércate al técnico sin que te noten','Get close to the technician unnoticed')});
          heard=true;
          // The two at the open machine go on talking while the player moves on.
          q.side('machine',async k=>{await say(k,'casa_maquina');said=true;});
          await q.goTo(p(...HIDE),{by:'foot',r:.9,route:false,goal:T('Escóndete detrás de las máquinas, bajo la galería','Hide behind the machines, below the gallery')});
          await q.until(()=>said,'machine');
        }else await q.goTo(p(...HIDE),{by:'foot',r:.9,route:false,goal:T('Escóndete detrás de las máquinas, bajo la galería','Hide behind the machines, below the gallery')});
      });
    check(s);
    if(way===1)break;
    s.toast('Seguridad te acompañó hasta la entrada. Con calma, otra vez.','Security walked you back to the entrance. Easy now, try again.',{kind:'bad'});
    await s.black(true,.3);
  }
  men.a.stop();men.b.stop();
}
/** Out of the side door with two men behind. Caught means one more run from the door. */
async function flee(s:Scr,room:Room,to:P3,painted:()=>Promise<void>){
  const y=DOOR.yaw;
  for(let tries=0;;tries++){
    let caught=false;
    await room.leave();check(s);
    // Out on the pavement and along the wall, the way he runs: looking straight at the road, the camera
    // behind him stands in the building and sees the bare back of the sign.
    await s.place(near(s,DOOR.pos,y,1.35,-.3),y+Math.PI/2+.35,{fade:false});check(s);
    const men=(['garza_a','garza_seg'] as const).map((k,i)=>{
      const q=near(s,DOOR.pos,y,...(i?[.8,2.7]:[.55,1.5]) as [number,number]);
      const b=performer(s,k,q,{...people[k],name:called[k]});return b;
    });
    await whole(s,...men);await painted();
    await s.black(false,.25);s.music('chase',.6);
    s.side('shout',async q=>{await say(q,'casa_corre');});
    const end=await s.any(
      async q=>{
        // A breath of a start, then they run.
        await q.wait(1.5);
        q.hunt(men,{hold:.9,lose:46,caught:()=>{caught=true;}});
        await q.until(()=>caught,'caught');
      },
      async q=>{await q.goTo(to,{r:4,goal:T('Escapa con la foto hasta donde espera Tello','Get the photo to where Tello is waiting')});});
    check(s);
    gone(s,'garza_a','garza_seg');s.g.hud.bar(null);
    if(end===1)break;
    s.toast('Te alcanzaron en la puerta. Suéltate y corre otra vez.','They caught you. Shake them off and run again.',{kind:'bad'});
    await s.black(true,.3);
  }
}

export async function casa(s:Scr,at:Spot):Promise<Result>{
  const g=s.g,y=at.yaw;
  await prepare(s,at.pos,y,HOUR,'clear',called);
  const {openGarza,streetSign,warmGarza}=await import('../casino');check(s);
  DOOR.pos[1]=near(s,DOOR.pos,DOOR.yaw,.9)[1];
  const street=near(s,DOOR.pos,DOOR.yaw,1.35);
  // The sign hangs from the first moment. The hall takes a while to build, so
  // that goes on in the background while Tello talks and the player walks over.
  const door0={pos:DOOR.pos,yaw:DOOR.yaw}, sign=g.ctx.gfx?.scene?streetSign(g,door0):null;
  s.f.defer(()=>sign?.remove());
  // Its picture is painted a few frames after it hangs, and one nobody looks at for a while is thrown out again.
  // The hall hangs far above the street, so this one is kept for the whole chapter, like the heroes' jackets.
  const panels:Set<{rect:unknown;dirty:boolean;d:{pos:ArrayLike<number>;w:number;dist?:number}}>|undefined=(g.ctx as any).signs?.all;
  const over=ahead(DOOR.pos,DOOR.yaw,.17,0,2.95), mine=sign&&panels?[...panels].filter(q=>q.d.w>2&&d2(q.d.pos,over)<.3&&Math.abs(q.d.pos[1]-over[1])<.5):[];
  for(const m of mine)m.d.dist=KEEP;
  /** the curtain waits for the heron, never longer than three seconds */
  const painted=async()=>{
    if(mine.every(m=>m.rect&&!m.dirty))return;
    await s.any(q=>q.until(()=>mine.every(m=>m.rect&&!m.dirty),'sign'),q=>q.wait(3));check(s);
  };
  const tello=performer(s,'tello',near(s,s.pos,y,1.6,.6));
  const usher=performer(s,'portero',near(s,DOOR.pos,DOOR.yaw,.75,-1.25),{...people.portero,name:called.portero},ahead(street,DOOR.yaw,3));
  await painted();await whole(s,tello,usher);
  let built=false;const building=warmGarza(g).then(()=>openGarza(s,door0));
  building.then(()=>{built=true;},()=>{built=true;});
  const lights=practical(s,at.pos,y), door=practical(s,street,DOOR.yaw);
  await s.scene('jose_casa_dato',async q=>{
    const over=ahead(DOOR.pos,DOOR.yaw,.2,.5,2.2);
    q.shot({from:ahead(DOOR.pos,DOOR.yaw,6.8,-.8,1.45),to:ahead(DOOR.pos,DOOR.yaw,5.7,-.3,1.55),look:over,fov:40,fovTo:35,dur:3.4,hand:.05,clear:false});
    look(q,tello);
    const ids=g.dialog.ids('jose_casa_dato');
    await q.say(ids[0]);frame(q,[tello,q.me]);
    for(const id of ids.slice(1))await q.say(id);
    await say(q,mac(q)?'casa_dato_m':'casa_dato_t');
  });
  s.me.lookAt=null;
  await interact(s,street,T('Entrar a La Garza Dorada','Go into La Garza Dorada'),2.1);
  g.setGoal(null);
  void warmGarza(g,true);
  await s.scene('jose_casa_puerta',async q=>{
    look(q,usher);frame(q,[usher,q.me],-1);await say(q,'casa_puerta');await say(q,mac(q)?'casa_puerta_m':'casa_puerta_t');
    await q.until(()=>built,'hall');
  });
  // Nobody waits on a black screen: a hall that is not ready yet is waited for out here, also when the talk was skipped.
  if(!built){
    s.toast('El de la puerta avisa adentro. Un momento.','The man at the door calls inside. One moment.',{kind:'info',icon:'person',dur:5});
    await s.until(()=>built,'hall');
  }
  s.me.lookAt=null;
  await s.black(true,.4);lights();door();gone(s,'tello','portero');
  const room=await building;check(s);

  const all=furnish(s,room);
  // the gallery is dim: a light over the three of them, so that the eye below finds the payment
  const above=lamp(s,room.at(12.3,-3.3,5.7),60,5);
  {const {guests,...rest}=all;await whole(s,...Object.values(rest),...guests);}
  s.music('night',.34);
  // From here to the way out every goal is in the hall. Whoever leaves it by the map (src/game/travel.ts tells) ends the visit, as if they had walked off.
  let visit=true;
  s.f.defer(g.ctx.events.on('teleport',()=>{
    if(visit&&!room.inside(s.pos))s.fail(T('Te fuiste de La Garza Dorada. La puerta sigue ahí.','You left La Garza Dorada. The door is still there.'));
  }));
  await cross(s,room,all);

  // The payment: seen from below, the way the player sees it, and then from the rail.
  const hide=room.at(...HIDE), rail=room.at(...PAGO), {jose,permisos,patrullas}=all;
  const envelope=hold(s,jose,'ph:notebook_closed',{bone:'grip_l'});
  await s.scene('jose_casa_galeria',async q=>{
    gone(q,'garza_a','garza_seg');
    q.shot({from:room.at(9.1,-5.9,1.5),to:room.at(9.4,-5.8,1.62),look:ahead(rail,0,0,0,1.05),subjects:[jose.a],fov:30,fovTo:24,dur:4.2,hand:.09,clear:false});
    const ids=g.dialog.ids('jose_casa_galeria');
    await q.say(ids[0]);
    q.cine.cover([jose.a,permisos.a,patrullas.a] as Actor[],{wideFirst:false,side:1});
    jose.gaze(permisos.a);
    for(const id of ids.slice(1,5))await q.say(id);
    jose.gaze(patrullas.a);patrullas.gaze(jose.a);
    for(const id of ids.slice(5))await q.say(id);
  },{end:()=>{jose.put(rail,yawTo(rail,permisos.pos));jose.gaze(permisos.a);}});
  await s.walkMe(hide,yawTo(hide,rail),2);check(s);
  s.goal('Fotografía el pago desde tu escondite','Photograph the payoff from your hiding place');
  await s.photos([{id:'jose_pago',pos:()=>ahead(jose.pos,0,0,0,1.15),size:1.7,min:.09,slack:3.2,name:T('El pago','The payoff')}],{
    from:()=>ahead(s.pos,0,0,0,1.55),yaw:yawTo(hide,rail),pitch:.58,zoom:[12,52],canClose:false,
    hint:T('Centra a José y acerca la imagen','Center José and zoom in')
  });
  await say(s,mac(s)?'casa_foto_m':'casa_foto_t');check(s);
  g.setGoal(null);

  // He has known for a while.
  await s.black(true,.3);envelope.remove();above();gone(s,'permisos','patrullas','tecnico','administrador');
  const mark=room.at(4.55,-.95);
  await s.scene('jose_casa_baja',async q=>{
    await q.place(mark,yawTo(mark,room.at(...FOOT)),{fade:false});
    await q.black(false,.3);
    await escalera(q,room,jose);
    // The last steps too: he brings the chip himself.
    const down=jose.goTo(room.at(...FOOT),{straight:true,speed:1.2,stop:.06,yaw:yawTo(room.at(...FOOT),mark)});
    jose.gaze(q.me);look(q,jose);
    // over the player's shoulder while he comes the rest of the way
    q.shot({from:room.at(3.35,-1.95,1.62),to:room.at(3.55,-1.85,1.6),look:()=>ahead(jose.pos,0,0,0,1.38),subjects:[jose.a,q.me],fov:42,fovTo:36,dur:4.5,hand:.03,ease:'io',clear:false});
    const [chip,...rest]=g.dialog.ids('jose_casa_ficha');
    await q.say(chip);await q.any(async()=>{await down;},k=>k.wait(3));
    frame(q,[jose,q.me],1);for(const id of rest)await q.say(id);
  },{end:()=>{const f=room.at(...FOOT);jose.stop();jose.put(f,yawTo(f,mark));jose.gaze(s.me);}});
  if(d2(s.pos,mark)>1.5||g.hud.black){await s.place(mark,yawTo(mark,jose.pos),{fade:false});await s.black(false,.2);}
  const run=await decision(s,'jose_casa_salida',jose,T('José te ofrece una ficha dorada.','José offers you a golden chip.'),
    [T('Aceptar la ficha','Take the chip'),T('Correr con la foto','Run with the photo')]);
  s.me.lookAt=null;
  await s.black(true,.35);
  gone(s,'jose','garza_a','garza_seg','juega_a','juega_b','juega_c','crupier');

  visit=false;
  const meet=at.pos;
  if(run)await flee(s,room,near(s,PLAZA,0,0),painted);
  else await room.leave();
  check(s);
  room.close();s.music(null);
  const cy=run?-Math.PI/2:y;
  await s.black(true,.3);
  await s.place(run?near(s,PLAZA,0,0):meet,run?-Math.PI/2:y,{fade:false});
  check(s);
  // a line looks for its speaker by name (script.ts, body): under another name her lips stay shut and she sounds like a phone
  const end=performer(s,'tello',near(s,s.pos,cy,1.6,.5));
  await whole(s,end);if(!run)await painted();
  const glow=practical(s,s.pos,cy);
  await s.scene('jose_casa_fin',async q=>{
    look(q,end);frame(q,[end,q.me],1);await q.black(false,.35);
    if(run){await say(q,'casa_fin_corre');await say(q,mac(q)?'casa_fin_corre_m':'casa_fin_corre_t');}
    else await say(q,'casa_fin_ficha');
    await say(q,'casa_fin');
  });
  glow();check(s);
  return run?'foto':'ficha';
}
