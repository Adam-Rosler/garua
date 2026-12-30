import * as T from 'three';
import {LUNA_ABORT_SPEED,LUNA_BREATH,LUNA_CREEP_LIMIT,LUNA_CUE_DIST,LUNA_STAND_SPEED,LUNA_WAIT_SECS,canLunaOnMe,fleeSpeed,footSpeed,pressure,toll} from '../../game/live/theft/rules';
import type {Pose,Ride,RideMode,Site} from '../navigation';
import {isCombi} from '../transit';
import {aim,along,distance,type Car} from '../streets';
import {delta} from '../graphics';
import {Scene,type City,type Script} from './scene';
import type {Ask} from './ask';
import type {Extra,Hold,Role} from './actor';
import {Bike,Haul,Track} from './track';
import {Loot,Shards,type LootKind} from './loot';
import {schoolNear,texts,type Pair} from './texts';

const W=texts.theft;
type Neighbour=Role&{sex:'m'|'f';voice:string};
export const neighbours:Neighbour[]=[
  {name:'Yesenia',voice:'yesenia',sex:'f',model:'f_adult_17',fallback:2,coat:0x7fb0a4},
  {name:'Milagros',voice:'milagros',sex:'f',model:'f_adult_01',fallback:6,coat:0xc7707d},
  {name:'Charo',voice:'charo',sex:'f',model:'f_adult_13',fallback:8,coat:0xb79a55},
  {name:'Fabián',voice:'fabian',sex:'m',model:'m_adult_03',fallback:7,coat:0x5d7fa8},
];
const crooks:Role[]=[
  {name:'Choro',model:'m_adult_12',fallback:11,coat:0x1c2026},
  {name:'Choro',model:'m_adult_06',fallback:3,coat:0x2f3a3a},
  {name:'Choro',model:'m_adult_12',fallback:11,coat:0x4b1f22},
];
const pick=<X>(list:X[])=>list[Math.floor(Math.random()*list.length)];
const theirs=(who:string,keys:string[])=>{const own=keys.filter(k=>W[k][2].split(' ').includes(who));return W[pick(own.length?own:keys)];};
const things:Record<LootKind,Pair>={phone:['el celular','the phone'],purse:['la cartera','the purse'],wallet:['tu billetera','your wallet'],wheel:['la llanta','the wheel']};

/** What the encounters share: masked people, a thing to win back, a chase
 * that a runner can win too, and a neighbour who says thank you. */
abstract class Theft extends Scene {
  protected loot?:Loot;
  protected bike?:Bike;
  protected haul?:Haul;
  protected shards?:Shards;
  protected hits=new Set<Extra>();
  protected thieves=new Set<Extra>();
  private slinking:{who:Extra;time:number}[]=[];
  constructor(c:City,ask:Ask,hand:Hold){super(c,ask,hand);this.start();}
  protected get walking(){return !this.c.player.car;}
  foe(who:Extra){return this.thieves.has(who);}
  strike(who:Extra) {
    if(!this.thieves.has(who))return false;
    this.hits.add(who);
    if(!who.mounted)who.down=Math.max(who.down,4.5);
    return true;
  }
  protected take(kind:LootKind){const l=this.loot=new Loot(this.c,kind);this.defer(()=>l.dispose());return l;}
  protected thief(at:Pose,n:number,cover:'helmet'|'mask') {
    const a=this.add(crooks[n%crooks.length],at,n*.3);
    if(cover==='helmet')a.hold.put('head','helmet_full');
    else {a.hold.put('mouth','bandana',[0,.167,-.121]);a.hold.put('head','cap');}
    this.thieves.add(a);
    return a;
  }
  protected *road(mode:RideMode,at:Pose=this.pos):Script<Ride|undefined> {
    let ride:Ride|undefined,done=false;
    void this.c.nav.ride(at,mode).then(r=>{ride=r;done=true;});
    yield* this.until(()=>done,3);
    return ride;
  }
  protected tick(dt:number) {
    this.bike?.update(dt,this.c.night());
    this.haul?.update(dt);
    this.loot?.update(dt);
    if(this.shards?.update(dt))this.shards=undefined;
    for(const s of this.slinking) {
      s.time+=dt;
      if(s.who.down>0)continue;
      if(!s.who.goal)s.who.go(this.away(s.who),4.4,1);
      if(s.time>18||distance(s.who,this.pos)>48)this.remove(s.who);
    }
    this.slinking=this.slinking.filter(s=>s.time<=18&&this.cast.includes(s.who));
  }
  private away(a:Extra):Site{const yaw=aim(this.pos,a);return {x:a.x+Math.sin(yaw)*22,z:a.z+Math.cos(yaw)*22};}
  /** Up again after a while and off round the corner. Nobody is hurt. */
  protected slink(a:Extra){a.action=undefined;a.look=undefined;this.slinking.push({who:a,time:0});}
  protected shout(name:string,who:string,line:Pair){this.c.talk.clear();this.say(name,who,line);}
  /** Money taken by a thief who still runs. It is safe if the scene breaks off. */
  protected rob() {
    const {profile}=this.c.ui,n=toll(profile.money);
    profile.money-=n;profile.street.held=n;
    this.c.save();
    this.defer(()=>this.repay());
    return n;
  }
  protected repay(){const {profile}=this.c.ui,n=profile.street.held;profile.street.held=0;profile.money+=n;if(n)this.c.save();return n;}
  protected reward(amount:number,why:Pair) {
    this.c.ui.profile.street.helped++;
    if(amount)this.pay(amount,this.pair(why));
    else {void this.c.ui.audio.play('ui_checkpoint',.7);this.c.notify(this.pair(why),2800);this.c.save();}
  }
  /** Pick it up and bring it home. Following is up to the player. */
  protected *recover(owner?:Extra):Script<'back'|'kept'> {
    const {t}=this,loot=this.loot!,[es,en]=things[loot.kind];
    this.busy=false;
    yield* this.until(()=>loot.where==='ground',5);
    let got=false,far=0;
    this.goal=t(`Recoge ${es}`,`Pick up ${en}`);
    this.offers=[{at:loot,r:1.95,first:4,label:loot.kind==='wheel'?t('Cargar la llanta','Lift the wheel'):t('Recoger','Pick up'),act:()=>{got=true;}}];
    while(!got) {
      const dt=yield;
      this.target={x:loot.x,z:loot.z,name:t(es,en),kind:'mission'};
      far=distance(loot,this.pos)>170?far+dt:0;
      if(far>8)return 'kept';
    }
    this.offers=[];
    const {player}=this.c,heavy=loot.kind==='wheel';
    player.gesture='clip:pickup_floor';
    yield* this.wait(.42);
    loot.hold(this.hand);
    yield* this.wait(.4);
    player.gesture=undefined;
    if(!owner)return 'back';
    if(heavy){player.burden=.7;this.defer(()=>{player.burden=1;player.gesture=undefined;});player.gesture='clip:carry_box';}
    this.goal=heavy?t('Lleva la llanta al carro','Bring the wheel to the car'):t(`Devuélvele ${es} a ${owner.name}`,`Give ${en} back to ${owner.name}`);
    got=false;far=0;
    // A long chase ends far from home. Only walking away from the owner counts.
    let best=Infinity;
    const place=heavy?this.hub:undefined;
    while(!got) {
      const dt=yield,d=distance(owner,this.pos);
      if(player.car&&heavy)player.gesture=undefined;else if(heavy)player.gesture='clip:carry_box';
      const at:Site=place??owner;
      this.target={x:at.x,z:at.z,name:owner.name,kind:'mission'};
      this.offers=[{at,r:place?1.9:2.7,first:4,label:place?t('Poner la llanta','Fit the wheel'):t('Devolver','Give it back'),act:()=>{got=true;}}];
      // The owner comes to meet you for the last stretch.
      if(!place&&d<34&&d>2.4&&!owner.goal&&owner.down<=0)owner.go({x:this.pos.x,z:this.pos.z},2.9,2);
      if(d<=2.2)owner.stop();
      owner.look=this.pos;
      const left=distance(at,this.pos);
      best=Math.min(best,left);
      far=left>best+150?far+dt:0;
      if(far>8)return 'kept';
    }
    this.offers=[];this.target=undefined;
    return 'back';
  }
  protected hub?:Site;
  protected *thank(owner:Extra,voice:string,keys:string[]):Script {
    const {player}=this.c;
    player.burden=1;player.gesture='clip:give_item';owner.stop();owner.look=this.pos;
    yield* this.wait(.7);
    this.hand.take('right');this.loot!.dispose();
    player.gesture=undefined;owner.action='clip:give_item';
    yield* this.line(owner.name,voice,theirs(voice,keys));
    owner.action=undefined;
  }
  /** Stay close to them until their nerves give out. */
  protected *hunt(at:()=>Pose&{speed:number},want:(v:number)=>void,barks:(n:number)=>void,more:()=>Script,down:()=>boolean,wheels:number):Script<'dropped'|'down'|'lost'> {
    let nerve=0,lost=0,time=0,warned=0;
    for(;;) {
      const dt=yield,m=at(),d=distance(m,this.pos),{player}=this.c,driving=!!player.car;
      time+=dt;
      if(down())return 'down';
      // On foot nobody outruns an engine: the street is full and they weave.
      want(fleeSpeed(d,driving)*(driving?wheels:.55));
      nerve=pressure(nerve,d,Math.abs(player.speed),dt);
      if(nerve>=1)return 'dropped';
      if(nerve>.4&&warned===0||nerve>.72&&warned===1){barks(warned++);}
      lost=d>(driving?190:95)?lost+dt:0;
      if(lost>4.5||time>130)return 'lost';
      yield* more();
    }
  }
}

/** Two on a motorbike, and somebody with a phone in their hand. */
export class Snatch extends Theft {
  private hand2!:Extra;private pilot!:Extra;private track!:Track;private at=0;
  private *gang(ride:Ride) {
    this.track=new Track(ride.track);this.at=ride.at;
    const {c}=this,bike=this.bike=new Bike(this.track,c.models,c.world,c.streets,c.group,2+Math.floor(Math.random()*3));
    this.defer(()=>bike.dispose());
    const n=Math.floor(Math.random()*3);
    this.pilot=this.thief(bike,n,'helmet');this.pilot.ride(bike,bike.model.seat!);
    this.hand2=this.thief(bike,n+1,Math.random()<.5?'helmet':'mask');this.hand2.ride(bike,bike.model.pillion);
    this.hand2.action='clip:moto_pillion';
    bike.want=0;
  }
  private get clear() {
    for(let s=0;s<this.at+26;s+=3){const q=this.track.pose(s);if(this.c.streets.hitCar(q.x,q.z,q.y,.9))return false;}
    return true;
  }
  strike(who:Extra) {
    const yes=super.strike(who);
    if(yes&&who.mounted)this.spill();
    return yes;
  }
  private fell=false;
  /** Off the bike and into the road, a soft landing in this city. */
  private spill() {
    const bike=this.bike!;
    if(this.fell)return;
    this.fell=true;
    const {loot}=this,yaw=bike.yaw,v=bike.speed;
    bike.fallen=true;bike.want=0;
    [this.pilot,this.hand2].forEach((a,i)=>{
      if(!a.mounted)return;
      const q=along(bike,-.5-i*.75,i?.95:-.9);
      a.alight(this.foot(q,bike.y,yaw+(i?.6:-.5),.2)??{x:bike.x,y:bike.y,z:bike.z,yaw});
      a.action=undefined;a.down=4.5+i;
    });
    this.sound('crash_medium_1',bike,.8,1.2);
    if(loot?.where==='hand')loot.toss(bike.x,bike.y+1,bike.z,Math.sin(yaw)*Math.min(4,v*.4)-Math.cos(yaw)*1.4,2,Math.cos(yaw)*Math.min(4,v*.4)+Math.sin(yaw)*1.4);
  }
  private pull():void {
    const bike=this.bike!;
    this.offers=[];
    if(this.fell||distance(bike,this.pos)>3.4)return;
    this.pos.yaw=aim(this.pos,bike);
    void this.c.ui.audio.play('punch_2',.8);
    this.spill();
  }
  protected tick(dt:number) {
    super.tick(dt);
    const {bike}=this,{car}=this.c.player;
    if(!bike||bike.fallen)return;
    if(bike.touched(car)){car!.speed*=.72;this.spill();}
  }
  protected *script():Script {
    const {c}=this,{player}=c;
    const mine=!player.car&&player.speed<2.2&&c.ui.profile.money>=20&&Math.random()<.4;
    let ride=mine?yield* this.road('passer'):undefined;
    const me=!!ride;
    ride??=yield* this.road('snatch');
    if(!ride?.kerb||schoolNear(ride.kerb.x,ride.kerb.z))return;
    if(me)yield* this.onMe(ride);
    else yield* this.witness(ride);
  }
  private *approach(ride:Ride):Script<boolean> {
    const lane=new Track(ride.track).pose(ride.at),kerb=ride.kerb!;
    const side=Math.max(0,-(kerb.x-lane.x)*Math.cos(kerb.yaw)+(kerb.z-lane.z)*Math.sin(kerb.yaw)-1.25);
    yield* this.gang(ride);
    if(!(yield* this.until(()=>this.clear,26)))return false;
    const bike=this.bike!;
    bike.side=Math.min(side,3.4);bike.want=bike.speed=9;
    return true;
  }
  private *getaway(goal:Pair):Script<'dropped'|'down'|'lost'> {
    const bike=this.bike!,{t}=this;
    this.busy=false;this.goal=this.pair(goal);
    const r=yield* this.hunt(()=>bike,v=>{
      bike.want=v;
      this.target={x:bike.x,z:bike.z,name:t('Los choros','The thieves'),kind:'mission',color:'#ff5a3c'};
      const d=distance(bike,this.pos);
      this.offers=d<3.3?[{at:bike,r:3.3,first:6,label:t('¡Jalarlo de la moto!','Pull him off the bike!'),act:()=>this.pull()}]:[];
    },n=>this.shout('Choro','choro_mano',n?W.moto_nervio_1:W.moto_nervio_0),()=>this.onward(),()=>this.fell,1);
    this.offers=[];
    if(r==='dropped') {
      const {loot}=this;
      this.shout('Choro','choro_mano',pick([W.moto_toma_0,W.moto_toma_1]));
      loot!.toss(bike.x,bike.y+1.2,bike.z,Math.sin(bike.yaw)*bike.speed*.35-Math.cos(bike.yaw)*1.4,2.6,Math.cos(bike.yaw)*bike.speed*.35+Math.sin(bike.yaw)*1.4);
      bike.want=14;
    }
    if(r==='down'){this.shout('Choro','choro_mano',W.moto_pierna);this.slink(this.pilot);this.slink(this.hand2);}
    return r;
  }
  private asking=false;
  private *onward():Script {
    const bike=this.bike!;
    if(this.asking||bike.track.length-bike.s>90)return;
    this.asking=true;
    const end=bike.track.pose(bike.track.length);
    void this.c.nav.ride({...end,yaw:bike.track.heading(bike.track.length-2)},'flee').then(r=>{
      if(!r||this.over)return;
      const old=bike.track.points,joined=new Float32Array(old.length+r.track.length);
      joined.set(old);joined.set(r.track,old.length);
      bike.track=new Track(joined);this.asking=false;
    });
  }
  private *witness(ride:Ride):Script {
    const {t,c}=this,kerb=ride.kerb!,stand=this.foot(kerb,kerb.y,kerb.yaw+.95);
    if(!stand)return;
    const kind:LootKind=Math.random()<.55?'phone':'purse',who=pick(kind==='purse'?neighbours.filter(n=>n.sex==='f'):neighbours);
    const b=this.add(who,stand,.4),loot=this.take(kind);
    loot.hold(b.hold);b.action=kind==='phone'?'clip:$_cell_phone_talk_01':undefined;
    // It happens when you can see it happen, or not at all.
    const seen=yield* this.until(()=>{const d=distance(b,this.pos);return d<13||d<34&&this.facing(b,.75);},60);
    if(!seen||!(yield* this.approach(ride)))return;
    const bike=this.bike!,spoil=()=>this.fell||this.hits.size>0;
    let shouted=false;
    this.offers=[{at:b,r:15,first:5,label:t('¡Oe! Avisarle','Hey! Warn them'),act:()=>{shouted=true;this.offers=[];this.mine(['¡Oe, cuidado, la moto!','Hey, watch out, the bike!']);}}];
    yield* this.until(()=>{if(bike.s>this.at-16)bike.want=6.6;return bike.s>=this.at-.5||spoil()||shouted;},14);
    this.offers=[];
    if(shouted||spoil()) {
      loot.hold(b.hold);b.action=undefined;b.look=this.pos;
      this.shout('Choro','choro_mano',W.moto_nada);
      bike.want=13;
      if(this.fell){this.slink(this.pilot);this.slink(this.hand2);}
      yield* this.wait(1.6);
      b.go({x:this.pos.x,z:this.pos.z},2,2.2);
      yield* this.line(b.name,who.voice,theirs(who.voice,['moto_salvo']));
      this.reward(0,['Buen ojo','Good eye']);
      yield* this.wait(2.5);return;
    }
    // One reach, and it is gone.
    this.hand2.action='clip:point';
    yield* this.wait(.16);
    loot.hold(this.hand2.hold);
    yield* this.wait(.22);
    this.hand2.action='clip:moto_pillion';
    b.action='clip:point';b.look=bike;
    this.shout(b.name,who.voice,theirs(who.voice,['moto_grito_0','moto_grito_1','moto_grito_2']));
    bike.want=13;bike.side=0;
    const r=yield* this.getaway([`Persigue a la moto y recupera ${kind==='phone'?'el celular':'la cartera'}`,`Chase the bike and get the ${kind} back`]);
    if(r==='lost'){c.notify(t('Se te fueron por la siguiente cuadra.','They got away round the next block.'),3400);return;}
    if((yield* this.recover(b))==='kept'){c.notify(t('Te quedaste con algo que no era tuyo. En el barrio ya se comenta.','You kept something that was not yours. The barrio is already talking.'),4000);return;}
    this.goal=undefined;
    yield* this.thank(b,who.voice,['moto_gracias_0','moto_gracias_1']);
    this.reward(25+Math.round(Math.random()*4)*5,['Propina por un rescate','Tip for a rescue']);
    yield* this.wait(5);
  }
  private *onMe(ride:Ride):Script {
    const {t,c}=this,{player}=c,loot=this.take('wallet'),home={...this.pos};
    if(!(yield* this.approach(ride)))return;
    const bike=this.bike!;
    let hop=0,cued=false;
    const left=()=>this.at-bike.s;
    yield* this.until(()=>{
      if(left()<30&&!cued){cued=true;this.shout(t('Una señora','A woman'),'senora',W.moto_aviso);this.sound('horn_taxi_1',bike,.3,1.6);}
      if(left()<16)bike.want=7;
      const near=left()<17&&left()>.6;
      this.offers=near&&!hop?[{at:this.pos,r:9,first:9,label:t('¡Esquivar!','Dodge!'),act:()=>{hop=1;this.offers=[];player.jump();player.shove(aim(bike.track.pose(this.at),this.pos),1.5);}}]:[];
      return left()<=.5||this.fell||!!player.car;
    },16);
    this.offers=[];
    if(this.fell||hop||player.car||distance(home,this.pos)>2.4||distance(bike,this.pos)>5) {
      this.shout('Choro','choro_mano',W.moto_nada);bike.want=14;
      if(this.fell){this.slink(this.pilot);this.slink(this.hand2);}
      this.reward(0,['Buenos reflejos','Good reflexes']);
      c.notify(t('Se fueron con las manos vacías.','They left empty-handed.'),3000);
      yield* this.wait(5);return;
    }
    this.hand2.action='clip:point';
    yield* this.wait(.2);
    loot.hold(this.hand2.hold);this.rob();
    void c.ui.audio.play('punch_whoosh_1',.8);
    yield* this.wait(.25);
    this.hand2.action='clip:moto_pillion';bike.want=13;bike.side=0;
    c.notify(t('¡Te arrancharon la billetera! Alcánzalos','They snatched your wallet! Catch them'),3400);
    const r=yield* this.getaway(['Recupera tu billetera','Get your wallet back']);
    if(r==='lost'||(yield* this.recover())==='kept') {
      const n=c.ui.profile.street.held;
      c.ui.profile.street.held=0;c.save();
      c.notify(t(`Perdiste S/ ${n}. En la próxima, lejos de la pista.`,`You lost S/ ${n}. Next time, stay away from the kerb.`),4200);return;
    }
    this.repay();this.goal=undefined;
    this.reward(0,['Recuperaste lo tuyo','You got it back']);
    c.notify(t('Billetera completa. Hasta el carné está.','Wallet intact. Even the ID is there.'),3400);
    yield* this.wait(1);
    this.hand.take('right');
    yield* this.wait(3);
  }
}

/** The kerb with a parked car, a step to the left of the pavement. */
function *berth(this:Theft&{road:any;c:City},limit:number):Script<{at:Pose;kerb:Pose;track:Track;s:number}|undefined> {
  for(let i=0;i<4;i++) {
    const ride:Ride|undefined=yield* this.road('snatch');
    if(!ride?.kerb||schoolNear(ride.kerb.x,ride.kerb.z))continue;
    const track=new Track(ride.track),{kerb}=ride,lane=track.pose(ride.at),lat=-(kerb.x-lane.x)*Math.cos(kerb.yaw)+(kerb.z-lane.z)*Math.sin(kerb.yaw);
    const {world,streets}=this.c;
    // The car stands where the road ends: feel for the step up to the pavement.
    let edge=lat-.8,last=world.height(lane.x,lane.z,lane.y);
    for(let r=1.2;r<lat;r+=.15) {
      const q=along(lane,0,r),h=world.height(q.x,q.z,lane.y);
      if(h-last>.055){edge=r;break;}
      last=h;
    }
    const at={...along({...lane,yaw:kerb.yaw},0,Math.max(1,edge-1.1)),y:lane.y,yaw:kerb.yaw};
    at.y=world.height(at.x,at.z,lane.y);
    if(!streets.clearCar(at,1.5+limit,.92)||distance(at,this.pos)<9)continue;
    return {at,kerb,track,s:ride.at};
  }
}

/** A handbag on the front seat and a driver on the phone — or a thief at your own parked window. */
export class Window extends Theft {
  protected *script():Script {
    const {t,c}=this,{player}=c,ownCar=player.car;
    if(ownCar) {
      const regular=!isCombi(ownCar)&&ownCar.model.width>=1.5;
      const standing=()=>player.car===ownCar&&regular&&Math.abs(ownCar.speed)<LUNA_STAND_SPEED;
      if(standing()) {
        if(!canLunaOnMe(true,ownCar.speed,c.ui.profile.money,!schoolNear(this.pos.x,this.pos.z,150),regular))return;
        let stood=0;
        while(stood<LUNA_WAIT_SECS) {
          const dt=yield;
          if(!standing())return;
          stood+=dt;
        }
        if(standing()&&canLunaOnMe(true,ownCar.speed,c.ui.profile.money,!schoolNear(ownCar.x,ownCar.z,150),regular))yield* this.onMe(ownCar);
        return;
      }
      if(Math.abs(ownCar.speed)>9)return;
    }
    const site=yield* berth.call(this as any,0);
    if(!site)return;
    const {at}=site,who=pick(neighbours.filter(n=>n.sex==='f')),car=this.car(at,1+Math.floor(Math.random()*3));
    car.model.update(0,0,0,false,c.night());
    // The door towards the pavement: right-hand side, front seat.
    const w=car.model.width/2,door=along(at,.25,w+.62),pane=along(at,.2,w-.12);
    const owner=this.add(who,{...along(at,1.1,w+.95),y:at.y,yaw:at.yaw+2.4},.6);
    owner.action='clip:$_cell_phone_talk_01';owner.hold.put('right','phone',[.012,.012,.012],[Math.PI/2,0,0]);
    owner.y=c.world.height(owner.x,owner.z,at.y);
    const from=this.foot(along(at,-13,w+1.3),at.y,at.yaw)??this.foot(along(at,-9,w+1.1),at.y,at.yaw);
    if(!from)return;
    owner.go(along(at,4.6,w+1.2),.8,.4);
    const loot=this.take('purse');
    loot.set(pane.x,at.y+.98,pane.z,at.yaw+1.2);
    if(!(yield* this.until(()=>{const d=distance(at,this.pos);return d<12||d<34&&this.facing(at,.75);},60)))return;
    const man=this.thief(from,Math.floor(Math.random()*3),'mask');
    let warned=false;
    const ok=()=>!warned&&!this.hits.has(man)&&man.down<=0;
    const cry=()=>{this.offers=ok()&&distance(man,this.pos)<15?[{at:man,r:15,first:6,label:t('¡Oe! Gritarle','Hey! Shout at him'),act:()=>{warned=true;this.offers=[];this.mine(W.luna_oe);}}]:[];};
    man.go(along(at,-4.5,w+1.2),1.35);
    yield* this.until(()=>{cry();return man.arrived||!ok();},16);
    if(ok()){man.look=this.pos;const until=1.4;let k=0;while(k<until&&ok()){k+=yield;cry();}}
    if(ok()){man.look=undefined;man.go(door,3.4,.3);yield* this.until(()=>{cry();return man.arrived||!ok();},6);}
    this.offers=[];
    if(!ok()) {
      if(this.hits.has(man))this.shout('Choro','choro_luna',W.luna_ya);
      else {yield* this.hush(3);this.shout('Choro','choro_luna',pick([W.luna_nada,W.luna_sapo]));}
      this.slink(man);
      yield* this.wait(1.5);
      owner.hold.take('right');owner.action=undefined;owner.look=this.pos;
      yield* this.hush(4);
      yield* this.line(owner.name,who.voice,theirs(who.voice,['luna_salvo']));
      this.reward(10,['Gracias por avisar','Thanks for the warning']);
      yield* this.wait(4);return;
    }
    man.yaw=aim(man,at);man.action='clip:car_break_window';
    yield* this.wait(.34);
    this.sound('crash_medium_1',at,.75,1.75);
    this.shards=new Shards(c,new T.Vector3(...[along(at,.2,w)].flatMap(q=>[q.x,at.y+1.14,q.z]) as [number,number,number]),new T.Vector3(-Math.cos(at.yaw),0,Math.sin(at.yaw)));
    this.defer(()=>this.shards?.dispose());
    yield* this.wait(.4);
    loot.hold(man.hold);
    owner.hold.take('right');owner.action='clip:point';owner.look=man;
    this.shout(owner.name,who.voice,theirs(who.voice,['luna_grito_0','luna_grito_1']));
    man.action=undefined;
    if((yield* this.chaseFoot(man,['Alcanza al choro y recupera la cartera','Catch the thief and get the purse back']))==='lost') {
      c.notify(t('Se metió por un pasaje. Lo perdiste.','He slipped into an alley. You lost him.'),3400);return;
    }
    loot.toss(man.x,man.y+1,man.z,Math.sin(man.yaw)*2,1.6,Math.cos(man.yaw)*2);
    this.shout('Choro','choro_luna',W.luna_llevatela);this.slink(man);
    if((yield* this.recover(owner))==='kept')return;
    this.goal=undefined;
    yield* this.thank(owner,who.voice,['luna_gracias_0','luna_gracias_1']);
    this.reward(30+Math.round(Math.random()*4)*5,['Propina por un rescate','Tip for a rescue']);
    yield* this.wait(5);
  }
  /** The player sits behind the wheel of a parked car: drive off on the warning or chase down the wallet. */
  private *onMe(car:Car):Script {
    const {t,c}=this,w=car.model.width/2;
    const spots:[number,number][]=[[-17,3.2],[-14,4.4],[-13,w+1.5],[-10,w+1.4],[15,3.6],[13,w+1.5]];
    let from:Pose|undefined,fallback:Pose|undefined;
    for(const [ahead,side] of spots) {
      const q=this.foot(along(car,ahead,side),car.y,car.yaw);
      if(!q||schoolNear(q.x,q.z,150))continue;
      fallback??=q;
      if(!this.facing(q,1.05)){from=q;break;}
    }
    from??=fallback;
    if(!from)return;
    const loot=this.take('wallet'),man=this.thief({...from,yaw:aim(from,car)},Math.floor(Math.random()*3),'mask');
    const door=()=>along(car,.25,w+.62);
    const ok=()=>c.player.car===car&&Math.abs(car.speed)<LUNA_ABORT_SPEED&&!this.hits.has(man)&&man.down<=0&&distance(man,car)<32;
    man.go(door(),2.9,.45);
    let elapsed=0,cued=false;
    while(elapsed<=LUNA_CREEP_LIMIT&&ok()) {
      const dt=yield;elapsed+=dt;
      if(!cued&&distance(man,car)<LUNA_CUE_DIST) {
        cued=true;
        this.shout('Ambulante','ambulante',W.luna_aviso);
        c.notify(t('¡Arranca! ¡Cuidado con la luna!','Drive off! Watch your window!'),4000);
      }
      if(distance(man,door())<.85)break;
    }
    let got=false;
    if(ok()&&elapsed<=LUNA_CREEP_LIMIT&&distance(man,door())<.85) {
      man.stop();man.yaw=aim(man,car);man.action='clip:car_break_window';
      yield* this.wait(.34);
      if(ok()&&distance(man,door())<1&&!schoolNear(car.x,car.z,150)) {
        const pane=along(car,.2,w);
        this.sound('crash_medium_1',car,.85,1.75);
        this.shards=new Shards(c,new T.Vector3(pane.x,car.y+1.14,pane.z),new T.Vector3(-Math.cos(car.yaw),0,Math.sin(car.yaw)));
        this.defer(()=>this.shards?.dispose());
        yield* this.wait(.38);
        if(ok()&&distance(man,door())<1.35) {
          loot.hold(man.hold);
          this.rob();
          got=true;
        }
      }
      man.action=undefined;
    }
    if(!got) {
      this.slink(man);
      if(c.player.car===car&&Math.abs(car.speed)>=LUNA_ABORT_SPEED) {
        this.reward(0,['Buenos reflejos','Good reflexes']);
        c.notify(t('Se quedó con las ganas.','He is left standing there.'),3200);
      }
      yield* this.wait(3);return;
    }
    c.notify(t('¡Te sacaron la billetera!','They took your wallet!'),3200);
    const r=yield* this.chaseFoot(man,['Recupera tu billetera','Get your wallet back'],LUNA_BREATH,
      ['Bájate y corre','Get out and run']);
    if(r==='caught') {
      loot.toss(man.x,man.y+1,man.z,Math.sin(man.yaw)*2,1.6,Math.cos(man.yaw)*2);
      this.shout('Choro','choro_luna',W.luna_toma);this.slink(man);
      if((yield* this.recover())==='back') {
        this.repay();this.goal=undefined;this.target=undefined;
        this.reward(0,['Recuperaste lo tuyo','You got it back']);
        c.notify(t('Recuperaste tu billetera.','You got your wallet back.'),3400);
        yield* this.wait(1);
        this.hand.take('right');
        yield* this.wait(3);return;
      }
    }
    const lost=c.ui.profile.street.held;
    c.ui.profile.street.held=0;c.save();
    this.goal=undefined;this.target=undefined;
    c.notify(t(`Perdiste S/ ${lost} y una luna.`,`You lost S/ ${lost} and a window.`),4200);
  }
  /** On foot he is fast, but not for long. Shared by bystander and own-car window smashes. */
  private *chaseFoot(man:Extra,goal:Pair,breath?:number,drivingGoal?:Pair):Script<'caught'|'lost'> {
    const {t,c}=this;
    let time=0,lost=0,grabbed=false,bearing=aim(this.pos,man),turn=0;
    for(;;) {
      this.goal=this.pair(drivingGoal&&c.player.car?drivingGoal:goal);
      const dt=yield,d=distance(man,this.pos);
      time+=dt;
      if(man.down>0||this.hits.has(man)||grabbed)break;
      const {car:mine}=c.player;
      if(mine&&Math.abs(mine.speed)>2&&d<2.6){mine.speed*=.7;break;}
      lost=d>85?lost+dt:0;
      if(lost>4||time>100){this.offers=[];return 'lost';}
      const pace=footSpeed(d,time,breath);
      if((turn-=dt)<=0||man.arrived) {
        turn=.9;
        const base=aim(this.pos,man),prefer=Math.abs(delta(bearing,base))<1.7?bearing:base;
        // Down whichever stretch of pavement is open the longest.
        let best=prefer,score=-1;
        for(const k of [0,.45,-.45,.9,-.9,1.4,-1.4]) {
          let free=0;
          for(let m=1;m<13;m+=1.2){const q=along({...man,yaw:prefer+k},m);if(!c.world.ready(q.x,q.z)||c.world.blocked(q.x,q.z,.35,man.y)||c.streets.hitCar(q.x,q.z,man.y,.4))break;free=m;}
          const s=free-Math.abs(k)*2.4;
          if(s>score){score=s;best=prefer+k;}
        }
        bearing=best;man.go(along({...man,yaw:bearing},14),pace,.6);
      }
      if(man.goal)man.goal.pace=pace;
      this.target={x:man.x,z:man.z,name:t('El choro','The thief'),kind:'mission',color:'#ff5a3c'};
      this.offers=d<2.7?[{at:man,r:2.7,first:6,label:t('Agarrarlo','Grab him'),act:()=>{grabbed=true;void c.ui.audio.play('punch_2',.75);}}]:[];
    }
    this.offers=[];man.stop();man.down=5;
    return 'caught';
  }
}

/** A car on bricks and an old red sedan with the engine running. */
export class Wheel extends Theft {
  protected *script():Script {
    const {t,c}=this,site=yield* berth.call(this as any,.5);
    if(!site)return;
    const {at,track,s}=site,who=pick(neighbours),car=this.car(at,1+Math.floor(Math.random()*2));
    const bay=along(at,7.4),lane=track.pose(s+7.4),near={x:bay.x,z:bay.z,y:c.world.height(bay.x,bay.z,at.y),yaw:at.yaw};
    if(!c.streets.clearCar(near,1.7,.9))return;
    const flight=this.car(near,17);
    const wheel=car.model.wheels[3],place=along(at,wheel[2],Math.abs(wheel[0])+.62),hub=along(at,wheel[2],Math.abs(wheel[0]));
    this.hub=place;
    const man=this.thief({...place,y:c.world.height(place.x,place.z,at.y),yaw:at.yaw+Math.PI/2},Math.floor(Math.random()*3),'mask');
    man.yaw=aim(place,hub);man.action='clip:m_crouch_idle';
    const from=this.foot(along(at,-16,car.model.width/2+1.6),at.y)??this.foot(along(at,-10,car.model.width/2+1.4),at.y);
    if(!from)return;
    const owner=this.add(who,{...from,yaw:at.yaw+Math.PI+.5},.2);
    owner.action='clip:$_cell_phone_talk_01';owner.hold.put('right','phone',[.012,.012,.012],[Math.PI/2,0,0]);
    if(!(yield* this.until(()=>{const d=distance(at,this.pos);return d<14||d<36&&this.facing(at,.75);},70)))return;
    let alarm=false;
    const caught=()=>alarm||this.hits.has(man)||man.down>0||this.walking&&distance(man,this.pos)<3.2;
    const cry=()=>{this.offers=!alarm&&this.walking&&distance(man,this.pos)<16?[{at:man,r:16,first:5,label:t('¡Oe! Gritarles','Hey! Shout at them'),act:()=>{alarm=true;this.offers=[];this.mine(W.llanta_oe);}}]:[];};
    const flee=(line:Pair)=>{
      this.shout('Campana','campana',line);this.sound('horn_taxi_1',flight,.7,.85);
      man.action=undefined;man.look=undefined;
      man.go(along(flight,-.4,flight.model.width/2+.5),4.6,.6);
    };
    const drive=()=>{const haul=this.haul=new Haul(flight,new Track(track.points),c.streets,c.world,s+7.4);haul.want=12;};
    // The next few seconds decide whether it ever comes off.
    let k=0;
    while(k<6.4&&!caught()){k+=yield;cry();}
    const tyre=this.take('wheel');
    if(caught()) {
      this.offers=[];flee(W.llanta_agua);
      yield* this.until(()=>man.arrived||man.down>0,5);
      if(man.down>0)this.slink(man);else this.remove(man);
      drive();
      owner.hold.take('right');owner.action=undefined;owner.go(along(at,-2.4,car.model.width/2+1.1),3,.4);
      yield* this.wait(2.4);yield* this.hush(5);
      owner.look=this.pos;
      yield* this.line(owner.name,who.voice,theirs(who.voice,['llanta_salvo']));
      this.reward(15,['Gracias por avisar','Thanks for the warning']);
      yield* this.until(()=>distance(flight,this.pos)>75||this.haul!.done,16);return;
    }
    car.model.unbolt(3);
    const bricks=this.c.models.prop('crate');
    bricks.scale.set(.42,.6,.42);bricks.position.set(hub.x,at.y,hub.z);c.group.add(bricks);this.defer(()=>bricks.removeFromParent());
    man.action='clip:lift_box';this.sound('land_concrete_1',at,.8,.8);
    yield* this.wait(.7);
    tyre.hold(man.hold);man.action=undefined;
    owner.hold.take('right');owner.action='clip:$_gestic_talk_angry_01';owner.look=man;
    owner.go(along(at,-3.4,car.model.width/2+1.1),3.8,.4);
    this.shout(owner.name,who.voice,theirs(who.voice,['llanta_grito_0','llanta_grito_1']));
    this.goal=t('¡Córtales el paso antes de que carguen la llanta!','Cut them off before they load the wheel!');
    const boot=along(flight,-flight.model.length/2-.3,.5);
    man.go(boot,2.1,.5);
    yield* this.until(()=>{cry();this.target={x:man.x,z:man.z,name:t('El choro','The thief'),kind:'mission',color:'#ff5a3c'};return man.arrived||caught();},14);
    this.offers=[];
    if(caught()) {
      tyre.toss(man.x,man.y+1,man.z,Math.sin(man.yaw)*1.6,1,Math.cos(man.yaw)*1.6);
      flee(W.llanta_bota);
      yield* this.until(()=>man.arrived||man.down>0,5);
      if(man.down>0)this.slink(man);else this.remove(man);
      drive();
    } else {
      this.remove(man);tyre.set(flight.x,-60,flight.z);drive();
      const haul=this.haul!;
      this.goal=t('Persigue el sedán rojo y recupera la llanta','Chase the red sedan and get the wheel back');
      let rammed=false;
      const r=yield* this.hunt(()=>flight,v=>{
        haul.want=v;
        this.target={x:flight.x,z:flight.z,name:t('Los choros','The thieves'),kind:'mission',color:'#ff5a3c'};
        const {car:mine}=c.player;
        if(mine&&Math.abs(mine.speed)>5&&distance(mine,flight)<4.1)rammed=true;
      },n=>this.shout('Campana','campana',n?W.llanta_nervio_1:W.llanta_nervio_0),()=>this.extend(haul),()=>rammed,.9);
      if(r==='lost'){c.notify(t('Se fueron con la llanta. El dueño ya llamó a la grúa.','They are gone with the wheel. The owner has called a tow truck.'),3800);return;}
      const y=flight.yaw;
      tyre.toss(...(Object.values(along(flight,-2.6,1.2)) as [number,number]).flatMap((v,i)=>i?[flight.y+1,v]:[v]) as [number,number,number],Math.sin(y)*2-Math.cos(y)*1.8,1.8,Math.cos(y)*2+Math.sin(y)*1.8);
      this.shout('Choro','llantero',W.llanta_deja);haul.want=15;
    }
    if((yield* this.recover(owner))==='kept')return;
    this.hand.take('right');tyre.dispose();
    c.player.burden=1;c.player.gesture='clip:pet_animal';
    this.sound('land_concrete_1',at,.9,1.3);
    yield* this.wait(1.2);
    c.player.gesture=undefined;car.model.unbolt(-1);bricks.visible=false;
    this.goal=undefined;owner.action=undefined;owner.look=this.pos;
    owner.go(along(at,wheel[2]-1.4,car.model.width/2+1.2),2,.4);
    yield* this.line(owner.name,who.voice,theirs(who.voice,['llanta_gracias_0','llanta_gracias_1']));
    this.reward(40+Math.round(Math.random()*4)*5,['Propina por una llanta','Tip for a wheel']);
    yield* this.wait(6);
  }
  private more=false;
  private *extend(haul:Haul):Script {
    if(this.more||haul.track.length-haul.s>90)return;
    this.more=true;
    const end=haul.track.pose(haul.track.length);
    void this.c.nav.ride({...end,yaw:haul.track.heading(haul.track.length-2)},'flee').then(r=>{
      if(!r||this.over)return;
      const old=haul.track.points,joined=new Float32Array(old.length+r.track.length);
      joined.set(old);joined.set(r.track,old.length);
      haul.track=new Track(joined);this.more=false;
    });
  }
}
