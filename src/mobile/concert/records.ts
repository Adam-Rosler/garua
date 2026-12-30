import type { Labels } from '../story/guide';

export type Instrument = 'lights'|'palmas'|'cajon';
export type ShowRecords = Partial<Record<Instrument,{best:number;sets:number}>>;
export function readShows(raw:unknown):ShowRecords{
  const scores:ShowRecords={};
  if(!raw||typeof raw!=='object')return scores;
  for(const id of ['lights','palmas','cajon'] as const){
    const entry=(raw as ShowRecords)[id];
    if(!entry)continue;
    const {best,sets}=entry;
    if(Number.isInteger(best)&&best>=0&&best<=100&&Number.isSafeInteger(sets)&&sets>0&&sets<=999999)
      scores[id]={best,sets};
  }
  return scores;
}
export const medal = (id:Instrument,v:number)=>v>=(id==='lights'?90:88)?3:v>=68?2:v>=(id==='lights'?42:43)?1:0;
export const rank = (n:number,t:Labels)=>[t('Sin medalla','No medal'),t('Bronce','Bronze'),t('Plata','Silver'),t('Oro','Gold')][n];

// As on the street, the first medal for the act earns one reputation point.
// Both parts in the peña count toward the same point. No cash for replays.
export function reputation(scores:ShowRecords){
  const won=(id:Instrument)=>medal(id,scores[id]?.best??0)>0;
  return Number(won('lights'))+Number(won('palmas')||won('cajon'));
}
export function record(scores:ShowRecords,id:Instrument,percent:number){
  const old=scores[id],before=reputation(scores);
  scores[id]={best:Math.max(old?.best??0,percent),sets:Math.min(999999,(old?.sets??0)+1)};
  return {medal:medal(id,percent),best:percent>(old?.best??0),rep:reputation(scores)-before};
}
