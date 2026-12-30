import {activeLead,activeOwn,activeSkill} from '../profile';
import type {Phone} from '../entry';
import type {MobileInput,MobileAction,MobileMarker} from '../hud';
import type {Graphics} from '../graphics';
import type {MobileWorld} from '../world';
import type {MobileModels} from '../models';
import type {Driver,Wall,WeaponId} from '../player';
import type {Pose,Site} from '../navigation';
import type {Conversation} from '../stage';
import type {Speech} from '../story';
import {aim,distance,along,type Car,type Streets} from '../streets';
import {entry,result} from './guide';
import {activity} from './activities';
import {Flight} from './flight';
import {Scene,roofWall} from './scene';
import {Pursuit} from './pursuit';
import {storyFor} from './library';
import {chapter,discoveries,episodes,key,outcomes,readStories,section,unlocked,type Checkpoint,type StoryBook} from './records';
import type {Request} from './menu';
import type {Point,Step,Script} from './script';
import { desk } from '../hud/desk';
import './stories.css';

type Host={
  ui:Phone;graphics:Graphics;world:MobileWorld;models:MobileModels;player:Driver;
  talk:Conversation;streets:Streets;controls:HTMLElement;
  safe(x:number,z:number,yaw:number,level?:number):Pose|null;
  place(q:Pose):void;finish():void;
  notify(msg:string,ms?:number):void;
  save():void;freeze():void;resume():void;
  restart(request:Request):void;
  speak(step:Step,lines:Speech[]):void;
};
const openAir:Wall=()=>false;
const point=([x,z]:Point)=>({x,z});
const driving=(s:Step)=>s.kind==='drive'||s.kind==='stop';
const inRange=(a:Site,b:Site,d:number)=>distance(a,b)<=d;

export class Director{
  readonly name='characters';
  private scene:Scene;
  private script!:Script;
  private run!:Checkpoint;
  private book:StoryBook;
  private oldWeapon:WeaponId='fists';
  private cab?:Car;
  private previous?:Step;
  private pursuit?:Pursuit;
  private prepared?:Step;
  private displaying=false;
  private disposed=false;
  private done=false;
  private hit=0;
  private punch=0;
  private counter=0;
  private limit=0;
  private roof?:Pose;
  private lessMotion=matchMedia('(prefers-reduced-motion: reduce)');
  active=false;
  framing=false;
  flight?:Flight;

  constructor(private host:Host){
    this.book=host.ui.profile.stories??=readStories();
    this.scene=new Scene(host.graphics,host.world,host.models);
  }
  private get t(){return this.host.ui.say}
  get weather(){
    const mode=this.script.weather;
    if(mode==='drizzle'&&(!this.host.graphics.detail||this.host.ui.profile.batterySaver||this.lessMotion.matches))return 'haze';
    return mode;
  }
  get safePose(){return this.roof??this.flight?.from}
  get beat(){return this.script.steps[this.run.step]}
  get stage(){return this.run.step}
  get episode(){return this.active?this.run.id:undefined}
  get activeLead(){return this.active?this.run.lead:undefined}
  get wall(){return this.roof?roofWall:this.flight?openAir:undefined}
  get cameraWall(){return this.roof?openAir:undefined}
  get direct(){return !!this.pursuit||!!this.roof}
  get target():MobileMarker|null{
    if(this.done||this.flight)return null;
    const s=this.beat;
    return {x:s.x,z:s.z,name:s.name,kind:s.kind==='board'?'car':'mission'};
  }
  get goal(){
    const {t,beat:s,pursuit:c}=this;
    if(this.done)return entry(this.run.id,t).title;
    if(this.flight)return t('Aros','Rings')+'  '+this.flight.passed+'/3  ·  '+this.flight.elapsed.toFixed(1)+' s';
    if(s.activity==='flight'&&this.near&&!this.host.player.car)return desk.on?t('Presiona E para despegar','Press E to launch'):t('Toca Despegar · Sin correr','Tap Launch · No need to run');
    if(s.activity==='fight')return s.objective+'   '+this.hit+'/3';
    if(s.limit)return Math.max(0,Math.ceil(this.limit))+' s  ·  '+s.objective;
    if(c?.car&&s.shield)return t('Escolta','Escort')+' '+Math.round(c.escort*100)+'% · '+s.name;
    if(s.timed)return this.run.seconds.toFixed(1)+' s  ·  '+s.objective;
    return s.objective;
  }
  get guide(){
    const {t,beat:s,pursuit:c}=this;
    if(this.done)return null;
    if(this.flight){
      if(this.flight.waiting)return t('Preparando el aterrizaje…','Preparing to land…');
      return desk.on?t('Gira y sube con W, A, S y D · Cruza 2 aros','Steer and climb with W, A, S and D · Pass 2 rings'):t('Palanca para girar y subir · Cruza 2 aros','Steer and climb with the stick · Pass 2 rings');
    }
    if(this.host.player.car&&s.kind==='use')return t('Frena y baja para continuar','Stop and get out to continue');
    if(driving(s)&&!this.host.player.car)return t('Sube a un auto para continuar','Get in a car to continue');
    if(s.kind==='board')return desk.on?t('Acércate al auto y presiona F','Walk up to the car and press F'):t('Acércate al auto y toca el botón de vehículo','Walk up to the car and tap Vehicle');
    if(s.kind==='stop'&&this.near)return t('Frena por completo','Come to a complete stop');
    if(c?.far)return t('Te estás quedando atrás. Sigue la señal.','You’re falling behind. Follow the marker.');
    if(c?.car&&s.shield)return t('Sigue al blindado a 7–27 m','Stay 7–27 m behind the truck');
    if(s.activity==='fight'&&this.near)return this.counter>0?desk.on?t('¡Ahora! Presiona E','Now! Press E'):t('¡Ahora! Toca Responder','Now! Tap Counter'):
      t('Bloquea y responde antes de que se cubra','Block and counter before they guard');
    return null;
  }
  private get near(){
    const {beat:s}=this;
    return inRange(this.host.player.pos,s,s.radius??(driving(s)?16:4));
  }
  get prompt(){
    const {beat:s}=this;
    if(this.done||this.flight||s.kind!=='use'||this.host.player.car||!this.near||
       this.pursuit&&!this.pursuit.finished)return null;
    if(s.activity==='fight'&&this.counter>0)return this.t('Responder','Counter');
    return s.use??this.t('Usar','Use');
  }

  async start(request:Request){
    const {book,host}=this,{world,safe,player,ui,graphics}=host;
    const {id,lead}=request;
    const saved=request.resume?book.run:undefined;
    const run:Checkpoint=saved&&saved.id===id&&saved.lead===lead?saved:
      {id,lead,step:0,answers:[],seconds:0,points:0};
    let script:Script;
    try{script=storyFor(this.t,run,book);}
    catch(error){
      // A saved answer can be invalid even after the structural migration.
      // Keep the rest of the save, including prior endings, intact.
      if(run!==saved)throw error;
      Object.assign(run,{step:0,answers:[],seconds:0,points:0});
      script=storyFor(this.t,run,book);
    }
    const s=script.steps[run.step],previous=script.steps[run.step-1];
    // Resume timed legs and pursuits from their start. Other checkpoints
    // put the player just outside the interaction, with a clear view of it.
    const parked=(s.art==='truck'||s.art==='van')?
      script.steps.slice(0,run.step).reverse().find(k=>k.chase&&k.chase.kind!=='runner')?.chase?.path:undefined;
    // A moving objective's authored position is its departure point. Keep the
    // stopped vehicle at its destination and approach it from one car length
    // beyond the braking marker when a checkpoint is resumed.
    const last=parked&&point(parked.at(-1)!);
    const bearing=last&&parked?aim(point(parked.at(-2)!),last):0;
    const landing=s.roof?script.steps[0]:s.chase?point(s.chase.path[0]):
      s.kind==='stop'&&last?along({...last,yaw:bearing,y:0},-23):
      previous&&(driving(s)||s.kind==='foot'||s.limit)?previous:s;
    await world.focus(landing.x,landing.z);
    if(this.disposed)return;
    const level=id==='blindado'||id==='jose_contratos'||id==='maca_ruta'?5:undefined;
    const target=safe(landing.x,landing.z,0,level);
    if(!target)throw Error('Unavailable story terrain');
    const facing=s.chase?point(s.chase.path[1]):s.kind==='board'?script.steps[run.step+1]:s;
    const yaw=distance(target,facing)>1?aim(target,facing):
      id==='maca_azotea'||id==='teo_norte'?0:id==='jose_teatro'?Math.PI/2:1.025;
    let spawn:Pose={...target,yaw};
    for(const turn of [0,.72,-.72,1.57,-1.57,Math.PI]){
      const angle=yaw+turn;
      const pos=along({...spawn,yaw:angle},s.kind==='board'?-4.4:-3.21);
      const option=safe(pos.x,pos.z,angle,target.y);
      if(!option||Math.abs(option.y-target.y)>.86||distance(target,option)<1.6||distance(target,option)>3.8+(s.kind==='board'?1:0))continue;
      if(world.blocked((option.x+target.x)*.5,(option.z+target.z)*.5,.2,target.y))continue;
      spawn=option;break;
    }
    this.resetSet();
    if(!this.active)this.oldWeapon=player.weapon;
    if(last)this.scene.station({...last,yaw:bearing,y:world.height(last.x,last.z,target.y)});
    host.place(spawn);
    player.gear('fists');
    player.setSkill('none');
    if(player.model.root.name!==lead)player.changeLead(host.models.player(lead,null));
    ui.profile.hour=script.hour;
    this.script=script;this.run=run;book.run=run;delete book.paused;
    this.active=true;this.done=this.displaying=false;
    if(s.roof){
      this.roof={...spawn};this.toRoof(s);
    }else if(driving(s)){
      this.park(target,yaw,true);
    }
    this.setup();
    graphics.reset(player.pos.yaw);
    this.frameActor();
    this.scene.update(.016,player.pos,this.beat,this.pursuit);
  }

  private setup(){
    const {beat:s,host}=this;
    host.controls.dataset.story=driving(s)||s.kind==='board'?'cab':s.activity==='fight'?'fight':'walk';
    this.limit=s.limit??0;
    this.hit=this.punch=this.counter=0;this.prepared=undefined;
    this.pursuit=s.chase?new Pursuit(s,host.player.pos):undefined;
    if(s.roof)s.elevation=this.scene.deck();
    if(s.kind==='board'&&this.cab&&host.streets.cars.includes(this.cab)&&distance(this.cab,s)<25){
      s.x=this.cab.x;s.z=this.cab.z;
    }
    this.prepare();
  }
  private frameActor(){
    const {host,beat:s}=this;
    this.framing=!!s.cast?.length&&!this.pursuit&&!host.player.car&&this.near;
    if(this.framing)host.graphics.conversation(host.player.pos,s,host.world);
  }
  private prepare(){
    const {host,beat:s}=this,{world,player}=host;
    if(s===this.prepared||!world.ready(s.x,s.z))return;
    if(s.kind==='board'){
      if(!this.cab||!host.streets.cars.includes(this.cab)||distance(this.cab,s)>25){
        const next=this.script.steps[this.stage+1];
        this.park(s,s.parkingYaw??aim(s,next));
      }
      if(this.cab){
        s.x=this.cab.x;s.z=this.cab.z;
      }
    }else if(!s.chase&&!s.roof&&!driving(s)){
      const q=world.nearestOpen(s.x,s.z,.42,player.pos.y);
      if(inRange(q,s,12)){s.x=q.x;s.z=q.z;}
    }
    this.prepared=s;
  }
  private park(at:Site,yaw:number,enter=false){
    const {player,world,streets}=this.host;
    const lane:Pose={x:at.x,z:at.z,yaw,y:world.height(at.x,at.z,player.pos.y)};
    const close=distance(player.pos,lane)<22;
    const space=streets.findCarSpace(close?player.pos:lane,lane,undefined,enter||!close?0:2.6);
    if(!space)return;
    if(this.cab&&this.cab!==player.car)this.cab.pinned=false;
    this.cab=streets.addCar(space,0,true);
    if(enter)player.enter(this.cab);
  }
  private toRoof(s:Step){
    const {player,graphics}=this.host;
    const q={x:s.x,z:s.z+1.95,y:this.scene.deck()+.014,yaw:Math.PI};
    player.reset(q);graphics.reset(q.yaw);
  }
  private land(q:Pose){
    this.host.player.reset(q);this.host.graphics.reset(q.yaw);
    this.roof=undefined;this.scene.ground();
    this.flight?.dispose();this.flight=undefined;
  }

  action(a:MobileAction){
    if(a==='pause'||a==='mission'||a==='map')return false;
    if(this.flight||this.done)return true;
    if(a==='vehicle'&&this.beat.kind==='board'&&this.cab&&!inRange(this.host.player.pos,this.cab,9)){
      this.host.notify(this.t('Ve al auto marcado','Go to the marked car'));return true;
    }
    if(a==='attack'||a==='weapon'){
      if(a==='attack'&&this.beat.activity==='fight')this.interact();
      return true;
    }
    if(a==='vehicle'&&(this.roof||this.beat.kind==='use'&&!this.host.player.car))return true;
    return false;
  }
  interact(){
    const {host,beat:s}=this;
    if(!this.prompt||host.talk.speaking)return false;
    if(s.activity==='fight'){
      if(this.counter<=0){
        this.counter=1.72;this.punch=.53;
        void host.ui.audio.play('punch_whoosh_1',.53);
      }else if(host.player.spar(aim(host.player.pos,s))){
        this.counter=0;
        void host.ui.audio.play('punch_2',.8);
        if(++this.hit>=3)this.advance();
      }
    }else if(s.activity==='flight'){
      this.flight=new Flight(host.graphics,host.player,host.world,s.rendezvous!);
      host.controls.dataset.story='air';
      host.talk.enqueue(s.air!.launch);
    }else if(s.activity==='climb'){
      this.roof={...host.player.pos};
      this.toRoof(this.script.steps[this.stage+1]);this.advance();this.frameActor();
    }else if(s.activity==='downstairs'){
      this.land(this.roof!);this.advance();
    }else if(s.decision||s.evidence||s.activity){
      host.freeze();
      activity(host.ui,s,answer=>{
        if(!this.active||this.beat!==s||this.done)return;
        host.resume();this.advance(answer);
      },host.resume);
    }else this.advance();
    return true;
  }
  fly(dt:number,input:MobileInput){
    const {flight,host,beat:s}=this;
    if(!flight)return false;
    const time=flight.elapsed,passed=flight.passed;
    const arrived=flight.update(dt,input);
    if(time<6&&flight.elapsed>=6)host.talk.enqueue(s.air!.expired);
    if(passed<flight.passed)void host.ui.audio.play('ui_checkpoint',.65);
    if(arrived){
      const dest=host.safe(...flight.arrival,-.8);
      if(!dest||flight.passed<2){
        this.land(dest??flight.from);this.retry(desk.on?this.t('Cruza al menos dos aros con W, A, S y D.','Use W, A, S and D to fly through at least two rings.'):this.t('Cruza al menos dos aros con la palanca izquierda.','Use the stick to fly through at least two rings.'));
      }else{
        this.run.points=flight.passed;this.run.seconds=flight.elapsed;
        this.land(dest);this.advance();
      }
    }
    return true;
  }
  update(dt:number){
    const {host,beat:s,pursuit:c}=this,{player,talk}=host;
    if(!talk.speaking)this.previous=undefined;
    this.scene.update(dt,player.pos,this.flight?undefined:this.previous??s,c,this.punch);
    if(this.done){
      if(!talk.speaking&&!this.displaying)this.completed();
      return;
    }
    if(this.flight)return;
    this.prepare();
    if(player.speed>.1||player.car||!this.near)this.framing=false;
    this.counter-=dt;this.punch-=dt;
    if(this.previous&&talk.speaking||s.kind==='foot'&&talk.speaking)return;
    if(s.limit&&!talk.speaking&&((this.limit-=dt)<=0)){
      this.retry(this.t('Se acabó el tiempo. Vuelve a intentarlo.','Time ran out. Try again.'));return;
    }
    if(s.timed)this.run.seconds+=dt;
    if(c){
      c.update(dt,player.pos,!!player.car,lines=>talk.enqueue(lines));
      if(!c.finished)return;
      if(c.car&&player.car&&inRange(player.pos,s,22)){
        if(s.shield)this.run.points=Math.round(c.escort*100);
        this.advance();
      }
    }else if(s.kind==='board'){
      if(player.car)this.advance();
    }else if(s.kind!=='use'&&this.near&&(driving(s)?player.car&&(s.kind!=='stop'||Math.abs(player.speed)<1.2):!player.car))this.advance();
  }
  private advance(answer?:string){
    const {host,run,book}=this;
    if(answer){
      const cost=this.beat.decision?.options.find(o=>o.id===answer)?.cost??0;
      if(cost>host.ui.profile.money)return;
      run.answers.push(answer);
      const before=this.beat;
      this.script=storyFor(this.t,run,book,true);
      Object.assign(this.beat,{x:before.x,z:before.z,elevation:before.elevation});
      if(cost)host.ui.profile.money-=cost;
    }
    const {beat:s,script}=this;
    this.framing=false;
    this.previous=undefined;
    if(s.lines?.length){
      if(s.cast?.length&&!host.player.car)this.previous=s;
      host.speak(s,s.lines);
    }else void host.ui.audio.play('ui_checkpoint',.42);
    if(this.stage===script.steps.length-1){
      const outcome=script.ending!;
      const old=chapter(book,run.id,run.lead);
      const best=run.seconds>0?Math.min(run.seconds,old?.best??Infinity):old?.best;
      book.history[key(run.id,run.lead)]={current:outcome,seen:[...new Set([...(old?.seen??[]),outcome])],best};
      this.done=true;
      host.ui.profile.money+=script.reward;
      delete book.run;delete book.paused;
      if(script.reward)void host.ui.audio.play('ui_cash_in_1',.74);
    }else{
      run.step++;
      this.setup();
    }
    host.save();
  }

  private completed(){
    const {host,t,book,run,script}=this;
    this.displaying=true;
    const {id,lead}=run,part=section(id),list=episodes.filter(k=>section(k)===part);
    const next=list[list.indexOf(id)+1],record=chapter(book,id,lead)!;
    const lines=[entry(id,t).title,t('Finales','Endings')+'   '+discoveries(book,id).length+' / '+outcomes[id].length];
    if(run.seconds>0)lines.push(run.seconds.toFixed(1)+' s');
    if(id==='teo_termica')lines.push(t('Aros','Rings')+' '+run.points+'/3');
    if(id==='blindado')lines.push(t('Escolta','Escort')+' '+run.points+'%');
    if(script.reward)lines.push('+ S/ '+script.reward);
    if(script.cost)lines.push('− S/ '+script.cost);
    this.leave(false);
    host.freeze();
    host.ui.options(result(id,record.current,t),[
      ...next&&unlocked(book,next,lead)?[{
        title:t('Siguiente','Next')+' · '+entry(next,t).title,icon:'play' as const,primary:true,
        action:()=>host.restart({id:next,lead})
      }]:[],
      {title:t('Personajes','Characters'),icon:'online',action:()=>host.ui.characters(host.resume,part,lead)},
      {title:t('Volver a la ciudad','Return to the city'),icon:'world',action:host.resume}
    ],host.resume,lines.join('   ·   '));
  }
  private checkpoint(){
    const {id,lead}=this.run;
    this.host.restart({id,lead,resume:true});
  }
  retry(message=''){
    const {host,t}=this;
    host.freeze();
    host.ui.options(entry(this.run.id,t).title,[
      {title:t('Reintentar','Retry'),icon:'play',primary:true,action:()=>this.checkpoint()},
      {title:t('Pausar historia','Put story on hold'),icon:'back',action:()=>{this.leave(true);host.resume();}}
    ],undefined,message||t('Vuelve al último punto de control.','Return to the last checkpoint.'));
  }
  menu(){
    const {host,t,run,goal}=this;
    if(this.done){this.completed();return;}
    host.ui.options(entry(run.id,t).title,[
      {title:t('Continuar','Continue'),icon:'play',primary:true,action:host.resume},
      {title:t('Reintentar este paso','Retry this objective'),icon:'flag',action:()=>this.checkpoint()},
      {title:t('Personajes','Characters'),icon:'online',action:()=>host.ui.characters(()=>this.menu(),section(run.id),run.lead)},
      {title:t('Pausar historia','Put story on hold'),icon:'back',detail:t('Conserva tu punto de control.','Keep your checkpoint.'),
        action:()=>{this.leave(true);host.resume();}}
    ],host.resume,goal);
  }
  private leave(pause:boolean){
    const {host}=this,{player,ui,models}=host;
    if(pause&&this.book.run)this.book.paused=true;
    if(this.safePose)this.land(this.safePose);
    this.resetSet();
    host.talk.clear();
    if(player.health<=0)player.health=1;
    const own=activeOwn(ui.profile), lead=activeLead(ui.profile);
    const want=own?own.body:lead;
    if(player.model.root.name!==want)player.changeLead(models.player(lead,own));
    player.setSkill(activeSkill(ui.profile));
    player.gear(this.oldWeapon);
    this.active=false;
    host.finish();host.save();
  }
  private resetSet(){
    delete this.host.controls.dataset.story;
    this.previous=undefined;this.pursuit=undefined;this.roof=undefined;
    if(this.cab&&this.cab!==this.host.player.car)this.cab.pinned=false;
    this.cab=undefined;
    this.scene.dispose();this.flight?.dispose();this.flight=undefined;
  }
  dispose(){
    this.disposed=true;this.active=false;
    this.resetSet();
  }
}
