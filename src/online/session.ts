import type { Adapter, OnlineController } from './api';
import { circuits, relayIndex, validCode, words } from './protocol';
import { Room, hex, invitation, seconds } from './network';
import './room.css';

type View='people'|'play'|'talk';
interface Overlay{
  show?(dialog:HTMLDialogElement,close:()=>void):void;
  hide?():void;
  visible?():boolean;
  allowKey?(automatic?:boolean):boolean;
}
function el<K extends keyof HTMLElementTagNameMap>(k:K,cls='',s=''){
  const e=document.createElement(k);
  if(cls)e.className='rs-'+cls;
  if(s)e.textContent=s;
  return e;
}
function button(label:string,fn:()=>void,cls=''){
  const b=el('button',cls,label);
  b.type='button';b.setAttribute('data-nav','');b.onclick=fn;return b;
}
function row(...items:HTMLElement[]){
  const e=el('div','actions');e.append(...items);return e;
}
function set(e:HTMLElement,s:string){if(e.textContent!==s)e.textContent=s;}
export function createOnline(adapter:Adapter,language:'es'|'en',phone:boolean,overlay:Overlay={}):OnlineController{
  const es=language==='es', t=(esText:string,enText:string)=>es?esText:enText;
  const pick=(line:readonly [string,string])=>line[es?0:1];
  const abort=new AbortController(),signal=abort.signal;
  const info=el('div'), pop=el('div'),clock=el('div','clock'),counter=el('div','count');
  info.className='sala-info'+(phone?' touch':'');
  info.hidden=true;
  pop.setAttribute('role','status');
  const status=button('',()=>{if(phone&&adapter.sample())open();});
  if(!phone)status.tabIndex=-1;
  info.append(status,clock,pop,counter);
  const sheet=el('dialog');sheet.id='sala';sheet.lang=language;
  const header=el('div','bar'),body=el('div','body'),line=el('div','cloud');
  line.setAttribute('role','status');
  sheet.append(header,body);
  sheet.setAttribute('aria-label',t('Multijugador','Multiplayer'));
  sheet.addEventListener('cancel',e=>{e.preventDefault();close();});
  sheet.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();close();}});
  for(const kind of ['mousedown','mouseup','wheel','touchstart','touchend','pointerdown','pointerup'])sheet.addEventListener(kind,e=>e.stopPropagation(),{passive:true});
  let page:View='people',invite=invitation(),asked=false,alive=true,until=0,popUntil=0,updated=0,shown=false,disconnected=false;
  let copied='',offer=false;
  const room=new Room(adapter,{change,notify,text:t});
  function mount(){if(!sheet.isConnected)document.body.append(sheet,info);}
  function notify(s:string){
    if(!alive)return;mount();
    const copying=line.firstElementChild instanceof HTMLInputElement&&performance.now()<until;
    if(!copying){until=performance.now()+3500;set(line,s);}
    popUntil=performance.now()+3500;set(pop,s);
  }
  function close(){
    if(!shown)return;
    shown=false;if(line.firstElementChild instanceof HTMLInputElement)line.replaceChildren();sheet.close();overlay.hide?.();
    if(room.pending)room.leave();
  }
  function change(){
    if(!alive)return;
    if(!room.active){page='people';if(line.firstElementChild instanceof HTMLInputElement)line.replaceChildren();}
    if(room.active&&room.race&&!room.race.start&&!room.self&&!offer){offer=true;notify(t('Te retaron. Abre Retos para unirte.','Challenge! Open Challenges to join.'));}
    if(!room.race)offer=false;
    if(!room.active&&!room.pending&&room.error)disconnected=true;
    if(shown)render();
  }
  let wish='';
  function open(to?:string){
    if(!alive||shown)return;
    if(typeof to==='string'&&(to==='plaza'||to==='new'||to==='invalid'||validCode(to))){
      asked=true;wish=to;mount();return;
    }
    mount();asked=true;shown=true;
    if(room.race&&!room.race.ended)page='play';
    render();overlay.show?.(sheet,close);
    if(!overlay.show)document.exitPointerLock?.();
    sheet.showModal();sheet.scrollTop=0;
  }
  function enter(code:string,meet=false,keepSheet=false){
    if(!adapter.sample()){notify(t('Sal a la calle en modo libre para unirte.','Go outside in free roam to join.'));return;}
    disconnected=false;copied='';
    if(meet){
      invite='';if(!keepSheet)close();
      notify(t('Buscando sala en el Kennedy…','Finding a room at Kennedy Park…'));
    }
    if(code==='invalid')room.join('plaza',true,t('Ese enlace ya no sirve.','That link is out of date.'));
    else room.join(code,meet);
  }
  function lobby(){
    if(room.pending){
      body.append(el('h3','',t('Buscando a la gente…','Connecting to the room…')),button(t('Cancelar','Cancel'),()=>room.leave()));return;
    }
    if(room.error)body.append(el('p','warn',room.error));
    const key=disconnected?room.lastRoom:invite;
    const prompt=!!((invite||disconnected)&&key&&key!=='new');
    if(prompt&&!disconnected){
      body.append(el('small','warn',key==='invalid'
        ?t('Ese enlace ya no sirve. Puedes entrar a la plaza.','That link is out of date. Join the public room instead.')
        :t('Si la sala se llenó o cerró, entrarás a la plaza pública.','If the room is full or closed, you’ll join a public room.')));
    }
    if(prompt&&key!=='invalid'){
      body.append(button((disconnected?t('Volver a entrar','Rejoin'):t('Aceptar invitación','Accept invite'))+
        (key==='plaza'?'':'   ·   '+key),()=>enter(key,!disconnected,true),'hot'));
    }
    body.append(el('p','',t('Recorre Lima con hasta siete causas. Manejen juntos, corran o hagan una posta en equipo.',
      'Explore Lima with up to seven friends. Drive together, race or run a team relay.')));
    const pub=button(t('Entrar a la plaza','Join public room'),()=>enter('plaza',true),prompt&&key!=='invalid'?'':'hot');
    const priv=button(t('Crear sala privada','Create private room'),()=>enter('new'),'alt');
    body.append(row(pub,priv));
    const form=el('form','code'),input=el('input');input.placeholder=t('Código','Room code');
    input.setAttribute('aria-label',input.placeholder);input.autocomplete='off';input.autocapitalize='characters';input.spellcheck=false;input.maxLength=12;
    const send=button(t('Entrar','Join'),()=>{});send.type='submit';form.append(input,send);
    form.onsubmit=e=>{
      e.preventDefault();const code=input.value.toUpperCase().replace(/[\s-]/g,'');
      if(validCode(code))enter(code);else notify(t('El código tiene ocho caracteres.','Enter the eight-character code.'));
    };
    body.append(form);
    body.append(el('small','private',t(
      'Compartes el personaje con su ropa, el nombre que le pusiste a uno propio, el vehículo y tu posición en el juego. Los encargos, el tráfico y las peleas quedan en tu partida. Las salas privadas se abren con el enlace o el código.',
      'Your in-game avatar and clothes, the name you gave a character of your own, your vehicle and position are shared. Jobs, traffic and fights stay local. Anyone with the link or code can join a private room.')));
    if(invite)body.append(el('small','',t('Sesión temporal. Tu guardado queda intacto.','Temporary session. Your save stays untouched.')));
  }
  async function share(native=false){
    const code=room.code,url=new URL(location.origin);
    if(!validCode(code))return;
    url.pathname=location.pathname;
    url.hash='sala='+code;
    if(native&&navigator.share){
      try{await navigator.share({title:'GARÚA · Parque Kennedy',url:url.href});return;}
      catch(e){
        if(!alive||!shown||room.code!==code||(e as Error)?.name==='AbortError')return;
      }
    }
    try{
      if(!navigator.clipboard)throw Error('clipboard unavailable');
      await navigator.clipboard.writeText(url.href);
      if(!alive||!shown||room.code!==code)return;
      copied=code;
      if(shown)render();
      notify(t('Enlace copiado','Invite copied'));
    }catch{
      if(!alive||!shown||room.code!==code)return;
      const f=el('input');f.readOnly=true;f.value=url.href;f.setAttribute('aria-label',t('Enlace','Invite link'));
      line.replaceChildren(f);f.focus();f.select();f.setSelectionRange(0,url.href.length);until=performance.now()+20000;
    }
  }
  function mark(x:number,z:number){
    if(room.racing)return;
    adapter.waypoint(x,z);close();notify(t('Ruta marcada','Route marked'));
  }
  async function jump(x:number,z:number){
    if(room.racing||!adapter.sample()){notify(t('Ahora no puedes viajar','You can’t travel right now'));return;}
    close();
    let ok=false;try{ok=await adapter.travel(x,z);}catch{}
    if(!alive)return;
    if(!ok)notify(t('Busca un punto seguro en la calle.','Find a safe spot on the street.'));
    else if(room.training)notify(t('Sigue las siete marcas en orden.','Follow the seven gates in order.'));
    else if(room.race&&room.self&&!room.racing)notify(t('En partida. Abre Retos para arrancar.','At the grid. Open Challenges to start.'));
  }
  function who(id:number,sub:string){
    const box=el('div'),title=el('strong','line'),dot=el('i','dot');
    dot.style.color=hex(id);title.append(dot,room.name(id)+(room.id===id?t(' · Tú',' · You'):''));
    box.append(title,el('small','',sub));return box;
  }
  function people(){
    if(phone&&typeof navigator.share==='function')
      body.append(button(t('Compartir enlace','Share invite'),()=>share(true),'hot'));
    body.append(row(button(copied===room.code?t('Copiar de nuevo','Copy again'):t('Copiar enlace','Copy invite'),()=>share(),'alt'),
      button(room.pin?.id===room.id?t('Quitar punto','Clear pin'):t('Juntarnos aquí','Meet here'),()=>room.send(room.pin?.id===room.id?'clear':'pin'))));
    if(!room.race||room.race.ended){
      const card=el('div','card'),label=el('div');
      label.append(el('h3','',pick(circuits[0].title)),el('small','',room.best
        ?t('Tu mejor tiempo · ','Your best · ')+seconds(room.best)
        :t('Prueba tu tiempo o reta a tus causas.','Beat the clock or race your friends.')));
      card.append(label,button(t('Contrarreloj','Time trial'),()=>{
        room.train();
        void jump(...circuits[0].points[0]);
      },'hot'));
      if(room.members.length>1)card.append(button(t('Retar a la sala','Race the room'),()=>{
        page='play';room.send('offer',0);
      }));
      body.append(card);
    }
    if(room.pin&&!room.racing){
      const pin=room.pin;
      body.append(button(pin.label+' · GPS',()=>mark(pin.x,pin.z)));
    }
    for(const id of room.members){
      const sub=room.distance(id),r=el('div','row');
      r.append(who(id,id===room.id?room.code:sub===null?t('Fuera de la calle','Off the street'):sub+' m'));
      if(id!==room.id&&room.position(id)&&!room.racing){
        const on=(fn:(x:number,z:number)=>void)=>()=>{const p=room.position(id);if(p)fn(p.x,p.z);};
        const go=button(t('Viajar','Travel'),on(jump));go.setAttribute('aria-label',t('Viajar a ','Travel to ')+room.name(id));
        r.append(button('GPS',on(mark)),go);
      }
      body.append(r);
    }
    if(room.members.length<2)body.append(el('small','',room.plaza?t('En la plaza puede entrar cualquiera.','Public rooms are open to everyone.'):
      t('Pásale el enlace a un causa. La sala se cierra cuando se vaya el último.','Send the link to a friend. The room closes when the last person leaves.')));
  }
  function talk(){
    const actions=row();
    words.forEach((w,i)=>actions.append(button(pick(w),()=>{room.send('say',i);close();})));
    body.append(actions,el('small','',t('Cada causa lee los mensajes en su idioma.','Everyone sees these messages in their own language.')));
  }
  function play(){
    const r=room.race,self=room.self;
    if(room.training){
      body.append(el('h3','',pick(circuits[0].title)+' · '+t('Contrarreloj','Time trial')),
        el('small','',t('Pasa por las siete marcas en orden. La práctica no ocupa el reto de la sala.',
          'Clear all seven gates in order. The room stays free for challenges.')));
      if(!r?.start)body.append(button(t('Ir a la salida','Travel to start'),()=>jump(...circuits[0].points[0]),'alt'));
      body.append(button(t('Terminar práctica','End practice'),()=>room.stopTraining(),'quit'));
      return;
    }
    if(r){
      const track=circuits[r.track],relay=r.track===relayIndex;
      body.append(el('h3','',pick(track.title)));
      const [x,z]=track.points[0];
      if(!r.start){
        body.append(el('small','',room.plaza?t('Solo corren los que estén en la salida cuando arranque la carrera.','Only players at the start when the race begins will race.'):t('Reúnanse en la salida. La carrera sigue mientras consultas el menú.',
          'Meet at the start. The clock keeps running while you’re in the menu.')));
        if(!self)body.append(button(t('Me apunto','Join challenge'),()=>room.send('accept'),'hot'));
        else{
          const actions=row(button(t('Ir a la salida','Travel to start'),()=>jump(x,z),'alt'),button('GPS',()=>mark(x,z)));
          if(r.owner===room.id)actions.append(button(t('¡Arrancamos!','Start race'),()=>room.send('go'),'hot'));
          body.append(actions);
        }
      }else if(!self&&!r.ended)body.append(el('small','',t('En curso. Espera la próxima.','In progress. Join the next one.')));
      if(relay)body.append(el('small','',t('Tú pasas una marca y otro causa la que sigue. Llegan todos con el mismo tiempo.',
        'Take turns. After one player clears a gate, a different player must get the next. One time for the team.')));
      for(const l of [...r.members].sort((a,b)=>(a.time||Infinity)-(b.time||Infinity)||b.gate-a.gate)){
        const p=room.position(l.id),ready=p&&Math.hypot(p.x-x,p.z-z)<=35;
        const sub=!r.start?ready?t('En partida','Ready'):t('Falta llegar','On the way'):l.time?t('Meta','Finish'):
          (relay&&r.last===l.id?t('Espera el relevo','Wait for relay'):t('Siguiente ','Next ')+l.gate+'/'+(track.points.length-1));
        const line=el('div','row');line.append(who(l.id,sub));
        if(l.time)line.append(el('span','score',seconds(l.time)));
        body.append(line);
      }
      if(self&&!r.ended)body.append(button(r.owner===room.id?t('Cancelar reto','Cancel challenge'):t('Dejar el reto','Withdraw'),()=>room.send('drop'),'quit'));
    }
    if(!r||r.ended){
      body.append(el('small','private',t('Retos para 2 a 8. Invita a tu sala y junten sus carros en la marca de salida.',
        'For 2–8 players. Invite the room, then get your cars to the start marker.')));
      circuits.forEach((track,i)=>{
        const card=el('div','card'),label=el('div');
        label.append(el('h3','',pick(track.title)),el('small','',i===relayIndex?t('Posta en equipo','Team relay'):t('Carrera','Race')));
        card.append(label,button(t('Proponer','Challenge'),()=>room.send('offer',i),i===relayIndex?'alt':''));
        body.append(card);
      });
    }
  }
  function render(){
    const kept=sheet.scrollTop,focus=document.activeElement;
    const title=el('div'),subtitle=room.active?
      (room.plaza?t('Plaza','Public'):t('Privada','Private'))+'  /  '+room.members.length+' · 8':
      'GARÚA   /   LIMA';
    title.append(el('div','sup',subtitle),el('h2','',room.active?t('Sala ','Room ')+room.code:t('Con tus causas','Play together')));
    const back=button('×',close,'close');back.setAttribute('aria-label',t('Volver al juego','Return to game'));
    header.replaceChildren(title,back);body.replaceChildren();
    if(!room.active)lobby();
    else{
      const bar=el('nav','tabs');
      for(const [v,label]of [['people',t('Sala','Room')],['play',t('Retos','Challenges')],['talk',t('Hablar','Chat')]] as const){
        const b=button(label+(v==='play'&&room.race&&!room.race.ended?' •':''),()=>{page=v;render();sheet.scrollTop=0;});
        b.setAttribute('aria-pressed',String(v===page));bar.append(b);
      }
      body.append(bar);
      if(page==='people')people();else if(page==='play')play();else talk();
    }
    body.append(line);
    if(room.active)body.append(row(button(t('Salir de la sala','Leave room'),()=>{room.leave();invite='';line.replaceChildren();},'quit'),
      button(t('Volver al juego','Back to game'),close,'hot')));
    else if(!room.pending)body.append(button(t('Seguir en solitario','Keep playing solo'),close));
    if(focus instanceof HTMLInputElement&&line.contains(focus)&&sheet.open){
      focus.focus({preventScroll:true});focus.setSelectionRange(0,focus.value.length);
    }else if(focus&&focus.tagName==='BUTTON'&&sheet.open){
      const v=Array.from(sheet.querySelectorAll('button')).find(x=>x.textContent===focus.textContent);
      v?.focus({preventScroll:true});
    }
    sheet.scrollTop=kept;
  }
  function ticker(now:number){
    if(!info.isConnected)return;
    if(now>=popUntil)set(pop,'');
    if(until&&now>=until){until=0;line.replaceChildren();}
    const visible=room.active&&room.available&&!shown;
    info.hidden=shown||(!visible&&!pop.textContent)||overlay.visible?.()===false;
    status.hidden=!visible;clock.hidden=counter.hidden=!visible;
    if(!visible)return;
    const r=room.race,s=room.self;
    let label=t('Sala','Room')+' · '+room.members.length+'/8';
    if(!r||r.ended)label+=(phone?'\n':' · ')+t('Invitar y correr','Invite & race');
    if(room.training)label=t('Contrarreloj','Time trial');
    else if(r&&!r.ended&&!s&&!r.start)label=t('Aceptar reto','Join challenge');
    else if(s&&!r.start)label=t('Salida · Retos','Start · Challenges');
    const key=phone?'':'U   /   ';
    set(status,key+label);
    let text='',count='';
    if(r&&s&&r.start){
      const elapsed=now-r.start;
      if(s.time){
        const list=r.members.filter(m=>m.time).sort((a,b)=>a.time-b.time);
        text=(r.track===relayIndex?t('Equipo','Team'):'#'+(list.indexOf(s)+1))+'   ·   '+seconds(s.time);
      }else{
        const target=room.target(),p=room.position(room.id);
        if(target)text=seconds(elapsed)+'   ·   '+target.label+(p?'   ·   '+Math.round(Math.hypot(p.x-target.x,p.z-target.z))+' m':'');
        if(elapsed<0)count=String(Math.ceil(-elapsed/1000));
        else if(elapsed<900)count=t('¡YA!','GO!');
      }
    }
    if(count)set(pop,'');
    set(clock,text);set(counter,count);
  }
  if(!phone)window.addEventListener('keydown',e=>{
    if(shown||e.repeat||e.altKey||e.metaKey||e.ctrlKey||e.code!=='KeyU'||e.isComposing||
      (e.target as HTMLElement)?.closest?.('input,textarea,select,[contenteditable]')||overlay.allowKey?.()===false)return;
    if(!room.active&&!adapter.sample())return;
    e.preventDefault();e.stopImmediatePropagation();open();
  },{capture:true,signal});
  window.addEventListener('pagehide',()=>{if(room.active||room.pending)room.leave();},{signal});
  return {
    get active(){return room.active;},
    get racing(){return room.racing;},
    frame(dt){
      if(!alive)return;
      if(wish&&adapter.sample()&&overlay.allowKey?.(true)!==false){
        const to=wish;wish='';enter(to,true);
      }
      if(!asked&&invite&&adapter.sample()&&overlay.allowKey?.(true)!==false)open();
      if(room.active)room.frame(dt);
      const now=performance.now();if(now>=updated){updated=now+90;ticker(now);}
    },
    open,
    dispose(){
      if(!alive)return;
      alive=false;close();abort.abort();room.leave();sheet.remove();info.remove();adapter.dispose();
    }
  };
}
