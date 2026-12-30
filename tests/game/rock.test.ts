import { recorded } from '../../src/game/live/spoken';
// node tests/game/run.mjs rock.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mock } from './mock';
import { BAR,BEAT,Check,channels,Concert,id,controls,pads } from '../../src/game/live/rock/show';
import { dedication,session } from '../../src/game/live/rock/run';
import { lineTest, Sound } from '../../src/game/live/rock/audio';
import { track } from '../../src/game/live/rock/track';
import { barAt, barTime, beatAt, beatTime, PER } from '../../src/game/live/rock/clock';
import { guest, real } from '../../src/game/live/rock/real';
import { caption, players, presented, roll } from '../../src/game/live/rock/players';
import { band, lowpass, pcm } from '../../src/game/live/rock/mix';
import { THANKS } from '../../src/game/live/rock/lines';
import map from '../../src/game/live/rock/real-map.json';
import { chart } from '../../src/game/live/rock/chart';
import { keyboardAt, parts, passage, pickAt } from '../../src/game/live/rock/parts';
import { SR } from '../../src/audio/core';
// @ts-ignore
import * as geo from '../../tools/game/geo.mjs';

// The song is read through its map: time to beat and back, never standing
// still, also before the first and after the last beat.
for(let t=-3,old=-Infinity;t<track.duration+6;t+=.173){
  const b=beatAt(t);
  assert.ok(b>old&&Math.abs(beatTime(b)-t)<1e-6&&Math.abs(barAt(t)*PER-b)<1e-9,'clock at '+t);old=b;
}
if(real){
  // A recording by the band: measured map, cues, cuts, hands and loop.
  assert.equal(barTime(0),map.beats[0]);
  for(const n of [0,7,31,map.beats.length-2]){
    assert.ok(Math.abs(beatTime(n)-map.beats[n])<1e-9);
    assert.ok(Math.abs(beatAt((map.beats[n]+map.beats[n+1])/2)-n-.5)<1e-9,'between two beats');
  }
  const steps=map.beats.slice(1).map((b,i)=>60/(b-map.beats[i])).sort((a,b)=>a-b);
  assert.ok(steps[0]>40&&steps[steps.length-1]<220,'tempo '+steps[0]+' to '+steps[steps.length-1]);
  const at=map.cues.map(c=>barTime(c.bar));
  assert.ok(at[0]>=3.9&&at[at.length-1]<track.duration-.5,'cues inside the song');
  assert.ok(at.every((t,i)=>!i||t-at[i-1]>=5.4),'time to answer each cue');
  assert.ok(map.cues.length>=5&&map.cues.every((c,i)=>pads.includes(c.pad as any)&&(!i||map.cues[i-1].pad!==c.pad)));
  assert.ok(map.shots.every((s,i)=>!i||barTime(+s[0])>barTime(+map.shots[i-1][0])));
  const hands=parts();
  for(const [name,line] of Object.entries(hands)){
    assert.ok(line.length>1&&line.every((q,i)=>!i||q.at>line[i-1].at),name);
    assert.ok(line.every(q=>Object.values(q).every(v=>v!==undefined&&!Number.isNaN(v))),name);
  }
  for(let s=-20;s<=track.bars*PER*4+40;s+=.37)for(const n of [pickAt(s,false),pickAt(s,true),keyboardAt(s,-1),keyboardAt(s,1)])
    assert.ok(Object.values(n).every(Number.isFinite));
  // Four faders at the same level give the loop back, sample by sample.
  const file=readFileSync(process.env.GARUA_ROOT+'/public/'+map.loop.file);
  const x=pcm(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength) as ArrayBuffer);
  assert.ok(Math.abs(x.length/SR-map.loop.period)<1e-6&&Math.abs(2*BAR-map.loop.period)<1e-9);
  const sum=new Float32Array(x.length);
  for(const p of channels){
    const gen=band(p,x);let step;do{step=gen.next()}while(!step.done);
    let e=0;const y=step.value as Float32Array;
    for(let i=0;i<y.length;i++){sum[i]+=y[i];e+=y[i]*y[i];}
    assert.ok(e/y.length>1e-6,'something to hear on fader '+p);
  }
  assert.ok(x.every((v,i)=>Math.abs(sum[i]-v)<2e-4),'the bands add up to the mix');
  assert.ok(readFileSync(process.env.GARUA_ROOT+'/public/'+track.file).length>1e5);
}
{
  // The filter behind the faders, with a low and a high tone.
  const n=SR/2,tone=(f:number)=>Float32Array.from({length:n},(_,i)=>Math.sin(2*Math.PI*f*i/SR));
  const rms=(x:Float32Array)=>Math.sqrt(x.reduce((s,v)=>s+v*v,0)/x.length);
  const run=(x:Float32Array)=>{const g=lowpass(x,600);let s;do{s=g.next()}while(!s.done);return rms(s.value as Float32Array)/rms(x);};
  assert.ok(run(tone(100))>.98&&run(tone(4800))<.02);
}
// Everybody of the real band has the light once, and only then a name.
if(guest){
  assert.deepEqual(roll.map(r=>r[1]).sort(),Object.keys(players).sort());
  for(const [bar,who] of roll){
    assert.equal(presented(barTime(bar)+.05),who);assert.equal(presented((real?barTime(bar)+4.3:barTime(bar+2))-.05),who);
  }
  assert.equal(presented(-1),undefined);assert.equal(presented(track.duration),undefined);
  assert.equal(caption('bass').role,undefined,'the bass player has no confirmed name');
  assert.ok(![THANKS,dedication].some(t=>/Doble Hoja/.test(t.es+t.en)));
}else assert.equal(roll.length,0);
if(!real){
assert.equal(track.bars*BAR,102.4);
assert.ok(track.duration>track.bars*BAR);
assert.equal(Math.round(47*BAR*1000),100267);
assert.equal(chart.length,track.bars);
for(const [g,b,l,r,k] of chart) {
  assert.equal(g.split(' ').length,16);
  assert.equal(b.split(' ').length,16);
  for(const line of [l,r,k])assert.equal(line.length,16);
}
const music=parts();
assert.equal(music.bass.length,387);
assert.equal(music.kick.length,242);
for(const line of Object.values(music)){
  assert.ok(line.every((q,i)=>!i||q.at>line[i-1].at));
}
for(const h of [music.left,music.right])assert.ok(h.every(q=>q.target));
// The two independently editable halves of the four-bar solo.
assert.deepEqual([512,513,544,552,568].map(s=>pickAt(s,false).fret),[15,12,20,19,22]);
assert.equal(passage(music.left,544).now.target,'crash');
assert.equal(passage(music.right,544).now.target,'ride');
assert.equal(passage(music.right,37*16+9+1/3).age,0);
assert.equal(pickAt(569,false).bend,1);
for(let s=0;s<=48*16+20;s+=.25){
  for(const n of [pickAt(s,false),pickAt(s,true),keyboardAt(s,-1),keyboardAt(s,1)])
    assert.ok(Object.values(n).every(Number.isFinite));
}
}
const score=new Concert();
if(!real){
assert.equal(score.cues[0].bar,2);
score.advance(1,'jets');
assert.equal(score.next?.corrected,true);
score.advance(2,'spot');
score.advance(2*BAR+.8);
assert.equal(score.last?.status,'hit','a queued light fires at the downbeat even over a slow frame');
assert.equal(score.points,85);
score.advance(4*BAR+.32,'jets');
assert.equal(score.last?.status,'late');
score.advance(8*BAR+2*BEAT+.1,'spot');
assert.equal(score.last?.status,'miss');
}
score.advance(track.duration);
assert.ok(score.over&&score.cues.every(c=>c.status));
const view=new Concert(true);view.advance(view.length);
assert.equal(view.percent,100);
assert.ok(new Set(view.cues.map(c=>c.pad)).size===pads.length);
const darkness=new Concert();
darkness.advance(darkness.length);
assert.ok(darkness.cues.every(c=>c.status==='miss'));
assert.equal(darkness.percent,0);
assert.equal(darkness.active,undefined);
for(const count of real?[3,5]:[6,9,12,13]) {
  const show=new Concert();
  for(const cue of show.cues.slice(0,count)){
    show.advance(barTime(cue.bar)-BEAT,cue.pad);
    const fired=show.advance(barTime(cue.bar)+1e-6);
    assert.equal(fired,cue);
  }
  show.advance(show.length);
  assert.equal(show.percent,Math.round(count*100/show.cues.length));
  assert.equal(show.best,count);
  assert.equal(show.cues.filter(q=>q.status==='miss').length,show.cues.length-count);
}
{
  // The desk's sound with a stand-in engine: four loops of two bars arrive,
  // only the open faders are heard, and the show starts the right tape.
  const made=new Map<string,Float32Array>(),played:string[]=[],tapes:any[]=[];let streams=0;
  const engine:any={ok:true,actx:{state:'running'},
    bank:{has:(k:string)=>made.has(k),synth:(k:string,x:Float32Array)=>made.set(k,x),cache:{get:(k:string)=>made.has(k)?{state:2}:undefined}},
    deck:{tape:(clips:any[])=>{tapes.push(...clips);return {ready:()=>true,start(){},pause(){},close(){},k:0,pos:0,started:true};}},
    voices:{gen:()=>{streams++;return {stop(){}};}},
    play:(k:string,o:any)=>{const h:any={playing:true,gain(v:number){h.level=v;},stop(){h.playing=false;},level:o.gain,k};played.push(k);handles.push(h);return h;}};
  const handles:any[]=[],fetched=globalThis.fetch;
  globalThis.fetch=(async(url:any)=>{
    const f=readFileSync(process.env.GARUA_ROOT+'/public/'+String(url).replace(/^.*?(audio\/gig\/)/,'$1').replace(/[?#].*/,''));
    return {ok:true,arrayBuffer:async()=>f.buffer.slice(f.byteOffset,f.byteOffset+f.byteLength)};
  }) as any;
  try{
    const sound=new Sound({ctx:{audio:engine,settings:{user:{music:.6}},params:new Map()}} as any,[0,1,2,3].map(()=>[0,0,0] as any),[0,0,0]);
    const state=new Check();
    for(let i=0;i<4000&&made.size<4;i++){sound.check(state);if(i%20===0)await new Promise(r=>setTimeout(r,0));}
    assert.equal(made.size,4,'four loops for the four faders');
    for(const x of made.values())assert.equal(x.length,Math.round(2*BAR*SR));
    sound.check(state);assert.equal(played.length,4);
    assert.deepEqual(handles.map(h=>h.level>0),[true,false,false,false]);
    for(let k=0;k<310&&!state.done;k++){state.update(.05,state.guide());if(!state.done)sound.check(state);}
    assert.ok(handles.every(h=>h.level>.3),'all four are up at the end');
    sound.start();assert.equal(streams,1);assert.equal(tapes[0].f,track.file);
    assert.ok(handles.every(h=>!h.playing),'the loops stop when the show starts');
  }finally{globalThis.fetch=fetched;}
}
const desk=new Check();
const muted={axis:0,store:false,solo:true};
const loud=desk.monitor(0);
desk.update(1,desk.guide());
assert.ok(desk.monitor(0)<loud);
desk.update(.05,{axis:0,store:true,solo:false});
assert.equal(desk.index,1);
assert.ok(desk.monitor(0)>0&&desk.monitor(1)>0);
desk.update(.05,muted);
assert.equal(desk.monitor(0),0);
assert.ok(desk.monitor(1)>0);
desk.update(.05,muted);
assert.ok(desk.monitor(0)>0);
if(!real)for(const p of channels){
  const gen=lineTest(p);
  let step;do{step=gen.next()}while(!step.done);
  const x=step.value as Float32Array;
  assert.equal(x.length,Math.round(2*BAR*SR));
  let peak=0,energy=0;
  for(const v of x){peak=Math.max(peak,Math.abs(v));energy+=v*v;}
  assert.ok(peak<1 && energy/x.length>.005,'usable line for '+p);
}
for(let take=0;take<10;take++){
  const state=new Check(take);
  assert.equal(state.balanced,false);
  for(let k=0;k<310&&!state.done;k++)state.update(.05,state.guide());
  assert.equal(state.done,true);
  assert.ok(channels.every((_,i)=>Math.abs(state.level(i)+9)<.55));
}
const {tick,g,ctx,errors}=await mock({quiet:true});
g.begin();g.testing=true;g.money=51;
// The real controller takes its position from the actor until puppet
// mode ends. Moving the capsule early cannot get the player out of the pit.
let puppet=false;
const warp=ctx.player.warp.bind(ctx.player);
ctx.player.puppet=(active:boolean)=>{puppet=active;};
ctx.player.warp=(p:number[],yaw:number)=>{if(!puppet)warp(p,yaw);};
for(const d of g.story.defs)g.story.state[d.id]='passed';
g.flags.duo=true;
ctx.ui={fade:async()=>{},hud(){}};
ctx.env.paused=true;ctx.env.setTime(12);
const activity=g.acts.def(id)!;
assert.equal(g.acts.defs.filter(d=>d.id===id).length,1);
const [at]=g.acts.places(activity);
assert.equal(at.id,'el_suche');
assert.ok(!geo.inside(at.pos[0],at.pos[2]));
assert.ok(geo.walk(at.pos[0],at.pos[2]).d<2.5);
assert.ok(geo.lane(at.pos[0],at.pos[2]).d>9);
assert.ok(!g.acts.blocked(activity));
const people=()=>[...g.cast.bodies].filter(b=>b.id.startsWith('rock_'));
const adults=new Set(JSON.parse(readFileSync(process.env.GARUA_ROOT+'/public/chars/manifest.json','utf8'))
  .avatars.filter((a:any)=>a.years>=18).map((a:any)=>a.name));
let done:boolean|undefined;
// 35 s for everything around the song, whatever its length
const until=async(pred:()=>boolean,limit=Math.round((track.duration+35)/.05))=>{
  for(let i=0;!pred()&&i<limit;i++)await tick(1,.05);
  assert.ok(pred(),JSON.stringify({done,active:g.acts.active?.id,step:g.bot.want()?.label,
    check:session(g)?.check?.index,show:session(g)?.show?.time,errors,g:g.errors}));
};
const press=async(k:string)=>{
  ctx.input.pressed=(a:string)=>a===k;
  await tick(1,.05);
  ctx.input.pressed=()=>false;
};
function begin(pick:number,bot=false,visit=false) {
  done=undefined;
  if(bot)g.bot.start({speed:60,answer:()=>pick});
  else g.hud.answer=()=>pick;
  void (visit?g.acts.visit(id):g.acts.start(id,at)).then(ok=>done=ok);
}
const end=async(ok:boolean)=>{
  await until(()=>done!==undefined);
  g.bot.stop();g.hud.answer=undefined;
  assert.equal(done,ok);
  assert.equal(g.acts.active,null);
  assert.equal(g.cine.active,false);
  assert.equal(people().length,0);
  assert.equal(session(g),undefined);
  assert.equal(g.hud.black,false);
  assert.equal(puppet,false);
  assert.ok(!ctx.player.ent.ikL&&!ctx.player.ent.ikR);
  assert.ok(Math.hypot(ctx.player.ent.pos[0]-at.pos[0],ctx.player.ent.pos[2]-at.pos[2])<.1,
    'the player returns to the public entrance');
  assert.equal(g.money,51);
};
const lines:string[]=[];
const speak=g.hud.speech.bind(g.hud);
g.hud.speech=((name:string,t:any,...args:any[])=>{lines.push(t.es,t.en);return speak(name,t,...args);}) as any;
await g.teleport(at.pos,at.yaw);
await tick(18,.05);
assert.equal(await g.acts.start(id,at),false);
ctx.settings.q.pedMax=110;
begin(1,true,true);
await until(()=>!!session(g)?.show);
assert.ok(g.clock.within(19,24));
const gig=session(g)!;
const westPlaza=geo.walk(175,280,{types:['plaza']})?.d<1.25;
assert.equal(gig.venue.origin[2]<275,westPlaza);
assert.ok(!geo.inside(gig.venue.desk[0],gig.venue.desk[2]));
assert.ok(!geo.inside(gig.venue.booth[0],gig.venue.booth[2]));
assert.equal(gig.band.fans.length,14);
for(const [i,{pos:p}] of gig.band.fans.entries()){
  // The current passage has a tree at the edge of the crowd, outside
  // the building footprints. Its trunk is in the streamed physics mesh.
  if(!westPlaza)assert.ok(Math.hypot(p[0]-196.75,p[2]-282.1)>.56,'tree beside fan '+i);
  for(const {pos:q} of gig.band.fans.slice(i+1))assert.ok(Math.hypot(q[0]-p[0],q[2]-p[2])>.57,'fan spacing '+i);
}
assert.equal(people().length,guest?20:19);
assert.ok(people().every(b=>adults.has(b.a.model)&&b.a.age==='adult'));
for(let i=0;i<=18;i++)for(let j=0;j<=11;j++){
  const p=gig.venue.put(-2.542+i*5.084/18,0,.01+j*3.452/11);
  assert.ok(!geo.inside(p[0],p[2]),'deck in a building at '+String(p));
}
for(const b of people())assert.ok(!geo.inside(b.pos[0],b.pos[2]),'cast outside '+b.id);
assert.ok(gig.band.crew.drums.a.ikL&&gig.band.crew.keys.a.ikR&&gig.band.crew.guitar.a.ikR);
if(guest){
  const all=Object.values(gig.band.crew);
  assert.ok(gig.band.crew.second?.a.ikL&&gig.band.crew.second.a.ikR,'the second guitar is played');
  for(const [i,a] of all.entries())for(const b of all.slice(i+1))
    assert.ok(Math.hypot(a!.pos[0]-b!.pos[0],a!.pos[2]-b!.pos[2])>.6,'room between the players');
}
assert.ok(gig.show?.watching);
await end(true);
assert.equal(g.acts.best[id],undefined);
assert.equal(activity.done(g),0);
if(guest)assert.ok(!lines.some(t=>t.includes('Doble Hoja')),'nobody speaks for the other band');
assert.ok(lines.includes(dedication.es)&&lines.includes(dedication.en));
assert.ok(lines.some(t=>t.includes('El Suche')&&t.includes('guitar')));
assert.equal(guest,false);
assert.ok(lines.some(t=>t.includes('Doble Hoja')));
ctx.settings.q.pedMax=25;
begin(2);
await end(false);
begin(0);
await until(()=>!!session(g)?.check);
const test=session(g)!.check!;
assert.equal(session(g)!.band.fans.length,6);
await tick(10,.05);
await press('jump');
assert.equal(test.solo,true);
assert.equal(test.monitor(2),0);
await press('use');
assert.equal(test.index,0);
assert.equal(test.bad,1);
const stamp=test.elapsed;
ctx.ui.busy=true;
await tick(14,.05);
assert.equal(test.elapsed,stamp);
ctx.ui.busy=false;
await press('enter');
await end(false);
begin(0);
await until(()=>!!session(g)?.check);
const manual=session(g)!.check!;
for(let i=0;i<4;i++){
  const direction=manual.guide().axis;
  ctx.input.axis=()=>direction;
  await until(()=>manual.balanced,70);
  ctx.input.axis=()=>0;
  await tick(7,.05);
  await press('use');
  assert.equal(manual.index,i+1);
}
await until(()=>!!session(g)?.show);
const pilot=session(g)!.show!;
await until(()=>pilot.open);
await press(controls[pilot.next!.pad]);
await until(()=>!!pilot.last);
assert.equal(pilot.last?.status,'hit');
const now=pilot.time;
ctx.ui.paused=true;
await tick(14,.05);
assert.equal(pilot.time,now);
ctx.ui.paused=false;
await press('enter');
await end(false);
assert.equal(g.acts.best[id],undefined);
begin(0,true);
await until(()=>!!session(g)?.show);
session(g)!.band.crew.bass.a.ragdoll=true;
await end(false);
assert.equal(g.acts.best[id],undefined);
const respect=g.respect;
for(let i=0;i<2;i++){
  begin(0,true);
  await until(()=>!!session(g)?.show);
  const run=session(g)!.show!;
  await end(true);
  assert.ok(run.cues.every(c=>c.status==='hit'));
  assert.equal(run.percent,100);
  assert.equal(activity.done(g),3);
  assert.equal(g.acts.best[id],100);
  assert.equal(g.respect,respect+1);
}
assert.deepEqual(g.errors,[]);assert.deepEqual(errors,[]);
console.log('Rock passed · El Suche clearance, adult cast, audio, four faders, 13 cues, show, audience, decline, pause, interrupt, replay');

// The dedication has no matching recording in this edition.
assert.equal(recorded('sol',THANKS.es),'rock_gracias');
assert.equal(recorded('sol',dedication.es),'');
