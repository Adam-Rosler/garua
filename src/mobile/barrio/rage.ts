import type {Pose,Ride,Site} from '../navigation';
import {aim,along,distance,type Car} from '../streets';
import {delta} from '../graphics';
import {Scene,type City,type Script} from './scene';
import type {Ask} from './ask';
import type {Extra,Hold,Role} from './actor';
import {Haul,Track} from './track';
import {Temper} from './temper';
import {texts,type Pair} from './texts';

const W=texts.rage;
type Line=[who:string,es:string,en:string];
const people:Record<'ramiro'|'braulio'|'witness',Role>={
  ramiro:{name:'Ramiro',model:'m_business_06',fallback:5,coat:0x6d2130},
  braulio:{name:'Braulio',model:'m_adult_08',fallback:1,coat:0xd8b23c},
  witness:{name:'Vecina',model:'f_adult_05',fallback:12,coat:0x5c8f86},
};
const TAXI=0,SUV=2,GAP=4;
/** The same stretch of road, driven the other way. */
export function against(track:Track,from:number,to:number) {
  const n=Math.max(2,Math.ceil((to-from)/1.5)),out=new Float32Array((n+1)*3);
  for(let i=0;i<=n;i++){const q=track.pose(to-(to-from)*i/n);out.set([q.x,q.y,q.z],i*3);}
  return new Track(out);
}

/** A taxi in its lane, an SUV going the wrong way, and nobody who reverses.
 * Talk them down, look on or step in; the desktop's own rules decide the rest. */
export class Rage extends Scene {
  private hauls:Haul[]=[];
  private ramiro!:Extra;private braulio!:Extra;private witness?:Extra;
  private taxi!:Car;private suv!:Car;
  private centre!:Pose;
  private readonly fsm:Temper;
  /** What is left in him, 0 to 1. */
  private hp=1;private stagger=0;
  constructor(c:City,ask:Ask,hand:Hold,seed=Math.floor(Math.random()*1000)) {
    super(c,ask,hand);
    this.fsm=new Temper(seed);
    this.start();
  }
  get outcome(){return this.fsm.outcome;}
  foe(who:Extra){return who===this.ramiro;}
  targetable(who:Extra){return this.fsm.phase!=='done'&&(who===this.ramiro||who===this.braulio);}
  strike(who:Extra,hard:boolean) {
    const {fsm}=this;
    if(who!==this.ramiro&&who!==this.braulio||fsm.phase==='done')return false;
    const gun=this.c.player.weapon==='pistol',mine=who===this.ramiro;
    fsm.hit(!mine,gun);
    if(!mine){who.down=5;return true;}
    if(who.down>0)return true;
    this.hp-=hard?.5:.2;this.stagger=.55;who.stop();who.action='clip:hit_body_f';
    if(this.hp<=0){who.hold.take('right');who.down=6;}
    return true;
  }
  private guardAt=0;
  protected tick(dt:number) {
    for(const h of this.hauls)h.update(dt);
    if(this.stagger>0&&(this.stagger-=dt)<=0&&this.ramiro.action==='clip:hit_body_f')this.ramiro.action=undefined;
    if(this.guardAt>0&&(this.guardAt-=dt)<=0)this.braulio.action='clip:block_idle';
    if(this.centre&&this.goal)this.target={x:this.centre.x,z:this.centre.z,name:this.pair(W.label),kind:'mission',color:'#ff8a3c'};
  }
  private speak([who,es,en]:Line,mine=this.c.talk.speaking) {
    if(who==='player'){this.mine([es,en]);return;}
    // Away from the scene it is only noise in the distance.
    if(distance(this.centre,this.pos)>42)return;
    if(mine&&this.c.talk.speaking)this.c.talk.clear();
    this.say(W.names[who],who==='witness'?'witness':who,[es,en]);
  }
  private *tell(line:Line,limit=9):Script {
    this.speak(line);yield* this.hush(limit);yield* this.wait(.15);
  }
  private *road():Script<Ride|undefined> {
    let ride:Ride|undefined,done=false;
    void this.c.nav.ride(this.pos,'standoff').then(r=>{ride=r;done=true;});
    yield* this.until(()=>done,3);
    return ride;
  }
  private near(r:number){return distance(this.centre,this.pos)<r;}
  protected *script():Script {
    const {c,fsm}=this;
    let ride:Ride|undefined,track:Track|undefined;
    // The road has to be clear for a moment, and traffic keeps moving.
    for(let k=0;k<14&&!track;k++) {
      if(k)yield* this.wait(.45);
      ride=yield* this.road();
      if(!ride)continue;
      const way=new Track(ride.track),free=(s:number,l=2.4)=>{const q=way.pose(s);return c.world.ready(q.x,q.z)&&!c.world.blocked(q.x,q.z,1,q.y)&&!c.streets.hitCar(q.x,q.z,q.y,l);};
      if([-23,-14,-5,0,5,14,23].every(d=>free(ride!.at+d)))track=way;
    }
    if(!track||!ride)return;
    const s=ride.at,mid=this.centre={...track.pose(s),yaw:track.heading(s)};
    const wrong=against(track,s-2,Math.min(track.length,s+76));
    const seat=(way:Track,k:number)=>({...way.pose(k),yaw:way.heading(k)});
    const meet=wrong.length-2-GAP;
    this.taxi=this.car(seat(track,s-23),TAXI);this.suv=this.car(seat(wrong,meet-19),SUV+16);
    const right=new Haul(this.taxi,track,c.streets,c.world,s-23),other=new Haul(this.suv,wrong,c.streets,c.world,meet-19);
    this.hauls=[right,other];
    // Both see the other one and neither lifts. Brakes at the last moment.
    let time=0,horn=0;
        while(time<9&&(right.s<s-GAP-.15||other.s<meet-.15)) {
      const dt=yield;time+=dt;
      const ease=(left:number)=>left<=.1?0:Math.min(9,Math.max(.8,left*1.7));
      right.want=ease(s-GAP-right.s);other.want=ease(meet-other.s);
      if((horn-=dt)<=0&&time>.8){horn=.75;this.sound('horn_taxi_1',time%1.5<.75?this.taxi:this.suv,.75,time%1.5<.75?1:.82);}
    }
    right.want=other.want=0;fsm.advance('brake');
    if(distance(this.taxi,this.suv)>14)return;
    this.sound('horn_taxi_1',this.suv,.8,.8);
    yield* this.wait(.7);
    // Doors, and out they come.
    const step=(car:Car):Pose=>{const q=along(car,.35,-(car.model.width/2+.45));return {...q,y:c.world.height(q.x,q.z,car.y),yaw:car.yaw};};
    this.sound('door_open_2',this.taxi,.8);
    this.braulio=this.add(people.braulio,step(this.taxi),.2);
    yield* this.wait(.35);
    this.ramiro=this.add(people.ramiro,step(this.suv),.5);
    this.sound('cardoor_close_2',this.suv,.8);
    const row=(d:number,side=-.55)=>along(mid,d,side);
    this.braulio.go(row(-.62),1.9,.18);this.ramiro.go(row(.62),2.2,.18);
    for(const [d,side] of [[-1.6,5.2],[-1.6,6.4],[3,5.4],[3,4.4],[-4,4]]) {
      const at=this.foot(along(mid,d,side),mid.y);
      if(at){this.witness=this.add(people.witness,{...at,yaw:aim(at,mid)},.8);this.witness.look=mid;break;}
    }
    yield* this.until(()=>this.braulio.arrived&&this.ramiro.arrived,5);
    this.braulio.look=this.ramiro;this.ramiro.look=this.braulio;
    fsm.advance('argue');this.goal=this.pair(W.goals.watch);
    let stepped=false;
    const angry=(who:string)=>{this.ramiro.action=who==='ramiro'?'clip:m_gestic_talk_angry_01':'clip:m_gestic_listen_angry_01';this.braulio.action=who==='braulio'?'clip:m_gestic_talk_angry_01':'clip:m_gestic_listen_angry_01';};
    const offer=()=>{this.offers=!this.c.player.car&&!stepped?[{at:mid,r:8.5,first:4,label:this.pair(W.label),act:()=>{stepped=true;this.offers=[];}}]:[];};
    const early=()=>{offer();return stepped||this.stagger>0||this.braulio.down>0||this.hp<1;};
    for(const line of [...W.argue.slice(0,2),W.witness,...W.argue.slice(2)] as Line[]) {
      if(early())break;
      if(line[0]!=='witness')angry(line[0]);
      else if(!this.witness)continue;
      this.speak(line,false);
      yield* this.wait(.4);
      yield* this.until(()=>early()||!c.talk.speaking,8);
      if(!this.near(42))yield* this.until(early,1.8);
    }
    // They wait for somebody to have an opinion, but not for ever.
    if(this.near(30))yield* this.until(()=>early()||!this.near(34),12);
    this.offers=[];
    const {braulio,ramiro}=this;
    if(stepped)yield* this.decide();
    if(fsm.outcome==='defused'){yield* this.calm();return;}
    yield* this.brawl();
    braulio.action=ramiro.action=undefined;
    yield* this.finish();
  }
  private *decide():Script {
    const {fsm,c}=this;
    this.goal=this.pair(W.goals.decide);
    c.talk.clear();c.frame(this.ramiro);
    this.pos.yaw=aim(this.pos,this.centre);
    const n=yield* this.choose(this.pair(W.ask),W.choices.map((p:Pair)=>this.pair(p)),30);
    c.frame();
    if(n===0) {
      const armed=c.player.weapon==='pistol';
      yield* this.tell(W.defuse.playerStart);
      if(armed){fsm.defuse(true,true);yield* this.tell(W.defuse.armedDefuseFail);return;}
      this.ramiro.look=this.pos;
      yield* this.tell(W.defuse.ramiroPushback);
      const firm=yield* this.choose(this.pair(W.again),W.answers.map((p:Pair)=>this.pair(p)),30);
      fsm.defuse(false,firm===0);
    } else if(n===2) {
      fsm.intervene();
      yield* this.tell(W.intervene.playerChallenge);
    } else fsm.back();
  }
  private *calm():Script {
    const {defuse}=W;
    this.ramiro.look=this.pos;this.ramiro.action=this.braulio.action=undefined;
    yield* this.tell(defuse.playerClose);
    yield* this.tell(defuse.ramiroFold);
    this.braulio.look=this.pos;
    yield* this.home(this.ramiro,this.suv);
    this.braulio.action='clip:give_item';
    this.speak(defuse.braulioThanks);
    yield* this.wait(1.1);
    yield* this.settle();
  }
  private *home(who:Extra,car:Car,pace=2) {
    who.look=undefined;who.action=undefined;who.down=0;
    who.go(along(car,.35,-(car.model.width/2+.4)),pace,.5);
    yield* this.until(()=>who.arrived,7);
    if(!this.cast.includes(who))return;
    this.sound('cardoor_close_2',car,.8);this.remove(who);
  }
  private *brawl():Script {
    const {fsm,ramiro,braulio,c}=this;
    fsm.advance('brawl');
    let time=0,hit=.5,turn=0,beat=0,gun=0,aiming=0,armedFor=0;
    const target=()=>fsm.stance==='intervene'||fsm.stance==='hostile'||fsm.hitAggressor;
    this.speak(target()?W.intervene.ramiroSnap:W.brawl.shove);
    for(;;) {
      const dt=yield,me=target()&&!c.player.car&&this.near(26),foe:Site=me?this.pos:braulio,d=distance(ramiro,foe);
      time+=dt;hit-=dt;turn-=dt;
      if(this.hp<=0||ramiro.down>0){fsm.stop();return;}
      if(fsm.hitVictim&&braulio.down>0&&time>1.5)return;
      if(!this.near(48)||time>46)return;
      // The other driver holds his own for a while, then gives ground.
      if(!me&&time>13&&fsm.escalation==='none')return;
      if(fsm.escalation==='none'&&fsm.snap(this.hp,time)!=='none'){yield* this.draw();hit=1;aiming=0;continue;}
      const armed=fsm.escalation;
      if(armed==='none') {
        this.goal=this.pair(target()?W.goals.fight:W.goals.watch);
        braulio.look=ramiro;
        if(braulio.down<=0&&this.stagger<=0&&!me&&turn<=0){turn=2.3;braulio.action='punch';this.guardAt=.5;}
      } else {
        // Whoever is not armed keeps well back, and the neighbour too.
        if(braulio.down<=0&&!braulio.goal&&distance(braulio,ramiro)<7){braulio.action=undefined;const q=along({...braulio,yaw:aim(ramiro,braulio)},4);braulio.go(q,3.8,.5);}
        const {witness}=this;
        if(witness&&!witness.goal&&distance(witness,ramiro)<13)witness.go(along({...witness,yaw:aim(ramiro,witness)},7),3.6,.6);
        this.goal=this.pair(armed==='blade'?W.goals.disarmBlade:W.goals.disarmGun);
        if(!this.near(26))return;
        // With nobody left to impress he remembers the sirens.
        if(!target()&&(armedFor+=dt)>10)return;
      }
      if(this.stagger>0){ramiro.stop();hit=Math.max(hit,.35);aiming=0;continue;}
      if(armed==='handgun') {
        const D=distance(ramiro,this.pos),{pos}=this;
        ramiro.stop();ramiro.look=pos;ramiro.action='clip:pistol_aim';
        gun-=dt;
        if(gun<=0&&aiming<=0&&D<24)aiming=1.35;
        if(aiming>0&&(aiming-=dt)<=0) {
          gun=1.7;c.ui.audio.cue('shot');
          // Keep moving, get behind a wall or a car: he is no marksman.
          if(target()&&this.sees(ramiro,pos)&&Math.random()<(c.player.speed>2?.18:.72)&&!c.player.car)c.harm(.17);
          if(beat++===0&&this.witness)this.speak(W.escalate.handgun.witness);
        }
        continue;
      }
      const range=armed==='blade'?1.45:1.12,swing=armed==='blade'?'clip:stab':'clip:hook_r';
      if(d>range){ramiro.look=undefined;ramiro.action=undefined;ramiro.go({x:foe.x,z:foe.z},armed==='blade'?3.3:2.8,range-.12);continue;}
      ramiro.stop();ramiro.look=foe;
      if(hit>0) {if(hit<.8&&ramiro.action!==swing)ramiro.action='clip:fight_idle';continue;}
      hit=armed==='blade'?1.75:1.5;ramiro.action=swing;beat++;
      yield* this.wait(.33);
      if(this.stagger>0)continue;
      void c.ui.audio.play('punch_whoosh_1',.55);
      if(me) {
        if(distance(ramiro,this.pos)<range+.35&&Math.abs(delta(ramiro.yaw,aim(ramiro,this.pos)))<.9){this.sound('punch_2',ramiro,.8);c.harm(armed==='blade'?.15:.08);}
      } else if(braulio.down<=0) {
        this.sound('punch_2',ramiro,.7);braulio.action='clip:hit_body_f';
        if(beat===2)this.speak(W.brawl.braulioHit);
        if(beat===3&&this.witness)this.speak(W.brawl.witnessGasp);
      }
      yield* this.wait(.35);
      if(this.stagger<=0)ramiro.action='clip:fight_idle';
    }
  }
  private sees(a:Site,b:Site) {
    const d=distance(a,b);
    for(let m=1;m<d-.6;m+=.7){const x=a.x+(b.x-a.x)*m/d,z=a.z+(b.z-a.z)*m/d;if(this.c.world.blocked(x,z,.1,this.centre.y)||this.c.streets.hitCar(x,z,this.centre.y,.05))return false;}
    return true;
  }
  private *draw():Script {
    const {ramiro,fsm}=this,kind=fsm.escalation as 'blade'|'handgun',set=W.escalate[kind];
    ramiro.stop();ramiro.look=this.pos;ramiro.action='clip:m_gestic_talk_angry_01';
    this.speak(set.draw,true);
    yield* this.wait(.9);
    // Raised: held straight, it points at the lens whenever he comes for you.
    if(kind==='blade')ramiro.hold.put('right','machete',[0,0,0],[-.85,0,0]);else ramiro.hold.put('right','pistol');
    ramiro.action=kind==='blade'?'clip:fight_idle':'clip:pistol_aim';
    yield* this.wait(.8);
    this.speak(set.react,true);
    if(kind==='blade'&&this.witness)this.speak(set.witness,false);
  }
  /** Everything that follows from it: money, the police, what the block says. */
  private *finish():Script {
    const {fsm,ramiro,braulio,c}=this,{resolve}=W;
    this.offers=[];
    if(fsm.stopped) {
      yield* this.wait(1.2);
      this.speak(resolve.ramiroSurrender,true);yield* this.hush(6);
      if(braulio.down<=0) {
        braulio.look=this.pos;braulio.action=undefined;
        if(distance(braulio,this.pos)>3){braulio.go(this.pos,2.6,2.2);yield* this.until(()=>braulio.arrived,5);}
        braulio.action='clip:give_item';
        yield* this.tell(fsm.hitVictim?resolve.braulioShaken:resolve.braulioGrateful);
      }
    } else if(this.near(48)) {
      this.speak(fsm.escalation==='none'&&!fsm.hitVictim?resolve.braulioShaken:resolve.ramiroFlee,true);
      if(fsm.escalation!=='none')this.sound('horn_taxi_1',this.suv,.6,.8);
      yield* this.wait(1.4);
    }
    ramiro.hold.take('right');
    yield* this.until(()=>ramiro.down<=0,7);
    yield* this.home(ramiro,this.suv,3);
    yield* this.settle();
    c.frame();
  }
  private *settle():Script {
    const {fsm,c}=this,{profile}=c.ui,r=fsm.end();
    this.goal=undefined;this.target=undefined;
    if(r.police)c.crime();
    if(r.medal>profile.street.medal)profile.street.medal=r.medal;
    if(r.outcome==='defused'||r.outcome==='stopped_aggressor')profile.street.helped++;
    if(r.cash)this.pay(r.cash,this.t('Gracias de Braulio','Braulio says thanks'));else c.save();
    yield* this.wait(1.2);
    if(this.near(80))c.notify(this.pair(r.text),4200);
    const [taxi,suv]=this.hauls;
    suv.reverse=true;suv.want=6;
    yield* this.wait(1);
    if(this.cast.includes(this.braulio)&&this.braulio.down>0)yield* this.until(()=>this.braulio.down<=0,6);
    if(this.cast.includes(this.braulio))yield* this.home(this.braulio,this.taxi);
    this.witness?.go(along(this.witness,14),1.3,.6);
    taxi.want=5;
    // Out of sight first, then out of the way.
    const gone=(car:Car)=>{const d=distance(car,this.pos);return d>58||d>26&&!this.facing(car,1.25);};
    yield* this.until(()=>gone(this.taxi)&&gone(this.suv),45);
  }
}
