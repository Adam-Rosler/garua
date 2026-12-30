// Sample just the two southbound story runs from the game's own coast
// controller and verified public road graph. No graph or city tiles change.
import assert from 'node:assert/strict';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {build} from 'esbuild';

const root=resolve(import.meta.dirname,'../../..');
const compiled=await build({
  stdin:{contents:'export {parseGBin,maybeGunzip} from "./src/core/gbin";export {RoadGraph} from "./src/ai/nav/graph";export {coast} from "./src/game/live/blindado/road";',resolveDir:root},
  platform:'node',target:'node20',bundle:true,write:false,format:'esm'
});
const {RoadGraph,coast,parseGBin,maybeGunzip}=await import('data:text/javascript;base64,'+Buffer.from(compiled.outputFiles[0].contents).toString('base64'));
const base=resolve(process.env.GARUA_PAGES_BASE??resolve(root,'public'));
if(!existsSync(resolve(base,'data/city/city-0.gbin'))){
  throw Error('Install the release packs first');
}
const file=readFileSync(resolve(base,'data/net/roads.gbin'));
const graph=new RoadGraph(parseGBin(await maybeGunzip(Uint8Array.from(file).buffer)));
const C=coast({ctx:{nav:{graph}}});
const along=(x,z)=>C.find([x,0,z]).s;
const go=along(-1390,270),stop=along(-803,860),end=along(30,1725);
const track=(start,end)=>{
  const path=[],n=Math.ceil((end-start)/12);
  for(let i=0;i<=n;i++){
    const s=start+(end-start)*i/n;
    const {p:[x,h,z]}=C.at(s,.9);
    assert(Number.isFinite(x+z+h)&&h<25);
    path.push([+x.toFixed(2),+z.toFixed(2)]);
  }
  assert(path.length>50);
  return path;
};
const data={follow:track(go,stop),escape:track(stop,end)};
for(const route of Object.values(data))console.log(route.length,route[0],route.at(-1));
writeFileSync(resolve(root,'src/mobile/story/coast.json'),JSON.stringify(data)+'\n');
