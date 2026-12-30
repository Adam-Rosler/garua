// "¿Qué hago ahora?" on the phone: one suggestion at a time, the way to it as chalk
// arrows on the ground, and the first lessons, given while they are being done.
// Places and arithmetic are the ones of the desktop (src/game/ahora/ideas.ts).
import * as T from 'three';
import {PHONE,far,lead,marks,nextIdea,side,turn,type Idea,type Two} from '../game/ahora/ideas';
import type {Jobs} from './jobs';
import type {MobileMarker} from './hud';
import type {Phone} from './entry';
import type {Site} from './navigation';
import { desk } from './hud/desk';
import {distance} from './streets';

export interface Around {
  ui:Phone; jobs:Jobs; group:T.Group;
  ready:(x:number,z:number)=>boolean; height:(x:number,z:number,y:number)=>number;
  /** Feet and camera. */ pos:()=>{x:number;y:number;z:number}; eyes:()=>number;
  driving:()=>boolean; walking:()=>boolean;
  /** Nothing else asks for attention: a stroll may be suggested. */ free:()=>boolean;
  /** What the line at the top says now, and where it leads. */ goal:()=>{text:string;target:Site|null};
  route:()=>readonly Site[];
  notify:(text:string,ms?:number)=>void; save:()=>void;
}
const COUNT=7,GAP=3.2;
export class Ahora {
  private idea?:Idea;
  target:MobileMarker|null=null;
  private help=0;
  private clock=0;
  private slow=0;
  private fresh:boolean;
  private start?:Site;
  private eye=NaN;
  private swept=0;
  private looked=0;
  private missed=0;
  private last='';
  private mesh?:T.InstancedMesh;
  private flat=new Float32Array(0);
  private from?:readonly Site[];
  private shown:{x:number;z:number}[]=[];
  constructor(private a:Around,fresh:boolean) {this.fresh=fresh;}
  private two=(s:Two)=>this.a.ui.say(s[0],s[1]);
  private get profile(){return this.a.ui.profile;}
  private get learned(){return this.profile.learned??0;}
  private learn(bit:number){this.profile.learned=this.learned|bit;}

  /** The line at the top while a suggestion stands. */
  get goal(){return this.idea&&this.a.free()?this.two(this.idea.go):null;}
  /** The place the line at the top means: the suggestion while one stands, never the parked taxi. */
  place(other:MobileMarker|null):MobileMarker|null{return this.goal?this.target:other;}
  /** The button: its words say what a tap does. */
  get button():{label:string;call:boolean} {
    const t=this.a.ui.say;
    if(!this.a.free())return {label:t('Ver el camino','Show me the way'),call:false};
    if(this.a.jobs.upcoming)return {label:t('Siguiente capítulo','Next chapter'),call:true};
    return {label:this.idea?t('Otra idea','Another idea'):t('¿Qué hago ahora?','What do I do now?'),call:!this.idea};
  }
  ask() {
    const {a}=this,t=a.ui.say;
    if(!a.free()) {
      const {text,target}=a.goal();this.help=45;
      a.notify(target?text+'. '+this.whither(target):t('Escucha. La siguiente meta aparece arriba.','Listen. The next goal appears at the top.'),5200);
      return;
    }
    if(a.jobs.upcoming){this.drop();a.jobs.tell();return;}
    const p=a.pos(),old=this.idea?.id;
    this.idea=nextIdea(p.x,p.z,this.profile.hour,new Set(this.profile.paseo),old,PHONE);
    this.target={x:this.idea.x,z:this.idea.z,name:this.two(this.idea.go),kind:'mission'};
    const m=far(distance(p,this.idea));
    if(!this.fresh)a.notify(this.two(this.idea.go)+'. '+this.whither(this.idea)+(/ m$/.test(m[0])?'':' '+t('Son ','It takes ')+this.two(m)+'.'),5200);
  }
  /** "Está a tu derecha." */
  private whither(to:Site) {
    const p=this.a.pos(),s=side(turn(p.x,p.z,this.a.eyes(),...this.ahead(to)));
    return this.a.ui.say('Está ','It is ')+this.two(s)+'.';
  }
  drop(){this.idea=undefined;this.target=null;}

  update(dt:number) {
    const {a,profile}=this,free=a.free(),p=a.pos();
    this.clock+=dt;this.help-=dt;
    // The first idea is there from the first picture, never over something else.
    if(this.fresh&&free&&profile.plan!=='story'&&!this.idea)this.ask();
    if(!free&&a.jobs.name!=='roam')this.drop();
    if(this.clock>1)this.fresh=false;
    this.lessons(dt,p);
    const i=this.idea;
    if(i&&free&&!a.driving()&&distance(p,i)<i.r) {
      if(!profile.paseo?.includes(i.id))profile.paseo=[...(profile.paseo??[]),i.id];
      this.drop();a.jobs.stroll();a.notify(this.two(i.here),6500);a.save();
    }
    if((this.slow-=dt)<0){this.slow=.2;this.chalk(p);}
  }

  // ------------------------------------------------ lessons, one at a time
  private lessons(dt:number,p:Site) {
    const {a}=this;
    this.start??={x:p.x,z:p.z};
    const eyes=a.eyes();
    if(Number.isFinite(this.eye)&&!a.walking())this.swept+=Math.abs(Math.atan2(Math.sin(eyes-this.eye),Math.cos(eyes-this.eye)));
    this.eye=eyes;
    if(a.driving()){this.learn(1);return;}
    if(!(this.learned&1)){if(distance(p,this.start)>1.6){this.learn(1);this.swept=0;}return;}
    if(!(this.learned&2)&&this.last==='look'){
      this.looked+=dt;
      if(this.swept>.55||this.looked>16||this.off===0)this.learn(2);
    }
  }
  /** How far the way lies to the side; 0 = in front of the eyes. */
  private get off() {
    const {target}=this.a.goal();if(!target)return 0;
    const p=this.a.pos(),b=turn(p.x,p.z,this.a.eyes(),...this.ahead(target));
    return Math.abs(b)>.5?b:0;
  }
  /** What to say now, if anything. `use` = the words on the yellow button. */
  guide(use:string|null):string|null {
    this.last='';
    const {a}=this,t=a.ui.say;
    if(a.driving())return null;
    if(!(this.learned&1)){this.last='walk';return desk.on?t('Camina con W, A, S y D','Walk with W, A, S and D'):t('Camina: empuja el círculo con el pulgar','Walk: push the circle with your thumb');}
    // On a stroll the yellow button speaks for itself. In a chapter it is the next step.
    if(use&&a.free())return null;
    if(use&&!(this.learned&4)){this.last='use';return desk.on?t('Presiona E','Press E'):t('Toca el botón amarillo','Tap the yellow button');}
    if(!(this.learned&2)) {
      const off=this.off;
      // Only somebody walking the wrong way needs it.
      this.missed=off?this.missed+1:0;
      if(this.missed>14||this.looked>0){this.last='look';const s=side(off);return !off?null:desk.on?t(`Está ${s[0]}: haz clic y gira con el mouse`,`It is ${s[1]}: click, then turn with the mouse`):t(`Está ${s[0]}: desliza el dedo para girar`,`It is ${s[1]}: swipe to turn`);}
    }
    return null;
  }
  get teach(){return this.last as ''|'walk'|'look'|'use';}
  used(){this.learn(4);}

  // ------------------------------------------------ the way
  private way(){const r=this.a.route();if(r!==this.from){this.from=r;this.flat=Float32Array.from(r.flatMap(q=>[q.x,q.z]));}return this.flat;}
  /** A point a few steps along the way, else the place itself. */
  private ahead(to:Site):[number,number] {
    const p=this.a.pos(),m=marks(lead(this.way(),p.x,p.z,to.x,to.z),p.x,p.z,1,1,9)[0];
    return m?[m.x,m.z]:[to.x,to.z];
  }
  bearing(target:Site|null):number|null {
    if(!target)return null;
    const p=this.a.pos();
    return distance(p,target)<2?null:turn(p.x,p.z,this.a.eyes(),...this.ahead(target));
  }
  private chalk(p:{x:number;y:number;z:number}) {
    const {a}=this,{target}=a.goal(),story=a.jobs.name==='story'&&this.profile.chapter===0;
    const on=!!target&&!a.driving()&&(!!this.idea||story||this.help>0)&&distance(p,target)>5;
    if(!on){if(this.mesh)this.mesh.visible=false;this.shown=[];return;}
    // On a fixed grid along the way: the arrows stay put while one walks past.
    const want=marks(lead(this.way(),p.x,p.z,target!.x,target!.z),p.x,p.z,COUNT*4,GAP/4,1.8);
    const keep=this.shown.filter(q=>want.some(w=>distance(w,q)<.8)),list:{x:number;z:number;yaw:number}[]=[];
    for(const w of want){
      if(list.length>=COUNT||distance(w,target!)<1.6)break;
      if(list.length&&distance(list[list.length-1],w)<GAP*.97)continue;
      const old=keep.find(q=>distance(q,w)<GAP*.5);
      list.push(old?{...old,yaw:w.yaw}:w);
    }
    this.shown=list;
    const mesh=this.mesh??=this.make();
    const m=new T.Matrix4(),q=new T.Quaternion(),up=new T.Vector3(0,1,0),at=new T.Vector3(),one=new T.Vector3(1,1,1);
    let n=0;
    for(const l of list){
      if(!a.ready(l.x,l.z))continue;
      const y=a.height(l.x,l.z,p.y);if(!Number.isFinite(y)||Math.abs(y-p.y)>5)continue;
      mesh.setMatrixAt(n++,m.compose(at.set(l.x,y+.045,l.z),q.setFromAxisAngle(up,l.yaw),one));
    }
    mesh.count=n;mesh.visible=n>0;mesh.instanceMatrix.needsUpdate=true;
  }
  /** One flat arrow, seven times, in one draw call: long, because a person sees it from the side and low. */
  private make() {
    const s=new T.Shape([[0,.85],[.46,.12],[.15,.12],[.15,-.75],[-.15,-.75],[-.15,.12],[-.46,.12]].map(([x,y])=>new T.Vector2(x,y)));
    const shape=new T.ShapeGeometry(s).rotateX(Math.PI/2);
    const mesh=new T.InstancedMesh(shape,new T.MeshBasicMaterial({color:0xffb31c,transparent:true,opacity:.9,side:T.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3}),COUNT);
    mesh.frustumCulled=false;mesh.renderOrder=2;this.a.group.add(mesh);
    return mesh;
  }
  stats(){return {idea:this.idea?.id??'',seen:this.profile.paseo?.length??0,arrows:this.mesh?.visible?this.mesh.count:0,learned:this.learned,teach:this.last};}
  dispose(){if(!this.mesh)return;this.mesh.removeFromParent();this.mesh.geometry.dispose();(this.mesh.material as T.Material).dispose();this.mesh.dispose();this.mesh=undefined;}
}
