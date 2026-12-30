import { base as relay } from './relay';

// A local build can run on its own. Only poll a local relay when configured.
const base=relay==='ws://127.0.0.1:8791'&&!import.meta.env?.VITE_GARUA_RELAY?'':relay;

export function subtitle(n?:number):[string,string] {
  if(n===0)return ['Abre la plaza · Parque Kennedy','Start a room · Kennedy Park'];
  return n ? [n+' en línea · Parque Kennedy',n+' online · Kennedy Park']
    : ['Nos vemos en el Kennedy','Meet at Kennedy Park'];
}

// One page, including language changes and returning from settings. At most
// two reads. After the sample expires, return to an invitation without a count.
let reads=0, next=0, expires=0, count:number|undefined;
let pending:Promise<void>|undefined;
async function refresh(){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),4000);
  try{
    const response=await fetch(base.replace(/^ws/,'http')+'/v1/online',{
      credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',
      signal:controller.signal,priority:'low'
    });
    if(!response.ok)return;
    const value=await response.text();
    if(!/^(0|[1-9]\d{0,2})$/.test(value)||+value>112)return;
    count=+value;
    expires=Date.now()+30000;
  }catch{ /* The game also runs without the relay. */ }
  finally{clearTimeout(timer);}
}
export function observeTitle(visible:()=>boolean,draw:(es:string,en:string)=>void) {
  let timer=0, stopped=false;
  function check(){
    clearTimeout(timer);
    if(stopped||document.hidden)return;
    const now=Date.now();
    const show=visible();
    if(show&&now>=next&&reads<2&&base&&!pending){
      reads++;next=now+120000;
      pending=refresh().finally(()=>{pending=undefined;});
    }
    if(pending){void pending.then(check);return;}
    draw(...subtitle(now<expires?count:undefined));
    if(now<expires||reads<2&&base)
      timer=window.setTimeout(check,now<expires?expires-now:show?Math.max(100,next-now):5000);
  }
  document.addEventListener('visibilitychange',check);
  timer=window.setTimeout(check,650);
  return ()=>{stopped=true;clearTimeout(timer);document.removeEventListener('visibilitychange',check);};
}
