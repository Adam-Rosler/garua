// What the street remembers between two visits. Kept apart from the code that
// plays it, because the save file is read before anything else is loaded.
import {MAX_ENERGY} from '../../game/live/sabor/food';
export type StreetBook={
  /** food in the backpack */ bag:Record<string,number>;
  /** purchases per stall */ loyal:Record<string,number>;
  /** courier orders so far */ orders:number;
  /** an order that is paid and not here yet */ order?:{items:Record<string,number>;paid:number};
  /** taken from the player's pocket by a thief who still runs */ held:number;
  perdido:{home:number;met:number;wait:number};
  helped:number;medal:number;flowers:number;
  /** best medal and best margin against Luna */ boxing:number;lead:number;
  /** anticucho grill evenings won (0..3) and best medal (0..3) */ grill:number;grillMedal:number;
  /** seconds with energy left from the last meal */ energy:number;
  /** the player's own cart or stand, as it came out of the save: bizOf() in negocio.ts reads it when the street is loaded */ biz?:unknown;
  /** carts whose smell has been noticed */ smelt:Record<string,number>;
  /** the cart somebody is on the way to */ want?:string;
};
export const emptyBook=():StreetBook=>({bag:{},loyal:{},orders:0,held:0,perdido:{home:0,met:0,wait:0},helped:0,medal:0,flowers:0,boxing:0,lead:0,grill:0,grillMedal:0,energy:0,smelt:{}});
const count=(v:unknown,max=9999)=>Number.isSafeInteger(v)&&(v as number)>0?Math.min(v as number,max):0;
const table=(v:unknown,max:number)=>{
  const out:Record<string,number>={};
  if(v&&typeof v==='object')for(const [k,n] of Object.entries(v).slice(0,48))if(/^[a-z_]{2,20}$/.test(k)&&count(n,max))out[k]=count(n,max);
  return out;
};
export function readBook(v:any):StreetBook {
  const b=emptyBook();
  if(!v||typeof v!=='object')return b;
  b.bag=table(v.bag,20);b.loyal=table(v.loyal,99);
  b.orders=count(v.orders);b.held=count(v.held,80);
  b.helped=count(v.helped);b.medal=count(v.medal,3);b.flowers=count(v.flowers);
  b.boxing=count(v.boxing,3);b.lead=count(v.lead,5);
  if(v.perdido)b.perdido={home:count(v.perdido.home),met:count(v.perdido.met),wait:Number.isFinite(v.perdido.wait)?Math.min(7200,Math.max(0,v.perdido.wait)):0};
  b.grill=count(v.grill,3);b.grillMedal=count(v.grillMedal,3);
  b.energy=Number.isFinite(v.energy)?Math.min(MAX_ENERGY,Math.max(0,v.energy)):0;b.smelt=table(v.smelt,1);if(v.biz&&typeof v.biz==='object')b.biz=v.biz;
  if(typeof v.want==='string'&&/^[a-z_]{2,20}$/.test(v.want))b.want=v.want;
  const items=table(v.order?.items,6),paid=count(v.order?.paid,2000);
  if(paid&&Object.keys(items).length)b.order={items,paid};
  return b;
}
