import { rides } from '../trips/data';
import { readBest } from '../trips/share';

export { venue, street, gallery, unit, businessHours } from './site';
export const models=[
  {variant:0, name:'Puquio', type:['Taxi','Cab'], routes:['centro','callao'], color:0xffbc0e, ink:'#ffd050'},
  {variant:7, name:'Rutero', type:['Combi','Minibus'], routes:['prado','sjl','ate'],color:0xe5ecec, ink:'#f87344'},
  {variant:9, name:'Torito', type:['Mototaxi','Mototaxi'],routes:['olivos','carabayllo'],color:0xcc422a, ink:'#f57255'},
  {variant:3,name:'Relámpago',type:['Deportivo','Coupé'],routes:['costa','punta'],color:0xc41c36, ink:'#ff766f'},
  {variant:4,name:'Runa',type:['Camioneta','Pickup'],routes:['barranco'],color:0x57bcd1, ink:'#79d4e5'},
  {variant:1,name:'Wawa',type:['Compacto','Hatchback'],routes:['chaclacayo'],color:0x27a88e,ink:'#88e5bf'},
  {variant:6,name:'Clásico',type:['Sedán','Sedan'],routes:['trujillo','sur'],color:0xe9cf9e,ink:'#f7d5a5'}
];
export function stamps(index:number){
  return models[index].routes.map(id=>{
    const day=readBest(id,false),night=readBest(id,true);
    return {name:rides.find(r=>r.id===id)!.name,time:Math.min(day?.time??Infinity,night?.time??Infinity)};
  });
}
