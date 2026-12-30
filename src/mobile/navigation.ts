import { assetURL } from '../core/gbin';

export type Site = { x:number; z:number };
export type Pose = Site & { y:number; yaw:number };
export type Trip = { kind:'parked'|'car'|'person'; id:number; variant:number; yaw:number; speed:number; points:Float32Array; /** [pointIndex, signalLaneId, ...] stop-lines along car tracks */ stops?:Int32Array };
export type NavRequest = {
  kind:'init'; files:Record<'roads'|'ped'|'parking',string>;
} | {kind:'landing';pos:Pose;far?:boolean} | {kind:'ride';pos:Pose;mode:RideMode;seed:number;from?:Pose} | {kind:'query'; pos:Pose; epoch:number; population:boolean; route:boolean; driving:boolean; target:Site|null};
/** A stretch of road for a street scene.
 * `snatch`: passes a kerb with somebody on it. `courier`: ends beside `pos`.
 * `passer`: the same beside `pos` itself, if that is a kerb.
 * `flee`: leads away from `pos` along its heading. */
export type RideMode = 'snatch'|'passer'|'courier'|'flee'|'standoff';
export type Ride = {
  /** x, y, z along the lane */ track:Float32Array;
  /** metres to the kerb, and somebody's place on the pavement there */ at:number; kerb?:Pose;
};
export type NavReply = {
  epoch:number; street:string; lane?:Pose; trips?:Trip[]; route?:Site[]; failed?:boolean;
};

// A single worker owns both networks. Never queue frames while a graph is being
// unpacked or while Safari has throttled a backgrounded page.
export class Navigation {
  private worker?:Worker;
  private epoch = 0;
  private pending = false;
  private ready = false;
  private timer = 0;
  private sentAt = 0;
  private populationAt = -1e4;
  private gpsAt = -1e4;
  private sample:Site = {x:1e5,z:1e5};
  private dest:Site|null = null;
  private driving = false;
  private asked = false;
  private retryAt = 0;
  private attempts = 0;
  private now = 0;
  lane?:Pose;
  street = '';
  route:Site[] = [];
  /** `tidy`: a last look at a way on foot. The graph begins and ends at its own points, which may lie behind the walker. */
  constructor(private populate:(trips:Trip[])=>void,private tidy?:(way:Site[])=>Site[]) {}
  private start() {
    this.attempts++;
    try {
      const w = this.worker = new Worker(new URL('./navigation.worker.ts',import.meta.url),{type:'module'});
      w.onmessage = ({data:r}:MessageEvent<NavReply>) => {
        if (w !== this.worker) return;
        this.pending = false;
        if (r.failed) { this.fail(); return; }
        this.attempts=0;
        this.ready=true;
        if (r.epoch !== this.epoch) return;
        this.lane = r.lane;
        this.street = r.street;
        if (r.route) this.route = this.tidy && !this.driving ? this.tidy(r.route) : r.route;
        else if (this.asked) this.gpsAt = -1e4; // not known yet: ask again with the next step
        if (r.trips) this.populate(r.trips);
      };
      w.onerror = e => {
        // Safari reports a cancelled module fetch as a page error when a
        // connection drops. Retire just this worker and retry on reconnect.
        if (this.worker===w) {
          e.preventDefault();
          this.fail();
        }
      };
      const file = (name:string) => assetURL('mobile/nav/'+name+'.gbin');
      w.postMessage({kind:'init',files:{roads:file('roads'),ped:file('ped'),parking:file('parking')}} satisfies NavRequest);
    } catch { this.fail(); }
  }
  private fail() {
    this.dispose();
    this.pending = false;
    this.timer=this.populationAt=this.gpsAt=-1e4;
    this.retryAt = this.now + Math.min(300, 4 * 2 ** Math.min(this.attempts - 1, 7));
  }
  offline() {
    // An interrupted module worker in WebKit can fail to notify its owner.
    // Keep a running graph, but retry an unfinished startup when online.
    if(this.worker&&!this.ready)this.fail();
  }
  online() {this.attempts=0;this.retryAt=0;}
  // Use a separate reply port so a late destination can never become the
  // live route. If the graph is still offline the world supplies a safe spot.
  landing(pos:Pose,far=false){return this.ask<Pose>({kind:'landing',pos,far},far?2500:450);}
  /** The road for a street scene. Undefined where there is no suitable kerb. */
  ride(pos:Pose,mode:RideMode,from?:Pose){
    const plain=({x,y,z,yaw}:Pose)=>({x,y,z,yaw});
    return this.ask<Ride>({kind:'ride',pos:plain(pos),mode,seed:Math.floor(Math.random()*1e9),from:from&&plain(from)},2500);
  }
  private ask<R>(request:NavRequest,limit:number):Promise<R|undefined> {
    const w=this.worker;
    if(!w)return Promise.resolve(undefined);
    return new Promise(resolve=>{
      const {port1,port2}=new MessageChannel();
      const finish=(value?:R)=>{clearTimeout(timer);port1.close();resolve(value);};
      const timer=setTimeout(()=>finish(),limit);
      port1.onmessage=e=>finish(e.data);
      try {w.postMessage(request,[port2]);}
      catch {finish();}
    });
  }
  reset() {
    this.epoch++;
    this.lane = undefined; this.street = ''; this.route = [];
    this.timer = this.populationAt = this.gpsAt = -1e4;
  }
  step(dt:number, pos:Pose, driving:boolean, target:Site|null) {
    this.now += dt;
    if (!this.worker && this.now >= this.retryAt && navigator.onLine!==false) this.start();
    if (!this.worker) return;
    if (this.pending && this.now - this.sentAt > 40) { this.fail(); return; }
    if (this.dest?.x !== target?.x || this.dest?.z !== target?.z || driving !== this.driving) {
      this.gpsAt = this.timer = -1e4;
      this.epoch++; this.route = []; this.dest = target && {x:target.x,z:target.z}; this.driving = driving;
    }
    if (this.pending || this.now < this.timer) return;
    const dist = Math.hypot(pos.x-this.sample.x,pos.z-this.sample.z);
    const population = this.now - this.populationAt > 2.8 || dist > 38;
    const route = !!target && (this.now - this.gpsAt > (driving ? 1.1 : 2.4) || dist > 38);
    if (population) { this.populationAt=this.now; this.sample = {x:pos.x,z:pos.z}; }
    this.asked = route;
    if (route) this.gpsAt = this.now;
    this.timer = this.now + (driving ? .36 : .75);
    this.sentAt = this.now;
    this.pending = true;
    const {x,y,z,yaw} = pos;
    this.worker.postMessage({kind:'query',pos:{x,y,z,yaw},epoch:this.epoch,population,route,driving,target:this.dest} satisfies NavRequest);
  }
  dispose() { this.worker?.terminate(); this.worker=undefined;this.ready=false; }
}
