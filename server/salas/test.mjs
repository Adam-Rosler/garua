/** Loopback Worker integration. Node 24+. SMOKE=1 skips race finishes. */
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { build } from 'esbuild';
const {outputFiles}=await build({entryPoints:[fileURLToPath(new URL('../../src/online/protocol.ts',import.meta.url))],write:false,bundle:true,format:'esm'});
const {circuits,validCode}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const base='ws://127.0.0.1:8791';
const origin='http://127.0.0.1:5386';
const open=[];
async function connect(code, fail){
 const ws=new WebSocket(base+'/v1/sala?room='+code,{headers:{origin}});
 open.push(ws);
 let log=[],queued,finish;
 const push=p=>{log.push(p);if(queued)queued();};
 ws.addEventListener('message',e=>push(JSON.parse(e.data)));
 ws.addEventListener('close',e=>push(['closed',e.code,e.reason]));
 ws.addEventListener('error',e=>push(['error',e.message]));
 const next=(op,check=()=>true,ms=8000)=>new Promise((resolve,reject)=>{
  const t=setTimeout(()=>{queued=null;reject(new Error('waiting for '+op+'; saw '+JSON.stringify(log.slice(-5))));},ms);
  queued=()=>{const idx=log.findIndex(j=>j[0]===op&&check(j));if(idx<0)return;
   clearTimeout(t);queued=null;resolve(log.splice(idx,1)[0]);};
  queued();
 });
 if(fail){assert.equal((await next('closed'))[2],fail);return;}
 const hello=await next('hello');
 assert(validCode(hello[2]));
 assert.equal(hello[3],code==='plaza');
 const say=(...msg)=>ws.send(JSON.stringify(msg));
 const pose=([x,z])=>say('p',[x*10,800,z*10,245,2,1,220,0]);
 return {id:hello[1],code:hello[2],say,pose,next,ws,log};
}
try{
 const http=base.replace(/^ws/,'http');
 assert.equal(await (await fetch(http+'/health')).text(),'garua-salas v1');
 {
  assert.equal((await fetch(http+'/v1/sala?room=plaza',{headers:{Origin:'https://other.example'}})).status,403);
  assert.equal((await fetch(http+'/v1/sala?room=plaza',{headers:{Origin:origin}})).status,426);
 }
 const a=await connect('new');
 a.pose([0,5]);a.say('pin');
 const b=await connect(a.code);
 assert.equal(b.id,2);assert.equal((await b.next('pin'))[3],50);
 assert.equal((await b.next('p'))[1],1);
 await a.next('roll',p=>p[2].length===2);
 b.say('say',1);assert.deepEqual(await a.next('say'),['say',2,1]);
 b.pose([80,120]);await a.next('p');b.say('gone');await a.next('gone');
 {
  const c=await connect('plaza'),d=await connect('plaza');
  assert.equal(c.code,d.code);assert.notEqual(c.code,a.code);
  c.say('p',[9,1]);assert.equal((await c.next('closed'))[1],4002);
  await d.next('roll',p=>p[1]===2);
  const full=[];
  for(let j=0;j<6;j++)full.push(await connect(a.code));
  await connect(a.code,'full');
  for(const v of full)v.ws.close();
  await a.next('roll',p=>p[2].length===2);
 }
 console.log('PASS lobby, existing pose, pin, callsign, quick chat and hide');
 async function run(i){
  const points=circuits[i].points;
  await delay(150);
  a.pose(points[0]);b.pose(points[0]);
  a.say('offer',i);await b.next('lap',p=>p[1]===i&&!p[3]);
  b.say('accept');await a.next('lap',p=>p[1]===i&&p[4].length===2);
  a.say('go');
  const s=await b.next('lap',p=>p[1]===i&&p[3]>0);
  assert(s[3]<=3300 && s[3]>2000);
  if(process.env.SMOKE){
    b.say('drop');await a.next('lap',p=>p[1]===null);
    return;
  }
  await delay(s[3]);
  for(let j=1;j<points.length;j++){
   const distance=Math.hypot(points[j][0]-points[j-1][0],points[j][1]-points[j-1][1]);
   await delay(Math.max(410,(distance-44)*1000/78)+110);
   if(i===2){
    const p=j%2?a:b;
    p.pose(points[j]);
    const q=await a.next('lap',t=>t[1]===2&&t[4].every(m=>m[1]===j+1));
    assert(q[6]===p.id);
   }else{
    a.pose(points[j]);b.pose(points[j]);await a.next('lap',t=>t[1]===i&&t[4].every(m=>m[1]===j+1));
   }
  }
  const end=await b.next('lap',p=>p[1]===i&&p[5]);
  assert(end[4].every(l=>l[2]>0));
  console.log('PASS',circuits[i].title[0],end[4].map(l=>l[2]).join(' / '));
 }
 for(let k=0;k<circuits.length;k++)await run(k);
 a.ws.close();await b.next('roll',p=>p[1]===2&&p[2].length===1);
 await b.next('pin',p=>p.length===1);
 b.ws.close();await b.next('closed');await delay(350);
 await connect(a.code,'missing');
 console.log('PASS race offers, handover, pin withdrawal and room expiry');
}finally{for(const w of open)w.close();}

