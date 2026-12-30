import { unzipAsset } from '../../tools/common/unzip-asset.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

import {join,resolve} from 'node:path';
import {build} from 'esbuild';
import {inside,level,support} from '../../tools/mobile/world/prop-floors.mjs';

const {outputFiles:[js]}=await build({stdin:{resolveDir:resolve(import.meta.dirname,'../..'),contents:`
  export {parseGBin} from './src/core/gbin';
  export {Furniture,propLayout} from './src/mobile/world/props';
  export {StreetFloor} from './src/mobile/world/ground';
  export {Floors,floorIndex} from './src/world/stream/floor';`},
  bundle:true,format:'esm',platform:'node',write:false,define:{'import.meta.env':'{}'}});
const {parseGBin,Furniture,propLayout,StreetFloor,Floors,floorIndex}=await import('data:text/javascript;base64,'+Buffer.from(js.contents).toString('base64'));
const f=new Floors(),tri=new Uint32Array([0,1,2]);
function add(y,tag){
  f.add(floorIndex(new Float32Array([0,0,0,0,0,3,3,0,0]),tri,new Uint8Array(1)),[10,y,12],tag);
}
assert(Number.isNaN(support(f,11,13,-Infinity,2)));
add(3,'patch');add(8,'bridge');add(13,'roof');
assert.equal(support(f,11,13,3,3),3);
assert.equal(support(f,11,13,3,8),8);
assert.equal(support(f,11,13,-Infinity,3.1),3);
assert.equal(support(f,11,13,-Infinity,8.3),8);
assert.equal(support(f,11,13,-Infinity,1),3); // underestimate below several floors
assert.equal(support(f,11,13,2,2.93),3);
assert.equal(support(f,11,13,2,2.1),2);
assert.equal(support(f,0,0,0,0),0);
const ground=new StreetFloor(0,0,new Float32Array([0,1,0,0,1,2,2,1,0, 0,2,0,0,2,1,1,2,0]),
  new Uint16Array([0,1,2,3,4,5]),new Uint8Array(6),6);
assert.equal(ground.at(.5001,.5),2);
assert.equal(ground.at(.5001,.5,0),1);
assert.equal(level({meta:{nx:2,nz:2,x0:0,z0:0,step:2,scale:.5,offset:-1},arr:{h:[2,4,6,8]}},1,1,.25),1.75);
assert(inside(1,1,[[0,0],[0,3],[3,3],[3,0]]));
assert(!inside(4,1,[[0,0],[0,3],[3,3],[3,0]]));

const t='0_0',m=[0,0,0,0,0,.3,1],raw={types:['hedge','traffic_light_pole','sign_street_name','manhole_round'],
  p:[0,1,2,3].map(k=>[k,k,2,0,1]),names:{2:['Calle de prueba']}};
const bank={meta:{models:Object.fromEntries(raw.types.map(s=>[s,m]))}};
assert.equal(propLayout(bank,raw,t),raw);
bank.meta.placements={[t]:{floors:{0:null,1:0,3:7},add:[['hedge',4,3,0,1,0,10.1]]}};
const signs=[];
const obj=new Furniture(bank,raw,()=>2,{street:(...a)=>signs.push(a)},t);
assert.equal(obj.heads[0].head,'0_0/1');assert.deepEqual(signs[0].at(-1),raw.names[2]);
assert.deepEqual(obj.items.map(q=>q.y),[0,2,7.018,10.1]);
assert.equal(raw.p.length,4);
bank.meta.placements[t]={floors:{0:12},add:[]};
assert.equal(propLayout(bank,raw,t).p,raw.p);
assert.equal(new Furniture(bank,raw,()=>2,{street(){}},t).items[0].y,12);

if(process.argv[2]){
  const dir=process.argv[2];
  const b=unzipAsset(readFileSync(join(dir,'mobile/world/props.gbin')));
  const packed=parseGBin(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));
  const rows=[];
  for(const tile of Object.keys(packed.meta.placements)){
    const raw=JSON.parse(readFileSync(join(dir,'data/props',tile+'.json')));
    const data=propLayout(packed,raw,tile);
    for(const [i,p] of data.p.entries())rows.push({name:data.types[p[0]],x:p[1],z:p[2],y:data.heights[i],added:data.source?.[i]===-1});
  }
  const authored=rows.filter(r=>r.added&&r.x> -900&&r.x< -780&&r.z>500&&r.z<710);
  assert.equal(authored.filter(r=>r.name==='patio_set'&&Math.abs(r.y-70.45)<.1).length,8);
  assert.equal(authored.filter(r=>r.name==='hedge'&&r.y>67.9&&r.y<68.2).length,16);
  assert(!rows.some(r=>r.name==='sculpture_plinth'&&Math.hypot(r.x+841.2,r.z-623.4)<1));
  assert(rows.some(r=>r.name==='molle_costeno'&&Math.hypot(r.x+860.15,r.z-617.97)<.01&&r.y>69.2&&r.y<69.4));
}
console.log('PASS phone furniture · floors, bridge, roof, kerb, planted beds, tile order, signs and traffic IDs');
