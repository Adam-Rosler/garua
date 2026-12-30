import { unzipAsset } from '../../tools/common/unzip-asset.mjs';
import {world,ok,near,fine} from './lib.mjs';
import {build} from 'esbuild';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

import {mkdirSync,readFileSync} from 'node:fs';
let loading;
const bundled=()=>loading??=loadServices();
const loadServices=async()=>{
  mkdirSync("node_modules/.cache/garua-veh",{recursive:true});
  const outfile=resolve('node_modules/.cache/garua-veh/street-'+process.pid+'.mjs');
  await build({stdin:{contents:`
    export { Police } from './src/combat/police/index';
    export { React } from './src/ai/traffic/react';
    export { Behave } from './src/ai/traffic/behave';
    export { PPX, PPZ, PS } from './src/ai/traffic/walkers';
    export { Mode } from './src/ai/traffic/agent';
    export { mix, pickKind, kindOf } from './src/ai/traffic/kinds';
    export { Rng } from './src/core/rng';
    export { Streets } from './src/mobile/streets';
    export { readProfile, storeProfile } from './src/mobile/profile';
    export { MobileOnline } from './src/mobile/online';
    export { Driver } from './src/mobile/player';
    export { Group, Vector3 } from 'three';
    export { Motion, MotionLibrary } from './src/mobile/models/motion';
    export { parseGBin, maybeGunzip } from './src/core/gbin';
  `,resolveDir:process.cwd()},outfile,bundle:true,format:'esm',platform:'node',loader:{'.wgsl':'text','.css':'empty'},logLevel:'error'});
  return import(pathToFileURL(outfile));
};
const driver=(v,kind='ped')=>v.driver={id:921,kind,brain:kind==='player'?'player':'traffic',pos:v.pos,seat:{v,i:0},alive:true,vel:v.vel};
async function combi(mode,speed){
  const W=await world(), {ctx,P}=W, {Police,React,Mode}=await bundled();
  const v=await W.spawn('van_rutero',[0,0,-5.5],0,{mode,speed,seed:1});
  const me=mode==='sim',a=driver(v,me?'player':'ped');
  v.engineOn=true;
  ctx.player={ent:me?a:{kind:'player',pos:[6,0,0],id:999},vehicle:me?v:null};
  const law=ctx.police=new Police(ctx,{squad:()=>({}),relation:()=> 'neutral',senses:{sees:()=>1,hears:()=>1}});
  ctx.ents.add({kind:'ped',brain:'police',officer:{},faction:'police',pos:[4,0,1],alive:true});
  let visits=0, reports=[], hits=[];
  law.disp.visit=()=>visits++;
  ctx.events.on('crimeReported',e=>reports.push(e));
  const agent={kind:{id:v.vid,role:'combi'},mode:Mode.drive,veh:v,dist:8,v:speed,S:10,T:{push:1,polite:.1},crew:[]};
  if(!me){
    a.agent0=agent;
    const react=new React({ok:true,ctx,behave:{honk(){}},of:x=>x===v?agent:null,sim:{time:0}});
    react.listen();
  }
  const p=ctx.ents.add({kind:'ped',alive:true,pos:[0,0,0],mass:74,damage(d){
    if(d.weapon==='vehicle'){hits.push(d);ctx.events.emit('hurt',{damage:d,victim:this});}
  }});
  const c=P.character({radius:.3,height:1.75,pos:p.pos,entity:p});
  await W.run(.53, (t,i)=>{
    if(!me)v.setRail([0,0,-5.5+t*speed],[0,0,0,1],[0,0,speed],0);
    c.move([0,0,0],1/60);
  });
  c.remove();
  const hit=hits[0];
  ok(hit && hit.source===a && hit.impulse>0 && hit.dir[2]>.68,mode+' missed or wrong source '+JSON.stringify(hits.map(d=>[d.amount,d.impulse,d.dir,d.source?.kind])));
  ctx.time.now+=1.2;law.wit.update(.016);
  ok(reports.length===1 && reports[0].by===a && reports[0].kind==='hitAndRun','report '+reports.length+' / '+law.wit.incidents.length);
  ok(me?law.heat>0:law.heat===0 && visits===1 && agent.shock,'wrong driver, reaction or heat '+law.heat+'/'+visits);
  return [mode,speed,hit.amount.toFixed(1),Math.round(hit.impulse),law.heat.toFixed(1),visits].join('/');
}
export const tests={
 async playerCombi(){return combi('sim',10)},
 async trafficCombi(){return combi('rail',10)},
 async stunts(){
   const W=await world(),nums=[];
   for (const id of ['moto_125','moto_400','moto_125_delivery']){
     for(const mode of ['sim','rail']){
       const v=await W.spawn(id,[0,0,0],0,{mode,seed:1,speed:8});v.engineOn=true;driver(v,'player');
       let high=0,air=0,land=false;
       await W.run(2.2,t=>{
         if(mode==='rail')v.setRail([0,0,8*t],[0,0,0,1],[0,0,8],0);
         else {v.ctrl.throttle=1;v.ctrl.pitch=t>.22&&t<1?-1:0;}
         const nose=v.fwd(1);high=Math.max(high,nose);
         if(nose>.23 && v.wheelsOnGround===1)air++;
         if(air && nose<.07 && v.wheelsOnGround===2)land=true;
       });
       nums.push(id+'/'+mode+' '+high.toFixed(2)+' '+air+' '+land);
       ok((mode==='rail'&&id.endsWith('delivery'))?high<.2:air>10&&land&&!W.log.some(e=>e[0]==='riderThrown'),nums.join(', '));
       W.clear();
     }
     const v=await W.spawn(id,[0,0,0],0,{speed:7});driver(v,'ped');v.engineOn=true;
     await W.run(3,t=>{v.ctrl.throttle=1;v.ctrl.pitch=-1;});
     ok(!v.driver && W.log.some(e=>e[0]==='riderThrown'),id+' never fell '+nums);
     W.clear();
   }
   return nums.join(', ');
 },
 async lucero(){
   const W=await world(),{V}=W, {Rng,pickKind,kindOf}=await bundled();
   const id='taxi_lucero',v=await W.spawn(id,[0,0,0],0,{mode:'parked',seed:1});
   // Wait for the near render record and its joint array, as a player approaching the car would.
   await W.run(.5);
   ok(v.joints.length>=7 && v.model.rig.doorOfSeat.every(k=>k>=0),'missing hinges');
   ok(v.vid===id&&v.spec.cls==='taxi'&&v.seats.length===4&&!v.model.borrowed,'model');
   const k=kindOf(id,'taxi',v.spec);ok(k.sc===1&&k.l<3.7&&k.w<1.6,'traffic body');
   const r=new Rng(123);let n=0;
   for(let i=0;i<10000;i++){const [car,role]=pickKind(r,5,14,false); if(car===id){ok(role==='taxi');n++}}
   ok(n>90&&n<300,'mix '+n);
   for(let i=0;i<4;i++){
     const p=[0,0,0];v.seatPose(i,p,[0,0,0,1]);ok(p[1]>.25&&p[1]<.9&&Math.abs(p[0])<.6&&Math.abs(p[2])<1.3,'seat '+i);
     v.openDoor(i,true);await W.run(.75);ok(v.doorOf(i)>.8,'open '+i+' '+v.doorOf(i));
     v.openDoor(i,false);await W.run(.8);ok(v.doorOf(i)<.1,'shut '+i);
   }
   v.toSim();driver(v);v.engineOn=true;
   W.box([7,2,.75],[0,2,36.75]);let peak=0;
   await W.run(7,()=>{v.ctrl.throttle=v.hp<100?0:1;peak=Math.max(peak,v.speed);ok(fine(v));});
   ok(peak>9 && v.shell && v.hp<100,'drive and crumple '+peak+' hp '+v.hp+' z '+v.pos[2]);
   v.park();await W.run(1);const save=JSON.parse(JSON.stringify(V.save())),hp=v.hp,plate=v.plate,z=v.shell.zone.slice();
   W.clear();V.load(save);await W.run(.2);await new Promise(r=>setTimeout(r,50));await W.run(1);
   const u=V.cars.find(m=>m.vid===id);ok(u&&u.plate===plate&&u.style.finish===1,'save');near(u.hp,hp,.2);
   z.forEach((a,i)=>near(u.shell.zone[i],a,.01));
   const h=V.far.add(id,{seed:1});V.far.set(h,0,0,148,0,1);await W.run(.3);ok(h>=0&&V.far.count>0,'far handover');V.far.remove(h);
   return n+'/10000, '+peak.toFixed(1)+' m/s, hp '+hp.toFixed(1);
 },
};
// The hands of a phone rider: palms on the grips of the 125, arms neither stretched nor detached.
tests.phoneGrips=async()=>{
  const {Motion,MotionLibrary,Vector3,parseGBin,maybeGunzip}=await bundled();
  const bank=async n=>{const b=readFileSync('public/mobile/models/'+n+'.gbin');return parseGBin(await maybeGunzip(b.buffer.slice(b.byteOffset,b.byteOffset+b.length)));};
  const cast=await bank('cast'),barrio=await bank('barrio');
  const lib=new MotionLibrary(cast);lib.addClips(barrio);
  const [grip]=JSON.parse(readFileSync('public/models/vehicles/moto_125.json')).rider.grips,seat=barrio.meta.moto.seat,shift=seat[2]+.2;
  const rows=[];
  for(const [kind,n] of [['f',54],['m',26]])for(const speed of [0,8]){
    const pose=bars=>{const m=new Motion(lib,kind,n,0);m.bars=bars;for(let i=0;i<40;i++)m.advance(1/60,speed,'moto');m.evaluate();return i=>new Vector3().setFromMatrixPosition(m.world[i]);};
    const plain=pose(),held=pose(new Vector3(.305,.669,.421));
    for(const [side,arm] of [[1,7],[-1,11]]){
      const bar=new Vector3(side*grip[0]-seat[0],grip[1]-seat[1],grip[2]+shift-seat[2]);
      const gap=held(arm+2).distanceTo(bar);rows.push(plain(arm+2).distanceTo(bar).toFixed(2)+'>'+gap.toFixed(3));
      ok(gap>.05&&gap<.09,'wrist off the grip '+rows);
      for(const j of [arm,arm+1])near(held(j).distanceTo(held(j+1)),plain(j).distanceTo(plain(j+1)),.002);
      ok(Math.sign(held(arm+1).x)===side && Math.abs(held(arm+1).x)>.2,'elbow through the chest');
    }
    near(held(5).distanceTo(plain(5)),0,1e-6);
  }
  return rows.join(' ');
};
tests.phone=async()=>{
  const {Driver,Streets,Group,MobileOnline,storeProfile,readProfile}=await bundled();
  const prev=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  let saved;
  Object.defineProperty(globalThis,'localStorage',{value:{getItem:()=>saved,setItem:(k,v)=>saved=v},configurable:true});
  try{
    for(const variant of [56,57]){
      const p=readProfile();
      p.resumed=true;p.vehicle=variant;p.money=0;
      ok(storeProfile(p)&&readProfile().vehicle===variant&&readProfile().money===0,'lost saved '+variant);
    }
  }finally{
    if(prev)Object.defineProperty(globalThis,'localStorage',prev);
    else delete globalThis.localStorage;
  }
  let crime=0,damage=0;
  const roads={ready:()=>true,height:()=>12,blocked:()=>false};
  const unit=()=>({root:new Group(),update(){},dispose(){this.root.removeFromParent()}});
  const models={barrioReady:true,luceroReady:true,person:unit,car:i=>Object.assign(unit(),i===57?{length:1.918,width:.774,seat:[0,.345,-.1845],wheels:[[0,.299,.66],[0,.299,.66],[0,.304,-.6245]]}:{width:1.95,length:5.135})};
  const streets=new Streets(new Group(),roads,models);
  const injure=()=>crime++,harm=k=>damage+=k;
  const p=new Driver(unit(),roads,streets,{cue(){},play(){}},harm,injure);
  const origin={x:0,y:12,z:0,yaw:0};
  const input={gas:1,handbrake:false,x:0,y:0,lookX:0,lookY:0,brake:0};
  const run=n=>{for(let i=0;i<n;i++)p.step(1/60,input,0,false)};
  const networkKind=()=>MobileOnline.prototype.sample.call({host:{ready:()=>true,player:p}})?.kind;
  const taxi=streets.addCar(origin,56);p.enter(taxi);run(60);
  ok(p.car===taxi && taxi.z>1 && networkKind()==='taxi','mobile cab did not drive or replicate');
  ok(p.exit() && networkKind()==='foot','mobile cab dismount');
  streets.clear();
  const bike=streets.addCar(origin,57);p.enter(bike);run(52);
  ok(networkKind()==='moto','bike not shared as motorcycle');
  input.handbrake=true;run(45);
  ok(p.car===bike && bike.stunt.angle>.25 && p.model.root.visible,'no player lift');
  const rear=bike.model.root.localToWorld(p.model.root.position.clone().fromArray(bike.model.wheels[2]));
  near(rear.y,12.322,.005,'hub moved');
  input.handbrake=false;run(60);ok(bike.stunt.angle<.05&&damage===0,'controlled landing');
  input.handbrake=true;run(88);ok(!p.car && damage>.1,'no balance loss');streets.clear();
  // Dismount during a lift. The next driver starts level.
  const aborted=streets.addCar(origin,57);p.enter(aborted);run(65);
  ok(aborted.stunt.angle>.1 && p.exit() && !p.car && aborted.stunt.angle===0 && aborted.speed===0,'exit during lift');
  streets.clear();
  const frail=new Driver(unit(),roads,streets,{cue(){},play(){}},k=>frail.damage(k),injure);
  frail.health=.08;frail.enter(streets.addCar(origin,57));
  for(let i=0;i<162 && frail.car;i++)frail.step(1/60,input,0,false);
  ok(frail.health===0&&!frail.car,'lethal overpull did not detach');
  streets.clear();
  // A reckless combi and the player on foot. The horn comes first; no hit without
  // a second of warning, on the pavement, or in the first seconds of play.
  streets.clear();
  const meet=({calm=0,stand=60,road=true,aside=Infinity,appear=0})=>{
    streets.clear();streets.calm=calm;streets.alarm=0;streets.incident=0;
    roads.roadway=()=>road;
    const hit=streets.addCar(origin,7);
    hit.trip={speed:9,id:11,kind:'car',points:[0,12,0,0,12,160]};hit.careless=true;hit.speed=9;
    const before=damage,log={horn:-1,hit:-1,shove:0,moved:0};
    const me={...origin,z:stand,x:appear?6:0};
    streets.onHorn=()=>{if(log.horn<0)log.horn=log.t;};
    streets.onStrike=(yaw,metres)=>{log.shove=metres;log.hit=log.t;};
    for(let i=0;i<60*12;i++){
      log.t=i/60;
      if(appear && hit.z+hit.model.length/2>stand-appear)me.x=0;
      if(log.horn>=0 && log.t-log.horn>aside)me.x=Math.min(3,me.x+1.5/60); // walking pace
      streets.update(me,undefined,1/60,false,0,harm,injure,false);
    }
    return {...log,hurt:damage-before,z:hit.z};
  };
  const stood=meet({});
  ok(stood.horn>0&&stood.hit-stood.horn>=1&&stood.hurt>0&&stood.shove>0&&streets.incident>0&&crime===0,'player as victim '+JSON.stringify(stood));
  const dodged=meet({aside:.6});
  ok(dodged.horn>0&&dodged.hit<0&&dodged.hurt===0,'a walking player who heeds the horn '+JSON.stringify(dodged));
  for(const [why,o] of [['pavement',{road:false}],['start',{calm:60}],['stepped out late',{appear:5}]]){
    const r=meet(o);ok(r.hit<0&&r.hurt===0,why+' '+JSON.stringify(r));
  }
  streets.clear();ok(streets.calm>=20,'no calm after a new start');
  delete roads.roadway;streets.onHorn=streets.onStrike=undefined;
  for(const npc of [true,false]){
    crime=0;const combi=streets.addCar(origin,7);
    if(npc){combi.careless=true;combi.trip={speed:10,id:11,kind:'car',points:[0,12,0,0,12,120]}}
    const victim={...origin,z:2.7,anger:0,down:0,flee:0,punch:0,model:unit(),trip:{id:2,speed:0,points:[0,12,2.7]},index:3};
    streets.people.push(victim);combi.speed=9;
    const step=()=>streets.update(npc?{...origin,x:8}:combi,npc?undefined:combi,1/60,false,0,harm,injure,false);
    for(let i=0;i<32;i++)step();
    ok(victim.down>0&&victim.z>3.3 && (npc?crime===0&&combi.brake&&streets.incident>0:crime===1),'knockdown '+[npc,victim.z,victim.down,crime,combi.brake]);
    if(npc){
      streets.enqueue([{kind:'car',id:89,variant:1,speed:6,yaw:0,points:[18,12,9,18,12,150]}],origin);
      step();
      ok(streets.cars.some(c=>c.variant===8&&!c.chase),'no responding patrol');
    }
    streets.clear();
  }
  // Traffic mixer: spawn real paths, with the capped trips mode excluded.
  let motos=0,cabs=0,rails=0;
  for(let id=1;id<=500;id++){
    streets.enqueue([{kind:'car',id,variant:id%8,speed:8,yaw:0,points:[0,12,9,0,12,150]}],origin);
    streets.update(origin,undefined,1/60,false,0,harm,injure,false);
    const c=streets.cars[0];
    if(c?.stunt){
      motos++;ok(c.rider);
      for(let t=0;t<48;t++)streets.place(c,1/60,false);
      if(c.stunt.angle>.3)rails++;
    }else if(c?.variant===56)cabs++;
    streets.clear();
  }
  // Capped trips exclude spawns within sqrt(93) m of their starting point.
  streets.caps={cars:3,walkers:3};
  for(let id=1;id<=50;id++){
    streets.enqueue([{kind:'car',id,variant:2,speed:8,yaw:0,points:[0,12,12,0,12,150]}],origin);
    streets.update(origin,undefined,1/60,false,0,harm,injure,false);
    ok(streets.cars.length===1 && streets.cars[0].variant===2+(id%4)*16,'replaced mission car');
    streets.clear();
  }
  ok(motos>20&&motos<60&&cabs>5&&cabs<18&&rails>0&&rails<motos,'mix '+[motos,cabs,rails]);
  return '500 paths '+motos+' motorcycles, '+rails+' lifts, '+cabs+' cabs';
};
tests.cost=()=>{
  const load=path=>{
    const raw=readFileSync(resolve('public',path)),b=raw[0]===31?unzipAsset(raw):raw;
    // M's GBNF wrapper sorts numeric streams only. The embedded GBIN
    // header and JSON metadata start after the padded block directory.
    const start=b.toString('ascii',0,4)==='GBNF'?16+b.readUInt32LE(8):0;
    ok(b.toString('ascii',start,start+4)==='GBIN','vehicle header '+path);
    return JSON.parse(b.toString('utf8',start+16,start+16+b.readUInt32LE(start+8))).meta;
  };
  const detail=id=>{
    const m=load('models/vehicles/'+id+'.gmdl').models[0];
    return {tris:m.lods.map(l=>l.prims.reduce((n,p)=>n+p.indexCount/3,0)),nodes:m.nodes.length};
  };
  const m=detail('taxi_lucero'), peers=['taxi_puquio','taxi_chasca','city_wawa','old_sedan'].map(detail);
  const under=(n,i)=>n>0&&n<=Math.max(...peers.map(p=>p.tris[i]));
  ok(m.tris.length===4&&m.tris.every(under)&&m.nodes<=Math.max(...peers.map(p=>p.nodes)),JSON.stringify({m,peers}));
  const body=load('models/vehicles/taxi_lucero.gmdl');
  const distant=body.models[0].lods.at(-1).prims;
  for(const lamp of ['em_head','em_tail','em_brake','em_taxi']){
    const count=distant.filter(p=>body.materials[p.mat].name===lamp).reduce((n,p)=>n+p.indexCount/3,0);
    ok(count>=4,'missing distant lights '+lamp);
  }
  ok(m.tris.every((n,i)=>n<=peers[1].tris[i]),'over hatch taxi budget');
  const packed=id=>load('mobile/models/'+id+'.gbin').cars;
  const [lucero]=packed('lucero'), [taxi]=packed('fleet');
  const phone=lucero.lods.map(l=>l.indices/3);
  ok(lucero.id==='taxi_lucero'&&phone.length>=2&&phone.every((n,i)=>n>0&&n<=taxi.lods[i+taxi.lods.length-phone.length].indices/3),'phone '+phone);
  return 'desktop '+m.tris+' nodes '+m.nodes+' phone '+phone;
};
// Same crossing and stopping model. Measure when each driver first brakes.
tests.crossing=async()=>{
  const {Behave,PPX,PPZ,PS}=await bundled();
  const walker={pos:[0,0,10]},walkers={
    n:1,x:[0],y:[0],z:[10],vx:[0],vz:[0],ref:[walker],
    near(x,z,r,ids){ids[0]=0;return 1},
    path(){PPX[0]=PPX[1]=PPZ[0]=PS[0]=0;PPZ[1]=PS[1]=40;return 2},
  };
  const b=new Behave({walkers,sim:{stopIn:()=>-4}});b.edges=()=>[2,2];
  const brakeAt=(vseed,task,line)=>{
    const a={vseed,task,line,kind:{role:'combi',id:'van_rutero'},v:10,T:{push:.95,react:.5},seenT:0,S:0,
      cx:0,y:0,cz:0,tx:0,tz:1,hl:2.6,hw:.96,want:1};
    for(let i=1;i<=60;i++){b.persons(a,1/60);if(a.want<0&&a.block===walker)return i}
    throw Error('no braking');
  };
  const normal=brakeAt(1),impatient=brakeAt(4),booked=brakeAt(4,{}),route=brakeAt(4,null,{});
  ok(impatient>normal*2 && booked===normal&&route===normal,'crossing response');
  return [normal,impatient,booked,route].join('/')+' ticks';
};
tests.finish=async()=>{
  const W=await world(),{ctx}=W,make=ctx.fx.emitter;
  ctx.fx.emitter=(k,q)=>({...make(k,q),kind:k});
  const seen=[];
  for(const [id,finish] of [['old_sedan',1],['van_rutero',2],['taxi_lucero',1]]){
    for(const seed of [1,3]){
      const v=await W.spawn(id,[0,0,0],0,{mode:'sim',seed,speed:6});
      driver(v);v.engineOn=true;v.headlights=1;
      await W.run(.4);
      ok(v.style.finish===(seed===1?finish:0),id+' finish');
      ok(v.fx.exhaust?.kind===(seed===1?'sooty_exhaust':'exhaust'),id+' exhaust '+v.fx.exhaust?.kind);
      ok(v.lamp[0]>.9&&v.lamp[2]>.9,id+' lamps '+[v.lamp[0],v.lamp[2]]);
      seen.push([id,v.style.finish,v.fx.exhaust.kind]);
      v.headlights=0;await W.run(.42);ok(v.lamp[2]<.1,id+' tail off');
      W.clear();
    }
  }
  return seen.join(' ');
};
