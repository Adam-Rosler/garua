import * as THREE from 'three';
import { loadGBin, loadJSON, type GBin } from '../core/gbin';
import { TILE, tidx, tidxAt, tileOf, tname } from '../world/stream/grid';
import { BASE, Materials } from './world/materials';
import { Places } from './world/places';
import { District, districtKey } from './world/district';
import { street, type StreetFloor } from './world/ground';
import { Batch, staticMesh } from './world/geometry';
import { building, footprint, type Block } from './world/buildings';
import { Obstacles } from './world/collision';
import { Furniture, type PropData } from './world/props';
import { Signs } from './world/signs';
import { addressLayer } from '../core/addressLayer';
import { locateBay, type Bay } from './showroom/location';

interface Tile {
  tx: number; tz: number;
  group: THREE.Group;
  buildings: Block[];
  ground: StreetFloor;
  props: Furniture | null;
  signs: Signs;
  facade?:{dispose():void};
  bay?: Bay;
}

function distance(x: number,z: number,tx: number,tz: number) {
  return Math.hypot(Math.max(0,Math.abs(x-(tx+.5)*TILE)-64),Math.max(0,Math.abs(z-(tz+.5)*TILE)-64));
}

type Target = { tx: number; tz: number; id: number; d: number };

function around(x: number,z: number,r: number) {
  const result: Target[]=[];
  for(let tz=tileOf(z-r);tz<=tileOf(z+r);tz++)for(let tx=tileOf(x-r);tx<=tileOf(x+r);tx++) {
    const id=tidx(tx,tz),d=distance(x,z,tx,tz);
    if(id>=0&&d<=r)result.push({id,tx,tz,d});
  }
  return result.sort((a,b)=>a.d-b.d);
}

/** Local city stream. A focus change invalidates stale waiters. GPU resources
 * belong to their tile or district and are released when it leaves the ring. */
export class MobileWorld {
  private group = new THREE.Group();
  private mats = new Materials();
  private obstacles = new Obstacles();
  private places = new Places(this.group,this.mats,this.obstacles);
  private tiles = new Map<number,Tile>();
  private districts = new Map<string,District>();
  private loading = new Map<number,Promise<void>>();
  private loadingDistrict = new Map<string,Promise<District>>();
  private retry = new Map<number|string,{at:number;delay:number}>();
  private order: Target[]=[];
  private horizon: Target[]=[];
  private bank?: Promise<GBin>;
  private grid!: GBin;
  private boot?: Promise<void>;
  private x=0;
  private z=0;
  private lastX=Infinity;
  private lastZ=Infinity;
  private generation=0;
  private cancel?: ()=>void;
  private dead=false;
  private started=false;
  private tick=0;
  private dirty=true;
  private quality=1;
  // A live show borrows just the streamed city in its own lens and light.
  *signalHeads() {
    for(const tile of this.tiles.values())if(tile.props?.heads.length)
      for(const h of tile.props.heads)if(h.active)yield h;
  }
  get scenery(){return this.group;}
  // Street shadows are shader uniforms outside the scene's material maps.
  releaseShadows(){for(const d of this.districts.values())d.releaseShadow();}
  /** tile that holds the model car shop, wherever the city data has it */
  private shopTile=-1;
  get collection(){return this.tiles.get(this.shopTile)?.bay;}

  constructor(scene: THREE.Object3D) {
    this.group.name='Miraflores';
    scene.add(this.group);
  }

  /** A smaller ring and cheaper close detail leave room for traffic and actors
   * on low-power phones. Navigation and collision always use the full data. */
  setQuality(value: number) {
    const level=value<=0?0:value>=2?2:1;
    if(this.quality===level)return;
    this.quality=level;
    this.lastX=Infinity;
    // Keep nearby signs sharp and release distant canvases on slower phones.
    if(!level)for(const t of this.tiles.values()) {
      if(distance(this.x,this.z,t.tx,t.tz)>=48)t.signs.dispose();
    }
  }

  private async init() {
    // Request the shared models now, without holding the first tile requests
    // until all the foliage arrives on a slow connection.
    void this.models();
    const [grid]=await Promise.all([loadGBin(BASE+'grid.gbin',100),this.places.load()]);
    this.grid=grid;
  }

  private models() {
    if(this.bank)return this.bank;
    const task=loadGBin(BASE+'props.gbin',80);
    this.bank=task;
    void task.catch(()=>{if(this.bank===task)this.bank=undefined;});
    return task;
  }

  async focus(x: number,z: number): Promise<void> {
    if(this.dead)return;
    const center=tidxAt(x,z);
    if(center<0)throw new RangeError('Outside the city');
    this.cancel?.();
    const generation=++this.generation;
    const cancelled=new Promise<void>(resolve=>this.cancel=resolve);
    this.x=x;this.z=z;
    this.started=false;
    this.plan();
    const work=async()=>{
      this.boot??=this.init().catch(e=>{this.boot=undefined;throw e;});
      // Observe both promises immediately so that an early texture failure
      // during a slow grid request cannot trigger an unhandled rejection.
      const textures=this.mats.prepare();
      void textures.catch(()=>{});
      await this.boot;
      if(this.dead||generation!==this.generation)return;
      const initial=this.order.filter(t=>t.d<=(this.quality===0?80:92));
      const places=this.places.focus(x,z);
      void places.catch(()=>{});
      const attempt=(list: Target[])=>Promise.all(list.map(t=>
        this.request(t,100).then(()=>null,error=>({t,error}))
      ));
      let misses=(await attempt(initial)).filter((r): r is {t:Target;error:unknown}=>r!==null);
      if(this.dead||generation!==this.generation)return;
      if(misses.length) {
        await new Promise(resolve=>setTimeout(resolve,350));
        if(this.dead||generation!==this.generation)return;
        misses=(await attempt(misses.map(m=>m.t))).filter((r): r is {t:Target;error:unknown}=>r!==null);
        if(this.dead||generation!==this.generation)return;
      }
      await Promise.all([places,textures]);
      if(this.dead||generation!==this.generation)return;
      if(misses.length) {
        const core=misses.find(m=>m.t.id===center);
        if(core || misses.length*2>=initial.length) throw (core??misses[0]).error;
        for(const {t,error} of misses)this.failed(t.id,error);
      }
      for(const t of initial) {
        const tile=this.tiles.get(t.id);
        if(tile)this.detail(tile);
      }
      this.shadows(true);
      this.started=true;
      this.reveal();
    };
    await Promise.race([work(),cancelled]);
  }

  private plan() {
    const {x,z}=this;
    this.lastX=x;this.lastZ=z;
    this.order=around(x,z,this.quality===0?113:this.quality===2?170:152);
    this.horizon=around(x,z,280);
    for(const [i,tile] of this.tiles) {
      if(distance(x,z,tile.tx,tile.tz)>this.retention)this.release(i,tile);
    }
    for(const [key,d] of this.districts) {
      if(!this.keep(d.x,d.z)){
        d.dispose();this.districts.delete(key);
      }
    }
    this.dirty=true;
  }

  private get retention() { return this.quality===0?148:this.quality===2?218:201; }

  private keep(x: number,z: number) {
    return Math.hypot(Math.max(0,Math.abs(x+256-this.x)-256),Math.max(0,Math.abs(z+256-this.z)-256))<356;
  }

  private district(tx: number,tz: number,priority: number): Promise<District> {
    const x=tx*TILE,z=tz*TILE,key=districtKey(x,z);
    const active=this.districts.get(key);
    if(active)return Promise.resolve(active);
    const pending=this.loadingDistrict.get(key);
    if(pending)return pending;
    const task=District.load(x,z,this.mats,priority).then(d=>{
      if(this.dead||!this.keep(d.x,d.z)){d.dispose();return d;}
      d.mesh.visible=false;
      this.group.add(d.mesh);
      this.districts.set(key,d);
      this.retry.delete(key);
      this.dirty=true;
      return d;
    }).finally(()=>this.loadingDistrict.delete(key));
    this.loadingDistrict.set(key,task);
    return task;
  }

  private request(t: Target,priority: number) {
    if(this.tiles.has(t.id))return Promise.resolve();
    const pending=this.loading.get(t.id);
    if(pending)return pending;
    const task=this.loadTile(t,priority).finally(()=>this.loading.delete(t.id));
    this.loading.set(t.id,task);
    return task;
  }

  private async loadTile({tx,tz,id}: Target,priority: number) {
    const key=tname(tx,tz),flags=this.grid.arr.tiles[id];
    const [data,records,props,d,models]=await Promise.all([
      loadGBin('data/ground/'+key+'.gbin',priority),
      flags&1 ? loadJSON<any[]>('data/bldg/'+key+'.json',priority) : [],
      flags&2 ? loadJSON<PropData>('data/props/'+key+'.json',priority) : null,
      this.district(tx,tz,priority),
      flags&2 ? this.models() : null,
    ]);
    if(this.dead || distance(this.x,this.z,tx,tz)>this.retention)return;
    const {geometry,floor}=street(data,this.grid.arr.a);
    const group=new THREE.Group();
    group.name='Block '+key;
    const ground=floor!;
    const at=(x: number,z: number) => {
      const y=ground.at(x,z);
      if(Number.isFinite(y))return y;
      const district=this.districts.get(districtKey(x,z))??d;
      return district.height(x,z)+.15;
    };
    const paving=staticMesh(geometry,d.street);
    paving.name='Pavement';
    group.add(paving);
    const batch=new Batch(),signs=new Signs(addressLayer);
    const buildings=records.map(footprint);
    for(const b of records)building(batch,b,at,signs);
    if(batch.idx.length){
      const mesh=staticMesh(batch.geometry(),this.mats.walls);
      mesh.name='Buildings';
      group.add(mesh);
    }
    const tile: Tile={tx,tz,ground,group,buildings,signs,props:props?new Furniture(models!,props,at,signs,key):null};
    for(const b of buildings)this.obstacles.index(b,true);
    tile.props?.index(this.obstacles,true);
    this.tiles.set(id,tile);
    this.retry.delete(id);
    const bay=tile.bay=locateBay(records,at);
    if(bay){
      this.shopTile=id;
      void import('./showroom/front').then(({windowDisplay})=>{
        if(this.tiles.get(id)===tile)tile.facade=windowDisplay(group,bay);
      }).catch(()=>{/* Basic shop signs and both doors remain usable offline. */});
    }
    this.group.add(group);
    this.detail(tile);
    this.dirty=true;
  }

  private detail(tile: Tile) {
    const d=distance(this.x,this.z,tile.tx,tile.tz);
    const limit=this.quality===0?48:73;
    if(d<limit)tile.signs.build(tile.group);
    else if(d>limit+28)tile.signs.dispose();
    tile.props?.update(this.x,this.z,tile.group,this.mats.objects,this.quality);
  }

  private release(i: number,t: Tile) {
    t.group.removeFromParent();
    for(const b of t.buildings)this.obstacles.index(b,false);
    t.props?.index(this.obstacles,false);
    t.signs.dispose(); t.props?.dispose();t.facade?.dispose();
    for(const child of t.group.children)if(child instanceof THREE.Mesh)child.geometry.dispose();
    this.tiles.delete(i);
  }

  private shadows(force=false) {
    const local=this.mats.local;
    if(!local.begin(this.x,this.z,force))return;
    for(const t of this.tiles.values())if(distance(this.x,this.z,t.tx,t.tz)<90)t.props?.shadows(local);
  }

  private reveal() {
    this.dirty=false;
    for(const district of this.districts.values())district.reveal(this.x,this.z,this.tiles);
  }

  private failed(id: number|string,error: unknown) {
    if(!this.dead) {
      const delay=Math.min(60000,(this.retry.get(id)?.delay??2000)*2);
      this.retry.set(id,{at:performance.now()+delay,delay});
      console.warn('[mobile] Waiting for a map tile',id,error);
    }
  }

  update(x: number,z: number,_dt: number): void {
    if(!this.started||this.dead)return;
    this.x=x;this.z=z;
    if((x-this.lastX)**2+(z-this.lastZ)**2>36)this.plan();
    const now=performance.now();
    if(this.loading.size<3) {
      const t=this.order.find(t=>!this.tiles.has(t.id)&& !this.loading.has(t.id) && (this.retry.get(t.id)?.at??0)<=now);
      if(t)void this.request(t,t.d<65?75:25).catch(e=>this.failed(t.id,e));
    }
    if(this.loadingDistrict.size<2)for(const t of this.horizon) {
      const key=districtKey(t.tx*TILE,t.tz*TILE);
      if(this.districts.has(key)||this.loadingDistrict.has(key)||(this.retry.get(key)?.at??0)>now)continue;
      void this.district(t.tx,t.tz,10).catch(e=>this.failed(key,e));
      break;
    }
    this.places.update(x,z);
    this.shadows();
    // Spread scenery changes over several frames when driving through a garden.
    const tick=this.tick++%6;
    for(const [i,tile] of this.tiles)if(i%6===tick)this.detail(tile);
    if(this.dirty)this.reveal();
  }

  ready(x: number,z: number): boolean {
    if(!this.started||this.dead||!this.tiles.has(tidxAt(x,z)))return false;
    const west=tileOf(x-11),east=tileOf(x+11),south=tileOf(z+11);
    for(let j=tileOf(z-11);j<=south;j++)for(let i=west;i<=east;i++) {
      const key=tidx(i,j);
      if(key>=0&&!this.tiles.has(key))return false;
    }
    return this.places.ready(x,z);
  }

  height(x: number,z: number,hint?: number): number {
    const floor=this.tiles.get(tidxAt(x,z))?.ground;
    const y=floor?.at(x,z);
    if(Number.isFinite(y))return this.places.height(x,z,y!,hint,false);
    const fallback=this.districts.get(districtKey(x,z))?.height(x,z)??hint??0;
    return this.places.height(x,z,fallback,hint,!!floor);
  }

  buildingsNear(x: number,z: number,radius: number): any[] {
    const output:any[]=[];
    for(const tile of this.tiles.values()) {
      if(distance(x,z,tile.tx,tile.tz)>radius+120)continue;
      for(const b of tile.buildings) {
        const dx=Math.max(0,b.x0-x,x-b.x1),dz=Math.max(0,b.z0-z,z-b.z1);
        if(dx*dx+dz*dz<=radius*radius)output.push(b.record);
      }
    }
    return output;
  }

  roadway(x: number,z: number): boolean {
    const floor=this.tiles.get(tidxAt(x,z))?.ground;
    return !!floor && Number.isFinite(floor.at(x,z)) && floor.last>=1 && floor.last<=3;
  }

  blocked(x: number,z: number,radius: number,y?: number): boolean {
    return this.obstacles.blocked(x,z,radius,y);
  }

  nearestOpen(x: number,z: number,radius=.55,level?:number): {x: number;z: number} {
    const safe=(u: number,v: number) => {
      if(!this.ready(u,v))return false;
      const y=this.height(u,v,level);
      if(y<=.05||this.blocked(u,v,radius,y))return false;
      for(const s of [-1,1]){
        if(Math.abs(this.height(u+radius*s,v,y)-y)>.73 || Math.abs(this.height(u,v+radius*s,y)-y)>.73)return false;
      }
      return true;
    };
    if(safe(x,z))return {x,z};
    for(let r=.6;r<=90;r+=r<10?.6:1.5) {
      const count=Math.min(132,Math.ceil(r*6+8));
      for(let i=0;i<count;i++){
        const a=i*Math.PI*2/count,u=x+r*Math.cos(a),v=z+r*Math.sin(a);
        if(safe(u,v))return {x:u,z:v};
      }
    }
    return {x,z};
  }

  dispose() {
    if(this.dead)return;
    this.dead=true;
    this.cancel?.();
    this.group.removeFromParent();
    this.places.dispose();
    for(const [i,t] of this.tiles)this.release(i,t);
    for(const d of this.districts.values())d.dispose();
    this.districts.clear();
    this.bank=undefined;
    this.mats.dispose();
  }
}
