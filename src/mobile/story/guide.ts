import {ORIGINS,type OriginId} from '../../player/identity';
import type {EpisodeId,Section} from './records';

export type Text=[string,string];
export type Labels=(es:string,en:string)=>string;
export const sections:Section[]=['maca','teo','jose','deuda','blindado'];
export function cover(id:Section,t:Labels) {
  switch(id){
    case 'maca':return {name:'Maca',summary:t('Una hoja arrancada, una cinta y las llaves de mamá.','A missing page, a tape and Mom’s keys.'),color:'#913644'};
    case 'teo':return {name:'Teo',summary:t('Tres pistas sobre el hombre que compra firmas.','Three clues to the man who buys signatures.'),color:'#176c6d'};
    case 'jose':return {name:'José',summary:t('Un teatro vacío. Una fortuna. Su marido sabe por qué.','An empty theatre, a fortune. His husband knows why.'),color:'#702947'};
    case 'deuda':return {name:t('La deuda','The debt'),summary:t('Tía Pocha ha pagado por última vez.','Auntie Pocha has paid for the last time.'),color:'#98582c'};
    case 'blindado':return {name:t('Blindado','Armoured truck'),summary:t('Un camión, un rehén y tres finales.','A truck, a hostage and three endings.'),color:'#33577b'};
  }
}
const originals:Record<Exclude<EpisodeId,OriginId>,[Text,Text]>={
  jose_teatro:[['La función fantasma','The phantom show'],['Sigue la pista de Tello hasta la función que nunca se estrenó.','Follow Tello’s tip to the show that never opened.']],
  jose_contratos:[['La curva','The bend'],['Los contratos van rumbo al sur. Darío te espera con el carro.','The contracts are headed south. Darío has a car waiting.']],
  jose_amanecer:[['Primera fila','Front row'],['Las cuatro y cuarenta. José está en la costa. El precio lo pones tú.','Four forty. José is on the coast. Name your price.']],
  deuda_cupo:[['La quincena','Fortnight'],['Tía Pocha vende anticuchos en el paseo de la playa. Alguien vende la tranquilidad de Tía Pocha.','Auntie Pocha sells skewers on the shore walk. Somebody else sells her peace and quiet.']],
  deuda_notario:[['Se hace trámite','Paperwork'],['En la playa hay un escritorio, una lámpara y un sobre con tu nombre.','On the beach there is a desk, a lamp and an envelope with your name on it.']],
  deuda_amanecer:[['Fin de mes','End of the month'],['Quincena cobra al amanecer. Lo que firmaste, o no firmaste, llega a la misma hora.','Quincena collects at dawn. Whatever you signed, or didn’t, arrives at the same time.']],
  blindado:[['Tumi Cuatro','Tumi Four'],['Diez y media, garúa y un blindado con mala compañía. Sigue el camión por la Costa Verde.','Half past ten, drizzle and an armoured truck in bad company. Follow it along the Costa Verde.']],
};
export function entry(id:EpisodeId,t:Labels){
  const origin=ORIGINS[id as OriginId];
  const story=originals[id as keyof typeof originals];
  return origin?{title:t(origin.title.es,origin.title.en),brief:t(origin.hook.es,origin.hook.en),intro:t(origin.text.es,origin.text.en)}:
    {title:t(...story[0]),brief:t(...story[1]),intro:''};
}
const endings:Record<string,Text>={
  plate:['Una foto de la placa','The license plate'],partners:['Dos testimonios','Joint statement'],
  broadcast:['Micrófono abierto','On the air'],original:['La cinta original','The original tape'],
  mother:['La firma de mamá','Mother’s signature'],twelve:['Doce llamadas','Twelve phone calls'],
  testify:['Declaración firmada','Signed statement'],protect:['Pilotos protegidos','Pilots protected'],
  warn:['Aviso al norte','Warning sent north'],speak:['Milo declaró','Milo gave evidence'],
  confess:['Confesión grabada','Recorded confession'],surrender:['Dos velas, dos dueños','Two wings, two owners'],
  reservado:['Testigo protegido','Protected witness'],grabado:['Darío da la cara','Darío on the record'],
  declara:['Sergio declara','Sergio testifies'],libro:['El libro de cuentas','The ledger'],
  ley:['La última llamada','The last call'],aire:['Primera fila','Front row'],plata:['Los lunes se cobra','Collection day'],
  puno:['A puño limpio','With your fists'],labia:['Con pura labia','All talk'],
  firma:['Firmaste','You signed'],limpio:['Papel quemado','Paper burnt'],vuelo:['Un vuelo pendiente','One flight owed'],
  soplo:['Tello escuchó','Tello heard it'],firmado:['Lo dejaste pasar','You let it happen'],
  arrepentido:['Te arrepentiste','You changed your mind'],
  rescate:['Carrera completa','Fare complete'],devuelto:['Cuentas claras','Clean accounts'],quedado:['El vuelto','Keep the change'],
};
export function result(id:EpisodeId,value:string,t:Labels){
  if(id==='deuda_cupo'&&value==='plata')return t('Pagaste tú','You paid');
  if(id==='deuda_amanecer'&&value==='limpio')return t('Cuentas claras','Accounts settled');
  if(id==='deuda_amanecer'&&value==='soplo')return t('Tello lo tiene','Tello has him');
  return t(...endings[value]);
}
