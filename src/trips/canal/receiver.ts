import { make,button } from '../entry';
import type {Sound} from '../../mobile/audio';
import {Case,channels,reception,results,type Act,type Language,type Option} from './case';
import {harbor} from './harbor';
import {ReceiverSound} from './sound';
import {stories} from './voices';
import './receiver.css';

const pad=(x:number)=>x.toString().padStart(2,'0');

// Calls live outside the time trial clock. A player without audio can read
// everything and solve it with the meter, the wheel or the arrow keys.
export function call(parent:HTMLElement,act:Act,story:Case,t:Language,sound:Sound,audible:boolean,
  onAudio:(v:boolean)=>void,proceed:()=>void,back:string) {
  const rx=make('section','rr-radio'),top=make('header'),slot=make('div','rr-image'),input=make('section','rr-body');
  const signal=new AbortController();
  let disposed=false,elapsed=0,last=performance.now(),drawn=-1,raf=0;
  let phase:'tune'|'line'|'choice'|'confirm'='tune',index=0,token=0,end=Infinity,waiting=false;
  let strength=.1,playing=-1;
  const art=make('canvas'),scene=harbor(art,act,story.aired),steps=story.script(act);
  const names=[t('La fuga','The escape'),t('La cinta','The tape'),t('El retén','The roadblock'),t('Las luces','The lights')];
  const number=make('b','','0'+(act+1)+' / 04'),title=make('h2','',names[act]),exit=make('a','rr-exit',t('Salir','Exit'));exit.href=back;
  const stamp=make('div','rr-name','CANAL 16');
  const voice=sound.concert(true);
  let radio=new ReceiverSound(audible?voice:undefined);
  const toggle=button('rr-audio','',()=>{
    radio.dispose();
    audible=!audible;onAudio(audible);sound.set(audible,false);
    radio=new ReceiverSound(audible?sound.concert(true):undefined);setSound();radio.tune(strength,false);
    if(phase==='line'||phase==='confirm')play(playing,true);
  });
  function setSound(){
    toggle.textContent=audible?t('Audio sí','Sound on'):t('Audio no','Sound off');
    toggle.setAttribute('aria-pressed',String(audible));
  }
  setSound();title.id='canal-h';rx.setAttribute('aria-labelledby',title.id);rx.setAttribute('role','dialog');
  rx.setAttribute('aria-modal','true');top.append(stamp,number,toggle,exit);
  art.setAttribute('aria-hidden','true');
  const heading=make('div','rr-heading');heading.append(make('small','',t('CALLAO   /   RADIOFICCIÓN','CALLAO   /   RADIO PLAY')),title);
  slot.append(art,heading);slot.dataset.act=String(act);
  rx.append(top,slot,input);parent.replaceChildren(rx);
  const preferStill=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clock=()=>{
    if(disposed)return;
    raf=requestAnimationFrame(clock);
    const now=performance.now();
    if(!document.hidden){
      elapsed+=Math.min(.24,(now-last)*.001);
      if((!preferStill&&elapsed-drawn>=1/30-.001)||drawn<0){scene(preferStill?3.15:elapsed,strength);drawn=elapsed;}
      if(elapsed>=end&&!waiting&&phase==='line')advance(false);
    }
    last=now;
  };
  const dial=make('input','rr-slider');
  dial.type='range';dial.min='1';dial.max='28';dial.step='1';dial.value=String([5,16,7,23][act]);
  dial.setAttribute('aria-label',t('Sintonizar canal','Tune channel'));
  const status=make('p','rr-status');status.setAttribute('aria-live','polite');
  const readout=make('div','rr-readout'),channel=make('b'),meter=make('div','rr-meter');
  meter.setAttribute('aria-hidden','true');
  const bars=Array.from({length:13},(_,i)=>{
    const b=make('i');b.style.height=7+i*1.6+'px';meter.append(b);return b;
  });
  const row=make('div','rr-tune');
  function adjust(d:number){
    dial.value=String(Math.max(1,Math.min(28,Number(dial.value)+d)));tune();
  }
  const lower=button('rr-step','−',()=>adjust(-1)),higher=button('rr-step','+',()=>adjust(1));
  lower.setAttribute('aria-label',t('Canal anterior','Previous channel'));
  higher.setAttribute('aria-label',t('Canal siguiente','Next channel'));
  readout.append(channel,meter);row.append(lower,dial,higher);
  const take=button('rr-go','',()=>{
    if(Number(dial.value)!==channels[act]){dial.value=String(channels[act]);tune();return;}
    phase='line';play(steps[0]);
  });
  function tune(hit=true){
    const dialled=Number(dial.value),r=reception(act,dialled);
    strength=r.power;radio.tune(strength,hit);
    channel.textContent='CH '+pad(dialled);
    for(const [i,b] of bars.entries())b.classList.toggle('lit',(i+1)<=Math.ceil(strength*13));
    const msg=r.locked?t('Señal recibida','Signal locked'):r.direction>0?t('Sube de canal  →','Tune higher  →'):t('←  Baja de canal','←  Tune lower');
    status.textContent=msg;dial.setAttribute('aria-valuetext',channel.textContent+' · '+msg);
    take.textContent=r.locked?t('Escuchar transmisión','Hear transmission'):t('Buscar señal','Auto tune');
    take.classList.toggle('locked',r.locked);rx.dataset.locked=String(r.locked);
    if(preferStill)drawn=-1;
  }
  dial.oninput=()=>tune();
  function tunePanel(){
    const controls=make('div','rr-buttons');controls.append(status,take);
    input.append(readout,row,controls);
    tune(false);dial.focus({preventScroll:true});
  }
  const cue=make('div','rr-voice'),speaker=make('b','rr-speaker'),line=make('p','rr-line');
  const tape=make('div','rr-tape');
  cue.setAttribute('aria-live','polite');cue.setAttribute('aria-atomic','true');cue.append(speaker,line);
  const repeat=button('rr-replay',t('Oír de nuevo','Replay'),()=>play(playing,true));
  const next=button('rr-go locked','',()=>advance(true));
  const nav=make('div','rr-buttons');nav.append(repeat,next);
  function play(which:number,preserveFocus=false){
    const current=++token,clip=stories.canal[which];playing=which;
    // Text has no dependency on the audio network request.
    speaker.textContent=clip.who;
    line.textContent=t(clip.es,clip.en);cue.dataset.hero=clip.who==='Teo'?'teo':clip.who==='Carpio'?'carpio':'mila';
    next.textContent=phase==='confirm'?t('Seguir manejando','Back to the road'):
      index+1<steps.length?t('Siguiente','Next'):act===3?t('Desenlace','Ending'):act===0?t('Ir por Mila','Pick up Mila'):t('Decidir','Decide');
    if(cue.parentElement!==input)input.replaceChildren(cue,tape,nav);
    if(!preserveFocus)next.focus({preventScroll:true});
    waiting=true;end=elapsed+Math.max(4.2,line.textContent!.length/15);
    // A slow decode must never strand the driver. "Next" and replay are
    // always available. The final line in a call waits for explicit input.
    const ended=()=>{
      if(disposed||current!==token)return;
      waiting=false;end=elapsed+.15;
    };
    void radio.line(clip,ended).then(started=>{
      if(disposed||current!==token)return;
      if(!started)waiting=false;
    });
  }
  function pick(i:Option){
    if(!story.decide(act,i))return;
    const response=story.response(act);
    if(response===undefined){proceed();return;}
    phase='confirm';play(response);
  }
  function choices(){
    phase='choice';const question=make('h3','',act===1?t('¿Qué hacemos con la cinta?','What about the tape?'):t('¿Cómo pasamos?','How do we get past?'));
    const opts=make('div','rr-options');
    for(const [j,[name,note]] of story.options(act,t).entries()){
      const key=button('rr-choice','',()=>pick(j as Option));key.dataset.option=String(j);
      key.append(make('b','',name),make('span','',note));opts.append(key);
    }
    const listen=button('rr-replay',t('↺ Repetir mensaje','↺ Replay message'),()=>{phase='line';index=0;play(steps[0]);});
    input.replaceChildren(question,opts,listen);
    opts.querySelector('button')?.focus({preventScroll:true});
  }
  function advance(manual:boolean){
    if(disposed)return;
    end=Infinity;
    if(phase==='confirm'){proceed();return;}
    if(phase!=='line')return;
    if(index+1<steps.length){
      index++;play(steps[index],!manual);return;
    }
    if(!manual)return;
    ++token;radio.stop();
    if(act===1||act===2)choices();else pick(0);
  }
  function key(e:KeyboardEvent){
    if(e.altKey||e.ctrlKey||e.metaKey||disposed)return;
    if(phase==='tune'&&e.target===dial&&(e.code==='Enter'||e.code==='Space')){
      e.preventDefault();if(!e.repeat)take.click();
    }
  }
  parent.scrollTop=0;
  rx.addEventListener('keydown',key,{signal:signal.signal});
  document.addEventListener('visibilitychange',()=>{
    if(!disposed)sound.set(audible,document.hidden);
  },{signal:signal.signal});
  const resume=story.completed===act?story.response(act):undefined;
  if(resume!==undefined){phase='confirm';play(resume);}
  else tunePanel();
  clock();
  return ()=>{
    if(disposed)return;
    disposed=true;signal.abort();radio.dispose();sound.concert(false);cancelAnimationFrame(raf);rx.remove();
  };
}


export function episode(){
  return {story:new Case(),call,results};
}
export type Episode=ReturnType<typeof episode>;

