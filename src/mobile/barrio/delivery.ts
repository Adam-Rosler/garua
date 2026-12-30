import {CARTA,FEE,MAX_UNITS} from '../../game/live/sabor/menu';
import type {Pose,Ride} from '../navigation';
import {aim,along,distance} from '../streets';
import {delta} from '../graphics';
import {Scene,type Script} from './scene';
import type {Ask} from './ask';
import type {City} from './scene';
import type {Extra,Hold,Role} from './actor';
import {Bike,Track} from './track';
import {texts} from './texts';
import { desk } from '../hud/desk';
import type {Kitchen} from './kitchen';

export {CARTA,FEE,MAX_UNITS};
const riders:(Role&{voice:string})[]=[
  {name:'Yerson',voice:'yerson',model:'m_adult_12',fallback:11,coat:0xf06a12},
  {name:'Marisol',voice:'marisol',model:'f_adult_05',fallback:12,coat:0xf06a12},
  {name:'Wilmer',voice:'wilmer',model:'m_adult_06',fallback:3,coat:0xf06a12},
];
export const cost=(items:Record<string,number>)=>{
  const n=Object.entries(items).reduce((a,[id,k])=>a+(texts.food[id]?.price??0)*k,0);
  return n?n+FEE:0;
};
export type OrderState='cooking'|'riding'|'walking'|'waiting'|'leaving';

/** Food to wherever you are. The order is paid and saved: it survives a
 * locked phone, a reload, a fast trip across town and a story in between. */
export class Courier extends Scene {
  state:OrderState='cooking';
  private bike?:Bike;
  private rider?:Extra;
  private horn=false;
  hail=false;
  private readonly who:typeof riders[number];
  constructor(c:City,ask:Ask,hand:Hold,private kitchen:Kitchen,private resumed=false) {
    super(c,ask,hand);
    this.who=riders[c.ui.profile.street.orders%riders.length];
    this.start();
  }
  get name(){return this.who.name;}
  private get book(){return this.c.ui.profile.street;}
  get left(){const at=this.rider&&!this.rider.mounted?this.rider:this.bike;return at?distance(at,this.pos):null;}
  get status() {
    const {t}=this,d=this.left;
    if(this.state==='cooking')return t('En la cocina','In the kitchen');
    if(this.state==='riding')return d===null?t('En camino','On the way'):t(`En camino, a ${Math.round(d/10)*10} m`,`On the way, ${Math.round(d/10)*10} m away`);
    if(this.state==='leaving')return t('Sin pedidos','No orders');
    return t('Ya llegó. Búscalo.','Here already. Look around.');
  }
  refund(why?:string) {
    const {order}=this.book;
    if(!order)return;
    this.book.order=undefined;
    this.pay(order.paid,why);
  }
  protected tick(dt:number) {
    this.bike?.update(dt,this.c.night());
    const at=this.rider&&!this.rider.mounted?this.rider:this.bike;
    this.target=at&&this.state!=='leaving'?{x:at.x,z:at.z,name:this.t(`${this.name}, con tu comida`,`${this.name}, with your food`),kind:'food',color:'#ff8a2a'}:undefined;
  }
  protected *script():Script {
    const {t,c}=this;
    yield* this.wait(this.resumed?3:7);
    this.state='riding';
    let ride:Ride|undefined;
    for(let i=0;i<20&&!ride;i++) {
      if(!c.player.car||c.player.speed<4)ride=yield* this.road();
      if(!ride)yield* this.wait(2.5);
    }
    if(!ride){this.refund(t('No hubo cómo llegar. Te devolvimos el dinero.','There was no way to reach you. Your money is back.'));return;}
    const bike=this.bike=new Bike(new Track(ride.track),c.models,c.world,c.streets,c.group,3);
    this.defer(()=>bike.dispose());
    const rider=this.rider=this.add(this.who,bike);
    rider.ride(bike,bike.model.seat!);
    rider.hold.put('head','helmet_open');rider.hold.put('back','thermal_box');
    c.notify(t(`${this.name} va en camino con tu comida. Busca la caja naranja.`,`${this.name} is on the way with your food. Look for the orange box.`),4200);
    let goal={...this.pos},clock=0,wait=0;
    for(;;) {
      const dt=yield;
      clock+=dt;
      const me=distance(bike,this.pos);
      if(clock>240){this.refund(t('No hubo cómo llegar. Te devolvimos el dinero.','There was no way to reach you. Your money is back.'));return;}
      if(me<26&&!this.horn){this.horn=true;this.sound('horn_taxi_1',bike,.5,1.5);}
      const left=bike.track.length-bike.s;
      bike.want=me<9&&bike.speed<8||left<3?0:Math.min(11.5,2.5+left*.42);
      if((me<9||left<4)&&bike.speed<.5&&me<48)break;
      // The customer walked on, or something heavy is in the way.
      wait-=dt;
      if(wait<=0&&(this.hail||distance(goal,this.pos)>45&&!c.player.car||(left<4||bike.stopped>6)&&me>9)) {
        wait=6;this.hail=false;goal={...this.pos};
        const next=yield* this.road(bike);
        if(next){bike.track=new Track(next.track);bike.s=0;bike.lateral=0;}
      }
    }
    bike.want=0;
    yield* this.until(()=>bike.speed<.1,2);
    this.state='walking';
    const {rider:a}=this;
    a!.alight(this.foot(along(bike,.1,1),bike.y,bike.yaw)??bike);
    a!.hold.put('right','takeaway',[0,-.2,0]);
    a!.look=this.pos;
    let got=false,patience=150;
    this.state='waiting';
    while(!got) {
      patience-=yield;
      const d=distance(a!,this.pos);
      if(d>2.1&&!a!.goal&&d<60)a!.go({x:this.pos.x,z:this.pos.z},d>9?3.2:1.6,1.7);
      else if(d<=1.9)a!.stop();
      else if(a!.goal)a!.goal.at={x:this.pos.x,z:this.pos.z};
      this.offers=[{at:a!,r:2.6,first:3,label:t('Recibir el pedido','Take your order'),act:()=>{got=true;}}];
      if(patience<=0||d>75) {
        this.refund(t(`${this.name} no te encontró. Te devolvimos el dinero.`,`${this.name} couldn’t find you. Your money is back.`));
        this.offers=[];yield* this.leave(bike,a!);return;
      }
    }
    this.offers=[];this.busy=true;
    yield* this.hand_over(a!);
    this.busy=false;
    yield* this.leave(bike,a!);
  }
  private *road(from?:Pose):Script<Ride|undefined> {
    let ride:Ride|undefined,done=false;
    void this.c.nav.ride(this.pos,'courier',from).then(r=>{ride=r;done=true;});
    yield* this.until(()=>done,3);
    return ride;
  }
  private *hand_over(a:Extra):Script {
    const {t,c}=this,{profile}=c.ui,n=this.book.orders,L=texts.courier;
    a.stop();a.look=this.pos;this.pos.yaw=aim(this.pos,a);
    c.talk.clear();
    this.say(this.name,this.who.voice,L.hello[n%L.hello.length]);
    a.action='clip:give_item';c.player.gesture='clip:give_item';
    yield* this.wait(1);
    a.hold.take('right');this.hand.put('right','takeaway',[0,-.2,0]);
    yield* this.wait(.9);
    a.action=undefined;c.player.gesture=undefined;
    const {order}=this.book;
    this.book.order=undefined;
    const items=Object.entries(order?.items??{});
    for(const [id,k] of items)this.book.bag[id]=Math.min(20,(this.book.bag[id]??0)+k);
    c.save();
    yield* this.hush(7);
    const tips=[3,8].filter(k=>profile.money>=k);
    const tip=yield* this.choose(t('¿Le dejas propina?','Leave a tip?'),[...tips.map(k=>'S/ '+k),t('Solo las gracias','Just say thank you')],14);
    if(tip>=0&&tips[tip]) {this.pay(-tips[tip]);yield* this.line(this.name,this.who.voice,L.thanks[n%L.thanks.length]);}
    else yield* this.line(this.name,this.who.voice,L.notip);
    const best=items.map(([id])=>id).sort((p,q)=>texts.food[q].hp-texts.food[p].hp)[0];
    if(best) {
      const now=yield* this.choose(t('Está calientito.','It’s nice and hot.'),[t('Comer ahora: ','Eat now: ')+this.kitchen.name(best),t('Guardarlo en la mochila','Put it in the backpack')],20);
      this.hand.take('right');
      if(now===0)this.kitchen.fromBag(best);
      else c.notify(desk.on?t('Va en tu mochila. Presiona G cuando tengas hambre.','In your backpack. Press G when you’re hungry.'):t('Va en tu mochila. Toca + Curar cuando tengas hambre.','In your backpack. Tap + Heal when you’re hungry.'),3400);
    }
    this.hand.take('right');
  }
  private *leave(bike:Bike,a:Extra):Script {
    this.state='leaving';
    a.look=undefined;a.go(bike,1.7,.95);
    yield* this.until(()=>a.arrived,14);
    a.ride(bike,bike.model.seat!);
    let ride:Ride|undefined,done=false;
    void this.c.nav.ride(bike,'flee').then(r=>{ride=r;done=true;});
    yield* this.until(()=>done,3);
    if(ride&&Math.abs(delta(bike.yaw,new Track(ride.track).heading(2)))<2){bike.track=new Track(ride.track);bike.s=0;bike.lateral=0;}
    bike.want=11;
    yield* this.until(()=>distance(bike,this.pos)>70||bike.done,30);
  }
}
