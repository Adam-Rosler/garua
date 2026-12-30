// No rendering or game state here. Reuse the game's routing algorithms with
// smaller, quantized graphs and generate short, reusable local actor tracks.
import { loadGBin } from '../core/gbin';
import { RoadGraph, LanePoint, LF, CTL } from '../ai/nav/graph';
import { Router } from '../ai/nav/route';
import { PedGraph } from '../ai/nav/ped';
import { ParkingMap } from '../ai/nav/spots';
import type { NavRequest, NavReply, Pose, Ride, RideMode, Trip, Site } from './navigation';

async function graph(url:string) {
  const bin = await loadGBin(url);
  for (const name in bin.meta.delta) {
    const size = bin.meta.delta[name];
    const points = new Float32Array(size), data:Uint8Array=bin.arr[name];
    let p=0;
    const previous = [0,0,0];
    for (let i=0;i<size;i++) {
      let n=0, shift=0, byte=0;
      do {
        if (p>=data.length || shift>28) throw new Error('Bad route network');
        byte=data[p++]; n|=(byte&127)<<shift; shift+=7;
      } while (byte&128);
      previous[i%3] += (n>>>1)^-(n&1);
      points[i] = previous[i%3]/50;
    }
    bin.arr[name] = points;
  }
  return bin;
}

let roads:RoadGraph, paths:PedGraph, parking:ParkingMap, gps:Router;
const mix = (n:number) => { n = Math.imul(n^(n>>>16),0x7feb352d); n=Math.imul(n^(n>>>15),0x846ca68b); return (n^(n>>>16))>>>0; };
const normalLane = (l:number) => !roads.kind[l] && !(roads.flags[l] & (LF.bus|LF.aisle|LF.private));
let serial=0;
/** Where somebody may stand: pavements, paths and squares, never a crossing. */
const standing = (e:number) => paths.type[e]===0 || paths.type[e]>=4 && paths.type[e]<=9;
const pt = new LanePoint();
function population({x,z}:Pose) {
  const trips:Trip[]=[];
  const seed=mix(++serial);
  if (parking) {
    const slots = parking.near(x,z,94);
    const dist = (i:number) => (parking.pos[i*3]-x)**2 + (parking.pos[i*3+2]-z)**2;
    for (const i of slots.sort((a,b)=>dist(a)-dist(b)).slice(0,28)) {
      if (parking.type[i]===3 || parking.len[i]<3.6) continue;
      trips.push({kind:'parked',id:i,variant:1+mix(i)%7,yaw:parking.yaw[i],speed:0,points:parking.pos.slice(i*3,i*3+3)});
    }
  }
  if (roads) {
    const g=roads;
    const near=g.around(x,z,130).filter(l=>normalLane(l) && g.cls[l]>=2);
    const seen = new Set<number>();
    for(let a=0, count=0;a<Math.min(near.length*2,260) && count<32;a++) {
      let l=near[mix(a+seed)%near.length];
      if (seen.has(l)) continue;
      seen.add(l);
      const id=l, h=mix(seed^id);
      let s=g.len[l]*((h%997)/997);
      g.point(l,s,pt);
      const d=Math.hypot(pt.x-x,pt.z-z);
      if (d<11 || d>121) continue;
      const yaw=Math.atan2(pt.tx,pt.tz);
      const track:number[]=[];
      const stops:number[]=[];
      for (let j=0; j<24 && track.length<285; j++) {
        const end=g.len[l];
        if (end>.25) {
          for (;s<end-.1 && track.length<285;s+=g.kind[l] ? 1.6 : 4) {
            g.point(l,s,pt); track.push(pt.x,pt.y,pt.z);
          }
          g.point(l,end,pt); track.push(pt.x,pt.y,pt.z);
          // Offset into packed xyz points, not a vertex ordinal.
          if (!g.kind[l] && g.ctl[l]===CTL.signal && track.length>=6) stops.push(track.length-3, l);
        }
        const choices=g.so[l+1]-g.so[l];
        if (!choices) break;
        const start = mix(h+j)%choices;
        let next=-1;
        for(let k=0;k<choices;k++) {
          const candidate=g.succ[g.so[l]+(start+k)%choices];
          if (!(g.flags[candidate] & (LF.bus|LF.private|LF.aisle))) { next=candidate; break; }
        }
        if (next<0) break;
        l=next; s=0;
      }
      if (track.length<18) continue;
      trips.push({kind:'car',id,variant:h%8,yaw,speed:Math.max(4.4,Math.min(14,g.v[id]*(.57+(h%193)/825))),points:new Float32Array(track),stops:stops.length?new Int32Array(stops):undefined});
      count++;
    }
  }
  if (paths) {
    const seen = new Set<number>();
    for(let i=0;i<76 && seen.size<30;i++) {
      const h=mix(seed+i), a=(h%4093)/4093*6.283, r=7+mix(h)%66;
      const n=paths.nearest(x+Math.sin(a)*r,z+Math.cos(a)*r,11,standing);
      if(!n || seen.has(n.e)) continue;
      const b=a+.82+mix(i+7)%23/10;
      const end=paths.nearest(n.x+Math.sin(b)*46,n.z+Math.cos(b)*46,32,standing);
      if (!end) continue;
      const walk=paths.find(n,end,{max:110});
      if (!walk || walk.length<14) continue;
      seen.add(n.e);
      trips.push({kind:'person',id:n.e,variant:1+h%31,yaw:Math.atan2(n.tx,n.tz),
        speed:1.05+(h%100)*.005,points:Float32Array.from(walk.pts.flat())});
    }
  }
  return trips;
}

function route(pos:Pose, target:Site, driving:boolean) {
  const {x,z,y,yaw} = pos;
  let path:number[][]|undefined;
  if (!driving && paths) {
    const a=paths.nearest(x,z,90,undefined,y), b=paths.nearest(target.x,target.z,110);
    if (a&&b) path=paths.find(a,b)?.pts;
  }
  // The footpaths arrive a moment after the streets. A walker is not sent
  // along the one-way lanes meanwhile. After eight seconds the street will do.
  if (!driving && !paths && performance.now()-(walkerAt||=performance.now())<8000) return undefined;
  if (!path && roads) {
    const a=roads.nearest(x,z,{y,yaw:driving?yaw:undefined,ok:normalLane,r:130});
    const b=roads.nearest(target.x,target.z,{r:170,ok:normalLane});
    const result=a&&b&&gps.find(a.l,a.s,[b]);
    if (result) path=gps.polyline(result);
  }
  if (!path?.length) return [];
  // Prune collinear intermediate samples before sending the line to the HUD.
  const out = [{x,z}];
  for (let i=0; i<path.length;i++) {
    const [px,,pz]=path[i], prev=out[out.length-1], next=path[i+1];
    if (next) {
      const dx=next[0]-prev.x,dz=next[2]-prev.z;
      if (Math.abs((px-prev.x)*dz-(pz-prev.z)*dx)<Math.hypot(dx,dz)*.45) continue;
    }
    out.push({x:px,z:pz});
  }
  out.push(target);
  return out;
}

// ------------------------------------------------------------ street scenes
const kerbside=(e:number)=>paths.type[e]===0||paths.type[e]===5||paths.type[e]===6;
/** Points of one lane between two arc lengths. */
function stretch(track:number[],l:number,from:number,to:number) {
  const step=roads.kind[l]?1.6:4;
  for(let s=from;s<to-.2;s+=step){roads.point(l,s,pt);track.push(pt.x,pt.y,pt.z);}
  roads.point(l,to,pt);track.push(pt.x,pt.y,pt.z);
}
/** Carry on down the road, mostly straight, for so many metres. */
function onward(track:number[],l:number,s:number,metres:number,seed:number) {
  const g=roads;
  for(let j=0;j<60&&metres>0;j++) {
    const end=Math.min(g.len[l],s+metres);
    stretch(track,l,s,end);metres-=end-s;
    if(metres<=0)break;
    g.point(l,g.len[l],pt);
    const tx=pt.tx,tz=pt.tz;
    let next=-1,best=-9;
    for(let k=g.so[l];k<g.so[l+1];k++) {
      const c=g.succ[k];
      if(g.flags[c]&(LF.bus|LF.private|LF.aisle))continue;
      g.point(c,g.len[c],pt);
      const score=pt.tx*tx+pt.tz*tz+(mix(seed+c)%100)*.009;
      if(score>best){best=score;next=c;}
    }
    if(next<0)break;
    l=next;s=0;
  }
}
function ride(pos:Pose,mode:RideMode,seed:number,from?:Pose):Ride|undefined {
  const g=roads,{x,y,z,yaw}=pos,track:number[]=[];
  if(mode==='flee') {
    const n=g.nearest(x,z,{y,yaw,r:30,ok:normalLane});
    if(!n)return;
    onward(track,n.l,n.s,620,seed);
    return {track:new Float32Array(track),at:0};
  }
  if(mode==='courier') {
    const goal=g.nearest(x,z,{y,r:70,ok:normalLane});
    if(!goal)return;
    if(from) {
      const start=g.nearest(from.x,from.z,{y:from.y,yaw:from.yaw,r:40,ok:normalLane});
      const way=start&&gps.find(start.l,start.s,[goal]),line=way&&gps.polyline(way);
      return line&&line.length>1?{track:Float32Array.from(line.flat()),at:0}:undefined;
    }
    const lanes=g.around(x,z,260).filter(l=>normalLane(l)&&g.cls[l]>=2);
    for(let k=0;k<Math.min(24,lanes.length);k++) {
      const l=lanes[mix(seed+k)%lanes.length];
      g.point(l,0,pt);
      const d=Math.hypot(pt.x-x,pt.z-z);
      if(d<110||d>260)continue;
      const way=gps.find(l,0,[goal]);
      const line=way&&gps.polyline(way);
      if(!line||line.length<4)continue;
      let length=0;
      for(let i=1;i<line.length;i++)length+=Math.hypot(line[i][0]-line[i-1][0],line[i][2]-line[i-1][2]);
      if(length<100||length>560)continue;
      return {track:Float32Array.from(line.flat()),at:length};
    }
    return;
  }
  if(mode==='passer') {
    const n=g.nearest(x,z,{y,r:7.5,ok:l=>normalLane(l)&&g.cls[l]>=2});
    if(!n||n.s<30||g.len[n.l]-n.s<8||n.lat<1.9)return;
    const lead=Math.min(46,n.s);
    onward(track,n.l,n.s-lead,lead+620,seed);
    return {track:new Float32Array(track),at:lead,kerb:{x,y,z,yaw:Math.atan2(n.tx,n.tz)}};
  }
  if(mode==='standoff') {
    // A straight stretch where two cars can meet head-on, best in front of the player.
    const lanes=g.around(x,z,95).filter(l=>normalLane(l)&&g.cls[l]>=2&&g.len[l]>58);
    let best:{l:number;s:number}|undefined,score=1e9;
    for(let k=0;k<Math.min(60,lanes.length*4);k++) {
      const h=mix(seed+k*5),l=lanes[h%lanes.length],s=29+(g.len[l]-58)*((h>>>9)%1000)/1000;
      g.point(l,s-24,pt);const ax=pt.tx,az=pt.tz;
      g.point(l,s+24,pt);if(pt.tx*ax+pt.tz*az<.985)continue;
      g.point(l,s,pt);
      const dx=pt.x-x,dz=pt.z-z,d=Math.hypot(dx,dz);
      if(d<24||d>84||Math.abs(pt.y-y)>4)continue;
      const cost=Math.abs(d-40)+(dx*Math.sin(yaw)+dz*Math.cos(yaw)<0?30:0);
      if(cost<score){score=cost;best={l,s};}
    }
    if(!best)return;
    onward(track,best.l,best.s-27,427,seed);
    return {track:new Float32Array(track),at:27};
  }
  if(!paths)return;
  // Somebody on the pavement of a street with a clear run-up. The scene
  // stays in sight of the player, but never on top of them.
  const lanes=g.around(x,z,75).filter(l=>normalLane(l)&&g.cls[l]>=2&&g.len[l]>44);
  let best:{l:number;s:number;kerb:Pose}|undefined,score=1e9;
  for(let k=0;k<Math.min(70,lanes.length*4);k++) {
    const h=mix(seed+k*7),l=lanes[h%lanes.length];
    const s=26+(g.len[l]-34)*((h>>>9)%1000)/1000;
    g.point(l,s,pt);
    const {x:lx,y:ly,z:lz,tx,tz}=pt,d=Math.hypot(lx-x,lz-z);
    if(d<13||d>58||Math.abs(ly-y)>3)continue;
    const n=paths.nearest(lx-tz*3,lz+tx*3,9,kerbside,ly);
    if(!n)continue;
    const side=(n.x-lx)*-tz+(n.z-lz)*tx,off=Math.hypot(n.x-lx,n.z-lz);
    if(side<1.9||off>9)continue;
    const cost=Math.abs(d-26)+off*2;
    if(cost<score){score=cost;best={l,s,kerb:{x:n.x,y:n.y,z:n.z,yaw:Math.atan2(tx,tz)}};}
  }
  if(!best)return;
  const lead=Math.min(48,best.s);
  onward(track,best.l,best.s-lead,lead+620,seed);
  return {track:new Float32Array(track),at:lead,kerb:best.kerb};
}

type Files=Extract<NavRequest,{kind:'init'}>['files'];
let initialized:Promise<boolean>,files:Files;
let parkAt=0,pedAt=0,walkerAt=0;
// Optional graphs must recover independently. A tunnel during startup
// shouldn't leave a perfectly navigable district empty for the rest of play.
function localTraffic() {
  const now=performance.now();
  if(!parking && now>=parkAt) {
    parkAt=Infinity;
    graph(files.parking).then(b=>{parking=new ParkingMap(b);}).catch(()=>{parkAt=performance.now()+5500;});
  }
  if(!paths && now>=pedAt) {
    pedAt=Infinity;
    graph(files.ped).then(b=>{paths=new PedGraph(b);}).catch(()=>{pedAt=performance.now()+5500;});
  }
}
self.onmessage = async (event:MessageEvent<NavRequest>)=>{
  const m=event.data;
  if (m.kind==='init') {
    // Start with vehicle traffic. Walking and parking can join independently.
    initialized=graph(m.files.roads).then(b=>{ roads=new RoadGraph(b); gps=new Router(roads); return true; }).catch(()=>false);
    files=m.files;
    localTraffic();
    return;
  }
  if(m.kind==='landing') {
    const port=event.ports[0];
    try {
      const {x,y,z}=m.pos;
      const n=(await initialized)&&roads.nearest(x,z,{y,r:53,ok:normalLane});
      // On the cliff every road is far above or below: a car that is stuck there gets the nearest one all the same.
      const lane=n&&Math.abs(n.y-y)<5?n:m.far?roads.nearest(x,z,{r:300,ok:normalLane}):undefined;
      port.postMessage(lane ? {x:lane.x,y:lane.y,z:lane.z,yaw:Math.atan2(lane.tx,lane.tz)} : undefined);
    } catch {port.postMessage(undefined);}
    finally {port.close();}
    return;
  }
  if(m.kind==='ride') {
    const port=event.ports[0];
    try {
      const r=(await initialized)?ride(m.pos,m.mode,m.seed,m.from):undefined;
      port.postMessage(r,r?[r.track.buffer]:[]);
    } catch {port.postMessage(undefined);}
    finally {port.close();}
    return;
  }
  try {
    if (!(await initialized)) throw Error('Street network unavailable');
    if(m.population && navigator.onLine!==false)localTraffic();
    const {x,y,z}=m.pos;
    const n=roads.nearest(x,z,{y,r:100,ok:normalLane});
    const street=(n && roads.street(n.l)) || '';
    const lane = n ? {x:n.x,y:n.y,z:n.z,yaw:Math.atan2(n.tx,n.tz)} : undefined;
    const trips=m.population ? population(m.pos) : undefined;
    const response:NavReply={epoch:m.epoch,street,lane,trips,route:m.route&&m.target ? route(m.pos,m.target,m.driving) : undefined};
    const transfer:Transferable[]=[];
    if (trips) for (const t of trips) { transfer.push(t.points.buffer); if (t.stops) transfer.push(t.stops.buffer); }
    self.postMessage(response, {transfer});
  } catch (error) {
    if (import.meta.env.DEV) console.error(String((error as Error).stack));
    self.postMessage({epoch:m.epoch,street:'',failed:true} satisfies NavReply);
  }
};
