import { assetURL } from '../core/gbin';
import { rides, getRide, tripURL, backURL, clock, type Ride } from './data';
import './trips.css';
import { readBest } from './share';

export function make<K extends keyof HTMLElementTagNameMap>(name:K,cls='',text=''){
  const n=document.createElement(name);
  n.className=cls;
  if(text)n.textContent=text;
  return n;
}
export function button(cls:string,label:string,fn:()=>void) {
  const b=make('button',cls,label);b.type='button';b.onclick=fn;return b;
}
export function labelTime(h:number) {
  const t=Math.round(h*60);
  return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');
}
export function icon(name:string) {
  const paths={
    arrow:'M4 12h16m-7-7 7 7-7 7',back:'M20 12H4m7-7-7 7 7 7',
    go:'M6 4l13 8-13 8Z',check:'m4 12 5 5L20 6',
    pin:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
    map:'m3 5 6-2 6 3 6-2v15l-6 2-6-3-6 2Z M9 3v15m6-12v15',
    attack:'m4 14 4-2 2-7 3-2 3 5 4 3-3 6-4 4-6-1zM8 12l2 3m1-7 3 3',weapon:'M14 5h6v6M20 5l-8 8M4 13v6h6M4 19l8-8',
    pause:'M8 4v16m8-16v16', camera:'M3 7h5l2-3h4l2 3h5v13H3Z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
    sound:'M3 9h4l5-4v14l-5-4H3Zm13-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
    mute:'M3 9h4l5-4v14l-5-4H3Zm13 0 6 6m0-6-6 6',
    duel:'M3 21V4m0 1 6-2 6 3 6-2v10l-6 2-6-3-6 2M9 3v10m6-7v10',
    wheel:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM3 10q9-4 18 0M3 12q7 0 8 9m10-9q-7 0-8 9',
    exit:'M14 8V3H4v18h10v-5M9 12h12m-4-4 4 4-4 4',jump:'M12 19V3m-7 7 7-7 7 7M4 21h16',
    replay:'M6 6a9 9 0 1 1-2.5 10M4 3v6h6',
    brake:'M5 5q-5 7 0 14M19 5q5 7 0 14M9 17V7h4a3 3 0 0 1 0 6H9m3 0 4 4',
    gas:'M5 16l7-7 7 7M5 10l7-7 7 7M5 22l7-7 7 7',
    cross:'M9 2h6v7h7v6h-7v7H9v-7H2V9h7Z',more:'M5 6h14M5 12h14M5 18h14',
    close:'M5 5l14 14M5 19 19 5'
  };
  const n=document.createElementNS('http://www.w3.org/2000/svg','svg');
  n.setAttribute('viewBox','0 0 24 24');n.setAttribute('aria-hidden','true');
  const path=document.createElementNS(n.namespaceURI,'path');
  path.setAttribute('d',paths[name]??paths.arrow);n.append(path);return n;
}
type Chart={area:string;meters:number;stops:number[];track:number[];veins:number[][];outline:number[]};
const number=(i:number)=>String(i+1).padStart(2,'0');
function preview(canvas:HTMLCanvasElement,chart:Chart,roads:number[][],color:string,t:number) {
  const c=canvas.getContext('2d')!;
  const w=canvas.width,h=canvas.height;c.clearRect(0,0,w,h);
  const path=chart.track;
  if(!path.length)return;
  const xx=path.filter((_,i)=>i%2===0),zz=path.filter((_,i)=>i%2===1);
  const xa=Math.min(...xx),xb=Math.max(...xx),za=Math.min(...zz),zb=Math.max(...zz);
  const s=Math.min((w-102)/(xb-xa||1),(h-73)/(zb-za||1));
  c.save();c.translate(w*.5,h*.5);c.scale(s,s);c.translate(-(xa+xb)*.5,-(za+zb)*.5);
  const line=(a:number[])=>{c.moveTo(a[0],a[1]);for(let i=2;i<a.length;i+=2)c.lineTo(a[i],a[i+1]);};
  c.strokeStyle='#c2dbd143';c.lineWidth=2/s;c.beginPath();
  for(const a of roads)line(a);
  c.stroke();c.lineCap=c.lineJoin='round';c.beginPath();line(path);c.lineWidth=12/s;c.strokeStyle='#0b1921';c.stroke();
  c.strokeStyle=color;c.lineWidth=6.8/s;c.stroke();
  c.save();c.strokeStyle='#fff5cf';c.setLineDash([6/s,64/s]);c.lineDashOffset=-t*38/s;c.lineWidth=3.2/s;c.stroke();c.restore();
  for(let j=0;j<chart.stops.length;j+=2){
    c.beginPath();c.arc(chart.stops[j],chart.stops[j+1],(j===6?12:9)/s,0,Math.PI*2);c.lineWidth=4.5/s;
    c.fillStyle=j===0?'#10191b':j===6?color:'#fff4d7';c.fill();c.strokeStyle=j===0?color:'#081417';c.stroke();
  }
  c.restore();
}
async function menu(root:HTMLElement,es:boolean) {
  const tr=(s:string,e:string)=>es?s:e;
  root.classList.add('tr-menu');
  const header=make('header','tr-top');
  const back=button('tr-back',tr('Volver al juego','Back to game'),()=>location.assign(backURL()));
  back.prepend(icon('back'));
  const lang=button('tr-lang',es?'EN':'ES',()=>location.replace(tripURL('routes',!es)));
  const wordmark=make('b','tr-mark','GARÚA');
  header.append(back,wordmark,lang);
  const body=make('div','tr-body'),side=make('aside','tr-side');
  const info=make('div','tr-summary');
  info.append(make('div','tr-kicker',tr('Lima · Callao · La Libertad','Lima · Callao · La Libertad')),
    make('h1','',tr('Rutas del Perú','Peru road trips')),make('p','',tr('13 rutas  /  39 paradas  /  31,7 km','13 routes  /  39 stops  /  31.7 km')));
  const list=make('nav','tr-list');
  list.setAttribute('aria-label',tr('Destinos','Destinations'));
  side.append(info,list);
  const hero=make('section','tr-hero'),poster=make('div','tr-poster');
  const line=make('div','tr-routeNo'),badge=make('b',''),now=make('span',''),period=button('tr-year','Lima 2077',()=>{future=!future;show(active);});
  period.setAttribute('aria-label',tr('Cambiar a la versión nocturna del futuro','Toggle the future night version'));
  line.append(badge,now,period);
  const panel=make('section','tr-ticket'),blurb=make('div','tr-blurb'),chart=make('div','tr-chart');
  const title=make('h2'),tag=make('div','tr-kicker'),note=make('p','tr-note');
  const primary=button('tr-primary',tr('Iniciar ruta','Start trip'),()=>location.assign(tripURL(rides[active].id,es,future)));
  primary.append(icon('arrow'));
  const best=make('span','tr-best'),buttons=make('div','tr-launch');
  buttons.append(primary,best);
  const canvas=make('canvas');canvas.width=650;canvas.height=300;
  const from=make('span'),to=make('span'),span=make('div','tr-span');
  span.append(from,icon('arrow'),to);
  chart.append(canvas,span);
  blurb.append(tag,title,note,buttons);
  panel.append(blurb,chart);
  hero.append(poster,line,panel);
  const foot=make('div','tr-credits');
  const mapLicense=make('a','',tr('Datos y licencias','Data and licences'));
  mapLicense.href=tripURL('credits',es);
  const studio=make('a','tr-studio',tr('Taller de postales ↗','Postcard studio ↗'));
  studio.href='/?taller=1&lang='+(es?'es':'en');studio.target='_blank';studio.rel='noopener noreferrer';
  foot.append(make('span','',tr('Los sectores se cargan por separado. Tu partida se conserva.','Areas load separately. Your campaign save stays intact.')),studio,mapLicense);
  body.append(side,hero);root.append(header,body,foot);
  let charts:Record<string,Chart>={},active=0,future=false;
  try {const sel=sessionStorage.getItem('garua.trip.select');const at=rides.findIndex(r=>r.id===sel);if(at>=0)active=at;}catch{}
  const items=rides.map((r,i)=>{
    const b=button('tr-stop','',()=>show(i));
    b.style.setProperty('--line',r.color);b.dataset.ride=r.id;
    b.append(make('span','tr-num',number(i)),make('b','',r.name),make('span','tr-km',''),icon('arrow'));
    list.append(b);return b;
  });
  const show=(i:number,immediate=false)=>{
    active=(i+rides.length)%rides.length;
    const r=rides[active];
    const tone=future?'#74fbd8':r.color;
    root.style.setProperty('--route',tone);
    root.classList.toggle('tr-2077',future);
    for(const [k,b] of items.entries())b.setAttribute('aria-current',String(k===active));
    items[active].scrollIntoView({block:'nearest',inline:'center',behavior:immediate?'instant':'smooth'});
    poster.style.backgroundImage='url("'+assetURL('mobile/art/trips/'+r.id+'.webp')+'"),url("'+assetURL('mobile/art/landscape.webp')+'")';
    period.setAttribute('aria-pressed',String(future));period.textContent=future?tr('2077 · Activado','2077 · On'):tr('Probar 2077','Try 2077');
    badge.textContent=tr('Ruta ','Route ')+number(active);now.textContent=(future?'23:00':labelTime(r.hour))+'  ·  '+r.name;
    tag.textContent=(es?r.tag:r.tagEN)+'   /   '+(future?'2077':r.vehicle===9?'Mototaxi':r.vehicle===7?'Combi':r.vehicle===0?'Taxi':tr('Auto','Car'));
    title.textContent=es?r.title:r.en;note.textContent=es?r.intro:r.introEN;
    from.textContent=r.stops[0];to.textContent=r.stops[3];
    const time=readBest(r.id,future)?.time;
    best.textContent=time?tr('Récord ','Best ')+clock(time):charts[r.id]?((charts[r.id].meters/1000).toFixed(2)+' km'):'';
    try{sessionStorage.setItem('garua.trip.select',r.id);}catch{}
  };
  show(active,true);
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape')back.click();
    if(e.key.startsWith('Arrow')){show(active+(/Right|Down/.test(e.key)?1:-1));e.preventDefault();}
    if(e.key==='Enter'&&(document.activeElement===document.body||list.contains(document.activeElement))){e.preventDefault();primary.click();}
  });
  try{
    const resp=await fetch(assetURL('mobile/trips/charts.json'));
    if(!resp.ok)throw Error('charts');
    charts=await resp.json();
    for(const [i,b]of items.entries())b.querySelector('.tr-km')!.textContent=(charts[rides[i].id].meters/1000).toFixed(1)+' km';
    show(active,true);
    let last=-1000,lastId='';
    const draw=(ms:number)=>{
      const r=rides[active],key=r.id+future;
      if(key!==lastId||(ms-last>65&&!matchMedia('(prefers-reduced-motion:reduce)').matches)){
        const c=charts[r.id];preview(canvas,c,charts[c.area].veins,future?'#74fbd8':r.color,ms/1000);
        last=ms;lastId=key;
      }
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  }catch{chart.hidden=true;}
}
function credits(root:HTMLElement,es:boolean) {
  const section=make('section','tr-print');
  section.append(make('h1','',es?'Rutas del Perú':'Peru road trips'),
    make('p','',es?'Calles y huellas de edificios a escala local. Alturas, interiores, fachadas, tráfico, diálogos y recorridos se han adaptado para el juego. Estas rutas no sirven para navegación.':
    'Street and building footprints use local map scale. Heights, interiors, façades, traffic, dialogue and itineraries are adapted for the game. These routes are for play only.'),
    make('p','',es?'La base geográfica de esta expansión está disponible bajo ODbL 1.0. Los archivos GBIN contienen mapas y geometría. El código, los modelos y la música del juego son independientes.':
    'This expansion’s geodata is available under ODbL 1.0. The GBIN files contain the map and geometry database. Game code, models and music are separate.'));
  for(const [label,href] of [[es?'Datos, código y licencias de GARÚA ↗':'GARÚA data, source and licenses ↗','/licenses/'],['© OpenStreetMap contributors','https://www.openstreetmap.org/copyright'],['Geofabrik · Perú','https://download.geofabrik.de/south-america/peru.html'],['Overture Maps Foundation · Microsoft · Google Open Buildings','https://docs.overturemaps.org/attribution/'],['Open Database License 1.0','https://opendatacommons.org/licenses/odbl/1-0/']]) {
    const link=make('a','',label);link.href=href;link.target='_blank';link.rel='noopener noreferrer';section.append(link);
  }
  section.append(make('h2','',es?'Descargas':'Downloads'));
  for(const r of rides.filter(r=>r.id===r.area)){
    const link=make('a','',r.name+' · GBIN');link.download=r.id+'.gbin';link.href=assetURL('mobile/trips/'+link.download);section.append(link);
  }
  section.append(button('tr-primary',es?'Volver':'Back',()=>location.assign(tripURL('routes',es))));
  root.append(section);
}
export async function openTrips(es:boolean,mobile:boolean) {
  const root=make('main','tr-root');
  document.body.append(root);
  document.documentElement.lang=es?'es':'en';
  const query=new URLSearchParams(location.search),id=query.get('trip')!,ride=getRide(id);
  if(!ride){
    if(id==='credits')credits(root,es);else { (globalThis as any).cuenta?.(-2);void menu(root,es); }
  }else{
    try{
      if(query.get('lab')==='1') {
        const { observe }=await import('./lab/view');
        await observe(root,ride,es,mobile);
      } else {
        const { journey }=await import('./journey');
        await journey(root,ride,es,mobile,query.get('year')==='2077');
      }
    }catch(e){
      console.error('[Trips]',e);
      root.replaceChildren();
      const section=make('section','tr-print');
      section.append(make('h2','',es?'No se pudo abrir la ruta':'Couldn’t load this trip'),
        make('p','',es?'Revisa tu conexión y que WebGL 2 esté disponible.':'Check your connection and WebGL 2 support.'),
        button('tr-primary',es?'Reintentar':'Retry',()=>location.reload()),
        button('tr-back',es?'Volver a rutas':'Back to trips',()=>location.assign(tripURL('routes',es))));
      root.append(section);
    }
  }
  window.dispatchEvent(new Event('garua:ready'));
}
