import type { Body } from '../../cast';
import type { Scr } from '../../script';
import { hold } from '../../story/stagecraft';
import { ahead, T, yawTo } from '../../util';
import { Heist } from '../blindado/set';
import { brawl, gone, lamp } from '../deuda/kit';
import { at, SEA, Y } from '../deuda/shore';
import { check, decision, face, frame, interact, look, move, near, performer, practical, prepare } from '../sequence';
import { bars, eyes, history, mac, names, say, type Result } from './stage';

// This stretch of the promenade and its parallel carriageway are separated.
// Only the cars are on rails. The encounter uses the playable streets.
async function motorcade(s:Scr,jose:Body,dar:Body) {
  const convoy=new Heist(s),{C}=convoy;
  convoy.close();
  const center=C.find(s.pos).s, offset=Math.min(1.63,C.width(center)-1.15);
  const van=await convoy.car('cierre','van_rutero',center-29,-offset,{crew:2,seed:665,paint:[.088,.04,.024]});
  const coupe=await convoy.car('escolta','sedan_puquio',center-46,offset,{crew:2,seed:667,paint:[.02,.025,.038]});
  const car=await convoy.car('jefe','sedan_puquio',center+12,offset,{seed:19,paint:[.25,.035,.055]});
  const q=C.ground(s.g,center,0);
  car.v.headlights=1;
  await s.scene('jose_climax',async k=>{
    k.shot(k.cine.single(jose.a,dar.a,{close:true,dur:2}));
    k.music('chase',.79);await say(k,'ataque');
    van.wish=()=>({speed:Math.min(14,Math.sqrt(14*Math.max(0,center-4-van.s))),r:-offset});
    coupe.wish=()=>({speed:Math.min(17,Math.sqrt(13*Math.max(0,center-1-coupe.s))),r:offset});
    van.place(center-43,-offset,14);coupe.place(center-57,offset,17);
    const ir=lamp(k,ahead(q.p,q.yaw,2,-1,4.82),[49,62,98],13);
    k.shot({from:ahead(q.p,q.yaw,-19,-4.75,.42),to:ahead(q.p,q.yaw,-6,-4.28,.84),
      look:()=>ahead(van.v.pos,q.yaw,0,0,1.25),fov:36,fovTo:41,dur:2.8,clear:false,ease:'lin',hand:.13});
    k.sfx('air_brake',van.v.pos,{gain:.7});
    await k.wait(1.2);convoy.shot(coupe.v,car.v);
    await k.wait(.14);convoy.shot(coupe.v,car.v,{high:true});
    await k.wait(.62);
    k.shot({from:ahead(q.p,q.yaw,14,3.73,.84),to:ahead(q.p,q.yaw,8.43,3.15,1.48),
      look:ahead(q.p,q.yaw,3,.1,1.14),fov:46,fovTo:36,dur:3.25,clear:false,hand:.11});
    k.sfx('tyre_squeal_asphalt',q.p,{gain:.54});
    await k.wait(.34);convoy.shot(van.v,car.v);await k.wait(.14);convoy.shot(van.v,car.v);
    await k.wait(.25);convoy.shot(coupe.v,car.v);
    await k.wait(.72);convoy.shot(van.v,car.v);
    k.sfx('hit_metal_heavy',car.v.pos,{gain:.76});
    await k.wait(.94);ir();
    k.shot({from:ahead(dar.pos,Y,-2.07,1.36,1.08),to:ahead(dar.pos,Y,-1.46,1.07,1.5),
      look:ahead(dar.pos,Y,0,0,1.4),subjects:[dar.a],fov:29,dur:1.65,hand:.23});
    dar.gaze(q.p);await k.wait(1.42);
  });
  for(const r of [van,coupe,car])r.stop();
}

async function escape(s:Scr,jose:Body,dar:Body){
  const run=[48,38,26,14,1,-12,-25,-37,-51].map(x=>at(s,x,-2));
  await s.black(true,.16);
  // The cordon is already in place if the preceding shot was skipped.
  const left=performer(s,'jose_barrera_a',at(s,60,-.91),{
    model:'m_adult_09',sex:'m',seed:413,palette:{upper:'navy',lower:'black'}});
  const right=performer(s,'jose_barrera_b',at(s,60,-3.28),{
    model:'m_adult_13',sex:'m',seed:419,palette:{upper:'black',lower:'black'}});
  face(s,jose,at(s,54,-2),run[0]);dar.gaze(jose.a);
  s.music('chase',.72);
  await s.black(false,.21);
  await brawl(s,[left,right],T('Rompe el cerco de los guardaespaldas','Break through the bodyguards'),{hp:64,skill:.28});
  await s.scene('jose_alarma',async q=>{
    const pt=at(q,53,-4.75);
    q.shot({from:ahead(pt,Y,1.52,0,.81),to:ahead(pt,Y,-2.55,0,1.14),
      look:()=>ahead(jose.pos,Y,0,0,1.2),dur:3.2,subjects:[jose.a],fov:34});
    void jose.goTo(run[0],{run:true,speed:3.42});
    await say(q,'alarma',true);
  },{end:()=>{face(s,jose,run[0],run[1]);}});
  jose.gaze(null);
  await s.pursue(jose,run.slice(1),{tire:18,grab:2.35,
    lost:T('José desapareció en la neblina.','José slipped into the fog.'),
    goal:T('Alcanza a José en el malecón','Catch José on the promenade')});
  await move(s,at(s,-47,-2),Y+Math.PI);
  gone(s,'jose_barrera_a','jose_barrera_b');
  face(s,jose,at(s,-49.12,-2.31));face(s,dar,at(s,-48.22,-.51),jose.pos);
  practical(s,s.pos,Y+Math.PI);
}

export async function amanecer(s:Scr):Promise<Result>{
  const g=s.g, old=history(g);
  const start=at(s,63,-2),front=Y+Math.PI;
  await prepare(s,start,front,4+40/60,'clear',names);
  const dar=performer(s,'dario',at(s,62.55,-.58));
  const warm=practical(s,start,front,false);
  await s.scene('jose_enlace',async q=>{
    q.shot({from:ahead(q.pos,front,6.65,5.38,2.26),to:ahead(q.pos,front,2.38,.92,1.35),
      look:ahead(q.pos,front,.36,-.55,1.28),fov:42,fovTo:35,subjects:[q.me,dar.a],dur:7.38});
    await say(q,'enlace');
  });
  await interact(s,dar.pos,T('Conectar la grabadora de Darío','Connect Darío’s recorder'));
  await s.black(true,.3);
  const center=at(s,61.35,-2);
  const jose=performer(s,'jose',at(s,60.16,-2.12),{},dar.pos);
  const lights=bars(s,center,Y,true);
  const fire=lamp(s,ahead(center,SEA,-1.88,0,3.9),[36,16,8],8.2);
  const ledger=hold(s,dar,'ph:notebook_closed',{bone:'grip_l'});
  s.music('tension',.52);
  await s.scene('jose_dueno',async q=>{
    q.shot({from:ahead(jose.pos,Y,2.7,3.5,1.11),to:ahead(jose.pos,Y,1.92,1.76,1.62),
      look:ahead(jose.pos,Y,0,0,1.44),dur:3,fov:28,subjects:[jose.a]});
    await q.wait(1.65);eyes(q,jose,dar,-1);await say(q,'plata');
    q.shot({from:ahead(center,SEA,-2.95,-.98,1.52),to:ahead(center,SEA,-4.48,.1,1.73),
      look:ahead(center,SEA,.44,.23,1.36),fov:35,dur:6.35,subjects:[dar.a,jose.a]});
    await say(q,'dueno');lights();fire();
    await q.wait(.54);
    q.sfx('ui_checkpoint',undefined,{bus:'ui',gain:.36,pitch:.47});
    look(q,jose);frame(q,[q.me,jose,dar]);await say(q,mac(q)?'reclamo_m':'reclamo_t');
    if(mac(q)&&g.flags.maca_ruta)await say(q,'pruebas_m');
    if(!mac(q)&&(g.flags.joseTermica||g.flags.teo_termica))await say(q,'pruebas_t');
    eyes(q,dar,jose,1);
    await say(q,old.jose_teatro?.current==='grabado'?'pruebas_d':'pruebas_p');
    look(q,jose);frame(q,[jose,q.me]);await say(q,'contrato');await say(q,mac(q)?'sale_m':'sale_t');
  });
  lights();fire();ledger.remove();
  await motorcade(s,jose,dar);
  await escape(s,jose,dar);warm();
  s.music('night',.25);
  // Darío has already stopped on the left. Keep Tello across from him.
  const tel=performer(s,'tello',near(s,s.pos,front,1.38,1.36),{},jose.pos);
  await s.scene('jose_final',async q=>{
    look(q,jose);frame(q,[q.me,jose,dar]);await say(q,'final');
  });
  const choice=await decision(s,'jose_decision',jose,T('¿Qué haces con el libro?','What do you do with the ledger?'),[
    T('Dárselo a Tello','Hand it to Tello'),
    T('Mandar las copias a la radio','Send copies to the radio'),
    T('Cobrar los diez mil','Take the ten thousand')
  ]);
  await s.scene('jose_destino_'+choice,async q=>{
    if(choice===0){eyes(q,tel,jose);await say(q,'ley');}
    if(choice===1){frame(q,[dar,tel,jose]);await say(q,'aire');}
    if(choice===2){frame(q,[jose,dar,tel]);await say(q,'plata_sucia');}
  });
  await s.black(true,.37);
  gone(s,'tello','jose');
  s.hour(6.04);
  if(choice===2){
    gone(s,'dario');
    await s.scene('jose_cobranza',async q=>{
      q.shot(q.cine.single(q.me,null,{close:true,dur:5.25}));
      await q.wait(1.3);await say(q,'venganza',true);await q.wait(1.16);
    });
    return 'plata';
  }
  face(s,dar,near(s,s.pos,front,1.71,.27));
  await s.scene('jose_legado',async q=>{
    look(q,dar);frame(q,[dar,q.me],-1);await say(q,'legado');await say(q,mac(q)?'legadom':'legadot');
    const y=yawTo(q.pos,dar.pos);
    q.shot({from:ahead(q.pos,y,1,-2.52,1.52),to:ahead(q.pos,y,.45,-7.76,3.72),
      look:ahead(q.pos,y,.83,0,1.25),dur:5,subjects:[dar.a,q.me],fov:32,fovTo:40});
    await say(q,'cierre');await q.wait(1.9);
  });
  check(s);return choice?'aire':'ley';
}
