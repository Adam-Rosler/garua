import type { Match } from './destinations';
import { icon } from './icons';
import { distance, formatDistance, type Point } from './types';

type Source = { from:Point; matches:Match[] };
const label:Record<Match['type'],[string,string]>={
  address:['Dirección','Address'],street:['Calle','Street'],zone:['Barrio','Neighborhood'],district:['Distrito','District'],
  place:['Lugar','Place'],park:['Parque','Park'],food:['Comida','Food'],shop:['Tienda','Shop'],
  school:['Educación','Education'],
};

export class MapSearch {
  private root=document.createElement('div');
  private input:HTMLInputElement;
  private clear:HTMLButtonElement;
  private results:HTMLElement;
  private list:HTMLElement;
  private status:HTMLElement;
  private rows:Match[]=[];
  private current=-1;
  get open(){return !this.results.hidden;}

  constructor(map:HTMLElement,private es:boolean,private find:(q:string)=>Source,
    private choose:(point:Match)=>void,signal:AbortSignal){
    const root=this.root;
    const hint=es?'Dirección, calle o lugar':'Address, street or place';
    root.className='mh-map-search';
    root.innerHTML=`
      <div class="mh-find-box">
        <label for="mh-query">${icon('search')}</label>
        <input id="mh-query" type="search" autocomplete="off" spellcheck="false" autocapitalize="off"
          autocorrect="off" enterkeyhint="search" maxlength="80" placeholder="${hint}" aria-label="${hint}"
          role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="mh-matches" disabled>
        <button class="mh-find-clear" type="button" hidden aria-label="${es?'Borrar búsqueda':'Clear search'}">${icon('close')}</button>
      </div>
      <section class="mh-find-results" hidden>
        <p role="status"></p>
        <div id="mh-matches" role="listbox" aria-label="${es?'Resultados':'Results'}"></div>
      </section>`;
    map.append(root);
    this.input=root.querySelector('input')!;
    this.clear=root.querySelector('button')!;
    this.results=root.querySelector('section')!;
    this.status=root.querySelector('p')!;
    this.list=root.querySelector('[role=listbox]')!;
    const update=()=>this.update();
    this.input.addEventListener('focus',update,{signal});
    this.input.addEventListener('input',update,{signal});
    this.input.addEventListener('click',()=>{if(!this.open)this.update();},{signal});
    root.addEventListener('keydown',e=>{
      // While typing, M and Escape belong to this field, not the game.
      e.stopPropagation();
      if(e.isComposing)return;
      if(e.key==='Escape'){e.preventDefault();this.dismiss();return;}
      if(e.target!==this.input||!this.rows.length)return;
      if(e.key==='Enter'){
        e.preventDefault();
        if(this.current>=0||this.input.value.trim())this.select(Math.max(0,this.current));
        return;
      }
      if(e.key==='ArrowUp'||e.key==='ArrowDown'){
        e.preventDefault();
        const dir=e.key==='ArrowUp'?-1:1;
        this.highlight(((this.current<0&&dir<0?0:this.current)+dir+this.rows.length)%this.rows.length);
      }
    },{signal});
    root.addEventListener('keyup',e=>e.stopPropagation(),{signal});
    this.clear.addEventListener('click',()=>{
      this.input.value='';this.input.focus({preventScroll:true});this.update();
    },{signal});
    this.list.addEventListener('mousedown',e=>e.preventDefault(),{signal});
    map.addEventListener('focusin',e=>{
      if(this.open&&!root.contains(e.target as Node))this.dismiss();
    },{signal});
    map.addEventListener('pointerdown',e=>{
      if(this.open&&!root.contains(e.target as Node)&&!(e.target instanceof HTMLCanvasElement))this.dismiss();
    },{capture:true,signal});
    window.visualViewport?.addEventListener('resize',this.resize,{signal});
    window.visualViewport?.addEventListener('scroll',this.resize,{signal});
    window.addEventListener('resize',this.resize,{signal});
  }

  ready(){this.input.disabled=false;}
  refresh(){if(this.open)this.update();}
  private resize=()=>{
    if(!this.open)return;
    const viewport=window.visualViewport;
    const bottom=viewport?viewport.height+viewport.offsetTop:window.innerHeight;
    const top=this.results.getBoundingClientRect().top;
    this.results.style.maxHeight=Math.max(60,bottom-top-14)+'px';
  };
  private update(){
    const q=this.input.value,es=this.es;
    const {matches,from}=this.find(q);
    this.rows=matches;
    this.clear.hidden=!q;
    this.results.hidden=false;
    this.root.parentElement?.classList.add('mh-searching');
    this.input.setAttribute('aria-expanded','true');
    this.input.removeAttribute('aria-activedescendant');
    this.current=-1;
    this.status.textContent=!matches.length
      ?q.trim()?(es?'Sin coincidencias. Prueba otro nombre.':'No matches. Try another name.'):
        (es?'Escribe una calle, barrio o lugar.':'Enter a street, neighborhood or place.')
      :q.trim()?(es?'Resultados':'Results')+' · '+matches.length:(es?'Cerca de ti':'Nearby');
    const nodes=matches.map((m,i)=>{
      const b=document.createElement('button');
      b.type='button';b.className='mh-match';b.tabIndex=-1;b.id='mh-result-'+i;
      b.dataset.kind=m.type;
      b.setAttribute('role','option');b.setAttribute('aria-selected','false');
      b.innerHTML=icon(m.type==='school'?'school':'pin')+'<span><strong></strong><small></small></span><b></b>';
      b.querySelector('strong')!.textContent=m.name;
      b.querySelector('small')!.textContent=label[m.type][es?0:1];
      b.querySelector('b')!.textContent=formatDistance(distance(m,from),es);
      b.onclick=()=>this.select(i);
      return b;
    });
    this.list.replaceChildren(...nodes);
    this.results.scrollTop=0;
    this.resize();
  }
  private highlight(i:number){
    const nodes=this.list.children;
    nodes[this.current]?.setAttribute('aria-selected','false');
    this.current=i;
    const node=nodes[i];
    node.setAttribute('aria-selected','true');
    this.input.setAttribute('aria-activedescendant',node.id);
    node.scrollIntoView({block:'nearest'});
  }
  private select(i:number){
    const match=this.rows[i];
    if(match){this.dismiss();this.choose(match);}
  }
  dismiss(){
    this.input.blur();this.input.value='';
    this.input.setAttribute('aria-expanded','false');
    this.input.removeAttribute('aria-activedescendant');
    this.clear.hidden=this.results.hidden=true;
    this.root.parentElement?.classList.remove('mh-searching');
    this.list.replaceChildren();this.rows=[];
  }
}
