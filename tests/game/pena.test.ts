// node tests/game/run.mjs pena.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mock } from './mock';
import { service } from '../../src/game/live/pena';
import { arrange } from '../../src/game/live/pena/music';
import { BAR, COUNT, drums, LOOP, Round, SET, wrap, type Part } from '../../src/game/live/pena/score';
import { SR } from '../../src/audio/core';

{ // the count-in at 30 frames a second ends a hair below zero: still the first bar, not the one after the last
  let t=-COUNT;for(let i=0;i<90;i++)t+=1/30;
  assert.ok(t<0&&t>-1e-9);assert.ok(wrap(t)<LOOP);assert.equal(Math.floor(wrap(t)/BAR),0);
}
for(const part of ['palmas','cajon'] as const) {
  const perfect=new Round(part);
  assert.equal(perfect.time,-COUNT);
  assert.ok(perfect.notes.length>20);
  for(const n of perfect.notes) {
    assert.ok(n.at<SET && drums.some(d=>d.at===n.at && (d.voice===n.voice || n.voice==='clap'&&d.voice==='edge')));
    perfect.advance(n.at);
    assert.equal(perfect.play(n.voice)?.grade,'perfect');
  }
  perfect.advance(SET);
  assert.equal(perfect.next,undefined);
  assert.ok(perfect.over);
  assert.equal(perfect.percent,100);
  assert.equal(perfect.longest,perfect.notes.length);
  const delayed=new Round(part);
  delayed.advance(SET+3);
  assert.equal(delayed.next,undefined);
  assert.ok(delayed.over);
  assert.equal(delayed.percent,0);
  assert.ok(delayed.notes.every(n=>n.grade==='miss'));
}
assert.equal(wrap(-COUNT),LOOP-2*BAR);
const play=new Round('cajon');
play.advance(-.5);
play.play('bass');
assert.equal(play.feedback,undefined);
play.advance(-.11);
assert.equal(play.play('bass')?.grade,'early');
play.play('bass');
assert.equal(play.extras,1);
assert.equal(play.streak,0);
play.advance(.61);
assert.equal(play.play('edge')?.grade,'late');
play.advance(1);
assert.equal(play.play('bass')?.grade,'wrong');
play.advance(3.39);
assert.ok(play.notes.slice(0,7).every(n=>n.grade));
const spam=new Round('palmas');
for(let i=0;i<SET*30;i++) { spam.advance(i/30); spam.play('clap'); }
assert.equal(spam.percent,0);
const pair=new Round('cajon');
const second=pair.notes.findIndex((n,i,all)=>i>0&&n.at-all[i-1].at===.25);
const next=pair.notes[second];
pair.advance(next.at-.108);
assert.equal(pair.play(next.voice),next);
assert.equal(pair.notes[second-1].grade,undefined);
pair.advance(next.at+.08);
assert.equal(pair.notes[second-1].grade,'miss');
assert.equal(pair.next,pair.notes[second+1]);

// Exercise the real synthesized PCM. The sound banks have to be finite,
// audible, distinct, and correctly sized for the gapless score period.
const bank=new Map<string,Float32Array>();
for(const _ of arrange((id,x,loop)=>{
  assert.equal(loop,id==='guitarra'||id==='cajon');
  if(loop) assert.equal(x.length,SR*LOOP);
  let energy=0,peak=0;
  for(const v of x) { energy+=v*v; peak=Math.max(peak,Math.abs(v)); }
  assert.ok(peak<1 && energy/x.length>.0005,id+' must be in range');
  bank.set(id,x);
})) {}
assert.equal(bank.size,5);
assert.notDeepEqual(bank.get('edge')!.slice(0,128),bank.get('clap')!.slice(0,128));

const M=await mock({quiet:true}),{ctx,g}=M;
g.begin();
for(const d of g.story.defs) g.story.state[d.id]='passed';
g.flags.duo=true;
g.testing=true;
g.money=45;
ctx.ui={fade:async()=>{},hud(){}};
ctx.env.paused=true;
const manifest=JSON.parse(readFileSync(process.env.GARUA_ROOT+'/public/chars/manifest.json','utf8'));
const adults=new Set(manifest.avatars.filter((a:{years:number})=>a.years>=18).map((a:{name:string})=>a.name));
const activity=g.acts.def('pena');
assert.ok(activity,'the activity belongs in the barrio catalog');
const spots=g.acts.places(activity), ref=service(g);
assert.equal(spots.length,3);
assert.equal(new Set(spots.map(p=>p.id)).size,3);
const ped=ctx.nav.ped;
for(const p of spots){
  // A public walk passes close by. The show itself stands beside it, not on
  // it. tests/world/pena.test.mjs checks the ground, plants and walls under
  // and between all the figures.
  const edge=ped.nearest(p.pos[0],p.pos[2],5,(e:number)=>['path','plaza','promenade'].includes(ped.types[ped.type[e]]));
  assert.ok(edge,p.id+' no public walk nearby');
}
const here=()=>[...g.cast.bodies].filter(b=>b.id.startsWith('pena_'));
const until=async(condition:()=>boolean,limit=630)=>{
  for(let n=0;n<limit&&!condition();n++) await M.tick(1,.05);
  assert.ok(condition(),'timed out at '+JSON.stringify([g.bot.want()?.label,g.acts.active?.id,g.errors,M.errors]));
};
const press=async(action:string)=>{
  const old=ctx.input.pressed;
  ctx.input.pressed=(k:string)=>k===action;
  await M.tick(1,.05);
  ctx.input.pressed=old;
};
let done:boolean|undefined;
function begin(choice:number,bot=false) {
  done=undefined;
  if(bot) g.bot.start({speed:60,answer:()=>choice});
  else g.hud.answer=()=>choice;
  void g.acts.start('pena',spots[0]).then(ok=>done=ok);
}
async function end(expected:boolean) {
  await until(()=>done!==undefined);
  g.bot.stop();
  g.hud.answer=undefined;
  assert.equal(done,expected);
  assert.equal(g.cine.active,false);
  assert.equal(g.acts.active,null);
  assert.ok(!ctx.player.ent.ikL&&!ctx.player.ent.ikR&&!ctx.player.ent.sitting&&!ctx.player.ent.ikFootR);
}
ctx.env.setTime(12);
await g.teleport(spots[0].pos,spots[0].yaw);
await M.tick(22,.05);
assert.equal(here().length,0);
assert.equal(await g.acts.start('pena',spots[0]),false);
// Visiting from the playbill advances to opening time and brings the
// player from another block. The on-street prompt above cannot do this.
await g.teleport([spots[0].pos[0]+74,spots[0].pos[1],spots[0].pos[2]],0);
g.hud.answer=()=>0;
void g.acts.visit('pena').then(ok=>done=ok);
await until(()=>ref.stage?.round?.part==='palmas');
assert.ok(g.clock.within(15,15.25));
assert.equal(ref.stage?.spot.id,spots[0].id);
g.acts.stop();
await end(false);
assert.equal(g.money,45);
assert.equal(g.acts.best.pena,undefined);
ctx.env.setTime(16.5);
for(const at of [...spots].reverse()) {
  await g.teleport(at.pos,at.yaw);
  await M.tick(30,.05);
  assert.equal(ref.stage?.spot.id,at.id);
  const cast=here();
  assert.ok(cast.length>=4&&cast.length<=8);
  assert.ok(cast.every(b=>b.a.age==='adult'&&adults.has(b.a.model)));
  assert.equal(cast.filter(b=>b.id==='pena_guitarra').length,1);
  assert.ok(ref.stage!.cajonero.a.ikL&&ref.stage!.guitarista.a.ikR);
  assert.ok([...ctx.ents.interactions].some((i:any)=>i.label===activity.label&&i.enabled()));
  assert.ok(!g.acts.blocked(activity));
}
ctx.ui.paused=true;
assert.ok(!g.acts.blocked(activity),'the playbill must allow travel while the menu is open');
ctx.ui.paused=false;
await M.tick(195,.05);
assert.equal(ref.stage!.crowd.length,4);
ctx.settings.q.pedMax=130;
await M.tick(211,.05);
assert.equal(ref.stage!.crowd.length,6);
assert.ok(here().every(b=>adults.has(b.a.model)));
ctx.settings.q.pedMax=30;
await M.tick(3,.05);
assert.equal(ref.stage!.crowd.length,2);
ctx.settings.q.pedMax=90;
g.holds.add('another scene');
await M.tick(3,.05);
assert.equal(here().length,0);
g.holds.delete('another scene');
await M.tick(14,.05);
assert.ok(ref.stage);
ctx.police.level=1;
await M.tick(3,.05);
assert.equal(here().length,0);
ctx.police.level=0;
await M.tick(14,.05);
assert.ok(ref.stage);

begin(3);
await end(false);
assert.equal(g.money,45);
begin(2);
await M.tick(8,.05);
g.acts.stop();
await end(false);
assert.equal(g.money,45);
g.money=1;
begin(2);
await end(false);
assert.equal(g.money,1);
g.money=45;
begin(2,true);
await end(true);
assert.equal(g.money,43);
assert.equal(activity.done(g),0);
begin(1);
await until(()=>ref.stage?.round?.part==='cajon');
assert.ok(ctx.player.ent.sitting);
const stamp=ref.stage!.music.time;
ctx.ui.busy=true;
await M.tick(20,.05);
assert.equal(ref.stage!.music.time,stamp);
ctx.ui.busy=false;
await press('enter');
await end(false);
assert.equal(g.acts.best.pena,undefined);
begin(0);
await end(true);
assert.equal(g.acts.best.pena,0);
assert.equal(activity.done(g),0);
const before=g.respect;
for(const [n,p] of (['palmas','cajon','palmas'] as Part[]).entries()) {
  begin(n%2,true);
  await until(()=>ref.stage?.round?.part===p);
  const round=ref.stage!.round!;
  await end(true);
  assert.equal(round.percent,100);
  assert.equal(g.acts.best['pena_'+p],100);
  assert.equal(activity.done(g),3);
  assert.equal(g.respect,before+1);
  assert.equal(g.money,43);
}
assert.ok(activity.best!(g)?.es.includes('Palmas 100% · Cajón 100%'));
// A real input edge can switch parts in-place without returning to the
// street. No extra score, money or partial medal on cancel.
begin(0);
await until(()=>ref.stage?.round?.part==='palmas');
await until(()=>!ref.stage?.round);
await M.tick(10,.05);
await press('jump');
await until(()=>ref.stage?.round?.part==='cajon',40);
g.acts.stop();
await end(false);
assert.equal(g.acts.best.pena,100);
assert.equal(g.money,43);
begin(1);
await until(()=>ref.stage?.round?.part==='cajon');
ref.stage!.cajonero.a.ragdoll=true;
await end(false);
assert.equal(here().length,0);
assert.ok(activity.off!(g));
g.live.reset();
await M.tick(20,.05);
assert.ok(ref.stage);
ctx.env.setTime(21.5);
await M.tick(20,.05);
assert.equal(here().length,0);
ctx.env.setTime(15);
await M.tick(20,.05);
assert.ok(ref.stage);
await g.teleport([spots[0].pos[0]+180,spots[0].pos[1],spots[0].pos[2]],0);
await M.tick(12,.05);
assert.equal(here().length,0);
assert.deepEqual(M.errors,[]);
assert.deepEqual(g.errors,[]);
console.log('Peña passed · score, PCM, sites, hours, crowd, both parts, tip, bot, interruption and replay');
