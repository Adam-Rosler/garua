// The new street life of Lima on a phone: carts, a courier, thieves on a
// motorbike, corner artists and short tempers. Loaded once play has begun.
import {whole} from '../price';
import type {MobileMarker} from '../hud';
import type {Pose,Site} from '../navigation';
import type {MenuAction} from '../entry';
import {aim,distance} from '../streets';
import {delta} from '../graphics';
import {Ask} from './ask';
import {Hold} from './actor';
import {Kitchen} from './kitchen';
import {CARTA,Courier,FEE,MAX_UNITS,cost} from './delivery';
import {STALLS,Stall} from './stall';
import {Mine,bizOf,now as bizNow,purse,signOf,spotOf,weather} from './negocio';
import {signLine} from './sign';
import {SPOTS} from '../../game/live/negocio/text';
import * as Biz from '../../game/live/negocio/rules';
import {LAMP} from '../models/lamp';
import {hoursOf,openAt} from '../../game/live/sabor/menu';
import {Snatch,Wheel,Window} from './theft';
import {Rage} from './rage';
import {Cupo} from './cupo';
import {Bout,ring} from './boxing';
import type {Pad} from './pad';
import {Corners,type Corner} from './corner';
import {texts} from './texts';
import type {City,Offer,Scene} from './scene';

type Kind={id:string;make:(b:Barrio)=>Scene|undefined};
const icons:Record<string,MenuAction['icon']>={buy:'food',till:'job',goods:'food',price:'info',people:'online',sign:'eye',place:'pin'};
export class Barrio {
  private readonly ask:Ask;
  readonly hold:Hold;
  readonly kitchen:Kitchen;
  private stalls:Stall[]=[];
  private corner:Corner[]=[];
  private readonly corners:Corners;
  private courier?:Courier;
  private event?:Scene;
  private next=42;
  private look=0;
  private clock=0;
  private readonly pad:{current?:Pad}={};
  readonly ring=ring;
  /** Just arrived: whoever belongs here is here already, and does not walk on in plain sight. */
  private fresh=4;
  private free=false;
  private offer?:Offer;
  private all:Scene[]=[];
  private readonly spots:Site[]=[];
  private cart:Record<string,number>={};
  private resumed=true;
  constructor(readonly c:City) {
    this.ask=new Ask(c.ui.view,c.play);
    this.hold=new Hold(c.models,()=>c.player.model);
    this.kitchen=new Kitchen(c,this.hold);
    this.corners=new Corners(c,this.ask,this.hold,this.kitchen);
    c.streets.scene=this;
    const {street}=c.ui.profile;
    // A thief never keeps money because the phone was locked in between.
    if(street.held){c.ui.profile.money+=street.held;street.held=0;}
    // The rest of the last meal, from the save.
    c.player.energy=Math.max(c.player.energy,street.energy);
    // And the way to the cart that was picked, unless it has shut.
    this.lead(street.want);
  }
  // ---------------------------------------------------- what the city asks
  get asking(){return this.ask.open||!!this.pad.current;}
  get safePose(){return this.stalls.find(s=>s.cooking)?.safePose;}
  get cooking(){return this.stalls.some(s=>s.cooking);}
  get passenger(){return this.c.player.gesture==='clip:moto_pillion';}
  get busy(){return !!this.event?.busy||this.all.some(s=>s.busy);}
  get prompt(){const label=this.asking?null:this.offer?.label;return label?whole(label):null;}
  get goal(){return this.event?.goal??this.mine?.goal??this.corner.find(s=>s.goal)?.goal??this.courier?.target?.name??this.craving?.name;}
  get target():MobileMarker|undefined{const c=this.corner.find(s=>s.target);return this.event?.goal?this.event.target:this.event?.target??this.mine?.target??c?.target??this.courier?.target??this.craving;}
  /** The player's own business, while it is near. */
  mine?:Mine;
  /** The cart picked from the list: led there until it is in sight, closed, or something else begins. */
  get craving(){return this.want;}
  set craving(to){this.want=to;const {street}=this.c.ui.profile;if(to)street.want=to.id;else delete street.want;}
  private want?:MobileMarker&{id:string};
  private lead(id?:string) {
    const own=id==='mio'?this.carts[0]:id==='mio_dos'?this.carts[1]:undefined;
    if(own){this.craving={id:id!,x:spotOf(own).pos[0],z:spotOf(own).pos[1],name:signOf(this.c,own),kind:'shop',color:'#5fd08a'};return;}
    const def=STALLS.find(d=>d.id===id);
    this.craving=def&&openAt(def,this.c.ui.profile.hour)?{id:def.id,x:def.pos[0],z:def.pos[1],name:def.name,kind:'food',color:'#ffb23f'}:undefined;
  }
  /** What the nose says, as one short line for the hint under the feet. Time runs only while it can be read. */
  private whiff?:{def:typeof STALLS[number];left:number;read:boolean};
  smell():string|null {
    const {whiff}=this,t=this.c.ui.say;
    if(!whiff)return null;
    whiff.read=true;
    const id=whiff.def.menu[0];
    return t('Huele bien: ','Smells good: ')+whiff.def.name+' · '+(id==='pan_bolsa'?t('Pan francés','French rolls'):this.kitchen.name(id.startsWith('papa_')?'papa_rellena':id));
  }
  get markers():MobileMarker[] {
    const p=this.c.player.pos;
    const at=(d:typeof STALLS[number])=>({x:d.pos[0],z:d.pos[1]});
    return STALLS.filter(d=>openAt(d,this.c.ui.profile.hour)&&distance(at(d),p)<320).map(d=>({...at(d),name:d.name,kind:'food'} as MobileMarker)).concat(this.carts.map(b=>({x:spotOf(b).pos[0],z:spotOf(b).pos[1],name:signOf(this.c,b),kind:'shop'} as MobileMarker))).concat(this.corner.some(s=>s.id==='boxing')?[{x:ring.x,z:ring.z,name:'Luna',kind:'park'}]:[]);
  }
  /** Where a customer stands who travels to a food pin: in front of the cart, not inside it. */
  front(x:number,z:number):Site|null {
    for(const d of [...STALLS,...this.carts.map(spotOf)])if(Math.hypot(d.pos[0]-x,d.pos[1]-z)<2.4)
      return {x:d.pos[0]+Math.sin(d.yaw)*2.5,z:d.pos[1]+Math.cos(d.yaw)*2.5};
    return null;
  }
  get holds(){return this.spots;}
  get crowd(){return this.event?.people.length??0;}
  key(code:string){return this.pad.current?this.pad.current.key(code,true):this.ask.key(code);}
  up(code:string){this.pad.current?.key(code,false);}
  release(){this.pad.current?.release();}
  suspend(on:boolean){this.ask.hide(on);this.pad.current?.hide(on);}
  blocks(x:number,z:number,y:number,r:number) {
    const {pos}=this.c.player;
    for(const s of this.stalls)if(Math.abs(s.at.y-y)<2&&Math.abs(s.at.x-x)<4&&Math.abs(s.at.z-z)<4&&s.blocks(x,z,r)&&!s.blocks(pos.x,pos.z,r*.8))return true;
    for(const s of this.corner)if(s.blocks(x,z,r)&&!s.blocks(pos.x,pos.z,r*.8))return true;
    const event=this.event;
    return !!event&&event.blocks(x,z,r)&&!event.blocks(pos.x,pos.z,r*.8);
  }
  private pick(p:Pose,range:number,cone:number) {
    let best=1e9,scene:Scene|undefined,at:Scene['people'][number]|undefined,dist=0;
    for(const s of this.all)for(const a of s.people) {
      if(!s.targetable(a))continue;
      const d=distance(a,p),off=Math.abs(delta(p.yaw,aim(p,a)));
      if(d>=range||a.down>0||Math.abs(a.y-p.y)>1.7||off>cone)continue;
      // In a scuffle the punch goes where it is meant to, not to whoever stands closest.
      const score=d+off*1.3-(s.foe(a)?.5:0);
      if(score<best&&this.c.streets.clearSight(p,a,d)){best=score;scene=s;at=a;dist=d;}
    }
    return scene&&at?{scene,at,distance:dist}:null;
  }
  peek(p:Pose,range:number,cone:number) {
    const found=this.pick(p,range,cone);
    if(!found)return null;
    const {scene,at,distance:d}=found;
    return {x:at.x,y:at.y,z:at.z,hostile:scene.foe(at),distance:d};
  }
  strike(p:Pose,range:number,cone:number,hard:boolean):(Site&{ko:boolean})|null {
    const found=this.pick(p,range,cone);
    if(!found||!found.scene.strike(found.at,hard))return null;
    p.yaw=aim(p,found.at);
    return {x:found.at.x,z:found.at.z,ko:found.at.down>0};
  }
  use() {
    const {offer}=this;
    if(!offer||this.asking)return false;
    // A stand waiting for a passer-by must not open a second choice panel
    // halfway through the order the player has just accepted.
    if(this.event instanceof Cupo&&!this.event.busy&&!this.event.offers.includes(offer)){
      this.event.dispose();this.event=undefined;this.next=26;
    }
    this.offer=undefined;offer.act();
    return true;
  }
  // --------------------------------------------------------------- the day
  /** `free`: roaming alone, nothing else asked of the player.
   * `ambient`: carts and corners may stand there, a story does not mind. */
  update(dt:number,free:boolean,ambient:boolean,hunted=false) {
    const {c}=this,{pos}=c.player,{profile}=c.ui;
    this.clock+=dt;this.fresh-=dt;
    const trip=profile.street.perdido;
    if(trip.wait>0)trip.wait=Math.max(0,trip.wait-dt);
    c.models.glow(this.clock,c.night());
    let lit:Stall|undefined;
    if(c.night())for(const s of this.mine?[this.mine,...this.stalls]:this.stalls)if(!s.over&&(!lit||distance(s.at,pos)<distance(lit.at,pos)))lit=s;
    if(lit)LAMP.value.set(lit.at.x,lit.at.y+1.95,lit.at.z,2.4);else LAMP.value.w=0;
    if(this.free&&!free)this.cancel();
    this.free=free;
    const {whiff}=this;
    if(whiff) {
      // Once per cart, and only when it really stood on the screen. At the cart the yellow button says it all.
      if(whiff.read){whiff.read=false;whiff.left-=dt;profile.street.smelt[whiff.def.id]=1;}
      if(this.offer)profile.street.smelt[whiff.def.id]=1;
      if(whiff.left<=0||this.offer||this.busy||!free||c.player.car||Math.hypot(whiff.def.pos[0]-pos.x,whiff.def.pos[1]-pos.z)>48)this.whiff=undefined;
    }
    if((this.look-=dt)<=0) {
      this.look=.7;
      const {craving:want}=this,def=want&&STALLS.find(s=>s.id===want.id);
      if(want&&(distance(want,pos)<5||(def?!openAt(def,profile.hour):!this.carts.some(b=>spotOf(b).pos[0]===want.x))))this.craving=undefined;
      this.business(ambient,free);
      if(free&&!this.busy&&!c.player.car) {
        // Only the nearest one: at Don Nico's counter nobody smells Don Fermín's fish.
        const near=this.stalls.filter(s=>openAt(s.def,profile.hour)).sort((a,b)=>distance(a.at,pos)-distance(b.at,pos))[0];
        if(this.whiff&&this.whiff.def!==near?.def)this.whiff=undefined;
        if(near&&!profile.street.smelt[near.def.id]&&distance(near.at,pos)<40)this.whiff??={def:near.def,left:4.2,read:false};
      }
      for(const s of this.stalls)if(s.stale||!ambient&&!s.busy)s.dispose();
      if(ambient)for(const def of STALLS) {
        if(this.stalls.some(s=>!s.over&&s.def===def)||!Stall.due(def,pos,profile.hour,this.fresh>0))continue;
        if(c.world.ready(def.pos[0],def.pos[1])){this.stalls.push(new Stall(c,this.ask,this.hold,def,this.kitchen));break;}
      }
      for(const s of this.corner)if(!ambient||this.corners.stale(s))s.dispose();
      const more=ambient&&this.corners.next(this.corner.filter(s=>!s.over),this.fresh>0,free&&!hunted&&!this.busy&&!this.event);
      if(more)this.corner.push(more);
      const hour=profile.hour,d=distance(ring,pos);
      if(ambient&&hour>=7&&hour<22&&d<70&&(this.fresh>0||d>22)&&c.world.ready(ring.x,ring.z)&&!this.corner.some(s=>s.id==='boxing'))this.corner.push(new Bout(c,this.ask,this.hold,this.pad));
    }
    if(free&&!this.courier&&profile.street.order) {
      this.courier=new Courier(c,this.ask,this.hold,this.kitchen,this.resumed);
    }
    if(free&&!this.event&&!this.corner.some(s=>s.id==='perdido')&&!this.busy&&!hunted&&!c.talk.speaking) {
      if((this.next-=dt)<=0)this.begin();
    }
    if(this.mine?.over)this.mine=undefined;
    this.all=[...(this.mine?[this.mine]:[]),...this.stalls,...this.corner,...(this.courier?[this.courier]:[]),...(this.event?[this.event]:[])];
    // nobody calls out across an order
    c.hushed=this.busy||!!this.event?.people.some(a=>distance(a,pos)<45);
    for(const s of this.all)s.update(dt);
    this.stalls=this.stalls.filter(s=>!s.over);this.corner=this.corner.filter(s=>!s.over);
    if(this.courier?.over){this.courier=undefined;this.resumed=true;}
    // Traffic was in the way and nobody ever appeared: try something else soon.
    if(this.event?.over){this.next=this.event.staged?75+Math.random()*65:5;this.event=undefined;}
    this.all=this.all.filter(s=>!s.over);
    this.spots.length=0;for(const s of this.all)this.spots.push(...s.holds);
    this.kitchen.update(dt);this.hold.update();
    this.offer=undefined;
    let score=1e9;
    const owner=this.all.find(s=>s.busy);
    if(free||owner)for(const s of this.all)for(const o of s.offers) {
      if(owner&&owner!==s)continue;
      const d=distance(o.at,pos);
      if(d>o.r||c.player.car&&!o.wheels)continue;
      const n=d-(o.first??0)*10;
      if(n<score){score=n;this.offer=o;}
    }
  }
  // ---------------------------------------------------- a business of one's own
  /** The save's own record, read once when the street is loaded. */
  get biz(){return bizOf(this.c);}
  private get carts(){const b=this.biz;return !b.stage?[]:b.two?[b,b.two]:[b];}
  private woke?:Biz.Biz;
  /** Hours pass there whether one looks or not; it stands on the pavement while the player is near. */
  private business(ambient:boolean,free:boolean) {
    const {c,biz,carts}=this;
    if(this.mine&&!this.mine.over&&(this.mine.stale||!ambient&&!this.mine.busy))this.mine.dispose();
    if(!carts.length)return;
    const real=Date.now();
    if(this.woke!==biz) {
      // the game was closed for a while: a helper went on without us, within reason
      this.woke=biz;
      const n=biz.seen?carts.reduce((a,b)=>a+Biz.away(b,real-biz.seen,spotOf(b).foot),0):0;
      if(n>0){c.notify(c.ui.say(`Mientras no jugabas entraron S/ ${n} a la caja.`,`S/ ${n} came into the till while you weren’t playing.`),5200);biz.seen=real;c.save();}
    }
    biz.seen=real;
    if(free&&!this.mine?.busy)for(const b of carts) {
      const last=b.news[0];
      Biz.pass(b,bizNow(c,b),spotOf(b).foot,weather(c));
      if(b.news[0]&&b.news[0]!==last&&!this.busy){c.notify(signOf(c,b)+': '+c.ui.say(b.news[0].es,b.news[0].en),4200);c.save();}
    }
    const far=(b:Biz.Biz)=>Math.hypot(spotOf(b).pos[0]-c.player.pos.x,spotOf(b).pos[1]-c.player.pos.z);
    const b=carts.reduce((a,x)=>far(x)<far(a)?x:a),[x,z]=spotOf(b).pos,d=far(b);
    // A new sign or a new helper appears at once; the whole cart never drops out of the sky.
    if(ambient&&(!this.mine||this.mine.over)&&d<85&&(this.fresh>0||d>24||this.shown===b.spot)&&c.world.ready(x,z)) {
      this.mine=new Mine(c,this.ask,this.hold,this.kitchen,b,()=>this.desk(b));this.mine.start();this.shown=b.spot;
    } else if(d>85)this.shown='';
  }
  private shown='';
  /** set by the game: opens a menu over the street and comes back */
  openMenu?:(show:(done:()=>void)=>void)=>void;
  desk(b=this.biz){this.openMenu?.(done=>this.shop(done,done,'',b));}
  /** The desk: six drawers, the same rows as on the desktop. */
  shop(back:()=>void,done:()=>void,drawer='',biz=this.biz) {
    const {c}=this,{ui}=c,t=ui.say,root=this.biz,other=biz===root?root.two:root,cash=purse(c),me=c.playerName?.()??(c.lead()==='teo'?'Teo':'Maca');
    if(biz.stage)Biz.pass(biz,bizNow(c,biz),spotOf(biz).foot,weather(c));
    const at=bizNow(c,biz),all=Biz.desk(biz,cash,SPOTS,me,other),title=biz.stage?signOf(c,biz):t('Mi negocio','My business'),one=all.length===1?all[0]:all.find(s=>s.id===drawer);
    if(!one) {
      ui.options(title,all.map(s=>({title:t(s.title.es,s.title.en),icon:icons[s.id]??'food',detail:t((s.brief??s.rows[0].name).es,(s.brief??s.rows[0].name).en),action:()=>this.shop(back,done,s.id,biz)}) as MenuAction),back,
        t(`Caja S/ ${Math.floor(biz.till)} · Fama ${Math.round(biz.fame)} de 100`,`Till S/ ${Math.floor(biz.till)} · Reputation ${Math.round(biz.fame)} of 100`));
      return;
    }
    const again=()=>this.shop(back,done,one.id,biz);
    ui.options(title+'  ·  '+t(one.title.es,one.title.en),one.rows.map(r=>({title:t(r.name.es,r.name.en)+(r.price&&!r.name.es.includes(`S/ ${r.price}`)?`  ·  S/ ${r.price}`:'')+(r.tag?`  ·  ${t(r.tag.es,r.tag.en)}`:''),icon:icons[one.id]??'food',detail:r.off?t(r.off.es,r.off.en):t(r.desc.es,r.desc.en),action:()=>{
      const sold=()=>{
        const was=biz.stage,res=Biz.press(biz,r.id,cash,SPOTS,at,undefined,other);
        // The second cart is bought at the desk of the first: the corner says which one is meant.
        if(res.go)this.lead(this.carts.findIndex(b=>b.spot===res.go!.id)>0?'mio_dos':'mio');
        if(res.ok){void ui.audio.play('ui_cash_in_1',.7);if(!was&&biz.stage){biz.seen=Date.now();this.woke=biz;}c.save();}
        if(res.write){signLine(ui,biz.label,s=>{if(s!==undefined){const x=Biz.rename(biz,s);c.notify(t(x.msg.es,x.msg.en),3600);if(x.ok)c.save();}again();});return;}
        c.notify(t(res.msg.es,res.msg.en),3600);
        if(res.close||!was&&biz.stage)done();else if(res.turn)this.shop(back,done,'till',other??root);else again();
      };
      if(r.id!=='sell'){sold();return;}
      ui.options(t('¿Vender de verdad?','Really sell it?'),[{title:t('No, me quedo','No, I’ll keep it'),icon:'back',primary:true,action:again},{title:t('Sí, vender','Yes, sell it'),icon:'job',detail:t(r.desc.es,r.desc.en),action:sold}] satisfies MenuAction[],again);
    }}) as MenuAction),()=>all.length===1?back():this.shop(back,done,'',biz),
      t(`Tienes S/ ${Math.floor(cash.money)}`,`You have S/ ${Math.floor(cash.money)}`));
  }
  private readonly kinds:Kind[]=[
    {id:'snatch',make:b=>new Snatch(b.c,b.ask,b.hold)},
    {id:'window',make:b=>new Window(b.c,b.ask,b.hold)},
    {id:'wheel',make:b=>new Wheel(b.c,b.ask,b.hold)},
    {id:'rage',make:b=>new Rage(b.c,b.ask,b.hold)},
    {id:'cupo',make:b=>Cupo.due(b.c)?new Cupo(b.c,b.ask,b.hold):undefined},
  ];
  private last='';
  private begin() {
    this.next=9;
    const kinds=this.kinds.filter(k=>k.id!==this.last||this.kinds.length===1);
    const kind=kinds[Math.floor(Math.random()*kinds.length)],scene=kind?.make(this);
    if(!scene)return;
    this.last=kind.id;this.event=scene;
  }
  /** Something bigger begins: hand everything back and clear the pavement. */
  cancel() {
    if(this.event||this.busy||this.corner.some(s=>s.id==='perdido')){
      this.c.talk.clear();
      if(this.busy)this.c.frame();
    }
    this.event?.dispose();this.event=undefined;
    for(const s of this.corner)if(s.id==='perdido'||s.busy)s.dispose();
    for(const s of this.stalls)if(s.busy)s.dispose();
    if(this.mine?.busy){this.mine.dispose();this.mine=undefined;}
    this.corner=this.corner.filter(s=>!s.over);
    this.stalls=this.stalls.filter(s=>!s.over);
    this.courier?.dispose();this.courier=undefined;this.resumed=true;
    this.all=this.all.filter(s=>!s.over);this.c.hushed=false;
    this.ask.close();
    this.kitchen.finish();this.craving=undefined;this.whiff=undefined;
    this.hold.clear();
    this.c.player.gesture=undefined;
    this.next=Math.max(this.next,26);this.offer=undefined;
  }
  /** Travel, a new district, a lost connection. */
  clear() {
    this.cancel();
    LAMP.value.w=0;
    for(const s of [...this.stalls,...this.corner])s.dispose();
    this.mine?.dispose();this.mine=undefined;
    this.stalls=[];this.corner=[];this.all=[];this.spots.length=0;this.look=0;this.fresh=4;
  }
  stats(){return {stalls:this.stalls.length,corner:this.corner.map(s=>s.id),courier:this.courier?.state??'',event:this.event?this.last:'',mine:!!this.mine,offer:this.offer?.label??'',asking:this.asking,goal:this.goal??'',eating:this.kitchen.eating};}
  dispose(){this.clear();this.c.streets.scene=undefined;}
  // ------------------------------------------------------ the food screens
  get detail() {
    const {t}={t:this.c.ui.say},n=this.kitchen.stock.reduce((a,[,k])=>a+k,0);
    if(this.c.ui.profile.street.order)return this.courier?.status??t('En la cocina','In the kitchen');
    const open=STALLS.filter(d=>openAt(d,this.c.ui.profile.hour)).length,near=t(`${open} puestos abiertos`,`${open} carts open`);
    return n?t(`${near} · Mochila: ${n}`,`${near} · Backpack: ${n}`):t(`${near} · Pide a domicilio`,`${near} · Order in`);
  }
  /** At a table or a counter indoors: the same dishes, the same effect as in the street. */
  serve(where:string,name:string,done:()=>void) {
    const {c,kitchen}=this,{ui}=c,t=ui.say,{profile}=ui,h=profile.hour;
    const ids=where==='cafe'?['triple','butifarra','chancay','helado','jugo']:where==='bodega'?['pan_bolsa','pan_palta','gaseosa','chicha']:['lomo','ceviche','chaufa','causa','chicha'];
    ui.options(name,ids.map((id,i)=>{
      const f=texts.food[id],late=id==='ceviche'&&(h<10||h>=16);
      return {title:`${kitchen.name(id)}  ·  S/ ${f.price}`,icon:'food',primary:i===0,detail:late?t('El ceviche se come antes de las cuatro.','Ceviche is eaten before four.'):kitchen.effect(id)+' · '+t(f.desc[0],f.desc[1]),action:()=>{
        done();
        if(late)return;
        if(profile.money<f.price){c.notify(t('Te faltan soles','Not enough soles'));return;}
        profile.money-=f.price;void ui.audio.play('ui_cash_in_1');
        if(where==='bodega')kitchen.pack(id);else kitchen.eat(id,{seconds:9,show:true});
        c.save();
      }} as MenuAction;
    }),done,t('Lo que comes aquí hace lo mismo que en la calle.','What you eat here does the same as in the street.'));
  }
  menu(back:()=>void,done:()=>void) {
    const {c,kitchen}=this,{ui}=c,t=ui.say,{street,money}=ui.profile;
    // Adding a dish redraws the list. Keep it where the thumb left it.
    const again=()=>{
      const top=ui.view.querySelector('.ph-list')?.scrollTop??0;
      this.menu(back,done);
      const list=ui.view.querySelector('.ph-list');
      if(list)list.scrollTop=top;
    };
    const list:MenuAction[]=[],units=Object.values(this.cart).reduce((a,b)=>a+b,0),sum=cost(this.cart);
    if(street.order) {
      const here=this.courier;
      list.push({title:t('Tu pedido','Your order')+'  ·  '+(here?.status??t('En camino','On the way')),icon:'food',primary:true,action:done});
      if(here?.state==='riding')list.push({title:t('Estoy en otro sitio: que venga aquí','I’ve moved: come here instead'),icon:'pin',action:()=>{here.hail=true;c.notify(t('Avisado. Cambia de rumbo.','Told. Changing course.'));done();}});
      if(!here||here.state==='cooking')list.push({title:t('Cancelar y recuperar el dinero','Cancel and get your money back'),icon:'back',action:()=>{
        const {paid}=street.order!;
        street.order=undefined;ui.profile.money+=paid;
        here?.dispose();this.courier=undefined;c.save();again();
      }});
    } else if(units) {
      list.push({title:t(`Pedir ahora · S/ ${sum}`,`Order now · S/ ${sum}`),icon:'check',primary:true,action:()=>{
        if(money<sum){c.notify(t('No te alcanza.','You can’t afford it.'));done();return;}
        ui.profile.money-=sum;street.orders++;
        street.order={items:this.cart,paid:sum};this.cart={};this.resumed=false;
        void ui.audio.play('ui_cash_in_1',.7);
        c.save();done();
        c.notify(t('Pedido confirmado. Quédate por ahí.','Order confirmed. Stay around.'),3400);
      }});
      list.push({title:t('Vaciar el pedido','Empty the order'),icon:'back',detail:Object.entries(this.cart).map(([id,n])=>n+' '+kitchen.name(id)).join(' · '),action:()=>{this.cart={};again();}});
    }
    for(const [id,n] of kitchen.stock)list.push({title:t('Comer: ','Eat: ')+kitchen.name(id),icon:'heal',detail:t(`En la mochila: ${n} · ${kitchen.effect(id)}`,`In the backpack: ${n} · ${kitchen.effect(id)}`),action:()=>{done();kitchen.fromBag(id);}});
    // The carts of the street: open ones first, nearest first.
    const pos=c.player.pos,far=(d:number)=>d<1000?Math.max(10,Math.round(d/10)*10)+' m':(d/1000).toFixed(1)+' km';
    if(!units)for(const {def,open,d} of STALLS.map(def=>({def,open:openAt(def,ui.profile.hour),d:Math.hypot(def.pos[0]-pos.x,def.pos[1]-pos.z)})).sort((a,b)=>+b.open- +a.open||a.d-b.d)) {
      const h=hoursOf(def);
      list.push({title:def.name+'  ·  '+(open?far(d):t('cerrado','closed')),icon:'pin',
        detail:kitchen.name(def.menu[0])+(def.menu.length>1?', '+kitchen.name(def.menu[1]):'')+' · '+kitchen.effect(def.menu[0])+' · '+t(h.es,h.en),
        action:()=>{
          if(open)this.lead(def.id);
          c.notify(open?t(`Ruta a ${def.name}`,`On the way to ${def.name}`):t(`${def.name} atiende ${h.es}`,`${def.name} is open ${h.en}`),3000);
          done();
        }});
    }
    if(!street.order)for(const {id} of CARTA) {
      const d=texts.food[id];
      if(!d)continue;
      const n=this.cart[id]??0;
      list.push({title:`${kitchen.name(id)}  ·  S/ ${d.price}`,icon:'food',
        detail:(n?t(`${n} en tu pedido · `,`${n} in your order · `):'')+kitchen.effect(id)+' · '+t(d.desc[0],d.desc[1]),
        action:()=>{if(units<MAX_UNITS)this.cart[id]=n+1;again();}});
    }
    ui.options('Vuela Vuela Sabor',list,back,street.order?'':t(`Del fogón a donde estés. Envío S/ ${FEE}, máximo ${MAX_UNITS} por pedido.`,`From the stove to wherever you are. Delivery S/ ${FEE}, ${MAX_UNITS} per order at most.`));
  }
}
