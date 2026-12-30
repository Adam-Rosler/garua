import { models, stamps, street, gallery, unit, venue } from './catalog';
import { assetURL } from '../core/gbin';
import { clock } from '../trips/data';
import type { Display } from './display';
import './showroom.css';

let pending:Promise<void>|undefined;
const create=<K extends keyof HTMLElementTagNameMap>(tag:K,cls:string,label='')=>{
  const el=document.createElement(tag);el.className='zc-'+cls;el.textContent=label;return el;
};
const number=(n:number)=>String(n).padStart(2,'0');
const safeRead=()=>{try{return Number(localStorage.getItem('garua.vitrina'))||0;}catch{return 0;}};
function run(es:boolean,done:()=>void,signal?:AbortSignal,previewOnly=false) {
  if(signal?.aborted){done();return;}
  const t=(s:string,en:string)=>es?s:en;
  const root=create('dialog','showroom'),panel=create('section','case');
  root.id='garua-collection';
  root.setAttribute('aria-label',t('Miniaturas de GARÚA en Zoladi Perú','GARÚA miniature cars at Zoladi Perú'));
  const head=create('header','head'),logo=create('strong','logo',venue),location=create('div','location');
  location.append(create('b','street',street+' · '+unit),create('span','gallery',gallery+' / Miraflores'));
  const actions=new AbortController();
  const btn=(cls:string,label:string,title:string,action:()=>void)=>{
    const b=create('button',cls,label);
    b.title=title;b.setAttribute('aria-label',title);b.type='button';b.onclick=action;return b;
  };
  let scene:Display|undefined,dead=false;
  const previous=document.activeElement;
  const close=()=>{
    if(dead)return;
    dead=true;
    actions.abort();scene?.dispose();scene=undefined;
    root.close();root.remove();
    if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});
    done();
  };
  signal?.addEventListener('abort',close,{once:true,signal:actions.signal});
  head.append(logo,location,btn('close','×',t('Cerrar vitrina','Close display'),close));
  const stage=create('div','stage'),preview=create('img','preview'),badge=create('span','badge');
  const title=create('div','title'),brand=create('span','mark',t('GARÚA   /   MINIATURAS','GARÚA   /   MINIATURES'));
  title.append(brand,badge);
  preview.draggable=false;
  const main=create('div','plinth'),caption=create('div','caption');
  const model=create('h2','model'),meta=create('span','type'),hint=create('span','hint');
  caption.append(meta,model);
  caption.setAttribute('aria-live','polite');caption.setAttribute('aria-atomic','true');
  const tray=create('div','tray'),track=create('div','track'),footer=create('footer','footer');
  const counter=create('strong','number'),progress=create('span','progress');
  const serial=create('div','serial'),route=create('div','route');
  const canSpin=!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let spin=canSpin;
  const automatic=btn('spin','',t('Giro automático','Automatic spin'),()=>{
    spin=!spin;setSpin();scene?.spin(spin);
  });
  const setSpin=()=>{
    automatic.setAttribute('aria-pressed',String(spin));
    automatic.textContent=spin?t('Ⅱ   Pausa','Ⅱ   Pause'):t('▷   Girar','▷   Rotate');
  };
  const snap=btn('photo','',t('Guardar postal como imagen PNG','Save postcard as PNG'),()=>{
    const canvas=document.createElement('canvas');canvas.width=1440;canvas.height=1000;
    const g=canvas.getContext('2d')!;
    const grad=g.createRadialGradient(740,358,75,700,530,1000);
    grad.addColorStop(0,'#3d4b52');grad.addColorStop(1,'#091823');g.fillStyle=grad;g.fillRect(0,0,1440,1000);
    const shot=scene?.frame()??preview;
    if(!shot.width||!shot.height)return;
    const size=Math.min(1630/shot.width,880/shot.height);
    g.drawImage(shot,720-shot.width*size/2,472-shot.height*size/2,shot.width*size,shot.height*size);
    g.fillStyle=models[value].ink;g.fillRect(0,0,1440,12);
    g.font='800 38px ZCText, sans-serif';g.fillText(brand.textContent!,62,86);
    g.textAlign='right';g.fillText(badge.textContent!,1378,86);
    g.textAlign='left';g.fillStyle='#fff4dc';g.font='800 100px ZCDisplay, sans-serif';
    g.fillText(model.textContent!,61,925,820);
    g.font='700 40px ZCText, sans-serif';g.textAlign='right';g.fillText(venue,1378,875);
    g.font='500 25px ZCText, sans-serif';g.fillText(street+' · '+unit,1378,923);
    const a=document.createElement('a');
    a.download='garua-'+number(value+1)+'-zoladi.png';a.href=canvas.toDataURL('image/png');a.click();
  });
  snap.textContent=t('↓   Postal','↓   Postcard');
  const tools=create('div','tools');
  tools.append(automatic,snap);
  const stamp=create('div','stamp');
  serial.append(counter,progress);
  route.append(stamp,hint);footer.append(serial,route,tools);
  tray.append(track,footer);
  const data=models.map((_,i)=>stamps(i));
  const complete=data.flat().filter(q=>Number.isFinite(q.time)).length;
  counter.textContent=number(complete)+' / 13';
  progress.textContent=t('Rutas','Routes');
  const tiles=models.map((m,i)=>{
    const b=btn('tile','',m.name,()=>select(i));
    b.style.setProperty('--body',m.ink);
    b.append(create('span','index',number(i+1)),create('span','short',m.name));
    if(data[i].some(d=>Number.isFinite(d.time)))b.append(create('span','won','✓'));
    track.append(b);return b;
  });
  let value=0;
  const select=(index:number)=>{
    value=(index+models.length)%models.length;
    const m=models[value],runs=data[value];
    const valid=runs.filter(d=>Number.isFinite(d.time));
    const r=valid.length?valid:runs;
    panel.style.setProperty('--enamel',m.ink);
    badge.textContent='Nº '+number(value+1)+' / '+number(models.length)+'     ·     1:64';
    meta.textContent=m.type[es?0:1];
    model.textContent=m.name;
    preview.src=assetURL('mobile/art/collection/'+m.variant+'.webp');preview.alt=m.name;
    stamp.textContent=valid.length?t('Sello conseguido','Stamp earned'):t('Gana el sello en Rutas del Perú','Earn the stamp in Peru road trips');
    stamp.classList.toggle('zc-complete',!!valid.length);
    hint.textContent=r.map(x=>x.name+(Number.isFinite(x.time)?'  '+clock(x.time):'')).join('  ·  ');
    for(let i=0;i<tiles.length;i++)tiles[i].setAttribute('aria-pressed',String(i===value));
    const tile=tiles[value],offset=tile.offsetLeft-(track.clientWidth-tile.offsetWidth)/2;
    track.scrollLeft=Math.max(0,offset);
    preview.hidden=false;
    if(scene){scene.show(value);preview.hidden=true;}
    try{localStorage.setItem('garua.vitrina',String(value));}catch{}
  };
  const back=btn('previous','‹',t('Anterior','Previous'),()=>select(value-1));
  const next=btn('next','›',t('Siguiente','Next'),()=>select(value+1));
  const drag=create('span','drag',t('Arrastra para girar','Drag to rotate'));
  main.append(preview);stage.append(main,title,caption,drag,back,next);panel.append(head,stage,tray);root.append(panel);
  document.body.append(root);root.showModal();root.oncancel=e=>{e.preventDefault();close();};
  const keys=(e:KeyboardEvent)=>{
    e.stopImmediatePropagation();
    if(e.type==='keyup')return;
    if(e.key==='Escape'){e.preventDefault();close();}
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();select(value+(e.key==='ArrowLeft'?-1:1));}
  };
  for(const type of ['keydown','keyup'] as const)window.addEventListener(type,keys,{capture:true,signal:actions.signal});
  if(document.pointerLockElement)document.exitPointerLock();
  setSpin();automatic.hidden=drag.hidden=true;
  select(Math.max(0,Math.trunc(safeRead())%models.length)||0);
  if(previewOnly)return;
  import('./display').then(async({display})=>{
    if(dead)return;
    const d=await display(main,()=>{
      if(!dead){scene?.dispose();scene=undefined;preview.hidden=false;automatic.hidden=drag.hidden=true;}
    },()=>{spin=false;setSpin();},actions.signal);
    if(dead){d.dispose();return;}
    scene=d;scene.spin(spin);scene.show(value);
    preview.hidden=true;automatic.hidden=drag.hidden=false;
  }).catch(()=>{
    scene?.dispose();scene=undefined;preview.hidden=false;automatic.hidden=drag.hidden=true;
  });
}
export function openShowroom(es:boolean,signal?:AbortSignal,previewOnly=false):Promise<void>{
  if(!pending)pending=new Promise<void>(resolve=>run(es,resolve,signal,previewOnly)).finally(()=>{pending=undefined;});
  return pending;
}
