import { assetURL } from '../../../core/gbin';
import { SR } from '../../../audio/core';
import type { Part } from './show';
import map from './real-map.json';

/** Two bars of the finished mix (mono, 16-bit WAV at the engine's rate),
 * split into four bands while the player walks up to the desk. The bands
 * add up to the loop again, so a balanced desk sounds like the record. */
const edges=[150,600,3500];
const order:readonly Part[]=['drums','bass','keys','guitar'];
let loop:Float32Array|undefined,asked=false,again=0;
const split=new Map<number,Float32Array>();

/** 16-bit PCM of a mono WAV. */
export function pcm(data:ArrayBuffer){
  const v=new DataView(data);
  for(let p=12;p+8<=data.byteLength;){
    const size=v.getUint32(p+4,true);
    if(v.getUint32(p)===0x64617461){
      const n=Math.min(size,data.byteLength-p-8)>>1,x=new Float32Array(n);
      for(let i=0;i<n;i++)x[i]=v.getInt16(p+8+2*i,true)/32768;
      return x;
    }
    p+=8+size+(size&1);
  }
  throw Error('No sound in the soundcheck loop');
}
function fetchLoop(){
  if(loop||asked||performance.now()<again)return;
  asked=true;
  void fetch(assetURL(map.loop.file)).then(async r=>{
    if(!r.ok)throw Error('No soundcheck loop');
    loop=pcm(await r.arrayBuffer());
  }).catch(()=>{again=performance.now()+3000;}).finally(()=>{asked=false;});
}
/** Zero-phase low-pass around the loop: a second-order Butterworth forwards
 * and backwards, each run once to settle and once to write. */
export function* lowpass(x:Float32Array,cut:number):Generator<void,Float32Array>{
  const k=Math.tan(Math.PI*cut/SR),d=1/(1+Math.SQRT2*k+k*k);
  const b=k*k*d,a1=2*(k*k-1)*d,a2=(1-Math.SQRT2*k+k*k)*d,n=x.length;
  let from=x;
  for(const back of [false,true]){
    const y=new Float32Array(n);
    let x1=0,x2=0,y1=0,y2=0;
    for(let i=0;i<2*n;i++){
      const j=back?n-1-i%n:i%n,v=from[j];
      const w=b*(v+2*x1+x2)-a1*y1-a2*y2;
      x2=x1;x1=v;y2=y1;y1=w;y[j]=w;
      if(i%16384===16383)yield;
    }
    from=y;
  }
  return from;
}
/** One fader's share of a loop. Yields 'wait' until the loop has arrived. */
export function* band(part:Part,x=loop):Generator<void|'wait',Float32Array>{
  while(!(x??=loop)){fetchLoop();yield 'wait';}
  const i=order.indexOf(part);
  const under=function*(k:number){
    if(k<0)return undefined;
    if(k>=edges.length)return x!;
    let y=split.get(k);
    if(!y)split.set(k,y=yield* lowpass(x!,edges[k]));
    return y;
  };
  const top:Float32Array=(yield* under(i))!,floor=yield* under(i-1);
  const out=new Float32Array(x.length);
  for(let j=0;j<out.length;j++)out[j]=top[j]-(floor?floor[j]:0);
  if(part==='guitar')split.clear();
  return out;
}
