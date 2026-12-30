// Maca remembers a road, a passenger and an extra key. Every edition of her
// story can be played, with an extra memory from the origin she picked.
import type { Body } from '../../cast';
import type { V3Like } from '../../../core/types';
import type { ActDef, Spot } from '../../acts';
import type { Game } from '../../game';
import type { Scr } from '../../script';
import { hold } from '../../story/stagecraft';
import type { P3 } from '../../types';
import { ahead, T, yawTo } from '../../util';
import { ORIGINS, originOf } from '../../../player/identity';
import type { BarrioModule } from '../barrio';
import { Heist } from '../blindado/set';
import { check, decision, drive, face, frame, interact, introduce, label, look, move, near, park, performer, practical, prepare } from '../sequence';
import { learn, line, type Cue } from './lines';
import { documentShot } from './paper';

const cast={maca_pepa:'Pepa',maca_vincho:'Vincho',maca_ceci:'Mamá',jose:'José'};
const outcomes={
  plate:T('Una foto de la placa','The license plate'),
  partners:T('Dos testimonios','Joint statement'),
  broadcast:T('Micrófono abierto','On the air'),
  original:T('La cinta original','The original tape'),
  mother:T('La firma de mamá','Mother’s signature'),
  twelve:T('Doce llamadas','Twelve phone calls'),
};
type Outcome=keyof typeof outcomes;
type Arc='maca_ruta'|'maca_turno'|'maca_azotea';
type History=Partial<Record<Arc,{current:Outcome;seen:Outcome[];time?:number}>>;
const memory=(g:Game):History=>g.acts?.data?.macaOrigins??{};
const isMine=(s:Scr,id:Arc)=>originOf(s.ctx,'maca')===id;
const say=(s:Scr,c:Cue)=>s.say(line(c));
const sayFace=(s:Scr,b:Body,c:Cue,side=1)=>{
  look(s,b);frame(s,[s.me,b],side);return say(s,c);
};
const waitForTalk=(s:Scr,b:Body,label:string,en:string)=>s.talk(b,T(label,en),{goal:T(label,en),r:2.65});
const crash=T('El carro quedó malogrado.', 'The car is wrecked.');
const street=(s:Scr,p:V3Like,y:number,r:number,f=0)=>near(s,p,y,f,r);

async function ruta(s:Scr,at:Spot,record:{time?:number}):Promise<Outcome>{
  const y=at.yaw;
  await prepare(s,at.pos,y,16.6,'clear',cast);
  const pepa=performer(s,'maca_pepa',near(s,s.pos,y,1.98,.43),{model:'f_adult_14',sex:'f',seed:152,palette:{upper:'burgundy',lower:'slate'}});
  const book=hold(s,pepa,'ph:clipboard',{bone:'grip_l'});
  await s.scene('maca_ruta_cuaderno',async q=>{
    introduce(q,q.pos,y,1,[q.me,pepa.a]);await q.wait(1.7);
    await sayFace(q,pepa,'ruta');
    if(isMine(q,'maca_ruta'))await say(q,'elegida');
    await documentShot(q,'ruta',pepa);
    await sayFace(q,pepa,'tramo',-1);
  });
  book.remove();
  await waitForTalk(s,pepa,'Reconstruir el tramo con Pepa','Recreate the stage with Pepa');
  // Snap the marks to the southeast lanes of the Circuito de Playas.
  // The opposite carriageway is on a different level around the curve.
  const closure=new Heist(s),C=closure.C;
  const road=(x:number,z:number)=>C.at(C.find([x,5,z]).s,.6);
  const {p:start,yaw:dir}=road(-1097,466.55);
  const gates=[road(-1025.68,565.18),road(-961.2,654.6),road(-861.7,783.1),road(-738.65,938.02)];
  await move(s,street(s,start,dir,2.7),dir);
  closure.close();
  const car=closure.cab=await s.car2('rally','hatch_chasca',start,dir,{mode:'sim',paint:[.69,.075,.032],engine:true,vital:crash,seed:140});
  face(s,pepa,street(s,start,dir,2.15));
  await drive(s,car,pepa);
  await s.scene('maca_ruta_largada',async q=>{
    q.shot({from:ahead(start,dir,6.3,-3.9,.56),to:ahead(start,dir,3.7,.7,1.17),
      look:ahead(start,dir,0,0,1.04),dur:2.25,fov:28,fovTo:36,hand:.04});
    await q.wait(2.25);
  });
  s.music('chase',.45);
  const t=s.f.t;
  // The clock is a personal record. Missing a turn never forces a restart.
  for(let i=0;i<gates.length;i++){
    const dest=gates[i].p;
    if(i!==2)s.side('pace '+i,q=>say(q,i===0?'vuelta':i===1?'contracurva':'recta'));
    const n=i+1;
    await s.goTo(dest,{car,by:'car',r:18,h:9,route:false,stop:n===gates.length,
      goal:T('Sigue las notas de Pepa · '+n+'/4','Follow Pepa’s pace notes · '+n+'/4')});
    s.sfx('ui_checkpoint',undefined,{bus:'ui',gain:.42,pitch:1+i*.09});
  }
  record.time=Math.max(1,Math.round((s.f.t-t)*10))/10;
  const parkAt=s.p('tunnel_mouth'),py=s.yaw('tunnel_mouth');
  await park(s,car,pepa,parkAt,py);
  await s.scene('maca_ruta_freno',async q=>{
    introduce(q,q.pos,py,-1,[q.me,pepa.a],3.1);await q.wait(1.2);
    await sayFace(q,pepa,'freno',-1);
  });
  const together=await decision(s,'maca_ruta_firma',pepa,T('¿Cómo entregas la hoja?','How do you turn in the page?'),
    [T('Proteger la identidad de Pepa','Protect Pepa’s identity'),T('Declarar juntas','Testify together')]);
  await s.scene('maca_ruta_respuesta',q=>sayFace(q,pepa,together?'juntas':'placa'));
  return together?'partners':'plate';
}
async function turno(s:Scr,at:Spot):Promise<Outcome>{
  const y=at.yaw,curb=s.p('market_kerb');
  await prepare(s,at.pos,y,4+40/60,'garua',cast);
  const car=await s.car2('taxi_noche','taxi_puquio',curb,y,{engine:true,mode:'sim',vital:crash,seed:991});
  const vincho=performer(s,'maca_vincho',near(s,curb,y,2.3,2.6),
    {model:'m_adult_11',sex:'m',seed:704,palette:{upper:'navy',lower:'black_denim'}});
  const light=practical(s,at.pos,y);
  await s.scene('maca_turno_0440',async q=>{
    q.shot({from:ahead(curb,y,4.3,2.2,.45),to:ahead(curb,y,3.8,-2.4,1.34),
      look:ahead(curb,y,.1,0,1.05),fov:35,dur:5.6,ease:'lin',hand:.05});
    await q.wait(.75);await q.say(line('turno'),{fx:'radio'});
    if(isMine(q,'maca_turno')){
      q.shot(q.cine.single(q.me,vincho.a,{close:true,dur:5}));await say(q,'vieja');
    }
  });
  await waitForTalk(s,vincho,'Pregúntale a Vincho por la llave','Ask Vincho about the key');
  await s.scene('maca_turno_pasaje',q=>sayFace(q,vincho,'puerta'));
  light();
  await s.getIn(car,0,T('Ponte al volante del taxi','Take the wheel of the taxi'));
  await drive(s,car,vincho,2);
  const route=['radio_kerb','wili_taxi','marea_kerb'];
  for(const [i,k] of route.entries()){
    const spot=s.p(k);
    await s.goTo(spot,{car,by:'car',r:i===2?12:17,h:14,stop:i===2,goal:T('Lleva a Vincho hacia el mar · '+(i+1)+'/3','Drive Vincho toward the sea · '+(i+1)+'/3')});
    if(i<2)await say(s,i?'aire':'radio');
  }
  const end=s.p('marea'),py=s.yaw('marea');
  await park(s,car,vincho,end,py);
  practical(s,s.pos,py);
  await s.black(false,.47);
  const box=street(s,car.pos,car.yaw,1.55,1.2);
  await interact(s,box,T('Probar la llave en la guantera','Try the key in the glove box'),3.2);
  face(s,vincho,near(s,s.pos,s.me.yaw,1.8,.55));
  await s.scene('maca_turno_cinta',async q=>{
    await documentShot(q,'turno',vincho);
    await sayFace(q,vincho,'cinta');
  });
  const hide=await decision(s,'maca_turno_voz',vincho,T('¿Quién escucha la cinta?','Who hears the tape?'),
    [T('Todos los taxistas','Every driver'),T('Solo Tello','Just Tello')]);
  await s.scene('maca_turno_despedida',q=>sayFace(q,vincho,hide?'guarda':'emite',-1));
  return hide?'original':'broadcast';
}
async function azotea(s:Scr,at:Spot):Promise<Outcome>{
  const y=at.yaw;
  await prepare(s,at.pos,y,18.63,'haze',cast);
  const ceci=performer(s,'maca_ceci',near(s,s.pos,y,1.76,.16),{model:'f_adult_02',sex:'f',age:'old',seed:457,palette:{upper:'terracotta',lower:'charcoal'}});
  await s.scene('maca_azotea_promesa',async q=>{
    introduce(q,q.pos,y,1,[ceci.a,q.me]);await q.wait(1.2);
    await sayFace(q,ceci,'azotea');
    if(isMine(q,'maca_azotea'))await say(q,'eco');
  });
  await interact(s,ceci.pos,T('Subir con mamá','Go up with Mom'),3.4);
  const a=s.p('roof2'),b=s.p('roof2b'),roofYaw=yawTo(a,b);
  await move(s,a,roofYaw);
  face(s,ceci,near(s,a,roofYaw,1.98,.74));
  const light=practical(s,a,roofYaw);
  await s.scene('maca_azotea_lima',async q=>{
    const p=q.pos;
    q.shot({from:ahead(p,roofYaw,-4.2,-5.2,5.33),to:ahead(p,roofYaw,-2.85,1.8,1.72),
      look:ahead(p,roofYaw,1,0,1.25),fov:45,fovTo:40,subjects:[q.me,ceci.a],dur:5.4,ease:'io'});
    await q.wait(2.65);await sayFace(q,ceci,'piso');
    await sayFace(q,ceci,'cuarto',-1);
  });
  light();
  const doc=s.prop('ph:clipboard',ahead(b,0,0,0,.055),-.54);
  const nearFile=T('Busca la planilla al otro lado de la terraza','Look for the payroll sheet across the roof');
  let onRoof=true;
  s.failIf(()=>onRoof&&s.pos[1]<a[1]-5,T('Te caíste de la azotea.','You fell from the roof.'));
  await s.goTo(b,{by:'foot',goal:nearFile,r:2.45});
  await interact(s,b,T('Abrir la caja con la llave azul','Open the box with the blue key'),2.8);
  onRoof=false;doc.remove();
  await move(s,a,roofYaw);
  face(s,ceci,near(s,a,roofYaw,1.9,.59));practical(s,a,roofYaw);
  const sheet=hold(s,ceci,'ph:clipboard',{bone:'grip_l'});
  await s.scene('maca_azotea_boleta',async q=>{
    await sayFace(q,ceci,'caja',-1);await documentShot(q,'azotea',ceci);
    await sayFace(q,ceci,'nombres');
  });
  const ring=await decision(s,'maca_azotea_firmas',ceci,T('¿Con quién cuentas?','Whose signatures do you use?'),
    [T('Solo la firma de mamá','Just Mom’s'),T('Pedir permiso a las demás','Ask the other women')]);
  await s.scene('maca_azotea_elegir',q=>sayFace(q,ceci,ring?'llama':'borra'));
  sheet.remove();
  await move(s,at.pos,y);face(s,ceci,near(s,at.pos,y,1.9,.12));
  await s.black(false,.5);return ring?'twelve':'mother';
}
const chapters:[Arc,string,string,typeof ruta][]=[
  ['maca_ruta','drain_gate','race',ruta],
  ['maca_turno','market_kerb','taxi',turno],
  ['maca_azotea','roof_kerb','photo',azotea]
];
function chapter([id,spot,icon,run]:typeof chapters[number]):ActDef{
  const role=ORIGINS[id];
  return {id,desc:role.hook,title:role.title,label:role.title,kind:'errand',who:'maca',icon,r:2.4,
    mark:true,exclusive:true,total:1,
    spots(g){
      const y=g.places.yaw(spot),target=g.places.p(spot);
      const pos=ahead(target,y,id==='maca_turno'?-.7:2.35,id==='maca_turno'?2.6:1.44);
      return [{id,pos,yaw:y}];
    },
    done:g=>memory(g)[id]?1:0,
    best(g){
      const m=memory(g)[id],x=outcomes[m?.current];if(!m||!x)return;
      const suffix=' · '+m.seen.length+'/2'+(m.time?' · '+m.time.toFixed(1)+' s':'');
      return T(x.es+suffix,x.en+suffix);
    },
    async run(s,at){
      const g=s.g, prior=memory(g),n=chapters.filter(([k])=>k!==id&&prior[k]).length+1;
      const score:{time?:number}={};
      const output=await run(s,at,score);
      if(!prior[id]&&n>1)await s.scene(id+'_prueba',async q=>{
        q.shot(q.cine.single(q.me,null,{close:true,dur:6}));await say(q,n===3?'completo':'puente');
      });
      check(s);
      const old=prior[id],seen=new Set(old?.seen??[]);
      const fresh=!seen.has(output);seen.add(output);
      const db:History=g.acts.data.macaOrigins??={};
      db[id]={current:output,seen:[...seen],time:score.time?Math.min(old?.time??Infinity,score.time):undefined};
      g.flags[id]=output;
      if(fresh)g.addRep(id==='maca_ruta'?'costaverde':'centro',2,id);
      if(!old)g.addRespect(1);
      if(n===3)g.flags.joseMaca=true;
      label(s,outcomes[output],n,3);
    }
  };
}
export const origen:BarrioModule={activities(){learn();return chapters.map(chapter);}};
