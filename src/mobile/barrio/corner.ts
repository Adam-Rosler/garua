import * as T from 'three';
import type {MobileAnimal} from '../models';
import type {Motion} from '../models/motion';
import type {Pose,Site} from '../navigation';
import {COBRADOR_ROLE,COBRADOR_YAW,cobradorDoorPos,combiRoutes,isCombi} from '../transit';
import {aim,along,distance,type Car} from '../streets';
import {delta,smooth} from '../graphics';
import {Scene,type City,type Script} from './scene';
import {reach,type Extra,type Hold,type Role} from './actor';
import type {Ask} from './ask';
import type {Kitchen} from './kitchen';
import {spots,texts,voice as recorded,type Pair} from './texts';
import {CORNER,NEAR} from '../../game/live/perdido/rules';
import {Perdido,type PerdidoState} from './perdido';

const W=texts.corner,pick=<X>(list:readonly X[])=>list[Math.floor(Math.random()*list.length)];
const fill=(p:Pair,a:string,b='')=>p.map(s=>s.replaceAll('{a}',a).replaceAll('{b}',b)) as unknown as Pair;
type Point=number[];
const site=(p:Point):Site=>({x:p[0],z:p[2]});
export type Corner=Scene&{readonly id:string;readonly at:Site};

// ---------------------------------------------------------------- the clown
const SPAN=.32,HAND=1.02,AHEAD=.41,RATE=1.45;
/** The desktop's three-club cascade, in the clown's own space. Left is +x.
 * Throws from the left pass behind those from the right, so no two clubs meet. */
export function cascade(time:number,high:boolean,i:number) {
  const beat=time*RATE+i*2/3,cycle=Math.floor(beat),u=beat-cycle,from=cycle%2===0?1:-1;
  if(u<.74) {
    const f=u/.74;
    return {x:from*(1-2*f)*SPAN,y:HAND+4*(high?1.24:.94)*f*(1-f),z:AHEAD+.04+Math.sin(f*Math.PI)*(.05+from*.09),pitch:f*Math.PI*2+i*.8,roll:-from*.18};
  }
  const f=(u-.74)/.26;
  return {x:-from*(SPAN+Math.sin(f*Math.PI)*.055),y:HAND-Math.sin(f*Math.PI)*.09,z:AHEAD,pitch:.15,roll:-from*.18};
}
type Spot3=[number,number,number];
// measured on these heads: the smallest hat that goes round all of the hair, the ball where it hides the tip of the nose
const clowns:(Role&{sex:'m'|'f';hat:Spot3;size:number;nose:Spot3})[]=[
  {name:'Payaso',sex:'m',model:'m_adult_12',fallback:11,coat:0xc93a2e,hat:[0,-.008,-.002],size:1.01,nose:[0,.045,.029]},
  {name:'Payasa',sex:'f',model:'f_adult_17',fallback:2,coat:0xe0a81f,hat:[0,-.004,-.02],size:1.23,nose:[0,.032,.026]},
];
/** Works the red light: out in front of the cars, a bow, a round with the hat. */
export class Clown extends Scene {
  readonly id:string;readonly at:Site;
  private who!:Extra;private role=clowns[0];
  private clubs:T.Mesh[]=[];
  private show=0;private flourish=5.4;private cool=0;
  act:'waiting'|'entering'|'performing'|'bowing'|'retreating'='waiting';
  constructor(c:City,ask:Ask,hand:Hold,private spot:typeof spots.clowns[number],n=0) {
    super(c,ask,hand);
    this.id='clown '+spot.name;this.at=site(spot.stage);
    this.role=clowns[n%2];
    const stage:Pose={...this.at,y:c.world.height(spot.stage[0],spot.stage[2],spot.stage[1]),yaw:spot.yaw};
    const who=this.who=this.add(this.role,stage,.6);
    who.hold.put('mouth','clown_nose',this.role.nose);who.hold.put('head','clown_hat',this.role.hat,[0,0,0],this.role.size);who.hold.put('chest','clown_bow',this.role.sex==='f'?[0,.13,-.055]:[0,.1,-.012]);
    who.pose=m=>this.juggle(m);
    this.clubs=(['club_0','club_1','club_2'] as const).map(id=>{const m=c.models.prop(id);m.visible=false;who.person.root.add(m);return m;});
    const hat=c.models.prop('tip_hat'),q=along(stage,.65,-.45);
    hat.position.set(q.x,c.world.height(q.x,q.z,stage.y)+.01,q.z);c.group.add(hat);
    this.defer(()=>{hat.removeFromParent();for(const m of this.clubs)m.removeFromParent();});
    this.start();
  }
  private juggle(motion:Motion) {
    if(this.act!=='performing')return;
    const l=this.show*RATE*Math.PI,r=l+Math.PI/2;
    reach(motion,false,SPAN-Math.cos(l)*.065,HAND+Math.sin(l)*.11,AHEAD);
    reach(motion,true,-SPAN+Math.cos(r)*.065,HAND+Math.sin(r)*.11,AHEAD);
  }
  protected tick(dt:number) {
    const {who,c}=this,{player}=c;
    this.cool-=dt;
    const on=this.act==='performing'&&who.speed<.05&&who.down<=0;
    if(on) {
      this.show+=dt;this.flourish-=dt;
      if(this.flourish<-1.8)this.flourish=5.4;
    }
    this.clubs.forEach((m,i)=>{
      m.visible=on;
      if(!on)return;
      const q=cascade(this.show,this.flourish<0,i);
      m.position.set(q.x,q.y,q.z);m.rotation.set(q.pitch,0,q.roll,'YXZ');
    });
    const slow=!player.car||Math.abs(player.car.speed)<1.4;
    this.offers=this.cool<=0&&slow&&who.down<=0?[{at:who,r:player.car?6.5:3.4,wheels:true,label:this.pair(W.prompts.tipClown),act:()=>this.tip()}]:[];
  }
  private tip() {
    const {c,who}=this,voice=W.voices.clown[this.role.sex];
    this.cool=3.5;
    if(c.ui.profile.money<2) {
      c.notify(this.pair(W.clownBroke),3600);
      if(this.act!=='performing')who.action='wave';
      return;
    }
    this.pay(-2);
    if(!c.player.car){c.player.pos.yaw=aim(this.pos,who);c.player.gesture='clip:give_item';this.given=.9;}
    c.talk.clear();this.say(this.role.name,voice,pick(W.clown));
    if(this.act!=='performing')who.action=`clip:$_cheer_01`;
  }
  private given=0;
  /** Nobody steps in front of a car that is still rolling. */
  private danger() {
    const at=this.spot.perform;
    return this.c.streets.cars.some(v=>{const d=Math.hypot(v.x-at[0],v.z-at[2]);return Math.abs(v.speed)>1.1&&d<9||d<2.6;});
  }
  /** Time passes; a hand given in thanks comes down again. */
  private *pass(seconds:number,stop?:()=>boolean):Script {
    while(seconds>0&&!stop?.()) {
      const dt=yield;seconds-=dt;
      if(this.given>0&&(this.given-=dt)<=0){this.c.player.gesture=undefined;if(this.act!=='performing')this.who.action=undefined;}
    }
  }
  protected *script():Script {
    const {who,spot}=this,stage=site(spot.stage),front=site(spot.perform),cars=site(spot.cars);
    this.defer(()=>{if(this.given>0)this.c.player.gesture=undefined;});
    const road={...front,y:0,yaw:aim(front,cars)};
    let pause=3.5;
    for(;;) {
      this.act='waiting';this.holds=[];who.look=distance(who,this.pos)<9?this.pos:cars;
      yield* this.pass(pause);
      pause=10+Math.random()*4;
      who.action=Math.random()<.5?'wave':undefined;
      // Red. The first car stops short, and only then does the show go on.
      this.holds=[along(road,.9),{x:(stage.x+front.x)/2,z:(stage.z+front.z)/2}];
      yield* this.pass(2);
      let wait=0;
      while(this.danger()&&wait<9)wait+=yield;
      who.action=undefined;
      if(wait>=9)continue;
      this.act='entering';who.look=undefined;who.go(front,2.3,.4);
      yield* this.pass(6,()=>who.arrived);
      who.look=cars;
      yield* this.pass(.5);
      this.act='performing';this.show=0;
      yield* this.pass(11,()=>who.down>0);
      this.act='bowing';who.action='clip:give_item';
      yield* this.pass(1.6);
      this.act='retreating';who.action=undefined;who.look=undefined;who.go(stage,2.75,.35);
      yield* this.pass(6,()=>who.arrived);
    }
  }
}

// ------------------------------------------------------------- the flowers
const florists:(Role&{sex:'m'|'f'})[]=[
  {name:'Florista',sex:'f',model:'f_adult_02',fallback:10,coat:0xa84a6b,scale:.92},
  {name:'Florista',sex:'m',model:'m_adult_08',fallback:1,coat:0x3f6b4c},
];
export class Flowers extends Scene {
  readonly id:string;readonly at:Pose;
  private who:Extra;private role:typeof florists[number];
  private buckets:Site[]=[];
  private cry=4;private cool=0;private held=0;
  constructor(c:City,ask:Ask,hand:Hold,spot:typeof spots.flowers[number],n=0) {
    super(c,ask,hand);
    this.role=florists[n%2];
    this.id='flowers '+spot.street+' '+spot.at[2];
    const [x,y,z]=spot.at,at=this.at={x,z,y:c.world.height(x,z,y),yaw:spot.yaw};
    this.who=this.add(this.role,at,.2);
    // the fist closes round the paper, in front of the chest
    this.who.hold.put('left','bouquet',[0,.06,0],[0,0,0],1,true);this.who.pose=m=>reach(m,false,.13,1.03,.27);
    (['flowers_0','flowers_1','flowers_2'] as const).forEach((id,i)=>{
      const q=along(at,.42-Math.abs(i-1)*.1,(i-1)*.62),h=c.world.height(q.x,q.z,at.y);
      if(!Number.isFinite(h)||Math.abs(h-at.y)>.4||c.world.blocked(q.x,q.z,.16,at.y))return;
      const m=c.models.prop(id);
      m.position.set(q.x,h+.01,q.z);m.rotation.y=at.yaw+i;c.group.add(m);this.buckets.push(q);
      this.defer(()=>m.removeFromParent());
    });
    this.defer(()=>this.drop());
    this.start();
  }
  /** Buckets of water on the pavement are walked around. */
  blocks(x:number,z:number,r:number){return this.buckets.some(b=>Math.hypot(b.x-x,b.z-z)<r+.17);}
  private drop(){if(this.held>0){this.held=0;this.hand.take('left');}}
  protected tick(dt:number) {
    const {c,who}=this,d=distance(who,this.pos),{player}=c;
    this.cool-=dt;
    if(this.held>0&&((this.held-=dt)<=0||player.car)){this.held=.01;this.drop();}
    who.look=d<9?this.pos:along(this.at,4);
    if(!player.car&&d<14&&d>2.4&&!c.hushed&&!c.talk.speaking&&(this.cry-=dt)<=0){this.cry=30+Math.random()*20;this.say(this.role.name,W.voices.flower[this.role.sex],W.flowers[0]);}
    this.offers=this.cool<=0?[{at:along(this.at,.9),r:2.6,label:this.pair(W.prompts.buyFlowers),act:()=>{this.wanted=true;}}]:[];
  }
  private wanted=false;
  protected *script():Script {
    const {c,who}=this;
    for(;;) {
      yield* this.until(()=>this.wanted);
      this.wanted=false;this.cool=5;
      if(c.ui.profile.money<15){c.notify(this.pair(W.flowersBroke),3600);continue;}
      this.pos.yaw=aim(this.pos,who);
      c.ui.profile.street.flowers++;
      this.pay(-15);
      who.action='clip:give_item';c.player.gesture='clip:give_item';
      c.talk.clear();this.say(this.role.name,W.voices.flower[this.role.sex],pick(W.flowers.slice(1)));
      try{yield* this.wait(.9);}finally{c.player.gesture=undefined;}
      who.action=undefined;
      if(!c.player.car){this.hand.put('left','bouquet',[0,.06,0],[0,0,0],1,true);this.held=14;}
    }
  }
}

// ---------------------------------------------------------------- the dogs
/** A thin mongrel crossing where the cars let it. Everybody's and nobody's. */
export class Stray extends Scene {
  readonly id:string;readonly at:Site;
  private dog:MobileAnimal;
  private p:Pose;private speed=0;private sit=false;private cool=0;
  private wanted?:'pet'|'feed';
  constructor(c:City,ask:Ask,hand:Hold,private spot:typeof spots.dogs[number],private kitchen:Kitchen,n=0) {
    super(c,ask,hand);
    this.id='dog '+spot.a[2];this.at=site(spot.a);
    this.p={...this.at,y:c.world.height(spot.a[0],spot.a[2],spot.a[1]),yaw:aim(this.at,site(spot.b))};
    const dog=this.dog=c.models.animal('dog'),size=[.94,1.02,.88][n%3];
    dog.root.name='Perro callejero';
    // An adult that eats when it can: ribs and hips drawn in, legs as long as ever.
    dog.root.scale.set(size*.8,size,size*.98);
    c.group.add(dog.root);
    this.defer(()=>dog.dispose());
    this.start();
  }
  get place():Pose{return this.p;}
  protected tick(dt:number) {
    const {p,dog,c}=this,d=distance(p,this.pos);
    this.cool-=dt;
    dog.root.position.set(p.x,p.y+.008,p.z);dog.root.rotation.y=p.yaw;
    dog.root.visible=d<62;
    if(dog.root.visible)dog.update(dt,this.speed,this.sit);
    const {car}=c.player;
    // It hears an engine long before the bumper.
    if(car&&Math.abs(car.speed)>2&&distance(car,p)<5&&this.speed<3){const q=along({...p,yaw:aim(car,p)},3*dt);if(!c.world.blocked(q.x,q.z,.25,p.y)){p.x=q.x;p.z=q.z;}}
    const food=this.kitchen.stock.length>0;
    this.offers=this.cool<=0?[{at:p,r:2.1,label:this.pair(food?W.prompts.feedDog:W.prompts.petDog),act:()=>{this.wanted=food?'feed':'pet';}}]:[];
  }
  private *trot(to:Site|(()=>Site),pace:number,near=.4,limit=30):Script<boolean> {
    const {p,c}=this;
    let stuck=0;
    this.sit=false;
    try {
      while(limit>0&&!this.wanted) {
        const at=typeof to==='function'?to():to,d=distance(p,at);
        if(d<near)return true;
        const dt=yield;
        limit-=dt;
        let moved=false;
        for(const turn of [0,.7,-.7,1.4,-1.4]) {
          const yaw=aim(p,at)+turn,q=along({...p,yaw},Math.min(d,pace*dt)),y=c.world.height(q.x,q.z,p.y);
          if(!c.world.ready(q.x,q.z)||c.world.blocked(q.x,q.z,.2,p.y)||c.streets.hitCar(q.x,q.z,p.y,.3)||Math.abs(y-p.y)>.5)continue;
          p.x=q.x;p.z=q.z;p.y=y;p.yaw+=delta(p.yaw,yaw)*smooth(8,dt);moved=true;break;
        }
        this.speed=moved?pace:0;
        stuck=moved?0:stuck+dt;
        if(stuck>2)return false;
      }
      return false;
    } finally {this.speed=0;}
  }
  private safe() {
    const {a,b}=this.spot,m={x:(a[0]+b[0])/2,z:(a[2]+b[2])/2};
    return !this.c.streets.cars.some(v=>Math.abs(v.speed)>1&&distance(v,m)<15);
  }
  protected *script():Script {
    const {p,c}=this,ends=[site(this.spot.b),site(this.spot.a)];
    let n=0;
    for(;;) {
      // Sit, look both ways, cross. Cars wait for it once it is on the road.
      this.sit=Math.random()<.6;
      let rest=3+Math.random()*5;
      while(rest>0&&!this.wanted)rest-=yield;
      let look=0;
      while(!this.wanted&&!this.safe()&&look<14)look+=yield;
      if(!this.wanted) {
        this.holds=[p];
        const ok=yield* this.trot(ends[n%2],1.7);
        this.holds=[];
        if(ok)n++;
      }
      const {wanted}=this;
      if(!wanted)continue;
      this.wanted=undefined;this.cool=5;
      const {player}=c;
      p.yaw=aim(p,this.pos);this.pos.yaw=aim(this.pos,p);
      player.gesture='clip:pet_animal';
      try {
        yield* this.wait(.5);
        this.sit=true;
        const fed=wanted==='feed'&&this.share();
        c.notify(this.pair(pick(fed?W.fed:W.petted)),3800);
        yield* this.wait(1.4);
        player.gesture=undefined;
        yield* this.wait(1.1);
        // A bite makes a friend for a stretch of pavement.
        if(fed)yield* this.trot(()=>along(this.pos,-1.3,.6),2.6,1.1,1),yield* this.follow();
      } finally {player.gesture=undefined;}
    }
  }
  private share() {
    const [first]=[...this.kitchen.stock].sort(([a],[b])=>texts.food[a].hp-texts.food[b].hp),{bag}=this.kitchen.book;
    if(!first)return false;
    if(--bag[first[0]]<=0)delete bag[first[0]];
    this.c.save();
    return true;
  }
  private *follow():Script {
    let time=22;
    while(time>0&&!this.wanted&&distance(this.p,this.at)<45) {
      const d=distance(this.p,this.pos);
      this.sit=d<2.1;
      if(d>2.1){const before=time;yield* this.trot(()=>along(this.pos,-1,.6),this.c.player.speed>2.5?4.4:2.1,1.2,1.2);time=before-1;}
      else time-=yield;
      if(d>14)break;
    }
    yield* this.trot(this.at,1.7,.6,40);
  }
}

// ------------------------------------------------------ asking for change
const askers:(Role&{sex:'m'|'f'})[]=[
  {name:'Vecino',sex:'m',model:'m_adult_03',fallback:7,coat:0x56616b,scale:.95},
  {name:'Vecina',sex:'f',model:'f_adult_14',fallback:10,coat:0x6d6b3f,scale:.92},
];
/** The hand-lettered cardboard, the same words as on the desktop. */
function plea() {
  const canvas=document.createElement('canvas'),w=canvas.width=280,h=canvas.height=162,g=canvas.getContext('2d')!;
  g.fillStyle='#c59d6c';g.fillRect(0,0,w,h);
  g.strokeStyle='#7c5c38';g.lineWidth=3;g.strokeRect(3,3,w-6,h-6);
  g.fillStyle='#1c1814';g.textAlign='center';g.textBaseline='middle';
  g.font='700 34px sans-serif';g.fillText('UN SENCILLO',w/2,h*.35,w*.84);
  g.font='600 27px sans-serif';g.fillText('POR FAVOR · GRACIAS',w/2,h*.68,w*.84);
  const map=new T.CanvasTexture(canvas),shape=new T.PlaneGeometry(.38,.22),paint=new T.MeshLambertMaterial({map,side:T.DoubleSide});
  map.colorSpace=T.SRGBColorSpace;
  return {mesh:new T.Mesh(shape,paint),dispose(){map.dispose();shape.dispose();paint.dispose();}};
}
/** An adult on a piece of cardboard, or on their feet with a cup. Nobody calls
 * after you: a coin is given, thanks are said, and that is all. */
export class Change extends Scene {
  readonly id:string;readonly at:Pose;
  private who:Extra;private role:typeof askers[number];
  private cool=0;private wanted=false;
  constructor(c:City,ask:Ask,hand:Hold,private spot:typeof spots.change[number],n=0) {
    super(c,ask,hand);
    const [x,y,z]=spot.at,at=this.at={x,z,y:c.world.height(x,z,y),yaw:spot.yaw};
    this.id='change '+spot.street+' '+z;
    this.role=askers[n%2];
    const who=this.who=this.add(this.role,at,.35);
    if(spot.seated) {
      who.action='clip:sit_ground_cross';
      const lay=(m:T.Mesh,ahead:number,side:number,up:number)=>{
        const q=along(at,ahead,side);
        m.position.set(q.x,c.world.height(q.x,q.z,at.y)+up,q.z);m.rotation.set(0,at.yaw,0,'YXZ');c.group.add(m);
        this.defer(()=>m.removeFromParent());
      };
      lay(c.models.prop('cardboard_mat'),0,0,.012);
      lay(c.models.prop('coin_cup'),.56,.24,.004);
      const sign=plea();
      lay(sign.mesh,.62,-.26,.12);sign.mesh.rotation.x=-.42;
      this.defer(()=>sign.dispose());
    } else {
      who.pose=m=>reach(m,true,-.15,1.03,.3);
      who.hold.put('palm','coin_cup',[0,.01,0],[0,0,0],1,true);
    }
    this.start();
  }
  /** Whoever sits on the pavement is walked around. */
  blocks(x:number,z:number,r:number){return this.spot.seated&&Math.hypot(this.who.x-x,this.who.z-z)<r+.34;}
  protected tick(dt:number) {
    const {who}=this;
    this.cool-=dt;
    if(!this.spot.seated)who.look=distance(who,this.pos)<7.5?this.pos:along(this.at,4);
    this.offers=this.cool<=0&&who.down<=0?[{at:who,r:3,label:this.pair(W.prompts.giveChange),act:()=>{this.wanted=true;}}]:[];
  }
  protected *script():Script {
    const {c,who}=this;
    for(;;) {
      yield* this.until(()=>this.wanted);
      this.wanted=false;this.cool=3.5;
      if(c.ui.profile.money<2){c.notify(this.pair(W.changeBroke),3600);continue;}
      const voice=W.voices.change[this.role.sex];
      this.pos.yaw=aim(this.pos,who);
      this.pay(-2);
      c.talk.clear();
      this.say(this.role.name,voice,pick(spoken(voice,W.change)));
      c.player.gesture='clip:give_item';
      try{yield* this.wait(1.1);}finally{c.player.gesture=undefined;}
    }
  }
}
/** The lines this voice has recorded, or all of them. */
const spoken=(who:string,list:readonly Pair[])=>{const own=list.filter(p=>recorded(who,p[0]));return own.length?own:list;};

// ------------------------------------------- Avenida Arequipa, late at night
const walkers:Role[]=[
  {name:'Av. Arequipa',model:'f_adult_17',fallback:2,coat:0x8a4636,scale:.95},
  {name:'Av. Arequipa',model:'f_adult_05',fallback:12,coat:0x5b2f55,scale:.96},
];
export const late=(hour:number)=>hour>=21||hour<5;
/** A grown woman in a coat under a street lamp: she waits, reads her phone,
 * takes a few steps, and answers a good evening. There is nothing to buy. */
export class Night extends Scene {
  readonly id:string;readonly at:Pose;
  private who:Extra;private cool=0;private wanted=false;
  constructor(c:City,ask:Ask,hand:Hold,private spot:typeof spots.night[number],private n=0) {
    super(c,ask,hand);
    const [x,y,z]=spot.at,at=this.at={x,z,y:c.world.height(x,z,y),yaw:spot.yaw};
    this.id='night '+z;
    this.who=this.add(walkers[n%2],at,.55);
    this.who.action='clip:f_idle_waiting_01';
    this.who.hold.put('left',n%2?'handbag_1':'handbag_0',[0,0,.01]);
    this.start();
  }
  protected tick(dt:number) {
    const {who}=this;
    this.cool-=dt;
    who.look=distance(who,this.pos)<7?this.pos:along(this.at,4);
    this.offers=this.cool<=0&&who.down<=0?[{at:who,r:3,label:this.pair(W.prompts.greetNight),act:()=>{this.wanted=true;}}]:[];
  }
  private *greet():Script {
    const {who,c}=this,voice=W.voices.night[this.n%2];
    this.wanted=false;this.cool=5;
    who.stop();who.hold.take('right');who.action='wave';
    this.pos.yaw=aim(this.pos,who);
    c.talk.clear();
    this.say(who.name,voice,pick(spoken(voice,W.night)));
    yield* this.wait(1.8);
    who.action='clip:f_idle_waiting_01';
    yield* this.hush();
  }
  protected *script():Script {
    const {who,spot}=this,ends=[site(spot.a),site(spot.b)];
    let step=0;
    for(;;) {
      who.action='clip:f_idle_waiting_01';
      yield* this.until(()=>this.wanted,5+Math.random()*5);
      const u=Math.random();
      if(this.wanted)yield* this.greet();
      else if(u<.4&&distance(ends[0],ends[1])>1.2) {
        who.go(ends[step++%2],.95,.25);
        yield* this.until(()=>who.arrived||this.wanted,7);
        who.stop();
      } else if(u<.8) {
        who.action='clip:f_cell_phone_textmessage';who.hold.put('right','phone',[.012,.012,.012],[Math.PI/2,0,0]);
        yield* this.until(()=>this.wanted,5+Math.random()*5);
        who.hold.take('right');
      }
    }
  }
}

// ------------------------------------------------------------ the cobrador
const barrio=(street:string)=>street.replace(/^(?:Avenida|Calle|Jirón|Av\.|Ca\.)\s+/,'').replace(/^(?:José|Mariscal|Alfredo|Mártir José)\s+/,'');
/** Hangs from the door of a passing combi and fills it with his voice. The
 * driver pulls up for a moment whenever somebody stands there to be called. */
export class Cobrador extends Scene {
  readonly id:string;
  private who:Extra;private stopped=false;private time=0;private quiet=0;
  constructor(c:City,ask:Ask,hand:Hold,private combi:Car) {
    super(c,ask,hand);
    this.id='combi';
    const who=this.who=this.add(COBRADOR_ROLE,combi,.7),{model}=combi;
    // He hangs out of the side on a folding step, with his back to the van.
    const pos=cobradorDoorPos(model.width),step=c.models.prop('step');
    who.ride(combi,pos);
    step.position.set(pos[0],pos[1],pos[2]);model.root.add(step);this.defer(()=>step.removeFromParent());
    who.person.root.rotation.y=COBRADOR_YAW;who.action='wave';
    this.start();
  }
  get at():Site{return this.combi;}
  /** Which streets he shouts depends on where the nearest line really goes. */
  private streets():[string,string] {
    const near=combiRoutes().map(r=>({r,d:Math.min(...r.stops.map(s=>distance(s,this.combi)))})).sort((a,b)=>a.d-b.d)[0].r;
    const names=[...new Set(near.stops.map(s=>barrio(s.street)))];
    return [names[0],names[1]??names[0]];
  }
  private cry() {
    const calls=texts.combi.calls,n=Math.floor(Math.random()*(calls.length+texts.combi.stops.length)),line=calls[n];
    if(line)this.c.talk.enqueue([{speaker:'Cobrador',text:this.pair([line[1],line[2]]),clip:`mobile/audio/combi/${line[0]}.mp3`}]);
    else this.say('Cobrador','cobrador',fill(texts.combi.stops[n-calls.length],...this.streets()));
  }
  protected tick(dt:number) {
    const {combi,c}=this,d=distance(combi,this.pos);
    this.time+=dt;this.quiet-=dt;
    if(!c.streets.cars.includes(combi)||combi===c.player.car||d>62){this.gone=true;return;}
    if(d<24&&this.quiet<=0&&!c.hushed&&!c.talk.speaking&&!c.player.car){this.quiet=16+Math.random()*10;this.cry();}
    this.who.action=Math.floor(this.time/2.6)%2?'clip:point':'wave';
  }
  private gone=false;
  protected *script():Script {
    const {combi,c}=this;
    while(!this.gone) {
      const d=distance(combi,this.pos),ahead=Math.abs(delta(combi.yaw,aim(combi,this.pos)))<1.1;
      if(!this.stopped&&!c.player.car&&d<17&&d>5&&ahead) {
        this.stopped=true;
        const at=along(combi,Math.max(combi.model.length*.5+2.4,d*Math.cos(delta(combi.yaw,aim(combi,this.pos)))-1));
        this.holds=[at];
        yield* this.until(()=>combi.speed<.2||this.gone,5);
        yield* this.wait(3.2);
        this.holds=[];
      }
      yield;
    }
  }
}
export const isCaller=(car:Car)=>isCombi(car)&&!!car.trip&&!car.locked;

/** Who stands where, at this hour. One of each kind is plenty for a phone. */
export class Corners {
  private combi=6;
  get perdido():PerdidoState{return this.c.ui.profile.street.perdido;}
  constructor(private c:City,private ask:Ask,private hand:Hold,private kitchen:Kitchen) {}
  next(list:readonly Corner[],fresh=false,solo=false):Corner|undefined {
    const {c}=this,{pos}=c.player,{hour}=c.ui.profile;
    const near=<S>(all:S[],at:(s:S)=>Point,r:number)=>all.map((s,i)=>({s,i,d:Math.hypot(at(s)[0]-pos.x,at(s)[2]-pos.z)})).filter(o=>o.d<r&&o.d>(fresh?1.2:22)&&c.world.ready(at(o.s)[0],at(o.s)[2])).sort((a,b)=>a.d-b.d)[0];
    const has=(k:string)=>list.some(s=>s.id.startsWith(k));
    const alone=(p:Point)=>list.every(s=>distance(s.at,site(p))>7);
    if(solo&&!has('perdido')) {
      const d=Math.hypot(CORNER.berth[0]-pos.x,CORNER.berth[2]-pos.z);
      if(this.perdido.wait<=0&&d<NEAR&&d>(fresh?1.2:30)&&c.world.ready(CORNER.berth[0],CORNER.berth[2]))
        return new Perdido(c,this.ask,this.hand,CORNER,this.perdido);
    }
    if(hour>=8&&hour<21.5&&!has('clown')){const f=near(spots.clowns,s=>s.stage,72);if(f)return new Clown(c,this.ask,this.hand,f.s,f.i);}
    if(hour>=7&&hour<21&&!has('flowers')){const f=near(spots.flowers.filter(s=>alone(s.at)),s=>s.at,68);if(f)return new Flowers(c,this.ask,this.hand,f.s,f.i);}
    if(!has('dog')){const f=near(spots.dogs.filter(s=>alone(s.a)),s=>s.a,64);if(f)return new Stray(c,this.ask,this.hand,f.s,this.kitchen,f.i);}
    if(!has('change')){const f=near(spots.change.filter(s=>alone(s.at)),s=>s.at,64);if(f)return new Change(c,this.ask,this.hand,f.s,f.i);}
    if(late(hour)&&!has('night')){const f=near(spots.night,s=>s.at,68);if(f)return new Night(c,this.ask,this.hand,f.s,f.i);}
    if(!has('combi')&&--this.combi<0) {
      const car=c.streets.cars.filter(v=>isCaller(v)&&v!==c.player.car&&distance(v,pos)<48&&distance(v,pos)>12).sort((a,b)=>distance(a,pos)-distance(b,pos))[0];
      if(car){this.combi=26;return new Cobrador(c,this.ask,this.hand,car);}
    }
  }
  stale(s:Corner) {
    if(s.id==='perdido')return false;
    const {hour}=this.c.ui.profile;
    if(distance(s.at,this.c.player.pos)>102)return true;
    if(s.busy)return false;
    return s.id.startsWith('clown')?hour<8||hour>=21.5:s.id.startsWith('flowers')?hour<7||hour>=21:s.id.startsWith('night')?!late(hour):false;
  }
}
