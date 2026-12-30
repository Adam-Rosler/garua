import type { Action } from '../../../core/input';
import type { Scr } from '../../script';
import type { L } from '../../types';
import { el, hasDom, key, style } from '../../minis';
import { T } from '../../util';
import { BAR, BEAT, SET, wrap, type Grade, type Round } from './score';

const css = `
.hud:has(> .mini > .g-pena) .coach.on { display:none }
.g-pena { position:absolute; bottom:4.6rem; left:50%; transform:translateX(-50%); width:min(72rem,88vw);
  color:var(--sand); font:650 1.67rem/1.2 var(--text,system-ui); font-variant-numeric:tabular-nums;
  pointer-events:none; text-shadow:none; filter:drop-shadow(0 .16rem .6rem #0006) }
.g-pena .pcap,.g-pena .pkeys { display:flex; gap:1.8rem; justify-content:center; align-items:center;
  background:rgb(var(--ink)/.93); padding:1rem 3.2rem; clip-path:polygon(1.3rem 0,100% 0,calc(100% - 1.3rem) 100%,0 100%) }
.g-pena .pcap { justify-content:space-between; margin:0 .6rem 0 1rem; min-height:4.5rem }
.g-pena .pcap b { color:var(--aji); font:900 2.52rem/1 var(--poster); font-stretch:50%; letter-spacing:.03em; text-transform:uppercase }
.g-pena .pcap em { font-style:normal; font-weight:800 }
.g-pena .pcap em[data-mood=good] { color:#95eac7 }
.g-pena .pcap em[data-mood=bad] { color:#ff9f7b }
.g-pena .pcap strong { text-align:right; font-size:1.8rem }
.g-pena .prun { position:relative; height:6.25rem; overflow:hidden; background:rgb(var(--ink)/.87);
  border-block:.14rem solid rgb(255 246 207/.42); margin-block:.26rem }
.g-pena .prun::before { content:""; position:absolute; inset:50% 0 auto; height:.14rem; background:#fff3cd49 }
.g-pena .prun::after { content:""; position:absolute; inset:0 0 0 auto; width:6rem; background:linear-gradient(90deg,transparent,rgb(var(--ink)/.93)) }
.g-pena .pbar { position:absolute; top:30%; height:40%; width:.1rem; background:#fff5cd52 }
.g-pena .pbar.down { top:8%; height:84%; width:.2rem; background:#fff5cd70 }
.g-pena .ptarget { position:absolute; left:18%; top:50%; width:4.45rem; height:4.45rem; transform:translate(-50%,-50%);
  border:.29rem solid var(--sand); border-radius:50%; box-shadow:0 0 0 .43rem rgb(var(--ink)/.6); background:rgb(var(--ink)/.82) }
.g-pena .ptarget.hit { border-color:#95eac7; background:#27876c }
.g-pena .ptarget.miss { border-color:#ff9f7b; background:#8e3626 }
.g-pena .pnote,.g-pena .picon { display:block; border-radius:50%; width:2.85rem; height:2.85rem;
  background:var(--aji); box-shadow:0 0 0 .22rem rgb(var(--ink)), inset 0 0 0 .2rem #ffefc87a }
.g-pena .pnote { position:absolute; top:50%; transform:translate(-50%,-50%) }
.g-pena .picon { width:1.38rem; height:1.38rem }
.g-pena .edge { background:var(--mar); border-radius:.24rem; transform:rotate(45deg) scale(.83) }
.g-pena .pnote.edge { transform:translate(-50%,-50%) rotate(45deg) scale(.83) }
.g-pena .pnote[hidden] { display:none }
.g-pena .pnote.past { opacity:.29 }
.g-pena .pnote.ok { background:#95eac7 }
.g-pena .pnote.bad { background:#ff9f7b }
.g-pena .pkeys { width:max-content; max-width:100%; margin:auto; padding:.83rem 3.15rem; flex-wrap:wrap; column-gap:2.7rem; row-gap:.65rem }
.g-pena .pkeys span { display:flex; align-items:center; gap:.88rem }
.g-pena .pkeys span:last-child { color:var(--sand2) }
.g-pena .pkeys .on { color:var(--aji) }
.g-pena .progress { position:absolute; inset:auto 0 0; height:.26rem; background:var(--aji); transform-origin:left }
@media(max-aspect-ratio:5/4){.g-pena .pcap {gap:.6rem; padding-inline:1.7rem; font-size:1.38rem}.g-pena .pcap b{font-size:1.88rem}.g-pena .pcap strong{font-size:1.5rem}}
`;
const reactions: Record<Grade,L> = {
  perfect:T('¡A tiempo!', 'Right on!'), early:T('Antes', 'Early'), late:T('Tarde','Late'),
  wrong:T('Otro golpe','Wrong stroke'), miss:T('Se te pasó', 'Miss'), extra:T('Una de más','Extra beat'),
};
const text = (e:HTMLElement,v:string) => { if(e.textContent!==v) e.textContent=v; };
const good = (grade?: Grade) => grade==='perfect'||grade==='early'||grade==='late';

export function rhythm(s:Scr,round:Round) {
  if(!hasDom()) return ()=>{};
  style(css,'pena-score');
  const {g}=s, {hud}=g, I=s.ctx.input, simple=round.part==='palmas';
  const name=simple?T('Palmas','Handclaps'):T('Cajón','Cajón');
  const title=el('b'), feedback=el('em'), tally=el('strong');
  const head=el('div','pcap',title,feedback,tally);
  const target=el('i','ptarget'), progress=el('div','progress');
  const measures=Array.from({length:7},()=>el('i','pbar'));
  const notes=round.notes.map(n=>el('i','pnote '+n.voice));
  const rail=el('div','prun',...measures,target,...notes,progress);
  const actions:[Action,L,string][]=simple?
    [['jump',T('Palmas','Clap'),'clap']]:
    [['jump',T('Grave','Bass'),'bass'],['use',T('Borde','Rim'),'edge']];
  actions.push(['enter',T('Salir','Leave'),'']);
  const keys=el('div','pkeys'), root=el('div','g-pena',head,rail,keys);
  let device:string;
  feedback.setAttribute('role','status');
  hud.mini('pena',root);
  s.f.defer(()=>hud.mini(null,root));
  return () => {
    const t=round.time, f=round.feedback, age=f?t-f.time:Infinity;
    const binding=I.lastDevice+'-'+g.ctx.settings.user.lang;
    if(!keys.childElementCount || binding!==device) {
      device=binding;
      keys.replaceChildren(...actions.map(([a,label,voice])=>
        el('span','',...(voice?[el('i','picon '+voice)]:[]),key(g,a),hud.t(label))));
    }
    actions.forEach(([a],i)=>keys.children[i].classList.toggle('on',I.held(a)));
    text(title,hud.t(name)+'  ·  '+Math.min(12,Math.max(1,1+Math.floor(t/BAR)))+'/12');
    text(tally,round.hit+' / '+round.notes.length+'   ·   '+round.percent+'%');
    const countdown=t<0, recent=f && age<.47;
    const msg=countdown?T('Toca en el aro','Play inside the ring'):
      recent?reactions[f.grade]:round.streak>=3?T('¡Sigue así!','Keep going!'):T('Sigue el vals','Follow the waltz');
    const suffix=countdown?'  ·  '+Math.ceil(-t/BEAT):round.streak>1?'   ×'+round.streak:'';
    text(feedback,hud.t(msg)+suffix);
    feedback.dataset.mood=countdown || !recent?'':good(f.grade)?'good':'bad';
    target.className='ptarget'+(age<.125?(good(f.grade)?' hit':' miss'):'');
    const downbeat=Math.floor(t/BEAT);
    for(let j=0;j<measures.length;j++) {
      const n=downbeat+j;
      measures[j].className='pbar'+(wrap(n,3)===0?' down':'');
      measures[j].style.left=(18+34*(n*BEAT-t)).toFixed(3)+'%';
    }
    round.notes.forEach((n,i)=>{
      const e=notes[i], offset=n.at-t;
      const show=offset>-.52 && offset<2.54;
      if(!show) { if(!e.hidden) e.hidden=true; return; }
      if(e.hidden) e.hidden=false;
      e.style.left=(18+34*offset).toFixed(3)+'%';
      e.className='pnote '+n.voice+(n.grade?(good(n.grade)?' past ok':' past bad'):'');
    });
    progress.style.transform='scaleX('+Math.max(0,Math.min(1,t/SET))+')';
  };
}

export function result(s:Scr,round:Round,rank:L,record:boolean) {
  if(!hasDom()) return;
  const {g}=s, {hud}=g;
  const cap=el('div','pcap',el('b','',hud.t(rank)),el('em','',
    round.exact+' '+hud.t(T('a tiempo','perfect'))+'   ·   '+hud.t(T('Racha','Streak'))+' ×'+round.longest),
    el('strong','',(record?hud.t(T('Récord','Best'))+'  ':'')+round.percent+'%'));
  const keys=el('div','pkeys',
    el('span','',key(g,'use'),hud.t(T('Otra vez','Replay'))),
    el('span','',key(g,'jump'),hud.t(round.part==='palmas'?T('Tocar cajón','Play cajón'):T('Hacer palmas','Clap along'))),
    el('span','',key(g,'enter'),hud.t(T('Salir','Leave'))));
  const root=el('div','g-pena',cap,keys);
  hud.mini('pena',root);
  s.f.defer(()=>hud.mini(null,root));
}
