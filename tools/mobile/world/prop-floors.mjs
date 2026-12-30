import { unzipAsset } from '../../common/unzip-asset.mjs';
// Bake the same floor surfaces that the phone streams later, before Furniture
// can see them. The city ground stays the default, so only exceptions cost bytes.
import {readFileSync, readdirSync} from 'node:fs';

import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';

const root=resolve(import.meta.dirname,'../../..');
async function runtime(){
  const {outputFiles:[js]}=await build({stdin:{resolveDir:root,contents:`
    export {parseGBin} from './src/core/gbin';
    export {street} from './src/mobile/world/ground';
    export {Floors,floorIndex} from './src/world/stream/floor';`},
    platform:'node',format:'esm',bundle:true,write:false,define:{'import.meta.env':'{}'}});
  return import('data:text/javascript;base64,'+Buffer.from(js.contents).toString('base64'));
}

// Same terrain reference as tools/world/props_pack.py. The seventh field of
// a placement is relative to this raster, not to the eight-metre district.
export function level({meta:m,arr:{h}},x,z,offset){
  const u=Math.min(m.nx-1.001,Math.max(0,(x-m.x0)/m.step)),v=Math.min(m.nz-1.001,Math.max(0,(z-m.z0)/m.step));
  const i=Math.floor(u),j=Math.floor(v),k=j*m.nx+i,a=u-i,b=v-j;
  return ((h[k]*(1-a)+h[k+1]*a)*(1-b)+(h[k+m.nx]*(1-a)+h[k+m.nx+1]*a)*b)*m.scale+m.offset+offset;
}

// Same ownership convention as Taken in tools/world/props_pack.py.
const tree=/^(ficus|palm|molle|tipa|jacaranda|ponciana|grevillea|ceibo|eucalyptus|olive|tecoma|cypress|araucaria|casuarina|young_tree)/;
const round=n=>Math.round(n*1000)/1000;
export function inside(x,z,polygon){
  let hit=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const [u,v]=polygon[i],[a,b]=polygon[j];
    if((v>z)!==(b>z)&&x<(a-u)*(z-v)/(b-v)+u)hit=!hit;
  }
  return hit;
}

export function support(floors,x,z,ground,target){
  // The authored level distinguishes a lamp on a bridge from a tree below
  // it. On a cut-out there is no street. Use the nearest walkable layer,
  // taking its highest face. Never try to stand on a roof above that layer.
  const onStreet=Number.isFinite(ground);
  if(onStreet&&Math.abs(ground-target)<.03)return ground;
  const upper=floors.y(x,target+.45,z);
  if(onStreet)return upper>ground&&Math.abs(upper-target)<Math.abs(ground-target)?upper:ground;
  if(upper>-1e8)return upper;
  // A raster can underestimate a cut-out. Walk down through stacked hits
  // to the closest higher support instead of jumping straight to the roof.
  let lowest=NaN;
  for(let y=floors.y(x,Infinity,z);y>-1e8;y=floors.y(x,y-.001,z))lowest=y;
  return lowest;
}

export async function bake(dir,models){
  const {parseGBin,street,Floors,floorIndex}=await runtime();
  const raw=name=>{const b=readFileSync(join(dir,'data',name));return b[0]===31&&b[1]===139?unzipAsset(b):b;};
  const bin=name=>{const b=raw(name);return parseGBin(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));};
  const grid=bin('stream/grid.gbin').arr.a,terrain=bin('height.gbin');
  const sites=bin('stream/landmarks.gbin').meta.list,skip=new Set(sites.flatMap(l=>l.skipDecks??[]));
  const surfaces=new Floors();
  for(const lm of sites){
    const {arr:{pos,idx,ps}}=bin('stream/lm/'+lm.id+'_w.gbin');
    const c=Math.cos(lm.yaw),s=Math.sin(lm.yaw);
    for(let i=0;i<pos.length;i+=3){
      const x=pos[i],z=pos[i+2];
      pos[i]=c*x+s*z;pos[i+2]=c*z-s*x;
    }
    surfaces.add(floorIndex(pos,idx,ps,2),lm.pos,lm.id);
  }
  for(const file of ['decks.gbin','stream/patch.gbin']){
    const {meta:{decks},arr:{pos,idx}}=bin(file);
    for(const d of decks){
      if(!d.top||skip.has(d.id))continue;
      const p=pos.subarray(d.v0*3,(d.v0+d.vn)*3),indices=idx.subarray(d.i0,d.i0+d.top);
      surfaces.add(floorIndex(p,indices,new Uint8Array(indices.length/3),2),[0,0,0],d.id);
    }
  }
  const result={},stats={street:0,snapped:0,replaced:0,authored:0,coarse:0};
  const fallback=[];
  const edit=tile=>result[tile]??={floors:{},add:[]};
  const owners=[];
  for(const lm of JSON.parse(raw('landmarks.json')).landmarks){
    if(!lm.own?.length)continue;
    for(const polygon of lm.own){
      const xs=polygon.map(p=>p[0]),zs=polygon.map(p=>p[1]);
      owners.push({polygon,x0:Math.min(...xs),x1:Math.max(...xs),z0:Math.min(...zs),z1:Math.max(...zs)});
    }
    // This part of town brings its own planting, tables and seats. A phone
    // patio set already contains the chairs. Parasols are part of the mesh.
    const c=Math.cos(lm.yaw),s=Math.sin(lm.yaw);
    for(const p of [...lm.plants??[],...lm.props??[]]){
      const name=p.id==='table_restaurant_2'?'patio_set':p.id;
      if(!models[name])continue;
      const [u,v,w]=p.pos;
      const x=lm.pos[0]+c*u+s*w,z=lm.pos[2]+c*w-s*u;
      const tile=Math.floor(x/128)+'_'+Math.floor(z/128);
      edit(tile).add.push([name,round(x),round(z),round((p.yaw??0)+lm.yaw),p.scale??1,p.variant??0,round(lm.pos[1]+v)]);
      stats.authored++;
    }
  }
  const seen=new Set();
  for(const file of readdirSync(join(dir,'data/props')).filter(f=>/^-?\d+_-?\d+\.json$/.test(f)).sort()){
    const tile=file.slice(0,-5),data=JSON.parse(raw('props/'+file));
    seen.add(tile);
    if(!data.p.length)continue;
    const {floor}=street(bin('ground/'+tile+'.gbin'),grid);
    const here=new Floors();
    const [tx,tz]=tile.split('_').map(Number);
    here.sets=surfaces.sets.filter(({d,o})=>o[0]+d.x0<(tx+1)*128&&o[2]+d.z0<(tz+1)*128&&
          o[0]+d.x0+d.nx*d.cell>=tx*128&&o[2]+d.z0+d.nz*d.cell>=tz*128);
    for(const [i,row] of data.p.entries()){
      const [type,x,z,,,,offset=0]=row,name=data.types[type];
      if(!tree.test(name)&&owners.some(b=>x>=b.x0&&x<=b.x1&&z>=b.z0&&z<=b.z1&&inside(x,z,b.polygon))){
        edit(tile).floors[i]=null;
        stats.replaced++;
        continue;
      }
      const legacy=floor.at(x,z);
      const exact=floor.at(x,z,0);
      const ground=Number.isFinite(exact)?exact:legacy;
      if(!here.sets.length&&Number.isFinite(ground)&&legacy===ground){stats.street++;continue;}
      const target=level(terrain,x,z,offset);
      const y=support(here,x,z,ground,target);
      if(!Number.isFinite(y)){
        stats.coarse++;
        fallback.push([tile,i,name,x,z]);
      }else if(y===legacy)stats.street++;
      else{edit(tile).floors[i]=round(y);stats.snapped++;}
    }
  }
  for(const tile of Object.keys(result))if(!seen.has(tile))throw Error('No phone prop tile for '+tile);
  console.error('Phone furniture',JSON.stringify(stats));
  if(fallback.length)console.error('District height fallback [tile,row,type,x,z]',JSON.stringify(fallback));
  return result;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
  console.log(JSON.stringify(await bake(process.argv[2],JSON.parse(readFileSync(0,'utf8')))));
