import {coast,offset,shore,type Point,type Writer} from './script';

export function jose(w:Writer) {
  const {say,t,maca}=w;
  switch(w.run.id){
    case 'jose_teatro':{
      w.time(19.25,'haze');
      // Keep the whole open-air stage on grass, clear of the promenade railing.
      const start:Point=[-935,481.4],hide:Point=[-930,482.6],show:Point=[-925,486.05];
      w.meet(start,['tello'],t('Averigua qué descubrió Tello','Find out what Tello found'),
        say('rumor',maca?'maca_rumor':'teo_rumor',!!w.prior('deuda_amanecer')&&'deuda',!!w.prior('blindado')&&'blindado'));
      w.use(hide,'Sergio',t('Acércate para escuchar al cobrador','Get close enough to hear the collector'),t('Escuchar','Listen'),{
        cast:['jose_sergio','jose'],lines:say('cobrador','firma'),radius:3,art:'podium'
      });
      w.use(show,'José · Darío',t('Mira quién acompaña a José','See who is with José'),t('Observar','Watch'),
        {cast:['jose','dario'],lines:say('entrada','boda'),art:'podium'});
      w.use(show,t('Programa','Programme'),t('Lee el programa de la función','Read the theatre programme'),t('Leer','Read'),{
        cast:['dario'],art:'podium',evidence:{
          title:t('Liquidación de taquilla','Box-office report'),
          paper:t('FUNCIÓN   /   20:00\nEntradas vendidas   0\nPagos al elenco   ✓\nFirmas recibidas   ✓',
            'CURTAIN   /   8 PM\nTickets sold   0\nCast payments   ✓\nSignatures received   ✓'),
          ask:t('¿Qué denuncia Darío?','What did Darío expose?'),
          choices:[t('Faltan entradas','Missing tickets'),t('No hubo función','The show never happened'),t('Se cambió la fecha','A change of date')],
          answer:1,explain:t('Su equipo firmó aunque nadie salió al escenario.','His crew signed, but nobody took the stage.')
        },lines:say('revelar',maca?'respondem':'respondet','revelados')
      });
      w.use(show,'Darío',t('Enciende la grabadora','Turn on the recorder'),t('Grabar','Record'),{cast:['dario'],activity:'record',art:'radio'});
      const {step,answer}=w.branch(show,'Darío',t('¿Qué le pides a Darío?','What do you ask Darío to do?'),[
        {id:'reservado',title:t('Declarar en privado','Speak off the record')},
        {id:'grabado',title:t('Dar su nombre a la radio','Give his name on air')}
      ],{cast:['dario'],art:'radio'});
      if(answer){step.lines=say(answer==='grabado'?'declara':'resguardo');w.finish(answer);}
      break;
    }
    case 'jose_contratos':{
      w.time(19.16,'drizzle');
      const road=coast.follow,start=offset(road[0],1,0,3.5),stop=offset(road.at(-2)!,.66,2,5);
      w.meet(start,['dario'],t('Encuentra a Darío en la Costa Verde','Meet Darío on the Costa Verde'),say('persecucion'));
      w.board(road[0],'Darío',say(maca?'maca_carro':'teo_carro'));
      w.add('drive',road[1],t('Los contratos','The contracts'),t('Sigue la camioneta sin chocarla','Follow the van without hitting it'),{
        chase:{kind:'van',speed:14,path:road.slice(0,-1),messages:[
          {at:.21,lines:say('cerca')},{at:.54,lines:say('voces',maca?'voces_m':'voces_t','voces_fin')}
        ]},lines:say('control'),timed:true,
      });
      w.add('stop',road.at(-2)!,'Sergio',t('Frena detrás de la camioneta','Brake behind the van'),{art:'van',radius:17});
      w.meet(stop,['jose_sergio','dario'],t('Baja y confronta a Sergio','Get out and confront Sergio'),say('sergio'),{art:'van',radius:5});
      const {step,answer}=w.branch(stop,'Sergio',t('¿Qué hacemos con Sergio?','What do we do with Sergio?'),[
        {id:'declara',title:t('Que cante todo','Get him to talk')},{id:'libro',title:t('Exigir el maletín','Demand the case')}
      ],{cast:['tello','jose_sergio'],art:'van',radius:5});
      if(!answer)break;
      step.lines=say(answer==='declara'?'trato':'golpe');
      if(answer==='libro')w.use(stop,'Sergio',t('Detén a Sergio','Subdue Sergio'),t('Bloquear','Block'),{activity:'fight',cast:['jose_sergio'],art:'van'});
      w.use(offset(stop,.66,-3.8),'Darío',t('Recoge el maletín de la camioneta','Retrieve the case from the van'),t('Recoger','Collect'),
        {cast:['dario'],art:'case',lines:say('past')});
      w.finish(answer);
      break;
    }
    case 'jose_amanecer':{
      w.time(4+40/60,'clear');
      const mic=shore(63),p=shore(59),end=shore(-19);
      const path=[shore(48),shore(35),shore(22),shore(9),shore(-5),end];
      w.meet(mic,['dario'],t('Encuentra a Darío junto al mar','Find Darío by the sea'),say('enlace'),{art:'radio'});
      w.use(mic,'Darío',t('Conecta la grabadora de Darío','Connect Darío’s recorder'),t('Conectar','Connect'),{activity:'record',art:'radio',cast:['dario']});
      w.meet(p,['jose','dario'],t('Haz que José hable','Get José talking'),say('plata','dueno'),{art:'ledger'});
      w.use(p,'José',t('Muéstrale las pruebas','Present the evidence'),t('Mostrar','Show'),{
        cast:['jose','dario'],art:'ledger',
        lines:say(maca?'reclamo_m':'reclamo_t',maca&&!!w.prior('maca_ruta')&&'pruebas_m',
          !maca&&!!w.prior('teo_termica')&&'pruebas_t',w.prior('jose_teatro')==='grabado'?'pruebas_d':'pruebas_p',
          'contrato',maca?'sale_m':'sale_t','ataque')
      });
      w.add('foot',shore(50),'José',t('Esquiva la emboscada y busca a José','Get past the ambush and look for José'),{lines:say('alarma'),radius:4});
      w.use(path[0],'José',t('Alcanza a José en el malecón','Catch José on the promenade'),t('Detener','Stop'),
        {chase:{kind:'runner',path,speed:3.8},cast:['jose'],radius:3.1,lines:say('final')});
      const paid=w.book.history.jose_amanecer?.seen.includes('plata');
      const {step,answer}=w.branch(end,'José',t('¿Qué haces con el libro?','What do you do with the ledger?'),[
        {id:'ley',title:t('Dárselo a Tello','Hand it to Tello')},
        {id:'aire',title:t('Mandar las copias a la radio','Send copies to the radio')},
        {id:'plata',title:t('Cobrar los diez mil','Take the ten thousand'),
          detail:paid?t('Ya cobraste este soborno.','You already collected this bribe.'):t('S/ 10 000 · Una sola vez','S/ 10,000 · Paid once')}
      ],{cast:['jose','dario','tello'],art:'ledger'});
      if(!answer)break;
      if(answer==='plata')step.lines=say('plata_sucia','venganza');
      else step.lines=say(answer,'legado',maca?'legadom':'legadot','cierre');
      w.finish(answer,answer==='plata'&&!paid?10000:0);
      break;
    }
  }
}
