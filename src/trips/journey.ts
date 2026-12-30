import * as T from 'three';
import { Graphics, delta } from '../mobile/graphics';
import { Streets, type Car } from '../mobile/streets';
import { Driver, weaponLabel } from '../mobile/player';
import { Interior } from '../mobile/interior';
import { Sound } from '../mobile/audio';
import { readProfile, weatherModes, weatherLabel, type Weather } from '../mobile/profile';
import { type Pose } from '../mobile/navigation';
import { type MobileInput } from '../mobile/hud/types';
import { stories } from './story';
import { TripWorld } from './world';
import { TripHUD, type Action } from './hud';
import { Traffic, Boarding } from './traffic';
import { Fleet } from './moto';
import { Guide, Navigator, poseAt } from './guide';
import { button, icon, make, labelTime } from './entry';
import { groundY as Y, tripURL, backURL, clock, type Ride, type Track } from './data';
import { readBest, saveBest, readChallenge, challengeUrl, positionAt, point, finish, type Run } from './share';
import { Challenger } from './challenger';
import { openDuel, type Duel } from './duel';
import { Future } from './future';
import { directory, search, type Destination } from './search';
import { Atlas } from './atlas';
import type { Episode } from './canal/receiver';
import type { Act } from './canal/case';
import type { Ultra } from './ultra';
import './drive.css';

const idle:MobileInput={x:0,y:0,gas:0,brake:0,lookX:0,lookY:0,handbrake:false};
type Menu='intro'|'pause'|'map'|'result'|'traffic'|'none'|'lost'|'canal';
export class Journey {
  g:Graphics;
  /** the level for a computer with a strong card, a module of its own */
  ultra?:Ultra;
  private wantUltra=false;
  private choseUltra=false;
  private loading=false;
  /** Ultra has been fetched and waits for a calm moment */
  private ready?:{go():Ultra;drop():void};
  fleet=new Fleet();
  world:TripWorld;
  streets:Streets;
  driver:Driver;
  hud:TripHUD;
  audio=new Sound();
  profile=readProfile();
  track:Track;
  guide:Guide;
  navigation:Navigator;
  private atlas?:Atlas;
  traffic:Traffic;
  boarding:Boarding;
  futureView?:Future;
  room?:Interior;
  outside?:Pose;
  private wall=(x:number,z:number,r:number)=>!!this.room?.blocked(x,z,r);
  stage=1;
  elapsed=0;
  time=0;
  best?:Run|null;
  rival:Run|null;
  menu:Menu='intro';
  private overlay=make('div','tr-shade');
  private boardingNow=false;
  private duel?:Duel;
  private peer?:Challenger;
  private speech=0;
  private toSpeak:number[]=[];
  private started=false;
  private refTime=0;
  private anim=0;
  private last=0;
  private tickMap=0;
  private tickRoad=0;
  private coast=false;
  private driven=0;
  private penalties=0;
  private fuel=100;
  private cargo=100;
  private wanted=0;
  private shake=0;
  private bumpAt=-1;
  private notified=-3;
  private splits:number[]=[];
  private samples:number[][]=[];
  private record=true;
  private revive=0;
  private hero?:Car;
  private finishTimer=0;
  private panel=make('section');
  private receiver?:()=>void;
  private incoming?:Act;
  private listeners=new AbortController();
  private get tr(){return (es:string,en:string)=>this.es?es:en;}
  get color(){return this.future?'#69f8e2':this.ride.color;}
  get race(){return this.ride.id==='costa';}
  get bus(){return this.ride.vehicle===7;}
  get delivery(){return ['olivos','barranco','carabayllo'].includes(this.ride.id);}
  get night(){return this.profile.hour>=18.45||this.profile.hour<=5.65;}
  constructor(public root:HTMLElement,public ride:Ride,public es:boolean,public phone:boolean,public future:boolean,private canal?:Episode){
    this.profile.hour=future?23:ride.hour;
    this.profile.quality=phone?this.profile.quality:2;
    this.coast=['punta','sur','costa'].includes(ride.id);
    try{
      const weather=localStorage.getItem('garua.trips.weather') as Weather;
      if(weatherModes.includes(weather))this.profile.weather=weather;
      const quality=localStorage.getItem('garua.trips.quality');
      this.wantUltra=!phone&&(quality??'4')==='4';this.choseUltra=quality==='4';
      if(quality&&/^[0-3]$/.test(quality)){
        this.profile.batterySaver=quality==='3';
        this.profile.quality=quality==='3'?0:+quality as 0|1|2;
      }
    }catch{}
    try{const v=localStorage.getItem('garua.trips.sound');if(v==='1'||v==='0')this.profile.sound=v==='1';}catch{}
    if(canal){
      // Story results and competitive ghost times have separate clocks.
      this.record=false;
    } else {
      this.best=readBest(ride.id,future);
      this.rival=readChallenge()??this.best;
    }
    root.style.setProperty('--route',this.color);
  }
  async load(){
    const canvas=document.getElementById('gpu') as HTMLCanvasElement;
    this.g=new Graphics(canvas,this.profile);
    const [world]=await Promise.all([TripWorld.load(this.g.root,this.ride,this.profile.quality,this.future),this.fleet.load()]);
    this.world=world;
    this.track=this.world.data.routes[this.ride.id];
    this.streets=new Streets(this.g.root,world,this.fleet);
    this.traffic=new Traffic(world,this.streets);
    this.boarding=new Boarding(world,this.g.root,this.fleet);
    this.driver=new Driver(this.fleet.person(0),world,this.streets,this.audio,this.harm,()=>{this.wanted=18;});
    this.g.scene.add(this.driver.model.root);
    this.guide=new Guide(this.g.root,this.track,this.color,this.rival);
    this.navigation=new Navigator(world.data,this.ride.id);
    if(this.future)this.futureView=new Future(this.g,world,this.fleet);
    this.hud=new TripHUD(this.root,this.es,this.ride,key=>this.action(key),this.phone);
    this.hud.sound(this.profile.sound);
    this.audio.radio.hour=this.profile.hour;
    this.audio.radio.onLine=line=>{
      if(this.menu==='none'&&this.speech<=0&&!this.toSpeak.length)this.hud.speak(line.who,this.es?line.es:line.en,line.seconds);
    };
    this.root.append(this.overlay);
    this.toRoad(0);
    this.listen(canvas);
    this.show('intro');(globalThis as any).cuenta?.(-2);
    this.render(1/60);
    void this.level(); // the trip starts on High at once, Ultra follows when its files are here
    this.last=performance.now();
    this.anim=requestAnimationFrame(this.loop);
  }
  /** Ultra was too much for this card: High from now on, on the next trip too. */
  private plain(){
    this.wantUltra=false;
    try{localStorage.setItem('garua.trips.quality','2');}catch{}
  }
  /** Bring the renderer to the chosen level. Whatever goes wrong on Ultra, High remains. */
  private async level(){
    if(!this.wantUltra){
      this.ready?.drop();this.ready=undefined;
      this.ultra?.dispose();this.ultra=undefined;return;
    }
    if(this.ultra||this.ready||this.loading)return;
    this.loading=true;
    try{
      const {Ultra}=await import('./ultra');
      const next=await Ultra.load(this,this.choseUltra,()=>{
        this.plain();void this.level();
        this.hud.tell(this.tr('Gráficos: Alta','Graphics: High'));
      });
      if(this.wantUltra&&!this.listeners.signal.aborted)this.ready=next;else next.drop();
    }catch(e){this.wantUltra=false;console.warn('[trips] Ultra is not available here',e);}
    this.loading=false;
  }
  /** The change stops the picture for a moment: only behind a menu or in a standing car, never in a race with a friend. */
  private change(){
    const next=this.ready;
    if(!next||this.duel?.active||this.menu==='none'&&Math.abs(this.driver.car?.speed??0)>.6)return;
    this.ready=undefined;
    try{this.ultra=next.go();}
    catch(e){this.wantUltra=false;console.warn('[trips] Ultra is not available here',e);}
    if(this.menu==='none')this.hud.tell(this.tr('Gráficos: Ultra','Graphics: Ultra'));
    else this.render(.001);
    this.last=performance.now();
  }
  private listen(canvas:HTMLCanvasElement){
    const signal=this.listeners.signal;
    const resize=()=>{
      this.hud.reset();this.g.requestResize(true);
      this.atlas?.update();
    };
    window.addEventListener('resize',resize,{signal});
    window.visualViewport?.addEventListener('resize',resize,{signal});
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden&&this.menu==='none')this.show('pause');
      this.last=performance.now();
    },{signal});
    window.addEventListener('keydown',e=>{
      if(!this.duel&&this.menu==='intro'&&['Enter','Space','KeyW','ArrowUp'].includes(e.code)&&!e.repeat){
        e.preventDefault();this.start();
      }
    },{signal});
    window.addEventListener('pageshow',e=>{if(e.persisted)this.g.requestResize(true);},{signal});
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();if(this.ultra)this.plain();this.show('lost');},{signal});
    canvas.addEventListener('webglcontextrestored',()=>{this.g.requestResize(true);this.show('pause');},{signal});
    window.addEventListener('online',()=>this.audio.online(),{signal});
    window.addEventListener('pagehide',e=>{if(!e.persisted)this.dispose();},{signal});
  }
  private harm=(value:number)=>{
    if(this.driver.damage(value)&&this.stage<=3) {
      this.cargo=Math.max(0,this.cargo-value*75);this.shake=Math.max(this.shake,.27);
      if(this.race){this.penalties+=2;this.elapsed+=2;this.hud.tell(this.tr('Golpe   +2 s','Crash   +2 s'));}
    }
  };
  private versus(){
    if(this.duel||this.menu!=='intro')return;
    // Prime Web Audio on the button gesture before the asynchronous countdown.
    if(this.profile.sound){this.audio.set(true,false);this.audio.set(true,true);}
    this.duel=openDuel({
      root:this.root,ride:this.ride,es:this.es,future:this.future,
      onStart:()=>{
        if(!this.duel?.active)return;
        this.rival=null;this.guide.hideGhost();
        this.peer=new Challenger(this.g.root,this.hud.layer,this.fleet,this.ride.vehicle,this.es,this.duel);
        this.start();this.hud.tell(this.tr('¡Ya!','Go!'),1.5);
      },
      onFrame:f=>this.peer?.receive(f),
      onClose:reason=>{
        this.duel=undefined;
        this.peer?.dispose();this.peer=undefined;
        if(this.menu==='intro')this.show('intro');
        else if(reason==='lost'||reason==='left'){
          this.hud.tell(this.stage>3?this.tr('Tu rival salió','Friend left'):this.tr('Tu rival salió · Sigue en solitario','Friend disconnected · You can finish solo'));
          if(this.menu==='pause'||this.menu==='traffic')this.show(this.menu);
        }
      }
    });
  }
  private start(){
    if(!this.started){
      this.started=true;(globalThis as any).cuenta?.(-4);
      if(this.canal)this.incoming=0;
      else this.toSpeak=[0];
      this.samples=[point(this.driver.pos)];
    }
    this.show(this.incoming===undefined?'none':'canal');
  }
  private receive(){
    const act=this.incoming,ep=this.canal;
    if(!ep||act===undefined)throw Error('No call in progress');
    this.receiver=ep.call(this.overlay,act,ep.story,this.tr,this.audio,this.profile.sound,value=>{
      this.profile.sound=value;this.hud.sound(value);
      try{localStorage.setItem('garua.trips.sound',value?'1':'0');}catch{}
    },()=>{
      this.incoming=undefined;
      this.wanted=ep.story.heat;
      this.show(act===3?'result':'none');
      if(act!==3)this.hud.tell(this.tr('Ve a ','Drive to ')+this.ride.stops[act+1]);
    },tripURL('routes',this.es));
  }
  private speak(){
    const idx=this.toSpeak.shift();
    if(idx===undefined)return;
    const line=stories[this.ride.id]?.[idx];
    if(!line)return;
    this.speech=(line.seconds??4.2)+.16;
    this.hud.speak(line.who,this.es?line.es:line.en,this.speech);
    if(line.file)void this.audio.voice(line.file);
  }
  private show(menu:Menu) {
    const t=this.tr;
    this.receiver?.();this.receiver=undefined;
    this.atlas=undefined;
    this.menu=menu;
    this.hud.freeze(menu!=='none');
    const paused=menu!=='none';
    this.audio.set(this.profile.sound,paused&&menu!=='canal');
    this.last=performance.now();
    this.overlay.hidden=!paused;
    if(!paused){this.overlay.replaceChildren();return;}
    this.overlay.dataset.screen=menu;
    if(menu==='canal'){this.receive();return;}
    const panel=this.panel=make('section','tr-panel');
    this.overlay.replaceChildren(panel);
    panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');
    const tag=make('span','tr-kicker',this.ride.name+'   /   '+(this.future?'2077   /   ':'')+labelTime(this.profile.hour));
    const hdr=make('h2','',this.es?this.ride.title:this.ride.en);
    const actions=make('div','tr-choices');
    const add=(label:string,fn:()=>void,primary=false,name='arrow')=>{
      const b=button(primary?'tr-primary':'tr-option',label,fn);b.append(icon(name));actions.append(b);return b;
    };
    const back=()=>location.assign(tripURL('routes',this.es));
    const restart=()=>location.reload();
    const resume=()=>this.start();
    panel.append(tag,hdr);
    if(menu==='intro'){
      panel.append(make('p','tr-brief',this.es?this.ride.intro:this.ride.introEN));
      const line=make('div','tr-stops');
      for(const n of this.ride.stops)line.append(make('span','',n));
      panel.append(line);
      if(this.rival)panel.append(make('div','tr-versus',(location.hash.startsWith('#run=')?t('Desafío de un amigo','Friend challenge'):t('Mejor tiempo','Personal best'))+'   '+clock(this.rival.time)));
      const say=this.phone?t('Desliza para mirar. Usa la palanca izquierda y los pedales.','Drag to look. Use the left stick and the pedals.'):t('WASD conduce · S frena y retrocede · F baja · M mapa · R vuelve a la ruta','WASD drive · S brake and reverse · F exit · M map · R recover');
      panel.append(make('p','tr-tip',say));
      const play=add(t('¡Vamos!','Drive'),resume,true,'go');play.dataset.drive='start';
      add(t('Otras rutas','More trips'),back,false,'map');
      if(this.ride.id==='callao'&&!this.future) {
        const normal=tripURL('callao',this.es);
        const alt=add(this.canal?t('Volver a La fuga del limón','Play The Lime Job'):t('Historia nocturna · Canal 16','Night story · Channel 16'),
          ()=>location.assign(normal+(this.canal?'':'&canal=16')),false,'sound');
        alt.dataset.drive='canal';
        if(this.canal){
          const n=this.canal.results();
          panel.append(make('div','tr-versus',n+'/4  '+t('desenlaces encontrados','endings found')));
        }
      }
      if(!this.canal&&typeof RTCPeerConnection!=='undefined'){
        const versus=add(t('Duelo entre amigos','Race a friend'),()=>this.versus(),false,'duel');
        versus.dataset.drive='duel';
      }
    } else if(menu==='lost'){
      hdr.textContent=t('Se perdió la imagen','Graphics interrupted');
      panel.append(make('p','tr-brief',t('Puedes recargar esta ruta sin tocar tu partida.','Reload this route without affecting your campaign.')));
      add(t('Recargar','Reload'),restart,true,'replay');add(t('Volver','Back'),back);
    } else if(menu==='pause'){
      if(this.duel?.active){
        panel.append(make('p','tr-versus',this.duel.peer+'   ·   '+t('En línea. El reloj sigue corriendo.','Live. The race clock keeps running.')));
        add(t('Salir del duelo','Leave race'),()=>{this.duel?.close();this.show('pause');},false,'exit');
      }
      add(t('Seguir','Continue'),resume,true,'go');
      add(t('Mapa y viaje rápido','Map & fast travel'),()=>this.show('map'),false,'map');
      add(t('Gráficos y tráfico','Graphics & traffic'),()=>this.show('traffic'),false,'wheel');
      add(t('Causa FM · Siguiente','Causa FM · Skip'),()=>{resume();this.action('radio');},false,'sound');
      add(t('Recuperar vehículo','Recover vehicle'),()=>{this.recover();resume();},false,'pin');
      add(t('Reiniciar ruta','Restart trip'),restart,false,'replay');
      add(t('Rutas del Perú','Peru road trips'),back,false,'map');
      add(t('Volver a Miraflores','Back to Miraflores'),()=>location.assign(backURL()),false,'exit');
      panel.append(make('p','tr-tip',this.phone?t('Desliza para mirar. Toca la cámara para cambiar de vista.','Drag to look. Tap the camera for another view.'):
        t('WASD conducir · F subir o bajar · Espacio freno de mano o salto · E usar · C cámara · V curar · Q arma · X atacar · H bocina · B radio · R recuperar','WASD drive · F enter or exit · Space handbrake or jump · E use · C view · V heal · Q weapon · X attack · H horn · B radio · R recover')));
    } else if(menu==='map') {
      hdr.textContent=this.ride.name;
      const tip=make('p','tr-tip',t('Toca una vía para viajar. El viaje rápido cambia a modo libre y no guarda un tiempo.','Tap a road to travel. Fast travel switches to free roam and ends the timed run.'));
      if(this.duel?.active)tip.textContent=t('Sal del duelo para usar el viaje rápido.','Leave the race to use fast travel.');
      let selected:Destination|undefined;
      const travel=(x:number,z:number,label?:string)=>{
        if(this.menu!=='map'||this.duel?.active)return false;
        const road=this.world.arrival(x,z,label?175:100);
        if(!road) {
          tip.textContent=t('No hay una vía despejada aquí. Elige otra calle.','No clear road here. Pick another street.');return false;
        }
        this.stage=4;this.guide.stage(4);this.record=false;
        this.toRoad(0,road);
        this.hud.stopSpeech();this.toSpeak=[];this.audio.stopVoice();this.finishTimer=0;
        resume();
        this.hud.tell(label||road.name||t('Modo libre','Free roam'));
        return true;
      };
      const at=this.outside??this.driver.pos;
      const draw=(canvas:HTMLCanvasElement)=>{
        if(this.atlas)this.navigation.draw(canvas,at,this.stage,this.color,this.atlas,this.peer?.frame,selected);
      };
      const map=this.atlas=new Atlas(this.world.data,this.track,this.ride.stops,this.es,at,draw,travel);
      if(!this.duel?.active){
        const all=directory(this.world.data,this.track,this.ride.stops,this.outside??this.driver.pos);
        panel.append(search(all,this.es,travel,d=>{selected=d;map.focus(d);}));
      }
      panel.append(tip,map.element);map.update();
      add(t('Seguir','Continue'),resume,true,'go');
      add(t('Otras rutas','More trips'),back,false,'map');
    } else if(menu==='traffic'){
      hdr.textContent=t('Gráficos y tráfico','Graphics & traffic');
      const now=this.traffic.stats;
      panel.append(make('p','tr-brief',t('En esta zona ahora','Nearby right now')+' · '+now.cars+' '+t('vehículos','vehicles')+' · '+now.walkers+' '+t('peatones','walkers')+' · '+now.pace.toFixed(1)+' km/h'));
      const local=make('div','tr-adjust');
      const row=(label:string,names:string[],value:number)=>{
        const box=make('label','',label),el=make('select');
        names.forEach((s,i)=>el.append(new Option(s,String(i),false,i===value)));
        box.append(el);local.append(box);return el;
      };
      const levels=[t('Pocos','Light'),t('Normal','Normal'),t('Muchos','Heavy')];
      const cars=row(t('Vehículos','Vehicles'),levels,this.traffic.volume);
      const feet=row(t('Peatones','Pedestrians'),levels,this.traffic.footfall);
      const rush=row(t('Tránsito','Flow'),[t('Fluido','Free'),t('Hora punta','Rush hour')],+this.traffic.peak);
      const quality=row(t('Gráficos','Graphics'),[t('Rendimiento','Performance'),t('Automático','Automatic'),t('Alta','High'),t('Ahorro de batería','Battery saver'),...this.phone?[]:['Ultra']],this.wantUltra?4:this.profile.quality===0&&this.profile.batterySaver?3:this.profile.quality);
      const weather=row(t('Clima','Weather'),weatherModes.map(w=>weatherLabel(w,this.es)),weatherModes.indexOf(this.profile.weather??'auto'));
      if(this.duel?.active)cars.disabled=feet.disabled=rush.disabled=true;
      panel.append(local,make('p','tr-tip',this.duel?.active?t('Ambos compiten con el mismo tráfico.','Traffic settings are locked during a race.'):t('Cambiar el tráfico activa la práctica. Esta simulación es para jugar.','Changing traffic starts practice mode. These are simulated game conditions.')));
      add(t('Aplicar','Apply'),()=>{
        this.profile.batterySaver=quality.value==='3';
        this.choseUltra=this.wantUltra=quality.value==='4';void this.level();
        this.profile.quality=this.profile.batterySaver?0:Math.min(2,+quality.value) as 0|1|2;
        this.profile.weather=weatherModes[+weather.value];
        try{
          localStorage.setItem('garua.trips.quality',quality.value);
          localStorage.setItem('garua.trips.weather',this.profile.weather);
        }catch{}
        this.g.requestResize(true);
        if(this.traffic.volume!==+cars.value||this.traffic.footfall!==+feet.value||this.traffic.peak!==!!+rush.value) {
          this.record=false;
          this.traffic.change(+cars.value,+feet.value,!!+rush.value,this.outside??this.driver.pos,this.driver.car,this.g.detail===0);
          this.hud.tell(t('Práctica','Practice'));
        }
        if(this.wantUltra&&!this.ultra)this.hud.tell(t('Cargando gráficos Ultra…','Loading Ultra graphics…'),4);
        resume();
      },true,'check');
      add(t('Volver','Back'),()=>this.show('pause'),false,'back');
    } else if(menu==='result'){
      if(this.canal){
        const {story,results}=this.canal;
        hdr.textContent=story.name(t);
        const n=results(story.ending);
        panel.append(make('p','tr-brief',story.report(t)),make('div','tr-versus',n+'/4  '+t('desenlaces encontrados','endings found')+'   ·   '+clock(this.elapsed)));
        add(t('Probar otra decisión','Try a different choice'),restart,true,'replay');
        add(t('Seguir explorando','Keep exploring'),resume,false,'go');
        add(t('La fuga del limón','The Lime Job'),()=>location.assign(tripURL('callao',this.es)),false,'arrow');
        add(t('Otras rutas','More trips'),back,false,'map');
        panel.append(actions);return;
      }
      const complete=this.record&&this.elapsed<86400;
      hdr.textContent=t('Ruta completa','Route complete');
      const result=finish(this.elapsed,this.splits,this.samples);
      const pb=this.best;
      let label=t('Práctica','Practice');
      if(complete) {
        label=pb&&pb.time<=this.elapsed?t('Récord ','Best ')+clock(pb.time):t('Nuevo récord','New best');
        if(!pb||pb.time>this.elapsed){
          if(saveBest(this.ride.id,this.future,result))this.best=result;
          else label=t('Resultado local','Local result');
        }
      }
      panel.append(make('strong','tr-result',clock(this.elapsed)),make('p','tr-brief',label+'   /   '+this.track.lengths.reduce((a,b)=>a+b,0)+' m'));
      this.peer?.standings(panel,this.elapsed);
      const splits=make('div','tr-times');
      this.splits.forEach((time,i)=>{const row=make('div','',this.ride.stops[i+1]);row.append(make('b','',clock(time)));splits.append(row);});
      panel.append(splits);
      if(complete) {
        const offer=add(t('Retar a un amigo','Challenge a friend'),async()=>{
          const link=challengeUrl(this.ride.id,this.es,this.future,result);
          try{
            if(navigator.share)await navigator.share({title:'GARÚA · '+this.ride.name,text:clock(result.time),url:link});
            else await navigator.clipboard.writeText(link);
            if(!navigator.share)offer.textContent=t('Enlace copiado','Link copied');
          }catch(e){
            if((e as Error).name==='AbortError')return;
            const input=make('input','tr-share');input.readOnly=true;input.value=link;
            offer.replaceWith(input);input.focus();input.select();
          }
        },true,'arrow');
      }
      add(t('Seguir explorando','Keep exploring'),resume,!complete,'go');
      add(t('Otra vez','Try again'),restart,false,'replay');
      add(t('Otras rutas','More trips'),back,false,'map');
    }
    if(menu==='intro'||(menu==='traffic'&&!this.duel?.active)){
      const link=tripURL(this.ride.id,this.es)+'&lab=1';
      const lab=add(t('Observatorio de tráfico','Traffic lab'),()=>{
        if(menu==='intro')location.assign(link);
        else window.open(link,'_blank','noopener,noreferrer');
      },false,'map');
      lab.dataset.drive='lab';
    }
    panel.append(actions);
    const credits=make('a','tr-attrib','© OpenStreetMap · Overture Maps');
    credits.href=tripURL('credits',this.es);credits.target='_blank';credits.rel='noopener noreferrer';panel.append(credits);
  }
  private toRoad(i:number,at?:Pose){
    const p=at??poseAt(this.track,i);
    this.leaveRoom();
    this.boardingNow=false;this.boarding.clear();
    this.guide.stage(this.stage);
    this.streets.clear();this.driver.car=undefined;
    this.world.update(p.x,p.z,this.g.detail,true);
    this.driver.reset(p);this.driver.health=1;
    this.hero=this.streets.addCar(p,this.ride.vehicle,true);
    this.driver.enter(this.hero);
    this.g.first=false;this.g.reset(p.yaw);this.hud.setMode(true,false);
    this.traffic.reset(p,this.g.detail===0);
    this.guide.step(p,this.time,this.elapsed,this.g.yaw,this.stage);
    this.tickMap=this.tickRoad=0;
    this.wanted=0;
  }
  private recover(){
    const i=this.stage>3?this.track.indices[3]:Math.max(this.track.indices[this.stage-1],Math.min(this.guide.near,this.track.indices[this.stage]-1));
    if(this.stage<=3){this.penalties+=6;this.elapsed+=6;}
    this.toRoad(i);
    this.hud.tell(this.tr('De vuelta en la pista','Back on the road')+(this.stage<=3?'   +6 s':''));
  }
  private leaveRoom(){
    if(!this.room||!this.outside)return;
    this.room.dispose();this.room=undefined;this.g.room(false);
    this.driver.reset(this.outside);this.g.reset(this.outside.yaw);
    this.outside=undefined;this.hud.setMode(false,false);
  }
  private use(){
    const p=this.driver.pos;
    if(this.room){
      const a=this.room.use(p.x,p.z);
      if(!a||a==='exit'){this.leaveRoom();void this.audio.play('door_open_2');return;}
      if(a==='food'||a==='rest')this.driver.heal(.7);
      this.hud.tell(this.room.detail||this.room.name);return;
    }
    if(this.driver.car||this.streets.nearest(p)){this.action('vehicle');return;}
    const b=this.world.nearbyDoor(p.x,p.z);
    if(!b)return;
    this.outside={...p};this.room=new Interior(this.g.scene,b,this.es);
    this.g.room(true);this.driver.reset(this.room.spawn);this.g.reset(this.room.spawn.yaw);
    this.hud.setMode(false,true);this.hud.tell(this.room.name);void this.audio.play('door_open_2');
    void this.room.ready.catch(()=>this.hud.tell(this.tr('Interior simplificado','Simplified interior')));
  }
  action(key:Action) {
    const t=this.tr;
    if(this.menu==='lost'||this.menu==='canal')return;
    if(this.menu!=='none'){
      if(this.menu==='intro')return;
      if(key==='pause'||key==='map')this.start();
      return;
    }
    if(key==='map'||key==='pause'){this.show(key);return;}
    if(key==='audio'){
      this.profile.sound=!this.profile.sound;
      this.audio.set(this.profile.sound,false);this.hud.sound(this.profile.sound);
      try{localStorage.setItem('garua.trips.sound',this.profile.sound?'1':'0');}catch{}
      return;
    }
    if(key==='radio'){
      if(!this.profile.sound||!this.driver.car){this.hud.tell(t('Activa el sonido en un vehículo','Switch on sound inside a vehicle'));return;}
      this.audio.radio.next();this.hud.tell(t('Causa FM   ·   Siguiente','Causa FM   ·   Up next'));return;
    }
    if(key==='camera'){this.g.first=!this.g.first;return;}
    if(key==='reset'){this.recover();return;}
    if(key==='restart'){this.show('pause');return;}
    if(this.boardingNow)return;
    const p=this.driver;
    if(key==='use'){this.use();return;}
    if(key==='vehicle'&&!this.room){
      if(p.car){
        if(Math.abs(p.speed)>6){this.hud.tell(t('Frena para bajar','Brake to exit'));return;}
        const car=p.car;
        if(p.exit()){
          const person=car.model.root.getObjectByName('occupant');if(person)person.visible=false;
          this.g.reset(p.pos.yaw);
        }else this.hud.tell(t('No hay espacio. Prueba al otro lado.','No space. Try the other side.'));
      }else{
        const c=this.streets.nearest(p.pos);
        if(c){
          p.enter(c);
          const person=c.model.root.getObjectByName('occupant');if(person)person.visible=true;
          this.g.reset(p.pos.yaw);
        }else this.hud.tell(t('Acércate a un vehículo','Move closer to a vehicle'));
      }
      this.hud.setMode(!!p.car,!!this.room);
    }
    if(key==='jump')p.jump();
    if(key==='horn'){this.streets.signal();void this.audio.play('horn_taxi_1');}
    if(key==='heal') {
      if(p.heal(.5)){this.audio.cue('heal');this.hud.tell(t('Recuperaste salud','Health restored'));}
      else this.hud.tell(t('Salud completa','Full health'));
    }
    if(key==='weapon'&&!p.car)this.hud.tell(weaponLabel(p.cycleWeapon(),this.es));
    if(key==='attack'&&!p.car)p.attack(this.g.yaw,!!this.room);
  }
  private stop() {
    const i=this.stage++;
    if(this.canal)this.incoming=i as Act;
    else this.toSpeak.push(i);
    this.splits.push(this.elapsed);this.guide.stage(this.stage);
    if(!this.canal&&this.ride.id==='callao')this.wanted=i===1?120:i===2?40:0;
    void this.audio.play(i===3?'ui_cash_in_1':'ui_checkpoint');
    this.boardingNow=false;this.boarding.clear();
    let note=this.ride.stops[i]+'   ✓';
    const difference=this.rival?this.elapsed-this.rival.splits[i]:0;
    if(this.rival&&i<3)note+='  '+(difference>0?'+':'')+difference.toFixed(1)+' s';
    this.hud.tell(note);
    if(i===3){
      this.samples.push(point(this.driver.pos));
      if(!this.canal)this.finishTimer=1.35;
    }
  }
  private update(dt:number,ctrl:MobileInput) {
    const p=this.driver,s=this.streets,pos=p.pos,t=this.tr;
    const inside=!!this.room;
    if(this.stage<=3){
      this.elapsed=this.duel?.active?this.duel.elapsed+this.penalties:this.elapsed+dt;
      if(this.refTime<=this.elapsed&&this.samples.length<86400){
        this.samples.push(point(this.outside??p.pos));this.refTime=this.elapsed+.25;
      }
    }
    this.time+=dt;
    this.wanted=Math.max(0,this.wanted-dt);
    this.speech-=dt;
    if(this.speech<=0&&this.toSpeak.length)this.speak();
    if(this.revive>0&&(this.revive-=dt)<=0)this.recover();
    if(this.revive<=0&&p.health<=0){this.revive=1;this.hud.tell(t('Auxilio en camino','Help is coming'));}
    if(p.car&&this.boardingNow){p.car.speed=p.speed=0;}
    p.step(dt,this.boardingNow||this.revive>0?idle:ctrl,this.g.yaw,this.night,inside?this.wall:undefined);
    this.audio.update(dt,Math.abs(p.speed),!!p.car,!p.car&&p.jumpHeight<.04&&p.speed>.5,
      !inside&&this.coast,this.night,p.skid,!!this.wanted,inside,
      p.car,s.cars,p.pos,this.g.first,this.g.detail===0,this.boardingNow||this.revive>0?0:ctrl.gas);
    if(inside){
      if(this.outside)this.peer?.send(this.outside,this.stage,this.elapsed,0,false);
      return;
    }
    const car=p.car,moto=car?.model.root.name==='Mototaxi';
    if(car&&moto)car.speed=p.speed=Math.min(car.speed,19.2);
    if(car){
      const bump=this.world.bump(pos.x,pos.z,pos.yaw);
      if(bump&&Math.abs(p.speed)>3&&this.time-this.bumpAt>.45){
        this.bumpAt=this.time;
        this.shake=Math.min(.29,Math.abs(p.speed)*.0115);
        car.speed*=.93;
        if(this.delivery&&this.stage<=3&&Math.abs(p.speed)>8){this.cargo=Math.max(0,this.cargo-4);this.elapsed+=1.5;this.penalties+=1.5;this.hud.tell(t('¡Bache!   +1,5 s','Pothole!   +1.5 s'),1.4);}
        void this.audio.play('land_concrete_1',.59,.68);
      }
      if(this.ride.id==='punta'&&this.stage<=3){
        this.fuel=Math.max(0,this.fuel-dt*(Math.abs(p.speed)*.015+ctrl.gas*.52));
        if(this.fuel<=0) {this.elapsed+=12;this.penalties+=12;this.fuel=28;this.hud.tell(t('Reserva extra   +12 s','Extra fuel   +12 s'));}
      }
    }
    if(this.stage<=3&&(Math.abs(pos.x)>this.world.data.w-16||Math.abs(pos.z)>this.world.data.h-16)&&this.time-this.notified>7){
      this.hud.tell(t('Fin del sector · Abre el mapa o vuelve a la ruta','Area boundary · Open the map or recover'));this.notified=this.time;
    }
    if(this.stage<=3) {
      const [x,z]=this.track.trace[this.track.indices[this.stage]],dist=Math.hypot(pos.x-x,pos.z-z);
      if(this.boardingNow){if(this.boarding.tick(dt))this.stop();}
      else if(dist<(this.race?12:9)&&car&&(this.race||Math.abs(p.speed)<2.3)){
        if(this.bus&&car.variant%8!==7) {
          if(this.time-this.notified>4){this.hud.tell(t('Necesitas la combi · Recupera con R o desde pausa','Combi required · Recover with R or from pause'));this.notified=this.time;}
        }else if(this.bus){this.boardingNow=true;this.boarding.start(car,this.stage);this.audio.cue('fare');}
        else this.stop();
      }
    }
    this.traffic.pulse(dt,pos,this.g.detail===0);
    s.update(pos,p.car,dt,this.night,this.wanted>0?1:0,this.harm,()=>{this.wanted=17;},this.g.detail===0);
    this.world.update(pos.x,pos.z,this.g.detail);
    this.guide.step(pos,this.time,this.elapsed,this.g.yaw,this.stage);
    this.peer?.send(p.pos,this.stage,this.elapsed,p.speed,!!p.car);
    if(this.incoming!==undefined){this.show('canal');return;}
    if(this.finishTimer>0&&!this.toSpeak.length&&this.speech<.08&&(this.finishTimer-=dt)<=0)this.show('result');
  }
  private render(dt:number){
    const p=this.driver,g=this.g,pos=p.pos,inside=!!this.room;
    g.light(dt);
    if(!inside)this.futureView?.update(p.pos,this.time,dt);
    this.fleet.setSun(g.sun.position,g.day);
    const v=g.follow(pos,p.jumpHeight,!!p.car,p.speed,this.world,dt,inside?this.wall:undefined,p.car?.variant%8===7);
    p.model.root.visible=v&&!p.car;
    if(p.car)p.car.model.root.visible=v;
    if(this.shake>0){
      this.shake=Math.max(0,this.shake-dt);g.camera.position.y+=this.shake*Math.sin(this.time*47)*.41;
      g.camera.rotateZ(this.shake*Math.sin(this.time*36)*.081);
    }
    this.peer?.draw(dt,this.outside??p.pos,this.night,g.camera.position);
    this.streets.clearLens(g.camera.position,p.car);
    this.drawHud(dt);
    g.draw();
  }
  private drawHud(dt:number) {
    const p=this.driver,at=this.outside??p.pos,g=this.guide,t=this.tr;
    if((this.tickMap-=dt)<=0){
      this.tickMap=.095;
      this.navigation.draw(this.hud.mini,at,this.stage,this.color,false,this.peer?.frame??(this.rival?positionAt(this.rival,this.elapsed):undefined));
    }
    if((this.tickRoad-=dt)<=0) {
      this.tickRoad=.35;
      const current=this.world.nearRoad(at.x,at.z,true);
      let extra=this.future?'2077':this.bus?this.stage===1?t('Combi','Combi'):t('Paraderos ','Stops ')+(this.stage-1)+'/3':
        this.delivery?t('Pedido ','Cargo ')+Math.round(this.cargo)+'%':this.ride.id==='punta'?t('Reserva ','Fuel ')+Math.ceil(this.fuel)+'%':'';
      if(!this.record)extra=this.canal&&this.stage<=3?t('Canal 16','Channel 16'):t('Práctica','Practice');
      if(!p.car)extra=weaponLabel(p.weapon,this.es,true)+(p.weapon==='pistol'?'  '+(p.reloading?'…':String(p.ammo)):'');
      if(this.wanted>0)extra=t('¡Te siguen!','In pursuit');
      this.hud.meter(this.room?.name??(current.name||this.ride.name),extra);
    }
    const tip=this.room?this.room.prompt(p.pos.x,p.pos.z)||t('Salir','Leave'):
      !p.car?this.streets.nearest(p.pos)?t('Subir','Enter vehicle'):this.world.nearbyDoor(p.pos.x,p.pos.z)?t('Entrar','Go inside'):'':'';
    this.hud.update(dt,p.speed,p.reverseState==='active',this.elapsed,p.health,this.stage,g.left,g.corner,g.next,g.off,delta(g.bearing,this.g.yaw),
      !this.phone&&tip?'E   '+tip:tip,!this.race&&g.left<28);
  }
  private loop=(ms:number)=>{
    this.anim=requestAnimationFrame(this.loop);
    if(this.menu==='none'&&this.profile.quality===0&&this.profile.batterySaver&&ms-this.last<1000/30-1.6)return;
    const dt=Math.max(.001,Math.min(.1,(ms-this.last)*.001));this.last=ms;
    if(document.hidden)return;
    const g=this.g;
    if(this.menu==='lost')return;
    this.change();
    if(this.menu!=='none'){
      if(canvasDirty(g)){g.beginFrame(0);this.render(.001);}
      return;
    }
    g.beginFrame(dt);
    const ctrl=this.hud.input();
    g.pan(ctrl.lookX,ctrl.lookY);
    this.update(dt,ctrl);
    this.render(dt);
    if(this.started && !this.boardingNow && this.revive<=0 && this.driver.health>0)(globalThis as any).cuenta?.(4);
  };
  dispose(){
    cancelAnimationFrame(this.anim);this.listeners.abort();this.receiver?.();
    this.duel?.close();this.hud?.dispose();this.audio.dispose();this.room?.dispose();this.boarding?.clear();
    this.driver?.dispose();this.streets?.clear();this.world?.dispose();
    this.futureView?.dispose();this.ready?.drop();this.ultra?.dispose();this.fleet.dispose();this.g?.dispose();
  }
}
function canvasDirty(g:Graphics){
  const el=g.renderer.domElement;
  return Math.abs(el.clientWidth/Math.max(1,el.clientHeight)-g.camera.aspect)>.015;
}
export async function journey(root:HTMLElement,ride:Ride,es:boolean,phone:boolean,future:boolean){
  const canal=ride.id==='callao'&&!future&&new URLSearchParams(location.search).get('canal')==='16'
    ?(await import('./canal/receiver')).episode():undefined;
  if(canal)ride={...ride,hour:23+16/60,title:'Canal 16',en:'Channel 16',color:'#ffba78',
    intro:'Un taxi, una radio y una fuga del penal de Isla Silbido. Sintoniza cuatro llamadas y saca a Mila del puerto. Una historia de ficción con cuatro desenlaces.',
    introEN:'A taxi, a radio and a prison break on Whistle Island. Tune into four calls to get Mila out of the port. A fictional story with four endings.'};
  const game=new Journey(root,ride,es,phone,future,canal);
  try{
    await game.load();
    if(import.meta.env.DEV)(window as any).__trips=game;
  }catch(err){game.dispose();throw err;}
}
