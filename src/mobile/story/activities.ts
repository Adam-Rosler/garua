import {button,el,type Phone} from '../entry';
import type {Step} from './script';

type Solve=(answer?:string)=>void;
export function activity(ui:Phone,step:Step,solve:Solve,back:()=>void) {
  const {decision,evidence}=step,t=ui.say;
  const head=evidence?.title??(decision?t('Tu decisión','Your choice'):step.name);
  const list=ui.panel(head,back);
  const label=(title:string)=>list.append(el('p','ps-question',title));
  const feedback=el('p','ps-note ps-tip');
  feedback.setAttribute('role','status');

  if(decision){
    label(decision.question);
    if(decision.options.some(o=>o.cost))list.append(el('p','ps-balance',
      t('Disponible','Available')+'    S/ '+ui.profile.money));
    for(const opt of decision.options){
      const detail=opt.cost?t('Pagar ahora','Pay now')+' · S/ '+opt.cost:opt.detail;
      const b=button(opt.title,()=>solve(opt.id),undefined,'ph-row ps-option',detail);
      b.dataset.choice=opt.id;
      b.disabled=!!opt.cost&&ui.profile.money<opt.cost;
      list.append(b);
    }
    return;
  }
  if(evidence){
    list.append(el('div','ps-paper',evidence.paper));
    label(evidence.ask);
    evidence.choices.forEach((text,i)=>{
      const b=button(text,()=>{
        if(i===evidence.answer){solve();return;}
        b.disabled=true;
        feedback.textContent=evidence.explain;
        feedback.scrollIntoView({block:'nearest'});
      },undefined,'ph-row ps-option');
      b.dataset.evidence=String(i);
      list.append(b);
    });
    list.append(feedback);return;
  }

  label(step.objective);
  if(step.activity==='seam'){
    const order=[3,1,4,0,2];
    let next=1;
    feedback.textContent=t('Desata los puntos del 1 al 5 sin saltarte ninguno.','Undo the stitches from 1 to 5 without skipping any.');
    const strip=el('div','ps-stitch');
    for(const index of order){
      const n=index+1;
      const b=button(String(n),()=>{
        if(next!==n){
          feedback.textContent=t('Este hilo está tenso. Busca el punto ','The thread is tight. Look for stitch ')+next+'.';
          return;
        }
        b.disabled=true;b.textContent='✓';next++;
        if(next>order.length)solve();
        else feedback.textContent=t('Siguiente punto','Next stitch')+'   '+next+' / '+order.length;
      },undefined,'ps-knot');
      b.dataset.stitch=String(n);
      strip.append(b);
    }
    list.append(strip,feedback);return;
  }

  const track=el('div','ps-track'),bar=el('i','ps-bar');
  track.append(bar);list.append(track);
  if(step.activity==='record'||step.activity==='snap'){
    // A moving needle with an identical, step-by-step accessible mode.
    // Reduced motion avoids animating a gauge as a condition of progress.
    const photo=step.activity==='snap';
    const explain=t('Toca cuando la aguja llegue a la zona dorada.','Tap when the needle reaches the gold strip.');
    const slow=t('Mover a mano','Move by hand');
    let value=0,manual=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const applied=()=>{
      bar.style.left=(value*100)+'%';
      track.setAttribute('aria-valuenow',String(Math.round(value*100)));
    };
    track.classList.add('ps-dial');
    track.setAttribute('role','meter');track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');
    track.setAttribute('aria-label',t('Objetivo entre 45 y 75','Aim between 45 and 75'));
    const dial=button(photo?t('Tomar foto','Take photo'):t('Grabar','Record'),()=>{
      if(value>=.45&&value<=.75){solve();return;}
      feedback.textContent=(value<.45?t('Falta un poco. ','A little more. '):t('Te pasaste. ','Too far. '))+explain;
    },'eye','ph-big ps-go');
    dial.dataset.tune=step.activity;
    const advance=button('',()=>{
      if(manual)value=value>=1?0:Math.min(1,value+.2);
      else {value=0;manual=true;}
      applied();update();
    },undefined,'ph-row ps-option');
    advance.dataset.manual='true';
    const update=()=>{
      const text=manual?t('Mover +20','Move +20')+'   ·   '+Math.round(value*100)+' / 100':slow;
      advance.firstElementChild!.textContent=text;advance.setAttribute('aria-label',text);
      feedback.textContent=manual?t('Lleva la aguja a 60 y confirma.','Move the needle to 60, then confirm.'):explain;
    };
    update();applied();list.append(dial,advance,feedback);
    const start=performance.now();
    const animate=(now:number)=>{
      if(manual||!track.isConnected)return;
      value=.5-.49*Math.cos((now-start)*.0023);
      applied();requestAnimationFrame(animate);
    };
    if(!manual)requestAnimationFrame(animate);
    return;
  }
  let progress=0,holding=false,before=0,finished=false,raf=0;
  const title=step.activity==='rescue'?t('Jalar','Pull'):t('Abrir','Open');
  const move=()=>{
    if(finished||!list.isConnected)return;
    bar.style.transform='scaleX('+progress+')';
    if(progress>=1){finished=true;solve();}
  };
  const press=button(title,()=>{if(!finished){progress+=.24;move();}},undefined,'ph-big ps-go ps-pull');
  press.dataset.pull=step.activity;
  const tick=(now:number)=>{
    if(!holding||finished||!list.isConnected)return;
    progress+=Math.max(0,Math.min(80,now-before))/(step.activity==='rescue'?1800:1100);
    before=now;move();if(!finished)raf=requestAnimationFrame(tick);
  };
  const stop=()=>{holding=false;cancelAnimationFrame(raf);};
  press.addEventListener('pointerdown',e=>{
    if(holding||e.button!==0)return;
    press.setPointerCapture(e.pointerId);
    holding=true;before=performance.now();
    raf=requestAnimationFrame(tick);
  });
  press.addEventListener('lostpointercapture',stop);
  press.addEventListener('pointercancel',stop);
  press.addEventListener('pointerup',stop);
  feedback.textContent=t('Mantén presionado o toca varias veces.','Hold the button or tap it several times.');
  list.append(press,feedback);
}
