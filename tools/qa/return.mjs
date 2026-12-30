// A Spanish first visit, menu navigation, cached return and keyboard-only start.
import { launch, sleep } from './lib.mjs';
import assert from 'node:assert/strict';

const timeout = Number(process.env.QA_READY || 420) * 1000;
const mode = process.argv[2] ?? 'normal';
assert(['normal','corrupt','blocked','quota'].includes(mode));
const session = await launch({locale:'es-PE',size:[1366,768],timeout:timeout/1000,
  beforeNavigate: async page => {
    await page.addInitScript(mode => {
      performance.setResourceTimingBufferSize(16000);
      if (mode === 'blocked') CacheStorage.prototype.open = async () => { throw new DOMException('Blocked','SecurityError'); };
      if (mode === 'quota') Cache.prototype.put = async () => { throw new DOMException('Full','QuotaExceededError'); };
    },mode);
  },
});
const {page,ev} = session;
const buttons = page.locator('.title.on .fly button.fi');
const labels=['Pasear por Lima','Empezar la historia','Jugar con otros','Crear personaje','Rutas del Perú','Ajustes','Créditos'];
const entry=re=>buttons.filter({has:page.locator('b',{hasText:re})}).first();
const focusByKey=async re=>{
  const count=await buttons.count();
  assert(count>0,'No title menu entries');
  const focused=page.locator('.title.on .fly button.fi.foc b');
  await focused.waitFor({timeout:10000});
  for(let i=0;i<=count;i++){
    const label=(await focused.innerText()).trim();
    if(re.test(label))return label;
    await page.keyboard.press('ArrowDown');
    await sleep(60);
  }
  assert.fail(`Could not reach ${re} via ArrowDown; saw ${(await buttons.locator('b').allInnerTexts()).join(' | ')}`);
};
let firstCount=0;
const title = async expected => {
  await buttons.first().waitFor({timeout});
  await sleep(1350);
  const rows=(await buttons.locator('b').allInnerTexts()).map(s=>s.trim());
  for(const name of labels)assert(rows.includes(name),name+' missing from '+rows.join(' | '));
  assert(rows.every(Boolean),'Blank title menu label in '+rows.join(' | '));
  // The menu opens before the city is read; count only once the whole start is done.
  await page.waitForFunction(()=>window.__garua?.ready,null,{timeout});
  await sleep(1500);
  const sizes = await ev(()=>performance.getEntriesByType('resource')
    .filter(r=>r.name.includes('/data/city/city-') && r.name.includes('.gbin'))
    .map(r=>r.transferSize));
  if(expected===undefined){firstCount=sizes.length;assert(firstCount>=5,'Not enough parts for the corruption checks');}
  else assert.equal(sizes.length,expected,`Expected ${expected} city downloads in ${mode} mode`);
  return sizes.reduce((s,n)=>s+n,0);
};
try {
  const cold = await title();
  assert(cold > 1e7);
  await entry(/^(Ajustes|Settings)$/i).click();
  await page.locator('.set.on .sbody').waitFor({timeout:10000});
  await sleep(600);
  assert((await page.locator('.set.on .sbody').innerText()).length > 50);
  await session.shot('ajustes.jpg',{hud:true});
  await page.keyboard.press('Escape');
  await buttons.first().waitFor();
  await entry(/^(Créditos|Credits)$/i).click();
  await page.waitForFunction(()=>document.querySelector('.creds.on .roll')?.textContent.includes('OpenStreetMap'), null, {timeout:30000});
  await sleep(500);
  await page.keyboard.press('Escape');
  await buttons.first().waitFor();
  console.log('PASS Spanish menu, settings and credits');
  if (mode === 'normal' || mode === 'corrupt') {
    const keys = await ev(async mode => {
      const store = await caches.open('garua-city-v1');
      const keys = await store.keys();
      if (mode === 'corrupt') {
        const at = i => keys.find(k=>k.url.endsWith('city-'+i+'.gbin'));
        await store.put(at(4),new Response(Uint8Array.from([31,139,2,55])));
        // Even swapping two equally-sized uncompressed slices must fail validation.
        await store.put(at(2),await store.match(at(3)));
      }
      return keys.map(k=>new URL(k.url).pathname).sort();
    },mode);
    assert.deepEqual(keys,Array.from({length:firstCount},(_,i)=>`/data/city/city-${i}.gbin`).sort());
  }
  const t = Date.now();
  await page.reload({waitUntil:'commit',timeout:60000});
  const warm = await title(mode==='normal'?0:mode==='corrupt'?2:firstCount);
  console.log('Return visit', (Date.now()-t)/1000, 's. Transferred city bytes',cold,'then',warm);
  if (mode === 'normal') assert.equal(warm,0,'city was not cached');
  await focusByKey(/^(Pasear por Lima|Stroll through Lima)$/i);
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=>{
    const c=window.__garua?.ctx; if(!c?.game||!c.player||!c.game.hud) return false; // the menu now opens before the game exists
    return c.game.started && c.game.roaming && !c.player.dead && c.player.control && !c.game.hud.black;
  },null,{timeout:120000});
  await sleep(1800);
  await session.shot('modo-libre.jpg',{hud:true});
  assert.deepEqual(await ev(()=>window.__garua.engine.errors),[]);
  assert.deepEqual([...session.errors],[]);
  console.log('PASS returning player, keyboard start, Modo libre, city cache',mode);
} finally {await session.close()}
