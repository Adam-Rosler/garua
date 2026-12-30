import type {Lead} from '../story/records';

// Indices refer to the shared creator swatches. Zero always means the
// original model texture. No names or other player-entered data are stored.
export const ranges={top:14,bottom:11,shoes:7,hair:8,skin:5} as const;
export type Part=keyof typeof ranges;
export const parts=Object.keys(ranges) as Part[];
export type Look=Record<Part,number>;
export type Wardrobe=Partial<Record<Lead,Look>>;
export const plain=():Look=>({top:0,bottom:0,shoes:0,hair:0,skin:0});
export const changed=(look:Look)=>parts.some(k=>look[k]!==0);
export function readLooks(input:unknown):Wardrobe|undefined{
  if(!input||typeof input!=='object')return;
  const result:Wardrobe={};
  for(const lead of ['maca','teo'] as const){
    const raw=(input as Wardrobe)[lead];
    if(!raw)continue;
    const look=plain();
    for(const k of parts){
      const n=raw[k];
      if(Number.isInteger(n)&&n>0&&n<=ranges[k])look[k]=n;
    }
    if(changed(look))result[lead]=look;
  }
  return result.maca||result.teo?result:undefined;
}
