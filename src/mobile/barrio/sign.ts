import {cleanName} from '../../player/clean';
import {SIGN_MAX} from '../../game/live/negocio/rules';
import type {Phone} from '../entry';

/** One line to write on: the name of the player's business. undefined: thought better of it. It stays on this phone. */
export function signLine(ui:Phone,value:string,done:(text?:string)=>void) {
  const t=ui.say,list=ui.panel(t('El letrero','The sign'),()=>done());
  const label=document.createElement('label'),input=document.createElement('input'),note=document.createElement('p'),ok=document.createElement('button');
  label.className='ph-sign';
  note.className='ph-description';note.textContent=t(`Hasta ${SIGN_MAX} letras. Solo se ve en tu partida.`,`Up to ${SIGN_MAX} letters. Only seen in your own game.`);
  Object.assign(input,{type:'text',value,maxLength:SIGN_MAX*2,spellcheck:false,autocomplete:'off',enterKeyHint:'done',placeholder:t('Como quieras','Any name')});
  input.setAttribute('aria-label',t('El letrero','The sign'));
  // 16 px or more: smaller letters make the phone zoom into the field
  Object.assign(input.style,{display:'block',marginBottom:'12px',width:'100%',boxSizing:'border-box',font:'700 20px system-ui,sans-serif',padding:'14px 16px',borderRadius:'12px',border:'2px solid #e9b949',background:'#fff7e2',color:'#2a1a0a',userSelect:'text',webkitUserSelect:'text',touchAction:'manipulation'});
  let ime=false;
  const take=()=>{
    if(ime)return;
    const v=cleanName(input.value,SIGN_MAX,true);
    if(v===input.value)return;
    const at=Math.max(0,(input.selectionStart??v.length)-(input.value.length-v.length));
    input.value=v;try{input.setSelectionRange(at,at);}catch{}
  };
  input.addEventListener('compositionstart',()=>{ime=true;});
  input.addEventListener('compositionend',()=>{ime=false;take();});
  input.addEventListener('input',take);
  // letters typed here steer nobody
  for(const e of ['keydown','keyup'] as const)input.addEventListener(e,x=>{x.stopPropagation();if(e==='keydown'&&x.key==='Enter'&&!ime)done(input.value);});
  ok.type='button';ok.className='ph-big';ok.textContent=t('Pintarlo','Paint it');ok.addEventListener('click',()=>done(input.value));
  label.append(input);list.append(note,label,ok);input.focus({preventScroll:true});
}
