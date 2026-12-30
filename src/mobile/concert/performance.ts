import {Check,clamp,Concert,pads,type Pad} from '../../game/live/rock/show';
import {COUNT,Round,type Part,type Voice} from '../../game/live/pena/score';
import type {Phone} from '../entry';
import type {Graphics} from '../graphics';
import type {MobileWorld} from '../world';
import type {Own} from '../../player/identity';
import type {MobileModels} from '../models';
import {dedication,invitation,title,type VenueId} from './guide';
import {band as artist,piece,tempo} from '../../game/live/rock/real';
import {rank,record,type Instrument} from './records';
import {Desk} from './desk';
import {Music} from './music';
import {Lens} from './lens';
import {Stage} from './stage';
import {Rock} from './rock';
import {Pena} from './pena';

type Host={lead:'maca'|'teo';own?:Own|null;save():void;pause():void;exit():void};
type Phase='invite'|'check'|'ready'|'lights'|'watch'|'listen'|'tip'|'results'|Part;
export class Performance{
  phase:Phase='invite';
  private age=0;
  private disposed=false;
  private paused=true;
  private hold=new Map<string,number>();
  private check?:Check;
  private show?:Concert;
  private round?:Round;
  private watching=false;
  private corrections=0;
  private buffering='';
  private desk:Desk;
  private music:Music;
  private lens:Lens;
  private stage:Stage;
  private rock?:Rock;
  private pena?:Pena;
  constructor(readonly id:VenueId,private ui:Phone,world:MobileWorld,graphics:Graphics,models:MobileModels,private host:Host){
    const rock=id==='el_suche',lead=host.lead;
    const stage=this.stage=new Stage(world,graphics,models,rock,host.own);
    this.music=new Music(rock);
    this.lens=new Lens(graphics.renderer.domElement,stage.reduced);
    try{
      if(rock)this.rock=new Rock(stage,this.lens,lead);
      else this.pena=new Pena(stage,this.lens,id,lead);
      this.desk=new Desk(ui,id,this);
      stage.mount();this.invite();
    }catch(error){
      this.dispose();
      throw error;
    }
  }
  private get t(){return this.ui.say;}
  private get scores(){return this.ui.profile.shows??={};}
  private switch(phase:Phase){
    this.phase=phase;this.age=0;this.release();this.desk.resetTag();this.desk.introduce();
  }
  private invite(){
    const {t,desk}=this;
    this.switch('invite');
    this.check=this.show=this.round=undefined;
    this.watching=false;this.corrections=0;
    if(this.rock){
      this.music.start();this.rock.intro(0);
      desk.card(invitation(this.id,t),
        t('Hoy Doble Hoja estrena un tema de Causa FM en el pasaje El Suche.',
          'Tonight Doble Hoja plays a new Causa FM original in Pasaje El Suche.'),
        [{id:'check',label:t('Sonido y luces','Sound & lights'),hot:true},
          {id:'watch',label:t('Ver sin puntaje','Watch unscored')}],'Causa FM   /   '+artist);
    }else{
      this.music.start('listen');this.pena!.invite();
      desk.card(title(this.id,t),
        t('¿Te animas con un vals? Sigue a Mauro. Toca al cruzar el aro.','Up for a waltz? Follow Mauro. Tap as each note crosses the ring.'),
        [{id:'palmas',label:t('Palmas','Clap'),hot:true},{id:'cajon',label:'Cajón'},
          {id:'tip',label:t('Propina S/ 2','Tip S/ 2'),off:this.ui.profile.money<2},
          {id:'listen',label:t('Escuchar','Listen')}],'Violeta & Mauro');
    }
  }
  private soundcheck(){
    this.switch('check');
    this.watching=false;this.show=undefined;
    this.check=new Check(this.ui.profile.shows?.lights?.sets??0);
    this.music.start('check');this.desk.check(this.check);
  }
  level(db:number){
    const c=this.check;
    if(!c||this.paused)return;
    c.trim[c.index]=clamp(db-c.source[c.index],-18,18);
    c.issue=0;this.desk.levels(c);
  }
  private ready(){
    this.switch('ready');
    this.corrections=this.check?.bad??0;
    this.check=undefined;this.show=undefined;
    this.music.start();this.rock!.ready();
    this.buffering='';this.prepare();
  }
  private prepare(){
    const {music:m,t}=this;
    const status=m.failed&&!m.muted?'error':m.pending?'loading':m.muted?'silent':'ready';
    if(this.buffering===status)return;
    this.buffering=status;
    if(status==='error'){
      this.desk.card(t('No se pudo cargar el tema','Song unavailable'),dedication(t),
        [{id:'retry',label:t('Reintentar','Retry'),hot:true},{id:'silent',label:t('Sin audio','Play muted')}]);
      return;
    }
    const message=this.watching?'':t(' Toca el botón iluminado antes del cambio.',' Tap the lit pad before the cue.');
    this.desk.card(piece,dedication(t)+message,[{
      id:'start',label:m.pending?t('Cargando…','Loading…'):t('¡A tocar!','Start the set'),hot:true,off:m.pending,
    }],m.muted?t('Sin sonido','Muted'):artist+'   /   '+tempo);
  }
  private play(){
    if(this.music.pending)return;
    this.switch(this.watching?'watch':'lights');
    this.show=new Concert(this.watching);
    if(this.watching)this.desk.watch(true);
    else this.desk.show();
    this.rock!.start();this.music.start('master');
  }
  private join(part:Part){
    this.switch(part);
    this.round=new Round(part);
    this.pena!.join(part);this.desk.round(this.round);
    this.music.start(part,-COUNT);
  }
  private results(instrument?:Instrument){
    const {t,desk,show,round}=this;
    this.switch('results');
    this.music.start(this.pena?'listen':undefined,round?.time);
    this.rock?.finish(this.watching);
    const back={id:'exit',label:t('Salir','Leave')};
    if(!instrument){
      desk.card(artist,t('¡Gracias, El Suche!','Thank you, El Suche!'),
        [{id:'again',label:t('Otra vez','Encore')},back],piece);
      return;
    }
    const percent=show?.percent??round!.percent;
    const won=record(this.scores,instrument,percent);
    this.host.save();
    this.pena?.finish(!!won.medal);
    const headline=rank(won.medal,t)+'  ·  '+percent+'%';
    const extra=show?t('Correcciones de nivel','Level corrections')+' '+this.corrections:
      t('Aciertos','Hits')+' '+round!.hit+'/'+round!.notes.length;
    const streak=t('Mejor racha','Best streak')+' ×'+(show?.best??round!.longest);
    const rep=won.rep?t('  ·  +1 de reputación musical','  ·  +1 music reputation'):'';
    const text=show?won.medal===3?t('¡Un aplauso para la consola!','Let’s hear it for the desk!'):
      won.medal?t('¡Qué tal cierre!','What a finish!'):t('Prepara cada luz antes del golpe.','Arm each light before the beat.'):
      instrument==='cajon'?'Cajón':t('Palmas','Claps');
    desk.card(headline,streak+'  ·  '+extra+rep,
      [{id:'again',label:t('Repetir','Replay'),hot:true},
        ...round?[{id:instrument==='cajon'?'palmas':'cajon',label:instrument==='cajon'?t('Palmas','Claps'):'Cajón'}]:[],
        back],(won.best?t('Récord  ·  ','New best  ·  '):'')+text);
  }
  private advanceCheck(dt:number,store=false,solo=false){
    const c=this.check!;
    let axis=0;
    for(const n of this.hold.values())axis+=n;
    const index=c.index;
    c.update(dt,{axis,solo,store});
    this.music.monitor(c);
    if(index!==c.index)this.release();
    if(c.done)this.ready();else this.desk.levels(c);
  }
  private cue(time:number,pad?:Pad){
    const show=this.show!;
    const fired=show.advance(time,pad);
    if(fired)this.rock!.lights.fire(fired);
    this.desk.introduce(show.over?undefined:time);
    if(show.over){this.results(show.watching?undefined:'lights');return;}
    if(show.watching)this.desk.audience(time);
    else this.desk.lights(show);
  }
  private strike(time:number,voice?:Voice){
    const round=this.round!;
    round.advance(time);
    if(round.over){this.results(round.part);return;}
    if(voice){
      const n=round.play(voice);
      this.pena!.hit(round,n?.side??(voice==='edge'?1:-1),voice);
      this.music.strike(voice);
    }
    this.desk.beats(round);
  }
  tap(id:string,key:string){
    if(this.disposed||this.paused)return;
    const {phase,t}=this;
    if(id==='pause'){this.host.pause();return;}
    if(id==='exit'){this.host.exit();return;}
    this.music.touch();
    if(id==='back'){this.invite();return;}
    if(phase==='invite'){
      if(id==='watch'){this.watching=true;this.ready();}
      if(id==='check')this.soundcheck();
      if(id==='palmas'||id==='cajon')this.join(id);
      if(id==='listen'){
        this.switch('listen');this.desk.watch(false);
      }
      if(id==='tip'&&this.ui.profile.money>=2){
        this.switch('tip');this.pena!.tip();
        this.desk.card('',t('Propina de S/ 2','S/ 2 tip'),[{id:'back',label:t('Cancelar','Cancel')}]);
      }
    }else if(phase==='ready'){
      if(id==='retry'){void this.music.load();this.prepare();}
      if(id==='silent'){this.music.withoutSound();this.prepare();}
      if(id==='start')this.play();
    }else if(phase==='check'){
      if(id==='down'||id==='up'){
        const n=id==='down'?-1:1;
        this.hold.set(key,n);this.level(this.check!.level()+n);
      }else if(id==='store'||id==='solo')this.advanceCheck(.0001,id==='store',id==='solo');
    }else if(phase==='lights'&&pads.includes(id as Pad)){
      this.cue(this.music.now,id as Pad);
    }else if((phase==='palmas'&&id==='clap')||(phase==='cajon'&&(id==='edge'||id==='bass'))){
      this.strike(this.music.now,id as Voice);
    }else if(phase==='results'){
      if(id==='palmas'||id==='cajon')this.join(id);
      if(id==='again'){
        if(this.rock){if(this.watching)this.ready();else this.soundcheck();}
        else if(this.round)this.join(this.round.part);else this.invite();
      }
    }
  }
  key(code:string,repeat:boolean){
    const primary=code==='Enter'||code==='KeyE';
    const id=code==='Escape'?'pause':this.phase==='check'?
      code==='ArrowRight'||code==='KeyD'?'up':code==='ArrowLeft'||code==='KeyA'?'down':
        primary?'store':code==='Space'?'solo':null:
      this.phase==='lights'?primary?'spot':code==='Space'?'crowd':code.startsWith('Shift')?'jets':null:
      this.phase==='cajon'?code==='Space'?'bass':primary?'edge':null:
      this.phase==='palmas'?code==='Space'||primary?'clap':null:
      primary?this.desk.first:null;
    if(!id)return false;
    if(!repeat)this.tap(id,code);
    return true;
  }
  up(key:string){this.hold.delete(key);}
  release(){this.hold.clear();}
  freeze(){
    this.paused=true;this.release();this.desk.suspend(true);
  }
  menu(resume:()=>void){
    const t=this.t;
    this.ui.options(title(this.id,t),[
      {title:t('Continuar','Resume'),icon:'play',primary:true,action:resume},
      ...this.phase==='invite'?[]:[{
        title:this.rock?t('Volver a la consola','Back to the desk'):t('Volver al dúo','Back to the duo'),
        icon:'flag' as const,action:()=>{this.invite();resume();},
      }],
      {title:t('Salir de la función','Leave the show'),icon:'back',action:this.host.exit},
    ],resume,this.rock?dedication(t):t('Violeta y Mauro · Vals criollo','Violeta and Mauro · Peruvian waltz'));
  }
  resume(){
    this.paused=false;this.desk.suspend(false);this.music.connect(this.ui.audio.concert(true));
  }
  draw(dt:number){
    if(this.paused||this.disposed)return;
    this.age+=dt;
    const {phase}=this,time=this.music.tick(dt);
    if(phase==='invite')this.rock?.intro(this.age);
    if(phase==='ready')this.prepare();
    if(phase==='check')this.advanceCheck(dt);
    if(phase==='watch'||phase==='lights')this.cue(time);
    if(phase==='palmas'||phase==='cajon')this.strike(time);
    if(phase==='listen')this.desk.audience(this.age);
    if(phase==='tip'&&this.pena!.toss(this.age)){
      // No debit on a cancelled throw. The charge is committed exactly
      // once, when the coin lands in the open case.
      this.switch('results');
      if(this.ui.profile.money>=2){
        this.ui.profile.money-=2;this.host.save();
      }
      this.desk.card('Violeta',this.t('¡Gracias, causa! El que viene va por ti.','Thanks, friend! The next one’s for you.'),
        [{id:'back',label:this.t('Tocar','Play')},{id:'exit',label:this.t('Salir','Leave')}],'− S/ 2');
    }
    this.rock?.update(dt,this.show?.time??time,this.check,this.show);
    this.pena?.update(dt,time,this.round);
    this.stage.draw(dt,this.lens.update(dt,this.desk.height));
  }
  dispose(){
    if(this.disposed)return;
    this.disposed=true;this.release();
    this.desk?.dispose();this.music.dispose();
    this.rock?.dispose();this.pena?.dispose();this.stage.dispose();
  }
}
