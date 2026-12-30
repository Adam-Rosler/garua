// Lightweight traffic-light controller for the mobile client, built directly on the
// existing Miraflores signal plans (public/data/net/signals.json + src/ai/nav/signals.ts).
// Mobile roads.gbin shares the exact 43,116 lane IDs of desktop roads.gbin, so every
// signalized lane maps 1:1 to its (junction, group) phase without spatial guesswork.
import * as T from 'three';
import type { MobileWorld } from './world';
import { loadJSON } from '../core/gbin';
import { S_AMBER, S_GREEN, S_OFF, S_RED, Signals, type SigHead, type SigJunction, type VehState } from '../ai/nav/signals';

export { S_AMBER, S_GREEN, S_OFF, S_RED };

// Lens pivots in models/props_custom/manifest.json, in red/amber/green order.
// The furniture bake retains the dark housing and visors. Put a single lit
// disc just in front of the active lens, using that same prop's tile and LOD.
const sockets:Record<string,number[][]>={
  traffic_light_pole:[[0,3.70,.09],[0,3.35,.09],[0,3,.09]],
  traffic_light_head:[[0,3.70,.50],[0,3.35,.50],[0,3,.50]],
  traffic_light_mast:[[4.75,5.48,.14],[4.75,5.13,.14],[4.75,4.78,.14]],
  traffic_light_beam:[[-2.93,5.62,.15],[-2.58,5.62,.15],[-2.23,5.62,.15]],
};
const colors=[0xff2718,0xffac0c,0x20ff82].map(c=>new T.Color(c));

export class MobileSignals {
  private readonly byProp=new Map<string,SigHead>();
  private lamps?:T.InstancedMesh<T.CircleGeometry,T.MeshBasicMaterial>;
  private readonly transform=new T.Matrix4();
  private nextRefresh=0;
  show(world:MobileWorld) {
    if(!this.sig||this.elapsed<this.nextRefresh)return;
    this.nextRefresh=this.elapsed+.08;
    if(!this.lamps) {
      this.lamps=new T.InstancedMesh(new T.CircleGeometry(.119,12),new T.MeshBasicMaterial({toneMapped:false}),128);
      this.lamps.name='Vehicle signals';
      this.lamps.frustumCulled=false;
      world.scenery.add(this.lamps);
    }
    const lamps=this.lamps;
    let n=0;
    for(const p of world.signalHeads()){
      const h=this.byProp.get(p.head!);
      if(!h)continue;
      const i=this.sig.group(h.junction,h.group)-1;
      const at=sockets[h.type]?.[i];
      if(!at)continue;
      const [x,y,z]=at,s=p.scale;
      this.transform.set(p.c*s,0,p.s*s,p.x+s*(p.c*x+p.s*(z+.016)),
        0,s,0,p.y+s*y,-p.s*s,0,p.c*s,p.z+s*(p.c*(z+.016)-p.s*x),0,0,0,1);
      lamps.setMatrixAt(n,this.transform);
      lamps.setColorAt(n++,colors[i]);
      if(n===lamps.instanceMatrix.count)break;
    }
    lamps.count=n;
    lamps.instanceMatrix.needsUpdate=true;
    if(lamps.instanceColor)lamps.instanceColor.needsUpdate=true;
  }
  dispose(){
    const lamps=this.lamps;
    if(!lamps)return;
    lamps.removeFromParent(); lamps.geometry.dispose(); lamps.material.dispose(); lamps.dispose();
    this.lamps=undefined;
  }

  private sig: Signals | null = null;
  private readonly laneGroup = new Map<number, [number, number]>();
  private loading = false;
  private failedAt = -1e9;
  private elapsed = 0;

  constructor(data?: { junctions: SigJunction[]; heads: SigHead[] }) {
    if (data) this.install(data);
  }

  get ready(): boolean {
    return this.sig !== null;
  }

  get time(): number {
    return this.sig?.time ?? this.elapsed;
  }

  install(data: { junctions: SigJunction[]; heads: SigHead[] }) {
    const sig = new Signals(data);
    sig.setTime(this.elapsed);
    this.sig = sig;
    this.byProp.clear();
    for(const h of sig.heads)if(h.kind==='vehicle')this.byProp.set(h.tile+'/'+h.prop,h);
    this.laneGroup.clear();
    for (let j = 0; j < sig.J.length; j++) {
      const groups = sig.J[j].groups;
      for (let g = 0; g < groups.length; g++) {
        const lanes = groups[g].lanes;
        for (let k = 0; k < lanes.length; k++) {
          this.laneGroup.set(lanes[k], [j, g]);
        }
      }
    }
  }

  /** Lazily fetch the shared signal plans without blocking mobile startup. */
  ensureLoaded() {
    if (this.sig || this.loading || this.elapsed - this.failedAt < 15) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    this.loading = true;
    void loadJSON('data/net/signals.json', 2)
      .then(data => {
        if (!data?.junctions || !data.heads) throw Error('Missing traffic signal plan');
        this.install(data);
      })
      .catch(() => {
        this.failedAt = this.elapsed;
      })
      .finally(() => {
        this.loading = false;
      });
  }

  step(dt: number) {
    this.elapsed += dt;
    if (this.sig) this.sig.step(dt);
    else this.ensureLoaded();
  }

  /** Live lamp state for a signalized approach lane ID (S_GREEN / S_AMBER / S_RED / S_OFF). */
  stateOfLane(lane: number): VehState {
    const sig = this.sig;
    if (!sig) return S_OFF;
    const ref = this.laneGroup.get(lane);
    if (!ref) return S_OFF;
    return sig.group(ref[0], ref[1]);
  }
}
