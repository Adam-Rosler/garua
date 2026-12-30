import type { P3 } from '../../types';
import type { Scr } from '../../script';
import type { Venue } from './venue';
import type { Part } from './show';
import { roll, type Member } from './players';
import { barTime } from './clock';
import { guest, real } from './real';
import map from './real-map.json';
import { track } from './track';

// Eye, target, vertical lens, end of the move and optional end target.
// The cameras are authored in the same metre scale as the folded stage.
type Lens=[P3,P3,number,P3,P3?];
const views={
  poster:[[.46,2.81,3.057],[0,2.658,.21],34,[-.219,2.54,3.514]],
  wide:[[1.038,2.059,6.601],[0,1.56,1.559],40,[.05,1.808,5.768],[.02,1.32,1.77]],
  room:[[-.952,2.05,5.343],[-.056,1.249,1.622],40,[.591,1.735,5.649],[.022,1.323,1.77]],
  mic:[[.243,1.381,3.975],[-.041,1.365,2.71],36,[-.375,1.336,3.843],[-.063,1.422,2.71]],
  guitar:[[-1.801,1.107,3.665],[-1.308,1.122,2.317],42,[-1.096,1.232,3.802],[-1.176,1.155,2.342]],
  second:[[.98,1.38,3.86],[.68,1.24,2.3],38,[.72,1.33,3.98],[.66,1.27,2.3]],
  frets:[[-1.59,1.035,3.318],[-1.202,.963,2.357],35,[-.897,1.078,3.282],[-1.167,.998,2.384]],
  bass:guest?[[1.25,1.1,3.55],[1.68,1.19,1.98],38,[1.75,1.19,3.6],[1.72,1.2,1.98]]:[[.47,1.062,3.437],[1.249,1.138,2.242],38,[1.392,1.19,3.552],[1.411,1.126,2.251]],
  keys:guest?[[1.94,1.47,1.5],[.98,1.24,.76],46,[1.74,1.4,1.44],[1.01,1.2,.78]]:[[1.894,1.32,1.82],[.893,1.145,.902],37,[1.547,1.118,1.731],[.903,1.044,.964]],
  drums:[[-.852,1.469,2.323],[-.526,1.099,.962],39,[-.365,1.34,2.195],[-.602,1.044,.834]],
  sticks:[[-1.271,1.636,1.809],[-.578,.993,1.019],42,[-1.162,1.261,1.585],[-.503,1.029,.944]],
  floor:[[-1.579,1.422,2.975],[.297,.918,4.83],48,[-.921,1.301,3.508],[.38,1.03,5.13]],
  duet:[[-1.786,1.254,3.881],[-.545,1.126,1.814],42,[-1.284,1.002,3.947],[-.571,1.181,1.753]],
  side:[[1.759,1.286,3.788],[.392,1.257,2.182],40,[1.19,1.136,3.933],[.31,1.277,2.163]],
  encore:[[-.146,1.78,5.914],[-.036,1.265,2.096],42,[.848,2.098,6.706],[0,1.59,1.62]],
  crane:[[.881,3.571,6.496],[-.188,.941,2.046],40,[.063,2.185,5.912],[-.06,1.259,2.157]],
} satisfies Record<string,Lens>;
type View=keyof typeof views;
// Cuts land on section changes. Maintain longer shots for the engineer
// so an approaching cue is never hidden by a camera transition.
const script:[number,View][]=real?map.shots as [number,View][]:[
  [0,'duet'],[2,'frets'],[4,'wide'],[6,'drums'],[8,'keys'],[10,'side'],[12,'floor'],[14,'duet'],
  [16,'room'],[18,'mic'],[20,'floor'],[22,'crane'],[24,'bass'],[26,'keys'],[28,'guitar'],[30,'frets'],
  [32,'floor'],[34,'duet'],[36,'sticks'],[38,'drums'],[40,'crane'],[42,'side'],[44,'floor'],[45,'room'],[47,'encore'],
];
// While somebody is introduced the camera is on them.
const face=(m:Member):View=>m==='voice'?'mic':m;
const shots=!guest||real?script:script.map(([at,v]):[number,View]=>{
  const who=roll.find(r=>r[0]===at);
  return [at,who?face(who[1]):at===38?'sticks':v];
});

export class Camera {
  private previous=-1;
  private shotAt=0;
  constructor(readonly s:Scr,readonly v:Venue){}
  private expand(fov:number){
    const {width,height}=this.s.ctx.canvas;
    return 360/Math.PI*Math.atan(Math.tan(fov*Math.PI/360)*Math.max(1,1.748*height/Math.max(width,1)));
  }
  shot(name:View,duration:number,blend=0){
    const [from,look,fov,to,lookTo]:Lens=views[name];
    const p=this.v.put;
    this.s.shot({from:p(...from),to:p(...to),look:p(...look),lookTo:lookTo?p(...lookTo):undefined,
      dur:duration,blend,fov:this.expand(fov),aperture:name==='frets'||name==='sticks'?3.6:5.6,hand:.087,clear:false});
  }
  desk(seconds:number){
    const v=this.v;
    this.s.shot({from:v.atDesk(-.68,1.651,.59),to:v.atDesk(-.536,1.495,.494),
      look:v.atDesk(-.178,.97,.042),lookTo:v.atDesk(-.135,.974,.067),fov:this.expand(45),
      dur:seconds,clear:false,hand:.039,aperture:4.66});
  }
  performer(part:Part){this.shot(real&&part==='keys'?'mic':real&&part==='guitar'?'sticks':part,5.9);}
  update(t:number){
    const i=shots.findLastIndex((a,k)=>(real&&!k?0:barTime(a[0]))<=t);
    if(i===this.previous||i<0)return;
    this.previous=i;
    this.shotAt=t;
    this.shot(shots[i][1],(i+1<shots.length?barTime(shots[i+1][0]):real?track.duration+1:barTime(49.25))-this.shotAt);
  }
}
