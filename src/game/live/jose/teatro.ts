import type { Spot } from '../../acts';
import type { Scr } from '../../script';
import { hold } from '../../story/stagecraft';
import { T, ahead, yawTo } from '../../util';
import { gone, memo } from '../deuda/kit';
import { check, decision, face, frame, interact, introduce, look, near, performer, practical, prepare } from '../sequence';
import { bars, eyes, mac, names, partners, programme, say, sergio, type Result } from './stage';

export async function teatro(s:Scr,at:Spot):Promise<Result>{
  const g=s.g,y=at.yaw;
  await prepare(s,at.pos,y,17.96,'clear',names);
  const tello=performer(s,'tello',near(s,s.pos,y,1.67,.64));
  const lights=practical(s,at.pos,y);
  await s.scene('jose_rumor',async q=>{
    introduce(q,q.pos,y,-1,[q.me,tello.a]);await q.wait(1.6);
    look(q,tello);frame(q,[tello,q.me]);
    await say(q,'rumor');await say(q,mac(q)?'maca_rumor':'teo_rumor');
    if(memo(g).fin)await say(q,'deuda');
    if(g.acts.times?.blindado)await say(q,'blindado');
  });
  // Photograph an object, never the witness. Darío decides later whether
  // to put his own name on the recording.
  const center=near(s,at.pos,y,10.2,.15);
  const silk=bars(s,center,y);
  const poster=programme(s,near(s,center,y,.7,2.98),y+Math.PI);
  const booth=near(s,center,y,-1.45,2.21),ser=sergio(s,booth);
  const book=hold(s,ser,'ph:notebook_closed',{bone:'grip_l'});
  s.goal('Fotografía el afiche de la función','Photograph the playbill');
  await s.photos([{id:'jose_obra',pos:poster,size:1.64,min:.085,slack:2.4,name:T('Primera fila','Front row')}],{
    from:()=>ahead(s.pos,y,0,0,1.43),yaw:yawTo(s.pos,poster),pitch:0,
    zoom:[12,53],canClose:false,hint:T('Centra el afiche y acerca la imagen','Center the poster and zoom in')
  });
  lights();
  const hide=near(s,center,y,-3.88,-1.69);
  await s.goTo(hide,{by:'foot',r:1.6,goal:T('Acércate para oír a Sergio','Get close enough to hear Sergio')});
  await s.scene('jose_flores',async q=>{
    q.shot(q.cine.single(ser.a,null,{close:true,dur:7}));await say(q,'cobrador');
    q.shot({from:ahead(booth,y,-2,2,.82),to:ahead(booth,y,-1.2,1.15,1.31),
      look:ahead(booth,y,0,0,1.41),dur:6,fov:34,subjects:[ser.a]});
    await say(q,'firma');
  });
  book.remove();await s.black(true,.28);gone(s,'jose_sergio','tello');
  const {jose,dario}=partners(s,center,y,.53);
  const key=practical(s,center,y);
  s.music('night',.38);
  await s.scene('jose_entrada',async q=>{
    // From the wedding rings to the stolen jacket. A held two-shot gives
    // the actors a moment before the conversation turns.
    q.shot({from:ahead(center,y,-1.13,-1.15,.86),to:ahead(center,y,-1.75,-.76,1.57),
      look:ahead(jose.pos,y,0,0,.91),lookTo:ahead(jose.pos,y,0,0,1.51),
      fov:26,fovTo:29,subjects:[jose.a],dur:4.2,hand:.025,ease:'io'});
    await q.wait(3.72);
    eyes(q,dario,jose);await say(q,'entrada');
    q.shot({from:ahead(center,y,-2.73,-1.75,1.06),to:ahead(center,y,-2.08,1.06,1.48),
      look:ahead(center,y,0,0,1.32),subjects:[jose.a,dario.a],dur:4.5,fov:32,hand:.035});
    for(const b of [dario,jose])b.a.play({clip:'dance',loop:true,fade:.65,speed:.57});
    await q.wait(4.1);
    for(const b of [dario,jose])b.a.stop(undefined,.4);
    eyes(q,dario,jose,-1);await say(q,'boda');
  });
  await s.black(true,.32);gone(s,'jose');
  face(s,dario,near(s,s.pos,y,2.1,.22));
  practical(s,s.pos,y);
  await s.scene('jose_revelar',async q=>{
    look(q,dario);frame(q,[dario,q.me],-1);
    await say(q,'revelar');await say(q,mac(q)?'respondem':'respondet');
    frame(q,[dario,q.me],1);await say(q,'revelados');
  });
  await interact(s,dario.pos,T('Encender la grabadora','Turn on the recorder'),3.2);
  const on=await decision(s,'jose_entrevista',dario,T('¿Qué le pides a Darío?','What do you ask Darío to do?'),
    [T('Declarar en privado','Speak off the record'),T('Dar su nombre a la radio','Give his name on air')]);
  await s.scene('jose_nombres',async q=>{
    q.shot(q.cine.single(dario.a,q.me,{close:true,dur:8}));await say(q,on?'declara':'resguardo');
  });
  key();silk();check(s);return on?'grabado':'reservado';
}
