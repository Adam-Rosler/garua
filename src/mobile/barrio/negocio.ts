import {HELP_LOOK,CHOOSE,SAY,SPOTS} from '../../game/live/negocio/text';
import * as R from '../../game/live/negocio/rules';
import {serving,type StallDef} from '../../game/live/sabor/menu';
import type {PropId} from '../models/props';
import {aim,distance} from '../streets';
import {Stall} from './stall';
import {fight,punch} from './fight';
import type {City,Script} from './scene';
import type {Ask} from './ask';
import type {Extra,Hold,Role} from './actor';
import type {Kitchen} from './kitchen';

type L={es:string;en:string};
const pick=<X>(list:readonly X[])=>list[Math.floor(Math.random()*list.length)];
const crowd:Role[]=[
  {name:'Cliente',model:'m_adult_12',fallback:11,coat:0x274fa8},{name:'Clienta',model:'f_adult_05',fallback:12,coat:0xd9a92c},
  {name:'Cliente',model:'m_adult_06',fallback:3,coat:0x8a8f96},{name:'Clienta',model:'f_adult_01',fallback:6,coat:0xdd6a55},
  {name:'Cliente',model:'m_adult_08',fallback:1,coat:0x6b7a2e},{name:'Clienta',model:'f_adult_17',fallback:2,coat:0x1f7f82},
];
const cobra:Role={name:'Cobrador',model:'m_adult_12',fallback:11,coat:0x1b1e24},cobra2:Role={name:'El otro',model:'m_adult_06',fallback:3,coat:0x4b4f56,scale:1.03};
/** the regulars, always the same faces */
const known:Record<string,Role>={
  hilario:{name:'Don Hilario',model:'m_adult_03',fallback:7,coat:0x6b4a2e},nieves:{name:'Señora Nieves',model:'f_adult_13',fallback:8,coat:0x7a3b6b},
  goyo:{name:'Goyo',model:'m_adult_06',fallback:3,coat:0xd9762c},pilar:{name:'Doctora Pilar',model:'f_adult_05',fallback:12,coat:0xe8eef0},remo:{name:'Remo',model:'m_adult_08',fallback:1,coat:0x2f6fb0},
};
const thief:Role={name:'Apurado',model:'m_adult_12',fallback:11,coat:0x34383e},colleague:Role={name:'El colega',model:'m_adult_08',fallback:1,coat:0xd9a92c};
const inspector:Role={name:'Fiscalizadora',model:'f_adult_17',fallback:2,coat:0x23324d};

const who=(c:City)=>c.playerName?.()??(c.lead()==='teo'?'Teo':'Maca');
export const signOf=(c:City,b:R.Biz)=>{const s=R.signText(b,who(c));return c.ui.say(s.es,s.en);};
const opened=new WeakSet<object>();
/** What the save holds, made sound once: whatever was in the file, a business comes out. */
export function bizOf(c:City):R.Biz {
  const {street}=c.ui.profile,raw=street.biz as R.Biz|undefined;
  if(raw&&opened.has(raw))return raw;
  const b=R.read(raw,SPOTS);opened.add(b);street.biz=b;
  return b;
}
/** The phone's clock only knows the hour of the day: the business counts the days. */
export function now(c:City,b:R.Biz):number {
  const {hour}=c.ui.profile,{at}=b,h=Math.floor(at/24)*24+hour;
  return h<at-.05?h+24:Math.max(h,at);
}
/** 'auto' is the sky the phone draws by itself: sun by day, grey before and after. */
export const weather=(c:City):R.Weather=>{
  const {weather:w='auto',hour}=c.ui.profile;
  return w==='drizzle'?'wet':w==='haze'?'grey':w==='clear'||hour>=8&&hour<16.5?'clear':'grey';
};
export const purse=(c:City):R.Purse=>({
  get money(){return c.ui.profile.money;},
  pay(n){if(c.ui.profile.money<n)return false;c.ui.profile.money-=n;return true;},
  gain(n){c.ui.profile.money+=n;},
});
export const spotOf=(b:R.Biz)=>SPOTS.find(s=>s.id===b.spot)??SPOTS[0];
/** Everything one can see of it from the street. */
export const lookOf=(b:R.Biz)=>[b.stage,b.trade,b.spot,b.name,b.label,b.coat,b.helper,!!R.stocked(b),JSON.stringify(b.level)].join();
function defOf(c:City,b:R.Biz):StallDef {
  const spot=spotOf(b),menu=R.TRADES[b.trade].goods.map(g=>g.id),h=R.HELPERS.find(x=>x.id===b.helper),sign=signOf(c,b),none=SAY.helper[0];
  return {id:'mio',kind:b.trade,name:h?.name??sign,sign,menu,pos:spot.pos,yaw:spot.yaw,hours:[0,24],mine:true,roof:b.stage===2,alone:!h,vendor:HELP_LOOK[h?.id??'yoni'],coat:R.COATS[b.coat],
    prices:Object.fromEntries(menu.map(id=>[id,R.priced(id,b.level[id]??1)])),
    guests:h&&R.stocked(b)?[{model:'',sex:'m',seed:0,at:[-1,1.5]},{model:'',sex:'f',seed:0,at:[2,1.5]}]:[],
    lines:{hello:[],counter:[],last:[],insult:[],deal:[],back:[],serve:[],cry:SAY.helper,bye:none,broke:none,yapaYes:none,yapaNo:none}};
}

/** The player's own cart or stand: the desk in front, an hour of work behind it, and who else drops by. */
export class Mine extends Stall {
  readonly key:string;
  private men:Extra[]=[];
  readonly hp=new Map<Extra,number>();
  readonly stagger=new Map<Extra,number>();
  private fighting=false;
  /** settles what is still open when the scene ends in the middle of it */
  private debt?:()=>void;
  constructor(c:City,ask:Ask,hand:Hold,kitchen:Kitchen,readonly b:R.Biz,private open:()=>void) {
    super(c,ask,hand,defOf(c,b),kitchen);
    this.key=lookOf(this.b);
    this.defer(()=>{this.debt?.();this.debt=undefined;if(c.player.gesture==='clip:$_cell_phone_talk_01')c.player.gesture=undefined;});
  }
  get stale(){return !this.busy&&(!this.b.stage||this.key!==lookOf(this.b)||distance(this.at,this.pos)>115);}
  targetable(x:Extra){return this.foe(x);}
  foe(x:Extra){return this.fighting&&this.men.includes(x)&&(this.hp.get(x)??0)>0;}
  strike(x:Extra,hard:boolean){if(!this.foe(x))return false;punch(this,x,hard);return true;}
  protected tick(dt:number) {
    super.tick(dt);
    for(const a of this.men) {
      const s=this.stagger.get(a)??0;
      if(s>0){this.stagger.set(a,s-dt);if(s-dt<=0&&a.action==='clip:hit_body_f')a.action=undefined;}
    }
  }
  private words(l:L){return this.t(l.es,l.en);}
  private *speak(name:string,l:L):Script{yield* this.line(name,'',[l.es,l.en]);}
  /** the last word, said on the way out: the next customer is already coming */
  private bye(name:string,l:L){this.say(name,'',[l.es,l.en]);}
  private settle(r:R.Result){this.c.notify(this.words(r.msg),4200);this.c.save();}

  protected *script():Script {
    const {c,t,b}=this,front=this.loc(.55,1.12),behind=this.loc(...this.cookAt);
    for(;;) {
      let mode:''|'shift'='';
      this.busy=this.ordered=false;
      yield* this.until(()=>{
        const at=now(c,b),ready=R.stocked(b)>0&&b.permit>at&&!R.lasts(b.shut,at);
        this.offers=[{at:front,r:1.9,label:b.till>=1?t(`Tu negocio · caja S/ ${Math.floor(b.till)}`,`Your business · till S/ ${Math.floor(b.till)}`):t('Tu negocio','Your business'),act:()=>this.open()},
          ...(ready?[{at:behind,r:1.35,first:1,label:t('Atender una hora','Serve for an hour'),act:()=>{mode='shift';}}]:[])];
        return !!mode||!c.player.car&&!c.hushed&&distance(this.at,this.pos)<13&&!!R.due(b,at,c.ui.profile.hour,weather(c));
      });
      this.offers=[];this.busy=this.ordered=true;
      if((mode as string)==='shift')yield* this.shift();
      else {
        const what=R.due(b,now(c,b),c.ui.profile.hour,weather(c));
        if(what==='cupo')yield* this.cupo();
        else if(what==='thief')yield* this.thief();
        else if(what==='rival')yield* this.rival();
        else if(what==='rain')yield* this.rain();
        else if(what)yield* this.visit();
      }
      c.peek?.();c.frame();
      yield* this.wait(1.2);
    }
  }
  private get cookAt():[number,number]{return [.05,-.82];}
  private eye(x:number,z:number,h:number){const p=this.loc(x,z);return {x:p.x,y:this.at.y+h,z:p.z};}

  /** An hour behind the cart: order, plate, note, change. The same people and sums as on the desktop. */
  private *shift():Script {
    const {c,b,t}=this,{profile}=c.ui,at0=now(c,b),from0=profile.hour,S=new R.Shift(b,spotOf(b).foot,profile.hour,weather(c)),place=this.loc(...this.cookAt),front=this.loc(.1,1.15);
    if(!S.total) {
      profile.hour=(profile.hour+1)%24;b.at=Math.max(b.at,at0+1);
      c.notify(t('Una hora entera y no se paró nadie. Prueba otra hora, otro precio u otra esquina.','A whole hour and nobody stopped. Try another hour, another price or another corner.'),5200);c.save();
      return;
    }
    const {vendor}=this;if(vendor){const p=this.loc(-1.35,-.8);vendor.go(p,1.4,.1);}
    Object.assign(c.player.pos,{x:place.x,z:place.z,yaw:this.at.yaw});
    const fame=b.fame,far=b.stage===2?-1.12:-1.7;let n=0;
    const view=()=>c.peek?.(this.eye(-.95,far,2.02),this.eye(.12,1.1,1.25));
    try {
      view();
      for(let k=S.next();k;k=S.next()) {
        const side=n%2?1:-1,role=k.reg?known[k.reg]:crowd[(k.who+n)%crowd.length],from=this.loc(side*6.5,2.4),name=k.reg?this.words(R.WHO[k.reg]):t(role.name,'Customer');n++;
        this.goal=t(`Cliente ${n} de ${S.total}`,`Customer ${n} of ${S.total}`)+(S.row>1?t(` · ${S.row} perfectos seguidos`,` · ${S.row} perfect in a row`):'');
        const w=this.add(role,{...from,yaw:aim(from,front)},n*.37),out=this.loc(side*8,3.4);
        w.go(front,1.7,.15);yield* this.until(()=>distance(w,front)<.3,8);
        w.stop();w.look=this.pos;this.pos.yaw=this.at.yaw;
        yield* this.hush(6);yield* this.speak(name,k.ask);
        const leave=()=>{w.look=undefined;w.action=undefined;w.go(out,1.6,.4);this.leaving.push(w);};
        if(k.bid) {
          const {offer}=k.bid,{sum}=k;yield* this.speak(name,pick(SAY.bid));
          const a=yield* this.choose(this.words(CHOOSE.bid(sum,offer)),CHOOSE.bidOpt(sum,offer).map(x=>this.words(x)),14),stay=S.haggle((['firm','half','yes'] as const)[a]??'half');
          if(!stay){this.bye(name,pick(SAY.firmGo));leave();continue;}
          yield* this.speak(name,pick(a===0?SAY.firmOk:a===2?SAY.giveIn:SAY.half));
        }
        const plates=k.plates.map((p,i)=>({p,i}));let given=false,took=0;const clock=c.ui.profile.hour;
        while(!given) {
          const a=yield* this.choose(this.words(CHOOSE.plate),plates.map(x=>this.words(R.spoken(x.p))),22,true);
          if(a<0||a>=plates.length)break;
          if(S.serve(plates[a].i))given=true;else{plates.splice(a,1);yield* this.speak(name,pick(k.usual?SAY.regBad:SAY.wrong));}
        }
        if(!given){S.lose();this.bye(name,SAY.gone[0]);leave();continue;}
        const {plate}=serving(k.lines[0].id);
        if(plate!=='cup')this.hand.put('right',plate as PropId,[0,.02,.06]);
        c.player.gesture='clip:give_item';yield* this.wait(.9);this.hand.take('right');c.player.gesture=undefined;
        if(k.tab) {
          const a=yield* this.choose(t('¿Le fías?','Give credit?'),CHOOSE.tab.map(x=>this.words(x)),22);
          S.tab(a===0);this.bye(name,(a===0?SAY.tabYes:SAY.tabNo)[0]);leave();continue;
        }
        w.action='clip:give_item';
        const a=yield* this.choose(this.words(CHOOSE.change(k.sum,k.note)),k.changes.map(x=>this.words(CHOOSE.back(x))),22,true),r=S.pay(k.changes[Math.max(0,a)],(took=((c.ui.profile.hour-clock+24)%24)*95)<11);
        w.action=undefined;void c.ui.audio.play('ui_cash_in_1',.6);
        this.bye(name,pick(r.k!=='exact'?SAY[r.k]:k.reg&&Math.random()<.7?SAY.regOk[k.reg]:r.tip?SAY.tip:SAY.exact));
        const bad=S.complaint();
        if(bad) {
          yield* this.hush();
          yield* this.speak(name,pick(SAY[bad]));
          const keys=(['back','again','no'] as const).filter(x=>x!=='again'||b.stock[k.lines[0].id]),O={back:0,again:1,no:2};
          const x=yield* this.choose(this.words(CHOOSE.sorry),keys.map(q=>this.words(CHOOSE.sorryOpt[O[q]])),14),how=keys[x]??'no';
          S.settle(how);this.bye(name,pick(how==='back'?SAY.back:how==='again'?SAY.again:SAY.sorry));
        }
        leave();
      }
      yield* this.hush(6);yield* this.wait(.4);
    } finally {
      c.peek?.();this.hand.take('right');c.player.gesture=undefined;this.goal=undefined;
      if(S.n) {
        // the hour is over, however it ended; nobody else sold in it
        // one hour in all, whatever part of it the customers took
        if((profile.hour-from0+24)%24<1)profile.hour=(from0+1)%24;b.at=Math.max(b.at,at0+1);
        const up=Math.round(b.fame-fame);
        c.notify(t(`Atendiste a ${S.good} de ${S.n}. S/ ${S.earned} a la caja. Fama ${up>=0?'+':''}${up}.`,`You served ${S.good} of ${S.n}. S/ ${S.earned} into the till. Reputation ${up>=0?'+':''}${up}.`),5200);
        c.save();
      }
    }
    for(const w of this.leaving.splice(0))this.remove(w);
  }
  private leaving:Extra[]=[];

  private *arrive(role:Role,x:number,z:number,to:[number,number]):Script<Extra> {
    const p=this.loc(x,z),q=this.loc(...to),a=this.add(role,{...p,yaw:aim(p,q)},.4);
    a.go(q,1.6,.15);yield* this.until(()=>distance(a,q)<.35,9);a.stop();a.look=this.pos;
    return a;
  }
  /** The two of the notebook, this time at the player's own, invented business. */
  private *cupo():Script {
    const {c,b,t}=this,cash=purse(c);
    // Whoever leaves in the middle of it has closed and run.
    this.debt=()=>{this.settle(R.cupo(b,'close',now(c,b),cash));};
    const one=yield* this.arrive(cobra,-6.5,2.6,[.2,1.35]),two=yield* this.arrive(cobra2,-6.5,2.6,[-1.1,1.8]);
    this.men=[one,two];this.hp.set(one,1);this.hp.set(two,1);
    c.frame(one);
    yield* this.speak('Cobrador',SAY.cupo[0]);yield* this.speak(t('El otro','The other one'),SAY.cupo[1]);
    const O=CHOOSE.cupoOpt,keys:R.Answer[]=cash.money>=R.CUPO?['pay','film','step','close']:['film','step','close'];
    const n=yield* this.choose(this.words(CHOOSE.cupo),keys.map(k=>this.words(O[k])),20),k=keys[n]??'close';
    c.frame();
    let won=false;
    if(k==='film') {
      this.hand.put('right','phone',[.012,.012,.012],[Math.PI/2,0,0]);c.player.gesture='clip:$_cell_phone_talk_01';
      yield* this.speak(t('El otro','The other one'),SAY.cupoFilm[0]);
      this.hand.take('right');c.player.gesture=undefined;
    } else yield* this.speak('Cobrador',(k==='pay'?SAY.cupoPay:k==='step'?SAY.cupoStep:SAY.cupoRun)[0]);
    if(k==='step') {
      this.debt=()=>{this.settle(R.cupo(b,'step',now(c,b),cash,false));};
      this.fighting=true;this.goal=t('Defiende tu puesto','Defend your stand');
      won=(yield* fight({c,men:this.men,hp:this.hp,stagger:this.stagger,site:this.at,mark:f=>{this.target={x:f.x,z:f.z,name:'Cobrador',kind:'mission',color:'#ff5a3c'};},sound:f=>this.sound('punch_2',f,.75),over:()=>this.over}))==='won';
      this.fighting=false;this.goal=undefined;this.target=undefined;
      if(this.over)return;
    }
    this.debt=undefined;
    this.settle(R.cupo(b,k,now(c,b),cash,won));
    this.men.forEach((x,i)=>{x.look=undefined;x.action=undefined;x.down=0;x.go(this.loc(-14,3+i),k==='film'?3:2,1);});
    yield* this.wait(5);
    for(const x of this.men.splice(0)){this.hp.delete(x);this.stagger.delete(x);this.remove(x);}
  }
  private *visit():Script {
    const {c,b,t}=this,name=t('Fiscalizadora','City inspector'),i=yield* this.arrive(inspector,6.5,2.6,[.3,1.3]),cash=purse(c);
    // Whoever walks off in the middle of it has packed up.
    this.debt=()=>{this.settle(R.inspector(b,now(c,b),cash,'pack'));};
    c.frame(i);yield* this.speak(name,SAY.insp[0]);
    let how:'renew'|'pack'='pack';
    if(b.permit>now(c,b))yield* this.speak(name,SAY.inspOk[0]);
    else {
      yield* this.speak(name,SAY.inspBad[0]);
      const keys=(['renew','pack'] as const).filter(k=>k==='pack'||cash.money>=R.PERMIT+R.FINE),O={renew:0,pack:1};
      how=keys[yield* this.choose(this.words(CHOOSE.insp),keys.map(k=>this.words(CHOOSE.inspOpt[O[k]])),18)]??'pack';
      yield* this.speak(name,how==='renew'?SAY.inspNew:SAY.insp2);
    }
    this.debt=undefined;this.settle(R.inspector(b,now(c,b),cash,how));c.frame();
    yield* this.off(i,-12,3,1.6);
  }
  private *off(a:Extra,x:number,z:number,pace:number):Script {
    a.look=undefined;a.action=undefined;a.go(this.loc(x,z),pace,1);yield* this.wait(5);this.remove(a);
  }
  /** A man with the same idea. */
  private *rival():Script {
    const {c,b,t}=this,name=t('El colega','The colleague'),i=yield* this.arrive(colleague,-6.5,2.8,[-.2,1.35]);
    this.debt=()=>{this.settle(R.rival(b,'wait',now(c,b)));};
    c.frame(i);yield* this.speak(name,SAY.rival[0]);
    const how=(['share','cheap','wait'] as const)[yield* this.choose(this.words(CHOOSE.rival),CHOOSE.rivalOpt.map(x=>this.words(x)),18)]??'wait';
    yield* this.speak(name,(how==='share'?b.fame>=45?SAY.rivalShare:SAY.rivalNo:how==='cheap'?SAY.rivalWar:SAY.rivalWait)[0]);
    this.debt=undefined;this.settle(R.rival(b,how,now(c,b)));c.frame();
    yield* this.off(i,-13,6,1.6);
  }
  /** The first wet day of a wet week. */
  private *rain():Script {
    const {c,b}=this,cash=purse(c);
    this.debt=()=>{this.settle(R.rain(b,'wait',now(c,b),cash));};
    yield* this.speak(who(c),SAY.rain[0]);
    const keys=(['awning','plastic','wait'] as const).filter(k=>k==='wait'||cash.money>=(k==='awning'?R.AWNING:R.PLASTIC)),O={awning:0,plastic:1,wait:2};
    const how=keys[yield* this.choose(this.words(CHOOSE.rain),keys.map(k=>this.words(CHOOSE.rainOpt[O[k]])),20)]??'wait';
    this.debt=undefined;this.settle(R.rain(b,how,now(c,b),cash));
  }
  /** A hand in the till. Whoever runs has to catch him; whoever leaves in the middle has let him go. */
  private *thief():Script {
    const {c,b,t}=this,side=Math.random()<.5?1:-1,name=t('Apurado','Man in a hurry');
    this.debt=()=>{this.settle(R.thief(b,'leave',now(c,b)));};
    const i=yield* this.arrive(thief,side*6.5,2.2,[side*.75,1.05]);
    void c.ui.audio.play('ui_cash_in_1',.5);i.look=undefined;
    // away from the player, never past them: whoever stands still catches nobody
    const out=(i.x-this.pos.x)*Math.cos(this.at.yaw)-(i.z-this.pos.z)*Math.sin(this.at.yaw)<0?-1:1;i.go(this.loc(out*18,5),2.4,1);
    yield* this.speak(name,SAY.thief[0]);
    const a=yield* this.choose(this.words(CHOOSE.thief),CHOOSE.thiefOpt.map(x=>this.words(x)),6),how=(['run','shout','leave'] as const)[a]??'leave';
    let won=false;
    if(how==='shout')yield* this.speak(who(c),SAY.shout);
    if(how==='run') {
      this.goal=t('Alcanza al ladrón','Catch the thief');i.go(this.loc(out*60,9),3.3,1);
      const left=yield* this.until(()=>{
        this.target={x:i.x,z:i.z,name,kind:'mission',color:'#ff5a3c'};
        won=i.down>0||distance(i,this.pos)<1.6;
        return won||i.arrived||distance(i,this.pos)>45;
      },26);
      void left;this.goal=undefined;this.target=undefined;
      if(won&&i.down<=0){i.stop();i.look=this.pos;yield* this.speak(name,SAY.caught[0]);}
    }
    this.debt=undefined;this.settle(R.thief(b,how,now(c,b),won));
    yield* this.off(i,out*60,9,3.2);
  }
}
