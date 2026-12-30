import {TARGET,type Command,type Sparring} from '../../game/acts/sparring';
import type {City} from './scene';

type Key='back'|'step'|'guard'|'jab'|'hook'|'leave';
const keys:Record<string,Key>={KeyA:'back',ArrowLeft:'back',KeyS:'back',ArrowDown:'back',KeyD:'step',ArrowRight:'step',KeyW:'step',ArrowUp:'step',Space:'guard',KeyJ:'jab',KeyF:'jab',KeyE:'hook',KeyK:'hook',KeyQ:'leave',Backspace:'leave'};
const calls={
  go:['¡Box!','Box!'],back:['¡Cúbrete!','Guard!'],counter:['¡Contraataca!  +2','Counter!  +2'],step:['Acércate','Step in'],
  blocked:['Bloqueo · Cambia de mano','Blocked · Switch hands'],change:['Cambia de mano','Switch hands'],double:['¡Dos puntos!','Two points!'],
  scored:['¡Punto para ti!','Your point!'],rival:['Punto de Luna','Luna scores'],miss:['Fuera de alcance','Out of reach'],open:['¡Ahora!','Strike now!'],
} as const;
/** Thumb controls and score of the friendly bout. They stand where the usual
 * ones were: steps on the left, fists on the right, both reachable at once. */
export class Pad {
  private root=document.createElement('section');
  private held=new Map<number|string,Key>();
  private punch?:'jab'|'hook';
  private buttons={} as Record<Key,HTMLButtonElement>;
  private score:{digits:HTMLElement;ticks:HTMLElement[]}[]=[];
  private clock=document.createElement('time');
  private call=document.createElement('p');
  private shown='';
  left=false;
  constructor(private c:City) {
    const {root}=this,t=c.ui.say,el=(tag:string,cls:string,...kids:(Node|string)[])=>{const e=document.createElement(tag);e.className=cls;e.append(...kids);return e;};
    root.className='ph-bout';
    root.setAttribute('aria-label',t('Boxeo con Luna','Boxing with Luna'));
    const corner=(name:string)=>{
      const digits=el('strong',''),ticks=Array.from({length:TARGET},()=>el('i',''));
      this.score.push({digits,ticks});
      return el('div','ph-corner',el('b','',name),digits,el('span','',...ticks));
    };
    this.call.setAttribute('role','status');
    const button=(id:Key,label:string)=>{
      const b=this.buttons[id]=document.createElement('button');
      b.type='button';b.textContent=label;b.dataset.key=id;
      const down=(e:PointerEvent)=>{e.preventDefault();b.setPointerCapture?.(e.pointerId);this.press(e.pointerId,id);};
      const up=(e:PointerEvent)=>this.lift(e.pointerId);
      b.addEventListener('pointerdown',down);
      for(const k of ['pointerup','pointercancel','lostpointercapture'] as const)b.addEventListener(k,up);
      // A screen reader has no pointer: one activation is one short press.
      b.addEventListener('click',e=>{if(!e.detail)this.tap(id);});
      return b;
    };
    root.append(
      el('header','',corner(c.playerName?.() ?? (c.lead()==='teo'?'Teo':'Maca')),this.clock,corner('Luna')),this.call,
      el('div','ph-steps',button('back',t('Atrás','Back')),button('step',t('Avanza','Step in'))),
      el('div','ph-fists',button('guard',t('Guardia','Guard')),button('jab',t('Directo','Jab')),button('hook',t('Gancho','Hook'))),
      button('leave',t('Salir','Leave')));
    c.ui.view.append(root);
    c.play.dataset.ask='bout';c.ui.view.dataset.ask='bout';
  }
  private press(from:number|string,id:Key) {
    this.held.set(from,id);
    this.buttons[id].dataset.down='';
    if(id==='jab'||id==='hook')this.punch=id;
    if(id==='leave')this.left=true;
  }
  private lift(from:number|string) {
    const id=this.held.get(from);
    this.held.delete(from);
    if(id&&![...this.held.values()].includes(id))delete this.buttons[id].dataset.down;
  }
  private tap(id:Key){this.press('tap',id);if(id!=='guard')this.lift('tap');}
  key(code:string,down:boolean){const id=keys[code];if(!id)return false;if(down&&!this.held.has(code))this.press(code,id);else if(!down)this.lift(code);return true;}
  release(){for(const k of [...this.held.keys()])this.lift(k);this.punch=undefined;}
  hide(on:boolean){this.root.hidden=on;if(on)this.release();}
  /** What the thumbs want this frame. A punch counts once. */
  read():Command {
    const on=[...this.held.values()],{punch}=this;
    this.punch=undefined;
    return {walk:Number(on.includes('step'))-Number(on.includes('back')),guard:on.includes('guard'),punch};
  }
  draw(fight:Sparring,countdown:number) {
    const s=Math.ceil(fight.time),call=countdown>0?'n'+Math.ceil(countdown):fight.call,key=[fight.me.score,fight.rival.score,s,call].join();
    if(key===this.shown)return;
    this.shown=key;
    [fight.me.score,fight.rival.score].forEach((n,i)=>{this.score[i].digits.textContent=String(n);this.score[i].ticks.forEach((t,k)=>{if(k<n)t.dataset.on='';else delete t.dataset.on;});});
    this.clock.textContent='0:'+String(s).padStart(2,'0');
    const t=this.c.ui.say;
    this.call.dataset.call=countdown>0?'intro':call;
    this.call.textContent=countdown>0?t('Bloquea al último instante: tu contraataque vale doble.','Block at the last moment: your counter scores double.')+'  '+Math.ceil(countdown):t(calls[fight.call][0],calls[fight.call][1]);
  }
  close() {
    this.root.remove();this.held.clear();
    delete this.c.play.dataset.ask;delete this.c.ui.view.dataset.ask;
  }
}
