import {CHAPTERS,chapterLine} from '../game/ahora/chapters';
import './phone.css';
import { logo } from '../ui/logo';
import { assetURL, loadJSON } from '../core/gbin';
import { activeLead, activeOwn, readProfile, shareOwn, storeProfile, trafficLabel, trafficModes, trafficPreset, weatherLabel, weatherModes, type TrafficPreset, type Weather } from './profile';
import { cleanProfile, ownLabel } from '../player/identity';
import { OWN_ORIGINS, leadOf } from '../player/own';
import { Sound } from './audio';
import type { Game } from './game';
import type { VenueId } from './concert/guide';
import type { Request } from './story/menu';
import type { Lead,Section } from './story/records';
import { observeTitle } from '../online/presence';
import { invitation } from '../online/invitation';
import { desk, keyRows } from './hud/desk';
import { POTHOLE_DISCLAIMER } from '../world/potholes';

const drawings = {
  play:'<path d="M5 3.8a1 1 0 0 1 1.5-.9L21 11.1a1 1 0 0 1 0 1.8L6.5 21A1 1 0 0 1 5 20.2Z" fill="currentColor" stroke="none"/>',
  sound:'<path d="M3 9h4l5-5v16l-5-5H3z M16 8a6 6 0 0 1 0 8 M19 5a10 10 0 0 1 0 14"/>',
  mute:'<path d="M3 9h4l5-5v16l-5-5H3z M16 9l6 6m0-6-6 6"/>',
  back:'<path d="m14 5-7 7 7 7 M8 12h13"/>',
  go:'<path d="m9 5 7 7-7 7"/>',
  controls:'<path d="M6.5 6h11C21 6 21 13 22 17c.8 4-3 3.8-5.5 0L15 15.5H9L7.5 17c-3 4-6 4-5.5 0C3 12 3 6 6.5 6Z M6 11h4m-2-2v4m7-1h.1M18 10h.1"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.3"/>',
  map:'<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15m6 3V6"/>',
  pin:'<path d="M12 22c2-3 7-8 7-13a7 7 0 0 0-14 0c0 5 5 10 7 13Z"/><circle cx="12" cy="9" r="2.5"/>',
  job:'<path d="M6 5h12v16H6z M9 5V3h6v2m-6 5h6m-6 4h5"/>',
  taxi:'<path d="m3 12 3-7h12l3 7v7H3z M3 12h18M6 19v2m12-2v2M6 15h2m8 0h2"/>',
  combi:'<rect x="3" y="5" width="18" height="12" rx="2.5"/><path d="M3 11h18M7 17v2.5M17 17v2.5M6.5 14h2M15.5 14h2M8 5V3h8v2"/>',
  flag:'<path d="M5 21V4m0 0c5-4 9 4 15 0v10c-5 4-10-4-15 0Z"/>',
  world:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18 M12 3c-5 3-5 15 0 18 5-3 5-15 0-18Z"/>',
  shirt:'<path d="M8 3a4 4 0 0 0 8 0l6 3-2 6-3-1v10H7V11l-3 1-2-6z"/>',
  online:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-8.6 13-8.6 13 0M16 5a3.2 3.2 0 0 1 0 6.3M17 14c2.8.5 4.5 2.4 4.5 5"/>',
  weather:'<path d="M5.5 18a4.5 4.5 0 1 1 .3-9A6.3 6.3 0 0 1 18 10.5a3.8 3.8 0 1 1 0 7.5Z"/>',
  clear:'<circle cx="12" cy="12" r="4.2"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.45 1.45m11 11L19 19M5 19l1.45-1.45m11-11L19 5"/>',
  haze:'<path d="M3 10h18M7 14h15M2 18h15M7 7a5.6 5.6 0 0 1 10 0"/>',
  drizzle:'<path d="M5.5 14a3.8 3.8 0 1 1 .2-7.6A5.8 5.8 0 0 1 17 7a3.5 3.5 0 1 1 1 7H5.5ZM7 17l-1 2m6-1-1.5 3M17 17l-1 2"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
  expand:'<path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/>',
  sliders:'<path d="M3 7h5m4 0h9M3 17h10m4 0h4"/><circle cx="10" cy="7" r="2.3"/><circle cx="15" cy="17" r="2.3"/>',
  speed:'<path d="M3.5 18a9.6 9.6 0 1 1 17 0H3.5Z M12 14l5-6"/><circle cx="12" cy="14" r="1.5"/>',
  battery:'<rect x="2" y="6" width="17" height="12" rx="2.5"/><path d="M22 10v4M6 10v4m4-4v4"/>',
  check:'<path d="m4 12 5 5L20 6"/>',
  food:'<path d="M6.5 2.5v6.2a2.8 2.8 0 0 0 2.8 2.8v10M4 2.5v5m5.3-5v9m2.6-9v6.2a2.7 2.7 0 0 1-2.6 2.8M18 21.5V2.5c-2.6 1.5-3.6 5-3.4 10H18"/>',
  heal:'<path d="M12 20.5C5 15.5 2.5 12 2.5 8.6A4.9 4.9 0 0 1 12 7a4.9 4.9 0 0 1 9.5 1.6c0 3.4-2.5 6.9-9.5 11.9ZM12 9.5v5m-2.5-2.5h5"/>',
  eye:'<path d="M2 12c5-10 15-10 20 0-5 10-15 10-20 0Z"/><circle cx="12" cy="12" r="3"/>'
};
type Icon=keyof typeof drawings;
const symbol=(key:Icon)=>'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+drawings[key]+'</svg>';
export function el<K extends keyof HTMLElementTagNameMap>(tag:K,css:string,text?:string) {
  const item=document.createElement(tag);
  item.className=css;
  if(text!==undefined) item.textContent=text;
  return item;
}
export function button(title:string,action:()=>void,icon?:Icon,css='ph-row',small?:string) {
  const b=el('button',css);
  b.type='button';
  b.setAttribute('aria-label',title);
  if(icon) b.insertAdjacentHTML('beforeend',symbol(icon));
  const label=el('span','',title);
  if(small) label.append(el('small','',small));
  b.append(label);
  if(css.includes('ph-row')) b.insertAdjacentHTML('beforeend',symbol('go'));
  b.addEventListener('click',action);
  return b;
}

export type MenuAction={title:string; action:()=>void; icon?:Icon; detail?:string; primary?:boolean};

// Small, independent title screen. Don't create WebGL, decode a cast or fetch a
// city tile until the player actually asks to play.
export class Phone {
  room=invitation();
  get invite(){return !!this.room;}
  profile=readProfile(this.invite);
  private stopCount?:()=>void;
  private slow=0;
  readonly audio=new Sound();
  readonly view=el('main','ph-root');
  readonly layer=el('div','ph-layer');
  private cover=el('div','ph-cover');
  private game?:Game;
  private active=false;
  private frame=0;
  private back?:()=>void;
  private language:'en'|'es';
  private busy=false;
  private section?:HTMLElement;
  /** The first screen that already stood inside the page: the size written there by the build, and a tap that came before this one was ready. */
  private first=document.getElementById('entry');
  private size=/^[1-9]\d*$/.exec(this.first?.dataset.mb??'')?.[0];
  constructor(es:boolean,private why?:Why) {
    const ql=new URLSearchParams(location.search).get('lang');
    this.language=ql==='es'||ql==='en'?ql:(this.profile.language ?? (es?'es':'en'));
    try {
      const mode=localStorage.getItem('garua.mobile.radio');
      if(mode==='off'||mode==='car'||mode==='always')this.audio.radio.mode=mode;
    }catch{}
    document.documentElement.lang=this.language;
    document.documentElement.classList.add('ph');
    for(const pose of ['portrait','landscape']) {
      this.cover.style.setProperty('--ph-'+pose,'url("'+assetURL('mobile/art/'+pose+'.webp')+'")');
    }
    this.view.append(this.cover,this.layer);
    document.body.append(this.view);
    for (const [name,file,weight,stretch] of [['Garua Text','text','300 900','62% 100%'],['Garua Poster','poster','500 900','50% 100%']]) {
      try {
        const face=new FontFace(name,'url("'+assetURL('fonts/garua-'+file+'.woff2')+'") format("woff2")',{weight,stretch,display:'swap'});
        (document.fonts as any).add(face);
        void face.load().catch(()=>{});
      } catch { /* System fonts in older embedded browsers. */ }
    }
    window.addEventListener('keydown',e=>{
      if (!this.layer.hidden && e.code==='Escape' && !e.repeat) {
        if (document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement) {
          document.activeElement.blur(); e.preventDefault(); return;
        }
        e.preventDefault(); e.stopImmediatePropagation(); this.back?.();
      }
    },true);
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden) { this.audio.set(this.profile.sound,true); this.game?.suspend(); }
    });
    // Pasting a room link into an existing title tab can change only the
    // fragment. Rebuild the title before its save mode and the invite diverge.
    window.addEventListener('hashchange',()=>{
      if(!this.active && invitation()!==this.room)location.reload();
    });
    window.addEventListener('pagehide',event=>{
      this.game?.suspend();
      if(!event.persisted)this.game?.dispose();
    });
    this.title();
    if(this.first?.dataset.go){
      // That tap is over by now, and an iPhone starts sound only inside one: the next touch does it.
      window.addEventListener('touchend',()=>this.audio.touch(),{passive:true});
      void this.play();
    }
    this.first=null;
  }
  get es() {return this.language==='es';}
  say=(es:string,en:string)=>this.es?es:en;
  private exitRoom() {
    if(/^#sala=/i.test(location.hash)) {
      try { history.replaceState(history.state,'',location.pathname+location.search); }
      catch { location.hash=''; location.reload(); return; }
    }
    location.reload();
  }
  private replace(cls:string,back?:()=>void) {
    this.stopCount?.();this.stopCount=undefined;
    clearTimeout(this.slow);
    cancelAnimationFrame(this.frame);
    this.section=undefined; this.back=back;
    this.layer.hidden=false;
    this.layer.className='ph-layer '+cls;
    this.layer.replaceChildren();
    this.layer.scrollTop=0;
  }
  private muteButton() {
    const t=this.say;
    const b=button('',()=>{
      this.profile.sound=!this.profile.sound;
      if(this.active) this.audio.set(this.profile.sound,this.game?.paused);
      storeProfile(this.profile); update();
    },undefined,'ph-switch');
    const update=()=>{
      b.setAttribute('aria-label',this.profile.sound?t('Silenciar','Mute sound'):t('Activar sonido','Enable sound'));
      b.setAttribute('aria-pressed',String(this.profile.sound));
      b.innerHTML=symbol(this.profile.sound?'sound':'mute');
    };
    update(); return b;
  }
  private leads(back:()=>void) {
    const row=el('div','ph-leads');
    row.setAttribute('role','group');
    row.setAttribute('aria-label',this.say('Elige tu personaje','Choose your character'));
    // The desktop opens its character step before a first game. Here it is part
    // of the title: say so, with the same words.
    const step=el('p','ph-step');
    step.textContent=this.say('Tu personaje','Your character');
    row.append(step);
    row.style.setProperty('--ph-portraits','url("'+assetURL('mobile/models/leads.webp')+'")');
    const own=activeOwn(this.profile), savedOwn=this.profile.me?.own??null;
    const select=(lead:'maca'|'teo')=>{
      this.profile.lead=lead;
      if(this.profile.me) this.profile.me=cleanProfile({...this.profile.me,lead,on:false});
      storeProfile(this.profile);
      for(const choice of row.querySelectorAll('.ph-lead'))choice.setAttribute('aria-pressed',String(choice.getAttribute('data-lead')===lead));
      ownBtn.setAttribute('aria-pressed','false');
    };
    for(const lead of ['maca','teo'] as const){
      const name=lead==='maca'?'Maca':'Teo';
      const choice=button(name,()=>select(lead),undefined,'ph-lead');
      choice.dataset.lead=lead;
      choice.setAttribute('aria-label',this.say('Jugar como ','Play as ')+name);
      choice.setAttribute('aria-pressed',String(!own && activeLead(this.profile)===lead));
      choice.prepend(el('span','ph-portrait'));
      choice.insertAdjacentHTML('beforeend',symbol('check'));
      row.append(choice);
    }
    const ownTitle=savedOwn?ownLabel(savedOwn):this.say('Tu personaje','Your character');
    const ownDetail=savedOwn?this.say('Tu personaje · '+OWN_ORIGINS[savedOwn.origin].title.es,'Your character · '+OWN_ORIGINS[savedOwn.origin].title.en):this.say('70 rostros · 8 orígenes','70 faces · 8 origins');
    const ownBtn=button(ownTitle,()=>this.creator(back),'online','ph-own-btn',ownDetail);
    ownBtn.id='phone-creator';
    ownBtn.dataset.ownChoice='true';
    ownBtn.setAttribute('aria-pressed',String(!!own));
    ownBtn.insertAdjacentHTML('beforeend',symbol('check'));
    row.append(ownBtn);
    return row;
  }
  private title() {
    this.replace('ph-title');
    const t=this.say;
    const top=el('div','ph-top');
    const lang=button(this.es?'ES':'EN',()=>{
      this.language=this.es?'en':'es';
      document.documentElement.lang=this.language;
      this.profile.language=this.language;
      storeProfile(this.profile);
      this.title();
    },'world','ph-switch');
    lang.setAttribute('aria-label',this.es?'Switch to English':'Cambiar a español');
    top.append(lang);
    if(this.why){
      const line=el('p','ph-why',(this.why==='nogpu'?t('Versión ligera: tu navegador no tiene WebGPU. Para la ciudad completa usa Chrome o Edge al día.','Light version: your browser has no WebGPU. For the whole city use an up-to-date Chrome or Edge.'):
        t('Versión ligera: no encontramos una tarjeta gráfica que pueda con la ciudad completa.','Light version: we found no graphics card that can run the whole city.'))+' ');
      const full=el('a','',t('Probar la versión completa','Try the full version'));
      const url=new URL(location.href);
      url.searchParams.set('mobile','0');url.searchParams.set('lang',this.language);
      full.href=url.href;
      line.append(full);top.append(line);
    }
    top.append(this.muteButton());
    const brand=el('div','ph-brand');
    const mark=logo({wing:'#ffb316'});
    const h=el('h1','');
    h.append(mark.el);
    brand.append(h,this.invite?el('div','ph-type',t('SALA   /   SIN GUARDAR','ROOM   /   TEMPORARY PLAY')):
      el('div','ph-type ph-tag',t('Un juego de mundo abierto en Lima','An open-world game in Lima')));
    const actions=el('div','ph-start');
    // For a stranger: one big button that says play, the story second. The rest is one tap further, in more().
    // Whoever has been here before goes on.
    const {profile:p}=this, stories=p.stories?.run&&!p.stories.paused, chapter=p.chapter+1, told=p.plan==='story'&&!stories&&chapter<=CHAPTERS.length;
    const line=chapterLine(chapter,true);
    const start=button(this.invite?t('Entrar en línea','Join online'):p.resumed?t('Continuar','Continue'):t('Jugar','Play'),
      ()=>this.play(),this.invite?'online':'play','ph-big ph-go',this.invite?undefined:p.resumed?told?t(line.es,line.en):undefined:
        t('Gratis · sin instalar nada','Free · nothing to install')+(this.size?' · '+this.size+' MB':''));
    start.id='phone-play';(globalThis as any).cuenta?.(-2);
    let door:HTMLButtonElement|undefined;
    if(!this.invite&&!stories&&!told&&chapter<=CHAPTERS.length){
      door=button(p.chapter?t('Seguir la historia','Continue the story'):t('Empezar la historia','Start the story'),
        ()=>this.play(undefined,undefined,true),'job','ph-big ph-story',p.chapter?t(line.es,line.en):
          t(CHAPTERS.length+' capítulos, a tu ritmo',CHAPTERS.length+' chapters, at your own pace'));
      door.id='phone-story';
    }
    const trips=button(t('Rutas del Perú','Peru road trips'),()=>location.assign('/?trip=routes&mobile=1&lang='+(this.es?'es':'en')),'world','ph-quiet ph-routes');
    trips.append(el('b','',t('NUEVO','NEW')));
    const more=button(t('Personaje y más','Character & more'),()=>this.more(),'shirt','ph-quiet');
    more.id='phone-more';
    const row=el('div','ph-row3');
    actions.append(start);
    if(door)actions.append(door);
    if(this.invite){
      start.querySelector('span')!.append(el('small','',this.room==='invalid'
        ?t('Enlace vencido · Ir a la plaza','Old link · Join public room')
        :t('Parque Kennedy · Si no hay sitio, vas a la plaza','Kennedy Park · Public room if unavailable')));
    }else{
      const meet=button(t('Jugar con otros','Play with others'),()=>{
        if(this.busy)return;
        const {lead,me,sound}=this.profile;
        this.profile=Object.assign(readProfile(true),{lead,me,sound});
        this.room='plaza';
        void this.play();
      },'online','ph-quiet ph-meet');
      meet.id='phone-meet';
      this.stopCount=observeTitle(()=>meet.isConnected,(es,en)=>{
        const detail=t(es,en);
        // Only when somebody is there: "3 en línea · Parque Kennedy" becomes a small 3.
        meet.querySelector('b')?.remove();
        const now=/^[1-9]\d*/.exec(es);
        if(now)meet.append(el('b','',now[0]));
        meet.setAttribute('aria-label',t('Jugar con otros','Play with others')+' · '+detail);
      });
      row.append(meet,trips);
    }
    if(this.invite)actions.append(button(t('Jugar en solitario','Play solo'),()=>this.exitRoom(),'play','ph-routes'));
    row.append(more);
    actions.append(row);
    this.layer.append(top,brand,actions);
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      let last=-100;
      const animate=(now:number)=>{
        if(now-last>65){mark.step(now*.001);last=now;}
        this.frame=requestAnimationFrame(animate);
      };
      animate(0);
    }
  }
  /** What a stranger does not need before the first game: who you are, how it looks, how it is played, who made it. */
  private more() {
    const t=this.say, back=()=>this.more(), list=this.panel(t('Personaje y más','Character & more'),()=>this.title());
    list.append(this.leads(back));
    if(!this.invite){
      const cast=button(t('Personajes','Characters'),()=>this.characters(back),'job','ph-row',t('13 historias · 33 finales','13 stories · 33 endings'));
      cast.id='phone-characters';
      list.append(cast);
    }
    list.append(button(t('Gráficos','Graphics'),()=>this.quality(back),'sliders','ph-row',this.qualityName(this.profile.quality,!!this.profile.batterySaver)),
      button(t('Controles','Controls'),()=>this.help(back),'controls'),
      button(t('Créditos','Credits'),()=>this.credits(back),'info'));
  }
  async creator(back:()=>void) {
    if(this.busy)return;
    this.loading(this.say('Tu personaje','Your character'),.55);
    try {
      const {creator}=await import('./creator/editor');
      // Whoever goes back while the body is still loading keeps the choice, but is not taken out of the next screen.
      let left=false;
      creator(this,()=>{left=true;back();},async me=>{
        const oldMe=this.profile.me, oldLead=this.profile.lead;
        this.profile.me=me;
        if(me.on && me.own) this.profile.lead=leadOf(me.own.body);
        else if(me.lead) this.profile.lead=me.lead;
        try{await this.game?.applyIdentity();}
        catch(err){if(this.profile.me===me){this.profile.me=oldMe;this.profile.lead=oldLead;}throw err;}
        if(this.profile.me!==me)return; // chosen again in the meantime
        shareOwn(this.profile);
        storeProfile(this.profile);
        if(!left)back();
      },!!this.game);
    }catch{
      this.options(this.say('Tu personaje','Your character'),[
        {title:this.say('Reintentar','Try again'),action:()=>this.creator(back),icon:'play'}
      ],back,this.say('Revisa tu conexión.','Check your connection.'));
    }
  }
  async wardrobe(back:()=>void,lead:Lead=this.profile.stories?.run?.lead??this.profile.lead??'maca') {
    if(this.busy)return;
    this.loading(this.say('Vestuario','Wardrobe'),.55);
    try {
      const {editor}=await import('./wardrobe/editor');
      editor(this,lead,back,async looks=>{
        const old=this.profile.looks;
        this.profile.looks=looks;
        try{await this.game?.applyOutfit();}
        catch(err){this.profile.looks=old;throw err;}
        storeProfile(this.profile);back();
      });
    }catch{
      this.options(this.say('Vestuario','Wardrobe'),[
        {title:this.say('Reintentar','Try again'),action:()=>this.wardrobe(back,lead),icon:'play'},
        {title:this.say('Volver a cargar','Reload'),action:()=>{this.game?.save();location.reload();},icon:'back'},
      ],back,this.say('Revisa tu conexión o recarga si el juego se actualizó.','Check your connection or reload if the game was updated.'));
    }
  }
  async characters(back:()=>void,open?:Section,lead?:'maca'|'teo') {
    if(this.busy||this.invite)return;
    this.loading(this.say('Personajes','Characters'),.66);
    try {
      const {characters}=await import('./story/menu');
      characters(this,back,request=>this.game?void this.game.beginEpisode(request):void this.play(request),open,lead);
    } catch {
      this.options(this.say('Personajes','Characters'),[
        {title:this.say('Reintentar','Try again'),action:()=>this.characters(back,open,lead),icon:'play'},
        {title:this.say('Volver a cargar','Reload'),action:()=>{this.game?.save();location.reload();},icon:'back'},
      ],back,this.say('No se pudo abrir el reparto. Revisa tu conexión o recarga.','Couldn’t load the cast. Check your connection or reload.'));
    }
  }
  concerts(back:()=>void):MenuAction{
    return {title:this.say('Música en vivo','Live music'),icon:'sound',detail:this.say('Doble Hoja en vivo  /  Peña','Doble Hoja live  /  Peña'),action:async()=>{
      if(this.busy||this.invite)return;
      this.loading(this.say('Cartelera','Lineup'),.63);
      try{
        const {lineup}=await import('./concert/menu');
        lineup(this,back,id=>this.game?void this.game.beginConcert(id):void this.play(undefined,id));
      }catch{
        this.options(this.say('Música en vivo','Live music'),[
          this.concerts(back),
          {title:this.say('Volver a cargar','Reload'),action:()=>{this.game?.save();location.reload();},icon:'back'},
        ],back,
          this.say('Revisa tu conexión o recarga si el juego se actualizó.','Check your connection or reload if the game was updated.'));
      }
    }};
  }
  private async play(request?:Request,concert?:VenueId,story=false) {
    if(this.busy) return;
    this.busy=true;
    this.audio.set(this.profile.sound,false);
    (globalThis as any).cuenta?.(-4);
    this.loading(this.say('Cargando Miraflores','Loading Miraflores'),.06);
    // If a lost file makes pages.ts load the page again, a plain start goes on by itself.
    (globalThis as any).__garuaGo=!request&&!concert&&!story;
    try {
      const {Game}=await import('./game');
      const game=this.game=new Game(this);
      await game.start(request);
      this.active=true;
      this.cover.remove();
      if(concert)await game.beginConcert(concert);else {game.resume();if(story)game.tellStory();}
      window.dispatchEvent(new Event('garua:ready'));
    } catch(err) {
      console.warn('GARÚA mobile startup:',err);
      this.game?.dispose();
      this.game=undefined;
      this.audio.set(false);
      this.failure((err as Error).message==='webgl');
    } finally {this.busy=false;}
  }
  failure(graphics=false) {
    const t=this.say;
    const title=graphics?t('Gráficos no disponibles','Graphics unavailable'):t('No se pudo cargar la ciudad','The city couldn’t load');
    const p=this.panel(title);
    p.append(el('p','ph-description',graphics?
      t('Abre este enlace en Safari o Chrome con WebGL 2 activado. Cierra otras pestañas si te queda poca memoria.',
        'Open the link in Safari or Chrome with WebGL 2 enabled. If memory is low, close other tabs and try again.'):
      t('Revisa tu conexión. Puedes volver a intentarlo aquí.','Check your connection and try again.')));
    p.append(button(t('Volver a cargar','Reload'),()=>location.reload(),'play','ph-big'));
  }
  loading(text:string,fraction:number) {
    if(!this.layer.classList.contains('ph-loading')) {
      this.replace('ph-loading');
      const box=el('div','ph-progress');
      box.setAttribute('role','status');
      const track=el('div','ph-track');
      const fill=el('i','');
      track.append(el('progress',''),fill);
      // After an early tap the bar goes on from where the page itself had brought it.
      const before=this.first?.querySelector('.ph-track i');
      if(before)fill.style.transform=getComputedStyle(before).transform;
      box.append(el('strong','',''),track);
      this.layer.append(box);
    }
    this.layer.querySelector('strong')!.textContent=text;
    const bar=this.layer.querySelector('progress')!;
    if(bar.value===fraction&&bar.hasAttribute('value'))return;
    bar.value=fraction;
    this.waiting();
    // The picture of it belongs to the browser's compositor: it goes on while the game builds the streets and nothing else
    // gets a turn. First to what is really there, then slowly on, never as far as the end, until the next real step.
    const fill=this.layer.querySelector<HTMLElement>('.ph-track i')!;
    const at=Number(/matrix\(([\d.e-]+)/.exec(getComputedStyle(fill).transform)?.[1])||0, to=Math.max(at,fraction);
    const x=(v:number)=>({transform:`scaleX(${v.toFixed(4)})`}), ahead=fraction<1?to+Math.min(.12,(1-to)*.7):1;
    fill.style.transform=x(ahead).transform;
    fill.getAnimations?.().forEach(a=>a.cancel());
    fill.animate?.([{...x(at),easing:'ease-out'},{...x(to),offset:.03,easing:'cubic-bezier(.2,.6,.5,1)'},x(ahead)],{duration:fraction<1?12000:350});
  }
  /** A request that is never answered gives no error. When the bar has stood still for 25 seconds there is a way on, and the load continues. */
  private waiting() {
    clearTimeout(this.slow);
    this.layer.querySelector('.ph-slow')?.remove();
    this.slow=window.setTimeout(()=>{
      if(document.hidden){this.waiting();return;}
      const box=el('div','ph-slow');
      box.setAttribute('role','status');
      box.append(el('span','',this.say('Está tardando más de lo normal.','This is taking longer than usual.')),
        button(this.say('Volver a cargar','Reload'),()=>location.reload(),undefined,'ph-again'));
      this.layer.querySelector('.ph-progress')?.append(box);
    },25000);
  }
  hide() { this.replace(''); this.layer.hidden=true; }
  panel(title:string,back?:()=>void) {
    this.replace('ph-sheet',back);
    const body=el('section','ph-content');
    const head=el('div','ph-head');
    if(back) head.append(button(this.say('Volver','Back'),back,'back','ph-switch ph-back'));
    head.append(el('h2','',title));
    if(this.active) head.append(this.muteButton());
    const list=el('div','ph-list');
    body.append(head,list);
    this.layer.append(body); this.section=list;
    return list;
  }
  options(title:string,actions:MenuAction[],back?:()=>void,caption='') {
    const list=this.panel(title,back);
    if(caption) list.append(el('p','ph-description',caption));
    for(const o of actions) list.append(button(o.title,o.action,o.icon,o.primary?'ph-big':'ph-row',o.detail));
  }
  pause(game:Game,manual=false) {
    const t=this.say, back=()=>this.pause(game);
    const fullscreen:MenuAction[] = document.fullscreenEnabled && !matchMedia('(display-mode: standalone)').matches ? [{
      title:document.fullscreenElement?t('Salir de pantalla completa','Exit full screen'):t('Pantalla completa','Full screen'),
      icon:'expand',action:async()=>{
        try {
          if(document.fullscreenElement)await document.exitFullscreen();
          else await document.documentElement.requestFullscreen();
          game.resume();
        } catch {this.help(back);}
      }
    }] : [];
    const story=this.profile.active>=0||!!this.profile.stories?.run&&!this.profile.stories.paused;
    const stamp=game.savedAt?.toLocaleTimeString(this.es?'es-PE':'en-GB',{hour12:false});
    const detail=game.sessionOnly?t('No se pudo guardar · Reintentar','Save failed · Try again'):
      stamp?(manual?t('Partida guardada','Game saved'):t('Guardado automático','Autosaved'))+' · '+stamp:
      t('Guardar en este navegador','Save in this browser');
    this.options(t('Pausa','Paused'),[
      {title:t('Continuar','Resume'),icon:'play',primary:true,action:()=>game.resume()},
      ...(this.invite?[]:[{title:t('Guardar ahora','Save now'),icon:'clock' as const,detail,
        action:()=>{const ok=game.save();this.pause(game,!!ok);}}]),
      {title:t('En línea','Online'),icon:'online',detail:game.connected?t('En la sala','In a room'):t('Exploración libre','Free roam'),action:()=>game.openOnline()},
      {title:t('Mapa y viaje rápido','Map & fast travel'),icon:'map',action:()=>game.openMap()},
      {title:t('Juegos y actividades','Games & activities'),icon:'flag',detail:t('Minijuegos, peña y tours','Minigames, peña & tours'),action:()=>game.openGames(back)},
      ...(game.told?[{title:t('Historia','Story'),icon:'job' as const,detail:t(game.told.es,game.told.en),action:()=>{game.resume();game.tellStory();}}]:[]),
      {title:t('Misiones','Missions'),icon:'job',action:()=>game.missions()},
      ...(this.invite?[]:[this.personajes(back),this.concerts(back)]),
      ...game.food(back),
      {title:t('Tu personaje','Your character'),icon:'online',
        detail:activeOwn(this.profile)?`${ownLabel(activeOwn(this.profile)!)} · ${t(OWN_ORIGINS[activeOwn(this.profile)!.origin].title.es,OWN_ORIGINS[activeOwn(this.profile)!.origin].title.en)}`:t('Crear o cambiar','Create or switch'),
        action:()=>this.creator(back)},
      {title:t('Vestuario','Wardrobe'),icon:'shirt',action:()=>this.wardrobe(back)},
      {title:t('Controles','Controls'),icon:'controls',action:()=>this.help(back)},
      {title:t('Gráficos','Graphics'),icon:'sliders',detail:this.qualityName(this.profile.quality,!!this.profile.batterySaver),action:()=>this.quality(back)},
      {title:t('Tráfico','Traffic'),icon:'taxi',detail:trafficLabel(trafficPreset(this.profile.traffic),this.es),action:()=>this.traffic(back)},
      {title:t('Clima','Weather'),icon:'weather',detail:weatherLabel(this.profile.weather??'auto',this.es),action:()=>this.weather(back)},
      {title:'Causa FM',icon:'sound',detail:this.currentRadio(),action:()=>this.radio(game,back)},
      {title:t('Rutas del Perú','Peru road trips'),icon:'world',detail:t('13 viajes','13 trips'),action:()=>{
        game.save();location.assign('/?trip=routes&mobile=1&lang='+(this.es?'es':'en'));
      }},
      ...fullscreen,
      {title:t('Modo baches','Pothole mode'),icon:'sliders',detail:this.profile.potholes?t('Activado','On'):t('Desactivado','Off'),action:()=>this.potholes(back)},
      {title:t('Volver a Kennedy','Return to Kennedy'),icon:'pin',action:()=>game.recover()},
      {title:t('Créditos','Credits'),icon:'info',action:()=>this.credits(back)},
      {title:t('Salir al menú','Exit to title'),icon:'back',action:()=>{game.save();this.exitRoom();}}
    ],()=>game.resume(),this.invite?t('Sesión temporal. Tu partida en solitario queda intacta.','Temporary session. Your solo save stays intact.'):
      game.sessionOnly?t('Este navegador bloquea el guardado. El progreso se perderá al cerrar el juego.',
      'This browser blocked saving. Closing or reloading the game will lose your progress.'):
      story?t('Autoguardado en este navegador. La historia continúa desde el último objetivo guardado.',
        'Autosaved in this browser. Story resumes from the last saved objective.'):
      t('Autoguardado en este navegador. Conservas tu dinero y vuelves cerca de donde estabas. Los turnos y las carreras se reinician.',
        'Autosaved in this browser. You keep your money and return nearby. Shifts and races restart.'));
  }
  personajes(back:()=>void):MenuAction{
    return {title:this.say('Personajes','Characters'),icon:'online',action:()=>this.characters(back),
      detail:this.say('13 historias · 33 finales','13 stories · 33 endings')};
  }
  private currentRadio(){
    const station=this.audio.radio,playing=station.now;
    if(!this.profile.sound||station.mode==='off')return this.say('Apagada','Off');
    return playing?.title[this.language]??(station.mode==='always'?this.say('Siempre','Always'):this.say('En el vehículo','In vehicles'));
  }
  private radio(game:Game,back:()=>void){
    const t=this.say,station=this.audio.radio,playing=station.now;
    const caption=playing?[playing.station,playing.freq,playing.title[this.language],playing.artist].filter(Boolean).join('   ·   '):
      t('Música, llamadas y voces de Lima.','Music, callers and voices from Lima.');
    const choices:MenuAction[]=[];
    if(playing)choices.push({title:t('Siguiente','Skip'),icon:'go',action:()=>{station.next();game.resume();}});
    for(const mode of ['car','always','off'] as const){
      const selected=station.mode===mode;
      const title=mode==='car'?t('Solo en vehículos','In vehicles only'):mode==='always'?t('También a pie','Also on foot'):t('Apagar la radio','Turn radio off');
      choices.push({title,icon:selected?'check':mode==='off'?'mute':'sound',detail:selected?t('Actual','Current'):undefined,action:()=>{
        station.mode=mode;
        try{localStorage.setItem('garua.mobile.radio',mode);}catch{}
        back();
      }});
    }
    this.options('Causa FM',choices,back,caption);
  }
  private qualityName(q:number,saver:boolean) {
    if(saver)return this.say('Ahorro de batería','Battery saver');
    return [this.say('Rendimiento','Performance'),this.say('Automático','Automatic'),this.say('Alta','High')][q];
  }
  private weather(back:()=>void) {
    const t=this.say, list=this.panel(t('Clima','Weather'),back);
    const icons:Record<Weather,Icon>={auto:'clock',clear:'clear',haze:'haze',drizzle:'drizzle'};
    const notes:Record<Weather,string>={
      auto:t('Bruma y garúa según la hora y el rendimiento.','Mist and drizzle adapt to the time and device.'),
      clear:t('Cielo azul de día y noches nítidas.','Blue skies by day and crisp, clear nights.'),
      haze:t('Nubes bajas y neblina junto al mar.','Low clouds and mist along the coast.'),
      drizzle:t('Llovizna fina y reflejos sobre el asfalto.','Fine rain and reflections on wet roads.'),
    };
    const modes=el('div','ph-modes');
    for (const mode of weatherModes) {
      const selected=mode===(this.profile.weather??'auto');
      const choice=button(weatherLabel(mode,this.es),()=>{
        this.profile.weather=mode;
        storeProfile(this.profile);
        back();
      },icons[mode],'ph-mode',notes[mode]);
      choice.dataset.weather=mode;
      choice.setAttribute('aria-pressed',String(selected));
      choice.setAttribute('aria-description',notes[mode]);
      if(selected)choice.insertAdjacentHTML('beforeend',symbol('check'));
      modes.append(choice);
    }
    list.append(modes,el('p','ph-mode-note',t('El clima cambia solo en exteriores.','Weather affects outdoor scenes only.')));
  }
  private traffic(back:()=>void) {
    const t=this.say, list=this.panel(t('Tráfico','Traffic'),back);
    const icons:Record<TrafficPreset,Icon>={calm:'speed',normal:'taxi',rush:'clock'};
    const notes:Record<TrafficPreset,string>={
      calm:t('Menos autos en circulación y calles despejadas.','Fewer cars on the road and quieter streets.'),
      normal:t('Flujo habitual de Miraflores con semáforos activos.','Everyday Miraflores traffic with working traffic lights.'),
      rush:t('Más autos y colas más largas en los semáforos.','More cars and longer queues at traffic lights.'),
    };
    const modes=el('div','ph-modes');
    const current=trafficPreset(this.profile.traffic);
    for (const mode of trafficModes) {
      const selected=mode===current;
      const choice=button(trafficLabel(mode,this.es),()=>{
        this.profile.traffic=mode;
        storeProfile(this.profile);
        back();
      },icons[mode],'ph-mode',notes[mode]);
      choice.dataset.traffic=mode;
      choice.setAttribute('aria-pressed',String(selected));
      choice.setAttribute('aria-description',notes[mode]);
      if(selected)choice.insertAdjacentHTML('beforeend',symbol('check'));
      modes.append(choice);
    }
    list.append(modes,el('p','ph-mode-note',t('Los semáforos funcionan en todos los modos.','Traffic lights work in every mode.')));
  }
  private quality(back:()=>void) {
    const t=this.say;
    const list=this.panel(t('Gráficos','Graphics'),back);
    const modes=el('div','ph-modes');
    const mode=(q:0|1|2,saver:boolean,icon:Icon,info:string)=>{
      const selected=q===this.profile.quality && saver===!!this.profile.batterySaver;
      const choice=button(this.qualityName(q,saver),()=>{
        this.profile.quality=q;this.profile.batterySaver=saver;
        storeProfile(this.profile);back();
      },icon,'ph-mode',info);
      choice.setAttribute('aria-pressed',String(selected));
      choice.setAttribute('aria-description',info);
      if(selected)choice.insertAdjacentHTML('beforeend',symbol('check'));
      modes.append(choice);
    };
    mode(1,false,'sliders',t('Ajusta la nitidez y el detalle al jugar.','Adjusts sharpness and detail as you play.'));
    mode(0,false,'speed',t('Hasta 60 fps con menos tráfico y vegetación.','Up to 60 fps with less traffic and foliage.'));
    mode(2,false,'eye',t('Mayor nitidez y más detalle a distancia.','Sharper image and more detail in the distance.'));
    mode(0,true,'battery',t('Limita el juego a 30 fps para ahorrar energía.','Caps the game at 30 fps to save power.'));
    list.append(button(t('Clima','Weather'),()=>this.weather(()=>this.quality(back)),'weather','ph-row',
      weatherLabel(this.profile.weather??'auto',this.es)),modes,el('p','ph-mode-note',t('Todos los modos conservan las texturas en alta resolución.',
      'Every mode keeps the full-resolution textures.')));
  }
  private help(back:()=>void) {
    const t=this.say;
    const body=this.panel(t('Controles','Controls'),back);
    // On a computer the keys come first, and the lines about thumbs stay out.
    if(desk.on) {
      const keys=el('article','ph-help');keys.append(el('h3','',t('Teclado y mouse','Keyboard & mouse')),keyRows(this.es,true));body.append(keys);
    }
    for(const [name,detail] of [
      [t('Correr','Run'),t('Lleva la palanca izquierda hasta el borde. El botón Saltar es para dar un salto.',
        'Push the left stick all the way to the edge. The Jump button makes you jump.')],
      [t('Caminar, mirar y equipo','Walk, look & gear'),t('Arrastra la palanca izquierda y desliza para mirar. A pie puedes saltar, atacar y cambiar de equipo (Puños, Bate, Aturdidor, 9mm).','Drag the left stick and swipe to look. On foot you can jump, strike and switch gear (Fists, Bat, Stun gun, 9mm).')],
      [t('Mira y recarga','Aim and reload'),t('Desliza para apuntar. El recuadro marca a quién tienes en la mira. Con la pistola, toca el contador para recargar. El primer número indica las balas en el cargador y el segundo, las de reserva.','Swipe to aim. The bracket marks your target. With the pistol, tap the ammo counter to reload. The first number shows rounds loaded and the second shows your reserve.')],
      [t('Conducir y Reversa (R)','Driving & Reverse (R)'),t('Toca el botón del auto para subir o pedir taxi. Gira con la palanca izquierda, acelera con Gas y mantén presionado Freno al detenerte para activar Reversa (R).','Tap the car button to get in or call a taxi. Steer with the left stick, hold Gas to drive, and hold Brake when stopped to engage Reverse (R).')],
      [t('Turno de combi','Combi shift'),t('Abre Misiones → Turno de combi y elige un corredor de paraderos reales. Detente dentro de la zona del paradero para que suban pasajeros y paguen pasaje; termina el recorrido o cancélalo en Misiones.','Open Missions → Combi shift and pick a real-stop corridor. Stop inside each bus stop bay so passengers board and pay fare; complete all stops for a bonus or cancel anytime in Missions.')],
      [t('Salud y botiquín','Health & first aid'),t('Toca + Curar junto a tu barra de salud para usar botiquín al instante (S/ 10, o primeros auxilios gratis si no tienes soles). También puedes descansar o comer dentro de locales.','Tap + Heal next to your health bar for instant first aid (S/ 10, or free emergency aid when broke). You can also rest or eat inside shops and cafés.')],
      [t('Comida de la calle','Street food'),t('Las carretillas salen en el minimapa. Regatea, come ahí mismo o guarda el plato en la mochila: + Curar usa primero lo que llevas. En Pausa → Comida pides a domicilio.','Food carts show on the minimap. Haggle, eat on the spot or pack the plate: + Heal uses what you carry first. Pause → Food orders a delivery.')],
      [t('Parrilla de la tía Pocha','Tía Pocha’s grill'),t('Por la noche, acércate a la carretilla de anticuchos y toca Ayudar en la parrilla. Elige un palito, úntalo con ají y voltéalo. Sírvelo cuando las dos barras estén en verde.','At night, approach the anticucho cart and tap Help at the grill. Pick a skewer, brush it with marinade and turn it. Serve when both bars are green.')],
      [t('Vida del barrio','Street life'),t('Avisa, persigue o ignora: un arrebato en moto, una luna rota, una llanta robada o dos choferes picados. El botón amarillo dice qué puedes hacer. En el Parque Kennedy, Luna te espera para boxear.','Warn them, give chase or walk on: a motorbike snatch, a smashed car window, a stolen wheel or two angry drivers. The yellow button says what you can do. Luna boxes with you in Parque Kennedy.')],
      [t('Explorar y viajar','Explore & fast travel'),t('Acércate a una puerta para entrar. Toca el minimapa para ver la ciudad, pellizca para acercar y toca cualquier punto para viajar rápido.','Approach a doorway to enter. Tap the minimap to view the city, pinch to zoom, and tap anywhere to fast travel.')],
      [t('Rendimiento y guardado','Performance & saving'),t('Si el juego va lento, elige Gráficos → Rendimiento. Tu progreso se guarda automáticamente en este navegador.','On a slower phone, choose Graphics → Performance. Progress saves automatically in this browser.')]
    ].slice(desk.on?4:0)) { const row=el('article','ph-help'); row.append(el('h3','',name),el('p','',detail));body.append(row); }
    if(!matchMedia('(display-mode: standalone)').matches && (/iPhone|iPad|iPod/i.test(navigator.userAgent) || /Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1)) {
      body.append(el('p','ph-description',t('Para jugar a pantalla completa en Safari, toca Compartir → Agregar a inicio.','For full screen on iPhone or iPad, open Safari and tap Share → Add to Home Screen.')));
    }
  }
  private async credits(back:()=>void) {
    const t=this.say;
    const body=this.panel(t('Créditos','Credits'),back);
    const notices = el('a','ph-description',t('© OpenStreetMap · Overture · Datos, licencias y código ↗','© OpenStreetMap · Overture · Data, licenses and code ↗'));
    notices.href='/licenses/';notices.target='_blank';notices.rel='noopener noreferrer';
    notices.style.cssText='display:block;color:inherit;padding-block:0.75em';
    body.append(notices,el('p','ph-description',t('Contamos visitas, partidas y tiempo de juego por país y dispositivo de forma anónima.','We count visits, games and play time anonymously by country and device.')));
    try {
      const {sections}=await loadJSON('data/credits.json');
      if (this.section!==body) return;
      for (const s of sections) {
        const section=el('article','ph-help');
        section.append(el('h3','',s.title[this.language]));
        if(s.note?.[this.language]) section.append(el('p','',s.note[this.language]));
        for(const credit of s.items||[]) {
          const line=el('p','');
          if(/^https?:\/\//i.test(credit.url)) {
            const a=el('a','',credit.name); a.href=credit.url;a.target='_blank';a.rel='noopener noreferrer';line.append(a);
          } else line.textContent=credit.name;
          line.append(document.createTextNode(' · '+[credit.by,credit.license].filter(Boolean).join(' · ')));
          section.append(line);
        }
        body.append(section);
      }
    } catch { body.append(button(t('Reintentar','Retry'),()=>this.credits(back),'info')); }
  }
  private potholes(back:()=>void) {
    const t=this.say, list=this.panel(t('Modo baches','Pothole mode'),back);
    const modes=el('div','ph-modes');
    for (const [on,title,info] of [
      [false,t('Desactivado (predeterminado)','Off (default)'),t('Usa las pistas habituales del juego.','Use the usual road surface.')],
      [true,t('Activado','On'),t('Agrega baches en calles secundarias durante los paseos libres.','Adds potholes to side streets while you explore.')],
    ] as const) {
      const selected=!!this.profile.potholes===on;
      const choice=button(title,()=>{
        this.profile.potholes=on;
        storeProfile(this.profile);
        back();
      },on?'sliders':'speed','ph-mode',info);
      choice.dataset.potholes=String(on);
      choice.setAttribute('aria-pressed',String(selected));
      choice.setAttribute('aria-description',info);
      if(selected)choice.insertAdjacentHTML('beforeend',symbol('check'));
      modes.append(choice);
    }
    list.append(modes,el('p','ph-mode-note',t(POTHOLE_DISCLAIMER.es,POTHOLE_DISCLAIMER.en)));
  }
}
/** Why a computer got this version instead of the whole city. */
export type Why='nogpu'|'adapter'|'format'|'targets';
export function bootMobile(es:boolean,why?:Why) {new Phone(es,why);}
