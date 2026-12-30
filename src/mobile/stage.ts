import * as T from 'three';
import type { MobileAnimal,MobileModels,MobilePerson } from './models';
import type { MobileWorld } from './world';
import type { Beat,Speech } from './story';
import type { Phone } from './entry';
import type { Pose,Site } from './navigation';
import { aim,distance } from './streets';
import { Evidence } from './evidence';

export class Conversation {
  private label=document.createElement('div');
  private queue:Speech[]=[];
  private duration=0;
  private skip=()=>this.next();
  private playing=false;
  private pending?:Speech;
  get speaking(){return !!this.pending;}
  constructor(private phone:Phone) {
    this.label.className='ph-speech';
    this.label.hidden=true;
    this.label.setAttribute('role','status');
    phone.view.append(this.label);
    this.label.addEventListener('click',this.skip);
  }
  enqueue(lines:Speech[]) {
    this.queue.push(...lines);
    if(!this.pending)this.next();
  }
  private next() {
    this.phone.audio.stopVoice();
    const l=this.pending=this.queue.shift();
    this.label.hidden=!l || !this.playing;
    if (!l) return;
    const speaker=document.createElement('b');
    speaker.textContent=l.speaker;
    const arrow=document.createElement('span');
    arrow.className='ph-next';arrow.textContent='›';arrow.setAttribute('aria-hidden','true');
    this.label.replaceChildren(speaker,document.createTextNode(l.text),arrow);
    this.duration=Math.min(12,Math.max(2.45,l.text.length*.057+.65));
    if(this.phone.profile.sound&&(l.clip||l.barrio))void this.voice(l);
  }
  private async voice(line:Speech) {
    try {
      const clip=line.clip??(await (await import('./story/voice')).voices()).get(line.barrio!);
      if(!clip||this.pending!==line||!this.phone.profile.sound)return;
      const duration=await this.phone.audio.voice(clip);
      if(this.pending===line)this.duration=Math.max(this.duration,duration+.22);
    } catch {
      // Changing networks can also interrupt the optional voice index.
    }
  }
  suspend(paused:boolean) {
    this.playing=!paused;
    this.label.hidden=paused || !this.pending;
  }
  update(dt:number){if(this.pending && (this.duration-=dt)<=0)this.next();}
  clear(){this.queue=[];this.next();}
  dispose(){this.clear();this.label.removeEventListener('click',this.skip);this.label.remove();}
}

// City navigation remains in 3D and disappears behind buildings as expected.
export class Stage {
  private evidence:Evidence;
  private ringMat=new T.MeshBasicMaterial({color:0xffc649,transparent:true,opacity:.81,side:T.DoubleSide,depthWrite:false});
  private arrowMat=new T.MeshBasicMaterial({color:0xffb014});
  private arrow=new T.Mesh(new T.ConeGeometry(.125,.21,5).rotateZ(Math.PI),this.arrowMat);
  private ring=new T.Mesh(new T.RingGeometry(.91,1,40).rotateX(-Math.PI/2),this.ringMat);
  private clock=0;
  private actor?:MobilePerson|MobileAnimal;
  private at?:Beat;
  private pets:{model:MobileAnimal;x:number;z:number;phase:number;kind:'cat'|'dog'}[]=[];
  constructor(private group:T.Group,private world:MobileWorld,private models:MobileModels) {
    this.evidence=new Evidence(group,world);
    group.add(this.ring,this.arrow);
    this.ring.visible=this.arrow.visible=false;
  }
  private spawnPet(x:number,z:number,kind:'cat'|'dog',phase:number) {
    const model=this.models.animal(kind);
    this.group.add(model.root);
    this.pets.push({model,x,z,phase,kind});
  }
  update(dt:number,p:Pose,target:Site|null,beat?:Beat,speaker?:Beat) {
    // The next checkpoint is saved as soon as the player interacts. Keep
    // the current actor and set dressing alive until the conversation ends.
    if(speaker)target=beat=speaker;
    this.evidence.update(dt,p,target,beat);
    this.clock+=dt;
    const d=target?distance(p,target):Infinity;
    const near=!!target && d<104 && this.world.ready(target.x,target.z);
    this.arrow.visible=this.ring.visible=near&&!speaker;
    if(target&&this.ring.visible) {
      const y=beat?.elevation??this.world.height(target.x,target.z);
      const scale=Math.max(1,d*.048);
      this.arrow.position.set(target.x,y+2.46+Math.sin(this.clock*3)*.095,target.z);
      this.arrow.scale.setScalar(scale);this.arrow.rotation.y=this.clock;
      this.ring.position.set(target.x,y+.09,target.z);
      this.ring.scale.setScalar((beat?.kind==='drive'||beat?.kind==='stop'?3.2:1.25)+Math.sin(this.clock*3)*.06);
      this.arrow.visible=d>2.55;
    }
    if(this.at!==beat || !near) {this.actor?.dispose();this.at=undefined;this.actor=undefined;}
    if(beat && beat.actor!==undefined && target?.x===beat.x && near) {
      if(!this.actor) {
        this.at=beat;
        this.actor=typeof beat.actor==='number'?this.models.person(beat.actor):this.models.animal(beat.actor);
        const q=this.world.nearestOpen(beat.x,beat.z,.35);
        this.actor.root.position.set(q.x,this.world.height(q.x,q.z)+.012,q.z);
        this.group.add(this.actor.root);
      }
      this.actor.root.rotation.y=aim(beat,p);
      if(typeof beat.actor==='number')(this.actor as MobilePerson).update(dt,0,'idle');
      else (this.actor as MobileAnimal).update(dt,0,true);
    }
    // The park cats and a strolling dog. Recycle their rigs when leaving town.
    if(Math.hypot(p.x+100,p.z+30)<143) {
      if(!this.pets.length) {
        this.spawnPet(-165.35,-48.40,'cat',1);
        this.spawnPet(-142.4,-40.4,'dog',2);
        this.spawnPet(-60,-9,'cat',3);
        this.spawnPet(-64,-12.7,'cat',5);
      }
      for(const pet of this.pets) {
        const dog=pet.kind==='dog',r=dog?3.65:pet.phase===1?.12:1.16,t=this.clock*(dog?.285:.39)+pet.phase;
        const x=pet.x+r*Math.cos(t),z=pet.z+r*Math.sin(t);
        pet.model.root.visible=this.world.ready(x,z)&&Math.hypot(p.x-x,p.z-z)<54;
        if(!pet.model.root.visible)continue;
        pet.model.root.position.set(x,this.world.height(x,z)+.015,z);
        pet.model.root.rotation.y=r<.2?aim(pet,p):-t;
        pet.model.update(dt,r<.2?0:dog?1.04:.48,r<.2);
      }
    } else if(this.pets.length) {for(const pet of this.pets) pet.model.dispose();this.pets=[];}
  }
  dispose() {
    this.evidence.dispose();
    this.actor?.dispose();
    for(const p of this.pets)p.model.dispose();
    for(const m of [this.ring,this.arrow]){m.removeFromParent();m.material.dispose();m.geometry.dispose();}
  }
}
