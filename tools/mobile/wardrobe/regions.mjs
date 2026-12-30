// The two public adult leads share one optional R8 area map. No colour data,
// source textures, original animation or model files go in this sidecar.
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {source,write} from '../models/source.mjs';
const catalogue=source('chars/manifest.json');
const averages={};
for(const name of ['maca','teo']){
  const actor=catalogue.avatars.find(a=>a.name===name);
  assert(actor.years>=21);
  const materials=source(actor.files.model).meta.materials;
  for(const part of ['head','body','hair'])assert.ok(materials.find(m=>m.set==='tex/chars/'+name+'_'+part+'.gtex'));
  const a=actor.regionAvg;
  averages[name]=[a.upper,a.lower,a.shoes,a.hairCards].map(([r,g,b])=>+(.2126*r+.7152*g+.0722*b).toFixed(6));
}
const data=execFileSync(process.env.PYTHON||'python3',['-B',fileURLToPath(new URL('regions.py',import.meta.url))],{maxBuffer:1048576});
assert.equal(data.length,768*1024);
write('wardrobe.gbin',{width:768,height:1024,averages},{ids:new Uint8Array(data)});
