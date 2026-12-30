import * as T from 'three';
import {DISH,KINDS,STALLS,YUM,openAt,serving,within,type StallDef} from '../../game/live/sabor/menu';
import {JOKE} from '../../game/live/sabor/vendors';
import type {PropId} from '../models/props';
import {EAVES,EMOLIENTE,PANEL} from '../../game/live/sabor/kinds';
import {BOARD,chalkboard,fish} from '../../game/live/sabor/chalk';
import {Haggle,type Answer} from '../../game/live/sabor/haggle';
import type {Pose,Site} from '../navigation';
import {aim,along,distance} from '../streets';
import {Scene,type City,type Script} from './scene';
import type {Ask} from './ask';
import type {Extra,Hold,Role} from './actor';
import {carryPlate} from './actor';
import {fume} from './fume';
import {puddle} from './puddle';
import {runGrill} from './grill';
import {texts,voice,type Pair} from './texts';
import type {Kitchen} from './kitchen';

const pair=(l:{es:string;en:string}):Pair=>[l.es,l.en];
const pick=<X>(list:X[])=>list[Math.floor(Math.random()*list.length)];
export {within};
const sellers:Record<string,Role>={
  pocha:{name:'Tía Pocha',model:'f_adult_02',fallback:10,coat:0x7d1f35,scale:.905},
  nico:{name:'Don Nico',model:'m_adult_08',fallback:1,coat:0xe9e4d6},
  flor:{name:'Doña Flor',model:'f_adult_02',fallback:10,coat:0x7fc9ae,scale:.93},
  julia:{name:'Doña Julia',model:'f_adult_13',fallback:8,coat:0x2f5a3c,scale:.92},
  beto:{name:'Don Beto',model:'m_adult_08',fallback:1,coat:0xe9e4d6},
  meche:{name:'Meche',model:'f_adult_17',fallback:2,coat:0xb3241c},
  veneno:{name:'Tía Veneno',model:'f_adult_01',fallback:6,coat:0x4a2168},
  chicho:{name:'Chicho',model:'m_adult_06',fallback:3,coat:0xefe6cc},
  nelly:{name:'Doña Nelly',model:'f_adult_02',fallback:10,coat:0xefe6cc,scale:.94},
  domitila:{name:'Doña Domitila',model:'f_adult_01',fallback:6,coat:0xb01657,scale:.94},
  eusebio:{name:'Don Eusebio',model:'m_adult_03',fallback:7,coat:0xf0ede2},
  // the player's own helpers, by name
  Yoni:{name:'Yoni',model:'m_adult_03',fallback:7,coat:0xd9a92c},
  'Señora Charo':{name:'Señora Charo',model:'f_adult_13',fallback:8,coat:0x1f7f82},
  Lucho:{name:'Lucho',model:'m_adult_06',fallback:3,coat:0xb3241c},
  fermin:{name:'Don Fermín',model:'m_adult_12',fallback:11,coat:0x1f7f82},
};
const eaters:Record<string,[Role,Role]>={
  pocha:[{name:'Cliente',model:'m_adult_12',fallback:11,coat:0x1f7f82},{name:'Clienta',model:'f_adult_17',fallback:2,coat:0xd9a92c}],
  nico:[{name:'Clienta',model:'f_adult_01',fallback:6,coat:0xdd6a55},{name:'Cliente',model:'m_adult_03',fallback:7,coat:0xb98a24}],
  flor:[{name:'Cliente',model:'m_adult_03',fallback:7,coat:0x274fa8},{name:'Clienta',model:'f_adult_13',fallback:8,coat:0xe8dfc6}],
};
/** Whoever is hungry at the newer carts: two of these, a different pair at each. */
const hungry:Role[]=[
  {name:'Cliente',model:'m_adult_12',fallback:11,coat:0x274fa8},{name:'Clienta',model:'f_adult_05',fallback:12,coat:0xd9a92c},
  {name:'Cliente',model:'m_adult_03',fallback:7,coat:0x6b7a2e},{name:'Clienta',model:'f_adult_01',fallback:6,coat:0xdd6a55},
  {name:'Cliente',model:'m_adult_06',fallback:3,coat:0x8a8f96},{name:'Clienta',model:'f_adult_17',fallback:2,coat:0x1f7f82},
];
const eatersOf=(def:StallDef):[Role,Role]=>{
  const n=Math.max(0,STALLS.indexOf(def)); // the player’s own cart is in no list
  return eaters[def.id]??[hungry[2*n%6],hungry[(2*n+3)%6]];
};
const moods={sonriente:['de buen humor','in a good mood'],tranquilo:['pensándolo','thinking about it'],picado:['con el ceño fruncido','frowning']} as const;

/** A handcart with its owner, two people eating and a sign painted for it. */
export class Stall extends Scene {
  readonly at:Pose;
  protected vendor?:Extra;
  protected eating:Extra[]=[];
  private smoke?:ReturnType<typeof fume>;
  private pool?:ReturnType<typeof puddle>;
  private paint?:ReturnType<typeof sign>;
  protected ordered=false;
  safePose?:Pose;
  get cooking(){return !!this.safePose;}
  private get spec(){return KINDS[this.def.kind];}
  private cry=5;private yum=9;private horn=2;private said=0;
  /** The cart with the loudspeaker on the pole. */
  private get loud(){return this.def.kind==='pescado';}
  private time=0;private work=0;
  constructor(c:City,ask:Ask,hand:Hold,readonly def:StallDef,private kitchen:Kitchen) {
    super(c,ask,hand);
    const [x,z]=def.pos;
    this.at={x,z,y:c.world.height(x,z),yaw:def.yaw};
    this.build();
  }
  static due(def:StallDef,at:Site,hour:number,fresh=true) {
    const d=Math.hypot(def.pos[0]-at.x,def.pos[1]-at.z);
    return openAt(def,hour)&&d<85&&(fresh||d>24);
  }
  get late(){return this.def.late!==undefined&&within(this.c.ui.profile.hour,[this.def.late,this.def.hours[1]]);}
  get stale(){return !this.ordered&&(!openAt(this.def,this.c.ui.profile.hour)||distance(this.at,this.pos)>115);}
  /** x runs along the cart, z towards the customers. */
  protected loc(x:number,z:number,yaw=0):Pose {
    const q=along(this.at,z,-x);
    return {...q,y:this.c.world.height(q.x,q.z,this.at.y+.5),yaw:this.at.yaw+yaw};
  }
  /** Solid enough that nobody walks through the grill. */
  blocks(x:number,z:number,r:number) {
    const dx=x-this.at.x,dz=z-this.at.z,s=Math.sin(this.at.yaw),c=Math.cos(this.at.yaw);
    const across=Math.max(0,Math.abs(dx*c-dz*s)-this.spec.half[0]),depth=Math.max(0,Math.abs(dx*s+dz*c)-this.spec.half[1]);
    return Math.hypot(across,depth)<r||[...this.cast].some(a=>Math.hypot(a.x-x,a.z-z)<r+.16);
  }
  private build() {
    const {c,def,at}=this,root=new T.Group(),{spec}=this,grill=def.kind==='anticucho';
    root.position.set(at.x,at.y+.012,at.z);root.rotation.y=at.yaw;
    root.add(c.models.prop(spec.cart as PropId,def.coat));
    const paint=this.paint=sign(def);
    if(spec.band) {
      const {w,h,y,z}=spec.band,x=def.kind==='helado'||def.kind==='pan'?.42:0;
      for(const side of this.loud?[1,-1]:[1]) {
        const band=paint.sheet(w+(this.loud?0:.04),h+(this.loud?0:.015),'band');
        band.position.set(x,y,z*side+.0065*side);band.rotation.y=side<0?Math.PI:0;root.add(band);
      }
    }
    if(def.kind==='emoliente'&&!def.mine)for(const [turn,y,z,w,h] of [PANEL,...EAVES]) {
      const name=paint.sheet(w,h,turn||y>1?'eaves':'band');
      name.position.set(0,y,turn?-z:z);name.rotation.y=turn;root.add(name);
    }
    if(spec.board) {
    const board=c.models.prop('sign_board'),q=this.loc(BOARD.x,BOARD.z);
    board.position.set(BOARD.x,q.y-at.y,BOARD.z);board.rotation.y=BOARD.turn;
    for(const side of [1,-1]) {
      const sheet=paint.sheet(.5,.74,'poster');
      sheet.position.set(0,.478,side*.096);sheet.rotation.set(-.19*side,side<0?Math.PI:0,0,'YXZ');
      board.add(sheet);
    }
    root.add(board);
    }
    if(spec.fire||spec.steam) {
      const s=this.smoke=fume(),[x,z,y]=grill?[-.24,0,1.04]:spec.steam!;
      s.mesh.position.set(x,y,z);if(!grill)s.mesh.scale.setScalar(.55);root.add(s.mesh);
      this.defer(()=>s.dispose());
    } else if(def.kind==='ceviche') {
      const crate=c.models.prop('crate');
      crate.position.set(-1.32,0,.1);crate.rotation.y=.3;root.add(crate);
    }
    if(def.roof) {
      root.add(c.models.prop('stand_own',def.coat));
      for(const side of [1,-1]) {
        const name=paint.sheet(2.5,.4,'roof');
        name.position.set(0,2.62,side>0?.835:-1.275);name.rotation.y=side<0?Math.PI:0;root.add(name);
      }
    } else if(def.mine&&!spec.band) {
      const name=paint.sheet(1.24,.48,'roof');
      name.position.set(0,.64,.338);root.add(name);
    }
    const pool=this.pool=puddle((x,z)=>{const q=this.loc(x,z);return q.y-at.y;});root.add(pool.mesh);
    this.defer(()=>pool.dispose());
    c.group.add(root);
    this.defer(()=>{root.removeFromParent();paint.dispose();});
    const cook=this.loc(...spec.cook);
    if(!def.alone) {
      this.vendor=this.add(sellers[def.mine?def.name:def.id],cook,.3);
      if(grill)this.vendor.hold.put('right','brush');
      this.vendor.action=this.job;
    }
    eatersOf(def).slice(0,def.guests.length).forEach((role,i)=>{
      const u=def.guests[i].at,p=this.loc(u[0],u[1]);
      p.yaw=aim(p,this.loc(u[0]*.4,0));
      const a=this.add(role,p,.2+i*.41);
      const id=def.menu[i%def.menu.length],dish=serving(id);
      if(dish.plate!=='cup') {
        if(dish.hand)a.hold.put('right',dish.plate as PropId,[0,.01,.03]);
        else{a.hold.put('left',dish.plate as PropId,[0,.03,0],[0,0,0],1,true);a.pose=carryPlate;}
        if(dish.tool==='skewer_done')a.hold.put('right','skewer_done',[0,0,0],[Math.PI/2,0,0]);
      }
      a.action='clip:eat_stand';
      this.eating.push(a);
    });
    this.start();
  }
  protected tick(dt:number) {
    const {c,def}=this,near=distance(this.at,this.pos);
    this.time+=dt;
    if(this.pool)this.pool.mesh.visible=c.night()&&near<70;
    this.smoke?.update(this.time,c.night()?0:1);
    this.paint?.light(c.night());
    if(this.smoke)this.smoke.mesh.visible=near<48;
    if((this.work-=dt)<=0&&!this.ordered&&this.vendor) {
      this.work=6+Math.random()*7;
      this.vendor.action=this.spec.work==='cook_chop'&&Math.random()<.65?'clip:cook_chop':this.spec.work==='none'?undefined:'clip:cook_stir';
    }
    if(this.ordered||c.hushed||c.talk.speaking||c.player.car)return;
    // The horn carries further than the voice: that is how one finds bread and ice cream in Lima.
    const {horn}=this.spec;
    if(horn&&near<62&&(this.horn-=dt)<=0) {
      this.horn=horn.every*(.8+Math.random()*.5);
      c.ui.audio.vendor?.(def.kind==='pan'?'bread':'ice',1/(1+near*near*.0035));
    }
    // The street sells itself: a cry from afar, envy from close by.
    const mine=(list:{es:string;en:string}[])=>pair(pick(list));
    if(near<24&&near>(this.loud?3:5)&&(this.cry-=dt)<=0) {
      this.cry=this.loud?11+Math.random()*6:26+Math.random()*22;
      if(this.loud){const {cry}=def.lines,own=cry.filter(l=>voice(this.who,l.es)),all=own.length?own:cry;this.aloud(all[this.said++%all.length]);}
      else if(this.vendor)this.say(this.vendor.name,this.who,mine(def.lines.cry));
    }
    if(near<7&&this.eating.length&&(this.yum-=dt)<=0) {
      this.yum=17+Math.random()*12;
      const i=Math.floor(Math.random()*this.eating.length),line=mine(YUM[def.kind]);
      this.say(this.t(this.eating[i].name,'Customer'),texts.courier.guest[def.guests[i].seed]??'',line);
    }
  }
  /** What the hands do between two customers. */
  private get job(){return this.spec.work==='none'?undefined:('clip:'+this.spec.work) as 'clip:cook_stir'|'clip:cook_chop';}
  /** Out of the loudspeaker: the whole pavement reads it. */
  private aloud(line:{es:string;en:string}) {
    this.c.ui.audio.vendor?.('static',voice(this.who,line.es)?.25:.8);
    this.say(this.t('El parlante','The loudspeaker'),this.who,pair(line));
  }
  private *shout(line:{es:string;en:string}):Script{this.aloud(line);yield* this.hush();}
  private get who(){return texts.courier.vendor[this.def.id]??'';}
  private tell(line:{es:string;en:string}){return this.line(this.def.name,this.who,pair(line));}
  protected *script():Script {
    const {def,c}=this,vendor=this.vendor!,counter=this.loc(.55,1.12),grillSpot=this.loc(-1.15,1.12);
    for(;;) {
      let mode:''|'order'|'grill'='';
      const offers=[{at:counter,r:2.1,label:this.t(`Pedir donde ${def.name}`,`Order from ${def.name}`),act:()=>{mode='order';}}];
      if(def.kind==='anticucho')offers.push({at:grillSpot,r:2.1,label:this.t('Ayudar en la parrilla','Help at the grill'),act:()=>{mode='grill';}});
      this.offers=offers;
      yield* this.until(()=>!!mode);
      this.offers=[];this.ordered=this.busy=true;
      c.talk.clear();
      if((mode as string)!=='grill')this.pos.yaw=aim(this.pos,vendor);
      vendor.look=this.pos;vendor.action=undefined;
      c.frame(vendor);
      if((mode as string)==='grill')yield* this.grill();
      else yield* this.order();
      vendor.look=undefined;
      vendor.goal={at:this.loc(...this.spec.cook),pace:1,near:.1};
      vendor.yaw=this.at.yaw;
      this.ordered=this.busy=false;this.work=0;
      yield* this.wait(1.5);
    }
  }
  private *grill():Script {
    if(this.c.player.car||distance(this.at,this.pos)>4)return;
    this.kitchen.finish();
    this.safePose={...this.pos};
    try {
      yield* runGrill({
        c:this.c,ask:this.ask,hand:this.hand,at:this.at,vendor:this.vendor!,
        loc:(x,z,y=0)=>this.loc(x,z,y),
      });
    } finally {this.safePose=undefined;}
  }
  private *order():Script {
    if(this.loud){yield* this.joke();return;}
    const {def,c,t}=this,{profile}=c.ui,book=c.ui.profile.street,known=book.loyal[def.id]??0;
    yield* this.tell(known>2?def.lines.hello[2]??def.lines.hello[0]:def.lines.hello[known%2]);
    if(this.late&&def.lines.late)yield* this.tell(def.lines.late);
    const loyal=Math.min(1,known/6),price=(id:string)=>Math.max(1,Math.round(DISH[id].list*(1-.15*loyal)));
    const menu=def.menu.filter(id=>DISH[id]);
    const opts=menu.map(id=>this.pair(pair(DISH[id].name))+' · S/ '+price(id)+' · '+this.kitchen.effect(id));
    if(def.kind==='anticucho')opts.push(t('Ayudar en la parrilla','Help at the grill'));
    opts.push(t('Solo miraba. Y olía.','Just looking. And smelling.'));
    const n=yield* this.choose(t('¿Qué va a ser?','What will it be?'),opts);
    if(def.kind==='anticucho'&&n===menu.length){yield* this.grill();return;}
    const id=menu[n];
    if(!id){yield* this.tell(def.lines.bye);return;}
    const quick=!!DISH[id].quick,deal=DISH[id].fixed?{price:price(id),yapa:false}:yield* this.haggle(id,loyal);
    if(!deal)return;
    if(profile.money<deal.price){yield* this.tell(def.lines.broke);return;}
    if(price(id)>deal.price)c.notify(t(`Regateaste S/ ${price(id)-deal.price}.`,`You haggled S/ ${price(id)-deal.price} off.`));
    book.loyal[def.id]=known+1;
    this.pay(-deal.price);
    this.vendor!.action=quick?undefined:this.job;
    this.vendor!.look=undefined;this.vendor!.yaw=this.at.yaw;
    if(deal.yapa)this.say(def.name,this.who,pair(def.lines.yapaYes));
    yield* this.wait(quick?1.4:3.6);
    this.vendor!.look=this.pos;this.vendor!.action='clip:give_item';
    yield* this.tell(pick(def.lines.serve));
    this.vendor!.action=undefined;
    yield* this.admire(id);
    const here=yield* this.choose(t('¿Se lo come aquí o es para llevar?','Eating here or taking it away?'),
      [t('Aquí mismo, parado, como se debe','Right here, standing up, as it should be'),t('Para llevar','To take away')]);
    if(here===1){this.kitchen.pack(id,deal.yapa);return;}
    yield* this.dig(id,deal.yapa);
  }
  private *dig(id:string,yapa=false):Script {
    this.kitchen.eat(id,{yapa,seconds:DISH[id].secs});
    // Stay with the plate. Walking on simply means eating on the way.
    yield* this.until(()=>!this.kitchen.eating||distance(this.pos,this.at)>5,16);
  }
  /** The plate on the ledge of the cart, and a look at it before anybody touches it. */
  private *admire(id:string):Script {
    const {plate}=DISH[id],{c}=this;
    if(!plate.startsWith('plate_')||!c.peek)return;
    const mesh=c.models.prop(plate as PropId),q=this.loc(.28,.5),p=(x:number,z:number,h:number)=>{const s=this.loc(x,z);return {x:s.x,y:this.at.y+h,z:s.z};};
    mesh.position.set(q.x,this.at.y+.866,q.z);mesh.rotation.y=this.at.yaw+.35;
    c.group.add(mesh);
    const off=()=>{mesh.removeFromParent();c.peek?.();};
    this.defer(off);
    c.peek(p(.44,.88,1.2),p(.28,.5,.87));
    try{yield* this.wait(2.8);}finally{off();}
  }
  /** The man who is not frying: three questions, one loudspeaker, one point of grammar. */
  private *joke():Script {
    const {def,c,t}=this,vendor=this.vendor!,{profile}=c.ui,book=profile.street,known=book.loyal[def.id]??0,id=def.menu[0],{list}=DISH[id];
    const ask=(n:number)=>this.choose(t('Tú dices:','You say:'),[this.pair(pair(JOKE.asks[n])),this.pair(pair(JOKE.leave))]);
    const laugh=()=>this.eating.forEach(a=>{a.action=a.role.model.startsWith('f')?'clip:f_claphands_01':'clip:m_claphands_01';});
    try {
      if(!known) {
        yield* this.tell(def.lines.hello[0]);
        if(yield* ask(0)){yield* this.tell(def.lines.bye);return;}
        vendor.action='clip:m_gestic_listen_deny_01';yield* this.tell(JOKE.one);vendor.action=undefined;
        if(yield* ask(1)){yield* this.tell(def.lines.bye);return;}
        vendor.action='clip:point';
        const q=(x:number,z:number,h:number)=>{const s=this.loc(x,z);return {x:s.x,y:this.at.y+h,z:s.z};};
        c.peek?.(q(.2,4.4,1.75),q(0,0,2.45));
        yield* this.tell(JOKE.two[0]);
        // the sign, and then what it is about: a cold, empty pan
        c.peek?.(q(-.95,.95,1.55),q(-.42,.02,.94));yield* this.wait(1.5);c.peek?.();
        yield* this.tell(JOKE.two[1]);
        vendor.action='clip:m_cell_phone_talk_01';
        for(const l of JOKE.shout)yield* this.shout(l);
        laugh();vendor.action=undefined;
        const k=known+book.orders+Math.floor(profile.hour),who=this.eating[k%2];
        yield* this.line(this.t(who.name,'Customer'),'',pair(JOKE.crowd[k%JOKE.crowd.length]));
        if(yield* ask(2)){yield* this.tell(def.lines.bye);return;}
        for(const l of JOKE.three)yield* this.tell(l);
      } else yield* this.tell(def.lines.hello[1+known%2]);
      const n=yield* this.choose(t('¿Lo quieres?','Do you want it?'),[this.pair(pair(JOKE.buy))+' · S/ '+list+' · '+this.kitchen.effect(id),this.pair(pair(JOKE.no))]);
      if(n){yield* this.tell(def.lines.bye);return;}
      if(profile.money<list){yield* this.tell(def.lines.broke);return;}
      book.loyal[def.id]=known+1;
      this.pay(-list);
      if(known)yield* this.tell(JOKE.again);
      vendor.action='clip:give_item';yield* this.wait(1);vendor.action=undefined;
      yield* this.admire(id);
      if(!known){laugh();yield* this.shout(JOKE.sold);}
      yield* this.tell(def.lines.serve[known%def.lines.serve.length]);
      yield* this.dig(id);
    } finally {c.peek?.();for(const a of this.eating)a.action='clip:eat_stand';}
  }
  private *haggle(id:string,loyal:number):Script<{price:number;yapa:boolean}|undefined> {
    const {def,t}=this,d=DISH[id],h=new Haggle({list:d.list,floor:d.floor,loyal,late:this.late});
    let patience=h.patience;
    for(let turn=0;turn<9;turn++) {
      const offers=h.offers(),options=[t(`Trato: S/ ${h.ask}`,`Deal: S/ ${h.ask}`),...offers.map(n=>t(`Te doy S/ ${n}`,`I’ll give you S/ ${n}`))];
      const yapa=turn===0&&!h.final;
      if(yapa)options.push(def.vendor.sex==='m'?t('¿Y la yapa, casero?','And a little extra?'):t('¿Y la yapa, casera?','And a little extra?'));
      options.push(t('Mejor sigo caminando','I’d rather keep walking'));
      const mood=moods[h.mood],n=yield* this.choose(h.final
        ?t(`${def.name} se planta en S/ ${h.ask}.`,`${def.name} won’t go below S/ ${h.ask}.`)
        :t(`Pide S/ ${h.ask}, ${mood[0]}. ¿Cuánto ofreces?`,`Asking S/ ${h.ask}, ${mood[1]}. What do you offer?`),options);
      let a:Answer,walked=false;
      if(n===0)a=h.accept();
      else if(n<=offers.length)a=h.offer(offers[n-1]);
      else if(yapa&&n===offers.length+1)a=h.yapa();
      else{a=h.walk();walked=true;}
      const lines=def.lines;
      if(a.k==='deal'){yield* this.tell(pick(lines.deal));return {price:a.price,yapa:!!a.yapa};}
      if(a.k==='gone'){yield* this.tell(lines.bye);return;}
      if(a.k==='no')yield* this.tell(lines.yapaNo);
      else if(a.k==='last')yield* this.tell(pick(walked?lines.back:lines.last));
      else yield* this.tell(pick(patience-h.patience>1?lines.insult:lines.counter));
      patience=h.patience;
    }
    return;
  }
}
export {STALLS};

type Lettering='band'|'poster'|'roof'|'eaves';
/** Hand-painted lettering. Two small canvases for each stall in sight. */
function sign(def:StallDef) {
  const made:(T.BufferGeometry|T.Material|T.Texture)[]=[];
  const lit:T.MeshLambertMaterial[]=[];
  const draw=(kind:Lettering)=>{
    const canvas=document.createElement('canvas'),band=kind==='band';
    const own=def.kind==='emoliente'&&!def.mine;
    const B=own?EMOLIENTE:KINDS[def.kind].band,k=own?PANEL[4]/PANEL[3]:KINDS[def.kind].band?KINDS[def.kind].band!.h/KINDS[def.kind].band!.w:.23;
    canvas.width=band?512:320;canvas.height=band?def.kind==='ceviche'?118:Math.round(512*k):474;
    const g=canvas.getContext('2d')!,w=canvas.width,h=canvas.height;
    const font=(px:number,style='900')=>{g.font=`${style} ${px}px 'Garua Display','Arial Black',system-ui,sans-serif`;};
    const line=(s:string,y:number,px:number,color:string,edge:string,side=0)=>{
      font(px);g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';
      g.lineWidth=px*.17;g.strokeStyle=edge;g.strokeText(s,(w+side)/2,y,w*.91-side);g.fillStyle=color;g.fillText(s,(w+side)/2,y,w*.91-side);
    };
    if(kind==='eaves') {
      canvas.width=256;canvas.height=78;
      g.fillStyle=EMOLIENTE.paper;g.fillRect(0,0,256,78);
      g.strokeStyle=EMOLIENTE.ink;g.lineWidth=4;g.strokeRect(4,4,248,70);
      font(40);g.textAlign='center';g.textBaseline='middle';g.fillStyle=EMOLIENTE.ink;g.fillText(def.name.toUpperCase(),128,42,232);
    } else if(kind==='roof') {
      canvas.height=canvas.width=512;canvas.height=Math.round(512*(def.roof?.16:.387));
      const W=canvas.width,H=canvas.height,C=def.coat??{paper:'#e9cf97',ink:'#5b2d0c',edge:'#f7e6bd'};
      g.fillStyle=C.paper;g.fillRect(0,0,W,H);
      font(H*.62);g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';
      g.lineWidth=H*.1;g.strokeStyle=C.edge;g.strokeText(def.sign.toUpperCase(),W/2,H*.54,W*.92);
      g.fillStyle=C.ink;g.fillText(def.sign.toUpperCase(),W/2,H*.54,W*.92);
    } else if(band&&def.coat) {
      const C=def.coat,edge=h*.05;
      g.fillStyle=C.paper;g.fillRect(0,0,w,h);
      g.strokeStyle=C.ink;g.lineWidth=edge;g.strokeRect(edge,edge,w-2*edge,h-2*edge);
      line(def.sign.toUpperCase(),h*.53,h*.5,C.ink,C.edge);
    } else if(band&&B&&def.kind!=='ceviche') {
      const big=def.kind==='pescado',edge=h*.05;
      g.fillStyle=B.paper;g.fillRect(0,0,w,h);
      g.strokeStyle=B.ink;g.lineWidth=edge;g.strokeRect(edge,edge,w-2*edge,h-2*edge);
      if(big)fish(g,h*.66,h*.52,h*.42,B.ink);
      line(B.title,h*(big?.53:.4),h*(big?.5:.46),B.ink,B.edge,big?h*1.02:0);
      if(!big){font(h*.19,'700');g.fillStyle=B.ink;g.fillText(own?def.name:def.sign,w/2,h*.79,w*.86);}
    } else if(band) {
      g.fillStyle='#f3ead2';g.fillRect(0,0,w,h);
      g.fillStyle='#d5342b';g.fillRect(0,0,w,7);g.fillRect(0,h-7,w,7);
      line(def.sign,h/2+2,45,'#0d4f86','#ffffff');
    } else chalkboard(def)(g,w,h);
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    const material=new T.MeshLambertMaterial({map,polygonOffset:true,polygonOffsetFactor:-1});
    if(def.coat){material.emissiveMap=map;material.emissive.setScalar(0);lit.push(material);}
    made.push(map,material);
    return material;
  };
  const looks:Partial<Record<Lettering,T.Material>>={};
  return {
    sheet(w:number,h:number,kind:Lettering) {
      const g=new T.PlaneGeometry(w,h);
      made.push(g);
      return new T.Mesh(g,looks[kind]??=draw(kind));
    },
    /** the lamp of one's own cart shines on its lettering */
    light(on:boolean){for(const m of lit)m.emissive.setRGB(on?.62:0,on?.5:0,on?.36:0);},
    dispose(){for(const x of made)x.dispose();},
  };
}
