import { identifier, limits, plain, readCards, parseDraft, trialKey, type Card, type Choice, type Locale } from './card';
import { RouteMap, distance, inks, locations } from './map';
import {fromLandmark} from './lima';
import stock from './kennedy.json';
import './studio.css';

type Label = Card['title'];
type CopyKey = Exclude<keyof typeof limits, 'id'>;
const alphabet='ABCD';
function el<K extends keyof HTMLElementTagNameMap>(tag:K,css='',text='') {
  const e=document.createElement(tag);e.className=css;e.textContent=text;return e;
}
function button(css:string,label:string,action:()=>void){
  const b=el('button',css,label);b.type='button';b.onclick=action;return b;
}
const empty=()=>({es:'',en:''});
const blank=(place:string):Choice=>({text:empty(),place,goal:empty(),ending:empty()});
const library='garua.postal.workspace.1';
const starter=()=>readCards(stock,true)[0];

export function studio(es:boolean,canRun:boolean){
  let locale:Locale=es?'es':'en';
  const t=(a:string,b:string)=>locale==='es'?a:b;
  const copy=(l:Label)=>l[locale]||l[locale==='es'?'en':'es'];
  const title=(id:string)=>locations[id]?t(...locations[id]):id.replaceAll('_',' ');
  let card=starter(),tab=0,draft=false;
  try {
    const s=sessionStorage.getItem(library);
    if(s){card=parseDraft(s);draft=true;}
  }catch{/* No persistent storage needed to use the editor. */}
  const q=new URLSearchParams(location.search);
  if(!draft)card=fromLandmark(q.get('lugar'))??card;
  const studio=el('main','t-studio'),header=el('header'),box=el('div','t-box');
  const panel=el('section','t-desk'),mapRoot=el('section','t-board'),frame=el('div','t-map');
  const routeHead=el('div','t-route'),heading=el('h1'),nav=el('nav'),stage=el('div','t-sheet');
  const footer=el('footer'),status=el('div','t-status');
  const actions=el('div','t-actions'),notes=el('div','t-notes'),panelHeader=el('div','t-desk-head');
  const flag=el('span','t-flag'),badge=el('div','t-badge'),badges=el('div','t-badges');
  const form=el('div','t-form'),pageTitle=el('h2');
  const file=el('input');file.type='file';file.accept='.json,application/json';file.hidden=true;
  const modal=el('dialog','t-dialog');
  const errors=el('p','t-errors');errors.setAttribute('role','alert');
  const browser=el('a','t-brand','GARÚA');browser.href='/';
  const main=button('t-button t-primary','',()=>play());
  const download=button('t-button t-paper','',()=>exportCard());
  const preview=button('t-button t-alt','',()=>previewPage());
  const toggle=button('t-lang','',()=>{locale=locale==='es'?'en':'es';paint();});
  status.setAttribute('role','status');
  studio.append(header,box,modal,file);document.body.append(studio);
  box.append(mapRoot,panel);mapRoot.append(routeHead,frame,badges);
  routeHead.append(flag,heading,badge);
  panel.append(panelHeader,nav,stage,footer);
  stage.append(pageTitle,form,errors,notes);
  footer.append(actions,status);
  const map=new RouteMap(frame,card,t,pick);
  const fields=new Map<string,HTMLInputElement|HTMLTextAreaElement>();
  let savedTimer=0;

  function report(message:string){
    clearTimeout(savedTimer);status.textContent=message;
    savedTimer=window.setTimeout(()=>status.textContent=hint(),5800);
  }
  function hint(){
    return canRun?t('El ensayo usa una partida temporal. F8 para volver.','Rehearsals use temporary saves. Press F8 to come back.')
      :t('Para jugar en 3D, abre el taller en una compu con WebGPU.','Open the studio on a computer with WebGPU to play in 3D.');
  }
  function warn(message=''){
    errors.hidden=!message;errors.textContent=message;
    if(message)errors.scrollIntoView({block:'nearest'});
  }
  // A valid edit is kept only in this tab. An unfinished edit never replaces
  // the last working draft. A downloaded file can be taken to another device.
  function save(){
    draft=true;warn();
    let snapshot:string;
    try{snapshot=JSON.stringify(readCards([card],true));}
    catch{status.textContent=t('Completa los dos idiomas antes de exportar.','Fill in both languages before exporting.');return;}
    try {sessionStorage.setItem(library,snapshot);report(t('Guardado en esta pestaña.','Saved in this tab.'));}
    catch{report(t('La pestaña no guarda datos. Descarga tu archivo.','Tab storage is unavailable. Download your file.'));}
  }
  function change(){
    save();heading.textContent=copy(card.title)||t('Sin título','Untitled');document.title=heading.textContent+' · GARÚA';
  }
  function nextTab(n:number){
    tab=n;warn();renderForm();stage.scrollTop=0;
    if(innerWidth<810)panel.scrollIntoView({block:'nearest'});
  }
  function pick(key:string) {
    if(tab===0)card.start=key;
    else card.options[tab-1].place=key;
    renderForm();save();
  }
  function add(){
    if(card.options.length>=4)return;
    const occupied=new Set([card.start,...card.options.map(o=>o.place)]);
    const id=Object.keys(locations).find(l=>!occupied.has(l))!;
    card.options.push(blank(id));nextTab(card.options.length);save();fields.get('text')?.focus();
  }
  function replace(next:Card){
    card=next;tab=0;stage.scrollTop=0;paint();change();
  }
  function showDialog(title:string){
    const close=button('t-close','×',()=>modal.close());
    close.setAttribute('aria-label',t('Cerrar','Close'));
    const h=el('h2','',title);h.id='t-dialog-title';modal.setAttribute('aria-labelledby',h.id);
    modal.replaceChildren(close,h);
    if(!modal.open)modal.showModal();modal.scrollTop=0;
  }
  function confirmChange(label:string,go:()=>void){
    if(!draft){go();return;}
    showDialog(label);
    modal.append(el('p','',t('Esto reemplaza tu borrador en esta pestaña. Puedes descargarlo primero.',
      'This replaces the draft in this tab. You can download it first.')),
      button('t-button t-primary',t('Reemplazar','Replace'),()=>{modal.close();go();}),
      button('t-button t-alt',t('Cancelar','Cancel'),()=>modal.close()));
  }
  function newStory(){
    const fresh:Card={id:'mi_postal',title:empty(),description:empty(),start:'kennedy',question:empty(),
      options:[blank('wili_front'),blank('cinema_pardo')]};
    confirmChange(t('¿Empezar otra postal?','Start a new postcard?'),()=>{
      replace(fresh);fields.get('title')?.focus();
    });
  }
  function addLocation(label:string,key:string){
    const row=el('label','t-input'),sel=el('select');
    const choices=Array.from(new Set([...Object.keys(locations),key]));
    for(const place of choices)sel.add(new Option(title(place),place,false,place===key));
    sel.onchange=()=>{pick(sel.value);form.querySelector('select')?.focus();};
    row.append(el('span','',label),sel);form.append(row);
  }
  function addCopy(label:string,x:Label,key:CopyKey,rows=1){
    const row=el('label','t-input'),caption=el('span','',label);
    const text=rows>1?el('textarea'):el('input');
    if(text instanceof HTMLTextAreaElement)text.rows=rows;
    text.name=key;text.lang=locale;text.maxLength=limits[key];text.autocomplete='off';text.value=x[locale];
    const count=el('small','t-count',text.value.length+' / '+limits[key]);caption.append(count);
    text.oninput=()=>{
      x[locale]=text.value;count.textContent=text.value.length+' / '+limits[key];
      text.setAttribute('aria-invalid',String(!plain(text.value)));
      change();
    };
    row.append(caption,text);form.append(row);fields.set(key,text);
  }
  function renderForm(){
    nav.replaceChildren();fields.clear();form.replaceChildren();badges.replaceChildren();notes.replaceChildren();
    const makeTab=(n:number,label:string)=>{
      const b=button('t-tab',label,()=>nextTab(n));b.setAttribute('aria-pressed',String(tab===n));
      b.style.setProperty('--ink',inks[n]);nav.append(b);
    };
    makeTab(0,t('Inicio','Start'));
    card.options.forEach((o,i)=>{
      const id=alphabet[i],m=distance(card.start,o.place);
      makeTab(i+1,t('Ruta ','Path ')+id);
      const b=button('t-segment','',()=>nextTab(i+1));
      b.append(el('b','',id),el('span','',title(o.place)),el('small','',m+' m'));
      b.title=t('Distancia en línea recta','Straight line distance');b.setAttribute('aria-pressed',String(tab===i+1));
      b.style.setProperty('--ink',inks[i+1]);badges.append(b);
    });
    if(card.options.length<4){
      const plus=button('t-add','+',add);plus.setAttribute('aria-label',t('Agregar ruta','Add path'));
      plus.title=plus.getAttribute('aria-label')!;nav.append(plus);
    }
    if(!tab){
      pageTitle.textContent=t('La historia','The story');
      addCopy(t('Título','Title'),card.title,'title');
      addLocation(t('Punto de partida','Starting location'),card.start);
      addCopy(t('Descripción','Description'),card.description,'description',3);
      addCopy(t('¿Qué tiene que decidir el jugador?','What does the player decide?'),card.question,'question',2);
      const row=el('label','t-input t-id');
      const id=el('input');id.name='id';id.autocomplete='off';id.spellcheck=false;id.maxLength=limits.id;id.value=card.id;
      id.oninput=()=>{card.id=id.value;id.setAttribute('aria-invalid',String(!identifier.test(id.value)));change();};
      fields.set('id',id);row.append(el('span','',t('ID del archivo','File ID')),id);form.append(row);
    }else{
      const active=card.options[tab-1];
      pageTitle.textContent=t('Ruta ','Path ')+alphabet[tab-1];
      addCopy(t('Respuesta','Answer'),active.text,'text');
      addLocation(t('Destino','Destination'),active.place);
      addCopy(t('Objetivo al llegar','Goal on arrival'),active.goal,'goal',2);
      addCopy(t('Desenlace','Ending'),active.ending,'ending',3);
      if(card.options.length>2)form.append(button('t-remove',t('Quitar esta ruta','Remove this path'),()=>{
        showDialog(t('¿Quitar esta ruta?','Remove this path?'));
        modal.append(el('p','',copy(active.text)||title(active.place)),
          button('t-button t-primary',t('Quitar','Remove'),()=>{modal.close();card.options.splice(tab-1,1);nextTab(0);save();}),
          button('t-button t-alt',t('Cancelar','Cancel'),()=>modal.close()));
      }));
    }
    const dupe=button('t-link',t('Copiar al inglés','Copy to Spanish'),()=>{
      const alt=locale==='es'?'en':'es';
      const texts=tab?((o:Choice)=>[o.text,o.goal,o.ending])(card.options[tab-1]):[card.title,card.description,card.question];
      const writable=texts.filter(x=>x[locale].trim()&&!x[alt].trim());
      if(writable.length){for(const l of writable)l[alt]=l[locale];save();report(t('Campos vacíos en inglés completados.','Empty Spanish fields filled in.'));}
      else report(t('Solo se copian campos vacíos.','Only fills empty fields.'));
    });
    notes.append(el('p','',t('Edita cada idioma con ES / EN.','Edit each language with ES / EN.')),dupe);
    const others=card.options.filter(o=>o.place===card.start);
    if(others.length)notes.append(el('p','',t('Una ruta termina en el punto de partida.','One path ends at the starting location.')));
    const target=(tab?card.options[tab-1].place:card.start);
    flag.textContent=t('MIRAFLORES   /   POSTAL JUGABLE','MIRAFLORES   /   PLAYABLE POSTCARD');
    badge.textContent=(tab?alphabet[tab-1]:'★')+'  ·  '+title(target);
    badge.style.setProperty('--ink',inks[tab]);
    map.update(card,tab,t);
  }


  function validate():Card|undefined {
    function fail(tab:number,field:string,message:string,lang=locale){
      if(lang!==locale){locale=lang;paint();}
      nextTab(tab);const input=fields.get(field);input?.focus();
      input?.setAttribute('aria-invalid','true');warn(message);
    }
    if(!identifier.test(card.id)){
      fail(0,'id',t('Empieza con una letra minúscula. Usa letras de la a a la z, números o _.','Start with a lowercase letter. Use a–z, 0–9 or _.'));return;
    }
    const checks:[number,CopyKey,Label][]=[[0,'title',card.title],[0,'description',card.description],[0,'question',card.question]];
    card.options.forEach((o,i)=>checks.push([i+1,'text',o.text],[i+1,'goal',o.goal],[i+1,'ending',o.ending]));
    const alt:Locale=locale==='es'?'en':'es';
    for(const lang of [locale,alt])for(const [n,key,obj] of checks){
      if(!plain(obj[lang])||!obj[lang].trim()){
        fail(n,key,lang==='es'?'Completa este campo en español con texto simple.':'Fill in this field in English with plain text.',lang);return;
      }
    }
    try{return readCards([card],true)[0];}catch{warn(t('Revisa el contenido de la postal.','Review the contents of your postcard.'));}
  }
  function previewPage(){
    const c=validate();if(!c)return;
    showDialog(copy(c.title));
    modal.append(el('p','t-modal-loc','★  '+title(c.start)),el('p','',copy(c.description)),el('h3','',copy(c.question)));
    c.options.forEach((o,i)=>{
      const branch=button('t-branch','',()=>{
        showDialog(copy(o.text));
        modal.append(el('p','t-modal-loc',title(c.start)+'  →  '+title(o.place)),el('h3','',copy(o.goal)),
          el('p','',copy(o.ending)),button('t-button t-primary',t('Otra ruta','Try another'),previewPage),
          button('t-button t-alt',t('Editar ruta','Edit path'),()=>{modal.close();nextTab(i+1);}));
      });
      branch.style.setProperty('--ink',inks[i+1]);
      branch.append(el('b','',alphabet[i]),el('span','',copy(o.text)));modal.append(branch);
    });
  }
  function play(){
    const c=validate();if(!c)return;
    try{
      sessionStorage.setItem(trialKey,JSON.stringify([c]));sessionStorage.setItem(library,JSON.stringify([c]));
    }catch{
      warn(t('Activa el almacenamiento de esta pestaña para probar la misión.','Enable tab storage to rehearse this mission.'));return;
    }
    location.assign('/?postal=test&lang='+locale);
  }
  function exportCard(){
    const c=validate();if(!c)return;
    const data=JSON.stringify([c],null,2)+'\n';
    const url=URL.createObjectURL(new Blob([data],{type:'application/json'}));
    const a=el('a');a.href=url;a.download='postcards.json';studio.append(a);a.click();a.remove();
    window.setTimeout(()=>URL.revokeObjectURL(url),45000);
    showDialog(t('Tu postal está lista','Your postcard is ready'));
    modal.append(el('p','t-modal-loc','postcards.json  ·  '+c.id),
      el('p','',t('Abre este archivo desde el taller para volver a editarlo. Para incluirlo en tu copia del juego, agrega la historia a la lista de este archivo en tu proyecto.',
        'Open this file in the studio to edit it again. To include it in your own game, add the story to the list in this project file.')),
      el('code','', 'src/game/live/postcards.json'),
      el('p','',t('Tu archivo queda en tu equipo. No se publica ni se envía al juego oficial.',
        'Your file stays on your device. Nothing is published or sent to the official game.')),
      button('t-button t-primary',t('Listo','Done'),()=>modal.close()));
  }
  file.onchange=async()=>{
    const input=file.files?.[0];file.value='';if(!input)return;
    try{
      if(input.size>32768)throw Error('Too large');
      const c=parseDraft(await input.text());
      confirmChange(t('¿Abrir la postal?','Open postcard?'),()=>replace(c));
    }catch{
      warn(t('Elige un archivo JSON de hasta 32 KB con una sola historia bilingüe y entre 2 y 4 rutas.',
        'Choose a JSON file up to 32 KB with one bilingual story and 2–4 paths.'));
    }
  };
  function paint(){
    document.documentElement.lang=locale;
    heading.textContent=copy(card.title)||t('Sin título','Untitled');document.title=heading.textContent+' · GARÚA';
    header.replaceChildren(browser,el('span','t-section',t('Taller de postales','Postcard studio')),toggle,
      button('t-open',t('Abrir archivo','Open file'),()=>file.click()),download);
    browser.href='/?lang='+locale;
    browser.setAttribute('aria-label',t('Volver a GARÚA','Back to GARÚA'));
    toggle.textContent=locale.toUpperCase()+' / '+t('EN','ES');
    toggle.setAttribute('aria-label',t('Cambiar al inglés','Switch to Spanish'));
    const compact=matchMedia('(max-width: 480px)').matches;
    download.textContent=compact?t('Descargar','Download'):t('Descargar JSON','Download JSON');
    if(compact)header.querySelector('.t-open')!.textContent=t('Abrir','Open');
    panelHeader.replaceChildren(el('span','',t('Edita tu misión','Edit your mission')),
      button('t-link',t('Ejemplo','Example'),()=>confirmChange(t('¿Restaurar el ejemplo?','Restore example?'),()=>replace(starter()))),
      button('t-link',t('+ Nueva','+ New'),newStory));
    mapRoot.setAttribute('aria-label',t('Mapa de la misión','Mission map'));
    nav.setAttribute('aria-label',t('Páginas de la postal','Postcard pages'));
    main.textContent=t('Jugar en Lima  ↗','Play in Lima  ↗');
    preview.textContent=t('Leer la postal','Read postcard');
    actions.replaceChildren(preview);
    if(canRun)actions.append(main);
    else preview.className='t-button t-primary';
    status.textContent=hint();
    renderForm();
  }
  matchMedia('(max-width: 480px)').addEventListener('change',()=>paint());
  paint();
  if(q.get('postal')==='test'&&!q.has('taller'))report(t('Abre un borrador en esta pestaña para probarlo en una compu con WebGPU.',
    'Test a draft from this tab on a computer with WebGPU.'));
}

