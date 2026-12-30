import { quat } from '../../../core/math';
import type { Nav } from '../../../ai/nav';
import { PT } from '../../../ai/nav/ped';
import type { Body, LookDef } from '../../cast';
import type { Game } from '../../game';
import type { P3 } from '../../types';
import type { Spot } from '../../acts';
import { thing, type Thing } from '../../acts/shapes';
import { ahead, d2, floorAt, yawTo } from '../../util';
import { clap, FRONT, percussion, sit, strum } from './motion';
import { cajon, caseModel, guitar } from './luthier';
import { Music } from './music';
import { BAR, BEAT, wrap, type Round } from './score';

export const HOURS: [number,number] = [15,21.5];
// At the listener's feet, facing the performers. Off the walking line, on
// level lawn or paving, with room for everybody: tests/world/pena.test.mjs
// checks each figure against the plants, walls and steps of the present city.
// Tradiciones has a second clearing for a narrower path network. Check the
// actual pavement under the player there, so the marker and the four walks
// always use the same layout.
type Arrivals = [number,number][];
type Layout = [x:number,z:number,yaw:number,approaches:Arrivals];
type BandSpot = Spot & {approaches?:Arrivals};
export const places: [string, Layout, Layout?][] = [
  ['raimondi',
    [-1071,301,3.927,[[3.8,4],[-2.2,5.25],[1.8,-4.5],[.2,6]]]],
  ['salazar',
    [-272,1104,0,[[-.6,3.75],[-2.2,5.25],[1.8,-4.5],[.2,6]]]],
  ['tradiciones',
    [815.6,37.56,1.0,[[-.6,3.75],[.2,4.25],[-2.2,-4.25],[1.6,6.5]]],
    [883.29,68,2.152,[[-.6,3.75],[-2.2,-4.25],[.6,3.5],[2.2,6.5]]]],
];
export function sites(g: Game): BandSpot[] {
  const ped=(g.ctx.nav as Nav|undefined)?.ped;
  return places.map(([id,wide,park])=>{
    const edge=park&&ped?.nearest(wide[0],wide[1],2,e=>ped.type[e]===PT.path||ped.type[e]===PT.plaza||ped.type[e]===PT.promenade);
    const [x,z,yaw,approaches]=!park||!ped||(edge&&ped.w[edge.e]/2-edge.d>=1.4)?wide:park;
    return {id,pos:[x,floorAt(g.ctx,x,z),z],yaw,approaches};
  });
}

const look = (model:string,seed:number,upper:string,lower:string,scale:number,build=0): LookDef => ({
  model,seed,sex:model[0]==='f'?'f':'m',age:'adult',palette:{upper,lower,scale,build},
});
/** Where Violeta and Mauro stand, on the desktop and on the phone. */
export const band = {guitar:[.574,0],cajon:[-.639,.039]} as const;
export const guests = [
  {x:1.73,z:-.71,look:look('f_adult_01',84113,'mustard','slate',.935),dance:'dancing_cool'},
  {x:-1.76,z:-1.27,look:look('m_adult_08',84114,'coral','navy',1.02,.23),dance:''},
  {x:2.06,z:1.61,look:look('m_adult_06',84115,'teal','indigo_denim',.97),dance:'dancing_neutral'},
  {x:-2.21,z:1.65,look:look('f_adult_03',84116,'plum','black_denim',.951,.28),dance:'dancing_neutral'},
  {x:-.13,z:-1.43,look:look('f_adult_11',84117,'cream','navy',.92),dance:''},
  {x:1.96,z:2.92,look:look('m_adult_17',84118,'forest','brown',.98),dance:''},
];
const face = (yaw:number) => quat.euler([0,0,0,1],yaw,0,0);
type Fan = { b:Body; watching:boolean; cheer:number };

/** The band, crowd, lighting, moving props and spatial sound all share
 * the lifetime of one street performance. An activity borrows this stage. */
export class Stage {
  readonly guitarista: Body;
  readonly cajonero: Body;
  readonly music: Music;
  round?: Round;
  readonly crowd: Fan[] = [];
  readonly estuche: Thing;
  private strings: Thing;
  private box: Thing;
  private change: Thing[] = [];
  private tipIndex=0;
  private release: () => void;
  private dark?: () => void;
  private interval = 0;
  private lastBeat=0;
  private elapsed = 0;
  private arrival = 1.4;
  private cheering = 0;
  private listening = 0;
  private readonly focus: P3;
  private readonly center: P3;
  constructor(readonly g: Game, readonly spot: BandSpot) {
    this.center=this.loc(0,.39);
    this.focus=this.loc(.12,2.24,1.54);
    this.release=g.hush(this.center,8.1);
    const front=spot.yaw+Math.PI;
    this.guitarista=g.cast.spawn('pena_guitarra',this.foot(...band.guitar),front-.17,
      {...look('f_adult_05',84112,'red','black_denim',.95,-.16),name:'Violeta'});
    this.cajonero=g.cast.spawn('pena_cajon',this.foot(...band.cajon),front+.19,
      {...look('m_adult_13',84111,'teal','black_denim',.963,-.17),name:'Mauro'});
    const a=this.guitarista.a, b=this.cajonero.a;
    a.expression=b.expression='happy';
    sit(b);
    this.strings=thing(g,guitar(g),a.pos);
    this.box=thing(g,cajon(g),ahead(b.pos,b.yaw,FRONT),face(b.yaw));
    this.estuche=thing(g,caseModel(g),this.foot(-.086,.834),face(front+.108));
    this.music=new Music(g,ahead(a.pos,a.yaw,.2,0,1.04),ahead(b.pos,b.yaw,.21,0,.32));
    const lights=g.ctx.gfx?.lights;
    if(lights?.add) {
      const l=lights.add({pos:this.loc(.46,1.82,2.43),color:[68,49,31],range:6.7,radius:.34,shadow:false,night:true},true);
      this.dark=()=>lights.remove(l);
    }
    this.join(false);
    this.join(false);
    this.update(0);
  }
  // Stage x increases to camera right, z approaches the listener.
  loc(x:number,z:number,h=0) { return ahead(this.spot.pos,this.spot.yaw,2-z,x,h); }
  foot(x:number,z:number) {
    const p=this.loc(x,z);
    p[1]=floorAt(this.g.ctx,p[0],p[2],p[1]);
    return p;
  }
  get safe() {
    return this.guitarista.alive && this.cajonero.alive && !this.guitarista.a.ragdoll &&
      !this.cajonero.a.ragdoll && this.crowd.every(q=>q.b.alive && !q.b.a.ragdoll);
  }
  get limit() {
    const n=this.g.ctx.settings?.q?.pedMax??55;
    return n>=110?6:n>=75?5:n>=45?4:2;
  }
  private join(walk:boolean) {
    const i=this.crowd.length, d=guests[i];
    if(!d || i>=this.limit) return;
    const at=this.foot(d.x,d.z), yaw=yawTo(at,this.center);
    const from=walk&&this.spot.approaches?.[i-2];
    const p=from?this.foot(...from):at;
    const b=this.g.cast.spawn('pena_publico_'+i,p,walk?yawTo(p,at):yaw,d.look);
    b.a.expression='happy';
    this.crowd.push({b,watching:false,cheer:0});
    if(walk) void b.goTo(at,{yaw,speed:1.13+.06*i,stop:.083,straight:true});
  }
  /** Enthusiasm follows the player. A run of good strokes draws the
   * next listener in early and prompts a response from the dance floor. */
  cheer(big=false) {
    this.arrival=Math.min(this.arrival,.32);
    this.listening=1.7;
    this.cheering=big?2.4:1.39;
    for(let i=0;i<this.crowd.length;i++) {
      const fan=this.crowd[i];
      if(!fan.watching || !guests[i].dance || (!big && i!==0)) continue;
      fan.b.a.play({clip:fan.b.clip(i%2?'cheer_01':'cheer_03'),fade:.21,loop:false});
      fan.cheer=big?1.93:1.38;
    }
  }
  tipTarget() {
    const i=this.tipIndex%10;
    return ahead(this.estuche.pos,this.spot.yaw,(i%2?1:-1)*(.077+.008*i),-.252+.046*Math.floor(i/2),.031);
  }
  keepCoin(coin:Thing) {
    this.tipIndex++;
    if(this.change.length===10) this.change.shift()!.remove();
    this.change.push(coin);
  }
  update(dt:number) {
    const g=this.g, distance=d2(g.pos,this.spot.pos);
    if(this.round && g.hud.busy) { this.music.stop(.04); return; }
    this.music.update(dt);
    this.listening=Math.max(0,this.listening-dt);
    this.cheering=Math.max(0,this.cheering-dt);
    this.elapsed+=dt;
    if((this.interval-=dt)>0) return;
    const step=this.elapsed;
    this.elapsed=0;
    this.interval=distance>32?.135:distance>17?.056:0;
    const clock=this.music.time, played=clock-this.lastBeat;
    this.lastBeat=clock;
    if (distance<21 && this.crowd.length<this.limit && (this.arrival-=step)<=0) {
      this.join(true);
      this.arrival=2.9+this.crowd.length*.28;
    }
    while(this.crowd.length>this.limit) g.cast.drop(this.crowd.pop()!.b);
    const a=this.guitarista.a,b=this.cajonero.a;
    const audience=distance<4.5 && (this.listening>0 || wrap(clock,4*BAR)<BAR)
      ? ahead(g.pos,0,0,0,1.5) : this.focus;
    strum(a,this.strings,clock,audience);
    percussion(b,clock,wrap(clock,4*BAR)>BAR*3?ahead(a.pos,0,0,0,1.35):audience);
    for(let i=0;i<this.crowd.length;i++){
      const fan=this.crowd[i], d=guests[i], h=fan.b.a;
      if(fan.b.busy) continue;
      if(!fan.watching || (fan.cheer>0 && (fan.cheer-=step)<=0)) {
        fan.watching=true;
        h.lookAt=this.loc(-.08,0,1.31);
        if(d.dance) h.play({clip:fan.b.clip(d.dance),loop:true,speed:.93+.044*i,fade:.34});
      }
      if(d.dance) continue;
      const t=wrap(clock-.013*i,BAR);
      const delta=this.cheering>0?wrap(t+BEAT/4,BEAT/2)-BEAT/4
        : t<BEAT*1.5?t-BEAT:t-BEAT*2;
      clap(h,clock,delta,this.cheering>0 || i===4);
      // Crossing a clap onset emits one acoustic response per palm pair.
      if(distance<15 && dt>0 && delta>=0 && delta<played) {
        this.music.strike('clap',ahead(h.pos,h.yaw,.35,0,1.38),this.cheering>0?.64:.22,true);
      }
    }
  }
  remove() {
    this.music.stop();
    this.dark?.();
    this.release();
    for(const t of [this.box,this.strings,this.estuche,...this.change]) t.remove();
    for(const b of [this.guitarista,this.cajonero,...this.crowd.map(q=>q.b)]) this.g.cast.drop(b);
  }
}
