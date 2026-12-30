import type * as T from 'three';
import type {Phone} from '../entry';
import type {MobileWorld} from '../world';
import type {MobileModels} from '../models';
import type {Driver} from '../player';
import type {Car,Streets} from '../streets';
import type {Conversation} from '../stage';
import type {Navigation,Pose,Site} from '../navigation';
import type {MobileMarker} from '../hud';
import {aim,distance,gap} from '../streets';
import {delta} from '../graphics';
import {Ask} from './ask';
import {Extra,Hold,type Role} from './actor';
import {voice,type Pair} from './texts';

/** What the city lends to its street life. */
export interface City {
  group:T.Object3D;world:MobileWorld;models:MobileModels;streets:Streets;player:Driver;talk:Conversation;nav:Navigation;ui:Phone;
  play:HTMLElement;
  notify(text:string,ms?:number):void;
  harm(amount:number):void;
  crime():void;
  save():void;
  healed():void;
  night():boolean;
  /** Something serious happens close by: vendors and callers keep quiet. */
  hushed?:boolean;
  lead():'maca'|'teo';
  /** Display name of the active character (Maca, Teo or own character). */
  playerName?:()=>string;
  /** True when playing an own character: never put Maca/Teo recordings in their mouth. */
  mutedVoice?:()=>boolean;
  /** Look past the player at somebody, as in a story. */
  frame(at?:Site):void;
  /** Lend the camera to something small: a plate, a sign. Without arguments it goes back behind the player. */
  peek?(eye?:Point3,look?:Point3):void;
}
export type Point3={x:number;y:number;z:number};
export type Script<R=void>=Generator<void,R,number>;
export type Offer={at:Site;r:number;label:string;act:()=>void;first?:number;/** also from the driver’s seat */ wheels?:boolean};

/** One happening in the street. Its script is a generator fed with the time
 * of each drawn frame, so a paused game, a locked phone or an open menu
 * simply holds every actor where it is. Leaving early runs the same clean-up. */
export abstract class Scene {
  protected cast:Extra[]=[];
  protected cars:Car[]=[];
  private undo:(()=>void)[]=[];
  private run?:Script;
  private advancing=false;
  over=false;
  /** Somebody or something of it has been on the street. */
  staged=false;
  offers:Offer[]=[];
  goal?:string;
  target?:MobileMarker;
  /** Places in the road where traffic waits. */
  holds:Site[]=[];
  /** A scene that wants the player's whole attention: nothing else starts. */
  busy=false;
  protected t:Phone['say'];
  constructor(protected c:City,protected ask:Ask,protected hand:Hold){this.t=c.ui.say;}
  protected abstract script():Script;
  /** Called every frame after the script. */
  protected tick(_dt:number,_near:number){}
  /** The player struck out. True: somebody of this scene felt it. */
  strike(_who:Extra,_hard:boolean):boolean{return false;}
  /** The player's own car ran into somebody. Same rules as for the crowd. */
  protected bump(who:Extra,car:Car) {
    car.speed*=.8;
    if(!this.strike(who,true))this.c.crime();
    who.down=Math.max(who.down,6);
  }
  /** Something of it stands in the way of whoever walks here. */
  blocks(_x:number,_z:number,_r:number){return false;}
  /** Somebody the player is here to stop. */
  foe(_who:Extra){return false;}
  targetable(who:Extra){return this.foe(who);}
  get pos(){return this.c.player.pos;}
  get people():readonly Extra[]{return this.cast;}
  pair(p:Pair){return this.t(p[0],p[1]);}
  start(){this.run=this.script();return this;}
  update(dt:number) {
    if(this.over)return;
    // A hit may send the player to hospital and cancel this generator
    // synchronously. Only close it after next() hands control back.
    this.advancing=true;
    let step;
    try { step=this.run?.next(dt); }
    finally { this.advancing=false;if(this.over)this.run?.return(); }
    if(this.over)return;
    const {pos}=this,{car}=this.c.player;
    for(const a of [...this.cast]) {
      const d=distance(a,pos);
      if(car&&Math.abs(car.speed)>3&&d<5&&a.down<=0&&!a.mounted&&Math.abs(a.y-car.y)<1.8&&gap(car,a.x,a.z)<.34)this.bump(a,car);
      a.person.root.visible=d<75;
      a.update(dt,d<26);
    }
    this.tick(dt,0);
    if(step?.done)this.dispose();
  }
  defer(f:()=>void){this.undo.push(f);}
  dispose() {
    if(this.over)return;
    this.over=true;this.busy=false;
    if(!this.advancing)this.run?.return();
    for(const f of this.undo.reverse())f();
    this.undo=[];
    for(const a of this.cast)a.dispose();
    this.cast=[];
    for(const car of [...this.cars])this.release(car);
    this.offers=[];this.holds=[];this.goal=undefined;this.target=undefined;
  }
  // ------------------------------------------------------------- the set
  protected add(role:Role,at:Pose,seed=0) {
    const a=new Extra(role,at,this.c.world,this.c.models,this.c.group,seed);
    this.cast.push(a);this.staged=true;
    return a;
  }
  protected remove(a:Extra) {
    const i=this.cast.indexOf(a);
    if(i>=0){this.cast.splice(i,1);a.dispose();}
  }
  protected car(at:Pose,variant:number) {
    const car=this.c.streets.addCar(at,variant,true);
    car.locked=true;
    this.cars.push(car);this.staged=true;
    return car;
  }
  protected release(car:Car,keep=false) {
    this.cars=this.cars.filter(c=>c!==car);
    if(keep){car.pinned=false;car.locked=false;return;}
    const i=this.c.streets.cars.indexOf(car);
    if(i>=0)this.c.streets.cars.splice(i,1);
    car.model.dispose();
  }
  /** Ground under a point, or undefined where nobody can stand. */
  protected foot(at:Site,y:number,yaw=0,r=.3):Pose|undefined {
    const {world}=this.c;
    if(!world.ready(at.x,at.z)||world.blocked(at.x,at.z,r,y))return;
    const h=world.height(at.x,at.z,y);
    return Number.isFinite(h)&&Math.abs(h-y)<1.4?{x:at.x,y:h,z:at.z,yaw}:undefined;
  }
  protected facing(at:Site,cone=1.2){return Math.abs(delta(this.pos.yaw,aim(this.pos,at)))<cone;}
  // ----------------------------------------------------------- the script
  protected *wait(seconds:number):Script {
    while(seconds>0)seconds-=yield;
  }
  /** Until something is true. False when the time ran out first. */
  protected *until(test:()=>boolean,limit=Infinity):Script<boolean> {
    while(!test()){limit-=yield;if(limit<=0)return false;}
    return true;
  }
  /** A line on the usual dialogue bar, with its recording if there is one. */
  protected say(name:string,who:string,line:Pair) {
    this.c.talk.enqueue([{speaker:name,text:this.pair(line),barrio:voice(who,line[0])}]);
  }
  protected mine(line:Pair) {
    const lead=this.c.lead();
    const speaker=this.c.playerName?.() ?? (lead==='teo'?'Teo':'Maca');
    this.say(speaker,this.c.mutedVoice?.() ? '' : lead,line);
  }
  protected *hush(limit=13):Script {
    yield* this.until(()=>!this.c.talk.speaking,limit);
  }
  protected *line(name:string,who:string,line:Pair):Script {
    this.say(name,who,line);
    yield* this.hush();
  }
  /** Ask and wait. The answer is an index; walking away is always one of them. */
  protected *choose(question:string,options:string[],limit=Infinity,even=false):Script<number> {
    const {ask}=this;
    ask.show(question,options,even);
    try {
      yield* this.until(()=>ask.answer>=0,limit);
      return ask.answer;
    } finally {ask.close();}
  }
  protected sound(key:Parameters<Phone['audio']['play']>[0],at:Site,gain=.8,pitch=1) {
    const d=distance(at,this.pos);
    if(d<60)void this.c.ui.audio.play(key,gain/(1+d*d*.012),pitch);
  }
  protected pay(n:number,why?:string) {
    const {profile}=this.c.ui;
    profile.money=Math.max(0,profile.money+n);
    void this.c.ui.audio.play('ui_cash_in_1',.7);
    if(why)this.c.notify(why+'  ·  '+(n<0?'− S/ ':'+ S/ ')+Math.abs(n),3200);
    this.c.save();
  }
}
