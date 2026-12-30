import data from './texts.json';
import spots from './spots.json';

export type Pair=readonly string[];
export const texts=data as unknown as {
  food:Record<string,{name:Pair;desc:Pair;price:number;hp:number;/** seconds */ energy:number;drink?:boolean}>;
  courier:{hello:Pair[];thanks:Pair[];notip:Pair;vendor:Record<string,string>;guest:Record<string,string>};
  theft:Record<string,Pair>;
  corner:{prompts:Record<'tipClown'|'buyFlowers'|'petDog'|'feedDog'|'giveChange'|'greetNight',Pair>;clown:Pair[];clownBroke:Pair;flowers:Pair[];flowersBroke:Pair;petted:Pair[];fed:Pair[];change:Pair[];changeBroke:Pair;night:Pair[];
    voices:{clown:{m:string;f:string};flower:{m:string;f:string};change:{m:string;f:string};night:string[]}};
  rage:any;
  combi:{calls:Pair[];stops:Pair[]};
  voices:Record<string,string>;
};
export {spots};

/** The recording of a line, found by who says what in Spanish. Both editions
 * read the same words, so a rewritten line falls silent instead of lying. */
export function voice(who:string,es:string):string|undefined {
  let h=0x811c9dc5;
  const key=who+'|'+es;
  for(let i=0;i<key.length;i++)h=Math.imul(h^key.charCodeAt(i),0x01000193);
  return texts.voices[(h>>>0).toString(36)];
}
export function schoolNear(x:number,z:number,r=130) {
  const s=spots.schools;
  for(let i=0;i<s.length;i+=2)if(Math.hypot(s[i]-x,s[i+1]-z)<r)return true;
  return false;
}
