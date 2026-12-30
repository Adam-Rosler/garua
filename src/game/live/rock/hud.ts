import type { Action } from '../../../core/input';
import type { L } from '../../types';
import type { Scr } from '../../script';
import { el,hasDom,key,style } from '../../minis';
import { T } from '../../util';
import { BEAT,clamp,colours,controls,labels,names,pads,type Check,type Concert } from './show';
import { barAt } from './clock';
import { card,credits,guest } from './real';
import { caption,presented } from './players';
import { track } from './track';

const css=`
.hud:has(> .mini > .rc-live) .coach.on { display:none }
.rc-live { position:absolute; bottom:4.7rem; left:50%; transform:translateX(-50%); width:min(81rem,93vw);
  --bg:#11141df5; --op:#ffc451; --fine:#dddede; pointer-events:none; color:#fff5dc; text-shadow:none;
  font:700 1.62rem/1.25 var(--text,system-ui); font-variant-numeric:tabular-nums; filter:drop-shadow(0 .29rem .84rem #0007) }
.rc-live header,.rc-live footer,.rc-live .rc-tape { background:var(--bg); display:flex; justify-content:space-between; align-items:center; gap:1.6rem }
.rc-live header { min-height:4.86rem; padding:.83rem 2.17rem; border-left:.55rem solid var(--op); border-right:.2rem solid #fffa }
.rc-live header b,.rc-live header i { color:var(--op); font:900 2.23rem/1.1 var(--poster); letter-spacing:.037em; text-transform:uppercase }
.rc-live header i { color:#fff0be; font-size:2.1rem; text-transform:none }
.rc-live header strong { text-align:center }
.rc-live footer { width:max-content; max-width:100%; flex-wrap:wrap; justify-content:center;
  padding:.78rem 2.39rem; column-gap:2.25rem; row-gap:.53rem; margin:.25rem auto 0; font-size:1.52rem }
.rc-live footer span { display:flex; align-items:center; gap:.65rem; white-space:nowrap }
.rc-live [data-on=yes] { color:var(--op) }
.rc-live .rc-meter { position:relative; width:100%; height:3.33rem; border:solid var(--bg); border-width:.33rem 2.17rem .75rem;
  background:repeating-linear-gradient(90deg,#0000 0 calc(2.38% - .19rem),#0e1721 calc(2.38% - .19rem) 2.38%),
    linear-gradient(90deg,#4d7382 0 57.14%,#63e1aa 57.14% 71.43%,#ca863b 71.43% 83.33%,#da424e 83.33%) }
.rc-live .rc-gain { position:absolute; inset:0; background:#050a1159; transform-origin:right }
.rc-live .rc-needle { position:absolute; width:.48rem; inset:-.39rem auto -.39rem 0; background:#fff; transform:translateX(-50%); box-shadow:0 0 0 .19rem #171717 }
.rc-live .rc-tape { justify-content:center; text-align:center; gap:1.1rem; color:var(--fine); padding:.44rem 1rem .85rem }
.rc-live .rc-tape em { font-style:normal; color:var(--op) }
.rc-live .rc-pad { display:grid; grid-template-columns:repeat(3,1fr); gap:.25rem; margin-top:.24rem }
.rc-live .rc-pad span { display:flex; align-items:center; justify-content:center; gap:1rem; padding:.69rem .35rem;
  background:var(--bg); border-bottom:.39rem solid var(--cue); color:var(--cue) }
.rc-live .rc-pad span[data-hot=ready] { background:color-mix(in srgb,var(--cue) 24%,#151621); box-shadow:inset 0 0 0 .2rem var(--cue) }
.rc-live .rc-pad span[data-hot=armed] { background:var(--cue); color:#171722 }
.rc-live .rc-bar { height:.47rem; background:#151623d9 }
.rc-live .rc-bar div { height:100%; transform-origin:left; background:var(--op) }
.rc-live [hidden] { display:none !important }
.rc-live .rc-name { width:max-content; max-width:100%; margin:0 auto .6rem; padding:.62rem 1.9rem .7rem; background:var(--bg); border-left:.55rem solid #ffc451;
  display:flex; align-items:baseline; gap:1.3rem }
.rc-live .rc-name b { font:900 2.6rem/1.05 var(--poster); letter-spacing:.03em; text-transform:uppercase; color:#fff5dc }
.rc-live .rc-name span { color:#ffc451; font-size:1.7rem }
.rc-live .rc-exit { color:#ece4d0 }
.rc-live.rc-title { width:max-content; max-width:93vw; bottom:5.7rem }
.rc-live.rc-title header { justify-content:flex-start; text-align:center; gap:2rem }
@media(max-aspect-ratio:5/4) {
  .rc-live { font-size:1.36rem } .rc-live header { gap:.73rem; padding-inline:1.26rem }
  .rc-live header b,.rc-live header i { font-size:1.79rem } .rc-live footer { font-size:1.34rem; column-gap:1.2rem; padding-inline:1.41rem }
  .rc-live .rc-pad span { gap:.38rem }
}
`;
const text=(e:HTMLElement,v:string)=>{if(e.textContent!==v)e.textContent=v;};
function mount(s:Scr,root:HTMLElement) {
  style(css,'rc-show');
  s.g.hud.mini('tributo_rock',root);
  s.f.defer(()=>s.g.hud.mini(null,root));
}
const binding=(s:Scr)=>s.ctx.input.lastDevice+'-'+s.ctx.settings.user.lang;
const action=(s:Scr,k:Action,l:L)=>el('span','',key(s.g,k),s.g.hud.t(l));
const exit=(s:Scr)=>action(s,'enter',T('Salir','Leave'));

export function levels(s:Scr,state:Check){
  if(!hasDom())return ()=>{};
  const hud=s.g.hud;
  const what=el('b'),hint=el('strong'),db=el('i'),marker=el('i','rc-needle'),shade=el('div','rc-gain');
  const meter=el('div','rc-meter',shade,marker),status=el('em'),guide=el('span'),foot=el('footer');
  const root=el('div','rc-live',el('header','',what,hint,db),meter,el('div','rc-tape',status,guide),foot);
  mount(s,root);
  let device:string;
  return ()=>{
    if(state.done)return;
    if(binding(s)!==device){
      device=binding(s);
      foot.replaceChildren(el('span','',key(s.g,'left'),key(s.g,'right'),hud.t(T('Ajustar','Trim'))),
        action(s,'jump',T('Solo','Solo')),action(s,'use',T('Fijar','Lock in')),exit(s));
    }
    const v=state.level(),u=clamp((v+36)/42);
    text(what,(state.index+1)+'/4  '+hud.t(names[state.part]));
    text(db,(v>0?'+':'')+v.toFixed(1)+' dB');
    const note=state.balanced?T('¡Ya está! Fija el nivel','In the green! Lock it in'):
      v< -12? T('Sube el nivel','Turn it up'):T('Baja el nivel','Turn it down');
    text(hint,(state.issue>0?hud.t(T('Fuera de rango · ','Out of range · ')):'')+hud.t(note));
    root.style.setProperty('--op',state.balanced?'#72edbd':state.issue>0?'#ff7f78':'#ffc451');
    marker.style.left=(u*100)+'%';
    const pulse=.5+.5*Math.cos(state.elapsed/BEAT*2*Math.PI);
    shade.style.transform='scaleX('+clamp(1-u+.105*(1-pulse))+')';
    text(status,hud.t(state.solo?T('ESCUCHA EN SOLO','SOLO'):T('PRUEBA DE SONIDO','SOUNDCHECK')));
    text(guide,hud.t(T('Lleva la aguja al verde, de −12 a −6 dB','Move the needle into the green, −12 to −6 dB')));
    (foot.children[1] as HTMLElement).dataset.on=state.solo?'yes':'no';
  };
}

/** The name of whoever has the light, once in the show for each of the band. */
function introduce(s:Scr,root:HTMLElement){
  const name=el('b'),role=el('span'),box=el('div','rc-name',name,role);
  let last:ReturnType<typeof presented>;
  box.hidden=true;root.prepend(box);
  return (time:number)=>{
    const who=presented(time);
    if(who===last)return;
    last=who;box.hidden=!who;
    if(!who)return;
    const c=caption(who);
    text(name,s.g.hud.t(c.name));text(role,c.role?s.g.hud.t(c.role):'');role.hidden=!c.role;
  };
}

export function live(s:Scr,state:Concert){
  if(!hasDom())return ()=>{};
  const hud=s.g.hud;
  const n=el('b'),call=el('strong'),score=el('i'),fill=el('div'),padsBox=el('div','rc-pad');
  const foot=el('footer'),help=el('span'),root=el('div','rc-live',el('header','',n,call,score),
    el('div','rc-bar',fill),padsBox,foot);
  mount(s,root);
  let device:string;
  if(state.watching){
    root.classList.add('rc-title');
    text(n,'Causa FM');text(call,hud.t(guest?credits:card));
    foot.append(exit(s));
    const show=introduce(s,root);
    const bar=n.parentElement!;
    return ()=>{
      const late=state.time>(guest?4.2:5.2);
      if(bar.hidden!==late)bar.hidden=foot.hidden=late;
      if(late)padsBox.hidden=fill.parentElement!.hidden=true;
      show(state.time);
    };
  }
  const show=introduce(s,root);
  return ()=>{
    show(state.time);
    if(device!==binding(s)){
      device=binding(s);
      padsBox.replaceChildren(...pads.map(p=>{
        const cell=action(s,controls[p],labels[p]);
        cell.style.setProperty('--cue',colours[p]);return cell;
      }));
      foot.replaceChildren(help,exit(s));
    }
    const next=state.next,ready=next&&state.open,armed=ready&&state.armed===next.pad;
    const recent=state.last&&state.time-state.lastAt<2.04;
    const success=recent&&state.last?.status!=='miss';
    text(n,'Causa FM  ·  '+Math.min(track.bars,Math.max(1,Math.floor(barAt(state.time))+1))+'/'+track.bars);
    text(score,state.percent+'%  ·  ×'+state.streak);
    const cue=armed?T('Listo para el cambio','Ready for the cue'):ready?next.action:
      recent?success?(state.last?.status==='late'?T('Entró tarde','Late cue'):T('¡Así se hace!','Right on cue!')):T('Se pasó la señal','Missed cue'):
      card;
    text(call,hud.t(cue));
    text(help,hud.t(armed?T('Entra con la banda','Queued for the downbeat'):
      state.open&&state.armed?T('Corrige antes del cambio','Switch before the cue'):
      ready?T('Prepara el botón iluminado antes del cambio','Arm the lit button before the cue'):
      T('Espera la siguiente señal','Wait for the next cue')));
    root.style.setProperty('--op',ready?colours[next.pad]:recent?(success?'#6beebd':'#ff7988'):'#ffbf4e');
    fill.style.transform='scaleX('+(ready?clamp(1-state.left/state.notice):0)+')';
    pads.forEach((p,i)=>{
      const cell=padsBox.children[i] as HTMLElement;
      cell.dataset.hot=ready&&state.armed===p?'armed':ready&&next.pad===p?'ready':'';
    });
  };
}

export function credit(s:Scr,rank:L,state:Concert,wrong:number) {
  if(!hasDom())return;
  const hud=s.g.hud;
  const results=hud.t(rank)+'  ·  '+state.percent+'%';
  const run=hud.t(T('Mejor racha','Best streak'))+'  ×'+state.best;
  const balance=hud.t(T('Correcciones de nivel','Level corrections'))+'  '+wrong;
  mount(s,el('div','rc-live rc-title',el('header','',el('b','',results),el('span','',run),el('span','',balance))));
}
