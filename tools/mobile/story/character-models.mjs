// An optional cast for the interactive character stories. Uses the published
// Pages assets and the same mesh and atlas formats as the existing phone cast.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {packer} from '../models/pack.mjs';
import {costume} from './costumes.mjs';
import {source,write} from '../models/source.mjs';

const cast=['m_business_05','m_business_02','m_business_04','m_adult_07','m_adult_02',
  'm_adult_11','f_adult_14','f_adult_04','f_business_03','m_security_01'];
// As in src/game/cast.ts.
const skin={m_business_05:[.94,.88,.82],m_business_02:[.84,.77,.70]};
const catalogue=source('chars/manifest.json');
const arrays={},pack=packer(arrays);
const layout={size:[1536,1024],tiles:[]};
const people=cast.map((name,i)=>{
  const descriptor=catalogue.avatars.find(a=>a.name===name);
  assert(descriptor?.years>=21 && ['m','f'].includes(descriptor.skeletonClass),name);
  const {meta,arr:a}=source(descriptor.files.model);
  const model=meta.models[0];
  const [x,y,w]=i<2?[768*i,0,512]:[(i-2)%4*384,512+(i>=6?256:0),256];
  // His cut has no hair cards: the strands use that quarter of his tile.
  const jose=name==='m_business_05',strands=[x+w+4,y+w/2+4,w/2-8];
  if(jose){assert(meta.materials.length===2);layout.tiles.push({style:'strands',pad:4,rect:strands});}
  const parts=meta.materials.map(m=>{
    assert(['body','head','hair','acc'].includes(m.name),m.name);
    const hair=m.name==='hair',body=m.name==='body',pad=4;
    const rect=[x+(body?0:w)+pad,y+(hair||m.name==='acc'?w/2:0)+pad,(body?w:w/2)-2*pad];
    assert(/^tex\/[a-z0-9_\/-]+\.gtex$/i.test(m.set));
    layout.tiles.push({src:m.set,pad,rect,...(skin[name]?{skin:skin[name]}:{}),...(jose&&body?{style:'check'}:{})});
    return {rect,part:Number(hair)};
  });
  const lods=[1,3].map(lod=>{
    const vertices=[],triangles=[];
    for(const p of model.lods[lod].prims){
      const {rect:[u,v,size],part}=parts[p.mat];
      const base=vertices.length;
      for(let j=p.baseVertex;j<p.baseVertex+p.vertexCount;j++){
        const joints=Array.from(a.jnt.subarray(j*4,j*4+4),k=>k>=54?5:k>=40?13:k>=26?9:k);
        const q=(value,dim)=>Math.round(value*32767/dim);
        vertices.push({xyz:a.pos.subarray(j*3,j*3+3),normal:a.nrm.subarray(j*4,j*4+3),
          uv:[q(u+a.uv[2*j]*size,layout.size[0]),q(v+a.uv[2*j+1]*size,layout.size[1])],
          skin:[...joints,...a.wgt.subarray(j*4,j*4+4)],part});
      }
      for(let j=p.firstIndex;j<p.firstIndex+p.indexCount;j++)triangles.push(base+a.idx[j]);
    }
    costume(name,vertices,triangles,lod,strands);
    return pack(vertices,triangles,true);
  });
  return {name,sex:descriptor.skeletonClass,lods};
});
const atlas=spawnSync(process.env.PYTHON||'python3',[fileURLToPath(new URL('../models/atlas.py',import.meta.url)),'--stdout'],
  {input:JSON.stringify(layout),maxBuffer:8*1024*1024,env:{...process.env,OPENBLAS_NUM_THREADS:'1'}});
assert.equal(atlas.status,0,String(atlas.stderr||atlas.error));
arrays.atlas=new Uint8Array(atlas.stdout);
write('stories.gbin',{people},arrays);
