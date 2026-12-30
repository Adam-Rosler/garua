import { trial } from './card';

export async function depart(es:boolean,mobile:boolean) {
  const canRun=!!navigator.gpu&&!mobile;
  if(trial&&canRun&&!new URLSearchParams(location.search).has('taller')){
    document.addEventListener('garua:rehearsal',()=>{
      const back=document.createElement('a');
      back.id='postal-back';
      back.href='/?taller=1&lang='+(es?'es':'en');
      back.textContent=es?'F8  ·  Volver al taller':'F8  ·  Back to studio';
      back.style.cssText='position:fixed;z-index:2147483000;top:10px;right:18px;background:#102735e8;color:#fff2ce;border:1px solid #ffffff66;border-radius:20px;padding:7px 13px;font:bold 13px system-ui;pointer-events:auto;text-decoration:none;transition:opacity .24s';
      document.body.append(back);
      const reveal=()=>{back.style.opacity=document.pointerLockElement?'.27':'1';};
      document.addEventListener('pointerlockchange',reveal);
      window.addEventListener('keydown',e=>{
        if(e.code==='F8'){e.preventDefault();document.exitPointerLock?.();back.click();}
      },true);
      reveal();
    },{once:true});
    return true;
  }
  const {studio}=await import('./studio');
  studio(es,canRun);
  window.dispatchEvent(new Event('garua:ready'));
  return false;
}

