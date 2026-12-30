import { markers as shows } from './concert/guide';
import { chapters, type Beat, type Chapter, type Speech } from './story';
import type { MobileMarker } from './hud';
import type { Phone, MenuAction } from './entry';
import type { Driver } from './player';
import { distance, type Car } from './streets';
import { desk } from './hud/desk';
import { combiRoutes, isCombi, nearestCombiRoute, type CombiStatus, type TransitRoute } from './transit';

const marker=(name:string,x:number,z:number,kind:MobileMarker['kind']='place'):MobileMarker=>({x,z,name,kind});
const stands=[
  marker('Parque Kennedy',-160.07,-47.96,'park'),
  marker('Huaca Pucllana',-494.98,-1068.64),
  marker('Malecón Cisneros',-863.74,500.36),
  marker('Av. José Larco',-111.15,1011.87),
  marker('Mercado',324.7,-364.08,'shop'),
  marker('Faro La Marina',-1181.55,202.86),
  marker('Malecón de la Reserva',-159.1,1089.35),
  marker('Costa Verde',-791.96,878.25),
  marker('Calle Cantuarias',68.95,3.22),
  marker('Av. Del Ejército',-1880.04,-630.04),
  marker('Calle Tarapacá',-352.13,-968.52,'food'),
  marker('Parque del Amor',-797.68,598.26,'park')
];
const sights=[
  marker('Parque Kennedy',-60,-10,'park'),marker('Faro La Marina',-1228.3,253.37),marker('Costa Verde',-791.96,878.25),
  marker('Huaca Pucllana',-497,-1118.5),marker('Larcomar',-174.93,1141.9),marker('Parque del Amor',-827.43,611.77,'park'),
  marker('Puente Villena Rey',-752.6,673),marker('Mercado N.° 1 de Surquillo',325.77,-377.9,'shop')
];
const checkpoint=(m:MobileMarker, objective:string, kind:Beat['kind']='stop',radius=14):Beat=>({
  x:m.x,z:m.z,name:m.name,objective,kind,radius
});
const time=(n:number)=>Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0');
type Mode='story'|'taxi'|'combi'|'race'|'tour';

export interface JobEvents {
  save:()=>void;
  silence:()=>void;
  food?:(back:()=>void)=>MenuAction[];
  face?:(target:Beat)=>void;
  startCombi?:(route:TransitRoute)=>boolean;
  cancelCombi?:(announce?:boolean)=>void;
  combiStatus?:()=>CombiStatus|null;
  combiTarget?:()=>MobileMarker|null;
  combiMarkers?:()=>MobileMarker[];
}

export class Jobs {
  private list:Chapter[];
  private mode?:Mode;
  private current?:Chapter;
  private index=0;
  private storyId=0;
  private timer=0;
  private elapsed=0;
  private stamp=0;
  private hold=0;
  private welcome=true;
  private hint?:MobileMarker;
  private beacons:MobileMarker[]=[];
  private display:MobileMarker|null=null;
  constructor(private ui:Phone,private player:Driver,private announce:(text:string,ms?:number)=>void,
    private sayLines:(lines:Speech[])=>void,private resume:()=>void,private pause:()=>void,private requestTaxi:()=>void,
    private events?:JobEvents) {
    this.list=chapters(ui.es,ui.profile.justice);
    this.beacons=[...sights, ...stands.filter(a=>!sights.some(b=>a.name===b.name))];
    if(!ui.invite)this.beacons.push(...shows);
    const {active,stage}=ui.profile;
    if(active>=0 && active<=ui.profile.chapter && this.list[active]?.steps[stage]) {
      this.mode='story';this.current=this.list[active];this.index=stage;this.storyId=active;this.welcome=false;
    }
  }
  get markers(){
    if(this.mode==='combi') {
      const stops=this.events?.combiMarkers?.();
      if(stops?.length) return [...stops,...this.beacons];
    }
    return this.beacons;
  }
  get beat(){return this.current?.steps[this.index];}
  get target(){return this.display;}
  /** Somebody went for a walk: the taxi of the first minute is no longer the thing to do. */
  stroll(){this.welcome=false;}
  get name(){return this.mode||'roam';}
  /** The clock of a race is running. The drive to its start does not count. */
  get racing(){return this.mode==='race'&&this.timer>0;}
  get stage(){
    if(this.mode==='combi') return this.events?.combiStatus?.()?.stopIndex ?? 0;
    return this.index;
  }
  get goal() {
    const t=this.ui.say;
    if(this.mode==='combi') {
      const st=this.events?.combiStatus?.();
      if(!st) return t('Turno de combi','Combi shift');
      if(!isCombi(this.player.car)) return t('Sube a tu combi','Get in your combi');
      if(st.boarding) {
        return st.atFinal
          ? t('Bajada final · ','Final drop-off · ')+st.stopName
          : t('Subiendo ','Boarding ')+st.boardedHere+'/'+st.totalHere+' · S/ '+st.earnedFare;
      }
      if(st.inBay) return t('Detente en ','Stop at ')+st.stopName;
      return `${st.routeId} (${st.stopIndex+1}/${st.stopCount}) · ${st.stopName}`;
    }
    const b=this.beat;
    if(!b) {
      if(!this.welcome||!this.display)return this.upcoming?t('Sigue: ','Next: ')+this.upcoming.title:t('Misiones','Missions');
      return distance(this.display,this.player.pos)>8 ? t('Ve a tu taxi','Walk to your taxi') : desk.on ? t('Presiona F para subir','Press F to get in') : t('Toca el botón del auto','Tap the car button');
    }
    if(this.needsCab && !this.player.car) return t('Sube a un auto','Get in a car');
    const d=distance(this.player.pos,b);
    if(d<(b.radius??8) && this.player.car && ['foot','use'].includes(b.kind)) return t('Baja del auto','Get out of the car');
    if(d<(b.radius??14) && this.player.car && b.kind==='stop') return t('Detén el auto','Stop the car');
    if(this.mode==='race' && this.timer>0) return time(this.timer)+'  ·  '+b.objective;
    return b.objective;
  }
  /** The chapter that comes next for whoever follows the story. */
  get upcoming():Chapter|undefined{const p=this.ui.profile;return !this.mode&&!this.ui.invite&&p.plan==='story'?this.list[p.chapter]:undefined;}
  /** Start, or go on with, the story. */
  tell() {
    if(this.mode==='story'||this.ui.invite)return;
    const id=Math.min(this.ui.profile.chapter,this.list.length-1),chapter=this.list[id];
    if(chapter){this.storyId=id;this.start('story',chapter);}
  }
  get needsCab(){const k=this.beat?.kind;return k==='drive'||k==='stop'||k==='board';}
  get prompt() {
    const b=this.beat;
    return b && b.kind==='use' && !this.player.car && distance(this.player.pos,b)<(b.radius??5) ?
      b.use||this.ui.say('Revisar','Inspect'):null;
  }
  interact(){
    if(!this.prompt)return false;
    const decision=this.beat?.choice;
    if(!decision){this.advance();return true;}
    this.pause();
    const settle=(justice:boolean)=>{
      this.ui.profile.justice=justice;
      this.list=chapters(this.ui.es,justice);
      this.current=this.list[this.storyId];
      this.resume();this.advance();
    };
    this.ui.options(decision.title,[
      {title:decision.save,action:()=>settle(false)},
      {title:decision.justice,action:()=>settle(true)}
    ],this.resume);
    return true;
  }
  setCab(car?:Car,requested=false) {
    if(requested && !this.current && this.mode!=='combi')this.welcome=true;
    this.hint=car?marker(isCombi(car)?'Rutero':'Viejito',car.x,car.z,'car'):undefined;
  }
  completeCombi() {
    if(this.mode!=='combi') return;
    this.mode=undefined;
    this.display=null;
    this.ui.profile.combiShifts++;
    this.events?.save();
  }
  private progress() {
    if(this.mode!=='story')return;
    this.ui.profile.active=this.storyId;this.ui.profile.stage=this.index;
    this.events?.save();
  }
  private start(mode:Mode,item:Chapter) {
    this.events?.silence();this.cancel();this.current=item;this.mode=mode;
    this.index=this.timer=this.elapsed=0;this.hold=.35;
    if(!this.needsCab&&this.beat)this.events?.face?.(this.beat);
    if(mode==='story'){this.ui.profile.plan='story';this.progress();}else this.events?.save();
    this.resume();
    if(this.needsCab&&!this.player.car)this.requestTaxi();
    this.announce(item.title+'  ·  '+item.brief,3700);
    void this.ui.audio.play('ui_objective');
  }
  private startCombi(route:TransitRoute) {
    this.events?.silence();
    this.cancel();
    if(!this.events?.startCombi?.(route)) {
      this.resume();
      this.announce(this.ui.say('Acércate a una avenida para sacar la combi','Move near a street to launch the combi'),3000);
      return;
    }
    this.mode='combi';
    this.welcome=false;
    this.events?.save();
    this.resume();
  }
  private combiMenu() {
    const t=this.ui.say, lang=this.ui.es?0:1, p=this.player.pos;
    const routes=combiRoutes();
    const nearest=nearestCombiRoute(p,this.ui.profile.combiShifts);
    const ordered=[nearest,...routes.filter(r=>r.id!==nearest.id)];
    const items:MenuAction[]=ordered.map((r,i)=>{
      const first=r.stops[0];
      const d=Math.round(distance(p,first));
      const distLabel=d<1000?`${d} m`:`${(d/1000).toFixed(1)} km`;
      return {
        title:(i===0?t('Iniciar · ','Start · '):'')+`${r.id}  ${r.name[lang]}`,
        detail:t(
          `${r.stops.length} paraderos · 1.º ${first.name} (${distLabel}) · S/ ${r.fare}/pasaj. + S/ ${r.bonus}`,
          `${r.stops.length} stops · 1st ${first.name} (${distLabel}) · S/ ${r.fare}/rider + S/ ${r.bonus}`
        ),
        icon:'combi' as const,
        primary:i===0,
        action:()=>this.startCombi(r),
      };
    });
    this.ui.options(
      t('Turno de combi','Combi shift'),
      items,
      ()=>this.menu(),
      t('Conduce la combi Andamio Rutero por paraderos reales. Detente en cada paradero para subir pasajeros y cobrar pasaje.',
        'Drive the Andamio Rutero combi between real bus stops. Stop at each bay to board passengers and collect fares.')
    );
  }
  private advance() {
    const b=this.beat;
    if(!b||!this.current)return;
    if(b.lines?.length)this.sayLines(b.lines);
    this.index++;this.hold=.7;
    if(this.mode==='race' && this.index===1) this.timer=180;
    if(this.index<this.current.steps.length) {
      this.progress();
      void this.ui.audio.play('ui_checkpoint');
      if(this.needsCab && !this.player.car) this.requestTaxi();
      return;
    }
    const {profile:p}=this.ui;
    const reward=this.current.reward;
    p.money+=reward;
    let msg=this.current.title+'   + S/ '+reward;
    if(this.mode==='story') p.chapter=Math.max(p.chapter,this.storyId+1);
    if(this.mode==='taxi')p.shifts++;
    if(this.mode==='tour')p.stamps|=1<<this.stamp;
    if(this.mode==='race') {
      const score=Math.max(1,Math.round(this.elapsed));
      if(!p.best||score<p.best)p.best=score;
      msg=time(score)+'   ·   '+msg;
    }
    this.cancel();
    this.events?.save();
    void this.ui.audio.play('ui_cash_in_1');
    this.announce(msg,4800);
  }
  private taxi() {
    const t=this.ui.say,p=this.player.pos,id=this.ui.profile.shifts;
    const origin=stands.reduce((a,b)=>distance(p,a)<distance(p,b)?a:b);
    const candidates=stands.filter(a=>distance(origin,a)>350 && distance(origin,a)<1800);
    const dest=candidates[id%candidates.length] || stands[1];
    const pickup=checkpoint(origin,t('Recoge al pasajero','Pick up the passenger'));
    pickup.actor=2+(id*7)%11;
    const reward=Math.round(16+distance(origin,dest)*.021);
    this.start('taxi',{title:t('Turno de taxi','Taxi shift'),brief:origin.name+' → '+dest.name,reward,
      steps:[pickup,checkpoint(dest,t('Llévalo a ','Drive to ')+dest.name)]});
  }
  private tour() {
    const t=this.ui.say;
    const items=sights.map((a,i)=>({a,i})).sort((a,b)=>distance(this.player.pos,a.a)-distance(this.player.pos,b.a));
    const next=items.find(({i})=>!(this.ui.profile.stamps & (1<<i))) || items[0];
    this.stamp=next.i;
    this.start('tour',{title:t('Postales','Postcards'),brief:next.a.name,reward:12,steps:[{
      ...checkpoint(next.a,t('Visita ','Visit ')+next.a.name,'use',21),use:t('Sellar postal','Stamp postcard')
    }]});
  }
  private race() {
    const t=this.ui.say;
    const order=[5,2,11,6,3,0];
    this.start('race',{title:t('Contrarreloj','Time trial'),brief:t('Del faro a Kennedy · 3 min','Lighthouse to Kennedy · 3 min'),reward:120,
      steps:order.map((n,i)=>checkpoint(stands[n],i?t('Puerta ','Gate ')+i+' / '+(order.length-1):t('Ve a la salida','Drive to the start'),'drive',i?23:18))});
  }
  private story() {
    const t=this.ui.say,p=this.ui.profile;
    const available=this.list.slice(0,p.chapter+1).map((c,i)=>({
      title:String(i+1).padStart(2,'0')+'   '+c.title,detail:c.brief,icon:'job' as const,
      action:()=>{this.storyId=i;this.start('story',c);}
    })).reverse();
    this.ui.options(t('Historia','Story'),available,()=>this.menu(),t('Capítulos completados','Chapters completed')+'  '+Math.min(p.chapter,this.list.length)+' / '+this.list.length);
  }
  menu() {
    const t=this.ui.say,p=this.ui.profile;
    const items:MenuAction[]=[];
    if(this.mode==='combi') {
      const st=this.events?.combiStatus?.();
      items.push({title:t('Continuar','Continue')+'  ·  '+(st?`${st.routeId} ${st.stopName}`:t('Turno de combi','Combi shift')),action:this.resume,icon:'play',primary:true});
      items.push({title:t('Cancelar turno de combi','Cancel combi shift'),icon:'back',action:()=>{this.events?.silence();this.cancel(true);this.events?.save();this.resume();}});
    } else if(this.current) {
      items.push({title:t('Continuar','Continue')+'  ·  '+this.current.title,action:this.resume,icon:'play',primary:true});
      items.push({title:t('Dejar misión','End mission'),action:()=>{this.events?.silence();if(this.mode==='story')delete this.ui.profile.plan;this.cancel();this.events?.save();this.resume();},icon:'back'});
    }
    if(this.list.length)items.push({title:t('Historia','Story'),detail:this.list[Math.min(this.list.length-1,p.chapter)].title,
      icon:'job',action:()=>this.story()});
    if(!this.ui.invite)items.push(this.ui.personajes(()=>this.menu()),this.ui.concerts(()=>this.menu()),...(this.events?.food?.(()=>this.menu())??[]));
    items.push({
      title:t('Turno de combi','Combi shift'),
      detail:t('Paraderos reales · ','Real stops · ')+(p.combiShifts?`${p.combiShifts} ${t('turnos','shifts')}`:t('Andamio Rutero','Andamio Rutero')),
      icon:'combi',
      action:()=>this.combiMenu(),
    });
    items.push({title:t('Turno de taxi','Taxi shift'),detail:t('Carreras completadas','Fares completed')+'   '+p.shifts,icon:'taxi',action:()=>this.taxi()});
    items.push({title:t('Contrarreloj','Time trial'),detail:p.best?t('Récord   ','Best   ')+time(p.best):t('Del faro a Kennedy','Lighthouse to Kennedy'),icon:'flag',action:()=>this.race()});
    items.push({title:t('Postales','Postcards'),detail:sights.filter((_,i)=>(p.stamps&(1<<i))!==0).length+' / '+sights.length+'  ·  '+t('Recorre Lima','Explore Lima'),icon:'pin',action:()=>this.tour()});
    if(!this.current && this.mode!=='combi') items.push({title:t('Exploración libre','Free roam'),icon:'world',action:()=>{delete this.ui.profile.plan;this.cancel();this.events?.save();this.resume();}});
    this.ui.options(t('Misiones','Missions'),items,this.resume,this.current||this.mode==='combi'?this.goal:'');
  }
  cancel(announceCombi=false) {
    if(this.mode==='combi') this.events?.cancelCombi?.(announceCombi);
    this.current=undefined;this.mode=undefined;this.timer=0;this.index=0;this.welcome=false;
    this.ui.profile.active=-1;this.ui.profile.stage=0;
    this.display=null;
  }
  warp() {
    this.welcome=false;
    this.setCab(undefined);
    if(this.mode==='combi'||this.mode==='taxi'||this.mode==='race'&&this.timer>0){this.cancel();return true;}
    return false;
  }
  update(dt:number) {
    const p=this.player.pos,car=this.player.car;
    this.hold-=dt;
    if(car || this.hint&&distance(p,this.hint)>50)this.welcome=false;
    if(this.mode==='combi') {
      if(!isCombi(car) && this.hint) this.display=this.hint;
      else this.display=this.events?.combiTarget?.() ?? null;
      return;
    }
    const b=this.beat;
    if(!b) {this.display=this.welcome ? this.hint??null:null;return;}
    if(this.timer>0) {
      this.timer-=dt;this.elapsed+=dt;
      if(this.timer<=0){this.announce(this.ui.say('Se acabó el tiempo','Time is up'));this.cancel();return;}
    }
    const taxi=this.needsCab&&!car&&this.hint;
    if (taxi) this.display=taxi;
    else if (this.display?.x!==b.x||this.display?.z!==b.z||this.display.name!==b.name) this.display=marker(b.name,b.x,b.z,'mission');
    if(this.hold>0||b.kind==='use')return;
    const near=distance(p,b)<(b.radius??(this.needsCab?14:6));
    if(b.kind==='board' ? !!car : near && (b.kind==='reach' || (b.kind==='foot' && !car) || !!car && (b.kind==='drive'||b.kind==='stop'&&Math.abs(car.speed)<1.4))) this.advance();
  }
}
