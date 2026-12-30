import {coast,offset,type Writer} from './script';

export function blindado(w:Writer){
  const {say,t}=w,{follow,escape}=coast,crash=escape[0],stop=offset(crash,.68,-3,3.4);
  const finish=(ending:string,pay:number)=>{
    const repeat=w.book.history.blindado?.seen.includes(ending);
    w.finish(ending,repeat?Math.round(pay/30)*10:pay);
  };
  w.time(22.5,'drizzle');
  w.board(follow[0],'Viejito',say('radio','behind'));
  w.add('drive',follow[1],'Tumi Cuatro',t('Acompaña al blindado. Mantente cerca','Escort the armoured truck. Stay close'),{
    chase:{kind:'truck',path:follow,speed:12,messages:[
      {at:.1,lines:say('plates')},{at:.23,lines:say('box','paint')},{at:.43,lines:say('tello')},
      {at:.68,lines:say('weak')},{at:.8,lines:say('units')},{at:.94,lines:say('tyre','boxes')}
    ]},timed:true,shield:true,
  });
  w.add('stop',crash,'Tumi Cuatro',t('Frena cerca del blindado','Stop near the truck'),{
    radius:17,art:'truck',lines:say('smoke','torn')
  });
  const {step,answer}=w.branch(stop,'Don Wilmer',t('El chofer está atrapado. Las cajas se van.','The driver is trapped. The boxes are getting away.'),[
    {id:'rescate',title:t('Sacar al chofer','Pull the driver out')},
    {id:'fuga',title:t('Avisar a Cusi y seguir las cajas','Call Cusi and chase the boxes')}
  ],{art:'truck',radius:7});
  if(!answer)return;
  if(answer==='rescate'){
    step.lines=say('pull');
    w.use(stop,'Don Wilmer',t('Fuerza la puerta del blindado','Pry open the truck door'),t('Jalar','Pull'),{
      activity:'rescue',art:'truck',lines:say('out'),radius:5
    });
    const safe=offset(stop,.68,10,7);
    const lunch=w.branch(stop,'Don Wilmer',t('¿Y el táper de Wilmer?','What about Wilmer’s lunch box?'),[
      {id:'dinner',title:t('Volver por el táper','Go back for the lunch box')},
      {id:'leave',title:t('Salir de aquí','Get out of here')}
    ],{cast:['wilmer'],art:'truck',radius:5});
    if(!lunch.answer)return;
    const dinner=lunch.answer==='dinner';
    lunch.step.lines=say(dinner?'go':'leave');
    if(dinner)w.use(offset(crash,.68,3,2),t('Táper','Lunch box'),t('Busca el táper en la cabina','Look inside the cab for the lunch box'),
      t('Recoger','Collect'),{art:'lunch',lines:say('hurry'),limit:14,timed:true});
    w.add('foot',safe,'Don Wilmer',t('Pon a Wilmer a salvo','Get Wilmer to safety'),{radius:4.5,cast:['wilmer'],lines:say(dinner?'dinner':'sorry')});
    w.meet(safe,['wilmer','tello'],t('Averigua quién firmó la guía','Find out who signed the waybill'),
      say(dinner?'note':'memory','jose'),{art:dinner?'lunch':'ledger',radius:5});
    finish('rescate',dinner?750:600);
  }else{
    step.lines=say('cusi');
    w.board(crash,'Viejito');
    w.add('drive',escape[1],t('Camioneta','Pickup'),t('Persigue la camioneta de las cajas','Chase the pickup with the boxes'),{
      chase:{kind:'pickup',path:escape,speed:16,messages:[
        {at:.12,lines:say('taxi')},{at:.61,lines:say('drop')}
      ]},timed:true,
    });
    const end=escape.at(-1)!,shoulder=offset(end,.7,-3,5);
    w.add('stop',end,t('Camioneta','Pickup'),t('Frena junto a la camioneta','Stop beside the pickup'),{radius:18,art:'van',lines:say('end')});
    w.use(shoulder,t('Tres cajas','Three boxes'),t('Baja y revisa las cajas','Get out and inspect the boxes'),
      t('Abrir','Open'),{cast:['boss'],art:'cash',activity:'pull',radius:6,lines:say('coins','book')});
    const boxes=w.branch(shoulder,'Tello',t('¿Cuántas cajas llegaron?','How many boxes made it?'),[
      {id:'devuelto',title:t('Entregar las tres','Turn in all three')},
      {id:'quedado',title:t('Quedarte con una','Keep one')}
    ],{cast:['tello'],art:'cash',radius:6});
    if(!boxes.answer)return;
    const kept=boxes.answer==='quedado';
    boxes.step.lines=say(kept?'kept':'returned','power');
    finish(boxes.answer,kept?1500:450);
  }
}
