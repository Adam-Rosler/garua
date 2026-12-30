// meshopt simplification of grouped meshes. usage: node lod.mjs in.gbin out.gbin   meta.groups=[{k,ratio,err,prune}] arrays p.k f32, a.k f32 (8 attrs n3 uv2 c3), i.k u32
import { MeshoptSimplifier } from 'meshoptimizer'; import fs from 'node:fs';
const T={f32:Float32Array,u32:Uint32Array,u8:Uint8Array}; await MeshoptSimplifier.ready;
const b=fs.readFileSync(process.argv[2]); const jl=b.readUInt32LE(8); const j=JSON.parse(b.subarray(16,16+jl)); const base=16+jl;
const get=k=>{const a=j.arrays[k];return new T[a.t](b.buffer.slice(b.byteOffset+base+a.o,b.byteOffset+base+a.o+a.n*4));};
const out={},w=[.35,.35,.35,.12,.12,.25,.25,.25];
for(const g of j.meta.groups){const p=get('p.'+g.k),a=get('a.'+g.k),i=get('i.'+g.k); const target=Math.max(3,Math.floor(i.length*g.ratio/3)*3);
  let [s]=MeshoptSimplifier.simplifyWithAttributes(i,p,3,a,8,w,null,target,g.err,g.prune?['ErrorAbsolute','Prune']:['ErrorAbsolute']);
  if(g.sloppy&&s.length>target*1.5){const ext=MeshoptSimplifier.getScale(p,3);[s]=MeshoptSimplifier.simplifySloppy(i,p,3,null,target,Math.min(.5,g.err*g.sloppy/ext));}
  out[g.k]=s;}
let off=0;const d={},parts=[];for(const[k,s]of Object.entries(out)){const x=Buffer.from(s.buffer,s.byteOffset,s.byteLength);d['i.'+k]={t:'u32',o:off,n:s.length};const pad=(16-x.length%16)%16;parts.push(x,Buffer.alloc(pad));off+=x.length+pad;}
let q=Buffer.from(JSON.stringify({meta:{},arrays:d}));q=Buffer.concat([q,Buffer.alloc((16-(16+q.length)%16)%16,32)]);const h=Buffer.alloc(16);h.write('GBIN');h.writeUInt32LE(1,4);h.writeUInt32LE(q.length,8);fs.writeFileSync(process.argv[3],Buffer.concat([h,q,...parts]));
