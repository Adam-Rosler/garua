import {real} from './real';
import map from './real-map.json';

/** Beats to a bar. */
export const PER=real?map.per:4;
/** Nominal beat and bar, for the soundcheck loop, the idle groove and the
 * length of moves. The song itself is read through the map below. */
export const BEAT=real?map.loop.period/(2*map.per):60/112.5, BAR=PER*BEAT;

// Second of every beat of a recording played without a click. Beat 0 is
// the first downbeat. Between beats, and past both ends, time is linear.
const marks:readonly number[]=real?map.beats:[];
const last=marks.length-1;
export function beatAt(time:number){
  if(!real)return time/BEAT;
  let lo=0,hi=last-1;
  while(lo<hi){
    const mid=(lo+hi+1)>>>1;
    if(marks[mid]<=time)lo=mid;else hi=mid-1;
  }
  return lo+(time-marks[lo])/(marks[lo+1]-marks[lo]);
}
export function beatTime(beat:number){
  if(!real)return beat*BEAT;
  const i=Math.min(last-1,Math.max(0,Math.floor(beat)));
  return marks[i]+(beat-i)*(marks[i+1]-marks[i]);
}
export const barAt=(time:number)=>real?beatAt(time)/PER:time/BAR;
export const barTime=(bar:number)=>real?beatTime(bar*PER):bar*BAR;
/** Beats on the running clock of the set: the song, or the loop before it. */
export const beats=(time:number,live:boolean)=>live?beatAt(time):time/BEAT;
