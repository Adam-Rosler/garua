// Run from garua/ with node tools/trips/traffic.test.mjs. No renderer needed.
import assert from 'node:assert/strict';
import {build} from 'esbuild';

const {outputFiles}=await build({
  stdin:{contents:"export {Streets} from './src/mobile/streets'; export {Driver} from './src/mobile/player';",resolveDir:process.cwd()},
  bundle:true,write:false,platform:'node',format:'esm'
});
const {Streets,Driver}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const noop=()=>{};
const idle={x:0,y:0,gas:0,brake:0,handbrake:false,lookX:0,lookY:0};
const taxi={length:4.602,width:1.827},combi={length:5.135,width:1.95},moto={length:2.78,width:1.44};
const model=dims=>({...dims,root:{position:{set:noop},rotation:{set:noop}},update:noop,dispose:noop});
function fixture(dt,blocked=()=>false){
  const world={ready:()=>true,height:()=>1.85,blocked};
  const streets=new Streets({add:noop},world,{car:i=>model([taxi,combi,moto][i])});
  streets.caps={cars:37,walkers:0};
  const player=new Driver(model(),world,streets,{play:noop,cue:noop},noop,noop);
  let next=0;
  function add(x,z,yaw,speed,variant=0){
    const car=streets.addCar({x,z,y:1.85,yaw},variant);
    if(speed===undefined)player.enter(car);
    else{
      car.trip={kind:'car',id:++next,speed,variant,yaw,points:new Float32Array([x,1.85,z,x+150*Math.sin(yaw),1.85,z+150*Math.cos(yaw)])};
      car.speed=speed;
    }
    return car;
  }
  function clear(c){
    const r=c.model.width*.44;
    return streets.clearCar(c,c.model.length*.49-r,r,c);
  }
  function tick(controls=idle){
    const before=streets.cars.map(c=>[c.x,c.z]);
    if(player.car)player.step(dt,controls,0,false);
    streets.update(player.car??{x:32,y:1.85,z:32,yaw:0},player.car,dt,false,0,noop,noop,false);
    assert.equal(streets.cars.length,before.length,'vehicle disappeared in view');
    streets.cars.forEach((c,i)=>{
      const [x,z]=before[i];
      assert(Math.hypot(c.x-x,c.z-z)<=20*dt+.001,'vehicle jumped');
      assert(clear(c),'vehicle entered a wall or another vehicle');
    });
  }
  return {streets,add,tick,clear};
}

// Oblique contacts at a bumper used to be permitted in just one direction.
// A legal position must stay legal when the other car takes its turn.
{
  const {add,clear}=fixture(1/30);
  const a=add(0,0,0),b=add(0,0,0,0,1);
  for(const yaw of [0,.44,1.05,Math.PI/2,2.91]){
    b.yaw=yaw;
    for(let x=-5;x<5;x+=.11)for(let z=-6;z<6;z+=.17){
      b.x=x;b.z=z;
      assert.equal(clear(a),clear(b),'asymmetric contact');
    }
  }
  Object.assign(b,{x:0,z:3,yaw:0});
  assert(!clear(a),'rear-end contact missed');
  b.x=2.1;
  assert(clear(a),'neighboring lane blocked');
}

for(const fps of [20,30,60]){
  {
    // A one-lane approach opens onto a clear shoulder. The yielding car
    // must finish pulling aside even when the other starts to move.
    const {add,tick}=fixture(1/fps);
    const a=add(0,-9,0,5),b=add(0,9,Math.PI,5);
    for(let i=0;i<10*fps;i++)tick();
    assert(a.z>b.z+5,'head-on traffic stayed locked');
    assert(a.speed>2&&b.speed>2,'drivers failed to resume their trips');
  }
  {
    // A bad lane sample must stop the bumper before it reaches the wall.
    const {add,tick}=fixture(1/fps,(x,z,r)=>z+r>5);
    const van=add(0,-5,0,9,1);
    for(let i=0;i<3*fps;i++)tick();
    assert(van.z>2&&van.z<2.5&&van.speed===0,'van did not stop at the wall');
  }
  for(const swap of [false,true]){
    const {add,tick}=fixture(1/fps);
    const east=()=>add(-16,0,Math.PI/2,8),north=()=>add(0,-16,0,8);
    const [a,b]=swap?[north(),east()]:[east(),north()];
    let braked=false;
    for(let i=0;i<8*fps;i++){
      tick();
      if(a.speed<6||b.speed<6)braked=true;
    }
    assert(braked,'neither driver yielded');
    assert(a.x+a.z>12&&b.x+b.z>12,'crossing failed to drain');
  }
  {
    const {add,tick}=fixture(1/fps);
    const lead=add(0,12,0,.03,1),taxi=add(0,3,0,8),moto=add(0,-7,0,8,2);
    for(let i=0;i<5*fps;i++)tick();
    assert(taxi.speed<.3&&moto.speed<.3,'queue failed to form');
    lead.trip.speed=9;
    for(let i=0;i<6*fps;i++)tick();
    assert(moto.z>10&&taxi.z>moto.z&&lead.z>taxi.z,'queue failed to restart');
  }
  {
    const {add,tick,streets}=fixture(1/fps);
    const hero=add(0,0,0),other=add(0,6.5,Math.PI,0.1);
    streets.signal();
    for(let i=0;i<2*fps;i++)tick();
    for(let i=0;i<3*fps;i++)tick({...idle,gas:.6});
    assert(hero.z>other.z+3,'oncoming car did not make space');
  }
  {
    // No way around. Both vehicles must stay solid and reverse must work.
    const {add,tick,streets}=fixture(1/fps,(x,z,r)=>Math.abs(x)+r>1.1);
    const hero=add(0,0,0),other=add(0,8,Math.PI,1);
    streets.signal();
    for(let i=0;i<4*fps;i++)tick({...idle,gas:1});
    assert(hero.z<other.z-4,'squeezed through a closed lane');
    const stop=hero.z;
    for(let i=0;i<2*fps;i++)tick({...idle,brake:1});
    assert(hero.z<stop-2,'reverse trapped after contact');
  }
}
console.log('PASS symmetric vehicle contacts, yielding, queues, horn and reverse at 20/30/60 fps');
