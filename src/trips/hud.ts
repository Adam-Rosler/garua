import { TouchInput } from '../mobile/hud/input';
import { type MobileAction, type MobileInput, formatDistance } from '../mobile/hud/types';
import { button, make, icon } from './entry';
import { clock, type Ride } from './data';

export type Action=MobileAction|'reset'|'restart'|'audio'|'radio';
const keys:Record<string,Action>={Escape:'pause',KeyM:'map',KeyF:'vehicle',KeyC:'camera',KeyE:'use',KeyH:'horn',KeyR:'reset',KeyT:'restart',KeyV:'heal',KeyQ:'weapon',KeyX:'attack',KeyB:'radio',KeyP:'pause',KeyN:'audio'};
const downKeys=['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','ShiftLeft','ShiftRight'];
export class TripHUD {
  readonly layer=make('div','tr-interface');
  readonly mini=make('canvas','tr-mini');
  readonly pad=make('div','tr-pad');
  readonly map=make('button','tr-mini-wrap');
  readonly subtitle=make('div','tr-line');
  readonly objective=make('div','tr-target');
  readonly dash=make('div','tr-dashboard');
  readonly notification=make('div','tr-toast');
  readonly prompt=make('button','tr-use');
  private actions=new Map<string,HTMLButtonElement>();
  private heading=make('strong','tr-heading');
  private subhead=make('span','tr-sub');
  private health=make('i','tr-health');
  private speed=make('b','tr-speed');
  private time=make('span','tr-time');
  private extra=make('span','tr-extra');
  private road=make('span','tr-place');
  private cue=make('span','tr-cue');
  private keyboard=make('aside','tr-keys');
  private mode='';
  private keys=new Set<string>();
  private touch:TouchInput;
  private toast=0;private until=0;
  private controller=new AbortController();
  private pause=false;
  private driving=true;
  private lastTip='';
  private autoHide=10;
  constructor(readonly root:HTMLElement,readonly es:boolean,readonly ride:Ride,readonly action:(key:Action)=>void,phone:boolean){
    const t=(a:string,b:string)=>es?a:b;
    const signal=this.controller.signal;
    root.classList.add('tr-ingame');
    root.classList.toggle('tr-touch',phone||navigator.maxTouchPoints>0);
    root.setAttribute('aria-label',ride.name);
    const strip=make('div','tr-instruments');
    const circular=(k:Action,glyph:string,desc:string,extra='')=>{
      const b=make('button','tr-btn '+extra);
      b.dataset.action=k;b.type='button';b.title=desc;b.setAttribute('aria-label',desc);b.append(icon(glyph));
      this.actions.set(k,b);return b;
    };
    const direct=(k:Action,glyph:string,desc:string)=>{
      const b=circular(k,glyph,desc);
      b.onclick=()=>action(k);return b;
    };
    strip.append(direct('camera','camera',t('Cambiar cámara','Switch camera')),direct('audio','sound',t('Sonido','Sound')),direct('pause','pause',t('Pausa','Pause')));
    this.mini.width=this.mini.height=320;
    this.map.title=t('Mapa y viajes','Map & travel');
    this.map.setAttribute('aria-label',this.map.title);this.map.onclick=()=>action('map');
    this.map.append(this.mini,icon('map'));
    const health=make('div','tr-health-track');health.append(this.health);
    const inset=make('aside','tr-inset');
    inset.append(this.map,health,this.road);
    const block=make('div','tr-turn');
    block.append(this.cue);
    const text=make('div','tr-target-copy');
    text.append(this.heading,this.subhead);
    this.objective.append(block,text);
    const display=make('div','tr-meter');display.append(this.speed,make('span','','km/h'));
    this.dash.append(display,this.time,this.extra);
    const thumb=make('div','mh-stick');thumb.append(make('div','mh-thumb'));
    const pedals=make('div','tr-pedals');
    const pedal=(key:string,glyph:string,label:string)=>{
      const b=make('button','tr-foot');b.type='button';b.dataset.action=key;b.setAttribute('aria-label',label);b.append(icon(glyph));return b;
    };
    pedals.append(pedal('brake','brake',t('Freno y reversa','Brake and reverse')),pedal('gas','gas',t('Acelerar','Accelerate')));
    const aux=make('div','tr-aux');
    aux.append(circular('vehicle','exit',t('Subir o bajar','Enter or exit vehicle')),circular('horn','sound',t('Bocina','Horn')),
      circular('jump','jump',t('Saltar','Jump')),circular('heal','cross',t('Curar','Heal')),
      circular('weapon','weapon',t('Cambiar arma','Switch weapon')),circular('attack','attack',t('Atacar','Attack')));
    this.pad.append(thumb,pedals,aux);
    this.prompt.onclick=()=>action('use');
    this.prompt.hidden=this.notification.hidden=this.subtitle.hidden=true;
    this.notification.setAttribute('role','status');
    this.subtitle.setAttribute('aria-live','polite');
    this.layer.append(this.pad,inset,this.objective,strip,this.dash,this.keyboard,this.notification,this.subtitle,this.prompt);
    root.append(this.layer);
    this.touch=new TouchInput(this.pad,key=>action(key),signal);
    window.addEventListener('keydown',e=>{
      if(e.ctrlKey||e.metaKey||e.altKey||e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement)return;
      if(this.pause){if(!e.repeat&&(e.code==='Escape'||e.code==='KeyM'))action(e.code==='KeyM'?'map':'pause');return;}
      const a=keys[e.code];
      if(!a&&!downKeys.includes(e.code)&&e.code!=='Enter')return;
      e.preventDefault();
      if(e.repeat)return;
      if(e.code==='Space'&&!this.driving)action('jump');
      else if(e.code==='Enter')action('use');
      else if(a)action(a);
      else this.keys.add(e.code);
    },{signal});
    window.addEventListener('keyup',e=>this.keys.delete(e.code),{signal});
    window.addEventListener('blur',()=>this.reset(),{signal});
    this.setMode(true,false);
  }
  setMode(driving:boolean,inside:boolean){
    const mode=inside?'inside':driving?'car':'foot';
    if(this.mode===mode)return;
    this.mode=mode;this.driving=driving;
    this.touch.setDriving(driving);
    this.layer.dataset.mode=mode;
    this.keyboard.replaceChildren();
    const t=(s:string,e:string)=>this.es?s:e;
    const entries=inside?[['WASD',t('Caminar','Move')],['E',t('Usar','Use')],['Esc',t('Pausa','Pause')]]:
      driving?[['WASD',t('Conducir','Drive')],['S',t('Frenar / reversa','Brake / reverse')],['F',t('Bajar','Exit')],['M',t('Mapa','Map')],['R',t('Volver','Recover')]]:
      [['WASD',t('Mover','Move')],['F',t('Subir','Ride')],['E',t('Entrar','Enter')],['Q',t('Arma','Weapon')],['V',t('Curar','Heal')]];
    for(const [code,label]of entries){const item=make('span','',label);item.prepend(make('kbd','',code));this.keyboard.append(item);}
    this.autoHide=10;this.keyboard.hidden=false;
    this.actions.get('vehicle')!.replaceChildren(icon(driving?'exit':'wheel'));
  }
  sound(active:boolean){this.actions.get('audio')!.replaceChildren(icon(active?'sound':'mute'));}
  input():MobileInput {
    const t=this.touch.input;
    const held=(a:string,b:string)=>Number(this.keys.has(a)||this.keys.has(b));
    const forward=held('KeyW','ArrowUp'),back=held('KeyS','ArrowDown');
    const c={...t,x:t.x||held('KeyD','ArrowRight')-held('KeyA','ArrowLeft'),y:t.y||forward-back,
      gas:t.gas||forward,brake:t.brake||back,handbrake:t.handbrake||this.keys.has('Space')};
    t.lookX=t.lookY=0;return c;
  }
  freeze(v:boolean){this.pause=v;this.layer.hidden=v;this.reset();}
  reset(){this.touch.reset();this.keys.clear();}
  tell(message:string,seconds=2.6){this.notification.textContent=message;this.notification.hidden=false;this.toast=seconds;}
  speak(name:string,text:string,duration:number) {
    const who=make('b','',name);this.subtitle.replaceChildren(who,document.createTextNode(text));
    this.subtitle.hidden=false;this.until=duration;
  }
  stopSpeech(){this.subtitle.hidden=true;this.until=0;}
  meter(road:string,extra:string){
    if(this.road.textContent!==road)this.road.textContent=road;
    if(this.extra.textContent!==extra)this.extra.textContent=extra;
  }
  update(dt:number,speed:number,reverse:boolean,elapsed:number,hp:number,stage:number,left:number,corner:number,next:number,off:number,diff:number,tip:string,waiting:boolean){
    if(this.toast>0&&(this.toast-=dt)<=0)this.notification.hidden=true;
    if(this.until>0&&(this.until-=dt)<=0)this.subtitle.hidden=true;
    if(this.autoHide>0&&(this.autoHide-=dt)<=0)this.keyboard.hidden=true;
    const t=(s:string,e:string)=>this.es?s:e;
    const set=(el:HTMLElement,s:string)=>{if(el.textContent!==s)el.textContent=s;};
    set(this.speed,(reverse?'R ':'')+Math.round(Math.abs(speed)*3.6));
    this.health.style.transform='scaleX('+Math.max(0,hp)+')';
    set(this.time,clock(elapsed));
    set(this.heading,stage>3?this.ride.name:this.ride.stops[stage]);
    let desc=stage>3?t('Modo libre','Free roam'):waiting?t('Frena en la parada','Brake at the stop'):
      off>24?t('Vuelve a la ruta','Rejoin the route'):corner?((corner>0?t('Derecha','Right'):t('Izquierda','Left'))+' · '+formatDistance(next,this.es)):formatDistance(left,this.es);
    if(stage<=3)desc=stage+'/3   ·   '+desc;
    set(this.subhead,desc);
    set(this.cue,stage>3?'✓':waiting?'P':corner&&off<24?corner>0?'↱':'↰':'↑');
    this.cue.style.transform='rotate('+(stage>3||waiting||corner&&off<24?0:diff)+'rad)';
    if(tip!==this.lastTip){this.prompt.textContent=tip;this.prompt.hidden=!tip;this.lastTip=tip;}
  }
  dispose(){this.controller.abort();this.reset();this.layer.remove();}
}
