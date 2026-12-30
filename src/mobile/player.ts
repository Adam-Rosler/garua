import {SPRING} from '../game/live/sabor/food';
import * as T from 'three';
import type { MobilePerson } from './models';
import type { Action } from './models/motion';
import type { TravelSurface } from './world/surface';
import type { MobileInput } from './hud';
import type { Pose } from './navigation';
import type { Sound } from './audio';
import { Stunt } from '../vehicles/street';
import { type Car, type TargetLock, Streets } from './streets';
import { clamp,delta,lerp,smooth } from './graphics';
import type { Held } from './arms';
import { within, type Skill } from './profile';
import {
  HIT_TIME, KILL_TIME, SERVICE_MAG, MAX_9MM, ammoAdvice, canReload, reloadCapacity, transferAmmo,
  type AmmoAdvice,
} from '../combat/magazine';

export type Wall = (x:number,z:number,r:number)=>boolean;
export type WeaponId = 'fists'|'bat'|'stun'|'pistol';
export type ReverseState = 'off'|'ready'|'active';
export type HitKind = 'hit'|'ko'|'stun';
export type ReloadResult = 'started'|'full'|'empty'|'busy'|'unavailable';

export const WEAPON_ORDER:readonly WeaponId[] = ['fists','bat','stun','pistol'];
export const PISTOL_MAG = SERVICE_MAG;
export const PISTOL_RESERVE_START = PISTOL_MAG * 4;
export const PISTOL_RESERVE_MAX = MAX_9MM;
export const PISTOL_RELOAD_SECS = 1.35;
export const WEAPON_RANGE:Record<WeaponId,{range:number;cone:number;ranged:boolean}> = {
  fists:{range:2.05,cone:1.28,ranged:false},
  bat:{range:2.65,cone:1.45,ranged:false},
  stun:{range:9.5,cone:.48,ranged:true},
  pistol:{range:22,cone:.36,ranged:true},
};

export function weaponLabel(id:WeaponId,es:boolean,short=false):string {
  switch(id) {
    case 'bat': return es?'Bate':'Bat';
    case 'stun': return short?(es?'Aturd.':'Stun'):(es?'Aturdidor':'Stun gun');
    case 'pistol': return short?'9mm':(es?'Cernícalo 9':'Cernícalo 9mm');
    default: return es?'Puños':'Fists';
  }
}

export class Driver {
  readonly pos:Pose={x:0,y:0,z:0,yaw:0};
  car?:Car;
  health=1;
  speed=0;
  jumpHeight=0;
  skid=false;
  waiting=false;
  /** A street scene's pose for a player who stands still. */
  gesture?:Action;
  /** Something heavy in both arms slows the walk. */
  burden=1;
  /** Seconds with energy left from the last meal: a little faster. Same rule as on the desktop. */
  energy=0;
  /** Origin talent: agile (quick feet) or focus (calm at the wheel). */
  skill:Skill='none';
  private nudge?:{yaw:number;left:number};
  /** Seconds with a car standing on the player, and the free spot they are pushed to. */
  private under=0;
  private aside?:{x:number;z:number};
  reverseState:ReverseState='off';
  weapon:WeaponId='fists';
  ammo=PISTOL_MAG;
  reserve=PISTOL_RESERVE_START;
  bloom=0;
  hitSeq=0;
  hitKind:HitKind='hit';
  hitTimer=0;
  private jumpTime=0;
  private strike=0;
  private sparring=false;
  private cooldown=0;
  private lastImpact=0;
  private steer=0;
  private velocity={x:0,z:0};
  private canReverse=0;
  private rollSign=1;
  private wasReversing=false;
  private reverseBeep=0;
  private weaponCooldown=0;
  private reloadTimer=0;
  /** What the hand shows. The body puts it there, see arms.ts. */
  readonly held:Held={weapon:'fists',shots:0,speed:0};
  private inSights=0;
  private armed=false;
  constructor(public model:MobilePerson,private world:TravelSurface, private streets:Streets,
    private sound:Sound,private harm:(damage:number)=>void,private crime:()=>void) {
    streets.impact=speed=>this.impact(speed);
    this.footing(model);
  }
  /** Each foot looks for its own step and kerb. */
  private footing(actor:MobilePerson) {
    if(actor.motion)actor.motion.ground=(x,z,hint)=>this.world.height(x,z,hint);
  }
  private impact(speed:number) {
    if(this.lastImpact>0||speed<=3.6)return;
    this.lastImpact=.5;
    void this.sound.play('crash_medium_1',clamp(speed/15,.35,.95));
    if(speed>9)this.harm(Math.min(.43,(speed-7)*.014)*(this.skill==='focus'?.72:1));
  }
  setSkill(skill:Skill) { this.skill=skill; }
  changeLead(actor:MobilePerson) {
    const old=this.model;
    actor.root.position.copy(old.root.position);
    actor.root.quaternion.copy(old.root.quaternion);
    actor.root.visible=old.root.visible;
    old.root.parent?.add(actor.root);
    this.model=actor;
    this.footing(actor);
    old.dispose();
  }
  get striking(){return this.strike>0||this.jumpTime>0;}
  get reloading(){return this.reloadTimer>0;}
  get reloadProgress(){return this.reloadTimer>0 ? clamp(1-this.reloadTimer/PISTOL_RELOAD_SECS,.01,1) : 0;}
  get ammoState():AmmoAdvice{return this.weapon==='pistol' ? ammoAdvice(this.ammo,PISTOL_MAG,this.reserve,this.reloading,false) : '';}
  resupply() {
    this.reloadTimer=0;
    this.ammo=PISTOL_MAG;
    this.reserve=Math.min(PISTOL_RESERVE_MAX,Math.max(this.reserve,PISTOL_RESERVE_START));
  }
  reload():ReloadResult {
    if(this.car || this.weapon!=='pistol') return 'unavailable';
    if(this.reloadTimer>0) return 'busy';
    const cap=reloadCapacity(PISTOL_MAG,this.ammo,false,this.ammo===0);
    if(this.ammo>=cap) return 'full';
    if(!canReload(this.ammo,cap,this.reserve)) return 'empty';
    this.reloadTimer=PISTOL_RELOAD_SECS;
    this.sound.cue('reload');
    return 'started';
  }
  peekTarget(heading:number,indoor=false):TargetLock|null {
    if(this.car || indoor || typeof this.streets.peekTarget!=='function') return null;
    const spec=WEAPON_RANGE[this.weapon];
    const yaw=spec.ranged ? heading : this.pos.yaw;
    const lock=this.streets.peekTarget({x:this.pos.x,y:this.pos.y,z:this.pos.z,yaw},spec.range,spec.cone);
    if(lock)this.inSights=.4;
    return lock;
  }
  private recordHit(kind:HitKind) {
    this.hitSeq++;
    this.hitKind=kind;
    this.hitTimer=kind==='ko' ? KILL_TIME : HIT_TIME;
    this.sound.cue('hit');
  }
  reset(p:Pose) {
    Object.assign(this.pos,p);
    this.model.root.rotation.set(0,p.yaw,0);
    this.jumpTime=this.jumpHeight=this.strike=this.speed=this.steer=this.canReverse=0;
    this.sparring=false;
    this.hitTimer=this.bloom=this.weaponCooldown=this.reloadTimer=0;
    this.nudge=this.aside=undefined;this.under=0;
    this.velocity.x=this.velocity.z=0;
    this.rollSign=1; this.skid=false;
    this.reverseState='off'; this.wasReversing=false; this.reverseBeep=0;
  }
  enter(c:Car) {
    this.streets.take(c);
    this.car=c;
    this.reset({x:c.x,y:c.y,z:c.z,yaw:c.yaw});
    this.reverseState='ready';
    this.model.root.visible=!!c.stunt;
    this.syncProp();
    if(!c.stunt)void this.sound.play('cardoor_close_2');
  }
  exit() {
    const car=this.car;
    if(!car) return false;
    const q=this.streets.exitPoint(car);
    if(!q) return false;
    this.streets.drop(car);car.model.root.visible=true;
    this.car=undefined;
    this.reset(q);this.model.root.visible=true;
    this.syncProp();
    if(!car.stunt)void this.sound.play('cardoor_close_2',.85,.91);
    return true;
  }
  /** A quick side step, stopped by the same walls and cars as any other. */
  shove(yaw:number,metres:number){this.nudge={yaw,left:metres};}
  jump() {
    if(!this.car && this.jumpTime<=0 && this.strike<=0) this.jumpTime=.78;
  }
  cycleWeapon():WeaponId {
    const idx=(WEAPON_ORDER.indexOf(this.weapon)+1)%WEAPON_ORDER.length;
    this.strike=this.bloom=this.hitTimer=0;
    this.weapon=WEAPON_ORDER[idx];
    this.reloadTimer=0;
    this.weaponCooldown=Math.min(this.weaponCooldown,.12);
    return this.weapon;
  }
  gear(weapon:WeaponId){
    this.weapon=weapon;this.reloadTimer=this.strike=this.bloom=this.hitTimer=0;
  }
  // Story duels have their own, non-lethal resolution and must never turn
  // an unrelated passing pedestrian into a combatant.
  spar(yaw:number){
    this.pos.yaw=yaw;
    if(this.weapon!=='fists')this.gear('fists');
    const fired=this.attack(yaw,true).fired;
    if(fired)this.sparring=true;
    return fired;
  }
  /** A vehicle takes both hands: the weapon is away at once, also for a rider who stays visible. On foot the next step draws it again. */
  private syncProp() {
    this.armed=false;
    if(this.car)for(const dt of [1,1])this.model.hold?.(dt,{...this.held,busy:true});
  }
  attack(heading?:number,indoor=false):{fired:boolean;reloading?:boolean;empty?:boolean;hit?:boolean;hitKind?:HitKind} {
    if(this.car || this.jumpTime>0) return {fired:false};
    if(this.weapon==='fists' || this.weapon==='bat') {
      if(this.strike>0) return {fired:false};
      this.strike=this.weapon==='bat'?.56:.52;
      if(this.weapon==='bat')this.held.shots++;
      void this.sound.play('punch_whoosh_1',.48,this.weapon==='bat'?.82:.94+Math.random()*.22);
      return {fired:true};
    }
    if(this.weaponCooldown>0 || this.reloadTimer>0) return {fired:false,reloading:this.reloadTimer>0};
    if(heading!==undefined) this.pos.yaw=heading;
    if(this.weapon==='stun') {
      this.weaponCooldown=1.05;
      this.strike=.32;
      this.bloom=Math.min(1,this.bloom+.35);
      this.sound.cue('stun');
      const spec=WEAPON_RANGE.stun;
      const hit=!indoor ? this.streets.strikeTarget(this.pos,spec.range,spec.cone,true) : null;
      const dist=hit?Math.hypot(hit.x-this.pos.x,hit.z-this.pos.z):7.2;
      this.held.shots++;this.held.reach=dist;
      if(hit) {
        this.recordHit('stun');
        void this.sound.play('punch_2',.5,1.45);
        if(!hit.legal) this.crime();
      }
      return {fired:true,hit:!!hit,hitKind:hit?'stun':undefined};
    }
    // Cernícalo 9mm pistol
    if(this.ammo<=0) {
      const r=this.reload();
      return {fired:false,reloading:r==='started'||r==='busy',empty:r==='empty'};
    }
    this.ammo--;
    this.weaponCooldown=.38;
    this.strike=.26;
    this.bloom=Math.min(1,this.bloom+.34);
    this.sound.cue('shot');
    const spec=WEAPON_RANGE.pistol;
    const hit=!indoor ? this.streets.strikeTarget(this.pos,spec.range,spec.cone,true) : null;
    const dist=hit?Math.hypot(hit.x-this.pos.x,hit.z-this.pos.z):15;
    this.held.shots++;this.held.reach=dist;
    const kind:HitKind|undefined=hit ? (hit.ko ? 'ko' : 'hit') : undefined;
    if(hit && kind) {
      this.recordHit(kind);
      void this.sound.play('punch_2',.52,1.28);
    }
    if(!indoor) this.crime();
    if(this.ammo===0 && this.reserve>0) this.reload();
    return {fired:true,hit:!!hit,hitKind:kind};
  }
  damage(amount:number) {
    if(this.cooldown>0 || this.health<=0) return false;
    this.health=Math.max(0,this.health-amount);
    this.cooldown=.49;
    return true;
  }
  heal(amount:number) {
    if(this.health<=0 || this.health>=1) return 0;
    const before=this.health;
    this.health=Math.min(1,this.health+amount);
    return this.health-before;
  }
  step(dt:number,input:MobileInput,heading:number,night:boolean,wall?:Wall) {
    this.waiting=false;
    if(this.energy>0)this.energy=Math.max(0,this.energy-dt);
    this.cooldown-=dt;this.lastImpact-=dt;
    this.weaponCooldown=Math.max(0,this.weaponCooldown-dt);
    this.bloom=Math.max(0,this.bloom-dt*2.4);
    this.hitTimer=Math.max(0,this.hitTimer-dt);
    if(this.reloadTimer>0) {
      this.reloadTimer=Math.max(0,this.reloadTimer-dt);
      if(this.reloadTimer===0) {
        const cap=reloadCapacity(PISTOL_MAG,this.ammo,false,this.ammo===0);
        const next=transferAmmo(this.ammo,cap,this.reserve,false);
        this.ammo=next.mag;
        this.reserve=next.reserve;
      }
    }
    if(this.car) this.drive(dt,input,this.car,night);
    else this.walk(dt,input,heading,wall);
  }
  private walk(dt:number,control:MobileInput,heading:number,wall?:Wall) {
    const p=this.pos;
    this.reverseState='off';
    if(this.strike>0) {
      const prev=this.strike;this.strike-=dt;
      if((this.weapon==='fists'||this.weapon==='bat') && prev>.3 && this.strike<=.3 && !wall && !this.sparring) {
        const bat=this.weapon==='bat';
        const spec=WEAPON_RANGE[this.weapon];
        const hit=this.streets.strikeTarget(p,spec.range,spec.cone,bat);
        if(hit) {
          this.recordHit(hit.ko ? 'ko' : 'hit');
          if(bat) this.sound.cue('bat');
          void this.sound.play('punch_2',bat?.92:.78,bat?.82:1);
          if(!hit.legal)this.crime();
        }
      }
      if(this.strike<=0)this.sparring=false;
    }
    if(this.jumpTime>0) {
      this.jumpTime=Math.max(0,this.jumpTime-dt);
      const t=this.jumpTime/.78;
      this.jumpHeight=(this.skill==='agile'?3.65:3.28)*t*(1-t);
      if(t===0) void this.sound.play('land_concrete_1',.55);
    }
    const {x,y}=control, magnitude=Math.min(1,Math.hypot(x,y));
    const angle=heading-Math.atan2(x,y);
    const agile=this.skill==='agile';
    const top=wall?2.9:(agile?5.9*1.08:5.9)*(this.energy>0?SPRING:1);
    const speed=(this.strike>0?.32:1)*this.burden*(magnitude<.64?2.8*magnitude:1.792+(magnitude-.64)*(top-1.792)/.36);
    const f=smooth(this.jumpTime>0?5:speed>0?(agile?19:16):22,dt);
    this.velocity.x=lerp(this.velocity.x,Math.sin(angle)*speed,f);
    this.velocity.z=lerp(this.velocity.z,Math.cos(angle)*speed,f);
    if(speed>.075) p.yaw+=delta(p.yaw,angle)*smooth(17,dt);
    const x0=p.x,z0=p.z;
    const move=(dx:number,dz:number)=>{
      const x=p.x+dx,z=p.z+dz;
      if(wall) {
        if(wall(x,z,.295)) return false;
        p.x=x;p.z=z;return true;
      }
      if(!within(x,z)) return false;
      if(!this.world.ready(x,z)){this.waiting=true;return false;}
      if(this.world.blocked(x,z,.30,p.y)||this.streets.scene?.blocks(x,z,p.y,.27)) return false;
      // A car may have stopped on top of the player: every step out of it is free.
      if(this.streets.hitCar(x,z,p.y,.29)&&!this.streets.eases?.(x,z,p,.29)) return false;
      const h=this.world.height(x,z,p.y);
      if(!Number.isFinite(h)||h<.06 || h-p.y>.46+this.jumpHeight*.61 || p.y-h>1.25) return false;
      p.x=x;p.z=z;p.y=h;
      return true;
    };
    if(this.nudge) {
      const {yaw,left}=this.nudge,d=Math.min(left,dt*5.2);
      for(let k=0;k<3;k++)if(!move(Math.sin(yaw)*d/3,Math.cos(yaw)*d/3))break;
      if((this.nudge.left-=d)<=0)this.nudge=undefined;
    }
    if(!wall)this.squeeze(dt);
    const distance=this.aside?0:Math.hypot(this.velocity.x,this.velocity.z)*dt;
    if(distance>.00015) {
      const n=Math.ceil(distance/.17),dx=this.velocity.x*dt/n,dz=this.velocity.z*dt/n;
      for(let i=0;i<n;i++) {
        if(!move(dx,dz)) {if(Math.abs(dx)>1e-5)move(dx,0);if(Math.abs(dz)>1e-5)move(0,dz);}
      }
    }
    this.speed=Math.hypot(p.x-x0,p.z-z0)/dt;
    // A shot belongs to the arms alone: the legs go on standing, walking or running.
    const blow=this.strike>0 && (this.weapon==='fists'||!this.armed), club=this.strike>0 && this.weapon==='bat' && !blow;
    const action:Action=blow?'punch':club?`clip:swing_2h_${this.held.shots%2?'a':'b'}`:
      this.jumpTime>0?'jump':this.speed>3?'run':this.speed>.24?'walk':this.gesture??'idle';
    this.model.root.position.set(p.x,p.y+this.jumpHeight+.012,p.z);
    this.model.root.rotation.y=p.yaw;
    this.model.update(dt,this.speed,action,this.jumpHeight);
    this.inSights=Math.max(0,this.inSights-dt);
    const {held}=this;
    held.weapon=this.weapon;held.speed=this.speed;held.reload=this.reloadProgress;held.empty=this.ammo===0;
    held.ready=this.inSights>0;held.busy=!!this.gesture;
    this.armed=!!this.model.hold?.(dt,held);
  }
  /** Whoever still has a car on them after a second is pushed out beside it. */
  private squeeze(dt:number) {
    const p=this.pos;
    if(!this.streets.hitCar(p.x,p.z,p.y,.29)){this.under=0;this.aside=undefined;return;}
    this.under+=dt;
    if(this.under<1)return;
    // Look again now and then: the car may have rolled on meanwhile.
    if(!this.aside||this.under>1.6){this.aside=this.streets.wayOut?.(p)??undefined;this.under=1;}
    if(!this.aside)return;
    const dx=this.aside.x-p.x,dz=this.aside.z-p.z,d=Math.hypot(dx,dz),k=Math.min(1,dt*3.4/Math.max(d,.001));
    const x=p.x+dx*k,z=p.z+dz*k,h=this.world.height(x,z,p.y);
    if(Number.isFinite(h)){p.x=x;p.z=z;p.y=h;}
    if(k===1)this.aside=undefined;
  }
  private drive(dt:number,ctrl:MobileInput,c:Car,night:boolean) {
    const pull=!!c.stunt && ctrl.handbrake;
    const gas=pull?1:ctrl.gas, brake=ctrl.brake, handbrake=!c.stunt && ctrl.handbrake;
    this.steer=lerp(this.steer,-ctrl.x,smooth(ctrl.x===0?12:8.5,dt));
    let v=c.speed;
    const abs=Math.abs(v);
    // Brake to a definite stop before engaging reverse. A thumb still on the brake
    // at a red light must not roll the car back at once: it waits 0.6 s. A new press
    // while the car stands still engages Reverse directly.
    const focus=this.skill==='focus';
    let accel=0;
    if(handbrake) {v=Math.sign(v)*Math.max(0,abs-16*dt);this.canReverse=0;}
    else if(brake>0) {
      if(v>.15) {v=Math.max(0,v-dt*(focus?16.5:14.2)*brake);this.canReverse=.6;}
      else if(this.canReverse>0) {v=0;this.canReverse-=dt;}
      else accel=-5.4*brake;
    } else if(gas>0) {
      this.canReverse=0;
      accel=gas*(v<-.1?13.5:(c.variant===56?5.3:8.4)/(1+abs*.022));
    } else {
      this.canReverse=0;
      v=Math.sign(v)*Math.max(0,abs-(1.28+.06*abs)*dt);
    }
    const s=Math.sin(c.yaw),z=Math.cos(c.yaw);
    const rise=this.world.height(c.x+s,c.z+z,c.y)-this.world.height(c.x-s,c.z-z,c.y);
    if (abs>.6 || accel) accel-=clamp(rise*4.9,-2.9,2.9);
    const topSpeed=c.stunt?26:c.variant===56?30:c.variant%8===3?46:c.variant%8===7?29:37;
    v=clamp(v+(accel-v*Math.abs(v)*.0037)*dt,-9.4,topSpeed);
    if(Math.abs(v)<.08 && !accel) v=0;
    if(v) this.rollSign=Math.sign(v);
    const reversing=v<-.12 || (brake>0 && v<=0 && this.canReverse<=0 && !handbrake);
    this.reverseState=reversing?'active':Math.abs(v)<=.45?'ready':'off';
    const isCombi=(c.variant%8)===7;
    if(reversing) {
      if(!this.wasReversing) {
        this.sound.cue('reverse');
        this.reverseBeep=.85;
      } else if(isCombi && (this.reverseBeep-=dt)<=0) {
        this.sound.cue('reverse');
        this.reverseBeep=.85;
      }
    } else {
      this.reverseBeep=0;
    }
    this.wasReversing=reversing;
    c.brake=brake>0||handbrake;
    this.skid=abs>6&&(handbrake||abs>(focus?16:14)&&Math.abs(this.steer)>(focus?.84:.76));
    c.steering=this.steer;
    const lift=c.stunt?.step(dt,v,this.steer,c.brake,0,pull)??0;
    if(lift>.89 || lift>.38 && Math.abs(this.steer)>.55) {
      c.stunt=new Stunt();
      this.streets.place(c,dt,night);
      if(!this.exit()){ c.speed=this.speed=0; }
      else this.shove(c.yaw,Math.min(2,abs*.12));
      this.harm(clamp(abs*.018,.12,.42));
      void this.sound.play('crash_medium_1',.61);
      return;
    }
    const wheelbase=c.model.length*.6;
    const turn=(1-Math.min(.88,lift*2))*clamp(v*Math.tan(this.steer*.6/(1+abs*abs*(focus?.0026:.0034)))/wheelbase,-1.38,1.38)*(handbrake?1.27:1);
    const count=Math.max(1,Math.ceil(Math.abs(v)*dt/.28));
    const radius=c.model.width*.44,reach=c.model.length*.49-radius;
    const step=dt/count;
    const q:Pose={x:c.x,y:c.y,z:c.z,yaw:c.yaw};
    for(let i=0;i<count && v;i++) {
      const yaw=c.yaw+turn*step;
      const slip=handbrake?.38:.095;
      q.x=c.x+Math.sin(yaw-this.steer*slip*this.rollSign)*v*step;
      q.z=c.z+Math.cos(yaw-this.steer*slip*this.rollSign)*v*step;
      q.yaw=yaw;q.y=this.world.height(q.x,q.z,c.y);
      if(!this.world.ready(q.x,q.z)) {this.waiting=true;v=0;break;}
      if(!Number.isFinite(q.y) || Math.abs(c.y-q.y)>.56 || !this.streets.clearCar(q,reach,radius,c)) {
        // Try a tangent and a smaller steering step before treating a kerb as
        // an impact. A reversing player must be able to back out of a corner.
        let moved=false;
        for(const axis of [0,1,2]) {
          const attempt={...q,yaw:c.yaw};
          if(axis===1)attempt.x=c.x;
          if(axis===2)attempt.z=c.z;
          attempt.y=this.world.height(attempt.x,attempt.z,c.y);
          if(Math.hypot(attempt.x-c.x,attempt.z-c.z)<Math.abs(v*step)*.54) continue;
          if(Math.abs(attempt.y-c.y)<.48 && this.streets.clearCar(attempt,reach,radius,c)) {
            Object.assign(c,attempt);moved=true;v*=.93;break;
          }
        }
        if(moved)continue;
        this.impact(abs);
        v=-v*.095;
        break;
      }
      Object.assign(c,q);
    }
    this.speed=c.speed=v;
    this.pos.x=c.x;this.pos.y=c.y;this.pos.z=c.z;this.pos.yaw=c.yaw;
    this.streets.place(c,dt,night);
    if(c.stunt && c.model.seat){
      const root=this.model.root, bike=c.model.root;
      root.position.fromArray(c.model.seat).applyQuaternion(bike.quaternion).add(bike.position);
      root.quaternion.copy(bike.quaternion);
      this.model.update(dt,v,'moto',c.model.seat[1]);
    }
  }
  dispose() {
  }
}
