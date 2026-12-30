import type { Scr } from '../../script';
import { hold } from '../../story/stagecraft';
import { ahead, d2, T } from '../../util';
import { Heist } from '../blindado/set';
import { beaten, brawl } from '../deuda/kit';
import { check, decision, drive, face, frame, interact, look, near, park, performer, practical, prepare } from '../sequence';
import { mac, names, say, sergio, type Result } from './stage';

/** The van drives on the measured southbound lanes. Ease off when the player
 * falls behind, then brake at the lay-by. A smashed van loses the book. */
export async function contratos(s:Scr):Promise<Result>{
  const chase=new Heist(s),{C,GO,STOP}=chase, g=s.g;
  const launch=C.at(GO,.48);
  await prepare(s,C.at(GO,3.1).p,launch.yaw,19.16,'garua',names);
  chase.weather();chase.close();
  const {p,yaw:y}=C.ground(g,GO,.48);
  const dar=performer(s,'dario',near(s,p,y,2.2,2.1));
  const end=STOP-12,vanLost=T('Se perdió el libro de cuentas.','The ledger was lost.');
  let roll=false,progress=GO+16,gap=16;
  const truck=await chase.car('libro','van_rutero',progress,.28,{
    paint:[.21,.065,.027],seed:992,vital:vanLost,
    wish:()=>({
      speed:roll?Math.max(0,Math.min(22,Math.max(6,26-gap*.22),Math.sqrt(2*4.5*Math.max(0,end-progress)))):0,
      r:progress>end-57?1.68:.28,brake:6,push:4.75
    })
  });
  const van=truck.v,driver=sergio(s,near(s,van.pos,van.yaw,0,-1.8));
  if(!driver.sitIn(van,0))s.fail(vanLost);
  s.f.defer(()=>{if(driver.a.seat?.v===van)driver.leaveSeat();});
  const car=chase.cab=await s.car2('alcance','sedan_puquio',p,y,{mode:'sim',engine:true,paint:[.019,.17,.19],
    seed:15,vital:T('El carro no da más.','Your car is totaled.')});
  car.headlights=1;chase.hush();
  await drive(s,car,dar);
  await s.scene('jose_fuga',async q=>{
    q.shot({from:ahead(van.pos,y,1.1,4.3,1.55),to:ahead(van.pos,y,-3.1,3.3,1.05),
      look:ahead(van.pos,y,0,0,1.1),lookTo:ahead(car.pos,y,2,0,.9),ease:'io',fov:33,fovTo:42,dur:7,hand:.07});
    await say(q,'persecucion');
    q.shot({from:ahead(p,y,3.6,1.66,1.27),to:ahead(p,y,3.42,-.12,1.36),look:ahead(p,y,.4,0,1.15),fov:25,dur:3.3});
    await say(q,mac(q)?'maca_carro':'teo_carro');
  });
  roll=true;
  s.music('chase',.57);
  const pursuit=s.blip({pos:()=>van.pos,icon:'target',color:'coral',label:T('Los contratos','The contracts'),route:false});
  let playing=true,away=0;
  const reached=(at:number)=>truck.s>=at||d2(van.pos,C.at(end).p)<9;
  s.every(dt=>{
    if(!playing)return false;
    gap=d2(car.pos,van.pos);progress=truck.s;
    away=gap>155?away+dt:Math.max(0,away-2*dt);
    g.hud.bar({...T('Distancia','Distance'),v:Math.min(1,gap/155),danger:gap>110});
  });
  s.failIf(()=>playing&&away>9,T('Se te fue la camioneta.','The van got away.'));
  s.failIf(()=>playing&&(!driver.alive||van.wreck||van.removed),vanLost);
  s.f.defer(()=>g.hud.bar(null));
  const task=T('Sigue la camioneta sin chocarla','Stay with the van without hitting it');
  // Short windows keep the minimap, route and assist on the actual bend.
  const length=end-GO;
  for(let i=1;i<=8;i++){
    const point=GO+length*i/8;
    await s.goTo(C.at(point-.5).p,{goal:task,r:i<8?24:19,by:'car',car,route:false,h:8,stop:i===8});
    await s.until(()=>reached(point-(i<8?9:3)),'convoy');
    if(i===2)await say(s,'cerca',true);
    if(i===4){
      // Let the player keep the wheel while Darío finds the words.
      await say(s,'voces');await say(s,mac(s)?'voces_m':'voces_t');await say(s,'voces_fin');
    }
  }
  playing=false;roll=false;truck.stop();pursuit.remove();g.hud.bar(null);
  await say(s,'control');
  const stop=C.ground(g,end-4,C.width(end)+.96);
  await park(s,car,dar,stop.p,stop.yaw);
  const led=near(s,stop.p,stop.yaw,2.68,-.28);
  const tel=performer(s,'tello',near(s,stop.p,stop.yaw,1.04,1.77),{},led);
  face(s,driver,led);face(s,dar,near(s,s.pos,stop.yaw,.28,1.31),led);
  practical(s,stop.p,stop.yaw);
  await s.scene('jose_sergio',async q=>{
    look(q,driver);frame(q,[driver,dar,q.me]);await say(q,'sergio');
  });
  const witness=await decision(s,'jose_testigo',tel,T('¿Qué hacemos con Sergio?','What do we do with Sergio?'),
    [T('Que cante todo','Get him to talk'),T('Exigir el maletín','Demand the case')]);
  if(witness===0){
    await s.scene('jose_declaracion',async q=>{frame(q,[tel,driver]);await say(q,'trato');});
  }else{
    await say(s,'golpe');
    await brawl(s,[driver],T('Detén a Sergio','Subdue Sergio'),{hp:73,skill:.28});
    beaten(driver,led,dar.pos);
  }
  const cargo=near(s,van.pos,van.yaw,-2.66,.16);
  await interact(s,cargo,T('Recoger el maletín de la camioneta','Retrieve the case from the van'),3.8);
  await s.black(true,.24);
  await s.place(stop.p,stop.yaw,{fade:false});check(s);
  face(s,dar,near(s,s.pos,stop.yaw,1.86,.37));
  const book=hold(s,dar,'ph:notebook_closed',{bone:'grip_l'});
  await s.scene('jose_maleta',async q=>{
    look(q,dar);frame(q,[dar,q.me],-1);await say(q,'past');
  });
  book.remove();return witness?'libro':'declara';
}
