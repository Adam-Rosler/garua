import type { DuelOptions } from './duel';
import { maxCode } from './duelSignal';
import './duel.css';

export type Problem='course'|'local'|'remote'|'room'|'code'|'network'|'hidden'|'left'|'unsupported'|'name'|'expired'|'invalid';
type Actions={
  prepare:(host:boolean,online:boolean,input:string,code:string)=>void;
  answer:(code:string)=>void; arm:()=>void; reset:()=>void; cancel:()=>void;
};
type Step='setup'|'gather'|'offer'|'reply'|'connect'|'lobby'|'countdown';

function el<K extends keyof HTMLElementTagNameMap>(tag:K,cls:string,text=''){
  const node=document.createElement(tag);
  node.className=cls;
  node.textContent=text;
  return node;
}
function button(id:string,label:string,activate:()=>void,cls='duel-action'){
  const b=el('button',cls,label);
  b.type='button';
  b.dataset.duel=id;
  b.onclick=activate;
  return b;
}
function privateInput(node:HTMLInputElement|HTMLTextAreaElement,key:string){
  node.dataset.duel=key;
  node.autocomplete='off';
  node.autocapitalize='off';
  node.spellcheck=false;
  node.setAttribute('autocorrect','off');
  node.setAttribute('translate','no');
}

// A native modal keeps the running trip inert, including its keyboard controls.
// No clipboard reads, URLs, storage or sharing integrations are needed.
export class DuelView {
  private dialog=el('dialog','duel-box');
  private body=el('div','duel-body');
  private warning=el('p','duel-error');
  private alias=el('input','duel-field');
  private tr:(es:string,en:string)=>string;
  constructor(options:DuelOptions,private actions:Actions){
    const t=this.tr=(es,en)=>options.es?es:en;
    const d=this.dialog;
    const header=el('header','duel-head');
    const intro=el('div','duel-title');
    intro.tabIndex=-1;
    intro.autofocus=true;
    intro.append(el('p','tr-kicker',options.ride.name+'  /  '+(options.future?'2077':t('Hoy','Today'))),
      el('h2','','Versus'));
    const exit=button('cancel','×',()=>actions.cancel(),'duel-exit');
    exit.setAttribute('aria-label',t('Salir de Versus','Exit Versus'));
    header.append(intro,el('span','duel-badge','1 × 1'),exit);
    this.warning.setAttribute('role','alert');
    privateInput(this.alias,'alias');
    this.alias.maxLength=16;
    d.setAttribute('aria-label',t('Versus · Contrarreloj privada','Versus · Private time trial'));
    d.addEventListener('keydown',event=>{
      event.stopPropagation();
      if(event.key==='Escape'){event.preventDefault();actions.cancel();}
    });
    d.addEventListener('keyup',event=>event.stopPropagation());
    d.addEventListener('cancel',event=>{event.preventDefault();actions.cancel();});
    d.addEventListener('input',()=>{this.warning.textContent='';});
    d.append(header,this.body);
    options.root.append(d);
    this.setup(true);
    d.showModal();
  }
  private display(step:Step,...items:HTMLElement[]){
    this.dialog.dataset.step=step;
    this.warning.textContent='';
    this.body.replaceChildren(...items);
    this.dialog.scrollTop=0;
    if(this.dialog.open&&!this.dialog.contains(document.activeElement))this.dialog.focus({preventScroll:true});
  }
  setup(host:boolean){
    const t=this.tr;
    if(typeof RTCPeerConnection!=='function'){
      this.display('setup',this.warning,button('back',t('Volver a la ruta','Back to trip'),()=>this.actions.cancel()));
      this.error('unsupported');
      return;
    }
    const tabs=el('div','duel-tabs');
    const invite=button('invite',t('Invitar','Invite'),()=>{if(!host)this.setup(true);},'duel-tab');
    const join=button('join',t('Unirme','Join'),()=>{if(host)this.setup(false);},'duel-tab');
    invite.setAttribute('aria-pressed',String(host));
    join.setAttribute('aria-pressed',String(!host));
    tabs.append(invite,join);
    const alias=el('label','duel-row',t('Alias opcional','Nickname (optional)'));
    this.alias.placeholder=host?'P1':'P2';
    alias.append(this.alias);
    const privacy=el('p','duel-hint');
    privacy.append(el('strong','',t('Solo entre amigos. ','Friends only. ')),
      t('Usen la misma red. Tu rival puede ver tu IP, alias, posición y tiempo. Envíen los códigos en privado.',
        'Use the same network. Your friend can see your IP, nickname, position and time. Send codes privately.'));
    const helper=el('label','duel-helper'),enable=el('input','');
    enable.type='checkbox';enable.dataset.duel='online';enable.autocomplete='off';
    const consent=el('span','');
    consent.append(el('strong','',t('Redes distintas · opcional','Different networks · optional')),
      t('Autorizo a Cloudflare (STUN) a ver mi IP pública para intentar una conexión directa. Ambos deben aceptar.',
        'Allow Cloudflare (STUN) to see my public IP to try a direct connection. Both players must agree.'));
    helper.append(enable,consent);
    const incoming=this.input(true);
    const make=button('prepare',host?t('Crear invitación','Create invitation'):t('Crear respuesta','Create reply'),
      ()=>this.actions.prepare(host,enable.checked,this.alias.value,incoming.field.value));
    this.display('setup',tabs,alias,...(host?[]:[incoming.label]),privacy,helper,this.warning,make);
    if(this.dialog.open)(host?invite:join).focus({preventScroll:true});
  }
  private input(invitation:boolean){
    const t=this.tr;
    const label=el('label','duel-code',invitation?t('Pega la invitación','Paste invitation'):t('Pega la respuesta','Paste reply'));
    const field=el('textarea','duel-field');
    privateInput(field,'incoming');
    field.maxLength=maxCode;
    field.rows=2;
    field.placeholder=invitation?'GARUA1-I-…':'GARUA1-R-…';
    label.append(field);
    return {label,field};
  }
  private reset(){
    return button('reset',this.tr('Volver a empezar','Start over'),()=>this.actions.reset(),'duel-reset');
  }
  private waiting(text:string){
    const p=el('p','duel-wait',text);
    p.setAttribute('role','status');
    return p;
  }
  busy(step:'gather'|'connect'){
    this.display(step,this.waiting(step==='gather'?this.tr('Preparando código…','Preparing code…'):
      this.tr('Conectando con tu rival…','Connecting to your friend…')),this.reset());
  }
  exchange(host:boolean,code:string){
    const t=this.tr;
    const title=el('h3','',host?t('Envía tu invitación','Send your invitation'):t('Envía tu respuesta','Send your reply'));
    const hint=el('p','duel-hint',host?
      t('Tu amigo debe elegir «Unirme» en esta ruta. Envíale el código en privado. Vence en 5 minutos.',
        'Ask your friend to choose Join on this trip. Send this code privately. It expires in 5 minutes.'):
      t('Envía este código en privado a quien te invitó. Deja esta pantalla abierta.',
        'Send this code privately to the friend who invited you. Keep this screen open.'));
    const output=el('textarea','duel-field duel-out');
    privateInput(output,'outgoing');output.readOnly=true;output.rows=2;output.value=code;
    output.setAttribute('aria-label',title.textContent!);
    output.onclick=()=>output.select();
    const copy=button('copy',host?t('Copiar invitación','Copy invitation'):t('Copiar respuesta','Copy reply'),async()=>{
      try{
        await navigator.clipboard.writeText(output.value);
        copy.textContent=t('Copiado ✓','Copied ✓');
      }catch{
        output.focus();output.select();
        copy.textContent=t('Copia el texto seleccionado','Copy the selected text');
      }
    },host?'duel-copy':'duel-action');
    copy.setAttribute('aria-live','polite');
    const next:HTMLElement[]=[];
    if(host){
      const {label,field}=this.input(false);
      next.push(label,this.warning,button('connect',t('Conectar','Connect'),()=>this.actions.answer(field.value)));
    }else next.push(this.waiting(t('Esperando a tu rival…','Waiting for your friend…')));
    this.display(host?'offer':'reply',title,hint,output,copy,...next,this.reset());
  }
  lobby(name:string,peer:string,ready:boolean,otherReady:boolean){
    const t=this.tr;
    const seats=el('div','duel-seats');
    for(const [self,who,armed] of [[true,name,ready],[false,peer,otherReady]] as const){
      const seat=el('div',armed?'duel-seat duel-armed':'duel-seat');
      const nickname=el('b','',who);nickname.dir='auto';
      seat.append(el('span','',self?t('Tú','You'):t('Rival','Friend')),nickname,
        el('span','',armed?t('Listo ✓','Ready ✓'):t('En espera','Waiting')));
      seats.append(seat);
    }
    const go=button('ready',t('Estoy listo','Ready to race'),()=>this.actions.arm());
    const hint=el('p','duel-hint',
      t('Al estar ambos listos, empieza la cuenta regresiva. El reloj sigue corriendo aunque pauses.',
        'The countdown starts when you’re both ready. The clock keeps running if you pause.'));
    this.display('lobby',el('h3','',t('Contrarreloj privada','Private time trial')),seats,hint,
      ready?this.waiting(otherReady?t('Sincronizando…','Syncing…'):t('Esperando a tu rival…','Waiting for your friend…')):go,
      this.reset());
  }
  count(num:number){
    const digit=el('strong','duel-count',String(num));
    digit.setAttribute('role','status');
    this.display('countdown',el('p','duel-hint',this.tr('Prepara el motor','Get ready')),digit);
  }
  error(problem:Problem){
    const t=this.tr;
    this.warning.textContent={
      course:t('Abran la misma ruta y época.','Open the same trip and time period.'),
      local:t('Esta invitación es para la misma red. Desmarca «Redes distintas».',
        'This invitation is for the same network. Uncheck “Different networks”.'),
      remote:t('Para redes distintas, ambos deben aceptar el uso de Cloudflare. También pueden crear una invitación local.',
        'For different networks both players must allow Cloudflare. You can also create a local invitation.'),
      room:t('Esa respuesta corresponde a otra invitación.','That reply belongs to another invitation.'),
      code:t('Código no válido. Pega el código completo en el campo correcto.','Invalid code. Paste the whole code in the correct field.'),
      network:t('No se pudo conectar. Algunas redes bloquean el juego directo. Prueben la misma red Wi-Fi con una invitación nueva.',
        'Couldn’t connect. Some networks block direct play. Try the same Wi-Fi with a fresh invitation.'),
      hidden:t('Mantengan el juego abierto al estar listos. Creen otra invitación.','Keep the game in view once ready. Create a fresh invitation.'),
      left:t('Tu rival salió.','Your friend left.'),
      unsupported:t('Este navegador no admite la conexión directa.','This browser doesn’t support direct play.'),
      name:t('Usa un alias de hasta 16 letras, números o espacios.','Use up to 16 letters, numbers or spaces for your nickname.'),
      expired:t('La invitación venció. Crea una nueva.','The invitation expired. Create a new one.'),
      invalid:t('Datos de carrera no válidos. Se cerró la conexión.','Invalid race data. Connection closed.'),
    }[problem];
    this.warning.scrollIntoView({block:'nearest'});
  }
  remove(){
    if(this.dialog.open)this.dialog.close();
    this.body.replaceChildren();
    this.dialog.remove();
  }
}
