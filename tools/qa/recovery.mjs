// Reproducers for the interrupted build's frame rejection, story and fast travel bugs.
// QA_URL=http://127.0.0.1:5299 QA_OUT=/tmp/game node tools/qa/recovery.mjs glass|intro|travel|drive|saves
import { launch, sleep, OUT } from './lib.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const test = process.argv[2] ?? 'glass', report = { test, checks: [] };
const params = { q: process.env.QUALITY ?? 'low', fixed: 1, ...(test === 'saves' ? {} : test === 'intro' ? { new: 1 } : { skip: 1, tod: 13, at:'-60,-10',yaw:0 }) };
if (process.env.COMPAT) params.compat=1;
const session = await launch({ params, size: [1280,720], timeout: Number(process.env.QA_READY ?? 150) });
const { page, ev } = session;
const mark = (name, state) => { console.log(name, JSON.stringify(state)); report.checks.push({name, state}); };
const wait = (f, timeout = 30000) => page.waitForFunction(f, null, {timeout, polling:100});
const state = () => ev(() => {
  const g = window.__garua, c = g.ctx, P = c.player, R = window.__rec;
  return { mode: P?.mode, control: P?.control, pos: Array.from(P.pos), ground: c.world.groundY(P.pos[0],P.pos[2]),
    grounded: P.grounded, hp: P.ent.hp, mission: c.game?.mission?.id, scene: c.game?.cine?.active, phase:P.ride?.phase, veh:P.vehicle?.spec?.id,
    alpha: +getComputedStyle(document.querySelector('.fade')).opacity, paused:c.ui?.paused,
    lum:R?.lum, bad:R?.bad, heals:R?.heals, frame:c.gfx.frame, errors: [...(c.game?.errors ?? []), ...g.engine.errors].slice(-5) };
});
async function shot(name) {
  mark(name, await state());
  assert.ok(await session.shot(test + '-' + name + '.jpg', {hud:true}));
}
async function smash() {
  await wait(() => window.__garua.ctx.player.control);
  await sleep(1000);
  await ev(() => {
    const c = window.__garua.ctx, p = c.player.pos;
    window.qaCar = c.vehicles.spawn('taxi_puquio',[p[0],p[1]+.1,p[2]+4.6],Math.PI*.5,{mode:'sim'});
  });
  await wait(() => window.qaCar?.model?.mesh?.data?.panes?.length > 0);
  await sleep(1200);
  await shot('before');
  const before = await state();
  const info = await ev(() => {
    const c=window.__garua.ctx, v=window.qaCar;
    const stats = {panes:v.model.mesh.data.panes.length, pos:Array.from(v.pos), id:v.spec.id, lite:c.gfx.lite};
    v.smash('all',[0,.5,1]); return stats;
  });
  mark('smash',info);
  await sleep(650);
  const debris = await ev(() => {
    const c=window.__garua.ctx, d=c.destruct?.debris ?? c.gfx.features.find(x=>x.batches && x.lodOf);
    return {batches:d?.batches?.size??0, glass:[...(d?.batches??[])].filter(b=>b.parts.some(p=>p.cls==='glass')).length, stats:d?.stats?.()};
  });
  mark('debris',debris); await shot('shards');
  await sleep(2700);
  await shot('after');
  const after=await state();
  assert.ok(debris.glass > 0,'No glass debris drawn');
  assert.ok(after.frame>before.frame+4 && after.lum>2e-4 && after.bad===0 && !after.heals && after.alpha<.1, 'Frame lost or watchdog intervened');
}
async function intro() {
  await wait(() => window.__garua.ctx.game?.cine?.active && +getComputedStyle(document.querySelector('.fade')).opacity < .1);
  await shot('wide');
  await sleep(4600); await shot('close');
  // Hold like a player does: until the scene ends. The ring counts game time (at most .1 s a frame), so a slow machine needs longer than 1.6 s.
  const held = Date.now(); await page.keyboard.down('KeyE');
  try { await wait(() => !window.__garua.ctx.game.cine.active, 20000); } finally { await page.keyboard.up('KeyE'); }
  mark('held', { ms: Date.now() - held });
  await wait(() => window.__garua.ctx.player.control && !window.__garua.ctx.game.cine.active);
  // The black picture opens once the streets in view stand there (src/game/sight.ts), not after a fixed time.
  await wait(() => +getComputedStyle(document.querySelector('.fade')).opacity < .1, 15000);
  await sleep(300); await shot('skip');
  const s = await state(); assert.ok(s.alpha<.1 && s.lum > .0002 && !s.heals,'Camera remained black after skip');
}
async function travel() {
  await wait(() => window.__garua.ctx.player.control && window.__garua.ctx.ui.carto.ready);
  const map = async (at) => {
    if (at) await ev(p=>{ void window.__garua.ctx.ui.map.open({focus:p}); },at);
    else await page.keyboard.press('KeyM');
    await wait(()=>window.__garua.ctx.ui.map.solid);
    await sleep(420);
  };
  const xy = () => ev(() => Array.from(window.__garua.ctx.player.pos));
  const end = async (p, threshold = 50) => {
    await wait(()=>{const c = window.__garua.ctx; return !c.ui.map.isOpen || (!c.game.travel.busy && !!c.ui.map.no);},36000);
    const fail = await ev(()=>window.__garua.ctx.ui.map.no);
    assert.ok(!fail,JSON.stringify(fail));
    await wait(()=>{const c = window.__garua.ctx;return !c.ui.paused && !c.gfx.hold && !c.game.travel.busy;});
    await sleep(1450);
    const s = await state();
    assert.ok(Math.hypot(s.pos[0]-p[0],s.pos[2]-p[1]) < threshold,'Wrong position '+JSON.stringify({p,s}));
    if (s.mode==='foot') assert.ok(s.grounded && Math.abs(s.pos[1]-s.ground)<2, 'Unsupported ground '+JSON.stringify(s));
    assert.ok(s.hp > 0 && s.alpha<.1 && s.lum>.0002 && !s.heals && !s.bad && !s.paused,'Lost view after travel '+JSON.stringify(s));
    assert.deepEqual(s.errors,[]);
  };
  const click = async (p,label,dist) => {
    await map(p);
    await page.mouse.click(640,360);
    const marker = await ev(()=>{const M = window.__garua.ctx.ui.map; return {going:M.going, pick:M.pick, x:M.sel?.x, z:M.sel?.z, no:M.no};});
    mark('click-'+label,marker);
    if (!marker.going) assert.equal(await ev(()=>window.__garua.ctx.ui.map.isOpen),false, 'No trip on click');
    await end(p,dist);
    await shot(label);
  };
  const from = await xy();
  if (test==='travel') {
    await map();
    await page.screenshot({path:path.join(OUT,'travel-map.jpg'),quality:90,type:'jpeg'});
    await page.mouse.move(610,340); await page.mouse.down(); await page.mouse.move(770,470,{steps:8}); await page.mouse.up();
    assert.equal(await ev(()=>window.__garua.ctx.game.travel.busy),false,'Drag triggered travel');
    await page.keyboard.down('Shift'); await page.mouse.click(670,380); await page.keyboard.up('Shift'); await sleep(450);
    assert.ok(await ev(()=>{const m=window.__garua.ctx.ui.map;return !!m.sel && !m.going;}),'Shift click must only inspect');
    await page.mouse.click(660,390,{button:'right'});
    assert.ok(await ev(()=>window.__garua.ctx.ui.map.waypoint),'No waypoint on right click');
    await page.keyboard.press('KeyM');await sleep(360);
    await map([2200,-850]); await page.mouse.click(640,360);
    await wait(()=>window.__garua.ctx.game.travel.busy);
    await page.keyboard.press('Escape'); await sleep(490);
    assert.equal(await ev(()=>window.__garua.ctx.game.travel.busy),false,'Trip was not cancelled');
    const now = await xy();
    assert.ok(Math.hypot(from[0]-now[0],from[2]-now[2])<1,'Player moved during cancellation');
    mark('cancel', now);
    await click([-1230,256],'lighthouse');
    await click([-631,576],'intersection');
    await click([-2400,1600],'pacific');
    assert.equal((await state()).mode,'swim');
    await click([-161,-58],'shop');
    const invalid = await ev(async()=>{const t=window.__garua.ctx.game.travel; return [await t.to(NaN,1), await t.to(10000,900),t.busy];});
    assert.deepEqual(invalid,[false,false,false]);
  } else if (test==='drive') {
    await ev(async()=>{
      const c = window.__garua.ctx, P = c.player;
      const k = c.game.kerb(P.pos);
      const v = window.qaCar = c.vehicles.spawn('taxi_puquio',k.pos,k.yaw,{mode:'sim',locked:false});
      await P.ride.enter(v,0,{instant:true});
    });
    await wait(()=>{const p=window.__garua.ctx.player;return p.vehicle===window.qaCar && p.ride.phase==='drive';});
    await click([-631,576],'car',110);
    const ride = await ev(()=>{
      const c=window.__garua.ctx,P=c.player,v=window.qaCar;
      return {seated:P.vehicle===v && P.ride.seat===0, speed:v.speed, pos:[...v.pos], body:[...P.pos], angle:P.yaw, hp:v.hp, driver:v.driver===P.ent, door:v.seats[0]===P.ent};
    });
    mark('ride',ride);
    assert.ok(ride.seated && ride.hp>0 && ride.driver && ride.door);
    const [a,b,d]=ride.pos;
    assert.ok(Math.hypot(a-ride.body[0],b-ride.body[1],d-ride.body[2])<2);
    await page.keyboard.down('KeyW'); await sleep(1100); await page.keyboard.up('KeyW');
    const after=await xy();mark('accelerate',after);
    assert.ok(Math.hypot(after[0]-a,after[2]-d)>.4, 'Accelerator failed after travel');
    await page.keyboard.down('KeyS');await sleep(600);await page.keyboard.up('KeyS');
    await page.keyboard.press('KeyF');
    await wait(()=>window.__garua.ctx.player.mode==='foot',12000);
    await sleep(400);await shot('exit');
  }
}
// The browser here is an isolated Chromium context. Exercise the actual IDB
// database through reloads, including an older-format story ticket and quota loss.
async function saves() {
  const title = async () => {
    await wait(() => window.__garua?.ready && !!document.querySelector('.title.on .fly button.fi'), 110000);
    await sleep(1100);
    return page.locator('.title.on .fly button.fi');
  };
  const enter = async (resume = false) => {
    const choices = await title();
    const names = (await choices.locator('b').allInnerTexts()).map(s => s.trim());
    mark('title-buttons',names);
    const roam = choices.filter({ has: page.locator('b', { hasText: /^(free roam|modo libre)$/i }) });
    assert.equal(await roam.count(), 1, 'Missing Free roam entry in ' + names.join(' | '));
    if (resume) assert.ok(names.some(q=>/^(continue|continuar)$/i.test(q)), 'Missing Continue entry in ' + names.join(' | '));
    await roam.first().click();
    await wait(()=>window.__garua.ctx.game.started && window.__garua.ctx.player.control &&
      !window.__garua.ctx.game.isLoading && !window.__garua.ctx.game.hud.black,60000);
    await sleep(1050);
    await shot(resume?'resumed':'new-roam');
    const play = await ev(()=>{const c=window.__garua.ctx;return {slot:c.game.autoSlot,leads:c.player.leads.unlocked,
      story:c.game.mission?.id,canSave:c.game.canSave,health:c.player.ent.hp,opacity:+getComputedStyle(document.querySelector('.fade')).opacity};});
    mark('roam',play);
    assert.equal(play.slot,6); assert.equal(play.story,undefined); assert.equal(play.leads,true);
    assert.equal(play.health,100); assert.ok(play.canSave); assert.ok(play.opacity < .02);
  };
  await enter();
  const dest=await ev(async()=>{
    const c=window.__garua.ctx;
    if (!await c.game.travel.to(-631,576)) throw new Error('Could not travel before saving');
    return [...c.player.pos];
  });
  await wait(()=>window.__garua.ctx.game.canSave);
  assert.ok(Math.hypot(dest[0]+631,dest[2]-576)<60);
  mark('saved-position',dest);
  const saved = await ev(async()=>{
    const c=window.__garua.ctx, g=c.game, p=c.player;
    p.wardrobe.own('gala');
    await p.wardrobe.wear('gala');
    g.money=723;
    const first=g.writeSave();
    g.money=902;
    const second=g.writeSave(3);
    const ok=await Promise.all([first,second]);
    const db=await new Promise((res,rej)=>{const r=indexedDB.open('garua',1);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});
    // Seed a pre-roam story ticket, just as a returning player would have.
    await new Promise((res,rej)=>{
      const tx=db.transaction('saves','readwrite'), store=tx.objectStore('saves'), q=store.get(6);
      q.onsuccess=()=>{
        const row=q.result;
        row.slot=row.info.slot=0;
        row.info.title={es:'Historia',en:'Story'};
        row.info.when-=7200000;
        row.info.money=row.data.economy.cash=681;
        delete row.data.roaming; delete row.info.roaming;
        row.data.flags.duo=false;
        row.data.clothes.maca=['casual','verano'];
        row.data.player.leads.maca.outfit='casual';
        store.put(row);
      };
      tx.oncomplete=()=>res(); tx.onabort=()=>rej(tx.error);
    });
    db.close();
    return {ok,rows:(await g.saves()).sort((a,b)=>a.slot-b.slot).map(x=>[x.slot,x.money,x.auto,!!x.roaming])};
  });
  mark('persisted', saved);
  assert.deepEqual(saved,{ok:[true,true],rows:[[0,681,true,false],[3,902,false,true],[6,723,true,true]]});
  await page.reload({waitUntil:'commit',timeout:60000});
  await enter(true);
  const {pos} = await state();
  assert.ok(Math.hypot(...pos.map((v,i)=>v-dest[i])) < 1, 'Roam did not restore position');
  const restored = await ev(async()=>{
    const c=window.__garua.ctx, g=c.game, p=c.player;
    const start=[g.money,p.outfit];
    const manual=await g.load(3) && [g.money,p.outfit,g.autoSlot];
    const story=await g.load(0) && [g.money,p.outfit,g.autoSlot,p.wardrobe.owned.maca.has('gala')];
    return {start,manual,story};
  });
  mark('loaded',restored);
  assert.deepEqual(restored,{start:[723,'gala'],manual:[902,'gala',6],story:[681,'casual',0,false]});
  await shot('back-to-story');
  const fallback=await ev(async()=>{
    const g=window.__garua.ctx.game;
    const put=IDBObjectStore.prototype.put;
    try {
      IDBObjectStore.prototype.put=function(){throw new DOMException('Quota test','QuotaExceededError');};
      g.money=991;
      const ok=await g.writeSave(3);
      const temp=(await g.saves()).find(s=>s.slot===3);
      g.money=1; await g.load(3);
      return {ok,label:temp?.temporary,cash:g.money,slot:g.autoSlot};
    } finally {IDBObjectStore.prototype.put=put;}
  });
  mark('quota',fallback);
  assert.deepEqual(fallback,{ok:false,label:true,cash:991,slot:0});
  const result=await ev(async()=>{
    const g=window.__garua.ctx.game;
    const saved=await g.writeSave(3);
    const slot=(await g.saves()).find(s=>s.slot===3);
    await g.deleteSave(3);
    return {saved,temporary:!!slot?.temporary,rows:(await g.saves()).map(x=>[x.slot,x.money]).sort()};
  });
  mark('recovered', result);
  assert.deepEqual(result,{saved:true,temporary:false,rows:[[0,681],[6,723]]});
}
try {
  mark('startup',{seconds:session.readyS, MB:session.net().MB});
  assert.equal(session.fatal,null);
  if(test==='glass') await smash();
  else if(test==='intro') await intro();
  else if(test==='saves') await saves();
  else if(test==='travel'||test==='drive') await travel();
  else throw new Error('Unknown test '+test);
  assert.deepEqual((await state()).errors,[]);
  assert.deepEqual([...session.errors.keys()],[]);
  report.passed = true;
} finally {
  report.errors = [...session.errors].slice(0,15); console.log('browser errors',report.errors);
  fs.writeFileSync(path.join(OUT,test+'.json'), JSON.stringify(report,null,2)); await session.close();
}
