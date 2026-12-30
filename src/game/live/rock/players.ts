import type { L } from '../../types';
import { T } from '../../util';
import type { Part } from './show';
import { barAt, barTime } from './clock';
import { guest, real } from './real';
import map from './real-map.json';

export type Member=Part|'voice'|'second';
type Player={

  model:string; palette:{upper:string;lower:string;scale:number;hair?:number[];skin?:number[];build?:number};
  /** shown once in the show, when the light finds them */ name?:string; role:L;
};
// The game's own band. First names only, all invented.
const doble:Partial<Record<Member,Player>>={
  guitar:{model:'f_adult_13',palette:{upper:'cream',lower:'black_denim',scale:.984},name:'Jimena',role:T('guitarra','guitar')},
  bass:{model:'m_adult_12',palette:{upper:'black',lower:'indigo_denim',scale:1.039},name:'Nando',role:T('bajo','bass')},
  drums:{model:'f_adult_04',palette:{upper:'coral',lower:'black',scale:.989},name:'Dalia',role:T('batería','drums')},
  keys:{model:'m_adult_05',palette:{upper:'teal',lower:'black_denim',scale:.977},name:'Beto',role:T('teclado','keys')},
  voice:{model:'f_adult_07',palette:{upper:'mustard',lower:'black_denim',scale:.975},name:'Sol',role:T('voz','vocals')},
};
export const players=doble;

/** Each of the band has the light once, for two bars or 4.3 s, with name and part. */
export const roll:readonly [number,Member][]=!guest?[]:real?map.roll as [number,Member][]:
  [[2,'guitar'],[6,'second'],[8,'keys'],[14,'voice'],[24,'bass'],[36,'drums']];
const HOLD=2;
export function presented(time:number):Member|undefined{
  if(real)return roll.find(([at])=>time>=barTime(at)&&time<barTime(at)+4.3)?.[1];
  const bar=barAt(time)+1e-6;
  return roll.find(([at])=>bar>=at&&bar<at+HOLD)?.[1];
}
/** Name and part. Somebody without a confirmed name is only their part. */
export const caption=(m:Member):{name:L;role?:L}=>{
  const {name,role}=players[m]!;
  return name?{name:T(name,name),role}:{name:role};
};
