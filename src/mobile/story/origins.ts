import {coast,offset,type Point,type Writer} from './script';

export function origins(w:Writer){
  const {t,say}=w;
  switch(w.run.id){
    case 'maca_ruta':{
      const road=coast.follow,apron:Point=[-1073.2,454],finish:Point=[-748.5,936.8];
      w.time(16.6,'clear');
      w.meet(apron,['maca_pepa'],t('Reúnete con Pepa','Meet Pepa'),say('ruta',w.selected&&'elegida'),{art:'ledger'});
      w.use(apron,'Pepa',t('Revisa el cuaderno del rally','Inspect the rally notebook'),t('Leer','Read'),{
        cast:['maca_pepa'],art:'ledger',lines:say('tramo'),
        evidence:{title:t('Antes de la largada','Before the start'),paper:t('25   ·   Derecha larga\n—   ·   Hoja arrancada\n27   ·   Recta','25   ·   Long right\n—   ·   Torn page\n27   ·   Straight'),
          ask:t('¿Qué página guardó Pepa?','Which page did Pepa keep?'),choices:['25','26','27'],answer:1,
          explain:t('Hay un salto entre las dos notas.','There’s a gap between the two notes.')}
      });
      w.board(road[30],t('Salida','Start'));
      [road[39],road[49],road[63],coast.escape[8]].forEach((point,i)=>{
        w.add(i===3?'stop':'drive',point,'Costa Verde',
          t('Sigue las notas de Pepa','Follow Pepa’s notes')+' · '+(i+1)+'/4',
          {radius:i===3?17:22,timed:true,lines:say(['vuelta','contracurva','recta',''][i])});
      });
      w.meet(finish,['maca_pepa'],t('Averigua por qué arrancó la hoja','Find out why she tore the page'),say('freno'),{art:'ledger',radius:6});
      const {answer,step}=w.branch(finish,'Pepa',t('¿Cómo entregas la hoja?','How do you turn in the page?'),[
        {id:'plate',title:t('Proteger la identidad de Pepa','Protect Pepa’s identity')},
        {id:'partners',title:t('Declarar juntas','Testify together')}
      ],{cast:['maca_pepa'],radius:6});
      if(answer){step.lines=say(answer==='plate'?'placa':'juntas');w.finish(answer);}
      break;
    }
    case 'maca_turno':{
      const market:Point=[324.7,-364.08],sea:Point=[-797.68,598.26];
      w.time(4+40/60,'drizzle');
      w.meet(market,['maca_vincho'],t('Busca a Vincho en el mercado','Find Vincho at the market'),say('turno',w.selected&&'vieja'));
      w.use(market,'Vincho',t('Pregúntale por la llave','Ask about the key'),t('Preguntar','Ask'),{cast:['maca_vincho'],lines:say('puerta')});
      // Start in the direction of this carriageway, clear of the median.
      const lane=-2.953;
      w.board(offset(market,lane,4.2),'Vincho',[],{parkingYaw:lane});
      w.add('drive',[68.95,3.22],'Radio Neblina',t('Lleva a Vincho hacia el mar','Drive Vincho toward the sea')+' · 1/3',{radius:18,lines:say('radio')});
      w.add('drive',[-160.07,-47.96],'Parque Kennedy',t('Escucha la radio al pasar por Kennedy','Listen to the radio at Kennedy')+' · 2/3',{radius:18,lines:say('aire')});
      w.add('stop',sea,'Parque del Amor',t('Estaciona frente al parque','Park by the park')+' · 3/3',{radius:15});
      w.use(sea,'Vincho',t('Prueba la llave en la guantera','Try the key in the glove box'),t('Abrir','Open'),{
        activity:'pull',art:'radio',cast:['maca_vincho'],radius:7,lines:say('cinta')});
      const {answer,step}=w.branch(sea,'Vincho',t('¿Quién escucha la cinta?','Who hears the tape?'),[
        {id:'broadcast',title:t('Todos los taxistas','Every driver')},
        {id:'original',title:t('Solo Tello','Just Tello')}
      ],{cast:['maca_vincho'],radius:7,art:'radio'});
      if(answer){step.lines=say(answer==='broadcast'?'emite':'guarda');w.finish(answer);}
      break;
    }
    case 'maca_azotea':{
      const door:Point=[-150.4,-104.1],roof:Point=[-186.8,-49.7],box:Point=[-186.8,-64.2];
      w.time(18.63,'haze');
      w.meet(door,['maca_ceci'],t('Busca a mamá cerca de Kennedy','Meet Mom near Kennedy'),say('azotea',w.selected&&'eco'));
      w.use(door,speakerMom(t),t('Sube con mamá al último piso','Go upstairs with Mom'),t('Subir','Go up'),{activity:'climb',cast:['maca_ceci']});
      w.meet(roof,['maca_ceci'],t('Mira la ciudad con mamá','Look over the city with Mom'),say('piso','cuarto'),{roof:true});
      w.use(box,t('La caja','The box'),t('Cruza la terraza y usa la llave azul','Cross the terrace and use the blue key'),t('Abrir','Open'),{
        roof:true,art:'box',activity:'pull',lines:say('caja')});
      w.meet(roof,['maca_ceci'],t('Llévale la planilla a mamá','Bring Mom the payroll'),say('nombres'),{roof:true,art:'ledger'});
      const {answer,step}=w.branch(roof,speakerMom(t),t('¿Con quién cuentas?','Whose signatures do you use?'),[
        {id:'mother',title:t('Solo la firma de mamá','Just Mom’s')},
        {id:'twelve',title:t('Pedir permiso a las demás','Ask the other women')}
      ],{cast:['maca_ceci'],roof:true});
      if(answer){
        step.lines=say(answer==='mother'?'borra':'llama');
        w.use(roof,t('Escalera','Stairs'),t('Baja con la planilla','Take the payroll downstairs'),t('Bajar','Go down'),{roof:true,activity:'downstairs',rendezvous:door});
        w.finish(answer);
      }
      break;
    }
    case 'teo_termica':{
      const ada:Point=[-912.3,490.2],ramp:Point=[-939.3,508.5],beacon:Point=[-1215,240];
      w.time(7.5,'clear');
      w.meet(ada,['teo_ada'],t('Pídele la bitácora a Ada','Ask Ada for the logbook'),say(w.selected&&'first','log','test'),{art:'ledger'});
      w.use(ramp,'Parapuerto',t('Ve a la rampa y despega','Go to the ramp and launch'),t('Despegar','Launch'),
        {prop:'launch',activity:'flight',rendezvous:beacon,air:{launch:say('up'),expired:say('expired')}});
      w.use(beacon,'Faro La Marina',t('Fotografía las franjas y la hora','Photograph the stripes and the time'),t('Foto','Photo'),
        {activity:'snap',lines:say('framed'),radius:6});
      w.meet(beacon,['teo_ada'],t('Compara el tiempo con la bitácora','Compare the time with the logbook'),say('copied'),{art:'ledger',radius:6});
      const {answer,step}=w.branch(beacon,'Ada',t('¿Qué va con la foto?','What goes with the photo?'),[
        {id:'testify',title:t('Firmar una denuncia','Sign a statement')},
        {id:'protect',title:t('Proteger a los demás pilotos','Protect the other pilots')}
      ],{cast:['teo_ada'],radius:6});
      if(answer){step.lines=say(answer);w.finish(answer);}
      break;
    }
    case 'teo_norte':{
      const p:Point=[-1215,239],y=-.62;
      const sun=offset(p,y,6,6),path=[sun,offset(p,y,13,6),offset(p,y,18,2),offset(p,y,25,-2)];
      w.time(15.1);
      w.meet(p,['teo_fina'],t('Habla con Fina junto al faro','Speak to Fina by the lighthouse'),say(w.selected&&'north','palm','claim'));
      w.use(offset(p,y,4,-5),t('Mochila azul','Blue bag'),t('Revisa la etiqueta azul','Read the blue tag'),t('Revisar','Check'),{art:'blue',lines:say('wave')});
      w.use(offset(p,y,10,.5),t('Mochila verde','Green bag'),t('Busca el bordado del norte','Look for the northern embroidery'),t('Revisar','Check'),{art:'green',lines:say('bird')});
      w.use(sun,t('Mochila naranja','Orange bag'),t('Busca la señal de mamá','Find Mom’s mark'),t('Revisar','Check'),{
        art:'orange',lines:say('sun','snatch'),
        evidence:{title:t('Etiquetas del bus','Bus tags'),paper:t('Tu mamá bordaba un sol con un rayo más largo.','Mom stitched a sun with one ray longer than the rest.'),
          ask:t('¿Qué mochila te pertenece?','Which bag is yours?'),choices:[t('Ola','Wave'),t('Gaviota','Gull'),t('Sol','Sun')],answer:2,
          explain:t('La etiqueta naranja guarda el recuerdo de tu familia.','The orange tag holds a family memory.')}
      });
      w.use(sun,'Milo',t('Alcanza a Milo y recupera el talón','Catch Milo and recover the stub'),t('Pedir talón','Get stub'),
        {cast:['teo_milo'],chase:{kind:'runner',path,speed:3.25},radius:3.2,lines:say('caught')});
      const {answer,step}=w.branch(path.at(-1)!,'Milo',t('¿Y a los que siguen llegando?','What about the next arrivals?'),[
        {id:'warn',title:t('Avisar a los del norte','Warn the people up north')},
        {id:'speak',title:t('Acompañar a Milo a declarar','Go with Milo to give evidence')}
      ],{cast:['teo_milo']});
      if(answer){step.lines=say(answer);w.finish(answer);}
      break;
    }
    case 'teo_deuda':{
      const beach:Point=[-814,884],bag:Point=[-803,903];
      w.time(11.4);
      w.meet(beach,['teo_lia','teo_bolo'],t('Habla con Lía y Bolo en la playa','Meet Lía and Bolo on the beach'),say(w.selected&&'tab','twice'));
      w.use(bag,'Lía',t('Busca la funda roja junto a la vela','Find the red bag by the wing'),t('Revisar','Check'),
        {cast:['teo_lia','teo_bolo'],prop:'beach',art:'wing',lines:say('open')});
      w.use(bag,t('La costura','The seam'),t('Abre la costura sin rasgar el sobre','Unpick the seam without tearing the envelope'),
        t('Descoser','Unpick'),{prop:'beach',art:'wing',cast:['teo_lia','teo_bolo'],activity:'seam',lines:say('inside')});
      const {answer,step}=w.branch(bag,'Lía',t('¿Cómo lo vas a arreglar?','How will you make it right?'),[
        {id:'confess',title:t('Grabar la verdad y trabajar por la seña','Record the truth and work off the deposit')},
        {id:'surrender',title:t('Declarar por escrito y ceder la vela de repuesto','Give a statement and the spare wing')}
      ],{cast:['teo_lia','teo_bolo'],art:'ledger',prop:'beach'});
      if(answer){step.lines=say(answer);w.finish(answer);}
      break;
    }
  }
}
const speakerMom=(t:Writer['t'])=>t('Mamá','Mom');
