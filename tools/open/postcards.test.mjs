import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';
const {outputFiles}=await build({
  entryPoints:['src/taller/card.ts'],platform:'node',format:'esm',bundle:true,write:false,
});
const {parseDraft,trialFromTab,readCards,trialKey,limits}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const example=readFileSync('src/taller/kennedy.json','utf8');
const good=JSON.parse(example)[0];
const read=x=>parseDraft(JSON.stringify([x]));
test('The bilingual story round-trips, including accents and both endings',()=>{
  assert.deepEqual(parseDraft(example),good);
  assert.deepEqual(readCards([]),[]);
  for(const count of [2,3,4]){
    const card=read({...good,options:Array.from({length:count},(_,i)=>good.options[i%2])});
    assert.equal(card.options.length,count);
  }
});
test('A test draft contains one story with real destinations, short plain text and plain data only',()=>{
  for(const patch of [
    {start:'constructor'},{start:'__proto__'},{options:[]},{options:[good.options[0],null]},
    {options:Array(5).fill(good.options[0])},{title:{es:'<b>Hola</b>',en:'Hello'}},
    {title:{es:'Esta es\u202e injusta',en:'No'}},{title:{es:'Hola'}},
    {description:{es:'Hi',en:'A'.repeat(limits.description+1)}},{id:'../foo'},{id:'Tool'},
    {id:'a'.repeat(37)}, {start:4}, {question:{es:4,en:[]}},
  ])assert.throws(()=>read({...good,...patch}));
  assert.throws(()=>readCards([good,good]));
  for(const raw of ['[]','{}',example.repeat(45),JSON.stringify([good,{...good,id:'cat'}])])assert.throws(()=>parseDraft(raw));
  assert.deepEqual(read({...good,url:'https://example.org/',balance:300,options:good.options.map(o=>({...o,script:'skip'}))}),good);
});
test('Only an explicit rehearsal can read the tab-local copy and it cannot replace a real activity',()=>{
  global.window={location:{search:'?skip'},sessionStorage:{getItem:key=>{assert.equal(key,trialKey);return example;}}};
  try{
    assert.equal(trialFromTab(),undefined);
    window.location.search='?postal=test';
    assert.deepEqual(trialFromTab(),{...good,id:'taller'});
    for(const value of [null,'[{}]','{"id":"h"}','no']){
      window.sessionStorage.getItem=()=>value;
      assert.equal(trialFromTab(),undefined);
    }
    window.sessionStorage.getItem=()=>{throw Error('Tab storage is disabled');};
    assert.equal(trialFromTab(),undefined);
  }finally{delete global.window;}
});
test('Rehearsal save writes, loads and deletes never reach IndexedDB',async()=>{
  const {outputFiles}=await build({entryPoints:['src/game/save.ts'],platform:'node',format:'esm',bundle:true,write:false});
  const {Store,SAVE_VERSION}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
  let opens=0;
  global.indexedDB={open(){opens++;throw Error('Real user data opened during a rehearsal');}};
  try{
    Store.rehearsal();
    assert.deepEqual(await Store.list(),[]);
    assert.equal(await Store.write(0,{slot:0,when:1},{v:SAVE_VERSION}),false);
    assert.equal((await Store.list())[0].temporary,true);
    assert.equal((await Store.read(0)).v,SAVE_VERSION);
    await Store.remove(0);
    assert.deepEqual(await Store.list(),[]);
    assert.equal(opens,0);
  }finally{delete global.indexedDB;}
});


test('Tiny Lima links are public landmark slugs, never user input or save data', async()=>{
  const {outputFiles}=await build({
    entryPoints:['src/taller/lima.ts'],platform:'node',format:'esm',bundle:true,write:false,
  });
  const {fromLandmark,tinyLima}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
  const slugs=['parque-john-f-kennedy','faro-de-la-marina','huaca-pucllana','iglesia-matriz-virgen-milagrosa'];
  for(const slug of slugs){
    const card=fromLandmark(slug);
    assert.equal(tinyLima(card.start),'https://tinylima.com/#'+slug);
    assert.equal(card.options.length,3);
    const all=[card.start,...card.options.map(o=>o.place)].map(p=>new URL(tinyLima(p)).hash.slice(1));
    assert.deepEqual(all.sort(),[...slugs].sort());
    const c=read(card);
    assert.deepEqual(c,card);
    card.options[0].ending.es='Prueba';
    assert.deepEqual(fromLandmark(slug),c);
  }
  for(const s of [null,'','__proto__','constructor','?tag=1','huaca-pucllana&v=1','https://example.org/']){
    assert.equal(fromLandmark(s),null);assert.equal(tinyLima(s),null);
  }
});

