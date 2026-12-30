import {button,el,type Phone} from '../entry';
import {HIGH,LOW,clamp,colours,labels,names,pads,type Check,type Concert} from '../../game/live/rock/show';
import {BEAT,SET,type Round,type Voice} from '../../game/live/pena/score';
import {card,credits,guest} from '../../game/live/rock/real';
import {caption,presented,type Member} from '../../game/live/rock/players';
import {venues,type VenueId} from './guide';
import './desk.css';

type Control={id:string;label:string;hot?:boolean;off?:boolean};
type Handlers={tap(id:string,key:string):void;up(key:string):void;level(db:number):void};
const set=(node:HTMLElement,text:string)=>{if(node.textContent!==text)node.textContent=text;};
const pct=(n:number)=>n.toFixed(2)+'%';

export class Desk{
  private root=el('div','gig');
  private panel=el('section','gig-panel');
  private top=el('header','gig-top');
  private tag=el('span','gig-tag');
  private note=el('span','gig-note');
  private score=el('b','gig-score');
  private label=el('strong','gig-label');
  private meter=el('input','gig-fader');
  private trim=el('div','gig-trim');
  private bar=el('i','gig-beam');
  private actions=el('div','gig-actions');
  private who=el('div','gig-who');
  private shown?:Member;
  private notes:HTMLElement[]=[];
  private resize:ResizeObserver;
  private t;
  height=0;
  constructor(ui:Phone,id:VenueId,private handlers:Handlers){
    const t=this.t=ui.say;
    const pause=button(t('Pausa','Pause'),()=>handlers.tap('pause','button'),undefined,'gig-pause');
    pause.dataset.press='pause';pause.prepend(el('i',''));
    this.tag.textContent=venues[id].name;
    this.top.append(this.tag,pause);
    this.who.hidden=true;
    this.root.append(this.top,this.who,this.panel);
    this.root.dataset.venue=id;
    this.panel.setAttribute('aria-label',venues[id].name);
    this.label.setAttribute('aria-live','polite');
    this.meter.type='range';this.meter.step='.1';
    this.meter.setAttribute('aria-label',t('Nivel en decibeles','Level in decibels'));
    this.meter.oninput=()=>handlers.level(this.meter.valueAsNumber);
    this.trim.append(this.meter);
    this.resize=new ResizeObserver(()=>this.height=this.panel.offsetHeight);
    this.resize.observe(this.panel);ui.view.append(this.root);
  }
  private buttons(items:Control[]){
    this.actions.replaceChildren(...items.map(({id,label,hot,off})=>{
      const btn=el('button',hot?'gig-primary':'',label);
      btn.type='button';btn.dataset.press=id;btn.disabled=!!off;
      const hit=/^(up|down|spot|crowd|jets|clap|bass|edge)$/.test(id);
      if(hit){
        // Score the rising edge immediately. A compatibility click on lift
        // must never score another note or reach the next screen.
        btn.addEventListener('pointerdown',e=>{
          if(e.button!==0)return;
          e.preventDefault();
          try{btn.setPointerCapture(e.pointerId);}catch{}
          this.handlers.tap(id,String(e.pointerId));
        });
        const up=(e:PointerEvent)=>this.handlers.up(String(e.pointerId));
        btn.addEventListener('pointerup',up);btn.addEventListener('pointercancel',up);
        btn.addEventListener('lostpointercapture',up);
      }
      btn.onclick=e=>{
        if(hit&&e.detail!==0)return;
        this.handlers.tap(id,'button');
        this.handlers.up('button');
      };
      return btn;
    }));
  }
  private mount(kind:string,...items:HTMLElement[]){
    this.root.dataset.view=kind;
    this.panel.hidden=false;
    this.panel.replaceChildren(...items,this.actions);
    this.height=this.panel.offsetHeight;
  }
  get first(){return this.actions.querySelector<HTMLButtonElement>('button:not(:disabled)')?.dataset.press;}
  card(title:string,description:string,items:Control[],kicker=''){
    this.buttons(items);
    const box=el('div','gig-copy');
    if(kicker)box.append(el('b','gig-kicker',kicker));
    if(title)box.append(el('h2','',title));
    if(description)box.append(el('p','',description));
    this.mount('card',box);
  }
  private line(){
    const title=el('div','gig-line');title.append(this.label,this.score);return title;
  }
  check(state:Check){
    const t=this.t;
    this.buttons([{id:'down',label:'−'},{id:'up',label:'+'},{id:'solo',label:'Solo'},
      {id:'store',label:t('Fijar','Lock in'),hot:true}]);
    this.actions.children[0].setAttribute('aria-label',t('Bajar volumen','Lower volume'));
    this.actions.children[1].setAttribute('aria-label',t('Subir volumen','Raise volume'));
    this.mount('check',this.line(),this.trim,this.note);
    this.levels(state);
  }
  levels(state:Check){
    if(state.done)return;
    const t=this.t,v=state.level(),part=names[state.part],good=state.balanced;
    // The physical fader travels ±18 dB from each instrument's source.
    // The target band moves with the input and matches the actual scorer.
    const low=state.source[state.index]-18;
    if(this.meter.min!==String(low)){
      this.meter.min=String(low);this.meter.max=String(low+36);
      this.trim.style.setProperty('--low',pct(100*clamp((LOW-low)/36)));
      this.trim.style.setProperty('--high',pct(100*clamp((HIGH-low)/36)));
    }
    set(this.label,(state.index+1)+'/4  ·  '+t(part.es,part.en));
    set(this.score,(v>0?'+':'')+v.toFixed(1)+' dB');
    if(this.meter.valueAsNumber!==v)this.meter.value=String(v);
    this.panel.style.setProperty('--trim',good?'#6de4ad':state.issue?'#ff879d':'#ffc14d');
    const tip=good?t('¡Listo! Fija el nivel.','In the green! Lock it in.'):
      v<LOW?t('Sube hasta el verde','Slide up to green'):t('Baja hasta el verde','Slide down to green');
    const range=t('  (−12 a −6 dB)','  (−12 to −6 dB)');
    set(this.note,(state.issue?t('Fuera de rango  ·  ','Out of range  ·  '):'')+tip+(good||state.issue?'':range));
    const solo=this.actions.children[2];
    if(solo.getAttribute('aria-pressed')!==String(state.solo))solo.setAttribute('aria-pressed',String(state.solo));
    const store=this.actions.children[3] as HTMLButtonElement;
    if(store.disabled!==(state.age<.24))store.disabled=state.age<.24;
  }
  watch(rock:boolean){
    const t=this.t;
    this.actions.replaceChildren();
    this.mount('watch',el('b','gig-kicker',rock?'CAUSA FM':'VALS CRIOLLO'),
      el('strong','gig-label',rock?t(guest?credits.es:card.es,guest?credits.en:card.en):'Violeta & Mauro'));
  }
  /** The name of whoever has the light, once in the show for each of them. */
  introduce(time?:number){
    const m=time===undefined?undefined:presented(time);
    if(m===this.shown)return;
    this.shown=m;this.who.hidden=!m;
    if(!m)return;
    const c=caption(m),t=this.t;
    this.who.replaceChildren(el('b','',t(c.name.es,c.name.en)),...c.role?[el('span','',t(c.role.es,c.role.en))]:[]);
  }
  audience(time:number){
    this.panel.hidden=time>4.6;
    this.tag.hidden=time>4.6;
  }
  show(){
    const t=this.t;
    this.buttons(pads.map(p=>({id:p,label:t(labels[p].es,labels[p].en)})));
    const bar=el('div','gig-bar');bar.append(this.bar);
    this.mount('show',this.line(),bar,this.note);
    pads.forEach((p,i)=>(this.actions.children[i] as HTMLElement).style.setProperty('--cue',colours[p]));
  }
  lights(state:Concert){
    const t=this.t,next=state.next,waiting=next&&state.open,ready=waiting&&state.armed===next.pad;
    const recent=state.last&&state.time-state.lastAt<2.04;
    const hit=recent&&state.last!.status!=='miss';
    const cue=ready?t('Cambio listo','Ready for the cue'):waiting?t(next.action.es,next.action.en):
      recent?hit?(state.last?.status==='late'?t('Entró tarde','Late cue'):t('¡A tiempo!','Right on cue!')):
        t('Se pasó la señal','Missed cue'):t(card.es,card.en);
    const hint=!next?t('Últimos acordes','Closing notes'):ready?t('Entra con la banda','Queued for the downbeat'):
      waiting&&state.armed?t('Cambia al botón iluminado','Switch to the lit button'):
      waiting?t('Toca el botón iluminado','Tap the lit button'):t('Espera la siguiente señal','Wait for the next cue');
    set(this.label,cue);set(this.note,hint);
    set(this.score,state.percent+'%  ·  ×'+state.streak);
    this.bar.style.background=waiting?colours[next.pad]:hit?'#64ffc2':'#ff7798';
    this.bar.style.transform='scaleX('+(waiting?clamp(1-state.left/state.notice):0)+')';
    pads.forEach((p,i)=>{
      const cell=this.actions.children[i] as HTMLElement;
      const hot=waiting&&state.armed===p?'armed':waiting&&next.pad===p?'ready':'off';
      if(cell.dataset.hot!==hot)cell.dataset.hot=hot;
      const pressed=String(hot==='armed');
      if(cell.getAttribute('aria-pressed')!==pressed)cell.setAttribute('aria-pressed',pressed);
    });
  }
  private name(voice:Voice){
    const t=this.t;
    return voice==='clap'?t('Palmas','Clap'):voice==='bass'?t('Grave','Bass'):t('Borde','Edge');
  }
  round(state:Round){
    const buttons:Voice[]=state.part==='cajon'?['bass','edge']:['clap'];
    this.buttons(buttons.map(id=>({id,label:this.name(id)})));
    const track=el('div','gig-lane');
    this.notes=state.notes.map(n=>{
      const mark=el('i','gig-mark');
      mark.dataset.voice=n.voice;
      return mark;
    });
    track.setAttribute('aria-hidden','true');
    track.append(...this.notes);
    this.mount('rhythm',this.line(),track);
    this.beats(state);
  }
  beats(state:Round){
    const t=this.t,fb=state.feedback,at=state.time;
    for(let i=0;i<this.notes.length;i++){
      const note=state.notes[i],mark=this.notes[i],delta=note.at-at;
      const hide=!!note.grade||delta<-.19||delta>2.15;
      if(mark.hidden!==hide)mark.hidden=hide;
      if(!hide)mark.style.left=pct(15+delta*41);
    }
    const recent=fb&&at-fb.time<.34;
    const text=at<-.15?t('Entras en ','Start in ')+Math.ceil(-at/BEAT):
      recent?fb.grade==='perfect'?t('¡Perfecto!','Perfect!'):fb.grade==='early'?t('Antes','Early'):
      fb.grade==='late'?t('Tarde','Late'):fb.grade==='miss'?t('Se pasó','Missed'):
      fb.grade==='wrong'?t('Otro golpe','Wrong stroke'):t('Golpe de más','Extra stroke'):
      state.next?this.name(state.next.voice):t('¡Final!','Finish!');
    set(this.label,text);
    set(this.score,state.hit+'/'+state.notes.length+'  ·  ×'+state.streak+'  ·  '+Math.ceil(Math.max(0,SET-at))+' s');
    for(const item of this.actions.children as HTMLCollectionOf<HTMLElement>){
      const hot=state.next&&state.next.at-at<.2&&state.next.voice===item.dataset.press?'ready':'off';
      if(item.dataset.hot!==hot)item.dataset.hot=hot;
    }
  }
  resetTag(){this.tag.hidden=false;}
  suspend(paused:boolean){this.root.inert=paused;}
  dispose(){this.resize.disconnect();this.root.remove();}
}
