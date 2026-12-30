import type { Ring, P2 } from '../mobile/world/geometry';
import type { PropData } from '../mobile/world/props';
export type { P2, Ring };
export type Road = [width:number, oneWay:number, name:string, line:Ring];
export type Lot = [poly:Ring, floors:number, height:number, front:number, street:number, holes?:Ring[]];
export type Anchor = [id:string, x:number, z:number, w:number, d:number, h:number, yaw:number];
export type Surface = [number, Ring, ...Ring[]];
export type Ground = [number, number, Surface[]];
export type Track = { trace:Ring; indices:number[]; roads:number[]; lengths:number[] };
export type Directory = {
  monumentLots?:number[];
  places?:[label:string,kind:string,x:number,z:number,alias?:string[]][];
  signs?:Record<string,[place:number,shop:string]>;
  numbers?:Record<string,[number, string?]>;
};
export type District = Directory & { v:number; id:string; w:number; h:number; roads:Road[]; lots:Lot[]; ground:Ground[]; models:Anchor[];
  routes:Record<string, Track>; props:PropData; pits:[number,number,number][]; database:string };
export type Ride = {
  id:string; area:string; name:string; title:string; en:string; hour:number; vehicle:number; stops:string[];
  color:string; intro:string; introEN:string; tag:string; tagEN:string;
};
// Every public stop has a road-side approach in its district's route graph.
// These are short original missions, not an official model of Lima's buses.
const all: [string,string,string,string,number,number,string[],string,string,string,string,string][] = [
  ['callao','Callao','La fuga del limón','The lime job',16.4,0,['Grau','Sáenz Peña','La Constitución','Real Felipe'],'#ffac66',
   'Saca la caja del astillero y pierde al vigilante antes de llegar al fuerte.','Get the crate out of the shipyard and lose the guard before you reach the fort.','Persecución','Pursuit'],
  ['prado','Javier Prado','Lunes, 6 p. m.','Monday, 6 PM',18,7,['Guardia Civil','Vía Expresa','Javier Prado Este','San Luis'],'#ffc560',
   'Tres paraderos, un solo carril libre. Lleva la combi hasta San Luis sin perder el último turno.','Three stops, one open lane. Get the combi to San Luis for the last shift.','Hora punta','Rush hour'],
  ['centro','Lima Centro','Una llama en la cabeza','A llama on her head',16.6,0,['Grau','Plaza San Martín','La Catedral','Palacio de Gobierno'],'#ff8b67',
   'Recoge a la guía en la plaza. Paren a ver la catedral antes del cambio de guardia.','Meet the guide in the square. Stop at the cathedral before the changing of the guard.','Centro histórico','Historic centre'],
  ['olivos','Los Olivos','En vasito','Two scoops',16.9,9,['Izaguirre','La Esmeralda','Municipalidad','Parque Lima'],'#89e2bf',
   'Entrega los helados en mototaxi. Evita los baches para que lleguen enteros.','Deliver ice cream by mototaxi. Dodge the potholes to keep the order intact.','Lima Norte','North Lima'],
  ['barranco','Barranco','A un paso del abismo','On the edge',16.9,4,['Reducto','Melitón Porras','Armendáriz','UTEC'],'#66d8c9',
   'Lleva una maqueta por la quebrada. En la última curva, busca el edificio escalonado.','Take an architectural model across the ravine. Look for the stepped campus on the final turn.','Arquitectura','Architecture'],
  ['costa','Costa Verde','La una de la mañana','One in the morning',1,3,['Malecón','Circuito de Playas','Armendáriz','Costa Verde'],'#99c1ff',
   'Corre el tramo costero de madrugada. Mantén la línea y bate tu tiempo sin chocar.','Make the coastal run after midnight. Hold your line and beat your time without crashing.','Contrarreloj','Time trial'],
  ['punta','La Punta','La última gota','Running on empty',17.45,3,['Real Felipe','Almirante Grau','La Punta','Bolognesi'],'#8cd8f1',
   'Llega al malecón con la última reserva. Acelera suave y aprovecha la inercia.','Reach the seafront on the last of your fuel. Ease off and coast when you can.','El puerto','Harbour'],
  ['sur','Chorrillos','Pan con pejerrey','For the love of fish',13,0,['San Judas','Defensores del Morro','Plaza Matriz','Mirador'],'#9be0c3',
   'Recoge el desayuno y llega al mirador antes que los pelícanos.','Pick up breakfast and beat the pelicans to the lookout.','Lima Sur','South Lima'],
  ['ate','Ate Vitarte','Ocho horas','Eight hours',17.1,7,['Ceres','Nicolás de Ayllón','Vitarte','Carretera Central'],'#f19694',
   'Recoge a quienes salen del turno de la fábrica. El último paradero tiene una sorpresa.','Pick up the factory shift. The last stop has a surprise.','Lima Este','East Lima'],
  ['chaclacayo','Chaclacayo','Un frasco de garúa','A jar of mist',15.6,1,['Plaza Central','Las Dalias','Nicolás Ayllón','Carretera Central'],'#facc73',
   'Busca el sol al este. Recoge los sombreros y deja atrás la neblina.','Chase the sun out east. Collect the hats and leave the fog behind.','Lima Este','East Lima'],
  ['sjl','San Juan de Lurigancho','Al fondo hay sitio','Move to the back',9.6,7,['13 de Enero','Los Jardines','Próceres','Plaza de Armas'],'#a7d8fe',
   'Termina el turno por Próceres. Frena cerca de cada parada para abrir la puerta.','Finish the shift along Próceres. Brake near each stop to open the door.','Combi','Combi'],
  ['carabayllo','Carabayllo','A caballo','On horseback',14,9,['José Olaya','Municipalidad','Túpac Amaru','Plaza de Armas'],'#b6da8e',
   'Lleva el trámite hasta la plaza en mototaxi. Cuida los papeles al pasar por los baches.','Get the paperwork to the square by mototaxi. Watch the potholes.','Lima Norte','North Lima'],
  ['trujillo','Trujillo','Me pasé una salida','Missed my exit',15.9,0,['Avenida España','Raimondi','Plaza de Armas','Francisco Pizarro'],'#f8cb76',
   'Un desvío de quinientos kilómetros. Busca shámbar al costado de la catedral.','A five-hundred-kilometre detour. Look for shámbar by the cathedral.','La Libertad','La Libertad']
];
export const rides:Ride[]=all.map(([id,name,title,en,hour,vehicle,stops,color,intro,introEN,tag,tagEN])=>({
  id,area:id==='punta'?'callao':id==='costa'?'barranco':id,name,title,en,hour,vehicle,stops,color,intro,introEN,tag,tagEN
}));
export const groundY=1.85;
export const getRide=(id:string)=>rides.find(r=>r.id===id);
export function tripURL(id:string,es:boolean,future=false) {
  const url=new URL(location.href);
  url.search='';url.hash='';
  url.searchParams.set('trip',id);url.searchParams.set('lang',es?'es':'en');
  if(future)url.searchParams.set('year','2077');
  if(new URLSearchParams(location.search).get('mobile')==='1')url.searchParams.set('mobile','1');
  return url.href;
}
export function backURL() {
  const url=new URL(location.href),m=url.searchParams.get('mobile')==='1',lang=url.searchParams.get('lang');
  url.search='';url.hash='';
  if(m)url.searchParams.set('mobile','1');
  if(lang==='es'||lang==='en')url.searchParams.set('lang',lang);
  return url.href;
}
export function clock(sec:number) {
  const cs=Math.max(0,Math.floor(sec*100));
  return [Math.floor(cs/6000),Math.floor(cs/100)%60].map(v=>String(v).padStart(2,'0')).join(':')+'.'+String(cs%100).padStart(2,'0');
}
export function hash(v:number) {
  let x=v|0;
  x=Math.imul(x^(x>>>16),0x7feb352d);
  x=Math.imul(x^(x>>>15),0x846ca68b);
  return (x^(x>>>16))>>>0;
}
export function project(x:number,z:number,a:P2,b:P2) {
  const u=b[0]-a[0],v=b[1]-a[1],den=u*u+v*v;
  const t=Math.min(1,Math.max(0,((x-a[0])*u+(z-a[1])*v)/(den||1)));
  const px=a[0]+u*t,pz=a[1]+v*t;
  return {x:px,z:pz,d:(x-px)**2+(z-pz)**2,t,yaw:Math.atan2(u,v)};
}
