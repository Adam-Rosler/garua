import { START, cut } from '../game/ahora/ideas';
import * as T from 'three';
import type { Phone } from './entry';
import { incoming } from '../core/gbin';
import { Graphics, clamp } from './graphics';
import { MobileWorld } from './world';
import { MobileModels } from './models';
import { MobileHud, type MobileAction, type MobileCombatState, type MobileInput, type MobileTargetMark } from './hud';
import { Navigation, type Pose, type Site } from './navigation';
import { Driver, PISTOL_MAG, WEAPON_RANGE, weaponLabel, type WeaponId } from './player';
import { Streets, aim, distance, gap, type Car, type TargetLock } from './streets';
import { Jobs } from './jobs';
import { Conversation, Stage } from './stage';
import type { Beat } from './story';
import type { Director } from './story/director';
import { guest } from '../game/live/rock/real';
import { atVenue, hours, invitation, open, title, venues, type VenueId } from './concert/guide';
import type { Performance } from './concert/performance';
import type { Request } from './story/menu';
import { activeLead, activeName, activeOwn, activeSkill, storeProfile, startPoint, cabPoint, within } from './profile';
import { OWN_ORIGINS } from '../player/own';
import { ownLabel } from '../player/identity';
import { trafficPreset } from '../ai/traffic/preset';
import { MobileSignals } from './signals';
import { Interior } from './interior';
import { byEntrance } from './showroom/location';
import { COMBI_VARIANT, CombiShift, isCombi, type TransitRoute } from './transit';
import { createOnline } from '../online/session';
import type { OnlineController } from '../online/api';
import { MobileOnline, mobileLookOf } from './online';
import type { Barrio } from './barrio';
import { MobileHints, isSpotOpen, mobileActivityMarkers, mobileProximityGuide, openMobileGamesMenu } from './vicio/find';
import { initMobileVicioSpots, vicioSpotNear, vicioSpotPrompt } from './vicio/spots';
import type { MobileVicioSession } from './vicio/play';
import type { VicioGameId } from '../game/vicio/venues';
import type { MenuAction } from './entry';
import { loadPotholes } from '../world/potholes';
import { MobilePotholes } from './potholes';
import { Ahora } from './ahora';
import { Stuck, hillside } from './stuck';
import { desk } from './hud/desk';
import { CHAPTERS, chapterLine } from '../game/ahora/chapters';

const nextPaint=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
const clock=(h:number)=>String(Math.floor(h)).padStart(2,'0')+':'+String(Math.floor(h%1*60)).padStart(2,'0');
const actions:Record<string,MobileAction>={
  KeyF:'vehicle',KeyE:'use',KeyM:'map',KeyC:'camera',KeyH:'horn',KeyJ:'attack',
  KeyT:'mission',KeyG:'heal',KeyQ:'weapon',KeyR:'reload',Escape:'pause'
};
const zeroInput:MobileInput={x:0,y:0,gas:0,brake:0,handbrake:false,lookX:0,lookY:0};

/** What a first start at the park brings in through the loader, unpacked (measured, not a limit). */
const START_BYTES=6e6;
export class Game {
  private graphics:Graphics;
  private world:MobileWorld;
  private models:MobileModels;
  private hud:MobileHud;
  private nav:Navigation;
  private stage:Stage;
  private talk:Conversation;
  private speaker?:Beat;
  private player:Driver;
  private jobs:Jobs;
  private director?:Director;
  private concert?:Performance;
  private streets:Streets;
  private signals?:MobileSignals;
  private online?:OnlineController;
  private companions?:MobileOnline;
  private combi?:CombiShift;
  private combiCar?:Car;
  private room?:Interior;
  private barrio?:Barrio;
  private potholes?:MobilePotholes;
  private potholesLoading=false;
  private potholesRetryAt=0;
  private barrioAt=3;
  private barrioDelay=30;
  private vicioHints=new MobileHints();
  private vicio?:MobileVicioSession;
  private lostTimer=0;
  private storeGear?:WeaponId;
  private outside?:Pose;
  private door:any;
  private district='Miraflores';
  private lastZone={x:1e5,z:1e5};
  private projVec=new T.Vector3();
  private lastCar?:Car;
  private approach?:{car:Car; remaining:number};
  private hit=document.createElement('div');
  private healFx=document.createElement('div');
  private events=new AbortController();
  private keys=new Set<string>();
  private control={...zeroInput};
  private busy=true;
  private dead=false;
  private loaded=false;
  private map=false;
  private lost=false;
  private frame=0;
  private last=0;
  private nextFrame=0;
  private hudTick=0;
  private age=0;
  private saveAt=0;
  private runUntil=0;
  private saveWarning=false;
  private saveShown=false;
  savedAt?:Date;
  private nextHint=0;
  private wanted=0;
  private readonly stuck=new Stuck();
  private freeing=false;
  private crimeTime=0;
  private firstStart=true;
  private ahora?:Ahora;
  private leadFallback=false;
  private recapped=false;
  private ownFallback=false;
  private driveHelp=true;
  private healHinted=false;
  private flash=0;
  private healFlash=0;
  private healCooldown=0;
  private weakTold=0;
  private weakUntil=0;
  private healthDelay=0;
  private cleanHud=typeof location!=='undefined' && new URLSearchParams(location.search).has('clean');
  private notify=(msg:string,ms?:number)=>this.hud.notify(msg,ms);
  private roomBlock=(x:number,z:number,r:number)=>!!this.room?.blocked(x,z,r);
  paused=true;
  sessionOnly=false;
  constructor(private ui:Phone) {}
  get indoor(){return !!this.room;}
  get connected(){return !!this.online?.active;}
  private get activity(){return this.director?.active?this.director:this.jobs;}
  private get roaming(){return this.loaded&&!this.busy&&!this.dead&&!this.lost&&!this.room&&!this.concert&&!this.vicio&&this.activity.name==='roam'&&!this.speaker;}
  private get meeting(){return this.connected&&this.roaming ? this.companions?.target : undefined;}
  private get t(){return this.ui.say;}
  async start(request?:Request) {
    const {ui}=this, {profile}=ui;
    const canvas=document.getElementById('gpu') as HTMLCanvasElement;
    this.graphics=new Graphics(canvas,profile);
    this.world=new MobileWorld(this.graphics.root);
    this.world.setQuality(profile.quality);
    this.models=new MobileModels();
    this.listen(canvas);
    this.streetProgress(.21);
    this.firstStart=!profile.resumed&&!ui.invite;
    this.nav=new Navigation(trips=>{
      if(this.loaded&&!this.busy&&!this.room)this.streets.enqueue(trips,this.player.pos);
    },way=>this.straight(way));
    const cast=this.models.load();
    const own=activeOwn(profile), lead=activeLead(profile);
    // An optional download may fail while the base cast is still loading.
    // Keep this session playable and retain the preference for the next run.
    const ready=(own?this.models.loadOwn(own.body).catch(()=>cast):lead==='teo'?this.models.loadRoom().catch(()=>cast):cast);
    if(ui.invite)Object.assign(profile,{x:START.p[0],z:START.p[2],yaw:START.yaw});
    const blocks=this.world.focus(profile.x,profile.z);
    // The bar follows the bytes that come in. A start somewhere else needs more or less than the park: then it waits at the end of this part, or skips the rest.
    const from=incoming.bytes, bar=setInterval(()=>this.streetProgress(.21+.66*Math.min(1,(incoming.bytes-from)/START_BYTES)),200);
    try{await Promise.all([ready,blocks,!own&&profile.looks?this.models.dress(profile.looks).catch(()=>{}):undefined]);}
    finally{clearInterval(bar);}
    this.streetProgress(.88);
    let p=this.safe(profile.x,profile.z,profile.yaw,profile.level);
    if (!p) {
      await this.world.focus(startPoint.x,startPoint.z);
      p=this.safe(startPoint.x,startPoint.z,startPoint.yaw);
    }
    if(!p)throw Error('Missing usable terrain');
    this.ui.loading(this.t('Abriendo las calles','Opening the streets'),.9);
    await nextPaint();
    this.streets=new Streets(this.graphics.root,this.world,this.models);
    this.streets.onStrike=(yaw,m)=>this.player.shove(yaw,m);
    this.streets.onHorn=d=>void this.ui.audio.play('horn_taxi_1',clamp(1-d/38,.35,.8),.82);
    this.potholes=new MobilePotholes(this.graphics.root,this.world);
    this.streets.potholes=this.potholes;
    const human=this.models.player(lead,own);
    this.leadFallback=!own&&lead==='teo'&&!this.models.roomReady;
    this.ownFallback=!!own&&!this.models.ownReady(own.body);
    this.graphics.scene.add(human.root);
    this.player=new Driver(human,this.world,this.streets,ui.audio,this.harm,this.crime);
    this.player.setSkill(activeSkill(profile));
    this.player.reset(p);
    this.graphics.reset(p.yaw);
    this.stage=new Stage(this.graphics.root,this.world,this.models);
    this.talk=new Conversation(this.ui);
    this.signals=new MobileSignals();
    this.streets.signals=this.signals;
    this.streets.camera=this.graphics.camera;
    this.streets.trafficPreset=trafficPreset(profile.traffic);
    this.hud=new MobileHud(ui.view,{
      es:ui.es,onAction:this.action,onTravel:(x,z)=>void this.travel(x,z),onMap:open=>this.onMap(open)
    });
    this.hud.setVisible(false);
    this.hit.className='ph-hit';
    this.healFx.className='ph-heal';
    ui.view.append(this.hit,this.healFx);
    this.jobs=new Jobs(ui,this.player,this.notify,lines=>{
      const beat=this.jobs.beat;
      if(!this.player.car && beat && (beat.kind==='use'||beat.kind==='foot')) {
        this.speaker=beat;
        if(beat.actor!==undefined)this.graphics.conversation(this.player.pos,beat,this.world);
      }
      this.talk.enqueue(lines);
      this.hudTick=0;
    },()=>this.resume(),()=>this.freeze(),()=>this.taxi(false),
      {
        save:()=>this.save(),
        silence:()=>{this.barrio?.cancel();this.talk.clear();},
        face:target=>{
          const pos=this.player.pos;
          if(!this.room&&!this.player.car&&distance(pos,target)<30&&distance(pos,target)>1) {
            pos.yaw=aim(pos,target);this.graphics.reset(pos.yaw);
          }
        },
        startCombi:route=>this.startCombi(route),
        cancelCombi:announce=>this.cancelCombi(announce),
        food:back=>this.food(back),
        combiStatus:()=>this.combi?.status ?? null,
        combiTarget:()=>this.combi?.targetMarker ?? null,
        combiMarkers:()=>this.combi
          ? this.combi.route.stops.slice(this.combi.status.stopIndex+1).map(s=>({x:s.x,z:s.z,name:s.name,kind:'place' as const}))
          : [],
      });
    this.ahora=new Ahora({
      ui,jobs:this.jobs,group:this.graphics.root,
      ready:(x,z)=>this.world.ready(x,z),height:(x,z,y)=>this.world.height(x,z,y),
      pos:()=>this.player.pos,eyes:()=>this.graphics.yaw,
      driving:()=>!!this.player.car,walking:()=>Math.abs(this.player.speed)>.25,
      free:()=>this.roaming&&!this.meeting&&!this.barrio?.goal&&!this.barrio?.asking&&!this.barrio?.busy,
      goal:()=>this.aim,route:()=>this.nav.route,notify:this.notify,save:()=>this.save(),
    },this.firstStart&&!this.cleanHud);
    // iOS may evict an inactive tab. Restore a stopped car only on the
    // original, still accessible lane, including the correct bridge level.
    if(profile.vehicle!==undefined && distance(p,profile)<.5) {
      if(profile.vehicle===57)await this.models.loadBarrio().catch(()=>undefined);
      if(profile.vehicle===56)await this.models.loadLucero().catch(()=>undefined);
      const ready = (profile.vehicle!==56 || this.models.luceroReady) && (profile.vehicle!==57 || this.models.barrioReady);
      if(ready){
        const car=this.streets.addCar(p,profile.vehicle);
        // The same room as while driving (player.ts): where it could be parked, it comes back.
        const radius=car.model.width*.44,reach=car.model.length*.49-radius;
        if(this.streets.clearCar(p,reach,radius,car)) {
          this.player.enter(car);this.graphics.tilt=.23;
        } else this.streets.clear();
      }
    }
    if(!this.player.car) {
      if(distance(p,cabPoint)<30)this.startCab();
      // A taxi spawned ahead of a saved pedestrian can cover the speaker
      // and block the pavement. Jobs calls one when the next drive begins.
      else if(this.jobs.name==='story'&&this.jobs.needsCab)this.taxi(false);
    }
    // Keep the car available without a solo tutorial covering the lobby.
    if(ui.invite)this.jobs.setCab();
    this.loaded=true;this.busy=false;
    const saved=profile.stories?.run;
    if(request||saved&&!profile.stories?.paused){
      await this.beginEpisode(request??{id:saved!.id,lead:saved!.lead,resume:true},true);
    }
    this.step(.016);
    this.graphics.draw();
    this.companions=new MobileOnline({
      player:this.player,models:this.models,graphics:this.graphics,world:this.world,
      host:this.hud.playLayer,es:ui.es,clean:this.cleanHud,
      ready:()=>this.roaming&&!this.paused,
      land:(x,z,yaw)=>{
        if(!this.roaming||this.paused||this.player.car)return false;
        const spot=this.safe(x,z,yaw);
        if(!spot||Math.hypot(spot.x-x,spot.z-z)>.1||Math.abs(spot.y-this.player.pos.y)>1||
           !this.streets.clearCar(spot,.25,.45)||this.streets.scene?.blocks(spot.x,spot.z,spot.y,.35)||this.streets.walkerNear(spot))return false;
        this.player.reset(spot);
        // With a centred phone camera, an opposite guest would disappear
        // behind the local player's back. Keep both bodies in the picture.
        this.graphics.reset(yaw+.26);
        return true;
      },
      lead:()=>this.director?.activeLead??activeLead(this.ui.profile),
      look:()=>mobileLookOf(this.ui.profile,this.director?.activeLead),
      travel:(x,z,peer)=>this.travel(x,z,false,peer),
    });
    this.online=createOnline(this.companions,ui.es?'es':'en',true);
    if(ui.invite)this.online.open(ui.room);
    initMobileVicioSpots(id=>{void this.beginVicio(id);return true;});
    this.ui.loading(this.t('Todo listo','Ready'),1);
    await nextPaint();
    this.last=0;
    // The public diagnostic interface exposes counters, never mutators or
    // original building records. Test tools can inspect a local dev session.
    (window as any).__garua={ready:true,mobile:true,stats:()=>this.stats()};
    if(import.meta.env.DEV)(window as any).__mobileGame=this;
  }
  // Carts, the courier and the rest of the street life join a few seconds
  // into the game. A failed download leaves the city as it was and retries.
  private async openBarrio() {
    this.barrioAt=Infinity;
    const {models}=this;
    try {
      const [{Barrio}]=await Promise.all([import('./barrio'),models.loadBarrio()]);
      if(this.dead)return;
      this.barrio=new Barrio({
        group:this.graphics.root,world:this.world,models,streets:this.streets,player:this.player,talk:this.talk,nav:this.nav,ui:this.ui,
        play:this.hud.playLayer,notify:this.notify,harm:this.harm,crime:this.crime,save:()=>this.save(),
        healed:()=>{this.hud.flashHeal();this.hudTick=0;},night:()=>this.graphics.day<.6,
        lead:()=>this.director?.activeLead??activeLead(this.ui.profile),
        playerName:()=>this.director?.activeLead?(this.director.activeLead==='teo'?'Teo':'Maca'):activeName(this.ui.profile),
        mutedVoice:()=>!this.director?.activeLead&&!!activeOwn(this.ui.profile),
        frame:at=>{
          if(at)this.graphics.conversation(this.player.pos,{x:at.x,z:at.z,name:'',objective:'',kind:'foot',radius:2},this.world);
          else this.graphics.releaseSubject();
        },
        peek:(eye,look)=>this.graphics.peek(eye,look),
      });
      this.barrio.openMenu=show=>{this.freeze();show(()=>this.resume());};
    } catch(error) {
      if(import.meta.env.DEV)console.warn('Street life',error);
      this.barrioAt=this.age+this.barrioDelay;
      this.barrioDelay=Math.min(300,this.barrioDelay*2);
    }
  }
  /** Order in, or eat from the backpack. For the pause and mission menus. */
  food(back:()=>void):MenuAction[] {
    const {barrio}=this;
    if(!barrio||barrio.busy||this.connected||this.ui.invite||this.director?.active)return [];
    return [{title:this.t('Comida','Food'),icon:'food',detail:barrio.detail,action:()=>barrio.menu(back,()=>this.resume())},
      {title:this.t('Mi negocio','My business'),icon:'job',detail:barrio.biz.stage?this.t('Caja, mercadería, precios, ayudante','Till, goods, prices, helper'):this.t('Empieza con una carretilla','Start with a cart'),action:()=>barrio.shop(back,()=>this.resume())}];
  }
  async applyOutfit(){
    const {profile}=this.ui;
    await this.models.dress(profile.looks);
    if(this.dead)return;
    const own=this.director?.active?null:activeOwn(profile);
    const lead=this.director?.activeLead??activeLead(profile);
    this.player.changeLead(this.models.player(lead,own));
  }
  async applyIdentity(){
    const {profile}=this.ui;
    const {me}=profile, own=activeOwn(profile), lead=activeLead(profile);
    if(own) await this.models.loadOwn(own.body);
    else if(lead==='teo') await this.models.loadRoom();
    if(!own && profile.looks) await this.models.dress(profile.looks);
    if(this.dead||profile.me!==me)return;
    if(!this.director?.active) {
      this.player.changeLead(this.models.player(lead,own));
      this.player.setSkill(activeSkill(profile));
    }
    if(this.connected) {
      this.notify(this.t('Los demás verán tu cambio la próxima vez que entres a una sala.','Others will see your new look next time you join a room.'),3600);
    } else if(this.director?.active && own) {
      this.notify(this.t('Guardado. Al terminar la historia vuelves a tu personaje.','Saved. You return to your character after the story.'),3600);
    }
  }
  async beginEpisode(request:Request,startup=false) {
    if(this.busy||this.dead||this.lost||this.ui.invite)return;
    const {ui,models,world,player,graphics,streets,talk}=this;
    if(this.online?.racing){
      this.resume();this.notify(this.t('Acaba el reto para jugar una historia','Finish the challenge before starting a story'));return;
    }
    if(!startup)this.freeze();
    this.vicio?.dispose();this.vicio=undefined;
    this.barrio?.clear();
    this.busy=true;
    const origin={...player.pos};
    ui.loading(this.t('Preparando la historia','Setting the scene'),.4);
    try{
      const [{Director}]=await Promise.all([
        import('./story/director'),models.loadStories().catch(()=>{}),
        request.lead==='teo'||request.id==='blindado'?models.loadRoom().catch(()=>{}):undefined
      ]);
      if(this.dead)return;
      const director=this.director??=new Director({
        ui,models,world,player,graphics,streets,talk,notify:this.notify,controls:this.hud.playLayer,
        freeze:()=>this.freeze(),resume:()=>this.resume(),save:()=>this.save(),
        restart:r=>void this.beginEpisode(r),
        safe:(x,z,yaw,y)=>this.safe(x,z,yaw,y),
        place:q=>{
          this.leaveRoom();
          if(this.jobs.name!=='story')this.jobs.cancel();
          this.companions?.clearWaypoint();this.nav.reset();
          this.wanted=this.crimeTime=0;
          talk.clear();this.speaker=undefined;graphics.releaseSubject();
          streets.clear();player.car=undefined;this.lastCar=undefined;
          player.reset(q);graphics.reset(q.yaw);player.health=1;
        },
        finish:()=>{
          this.speaker=undefined;graphics.releaseSubject();this.nav.reset();
          this.hudTick=0;
        },
        speak:(beat,lines)=>{
          if(!player.car&&beat.cast?.length&&distance(player.pos,beat)<9){
            this.speaker=beat;graphics.conversation(player.pos,beat,world);
          }
          talk.enqueue(lines);this.hudTick=0;
        }
      });
      await director.start(request);
      this.firstStart=false;this.hudTick=0;
      this.leadFallback=request.lead==='teo'&&!models.roomReady;
      this.busy=false;
      this.save();
    }catch(error){
      if(this.dead)return;
      console.warn('Mobile story',error);
      if(startup&&ui.profile.stories)ui.profile.stories.paused=true;
      const message=this.t('No se pudo abrir la historia. Vuelve a intentarlo.','Couldn’t open the story. Please try again.');
      if(startup){await world.focus(origin.x,origin.z);this.busy=false;this.notify(message,3500);return;}
      await this.recoverCity(origin,message);
      return;
    }
    if(!startup)this.resume();
  }
  private async recoverCity(at:Pose,notice?:string):Promise<boolean>{
    if(this.dead)return false;
    this.ui.loading(this.t('Volviendo a la ciudad','Returning to the city'),.45);
    try{
      await this.world.focus(at.x,at.z);
      if(this.dead)return false;
      this.busy=false;this.resume();
      if(notice)this.notify(notice,3500);
      return true;
    }catch{
      if(!this.dead)this.ui.options(this.t('Sin conexión','Connection lost'),[
        {title:this.t('Reintentar','Retry'),icon:'play',primary:true,action:()=>void this.recoverCity(at,notice)},
        {title:this.t('Volver a cargar','Reload'),icon:'back',action:()=>location.reload()},
      ]);
      return false;
    }
  }
  // A short visit borrows the city stream and renderer. Keep the player,
  // mission clocks, checkpoint and vehicle at the exact point of departure.
  async beginConcert(id:VenueId) {
    if(this.busy||this.dead||this.lost||this.concert||this.ui.invite)return;
    const {ui,models,world,graphics}=this,venue=venues[id];
    if(this.connected){
      this.resume();this.notify(this.t('Sal de la sala para ir al concierto.','Leave the online room to visit a show.'));return;
    }
    this.freeze();this.busy=true;
    this.barrio?.clear();
    ui.audio.set(ui.profile.sound,false);
    ui.audio.concert(true);
    ui.loading(venue.name,.52);
    try {
      const [{Performance}]=await Promise.all([
        import('./concert/performance'),models.loadStories().catch(()=>{}),models.loadRoom().catch(()=>{}),
        id==='el_suche'&&guest?models.loadBand().catch(()=>{}):undefined,
        world.ready(venue.x,venue.z)?undefined:world.focus(venue.x,venue.z),
      ]);
      if(this.dead)return;
      if(this.lost||!world.ready(venue.x,venue.z))throw Error('Missing stage');
      this.concert=new Performance(id,ui,world,graphics,models,{
        lead:this.director?.activeLead??activeLead(ui.profile),
        own:this.director?.active?null:activeOwn(ui.profile),
        save:()=>this.save(),pause:()=>this.suspend(),exit:()=>void this.endConcert(),
      });
      this.busy=false;
      this.resume();
    }catch(error){
      if(this.dead)return;
      console.warn('Mobile concert',error);
      await this.endConcert(true);
    }
  }
  private async endConcert(failed=false){
    if(this.dead)return;
    this.freeze();this.busy=true;
    this.concert?.dispose();this.concert=undefined;
    if(!document.hidden)this.ui.audio.set(this.ui.profile.sound,false);
    const p=this.outside??this.player.pos;
    if(!this.world.ready(p.x,p.z)){
      this.ui.loading(this.t('Volviendo a la ciudad','Returning to the city'),.72);
      try{await this.world.focus(p.x,p.z);}
      catch{
        if(!this.dead)this.ui.options(this.t('Sin conexión','Connection lost'),[
          {title:this.t('Reintentar','Retry'),icon:'play',action:()=>void this.endConcert(failed)},
        ]);
        return;
      }
    }
    if(this.dead)return;
    this.ui.audio.concert(false);
    this.busy=false;this.resume();
    if(failed)this.notify(this.t('No se pudo abrir la función. Revisa tu conexión.','Couldn’t open the show. Check your connection.'),3600);
  }
  private venue(radius?:number){
    if(!this.roaming||this.ui.invite||this.connected||this.wanted||this.player.car||this.talk.speaking)return;
    return atVenue(this.player.pos,radius);
  }
  private streetProgress(value:number) {
    // A cancelled focus may settle after the cast (or its own request) has
    // already failed. Never replace the Reload button with a stale progress bar.
    if(this.dead||this.lost)return;
    this.ui.loading(this.t('Cargando Miraflores','Loading Miraflores'),value);
  }
  private stats() {
    const {x,y,z,yaw}=this.player.pos;
    const cs=this.combi?.status;
    return {...this.graphics.stats(),...this.streets.population,x,y,z,yaw,heading:this.graphics.yaw,
      hp:this.player.health,money:this.ui.profile.money,speed:this.player.speed,jump:this.player.jumpHeight,lead:this.player.model.root.name,
      paused:this.paused,map:this.map,loading:this.busy,driving:!!this.player.car,
      vehicleVariant:this.player.car?.variant ?? -1,reverseState:this.player.reverseState,
      healCooldown:Math.ceil(this.healCooldown),weapon:this.player.weapon,ammo:this.player.ammo,
      reserve:this.player.reserve,reloading:this.player.reloading,
      combi:!!this.combi,combiRoute:cs?.routeId ?? '',combiStop:cs?.stopIndex ?? -1,combiStops:cs?.stopCount ?? 0,
      combiAboard:cs?.aboard ?? 0,combiBoarded:cs?.totalBoarded ?? 0,combiFare:cs?.earnedFare ?? 0,
      combiBoarding:!!cs?.boarding,combiShifts:this.ui.profile.combiShifts,
      first:this.graphics.first,indoors:!!this.room,street:this.nav.street,activity:this.activity.name,stage:this.activity.stage,
      episode:this.director?.episode,concert:this.concert?.id,performance:this.concert?.phase,barrio:this.barrio?.stats(),
      ahora:this.ahora?.stats(),route:this.nav.route.length,wanted:this.wanted,frames:this.age};
  }
  /** The first steps of a way on foot: straight to the farthest point of it one can walk to, not back to a path node behind.
   *  Never through something that stands there, up a wall or over the road: the crossing stays part of the way. */
  private straight(way:Site[]):Site[] {
    if(way.length<3)return way;
    const {world}=this;
    const w=cut(way.flatMap(q=>[q.x,q.z]),(x,z,u,v)=>{
      const n=Math.ceil(Math.hypot(u-x,v-z)/.4);
      for(let i=1,y=world.height(x,z,this.player.pos.y);i<=n;i++){
        const a=x+(u-x)*i/n,b=z+(v-z)*i/n;
        if(!world.ready(a,b)||world.roadway(a,b)||world.blocked(a,b,.45,y))return false;
        const h=world.height(a,b,y);
        if(Math.abs(h-y)>.3)return false;
        y=h;
      }
      return true;
    },30);
    return w?Array.from({length:w.length/2},(_,i)=>({x:w[2*i],z:w[2*i+1]})):way;
  }
  private safe(x:number,z:number,yaw:number,level?:number):Pose|null {
    if(!within(x,z))return null;
    const q=this.world.nearestOpen(x,z,.40,level);
    const y=this.world.height(q.x,q.z,level);
    if(!within(q.x,q.z)||!this.world.ready(q.x,q.z)||this.world.blocked(q.x,q.z,.3,y)||!(y>.05))return null;
    return {...q,y,yaw};
  }
  private startCab() {
    const p={...cabPoint,y:this.world.height(cabPoint.x,cabPoint.z)};
    if(distance(p,this.player.pos)<2.85 || !this.streets.clearCar(p,1.35,.92)) {this.taxi(false);return;}
    this.lastCar=this.streets.addCar(p,0);
    this.jobs.setCab(this.lastCar);
  }
  private taxi(hint=true) {
    const p=this.player.pos;
    if(this.room||this.player.car)return;
    const current=this.lastCar;
    if(current&&this.streets.cars.includes(current)&&distance(p,current)<26) {
      this.jobs.setCab(current,hint);
      if(hint){
        this.graphics.reset(aim(p,current));
        this.notify(desk.on?this.t('Acércate a tu taxi y presiona F','Walk up to your taxi and press F'):this.t('Acércate a tu taxi y toca el auto','Walk up to your taxi and tap the car'));
      }
      return;
    }
    const q=this.streets.findCarSpace(p,this.nav.lane);
    if(!q){if(hint)this.notify(this.t('Busca espacio cerca de la calle','Find an open spot near the street'));return;}
    this.lastCar=this.streets.addCar(q,0);
    this.jobs.setCab(this.lastCar,hint);
    if(hint) {
      this.graphics.reset(aim(p,q));
      void this.ui.audio.play('horn_taxi_1',.46);
      this.notify(this.t('Tu taxi está aquí','Your taxi is here'));
    }
  }
  private startCombi(route:TransitRoute):boolean {
    this.barrio?.clear();
    if(this.room) this.leaveRoom();
    this.cancelCombi(false);
    const dims={reach:1.65,width:1.05};
    let combi:Car|undefined;
    if(isCombi(this.player.car)) {
      combi=this.player.car;
    } else if(this.player.car) {
      const old=this.player.car;
      const pose:Pose={x:old.x,y:old.y,z:old.z,yaw:old.yaw};
      const spot=this.streets.clearCar(pose,dims.reach,dims.width,old)
        ? pose
        : this.streets.findCarSpace(pose,this.nav.lane,old,0,false,dims);
      if(!spot) return false;
      this.streets.drop(old);
      old.model.dispose();
      const idx=this.streets.cars.indexOf(old);
      if(idx>=0) this.streets.cars.splice(idx,1);
      this.player.car=undefined;
      combi=this.streets.addCar(spot,COMBI_VARIANT,true);
      this.player.enter(combi);
      this.graphics.reset(combi.yaw);
      this.graphics.tilt=.25;
    } else {
      const reusable=this.lastCar && this.streets.cars.includes(this.lastCar) && distance(this.player.pos,this.lastCar)<28 ? this.lastCar : undefined;
      if(reusable && isCombi(reusable)) {
        combi=reusable;
        this.player.enter(combi);
        this.graphics.reset(combi.yaw);
        this.graphics.tilt=.25;
      } else {
        const cabSpot:Pose={...cabPoint,y:this.world.height(cabPoint.x,cabPoint.z)};
        let spot=this.streets.findCarSpace(this.player.pos,this.nav.lane,reusable,1.8,false,dims);
        if(!spot && distance(this.player.pos,cabSpot)<30 && this.streets.clearCar(cabSpot,dims.reach,dims.width,reusable)) {
          spot=cabSpot;
        }
        if(!spot) return false;
        if(reusable && distance(reusable,spot)<5.5) {
          reusable.model.dispose();
          const idx=this.streets.cars.indexOf(reusable);
          if(idx>=0) this.streets.cars.splice(idx,1);
          if(this.lastCar===reusable) this.lastCar=undefined;
        }
        combi=this.streets.addCar(spot,COMBI_VARIANT,true);
        this.player.enter(combi);
        this.graphics.reset(combi.yaw);
        this.graphics.tilt=.25;
      }
    }
    if(!combi) return false;
    combi.pinned=true;
    this.combiCar=combi;
    this.lastCar=combi;
    this.jobs.setCab(combi);
    this.combi=new CombiShift(route,combi,this.graphics.root,this.world,this.models,{
      t:this.t,
      onNotify:(msg,ms)=>this.notify(msg,ms),
      onSpeak:line=>{if(this.talk.speaking||this.barrio?.busy)return false;this.talk.enqueue([line]);return true;},
      onDoorSound:()=>void this.ui.audio.play('door_open_2',.55,1.04),
      onFare:(amount)=>{
        this.ui.profile.money+=amount;
        this.ui.audio.cue('fare');
        this.hudTick=0;
      },
      onStopComplete:(served,next,boardedHere,fareHere)=>{
        void this.ui.audio.play('ui_checkpoint',.75);
        this.save();
        if(next) {
          const detail=boardedHere>0
            ? this.t(`${served.name} · +${boardedHere} pasaj. (+ S/ ${fareHere}) → ${next.name}`,
                     `${served.name} · +${boardedHere} riders (+ S/ ${fareHere}) → ${next.name}`)
            : this.t(`${served.name} listo → ${next.name}`,`${served.name} clear → ${next.name}`);
          this.notify(detail,3200);
        }
        this.hudTick=0;
      },
      onComplete:summary=>{
        this.ui.profile.money+=summary.bonus;
        void this.ui.audio.play('ui_cash_in_1',.88);
        this.cancelCombi(false);
        this.jobs.completeCombi();
        this.notify(this.t(
          `Turno ${summary.route.id} completo · ${summary.totalBoarded} pasaj. · + S/ ${summary.totalEarned}`,
          `Shift ${summary.route.id} complete · ${summary.totalBoarded} riders · + S/ ${summary.totalEarned}`
        ),5000);
        this.hudTick=0;
      },
    });
    void this.ui.audio.play('ui_objective');
    const lang=this.ui.es?0:1;
    this.notify(this.t(
      `${route.id} · ${route.name[lang]} · Detente en cada paradero`,
      `${route.id} · ${route.name[lang]} · Stop at each bus stop`
    ),3800);
    this.hudTick=0;
    return true;
  }
  private cancelCombi(announce=false) {
    if(this.combi) {
      this.combi.dispose();
      this.combi=undefined;
    }
    if(this.combiCar) {
      this.combiCar.pinned=false;
      this.combiCar=undefined;
    }
    if(announce) {
      this.notify(this.t('Turno de combi cancelado','Combi shift cancelled'),2600);
    }
    this.hudTick=0;
  }
  private heal() {
    if(this.player.health<=0) return;
    if(this.barrio?.kitchen.eating)return;
    if(this.player.health>=.999) {
      this.notify(this.t('Salud completa (100%)','Health full (100%)'),1800);
      return;
    }
    // Food in the backpack comes first: it is paid for and getting cold.
    const snack=!this.room&&this.barrio?.kitchen.best(1-this.player.health);
    if(snack) {
      this.barrio!.kitchen.fromBag(snack);
      this.notify(this.t('Comiendo: ','Eating: ')+this.barrio!.kitchen.name(snack),2200);
      this.hudTick=0;
      return;
    }
    if(this.healCooldown>0) {
      const s=Math.ceil(this.healCooldown);
      this.notify(this.t(`Botiquín listo en ${s} s`,`First aid ready in ${s}s`),1800);
      return;
    }
    const paid=this.ui.profile.money>=10;
    const cost=paid?10:0;
    const gain=this.player.heal(paid?.45:.30);
    if(gain<=0) return;
    if(cost>0) this.ui.profile.money-=cost;
    this.healCooldown=8;
    this.healFlash=.22;
    this.healFx.style.transition='none';
    this.healFx.style.opacity='.68';
    this.hud.flashHeal();
    this.ui.audio.cue('heal');
    const pct=Math.round(gain*100);
    this.notify(paid
      ? this.t(`Botiquín · +${pct}% salud (− S/ ${cost})`,`First aid · +${pct}% health (− S/ ${cost})`)
      : this.t(`Primeros auxilios · +${pct}% salud`,`Emergency aid · +${pct}% health`),2600);
    this.save();
    this.hudTick=0;
  }
  private switchWeapon() {
    if(this.player.car) {
      this.notify(this.t('Baja del vehículo para cambiar equipo','Exit vehicle to switch gear'),1800);
      return;
    }
    const id=this.player.cycleWeapon();
    const label=weaponLabel(id,this.ui.es,false);
    const extra=id==='pistol' ? ` (${this.player.ammo}/${this.player.reserve})` : '';
    this.notify(this.t('Equipo: ','Gear: ')+label+extra,2000);
    this.hudTick=0;
  }
  private reloadWeapon() {
    const res=this.player.reload();
    if(res==='started') this.notify(this.t('Recargando…','Reloading…'),900);
    else if(res==='full') this.notify(this.t('Cargador lleno','Magazine full'),1200);
    else if(res==='empty') this.notify(this.t('Sin munición','No ammunition'),1600);
    this.hudTick=0;
  }
  private projectTarget(target:TargetLock|null):MobileTargetMark|null {
    if(!target) return null;
    const v=this.projVec.set(target.x,target.y+1.15,target.z).project(this.graphics.camera);
    if(v.z<-1 || v.z>1) return null;
    const x=(v.x+1)*.5, y=(1-v.y)*.5;
    if(x<.03 || x>.97 || y<.05 || y>.93) return null;
    return {x,y,hostile:target.hostile,distance:target.distance};
  }
  private vehicle() {
    if(this.room){this.leaveRoom();return;}
    if(this.player.jumpHeight>.05)return;
    let c=this.player.car;
    if(c) {
      if(Math.abs(c.speed)>5) {this.notify(this.t('Frena antes de bajar','Slow down before getting out'));return;}
      if(!this.player.exit()) {this.notify(this.t('Mueve el auto para poder bajar','Move the car to make room'));return;}
      if(!c.temporary){this.lastCar=c;this.jobs.setCab(c);}
      this.graphics.reset(this.player.pos.yaw);
    } else {
      c=this.streets.nearest(this.player.pos);
      if(!c) {
        const target=this.streets.nearest(this.player.pos,7,true);
        if(target) {
          this.approach={car:target,remaining:2.8};
          return;
        }
        this.taxi();return;
      }
      if(c.trip?.kind==='car') this.crime();
      this.player.enter(c);
      this.graphics.reset(c.yaw);
      this.graphics.tilt=isCombi(c)?.25:.23;
      if(c.stunt)this.notify(desk.on?this.t('Mantén Espacio al avanzar para el caballito. ¡Suelta antes de caerte!','Hold Space while moving for a wheelie. Let go before you fall!'):
        this.t('Mantén Caballito al avanzar. ¡Suelta antes de caerte!','Hold Wheelie while moving. Let go before you fall!'),3600);
      else if(this.driveHelp&&!this.talk.speaking&&!this.cleanHud) {
        this.driveHelp=false;
        this.notify(desk.on?this.t('W acelera · S frena y retrocede · Espacio: freno de mano','W to drive · S to brake and reverse · Space: handbrake'):
          this.t('Gas para avanzar · Mantén Freno para Reversa (R)','Hold Gas to drive · Hold Brake for Reverse (R)'),desk.on?4500:3200);
      }
    }
    this.resetInput();this.hudTick=0;this.refresh();this.save();
  }
  // A tap from the footpath should work. Walk the last few metres using the
  // normal collision controller. A thumb movement cancels immediately.
  private approachCar(input:MobileInput,dt:number) {
    const path=this.approach;
    if(!path)return;
    const {car}=path, p=this.player.pos;
    if(input.x||input.y||!this.streets.cars.includes(car)||this.player.car||this.room) {
      this.approach=undefined;return;
    }
    if(gap(car,p.x,p.z)<.89 && this.streets.nearest(p)===car) {
      this.approach=undefined;this.vehicle();return;
    }
    if((path.remaining-=dt)<=0) {
      this.approach=undefined;
      this.notify(this.t('Acércate por otro lado','Approach the car from the other side'));return;
    }
    const a=this.graphics.yaw-aim(p,car);
    input.x=Math.sin(a)*.87;input.y=Math.cos(a)*.87;
  }
  private findDoor(p:Pose) {
    const store=this.world.collection;
    if(store&&byEntrance(p,store))return store;
    let best=2.55;
    let front;
    for(const b of this.world.buildingsNear(p.x,p.z,6)) {
      if(!b.door || b.use==='canopy')continue;
      const [i,t]=b.door, a=b.poly[i], e=b.poly[(i+1)%b.poly.length];
      if(!a||!e)continue;
      const x=a[0]+(e[0]-a[0])*t,z=a[1]+(e[1]-a[1])*t;
      const d=Math.hypot(x-p.x,z-p.z);
      if(d<best && Math.abs(this.world.height(x,z,p.y)-p.y)<2) {best=d;front=b;}
    }
    return front;
  }
  private framePlayer(){
    const p=this.player.pos,focus=this.graphics.first?this.room?.focus:undefined;
    this.graphics.reset(focus&&distance(p,focus)<2.7?aim(p,focus):p.yaw);
  }
  private async showCollection(){
    const room=this.room;
    if(!room?.collection||this.busy||this.dead||this.lost)return;
    this.freeze();this.busy=true;
    this.ui.loading(this.t('Abriendo la colección','Opening the collection'),.74);
    let failed=false;
    try{
      const {openShowroom}=await import('../collection/showroom');
      if(this.dead||this.lost||this.room!==room)return;
      this.ui.hide();
      await openShowroom(this.ui.es,this.events.signal,this.ui.profile.quality===0||!!this.ui.profile.batterySaver);
    }catch{
      failed=true;
    }finally{
      this.busy=false;
      if(!this.dead&&!this.lost&&this.room===room){
        this.resume();
        if(failed)this.notify(this.t('No se pudo abrir la colección. Inténtalo de nuevo.','The collection couldn’t open. Try again.'),3600);
      }
    }
  }
  /** Not in a chase, against the clock of a race or in a scene, where a new place on the road would be an advantage or break the scene. */
  private get mayFree(){
    return !!this.player.car&&!this.player.waiting&&!this.wanted&&!this.jobs.racing&&!this.online?.racing&&!this.director?.direct&&
      !this.barrio?.busy&&!this.barrio?.asking&&!this.barrio?.cooking&&!this.barrio?.passenger;
  }
  /** Puts a stuck car on the nearest lane, standing still and facing the way the traffic goes. */
  private async freeCar() {
    const car=this.player.car;
    if(!car||this.freeing)return;
    this.freeing=true;
    try {
      const lane=await this.nav.landing({...this.player.pos},true);
      if(this.dead||this.lost||this.busy||this.player.car!==car||!this.stuck.offer||!this.mayFree)return;
      const q=lane&&this.streets.freeSpot(car,lane,this.connected?this.companions?.markers:undefined);
      if(!q){this.notify(this.t('No hay sitio en la pista. Prueba otra vez en un momento o baja del carro.','No room on the road. Try again in a moment or get out of the car.'));return;}
      Object.assign(car,q,{tilt:0,speed:0});
      this.player.enter(car);
      this.stuck.clear();this.resetInput();
      this.graphics.reset(q.yaw);
      this.hudTick=0;this.save();
    } finally {this.freeing=false;}
  }
  private async use() {
    const p=this.player.pos;
    if(this.stuck.offer&&this.player.car){void this.freeCar();return;}
    if(this.room) {
      const action=this.room.use(p.x,p.z);
      if(action==='exit')this.leaveRoom();
      if(action==='collection')return this.showCollection();
      if(action==='rest'){
        this.player.health=1;this.player.resupply();this.ui.profile.hour=(this.ui.profile.hour+8)%24;
        this.hud.flashHeal();
        this.notify(this.t('Descansaste ocho horas','You rested for eight hours'));
      }
      if(action==='food') {
        if(!this.barrio){this.notify(this.t('La cocina está abriendo. Vuelve en un momento.','The kitchen is just opening. Come back in a moment.'));if(Number.isFinite(this.barrioAt))void this.openBarrio();return;}
        if(this.barrio.kitchen.eating)return;
        this.freeze();
        this.barrio.serve(this.room.detail,this.room.name,()=>this.resume());
        return;
      }
      if(action==='shop'){
        const cost=15;
        if(this.ui.profile.money<cost) this.notify(this.t('Te faltan soles','Not enough soles'));
        else{
          this.ui.profile.money-=cost;
          this.player.health=1;
          this.hud.flashHeal();
          void this.ui.audio.play('ui_cash_in_1');
          this.notify(this.t('Salud restaurada','Health restored')+'  ·  − S/ '+cost);
        }
      }
      if(action==='other')this.notify(this.room.detail || this.room.name,3300);
      return;
    }
    this.ahora?.used();
    if(this.barrio?.use()){this.hudTick=0;return;}
    if(this.player.car)return;
    if(this.activity.prompt && this.talk.speaking) {
      this.notify(desk.on?this.t('Haz clic para avanzar el diálogo','Click to skip ahead'):this.t('Toca el diálogo para avanzar','Tap the dialogue to skip ahead'));
      return;
    }
    if(this.activity.interact()||this.director?.active)return;
    const vSpot=this.roaming&&!this.connected&&!this.wanted&&!this.player.car&&!this.talk.speaking?vicioSpotNear(p):null;
    if(vSpot){
      const id=vSpot.id as VicioGameId;
      if(isSpotOpen(vSpot,this.ui.profile.hour)){void this.beginVicio(id);return;}
      this.freeze();
      this.ui.options(this.t(vSpot.es,vSpot.en),[
        {title:this.t('Esperar y jugar','Wait and play'),icon:'play',primary:true,action:()=>{if(vSpot.hours)this.ui.profile.hour=vSpot.hours[0]+.1;void this.beginVicio(id);}},
        {title:this.t('Volver','Back'),icon:'back',action:()=>this.resume()},
      ],()=>this.resume(),this.t(vSpot.placeEs,vSpot.placeEn));
      return;
    }
    const show=this.venue();
    if(show){
      if(open(show,this.ui.profile.hour))return this.beginConcert(show);
      this.freeze();
      this.ui.options(title(show,this.t),[
        {title:this.t('Ir a la función','Go to the show'),icon:'play',primary:true,action:()=>void this.beginConcert(show)},
        {title:this.t('Volver','Back'),icon:'back',action:()=>this.resume()},
      ],()=>this.resume(),venues[show].name+'  ·  '+hours(show,this.t));
      return;
    }
    const building=this.findDoor(p);
    if(!building)return;
    this.freeze();this.busy=true;
    this.ui.loading(this.t('Entrando','Going inside'),.65);
    try {
      const collection=building.kind==='collection';
      const module=collection?await import('./showroom/room'):undefined;
      if(this.dead||this.lost){this.busy=false;return;}
      const room=new Interior(this.graphics.scene,building,this.ui.es,module?.displayRoom(this.ui.es));
      this.barrio?.cancel();
      this.outside={...p};
      this.room=room;
      await Promise.race([room.ready.catch(()=>{}),new Promise(resolve=>setTimeout(resolve,1400))]);
      if(this.dead)return;
      if(room.collection){
        this.storeGear=this.player.weapon;this.player.gear('fists');
        this.hud.playLayer.dataset.collection='open';
      }
      this.graphics.room(true);
      this.player.reset(room.spawn);this.framePlayer();
      this.busy=false;this.resume();
      void this.ui.audio.play('door_open_2');
      this.notify(room.collection?this.t('Tienda 30 · Colección gratuita las 24 h','Shop 30 · Free collection, open 24/7'):room.name);
    } catch {
      this.busy=false;this.leaveRoom();this.resume();
      this.notify(this.t('Puerta cerrada','Door closed'));
    }
  }
  leaveRoom() {
    if(!this.room||!this.outside)return;
    if(this.storeGear){
      this.player.gear(this.storeGear);this.storeGear=undefined;
      delete this.hud.playLayer.dataset.collection;
    }
    this.room.dispose();this.room=undefined;this.graphics.room(false);
    this.player.reset({...this.outside,yaw:this.outside.yaw+Math.PI});
    this.outside=undefined;
    this.graphics.reset(this.player.pos.yaw);
    this.resetInput();this.hudTick=0;
    void this.ui.audio.play('door_open_2',.6,.9);
  }
  private harm=(damage:number)=>{
    if(!this.player.damage(damage))return;
    this.healthDelay=8;this.flash=.12;
    this.hit.style.transition='none';this.hit.style.opacity='.75';
    if(this.player.health>0 && this.player.health<=.72 && !this.healHinted && !this.cleanHud) {
      this.healHinted=true;
      this.notify(desk.on?this.t('Presiona G para usar botiquín','Press G for instant first aid'):this.t('Toca + Curar arriba para usar botiquín','Tap + Heal above for instant first aid'),2800);
    }
    if(this.player.health===0)this.defeat();
  };
  private crime=()=>{
    this.wanted=Math.min(this.wanted+1,3);this.crimeTime=16;
  };
  private defeat() {
    this.freeze();
    this.vicio?.dispose();this.vicio=undefined;
    this.barrio?.cancel();
    if(this.director?.active){this.director.retry();return;}
    this.ui.options(this.t('En el hospital','At the hospital'),[{
      title:this.t('Volver a Kennedy','Return to Kennedy'),icon:'pin',primary:true,action:()=>this.recover()
    }]);
  }
  recover(){void this.travel(startPoint.x,startPoint.z,true);}
  private async travel(x:number,z:number,reset=false,peer=false) {
    if(this.busy||this.dead||this.lost||!within(x,z))return false;
    if(this.director?.active){
      this.hud.showMap(false);
      this.notify(this.t('Pausa la historia en Misiones para viajar','Put the story on hold in Missions to travel'));
      return false;
    }
    if(!reset && this.online?.racing) {
      this.hud.showMap(false);
      this.notify(this.t('Termina el reto para viajar','Finish the challenge to fast travel'));
      return false;
    }
    if(!reset && navigator.onLine===false) {
      this.hud.showMap(false);
      this.notify(this.t('Reconéctate para viajar','Reconnect to fast travel'));return false;
    }
    this.freeze();this.busy=true;
    this.hud.showMap(false);
    this.leaveRoom();
    this.vicio?.dispose();this.vicio=undefined;
    this.barrio?.clear();
    const previous={...this.player.pos};
    const previousCar=this.player.car;
    this.ui.loading(this.t('Viajando por Lima','Travelling across Lima'),.24);
    await nextPaint();
    let arrived:Pose|null=null,networkError=false,faceWindow=false;
    try {
      await this.world.focus(x,z);
      const front=reset||previousCar?null:this.barrio?.front(x,z);
      if(front)arrived=this.safe(front.x,front.z,aim(front,{x,z}));
      arrived??=this.safe(x,z,reset?startPoint.yaw:previous.yaw);
      // This map pin lies on the pavement below the window (on the glass in older maps).
      // Leave room to see the sign and keep the visit action within reach.
      const shop=this.world.collection;
      if(shop&&arrived&&!previousCar&&!reset&&!peer&&!this.connected&&this.jobs.name==='roam'
        &&distance({x,z},shop)<3.6) {
        const q=this.safe(shop.x+Math.sin(shop.angle)*3.25,shop.z+Math.cos(shop.angle)*3.25,
          shop.angle+Math.PI,shop.y);
        if(q&&byEntrance(q,shop)&&distance(q,shop)<3.75&&distance(q,shop)>2.2) {
          q.yaw=aim(q,shop);
          arrived=q;faceWindow=true;
        }
      }
      // If a friend is at the destination, prefer standing beside them on
      // the same surface. Keep the original landing if all four sides fail.
      if(peer && !previousCar && arrived) {
        const angle=distance(previous,arrived)>1?aim(previous,arrived):previous.yaw;
        for(const turn of [.45,-.45,1.52,-1.52]) {
          const yaw=angle+turn;
          const q=this.safe(arrived.x-Math.sin(yaw)*2.4,arrived.z-Math.cos(yaw)*2.4,yaw,arrived.y);
          if(!q || Math.abs(q.y-arrived.y)>.65 || distance(q,arrived)<1.5 || distance(q,arrived)>2.95 ||
            this.world.blocked((q.x+arrived.x)/2,(q.z+arrived.z)/2,.25,arrived.y))continue;
          q.yaw=aim(q,arrived);
          arrived=q;
          break;
        }
      }
    } catch {networkError=true;}
    if(this.dead)return false;
    if(!arrived) {
      if(reset&&this.player.health<=0){
        this.busy=false;
        this.defeat();
        this.notify(this.t('No se pudo cargar Kennedy. Vuelve a intentarlo.','Kennedy couldn’t load. Try again.'));
        return false;
      }
      await this.recoverCity(previous,networkError?this.t('Sin conexión. Vuelve a intentarlo.','Connection lost. Try again.'):
        this.t('Elige otro punto en tierra','Choose another spot on land'));
      return false;
    }
    this.ui.loading(this.t('Llegando','Arriving'),.9);
    const lane=previousCar&&!reset ? await this.nav.landing(arrived) : undefined;
    if(this.dead)return false;
    this.companions?.clearWaypoint();
    this.nav.reset();if(reset||this.jobs.name!=='story')this.talk.clear();
    const ended=this.jobs.warp();
    this.streets.clear(reset?undefined:previousCar);
    this.player.car=undefined;
    this.lastCar=undefined;
    this.player.reset(arrived);
    if(reset){
      this.player.health=1;this.player.energy=0;this.player.resupply();this.wanted=0;this.crimeTime=0;this.healCooldown=0;this.jobs.cancel();
      this.startCab();
    } else if(previousCar) {
      const car=previousCar;
      const onRoad=lane && this.streets.findCarSpace(arrived,lane,car,0,true);
      const q=onRoad || (this.streets.clearCar(arrived,car.model.length*.3,car.model.width*.48,car)?arrived:
        this.streets.findCarSpace(arrived,undefined,car,0));
      if(q) {
        Object.assign(car,q,{tilt:0});
        this.player.enter(car);
      } else this.streets.clear();
    } else if(distance(arrived,cabPoint)<25) this.startCab();
    this.graphics.reset(this.player.pos.yaw+(peer&&!previousCar ? .42 : 0));
    if(faceWindow)this.graphics.tilt=this.graphics.first?-.24:-.17;
    this.busy=false;this.resume();
    this.save();
    if(ended)this.notify(this.t('Viaje rápido · turno terminado','Fast travel ended the shift'));
    else if(!reset&&previousCar&&!this.player.car)this.notify(this.t('Sin espacio para el auto · llegaste a pie','No room for the car · arrived on foot'));
    return true;
  }
  private action=(a:MobileAction)=>{
    if(this.busy || this.dead || this.paused || this.map || this.lost)return;
    if(this.concert)return;
    if(this.barrio?.cooking&&a!=='pause'&&a!=='camera')return;
    if(this.barrio?.passenger&&!['use','pause','map','camera','mission','jump','ahora'].includes(a))return;
    if(a!=='camera')this.approach=undefined;
    if(this.room?.collection&&(a==='attack'||a==='weapon'||a==='reload'||a==='heal'||a==='jump'))return;
    if(this.director?.active&&this.director.action(a))return;
    switch(a) {
      case 'pause':this.suspend();break;
      case 'map':this.openMap();break;
      case 'mission':this.missions();break;
      case 'ahora':this.ahora?.ask();this.hudTick=0;break;
      case 'vehicle':this.vehicle();break;
      case 'use':void this.use();break;
      case 'jump':this.player.jump();break;
      case 'attack': {
        const res=this.player.attack(this.graphics.yaw,!!this.room);
        if(res.empty) this.notify(this.t('Sin munición','No ammunition'),1600);
        else if(res.reloading) this.notify(this.t('Recargando…','Reloading…'),900);
        this.hudTick=0;
        break;
      }
      case 'weapon':this.switchWeapon();break;
      case 'reload':this.reloadWeapon();break;
      case 'heal':this.heal();break;
      case 'camera':this.graphics.first=!this.graphics.first;this.framePlayer();break;
      case 'horn':if(this.player.car)this.streets.signal();void this.ui.audio.play('horn_taxi_1',.62,isCombi(this.player.car)?.82:1);break;
    }
  };
  /** What the line at the top says, and the place it means. */
  private get aim() {
    const meeting=this.meeting,{barrio,activity,ahora}=this;
    return {text:this.speaker?.name??meeting?.name??barrio?.goal??ahora?.goal??activity.goal,
      target:this.speaker?null:meeting??barrio?.target??(ahora?ahora.place(activity.target):activity.target)};
  }
  /** The chapter the story stands in, for the pause menu. */
  get told(){const n=this.ui.profile.chapter+1;return !this.ui.invite&&this.ui.profile.plan==='story'&&!this.director?.active&&n<=CHAPTERS.length?chapterLine(n,true):null;}
  /** "Empezar la historia" on the title. */
  tellStory() {
    if(this.activity.name==='roam'&&!this.dead&&!this.lost)this.jobs.tell();
  }
  /** Whoever comes back to the story after a while. */
  private async recap() {
    const {profile}=this.ui,n=profile.chapter;
    if(!profile.resumed||profile.plan!=='story'||!n||this.cleanHud||this.ui.invite)return;
    try {
      const {recap}=await import('../game/ahora/recap'),text=recap('m'+String(n).padStart(2,'0'));
      if(text&&!this.dead&&!this.paused&&this.hud.canNotify&&!this.talk.speaking)this.notify(this.t('Antes: ','Previously: ')+this.t(text.es,text.en),9000);
    } catch { /* The story goes on without it. */ }
  }
  missions() {
    if(this.busy||this.dead)return;
    this.freeze();this.activity.menu();
  }
  async beginVicio(id:VicioGameId) {
    if(this.busy||this.dead||this.lost||this.vicio||this.concert||this.ui.invite)return;
    if(this.connected||this.online?.racing){
      this.resume();this.notify(this.t('Sal de la sala para jugar este minijuego.','Leave the online room to play this minigame.'));return;
    }
    if(this.director?.active){
      this.resume();this.notify(this.t('Pausa la historia en Misiones para jugar.','Pause the story in Missions to play.'));return;
    }
    this.freeze();this.busy=true;
    this.barrio?.clear();
    try{
      const {MobileVicioSession}=await import('./vicio/play');
      if(this.dead||this.lost){this.busy=false;return;}
      this.ui.hide();
      this.vicio=new MobileVicioSession(id,{
        ui:this.ui,
        save:()=>this.save(),
        exit:()=>this.endVicio(),
        night:()=>this.graphics.day<.6,
      });
      this.busy=false;
    }catch(error){
      if(this.dead)return;
      console.warn('Mobile vicio',error);
      this.busy=false;this.endVicio();
      this.notify(this.t('No se pudo abrir el minijuego.','Could not open the minigame.'),3200);
    }
  }
  endVicio() {
    if(this.vicio){this.vicio.dispose();this.vicio=undefined;}
    if(!this.dead&&!this.busy)this.resume();
  }
  openGames(back:()=>void) {
    if(this.busy||this.dead)return;
    openMobileGamesMenu(
      this.ui,
      this.outside??this.player.pos,
      this.ui.profile.hour,
      (x,z)=>{ this.resume(); void this.travel(x,z); },
      id=>{ void this.beginConcert(id); },
      back,
    );
  }
  openOnline() {
    this.vicio?.dispose();this.vicio=undefined;
    this.barrio?.cancel();
    this.resume();
    if(!this.paused)this.online?.open();
  }
  openMap() {
    if(this.busy||this.dead)return;
    this.ui.hide();this.hud.setVisible(true);
    this.refresh();this.hud.showMap(true);
  }
  private onMap(open:boolean) {
    this.map=open;
    if(this.busy||this.dead)return;
    if(open)this.freeze(true);else this.resume();
  }
  private freeze(keepHud=false) {
    cancelAnimationFrame(this.frame);
    this.paused=true;
    this.concert?.freeze();
    this.vicio?.freeze();
    this.resetInput();
    this.barrio?.suspend(true);
    this.hud?.setVisible(keepHud);
    this.talk?.suspend(true);
    this.ui.audio.set(this.ui.profile.sound,true);
    this.save();
  }
  suspend() {
    if(this.dead || this.busy || !this.loaded || this.paused)return;
    this.freeze();this.pauseMenu();
  }
  private pauseMenu() {
    if(this.concert)this.concert.menu(()=>this.resume());
    else this.ui.pause(this);
  }
  resume() {
    if(this.dead||this.busy||this.lost||!this.loaded)return;
    if(document.hidden) {this.freeze();this.pauseMenu();return;}
    if(this.vicio){this.ui.hide();this.paused=false;this.vicio.resume();return;}
    // Build the optional texture behind the loading screen or pause menu.
    if(this.ui.profile.potholes&&!this.concert)this.potholes?.prepare();
    this.ui.hide();this.hud.setVisible(!this.concert);
    this.barrio?.suspend(false);
    this.map=this.paused=false;
    this.resetInput();this.graphics.requestResize();
    this.ui.audio.set(this.ui.profile.sound,false);
    this.last=0;this.hudTick=0;
    if(this.concert)this.concert.resume();
    else {this.talk.suspend(false);this.refresh();}
    cancelAnimationFrame(this.frame);
    this.frame=requestAnimationFrame(this.tick);
    if(this.concert)return;
    this.warnIfBlocked();
    if(!this.recapped){this.recapped=true;void this.recap();}
    if(this.firstStart) {
      this.firstStart=false;
      if(!this.cleanHud) {
        const own=activeOwn(this.ui.profile);
        if(own) {
          const hook=OWN_ORIGINS[own.origin].hook;
          this.notify(`${ownLabel(own)} · ${this.t(hook.es,hook.en)}`,5600);
        }
      }
    }
    if(this.ownFallback && !this.cleanHud){
      this.ownFallback=false;
      this.notify(this.t('No se pudo cargar tu personaje elegido. Se usará un modelo temporal.','Couldn’t load your chosen body. Using a temporary model.'),4000);
    }
    if(this.leadFallback && !this.cleanHud){
      this.leadFallback=false;
      this.notify(this.t('No se pudo cargar a Teo. Se usará un modelo temporal.','Teo couldn’t load. Using a temporary model.'),4000);
    }
  }
  private warnIfBlocked() {
    if(this.sessionOnly&&!this.paused&&!this.saveWarning&&!this.cleanHud) {
      this.notify(this.t('No se puede guardar. Si cierras esta pestaña, pierdes los cambios.',
        'Saving blocked. Closing this tab loses your changes.'),5500);
      this.saveWarning=true;
      this.firstStart=false;
    }
  }
  save() {
    if(!this.loaded||this.dead||this.busy)return;
    const {x,y,z,yaw}=this.outside??this.director?.safePose??this.barrio?.safePose??this.player.pos;
    Object.assign(this.ui.profile,{x,z,yaw,level:y,vehicle:this.player.car?.temporary?undefined:this.player.car?.variant,resumed:true});
    this.sessionOnly=!storeProfile(this.ui.profile);
    this.saveAt=this.age+9;
    if(this.ui.invite||this.sessionOnly){
      this.warnIfBlocked();
      return false;
    }
    this.saveWarning=false;
    this.savedAt=new Date();
    return true;
  }
  private resetInput() {
    this.approach=undefined;
    this.keys.clear();this.hud?.reset();this.barrio?.release(); Object.assign(this.control,zeroInput);
  }
  private readInput() {
    const touch=this.hud.input, keys=this.keys,c=this.control;
    const axis=(a:string,b:string)=>Number(keys.has(a))-Number(keys.has(b));
    c.x=clamp(touch.x+axis('KeyD','KeyA')+axis('ArrowRight','ArrowLeft'),-1,1);
    c.y=clamp(touch.y+axis('KeyW','KeyS')+axis('ArrowUp','ArrowDown'),-1,1);
    c.gas=Math.max(touch.gas,c.y);
    c.brake=Math.max(touch.brake,-c.y);
    c.handbrake=touch.handbrake||keys.has('Space');
    this.graphics.pan(touch.lookX,touch.lookY);
    touch.lookX=touch.lookY=0;
    if(this.barrio?.asking||this.barrio?.cooking||this.barrio?.passenger){c.x=c.y=c.gas=0;c.brake=c.handbrake?1:0;}
    return c;
  }
  private listen(canvas:HTMLCanvasElement) {
    const {signal}=this.events;
    const resize=()=>{
      this.resetInput();this.concert?.release();
      this.graphics.requestResize();
    };
    // WebKit can dispatch resize before applying viewport units. The canvas
    // content box is authoritative even if the window misses the last event.
    const viewport=new ResizeObserver(resize);
    viewport.observe(canvas);
    signal.addEventListener('abort',()=>viewport.disconnect(),{once:true});
    window.addEventListener('resize',resize,{signal});
    window.addEventListener('offline',()=>this.nav?.offline(),{signal});
    window.addEventListener('online',()=>{this.nav?.online();this.ui.audio.online();if(Number.isFinite(this.barrioAt)){this.barrioDelay=30;this.barrioAt=this.age;}},{signal});
    window.visualViewport?.addEventListener('resize',resize,{signal});
    window.addEventListener('blur',()=>{this.resetInput();this.concert?.release();},{signal});
    window.addEventListener('keydown',e=>{
      if(!this.loaded||this.busy||this.dead)return;
      if(this.map && (e.code==='Escape'||e.code==='KeyM')){if(!e.repeat)this.hud.showMap(false);return;}
      if(this.paused||this.map||e.ctrlKey||e.metaKey||e.altKey)return;
      if(this.concert){
        if(e.target instanceof HTMLButtonElement&&(e.code==='Enter'||e.code==='Space'))return;
        if(this.concert.key(e.code,e.repeat))e.preventDefault();
        return;
      }
      if(this.barrio?.asking&&e.code!=='Escape') {
        if(this.barrio.key(e.code))e.preventDefault();
        return;
      }
      const a=e.code==='Space'&&!this.player.car?'jump':actions[e.code];
      if(!a&&!/^(Key[WASD]|Space|Arrow\w+)$/.test(e.code))return;
      e.preventDefault();this.keys.add(e.code);
      if(!e.repeat&&a)this.action(a);
    },{signal});
    window.addEventListener('keyup',e=>{this.keys.delete(e.code);this.barrio?.up(e.code);this.concert?.up(e.code);},{signal});
    const scheduleLost=()=>{
      clearTimeout(this.lostTimer);
      if(document.hidden||!this.lost||this.dead)return;
      this.lostTimer=window.setTimeout(()=>{if(this.lost&&!this.dead&&!document.hidden)this.ui.failure(true);},6500);
    };
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&this.lost)scheduleLost();},{signal});
    window.addEventListener('pointerdown',()=>this.ui.audio.touch(),{signal,passive:true});
    canvas.addEventListener('webglcontextlost',e=>{
      e.preventDefault();this.lost=true;
      if(this.map)this.hud.showMap(false);
      this.freeze();
      this.ui.loading(this.t('Recuperando los gráficos','Restoring graphics'),.42);
      scheduleLost();
    },{signal});
    canvas.addEventListener('webglcontextrestored',()=>{
      clearTimeout(this.lostTimer);this.lostTimer=0;
      this.lost=false;this.graphics.requestResize(true);
      if(this.loaded&&!this.busy){if(this.player.health<=0)this.defeat();else this.pauseMenu();}
    },{signal});
  }
  private guideText(use:string|null=null):string|null {
    if(this.cleanHud || this.room || this.talk.speaking || this.barrio?.asking) return null;
    if(this.director?.active&&this.director.guide)return this.director.guide;
    if(this.player.car && this.player.reverseState==='active') {
      return desk.on?this.t('Reversa activa · suelta S para parar','Reversing · release S to stop'):this.t('Reversa activa (R) · suelta Freno para parar','Reversing (R) · release Brake to stop');
    }
    if(this.combi) {
      const st=this.combi.status;
      if(!isCombi(this.player.car)) return this.t('Sube a tu combi para continuar el turno','Get back in your combi to continue');
      if(st.boarding) return st.atFinal
        ? this.t('Pasajeros bajando en paradero final…','Passengers alighting at final stop…')
        : this.t(`Subiendo pasajeros (${st.boardedHere}/${st.totalHere})…`,`Boarding passengers (${st.boardedHere}/${st.totalHere})…`);
      if(st.inBay) return this.t('Frena por completo para abrir la puerta','Come to a full stop to open the door');
      return null;
    }
    // Not across the button of a cart that offers food
    // Said once when health gets low and once more when it gets very low. After that the bright button says it.
    const weak=this.player.health<=.2?2:this.player.health<=.45?1:0;
    if(this.player.health>.6||this.player.health<=0)this.weakTold=0;
    if(weak>this.weakTold&&this.healCooldown<=0&&!this.barrio?.prompt){this.weakTold=weak;this.weakUntil=this.age+6;}
    if(weak&&this.age<this.weakUntil&&this.healCooldown<=0&&!this.barrio?.prompt) {
      return desk.on?this.t('Salud baja · presiona G','Low health · press G'):this.t('Salud baja · toca + Curar arriba','Low health · tap + Heal above');
    }
    // The first steps, one lesson at a time and only until it has been done.
    if(!this.director?.active&&!this.barrio?.busy&&!this.wanted) {
      const lesson=this.ahora?.guide(use);
      if(lesson)return lesson;
    }
    // Movement, not an extra button. Never cover a conversation or launch cue.
    if(!this.player.car&&!this.director?.active&&!this.barrio?.busy&&!this.speaker&&!this.wanted) {
      const profile=this.ui.profile;
      if(!profile.runHint&&this.age>1&&Math.hypot(this.hud.input.x,this.hud.input.y)>.15&&this.player.speed>.25){
        this.runUntil=this.age+5;
        profile.runHint=true;
      }
      if(this.age<this.runUntil)return this.t('Para correr, lleva la palanca al borde','Push the stick to the edge to run');
    }
    // One message at a time: the smell of a cart waits for the lines above, stands four seconds and leaves the place to those that stay.
    const smell=!use&&!this.speaker&&!this.wanted&&this.hud.canNotify?this.barrio?.smell():null;
    if(smell)return smell;
    const music=this.venue(16);
    if(music)return invitation(music,this.t);
    // Never across the sign of the joke cart (antojos)
    // Nor from the driver's seat: nobody plays from there.
    if(this.roaming&&!this.player.car&&!this.barrio?.busy)return mobileProximityGuide(this.player.pos.x,this.player.pos.z,this.ui.profile.hour,this.ui.es);
    return null;
  }
  private refresh() {
    const layer=this.hud.playLayer;
    layer.classList.toggle('mh-passenger',!!this.barrio?.passenger);
    layer.classList.toggle('mh-cooking',!!this.barrio?.cooking);
    const p=this.player, pos=this.outside??p.pos,indoor=this.room;
    const activity=this.activity;
    this.door=!indoor&&!p.car&&!this.director?.active?this.findDoor(p.pos):undefined;
    const concert=this.venue();
    const vSpot=this.roaming&&!this.connected&&!this.wanted&&!p.car&&!this.talk.speaking?vicioSpotNear(p.pos):null;
    const use=indoor?indoor.prompt(p.pos.x,p.pos.z):this.stuck.offer?this.t('Sacar el carro','Free the car'):this.barrio?.prompt??(this.talk.speaking?null:
      activity.prompt || (vSpot?vicioSpotPrompt(vSpot,this.ui.profile.hour,this.ui.es):concert?invitation(concert,this.t):this.door?.kind==='collection'?this.t('Entrar · Zoladi Perú','Visit Zoladi Perú'):this.door?this.t('Entrar','Enter'):null));
    if(distance(this.lastZone,pos)>18) {
      const zone=this.hud.district(pos);
      if(zone){this.district=zone;this.lastZone={x:pos.x,z:pos.z};}
    }
    const street=indoor?.name||this.nav.street||this.district;
    const aim=this.aim, peers=this.connected&&this.roaming?this.companions?.markers:undefined;
    const weaponAmmo=p.weapon==='pistol'?(p.reloading?'…':`${p.ammo}/${p.reserve}`):undefined;
    const ranged=WEAPON_RANGE[p.weapon].ranged;
    const combat:MobileCombatState|null=!indoor&&!p.car&&!this.director?.active&&!this.barrio?.asking&&!this.barrio?.cooking&&!this.barrio?.passenger&&(ranged||p.hitTimer>0||p.weapon==='bat'||!!this.barrio?.busy) ? {
      reticle:ranged,
      style:p.weapon==='pistol'?'pistol':p.weapon==='stun'?'stun':'melee',
      spread:clamp(p.bloom+clamp(p.speed/6,0,1)*.35,0,1),
      mag:p.ammo,
      magSize:PISTOL_MAG,
      reserve:p.reserve,
      reloading:p.reloading,
      reloadProgress:p.reloadProgress,
      advice:p.ammoState,
      lock:this.projectTarget(p.peekTarget(this.graphics.yaw,false)),
      hitSeq:p.hitSeq,
      hitKind:p.hitKind,
      hitActive:p.hitTimer>0,
    } : null;
    this.hud.update({
      x:pos.x,z:pos.z,yaw:p.pos.yaw,cam:this.graphics.yaw,hp:p.health,energy:p.energy,money:this.ui.profile.money,
      time:clock(this.ui.profile.hour),street,zone:indoor?.collection?'Centro Latino':pos.y<12?'Costa Verde':this.district,inside:!!indoor,
      driving:!!p.car,speed:p.speed,wanted:this.wanted,
      objective:aim.text,target:aim.target,
      bearing:indoor||this.combi?null:this.ahora?.bearing(aim.target),
      ahora:this.cleanHud||indoor||this.combi||this.director?.active||this.barrio?.asking||this.barrio?.busy||this.barrio?.cooking||this.barrio?.passenger?null:this.ahora?.button,
      markers:[...(peers??[]),...this.jobs.markers,...(this.barrio?.markers??[]),...mobileActivityMarkers(this.ui.profile,this.ui.es)],route:this.nav.route,use,
      canEnter:!indoor&&!p.car&&!!this.streets.nearest(p.pos,7),
      combi:this.combi?.status ?? null,
      motorbike:!!p.car?.stunt,reverseState:p.reverseState,
      healCooldown:this.healCooldown,
      healCost:this.ui.profile.money>=10?10:0,
      weapon:{id:p.weapon,label:weaponLabel(p.weapon,this.ui.es,true),ammo:weaponAmmo},
      combat,
      guide:concert?null:this.guideText(use),teach:this.ahora?.teach,
    });
  }
  private step(dt:number) {
    const prof=this.ui.profile,g=this.graphics,p=this.player;
    const director=this.director?.active?this.director:undefined;
    this.age+=dt;
    prof.hour=(prof.hour+dt/95)%24;
    const weather=prof.weather;
    if(director&&weather==='auto')prof.weather=director.weather;
    g.light(dt);
    if(director)prof.weather=weather;
    this.models.setSun(g.sun.position,g.day);
    this.healthDelay-=dt;
    this.healCooldown=Math.max(0,this.healCooldown-dt);
    if(this.healthDelay<0&&p.health>0&&p.health<1)p.health=Math.min(1,p.health+dt*.028);
    if(this.flash>0 && (this.flash-=dt)<=0) {this.hit.style.transition='';this.hit.style.opacity='0';}
    if(this.healFlash>0 && (this.healFlash-=dt)<=0) {this.healFx.style.transition='';this.healFx.style.opacity='0';}
    if(this.wanted>0&&(this.crimeTime-=dt)<=0){this.wanted--;this.crimeTime=12;}
    const input=this.readInput(),mode=this.room?this.roomBlock:director?.wall;
    if(this.speaker && (!this.talk.speaking||p.car||this.room||distance(p.pos,this.speaker)>9))this.speaker=undefined;
    if((!this.speaker&&!director?.framing&&!this.barrio?.asking)||input.x||input.y)g.releaseSubject();
    this.approachCar(input,dt);
    if(!director?.fly(dt,input))p.step(dt,input,g.yaw,g.day<.6,mode);
    this.stuck.step(dt,p.pos,(input.gas>.3||input.brake>.3)&&!input.handbrake,this.mayFree,!!p.car&&Math.abs(p.car.speed)<1&&hillside((x,z,y)=>this.world.height(x,z,y),p.car));
    if(this.room){this.room.update(dt);this.barrio?.kitchen.update(dt);this.barrio?.hold.update();}
    else {
      this.signals?.step(dt);
      this.streets.trafficPreset=trafficPreset(prof.traffic);
      this.world.setQuality(g.detail);
      this.world.update(p.pos.x,p.pos.z,dt);
      this.signals?.show(this.world);
      this.combi?.update(dt,p.pos,p.car,g.day<.6);
      const activity=this.activity;
      activity.update(dt);
      this.ahora?.update(dt);
      // The cart somebody has just picked in the list goes first, as in the line at the top: never the parked taxi.
      const next=this.barrio?.craving??activity.target;
      const target=this.meeting??(this.ahora?this.ahora.place(next):next);
      // A pursuit target moves every frame. Follow its direct marker without
      // invalidating the street worker's route and traffic requests.
      this.nav.step(dt,p.pos,!!p.car,director?.direct?null:target);
      this.streets.update(p.pos,p.car,dt,g.day<.6,this.wanted,this.harm,this.crime,g.detail===0);
      if(p.health<=0)return;
      const pitOn=prof.potholes===true;
      if(pitOn&&this.potholes&&!this.potholes.count&&!this.potholesLoading&&this.age>=this.potholesRetryAt){
        this.potholesLoading=true;
        void loadPotholes().then(buf=>{
          if(buf&&!this.dead)this.potholes?.load(buf);
          else this.potholesRetryAt=this.age+5;
        }).catch(()=>{this.potholesRetryAt=this.age+15;}).finally(()=>{this.potholesLoading=false;});
      }
      this.potholes?.sync(pitOn,this.jobs.name==='race'||this.jobs.name==='taxi'||!!this.online?.racing||!!director,p.pos);
      this.potholes?.stepPlayer(p.car,dt,this.ui.audio);

      if(this.barrio)this.barrio.update(dt,this.roaming&&!this.connected&&!this.ui.invite,!director&&!this.combi,this.wanted>0);
      else if(this.age>this.barrioAt&&!director&&navigator.onLine!==false)void this.openBarrio();
      if(this.roaming&&!this.cleanHud&&!this.talk.speaking)this.vicioHints.step(dt,!!p.car,g.stats().wet,this.ui.es,(t,ms)=>this.notify(t,ms));
      if(p.health<=0)return;
      // A short-range invitation uses the usual street ring. It never
      // replaces a mission, a friend or the route in the navigation worker.
      const music=target&&target!==this.ahora?.target?undefined:this.venue(16);
      this.stage.update(dt,p.pos,this.barrio?.target??(music?venues[music]:target),activity.beat,this.speaker);
      if(p.waiting&&this.nextHint<this.age) {this.notify(this.t('Cargando la siguiente cuadra…','Loading the next block…'),1100);this.nextHint=this.age+3;}
    }
    const passenger=!!this.barrio?.passenger;
    const aiming=!passenger&&!director&&!this.barrio?.asking&&WEAPON_RANGE[p.weapon].ranged;
    const visible=g.follow(p.pos,p.jumpHeight,!!p.car,p.speed,this.world,dt,director?.cameraWall??mode,isCombi(p.car),aiming,passenger);
    director?.flight?.view();
    if(!this.room)this.streets.clearLens(g.camera.position,p.car);
    p.model.root.visible=(visible||!!director?.flight)&&(!p.car||!!p.car.stunt);
    if(p.car)p.car.model.root.visible=visible;
    this.ui.audio.radio.hour=prof.hour;
    this.ui.audio.update(dt,Math.abs(p.speed),!!p.car,!p.car&&p.jumpHeight<.04&&p.speed>.5,p.pos.y<14,g.day<.5,p.skid,!!this.wanted,!!this.room,
      p.car,this.streets.cars,p.pos,g.first,g.detail===0,input.gas);
    this.talk.update(dt);
    // Confirm the first ordinary autosave without interrupting the opening,
    // a conversation, a timed job, or an urgent warning.
    if(this.age>=this.saveAt&&this.save()&&!this.saveShown&&this.age>=9&&this.roaming&&
       !this.cleanHud&&!this.wanted&&!this.barrio?.busy&&!this.talk.speaking&&this.hud.canNotify) {
      this.saveShown=true;
      this.notify(this.t('Ubicación y dinero guardados · También puedes guardar en Pausa',
        'Position and money saved · Save options in Pause'),3200);
    }
    if((this.hudTick-=dt)<=0) {this.refresh();this.hudTick=.06;}
  }
  private tick=(now:number)=>{
    if(this.dead||this.paused||this.lost)return;
    // Always paint once after start, travel or resume. A 60 Hz placeholder
    // delta fails the 30 fps cap forever when no frame has run yet.
    const interval=1000/(this.ui.profile.batterySaver?30:60);
    if(this.last && now+1<this.nextFrame){
      this.frame=requestAnimationFrame(this.tick);return;
    }
    const elapsed=this.last?(now-this.last)*.001:interval*.001;
    this.nextFrame=(this.last && now-this.nextFrame<interval ? this.nextFrame : now)+interval;
    this.last=now;
    try {
      const dt=clamp(elapsed,.001,.085);
      this.graphics.beginFrame(Math.min(elapsed,.25));
      if(this.concert)this.concert.draw(dt);
      else{
        this.step(dt);
        this.online?.frame(dt);
        if(!this.connected||!this.roaming)this.companions?.clear();
        this.graphics.draw();
        if(this.loaded&&!this.busy&&!this.paused&&!this.map&&this.player.health>0&&!this.director?.framing&&!this.barrio?.asking&&!this.barrio?.cooking&&!this.barrio?.passenger)
          (globalThis as any).cuenta?.(this.connected||this.ui.invite?3:this.director?.active||this.jobs.name==='story'?1:2);
      }
      if(!this.paused)this.frame=requestAnimationFrame(this.tick);
    } catch(error) {
      console.error('Mobile frame',error);
      if(this.concert){void this.endConcert(true);return;}
      this.freeze();this.ui.failure();
    }
  };
  dispose() {
    if(this.dead)return;
    clearTimeout(this.lostTimer);
    this.dead=true;cancelAnimationFrame(this.frame);this.events.abort();
    this.concert?.dispose();
    this.vicio?.dispose();this.vicio=undefined;
    this.online?.dispose();
    this.director?.dispose();
    this.cancelCombi(false);
    this.barrio?.dispose();
    this.signals?.dispose();
    this.potholes?.dispose();
    this.player?.dispose();
    this.nav?.dispose();this.talk?.dispose();this.hud?.dispose();this.hit.remove();this.healFx.remove();
    this.room?.dispose();this.ahora?.dispose();this.stage?.dispose();this.world?.dispose();this.models?.dispose();this.graphics?.dispose();
  }
}
