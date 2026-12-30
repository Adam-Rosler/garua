import {offset,shore,type Point,type Writer} from './script';

const cart=shore(-8.6),walk=[4,13,24,34,48,62,73,86,100,118,132,146].map(x=>shore(x));
const office:Point=[-359,1232.4];
const back=(distance:number)=>offset(office,-2.302,distance);
const quincena=shore(30,22),beach=shore(-20,-1.5);

export function deuda(w:Writer){
  switch(w.run.id){
    case 'deuda_cupo':return cupo(w);
    case 'deuda_notario':return deal(w);
    case 'deuda_amanecer':return dawn(w);
  }
}

function cupo(w:Writer) {
  const {say,t}=w;
  w.time(19.5,'haze');
  w.meet(cart,['pocha'],t('Busca el carrito de Tía Pocha','Find Auntie Pocha’s cart'),say('cupo_hola'),{art:'cart'});
  w.use(cart,'Quincena',t('Escucha cuánto pide Quincena','Listen to Quincena’s demands'),t('Escuchar','Listen'),
    {art:'cart',cast:['quincena','pocha','fideo'],lines:say('cupo_cobro')});
  const {step,answer}=w.branch(cart,'Quincena',t('Ya pagó trescientos. ¿Y los otros doscientos?','She paid three hundred. What about the rest?'),[
    {id:'puno',title:t('Defender a Pocha','Stand up for Pocha')},
    {id:'plata',title:t('Pagar la diferencia','Pay the difference'),cost:200},
    {id:'labia',title:t('Fingir que todo se está grabando','Pretend you’re recording everything')},
  ],{cast:['quincena','fideo'],art:'cart'});
  if(!answer)return;
  if(answer==='puno'){
    step.lines=say('cupo_puno','cupo_ladrillo');
    w.use(shore(-4),'Ladrillo',t('Detén a Ladrillo','Subdue Ladrillo'),t('Bloquear','Block'),{
      activity:'fight',cast:['ladrillo'],lines:say('cupo_puno_fin')
    });
  }else{
    const paid=answer==='plata',path=paid?walk.slice(0,6):walk;
    step.lines=say(paid?'cupo_plata':'cupo_labia');
    w.use(path[0],'Fideo',paid?t('Sigue a Fideo hasta su escondite','Follow Fideo to his stash'):
      t('Alcanza a Fideo. Se lleva la lata.','Catch Fideo. He stole the tin.'),paid?t('Buscar','Search'):t('Detener','Stop'),{
      cast:['fideo'],chase:{kind:'runner',path,speed:paid?2.9:4.4,
        messages:[{at:.19,lines:say(paid?'cupo_sigue':'cupo_corre')}]},radius:3.4,lines:say(!paid&&'cupo_fideo')
    });
    w.use(path.at(-1)!,t('Cuaderno','Notebook'),t('Busca la firma en el cuaderno','Find the signature in the notebook'),
      t('Revisar','Inspect'),{art:'ledger',lines:say('cupo_cuaderno')});
  }
  w.meet(cart,['pocha'],t('Vuelve al carrito de Pocha','Return to Pocha’s cart'),say('cupo_notario','cupo_cierre'),{art:'cart'});
  w.finish(answer);
}

function deal(w:Writer) {
  const {say,t,maca}=w,prior=w.prior('deuda_cupo');
  w.time(23,'haze');
  w.meet(office,['notario','nieves'],t('Busca la lámpara en la playa','Find the lamp on the beach'),
    say('trato_hola','trato_sobres','trato_mil','trato_vacio',prior&&'trato_fama_'+prior),{art:'desk'});
  const haggle=w.branch(office,'El Notario',t('El Notario espera. ¿Qué le dices?','The Notary waits. What do you say?'),[
    {id:'quien',title:t('¿Y quién hace el trabajo?','And who does the work?')},
    {id:'dinero',title:t('Mostrarle de dónde salió esa plata','Show where that money came from')}
  ],{cast:['notario','nieves'],art:'desk'});
  if(!haggle.answer)return;
  const first=haggle.answer==='quien',price=900-(prior?150:0)-(first?100:200);
  haggle.step.lines=say(first?'trato_quien':'trato_plata','trato_precio');
  const {answer,step}=w.branch(office,'El Notario',t('¿Qué ponemos en el sobre?','What goes in the envelope?'),[
    {id:'firma',title:t('Poner el nombre de Quincena','Write Quincena’s name'),cost:price},
    {id:'limpio',title:t('Comprar y quemar tu papel','Buy your own paper and burn it'),cost:Math.round(price/20)*10},
    maca?{id:'soplo',title:t('Tello está escuchando','Captain Tello is listening')}:
      {id:'vuelo',title:t('Ofrecer un vuelo al amanecer','Offer a flight at dawn')},
    {id:'nada',title:t('No firmar nada','Sign nothing')}
  ],{cast:['notario','nieves'],art:'desk'});
  if(!answer)return;
  step.lines=answer==='firma'?say('trato_firma','trato_permiso','trato_firmado'):
    say(answer==='limpio'?'trato_compra':'trato_'+answer);
  if(answer==='soplo'||answer==='nada'){
    [30,60,90].forEach((d,i)=>w.add('foot',back(d),'Tello',t('¡Corre! Vuelve al paseo','Run! Back to the shore walk')+' · '+(i+1)+'/3',
      {radius:7,timed:true,limit:15,lines:say(i===0&&'trato_corre',i===2&&'trato_salvo',i===2&&'trato_salvo_'+w.lead)}));
    w.finish('soplo');
  }else{
    const fight=prior==='puno',man=fight?'ladrillo':'fideo';
    w.meet(back(16),[man],t('Vuelve por la playa','Walk back along the beach'),say(fight?'trato_revancha':'trato_aviso'));
    if(fight)w.use(back(16),'Ladrillo',t('Ladrillo quiere la revancha','Ladrillo wants a rematch'),t('Bloquear','Block'),
      {activity:'fight',cast:['ladrillo'],lines:say('trato_revancha_fin')});
    w.finish(answer);
  }
}

function dawn(w:Writer) {
  const {say,t}=w,prior=w.prior('deuda_notario');
  w.time(5.8);
  w.use(beach,t('La orilla','The shore'),t('Busca a Quincena en la playa','Find Quincena on the beach'),t('Observar','Watch'),
    {prop:'beach',lines:say(prior==='firma'&&'fin_mama',prior==='firma'&&'fin_duda')});
  if(prior==='firma'){
    const {step,answer}=w.branch(beach,'Nieves',t('Nieves se acerca. ¿Qué haces?','Nieves is coming. What do you do?'),[
      {id:'firmado',title:t('Dejar que se cumpla el trato','Let the deal stand')},
      {id:'arrepentido',title:t('Romper el trato y salvar a Quincena','Break the deal and save Quincena')}
    ]);
    if(!answer)return;
    if(answer==='arrepentido'){
      step.lines=say('fin_corre');
      w.add('foot',quincena,'Quincena',t('Llega antes que Nieves','Beat Nieves to the shore'),
        {cast:['quincena','nieves'],radius:4,limit:22,timed:true,lines:say('fin_tarde_nieves','fin_tarde')});
      w.meet(quincena,['quincena'],t('Recupera la bolsa','Get the bag back'),say('fin_quincena_llora'),{art:'cash'});
      w.meet(cart,['pocha'],t('Devuelve las monedas a Pocha','Return Pocha’s money'),say('fin_devuelve'),{art:'cart'});
    }else{
      step.lines=say('fin_pasa','fin_alo');
      w.meet(cart,['pocha','fideo'],t('Lleva el recado a Pocha','Take the message to Pocha'),say('fin_recado','fin_dejo'),{art:'cart'});
    }
    w.finish(answer);
  }else if(prior==='soplo'){
    w.use(quincena,'Quincena',t('Enciende el micrófono de Tello','Switch on Tello’s microphone'),t('Grabar','Record'),
      {cast:['quincena'],activity:'record',lines:say('fin_charla')});
    const a=w.branch(quincena,'Quincena',t('Tello graba. Hazlo hablar.','Tello is recording. Get him talking.'),[
      {id:'trabajo',title:t('Quiero trabajar contigo.','I want to work with you.')},
      {id:'jose',title:t('¿Quién es José?','Who is José?')}
    ],{cast:['quincena']});
    if(!a.answer)return;
    a.step.lines=say(a.answer==='trabajo'?'fin_charla_1':'fin_charla_mal');
    const b=w.branch(quincena,'Quincena',t('Está midiendo cuánto vales.','He’s working out what you’re worth.'),[
      {id:'saber',title:t('¿Para qué quieres saber?','What’s it to you?')},
      {id:'puestos',title:t('Más de lo que crees. ¿Y tú, cuántos puestos?','More than you think. How many stalls have you got?')}
    ],{cast:['quincena']});
    if(!b.answer)return;
    b.step.lines=say(b.answer==='puestos'?'fin_charla_2':'fin_charla_mal','fin_charla_ya');
    const trust=Number(a.answer==='trabajo')+Number(b.answer==='puestos');
    const path=[shore(22,9),shore(12,0),shore(0),shore(-14),shore(-28),shore(-42),shore(-56),shore(-70)].slice(0,8-trust);
    w.use(path[0],'Quincena',t('Alcanza a Quincena','Catch Quincena'),t('Detener','Stop'),{
      chase:{kind:'runner',path,speed:4.6-trust*.45},cast:['quincena'],lines:say('fin_tello')
    });
    w.finish('soplo');
  }else{
    const flight=prior==='vuelo';
    w.meet(quincena,flight?['quincena','fideo','nieves']:['quincena','fideo'],t('Habla con Quincena','Talk to Quincena'),
      say('fin_cojudo','fin_fideo_no',flight&&'fin_nieves_mira'));
    w.use(quincena,'Quincena',t('Recupera el dinero de los puestos','Recover the stallholders’ money'),t('Bloquear','Block'),
      {activity:'fight',cast:['quincena'],lines:say('fin_vencido')});
    const {step,answer}=w.branch(quincena,'Quincena',t('Seiscientos cuarenta soles. ¿De quién son?','Six hundred and forty soles. Whose money is it?'),[
      {id:'devuelve',title:t('Devolver la bolsa','Return the bag')},{id:'queda',title:t('Quedarte con S/ 640','Keep S/ 640')}
    ],{art:'cash'});
    if(!answer)return;
    if(answer==='devuelve')w.meet(cart,['pocha'],t('Vuelve con Pocha','Return to Pocha'),say('fin_devuelve'),{art:'cart'});
    else step.lines=say('fin_queda');
    w.finish('limpio',answer==='queda'?640:0);
  }
}
