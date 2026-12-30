import type { Ui } from '../index';
import type { Game } from '../../game/game';
import { postcards } from '../../game/live/postcards';
import type { ActDef } from '../../game/acts';
import { displayName, originOf } from '../../player/identity';
import { picture, type Tone } from '../art/poster';
import { bi, clear, h, setL } from '../core/dom';
import { getLang, l, tr, type L } from '../core/lang';
import { sfx } from '../core/sound';
import { Dialog, Sheet } from './kit';
import '../css/playbill.css';

type Season={title:L;motif:string;tone:Tone;ids:string[];sub:L};
const featured:Season[]=[
  {title:l('José'),motif:'radio',tone:'coral',ids:['jose_casa','jose_teatro','jose_contratos','jose_amanecer'],
    sub:l('La voz detrás de Farallón','The voice behind Farallón')},
  {title:l('Maca'),motif:'taxi',tone:'aji',ids:['maca_ruta','maca_turno','maca_azotea'],
    sub:l('La copilota y la llave azul','The navigator and the blue key')},
  {title:l('Teo'),motif:'wing',tone:'mar',ids:['teo_termica','teo_norte','teo_deuda'],
    sub:l('Lo que carga una cometa','What a kite carries')},
  {title:l('La deuda','The debt'),motif:'mano',tone:'noche',ids:['deuda_cupo','deuda_notario','deuda_amanecer'],
    sub:l('Tres noches en la Costa Verde','Three nights on the Costa Verde')},
  {title:l('Tumi Cuatro','Tumi Four'),motif:'tunel',tone:'aji',ids:['blindado'],
    sub:l('Un blindado contra el reloj','An armored truck against the clock')},
  {title:l('La calle','Street life'),motif:'moto',tone:'coral',ids:['celular','ronda','bocina_cruce','esquina_ronda'],
    sub:l('Lo que pasa en un semáforo','What happens at a red light')},
  {title:l('En el barrio','Around the block'),motif:'mercado',tone:'arena',ids:['tributo_rock','pena','vitrina','sabor_brasa','kennedy','bus','emoliente','cats'],
    sub:l('Entre la brasa y el paradero','From the grill to the bus stop')}
];
if(postcards.length)featured.push({
  title:l('Postales','Postcards'),motif:'radio',tone:'mar',
  ids:postcards.map(card=>card.id),sub:l('Tu versión de Lima','Your version of Lima'),
});
const paceNames=[l('En pausa','Paused'),l('Normal'),l('Movido','Busy')];
export const storiesName=l('Historias de Lima','Lima stories');

/** A street cinema bill. Every entrance goes to the same script as the
 * corresponding map marker so choices and progress share one save. */
export class StoriesSheet extends Sheet {
  private game:Game;
  private rail=h('div.bill-list',{'data-zone':''});
  private right=h('article.bill-detail');
  private desc=h('div.bill-detail-copy');
  private series:HTMLElement[]=[];
  private index=-1;
  private selected='';
  private detail:HTMLElement[]=[];
  constructor(ui:Ui){
    super(ui,'stories','playbill');
    const g=this.game=this.c.game as Game;
    this.el.append(h('div.bill-bg'));
    const byName=(id:string)=>g.acts.def(id);
    const count=(a:Season)=>a.ids.filter(k=>byName(k)).length;
    const done=(a:Season)=>a.ids.filter(k=>g.acts.times[k]||byName(k)?.done(g)).length;
    const on=g.activity;
    const storyFor=on??(g.flags.storyDone&&!g.flags.joseEnding?'jose_teatro':g.flags.joseEnding?originOf(this.c,g.who):null);
    const start=Math.max(0,featured.findIndex(a=>storyFor&&a.ids.includes(storyFor)));
    const header=h('header.bill-head',h('div',h('small','GARÚA   /   LIMA, PERÚ'),h('h1',bi(storiesName))),
      h('button.bill-return',{'data-nav':'',onclick:()=>this.back()},bi(l('Volver','Go back'))));
    if(!on){
      const studio=h('button.bill-studio',{'data-nav':'',onclick:()=>{
        sfx(this.c,'ok');
        window.open('/?taller=1&lang='+getLang(),'_blank','noopener,noreferrer');
      }},bi(l('Taller de postales ↗','Postcard studio ↗')));
      header.insertBefore(studio,header.lastChild);
    }else{
      const now=byName(on);
      if(now)header.insertBefore(h('button.bill-exit',{'data-nav':'',onclick:()=>void this.leave(now)},
        h('span',bi(now.title)),h('b',bi(l('Dejar actividad','End activity')))),header.lastChild);
    }
    featured.forEach((season,i)=>{
      const e=h('button.bill-series',{'data-nav':'','data-first':i===start?'':null,onclick:()=>{
        this.choose(i);this.ui.layers.auto(this.detail.find(x=>x.getAttribute('data-story')===this.selected)??this.detail[0]);
      }},h('small',String(i+1).padStart(2,'0')),h('b',bi(season.title)),h('span',done(season)+' / '+count(season)));
      e.addEventListener('focused',()=>this.choose(i));
      e.addEventListener('mouseenter',()=>this.choose(i));
      this.rail.append(e);this.series.push(e);
    });
    const pace=bi(paceNames[g.live.pace]??paceNames[1]);
    const paceButton=h('button.bill-pace',{'data-nav':'',onclick:()=>{
      g.live.setPace((g.live.pace+1)%3);setL(pace,paceNames[g.live.pace]);sfx(this.c,'ok');
    }},bi(l('Sucesos en la calle','Street encounters')),h('b',pace,'  ›'));
    const body=h('div.bill-body',h('aside',this.rail,paceButton),this.right);
    this.el.append(header,body);
    this.choose(start,storyFor??'');
    this.hints([['ok',l('Elegir','Select')],['back',l('Volver','Back'),()=>this.back()]]);
  }
  private choose(i:number,prefer=''){
    if(this.index===i)return;
    this.index=i;const a=featured[i],g=this.game;
    this.series.forEach((e,j)=>e.setAttribute('aria-pressed',String(i===j)));
    const defs=a.ids.map(k=>g.acts.def(k)).filter((d):d is ActDef=>!!d);
    const origin=a===featured[1]?'maca':a===featured[2]?'teo':null;
    const own=origin&&originOf(this.c,origin);
    const hero=origin?displayName(this.c,origin):null;
    const artwork=h('div.bill-print',picture(a.motif,a.tone,1.25));
    const rows=h('div.bill-rows',{'data-zone':''});
    const k=defs.find(q=>q.id===prefer)??defs.find(q=>q.id===own&&!q.done(g))??defs.find(q=>!q.done(g)&&g.acts.open(q))??defs[0];
    clear(this.right);this.detail=[];
    this.right.append(h('div.bill-hero',artwork,h('div',h('small',hero&&hero!==tr(a.title)?hero:bi(a.title)),h('h2',bi(a.sub)))),rows,this.desc);
    if(!k){clear(this.desc).append(bi(l('Cargando la cartelera…','Loading the programme…')));return;}
    defs.forEach((d,n)=>{
      const seen=d.done(g)>0||!!g.acts.times[d.id],mine=d.id===own;
      const e=h('button.bill-chapter',{'data-nav':'','data-story':d.id,onclick:()=>{
        if(this.selected!==d.id){this.select(d);return;}
        this.play(d);
      }},h('small',String(n+1).padStart(2,'0')),h('b',bi(d.title)),
        mine?h('i',bi(l('Tu pasado','Your past'))):null,h('span',seen?'✓':'›'));
      e.addEventListener('focused',()=>this.select(d));e.addEventListener('mouseenter',()=>this.select(d));
      rows.append(e);this.detail.push(e);
    });
    this.select(k);
  }
  private select(d:ActDef){
    this.selected=d.id;
    this.detail.forEach(e=>e.setAttribute('aria-pressed',String(e.getAttribute('data-story')===d.id)));
    const g=this.game,denied=g.acts.blocked(d),story=d.best?.(g);
    const action=g.acts.times[d.id]?l('Volver a jugar','Replay'):l('Viajar y jugar','Travel and play');
    const closed=d.hours&&!g.clock.within(...d.hours);
    const target=g.acts.nearest(d);
    const play=h('button.bill-start',{'data-nav':'','data-off':denied?'':null,disabled:!!denied,onclick:()=>this.play(d)},
      bi(closed?l('Esperar y jugar','Wait and play'):action),'  ›');
    const locate=h('button.bill-pin',{'data-nav':'',disabled:!target,onclick:()=>{
      if(target){this.ui.map.setWaypoint([target.pos[0],target.pos[2]]);this.resume();sfx(this.c,'pin');}
    }},bi(l('Marcar ruta','Set route')));
    const info=denied??story??(closed?l('Abre a las '+g.clock.hhmm(d.hours![0]),'Opens at '+g.clock.hhmm(d.hours![0])):null);
    clear(this.desc).append(h('div.bill-copy',h('p',bi(d.desc)),h('small',info?bi(info):null)),h('div.bill-actions',play,locate));
  }
  private resume(){this.close();this.ui.pause(false);if(this.ui.phone.isOpen)this.ui.phone.close();}
  private play(d:ActDef){
    const reason=this.game.acts.blocked(d);
    if(reason){sfx(this.c,'back');return;}
    this.resume();
    void this.game.acts.visit(d.id).catch(e=>{
      console.warn('[stories]',e);
      this.game.hud.toast({es:'No pudimos empezar. Inténtalo desde el mapa.',en:'Couldn’t start. Try the map.'});
    });
  }
  private async leave(d:ActDef){
    const yes=await new Dialog(this.ui,l('¿Dejar la actividad?','Leave this activity?'),[
      {t:l('Dejarla','Leave it'),danger:true},{t:l('Seguir','Keep playing')}],d.title).ask();
    if(yes===0&&this.isOpen&&this.game.activity===d.id){this.game.stopActivity();this.resume();}
  }
}

