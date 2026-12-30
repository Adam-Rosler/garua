import { tripURL } from './data';
import type { Pose } from '../mobile/navigation';
import { deflateSync, inflateSync } from 'fflate';
export type Run={time:number; splits:number[]; points:number[][]};
const key=(id:string,future:boolean)=>'garua.trips.v1.'+id+(future?'.2077':'');
function valid(r:Run) {
  return r && Number.isFinite(r.time)&&r.time>0&&r.time<86400&&Array.isArray(r.splits)&&r.splits.length===3&&
    r.splits.every(n=>Number.isFinite(n)&&n>=0&&n<=r.time+.1)&&Array.isArray(r.points)&&r.points.length<=300&&
    r.points.every(p=>Array.isArray(p)&&p.length===3&&p.every(n=>Number.isFinite(n)&&Math.abs(n)<=2500));
}
export function readBest(id:string,future:boolean) {
  try{const run=JSON.parse(localStorage.getItem(key(id,future))||'null') as Run;return valid(run)?run:null;}catch{return null;}
}
export function saveBest(id:string,future:boolean,run:Run){
  if(!valid(run))return false;
  try{localStorage.setItem(key(id,future),JSON.stringify(run));return true;}catch{return false;}
}
export const point=(p:Pose)=>[Math.round(p.x*10)/10,Math.round(p.z*10)/10,Math.atan2(Math.sin(p.yaw),Math.cos(p.yaw))];
export function finish(time:number,splits:number[],samples:number[][]):Run{
  const n=Math.min(samples.length,265);
  return {time,splits,points:Array.from({length:n},(_,i)=>samples[Math.round(i*(samples.length-1)/(n-1||1))])};
}
// Each sample is five bytes. Only local game coordinates and elapsed times are
// included. The fragment stays in the browser and has no account identifier.
export function challengeUrl(id:string,es:boolean,future:boolean,run:Run) {
  if(!valid(run))return '';
  const raw=new Uint8Array(13+run.points.length*5),view=new DataView(raw.buffer);
  raw[0]=1;
  for(let i=0;i<3;i++)view.setUint32(1+i*4,Math.round(run.splits[i]*100));
  run.points.forEach(([x,z,a],i)=>{
    view.setInt16(13+5*i,Math.round(x*10));view.setInt16(15+5*i,Math.round(z*10));
    raw[17+5*i]=Math.round(a/Math.PI*127)+127;
  });
  const enc=btoa(String.fromCharCode(...deflateSync(raw))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  return tripURL(id,es,future)+'#run='+enc;
}
export function readChallenge(fragment=location.hash):Run|null {
  try{
    if(!/^#run=[\w-]{15,1850}$/.test(fragment))return null;
    const src=Uint8Array.from(atob(fragment.slice(5).replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
    const raw=inflateSync(src,{out:new Uint8Array(1343)});
    if(raw[0]!==1||raw.length<23||raw.length>1338||(raw.length-13)%5)return null;
    const view=new DataView(raw.buffer,raw.byteOffset,raw.byteLength);
    const splits=[0,1,2].map(i=>view.getUint32(1+4*i)/100);
    const points:number[][]=[];
    for(let n=13;n<raw.length;n+=5)points.push([view.getInt16(n)/10,view.getInt16(n+2)/10,(raw[n+4]-127)*Math.PI/127]);
    const run={splits,points,time:splits[2]};
    return valid(run)?run:null;
  }catch{return null;}
}
export function positionAt(run:Run,t:number){
  const a=run.points;
  if(!a.length||t>run.time)return;
  const interval=Math.max(0,t)/run.time*(a.length-1);
  const index=Math.min(a.length-1,Math.floor(interval)),k=interval-index;
  const p=a[index],q=a[index+1]??p;
  return {x:p[0]+k*(q[0]-p[0]),z:p[1]+k*(q[1]-p[1]),yaw:p[2]+k*Math.atan2(Math.sin(q[2]-p[2]),Math.cos(q[2]-p[2]))};
}
