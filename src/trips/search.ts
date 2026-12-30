import type { District, Track } from './data';
import { make } from './entry';

export type Destination={label:string;x:number;z:number;kind:string;keys:string;near:number};
const common:Record<string,[string,string]>={
  road:['Vía','Street'],stop:['Parada','Stop'],address:['Dirección','Address'],park:['Parque','Park'],plaza:['Plaza','Square'],
  pharmacy:['Farmacia','Pharmacy'],books:['Librería','Bookshop'],restaurant:['Restaurante','Restaurant'],cafe:['Cafetería','Café'],
  hospital:['Hospital','Hospital'],clinic:['Clínica','Clinic'],hotel:['Hotel','Hotel'],bank:['Banco','Bank'],bar:['Bar','Bar'],
  university:['Universidad','University'],school:['Colegio','School'],museum:['Museo','Museum'],theatre:['Teatro','Theater'],
  gift:['Regalos','Gift shop'],gifts:['Regalos','Gift shop'],
  market:['Mercado','Market'],bakery:['Panadería','Bakery'],church:['Iglesia','Church'],busstop:['Paradero','Bus stop'],
  supermarket:['Supermercado','Supermarket'],station:['Estación','Station'],stadium:['Estadio','Stadium'],fuel:['Grifo','Gas station']
};
const key=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  .replace(/\bav(?:da)?\b/g,'avenida').replace(/\bjr\b/g,'jiron').replace(/\bpje\b/g,'pasaje')
  .replace(/\b(?:c|cl)\b/g,'calle').replace(/\bpto\b/g,'puerto').replace(/[^a-z0-9]+/g,' ').trim();
export function directory(d:District,path:Track,labels:string[],here:{x:number;z:number}){
  const all:Destination[]=[],roads=new Map<string,{x:number;z:number;len:number}>();
  function add(label:string,x:number,z:number,kind:string,aliases?:string[]){
    if(!label||Math.abs(x)>d.w-1||Math.abs(z)>d.h-1)return;
    const words=[label,...(aliases||[]),...(common[kind]||[])].join(' ');
    all.push({label,x,z,kind,keys:key(words),near:Math.round(Math.hypot(here.x-x,here.z-z))});
  }
  path.indices.forEach((k,i)=>add(labels[i],...path.trace[k],'stop'));
  for(const [name,cat,x,z,aliases] of d.places||[])add(name,x,z,cat,aliases);
  for(const [id,[n,street]] of Object.entries(d.numbers||{})){
    // A bare, non-unique door number is useful on the plaque only.
    if(!street)continue;
    const [ring,,,front]=d.lots[+id];
    const a=ring[front],b=ring[(front+1)%ring.length];
    add(street+' '+n,(a[0]+b[0])/2,(a[1]+b[1])/2,'address');
  }
  for(const [,,name,ring] of d.roads){
    if(!name)continue;
    for(let i=1;i<ring.length;i++){
      const [x,z]=ring[i-1],[u,v]=ring[i];
      const len=Math.hypot(x-u,z-v),a=(x+u)/2,b=(z+v)/2;
      if(Math.abs(a)<d.w-8&&Math.abs(b)<d.h-8&&len>(roads.get(name)?.len??0))roads.set(name,{x:a,z:b,len});
    }
  }
  for(const [n,p] of roads)add(n,p.x,p.z,'road');
  return all;
}
export function matches(all:Destination[],text:string){
  const s=key(text),terms=s.split(' ').filter(Boolean);
  if(!s)return all.filter(x=>x.kind==='stop');
  const score=(entry:Destination)=>key(entry.label)===s?0:entry.keys.startsWith(s)?1:entry.keys.includes(s)?2:3;
  const results=all.filter(e=>terms.every(t=>/^\d+$/.test(t)?e.keys.split(' ').includes(t):e.keys.includes(t)));
  return results.sort((a,b)=>score(a)-score(b)||a.near-b.near||a.label.localeCompare(b.label)).slice(0,8);
}
export function search(all:Destination[],es:boolean,travel:(x:number,z:number,label:string)=>boolean,focus:(to?:Destination)=>void){
  const root=make('div','tr-search'),field=make('input',''),list=make('div','tr-suggestions');
  field.type='search';field.autocomplete='off';field.spellcheck=false;field.enterKeyHint='go';
  field.placeholder=es?'Buscar calle, lugar o dirección':'Search streets, places or addresses';
  field.setAttribute('aria-label',field.placeholder);
  field.setAttribute('role','combobox');field.setAttribute('aria-autocomplete','list');
  field.setAttribute('aria-controls','tr-hits');list.id='tr-hits';list.setAttribute('role','listbox');
  root.append(field,list);
  let results:Destination[]=[],index=0;
  const close=()=>{
    field.setAttribute('aria-expanded','false');field.removeAttribute('aria-activedescendant');
    list.hidden=true;focus();
  };
  close();
  const pick=(i:number,scroll=true)=>{
    if(!results.length){focus();return;}
    index=(i+results.length)%results.length;
    for(let k=0;k<results.length;k++)list.children[k].setAttribute('aria-selected',String(k===index));
    const active=list.children[index];
    field.setAttribute('aria-activedescendant',active.id);
    if(scroll)active.scrollIntoView({block:'nearest'});
    focus(results[index]);
  };
  const go=(d?:Destination)=>{
    if(!d)return;
    if(!travel(d.x,d.z,d.label)){field.blur();close();}
  };
  const update=()=>{
    results=matches(all,field.value);list.replaceChildren();
    for(const [i,d]of results.entries()){
      const b=make('button',''),cat=common[d.kind]?.[es?0:1]??(es?'Lugar':'Place');
      b.id='tr-hit-'+i;b.type='button';b.tabIndex=-1;b.setAttribute('role','option');
      b.append(make('strong','',d.label),make('small','',cat+' · '+(d.near<1000?d.near+' m':(d.near*.001).toFixed(1)+' km')));
      b.onpointerenter=e=>{if(e.pointerType==='mouse')pick(i,false);};
      b.onmousedown=e=>e.preventDefault();b.onclick=()=>go(d);
      list.append(b);
    }
    if(!results.length)list.append(make('div','',es?'Sin coincidencias en esta zona':'No matches in this district'));
    field.setAttribute('aria-expanded','true');list.hidden=false;pick(0,false);
  };
  field.oninput=field.onfocus=update;field.onclick=()=>{if(list.hidden)update();};
  root.addEventListener('focusout',e=>{if(!root.contains(e.relatedTarget as Node))close();});
  field.onkeydown=e=>{
    if(e.isComposing)return;
    if(e.key==='Escape'){e.preventDefault();field.blur();close();return;}
    if(e.key==='Enter'){e.preventDefault();go(results[index]);}
    if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();pick(index+(e.key==='ArrowUp'?-1:1));}
  };
  return root;
}
