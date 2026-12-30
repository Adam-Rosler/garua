import { Graphics } from '../../mobile/graphics';
import { readProfile } from '../../mobile/profile';
import { Streets } from '../../mobile/streets';
import type { Pose } from '../../mobile/navigation';
import { TripWorld } from '../world';
import { Fleet } from '../moto';
import { Traffic } from '../traffic';
import { poseAt } from '../guide';
import { button, make, icon, labelTime } from '../entry';
import { rides, tripURL, type Ride } from '../data';
import { Lookout } from './camera';
import { Study, hz, table, type Settings, type Reading } from './sampling';
import './lab.css';

const noop=()=>{};
const fixed=(n:number|null|undefined)=>n==null?'—':n.toFixed(1);
function plot(el:HTMLCanvasElement,study:Study,ref?:Study){
  const ctx=el.getContext('2d')!,w=el.width,h=el.height;
  ctx.clearRect(0,0,w,h);
  const span=Math.max(1,study.limit-1);
  const speed=Math.max(20,...[...study.series,...(ref?.series??[])].map(p=>p.speed||0));
  const peak=Math.ceil(speed/10)*10;
  const axis=88,spanW=w-axis-8;
  ctx.font='600 20px Route, sans-serif';ctx.fillStyle='#bdcec8';ctx.textAlign='left';
  ctx.fillText(peak+'',0,18);
  ctx.fillText('km/h',0,h*.5+7);
  ctx.fillText('0',0,h-2);
  ctx.lineWidth=1.6;ctx.strokeStyle='#c3f6ee39';ctx.setLineDash([3,7]);
  for(let i=0;i<4;i++){
    ctx.beginPath();ctx.moveTo(axis,7+i*(h-14)/3);ctx.lineTo(w,7+i*(h-14)/3);ctx.stroke();
  }
  ctx.setLineDash([]);ctx.lineWidth=4;ctx.lineJoin='round';ctx.lineCap='round';
  const draw=(s:Study,color:string)=>{
    let joined=false;
    ctx.beginPath();
    s.series.forEach(({speed},i)=>{
      if(speed===null){joined=false;return;}
      const x=axis+i*spanW/span,y=7+(h-14)*(1-speed/peak);
      if(joined)ctx.lineTo(x,y);else{ctx.moveTo(x,y);ctx.lineTo(x+.5,y);}
      joined=true;
    });
    ctx.setLineDash(s===ref?[12,7]:[]);ctx.strokeStyle=color;ctx.stroke();
  };
  if(ref)draw(ref,'#ffb874');
  draw(study,'#88efc8');
  const last=study.series.at(-1)?.speed;
  if(last!=null){
    ctx.beginPath();ctx.arc(axis+(study.series.length-1)*spanW/span,7+(h-14)*(1-last/peak),6,0,Math.PI*2);
    ctx.fillStyle='#e9fff0';ctx.fill();
  }
}

export async function observe(root:HTMLElement,ride:Ride,es:boolean,phone:boolean){
  const t=(s:string,e:string)=>es?s:e;
  const profile=readProfile();
  profile.hour=ride.hour;profile.weather='auto';
  if(!phone)profile.quality=2;
  const g=new Graphics(document.getElementById('gpu') as HTMLCanvasElement,profile),fleet=new Fleet();
  const listeners=new AbortController(),{signal}=listeners;
  let world:TripWorld|undefined,streets:Streets|undefined;
  let dead=false,hidden=false,paused=false,rapid=false,last=0,acc=0,crashed=false;
  const cleanup=()=>{
    if(dead)return;
    dead=true;listeners.abort();g.renderer.setAnimationLoop(null);
    lookout.dispose();streets?.clear();world?.dispose();fleet.dispose();g.dispose();
  };
  const drag=make('div','lab-pan');
  const lookout=new Lookout(g,drag,signal);
  try{
    root.classList.add('tr-lab');
    root.style.setProperty('--route',ride.color);
    const loading=make('p','lab-loading',t('Abriendo el observatorio…','Opening traffic lab…'));
    root.append(loading);
    [world]=await Promise.all([TripWorld.load(g.root,ride,profile.quality,false),fleet.load()]);
    const map=world;
    const track=map.data.routes[ride.id];
    const night=ride.hour>=18.45||ride.hour<=5.65;
    let conf:Settings={stop:0,cars:ride.id==='prado'||ride.id==='centro'?2:1,people:1,
      peak:ride.id==='prado'||ride.id==='centro',small:phone||profile.quality===0};
    const search=new URLSearchParams(location.search);
    const num=(k:string,old:number,n=2)=>{
      const s=search.get(k);
      return s&&/^[0-9]$/.test(s)&&Number(s)<=n?Number(s):old;
    };
    conf={...conf,stop:num('stop',0,3),cars:num('cars',conf.cars),people:num('people',conf.people),peak:!!num('peak',+conf.peak,1)};
    lookout.street=search.get('view')==='street';
    let pos:Pose,traffic:Traffic,study:Study,prev:Study|undefined;
    const frame=make('section','lab-data'),nav=make('nav','lab-heading'),panel=make('div','lab-panel');
    nav.setAttribute('aria-label',t('Vista y ubicación','View and location'));
    const exit=button('lab-exit',t('Rutas','Trips'),()=>location.assign(tripURL('routes',es)));
    exit.prepend(icon('back'));
    const title=make('h1','',t('Observatorio de tráfico','Traffic lab'));
    const place=make('div','lab-where'),stamp=make('small','lab-hour',labelTime(ride.hour));
    const clearText=t('Mostrar los datos','Show data');
    const reveal=button('lab-reveal',clearText,()=>toggle());reveal.hidden=true;
    const home=button('lab-drive',t('Manejar','Drive'),()=>location.assign(tripURL(ride.id,es)));
    home.append(icon('arrow'));
    const select=(id:string,label:string,options:string[],index:number,onChange:(idx:number)=>void)=>{
      const wrap=make('label','lab-control'),s=make('select');
      wrap.append(make('span','',label),s);
      s.dataset.param=id;
      for(const option of options)s.append(new Option(option));
      s.selectedIndex=index;s.onchange=()=>onChange(s.selectedIndex);return wrap;
    };
    const district=select('trip',t('Ruta','Trip'),rides.map(r=>r.name),rides.indexOf(ride),i=>{
      location.assign(tripURL(rides[i].id,es)+'&lab=1');
    });
    const stop=select('stop',t('Mirador','Viewpoint'),ride.stops,conf.stop,i=>{
      if(i!==conf.stop){prev=undefined;conf.stop=i;recenter();restart();}
    });
    const ctrls=make('div','lab-locations');ctrls.append(district,stop,stamp);
    place.append(title,ctrls);
    const angles=make('div','lab-angles');
    const view=button('lab-view','',()=>{
      lookout.street=!lookout.street;lookout.reset();updateView();
    });
    const hide=button('lab-hide',t('Ocultar datos','Hide data'),()=>toggle());
    let alertTimer=0;
    const vr=button('lab-xr','VR',()=>void lookout.enter(()=>{
      alertBox.textContent=t('No se pudo abrir la sesión de VR.','Could not start VR.');
      clearTimeout(alertTimer);
      alertTimer=window.setTimeout(()=>{if(!crashed)alertBox.replaceChildren();},5000);
    }));
    signal.addEventListener('abort',()=>clearTimeout(alertTimer),{once:true});
    vr.hidden=true;
    if(window.isSecureContext&&navigator.xr)void navigator.xr.isSessionSupported('immersive-vr')
      .then(ok=>{if(ok&&!dead)vr.hidden=false;}).catch(noop);
    angles.append(view,vr,hide,home);
    nav.append(exit,place,angles);
    const ribbon=make('div','lab-ribbon'),mode=make('span'),elapsed=make('strong');
    ribbon.append(mode,elapsed);
    const chart=make('canvas','lab-graph');chart.width=664;chart.height=118;
    chart.setAttribute('aria-label',t('Velocidad media por segundo','Average speed by second'));
    const metrics=make('div','lab-metrics');
    const keys=['speed','stopped','vehicles','walkers'] as const;
    const fields=keys.map((key,i)=>{
      const stat=make('div'),label=[t('km/h prom.','avg km/h'),t('en cola','queuing'),t('vehículos','vehicles'),t('peatones','walkers')][i];
      const now=make('b','','—'),before=make('small');
      stat.append(make('span','',label),now,before);metrics.append(stat);
      return (sample?:Reading,reference?:Reading)=>{
        const show=(r?:Reading)=>r?.[key]==null?'—':fixed(r[key])+(key==='stopped'?'%':'');
        now.textContent=show(sample);
        before.textContent=prev?'A  '+show(reference):'';
        before.hidden=!prev;
      };
    });
    const btns=make('div','lab-buttons');
    const save=button('lab-save',t('Fijar A','Save A'),()=>{
      if(!study.series.length)return;
      prev=study;restart();
    });
    const csv=button('','CSV ↓',()=>{
      if(!study.series.length)return;
      const a=make('a');
      a.href=URL.createObjectURL(new Blob([table(ride.id,study,prev)],{type:'text/csv;charset=utf-8'}));
      a.download='garua-'+ride.id+'-'+conf.stop+'.csv';document.body.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(a.href),10000);
    });
    csv.title=t('Descargar datos de la simulación','Download simulation data');
    const play=button('lab-play','',()=>{paused=!paused;updateButtons();});
    const fast=button('','1×',()=>{rapid=!rapid;updateButtons();});
    const again=button('lab-again','',()=>restart());again.append(icon('replay'));
    again.setAttribute('aria-label',again.title=t('Repetir muestra','Repeat sample'));
    btns.append(play,fast,again,save,csv);
    const baseline=make('div','lab-saved');
    const forget=button('','×',()=>{prev=undefined;paint();});
    forget.setAttribute('aria-label',t('Quitar referencia','Clear reference'));
    const opts=make('div','lab-settings');
    const levels=es?['Bajo','Medio','Alto']:['Low','Mid','High'];
    const rush=t('Hora punta','Rush hour'),free=t('Fluido','Free flow');
    opts.append(
      select('cars',t('Carros','Cars'),levels,conf.cars,i=>{conf.cars=i;restart();}),
      select('people',t('Peatones','Walkers'),levels,conf.people,i=>{conf.people=i;restart();}),
      select('peak',t('Tránsito','Flow'),[free,rush],+conf.peak,i=>{conf.peak=!!i;restart();}),
    );
    const note=make('p','lab-note',t('Promedios del juego · En cola = menos de 1 m/s.','Game averages · Queuing = below 1 m/s.'));
    const tip=make('p','lab-tip',t('Arrastra para mirar · Pellizca para acercarte','Drag to look around · Scroll or pinch to zoom'));
    const alertBox=make('div','lab-alert');alertBox.setAttribute('role','status');
    const source=make('a','lab-credit','© OpenStreetMap · Overture Maps');
    source.href=tripURL('credits',es);source.target='_blank';source.rel='noopener noreferrer';
    panel.append(ribbon,metrics,chart,baseline,opts,btns,note);
    frame.append(nav,panel,tip,alertBox);
    root.replaceChildren(drag,frame,source,reveal);
    const compose=()=>{
      if(hidden){lookout.compose(0,0);return;}
      const w=root.clientWidth,h=root.clientHeight;
      if(!w||!h)return;
      const bar=nav.getBoundingClientRect(),box=panel.getBoundingClientRect();
      if(box.width>w*.64)lookout.compose(0,Math.min(.23,.5-(bar.bottom+box.top)/(2*h)));
      else lookout.compose(-Math.min(.25,box.right*.48/w),-Math.min(.08,bar.bottom*.28/h));
    };
    const layout=new ResizeObserver(compose);
    for(const e of [nav,panel,root])layout.observe(e);
    signal.addEventListener('abort',()=>layout.disconnect(),{once:true});
    compose();
    function toggle(){
      hidden=!hidden;frame.hidden=hidden;reveal.hidden=!hidden;
      compose();
      if(hidden)reveal.focus();else hide.focus();
    }
    function paint(){
      const n=study.series.length;
      fields.forEach(f=>f(study.totals.at(-1),prev?.totals[Math.min(n,prev?.totals.length)-1]));
      elapsed.textContent=n+' / '+study.limit+' s';
      mode.textContent=study.remaining?t('Preparando','Settling')+' · '+study.remaining+'s':
        (prev?'B':'A')+'  /  '+(study.complete?t('Muestra lista','Sample ready'):t('En vivo','Sampling'));
      save.disabled=csv.disabled=!n;
      save.textContent=prev?t('B pasa a A','B → A'):t('Fijar A','Save A');
      baseline.hidden=!prev;
      if(prev){
        const {cars,people,peak}=prev.settings;
        baseline.replaceChildren(make('span','','A · '+levels[cars]+' / '+levels[people]+' / '+(peak?rush:free)+' · '+Math.min(n,prev.series.length)+' s'),forget);
      }
      plot(chart,study,prev);
    }
    function updateButtons(){
      fast.textContent=rapid?'3×':'1×';fast.setAttribute('aria-pressed',String(rapid));
      fast.title=t('Velocidad de simulación','Simulation speed');
      play.replaceChildren(icon(paused?'go':'pause'));
      play.setAttribute('aria-label',play.title=paused?t('Seguir','Resume'):t('Pausa','Pause'));
    }
    function reflectURL(){
      const u=new URL(tripURL(ride.id,es));
      u.searchParams.set('lab','1');
      for(const key of ['stop','cars','people','peak'] as const)u.searchParams.set(key,String(+conf[key]));
      if(lookout.street)u.searchParams.set('view','street');
      try{history.replaceState(null,'',u.href);}catch{}
    }
    function updateView(){
      view.replaceChildren(icon('camera'),t(lookout.street?'Desde arriba':'A pie',lookout.street?'Overhead':'Street'));
      reflectURL();
    }
    function recenter(){
      pos=poseAt(track,track.indices[conf.stop]);
      map.update(pos.x,pos.z,g.detail,true);lookout.place(map,pos);
    }
    function restart(){
      streets?.clear();
      streets=new Streets(g.root,map,fleet,true);
      traffic=new Traffic(map,streets);
      traffic.volume=conf.cars;traffic.footfall=conf.people;traffic.peak=conf.peak;
      traffic.reset(pos,conf.small);
      study=new Study({...conf},prev?.series.length);paused=false;acc=0;last=performance.now();
      updateButtons();paint();reflectURL();
    }
    const tick=()=>{
      traffic.pulse(1/hz,pos,conf.small);
      streets!.update(pos,undefined,1/hz,night,0,noop,noop,conf.small);
      const waiting=study.remaining;
      if(study.add(streets!)||study.remaining!==waiting)paint();
    };
    recenter();restart();updateView();
    const animate=(ms:number)=>{
      if(dead||crashed||document.hidden)return;
      const dt=Math.max(0,Math.min(.12,(ms-last)*.001));last=ms;
      if(!lookout.immersive)g.beginFrame(dt);
      map.update(pos.x,pos.z,g.detail);
      if(!paused){
        acc+=dt*(rapid&&!lookout.immersive?3:1);
        while(acc>=1/hz){tick();acc-=1/hz;}
      }
      g.light(paused?0:dt);fleet.setSun(g.sun.position,g.day);
      const eye=lookout.draw();
      streets!.clearLens(eye);
      g.draw();
    };
    window.addEventListener('keydown',e=>{
      if(e.target instanceof HTMLSelectElement||e.ctrlKey||e.metaKey||e.altKey)return;
      if(e.key==='Escape'&&hidden||e.code==='KeyH'&&!e.repeat)toggle();
      else if(e.code==='KeyC'&&!e.repeat)view.click();
      else if(e.code==='Space'&&!(e.target instanceof HTMLButtonElement)){e.preventDefault();if(!e.repeat)play.click();}
      else lookout.key(e.key);
    },{signal});
    document.addEventListener('visibilitychange',()=>{last=performance.now();},{signal});
    const resize=()=>g.requestResize(true);
    window.addEventListener('resize',resize,{signal});
    window.visualViewport?.addEventListener('resize',resize,{signal});
    g.renderer.domElement.addEventListener('webglcontextlost',e=>{
      e.preventDefault();crashed=true;
      if(hidden)toggle();
      alertBox.replaceChildren(button('lab-reload',t('Imagen interrumpida · Recargar','Graphics interrupted · Reload'),()=>location.reload()));
    },{signal});
    g.renderer.domElement.addEventListener('webglcontextrestored',()=>{crashed=false;alertBox.replaceChildren();resize();},{signal});
    window.addEventListener('pagehide',e=>{if(!e.persisted)cleanup();},{signal});
    window.addEventListener('pageshow',resize,{signal});
    g.renderer.setAnimationLoop(animate);
    if(import.meta.env.DEV)(window as any).__lab={g,map,tick,animate,get streets(){return streets;},get study(){return study;},lookout};
  }catch(e){cleanup();throw e;}
}

