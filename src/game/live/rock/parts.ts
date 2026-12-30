import { lerp, smooth } from '../../../core/math';
import { chart } from './chart';
import type { Drum } from './instruments';
import type { Part } from './show';
import { real } from './real';
import map from './real-map.json';

type Note={at:number};
type Pick=Note & {fret:number;art:string;stroke:number};
type Strike=Note & {target:Drum;ghost:boolean};
type Keys=Note & {low:number;high:number};
const targets:Record<string,Drum>={C:'crash',R:'ride',H:'hat',S:'snare',T:'tom',M:'middle',F:'floor'};

// The organ holds the harmony while the two guitars trade phrases. The
// numbers are the outer notes under Beto's hands, in MIDI pitches.
function organ(){
  const notes:Keys[]=[];
  const add=(bar:number,i:number,low:number,high:number)=>notes.push({at:(bar-1)*16+i,low,high});
  const chord=(bars:number[],low:number,high:number)=>bars.forEach(b=>add(b,0,low,high));
  chord([5,6,7,8,33,34,47],52,64);
  chord([9,10,13,14,29,30],52,62);
  chord([15,19,24,35,43,45],48,64);
  chord([16,20,36,44,46],50,66);
  chord([17,21,31,41],50,62);
  chord([18,22,42],48,60);
  chord([23,32],49,61);
  chord([25,37,38,39,40],52,67);
  for(const b of [6,8,47]){
    add(b,3,52,61);add(b,6,50,59);
    if(b===6)add(b,10,50,57);else add(b,8,52,67);
  }
  for(const b of [10,14])add(b,4,52,61);
  add(24,8,50,66);
  for(const b of [37,38]){
    add(b,3,52,67);add(b,6,50,b===37?62:66);add(b,7,52,64);
  }
  add(39,3,50,62);add(39,6,52,64);add(39,9,54,66);
  // Right-hand answers, including the palm slide into the last chorus.
  const run=(b:number,i:number,high:number[],low=52)=>high.forEach((m,k)=>{if(m)add(b,i+k,low,m);});
  run(10,8,[67,69,71,0,74,0,71,67]);
  run(11,0,[71,0,0,69,67,0,0,0,74,76,77,74,71,0,74],59);
  run(12,0,[76,0,0,76,73,0,67,69,73,0,76,0,79,0,76],61);
  run(14,8,[76,0,79,0,81,0,79,76]);
  run(25,8,[71,74,76,0,0,79,76,74]);
  run(26,0,[76,0,74,71,74,71,69,67,69,71,0,0,71,71,74],60);
  run(27,0,[76,0,0,79,0,0,81,0,79,81,79,76,74,76,74,71],59);
  run(28,0,[69,71,74,71,74,76,74,76,79,76,79,81,83],60);
  [59,60,62,64,65,67,69,71,72,74,76,77,79].forEach((m,i)=>add(40,12+i*4/13,52,m));
  add(48,0,52,76);
  return notes.sort((a,b)=>a.at-b.at);
}
function transcribe(){
  const guitar:Pick[]=[],bass:Pick[]=[],left:Strike[]=[],right:Strike[]=[],kick:Note[]=[];
  const strings=(s:string,bar:number,line:Pick[])=>{
    s.split(' ').forEach((code,i)=>{
      if(code==='.')return;
      const fret=parseInt(code,10),art=code.slice(String(fret).length);
      line.push({at:bar*16+i,fret,art,stroke:line.length%2?-1:1});
    });
  };
  const sticks=(s:string,bar:number,line:Strike[])=>{
    for(let i=0;i<16;i++){
      if(s[i]==='.')continue;
      // In bar 38 Dalia plays six triplets across the two beats.
      const k=bar===37&&i>=8?8+Math.round((i-8)*.75)*4/3:i;
      line.push({at:bar*16+k,target:targets[s[i].toUpperCase()],ghost:s[i]===s[i].toLowerCase()});
    }
  };
  chart.forEach(([g,b,l,r,k],bar)=>{
    strings(g,bar,guitar);strings(b,bar,bass);
    sticks(l,bar,left);sticks(r,bar,right);
    for(let i=0;i<16;i++)if(k[i]==='K')kick.push({at:bar*16+i});
  });
  return {guitar,bass,left,right,kick,keys:organ()};
}

type Song=ReturnType<typeof transcribe>;
/** The hands of a real recording: attacks measured in its mix, on the same
 * axis of sixteenths. They are not a transcription. */
const heard=():Song=>{
  const {guitar,bass,left,right,kick,keys}=map.parts as unknown as Record<string,(number|string)[][]>;
  const frets=(line:(number|string)[][]):Pick[]=>line.map(([at,fret],i)=>({at:+at,fret:+fret,art:'',stroke:i%2?-1:1}));
  const sticks=(line:(number|string)[][]):Strike[]=>line.map(([at,on,ghost])=>({at:+at,target:targets[on],ghost:!!ghost}));
  return {guitar:frets(guitar),bass:frets(bass),left:sticks(left),right:sticks(right),
    kick:kick.map(([at])=>({at:+at})),keys:keys.map(([at,low,high])=>({at:+at,low:+low,high:+high}))};
};
let song:Song|undefined;
export const parts=()=>song??=real?heard():transcribe();
/** In a real recording a player rests where nothing is heard for a bar. */
export function sounding(k:Part,step:number){
  const s=parts(),near=(line:Note[])=>{const {age,left}=passage(line,step);return Math.min(age,left)<18;};
  return k==='drums'?near(s.kick)||near(s.left)||near(s.right):near(s[k]);
}
// Use the absolute transport position. This survives pause, slow frames
// and seeking across an entire fill in one update.
export function passage<T extends Note>(line:T[],step:number){
  let lo=0,hi=line.length;
  while(lo<hi){
    const mid=(lo+hi)>>>1;
    if(line[mid].at<=step+1e-6)lo=mid+1;else hi=mid;
  }
  const now=line[Math.max(0,lo-1)],next=line[lo]??now;
  return {now,next,age:lo?Math.max(0,step-now.at):Infinity,left:line[lo]?Math.max(0,next.at-step):Infinity};
}
export function pickAt(step:number,bass:boolean){
  const song=parts(),{now,next,age,left}=passage(bass?song.bass:song.guitar,step);
  // The hand stays in first position on an open string. Arrive at the
  // fret slightly before the pick, then bend or add vibrato on the hold.
  const pos=(q:Pick)=>q.fret||1.65;
  const fret=lerp(pos(now),pos(next),1-smooth(.035,.895,left));
  const vib=now.art==='v'?Math.sin(age*5.55)*.22*smooth(0,.59,age):0;
  const bend=now.art==='b'?smooth(.06,.94,age)*smooth(0,.43,left):0;
  const stroke=(q:Pick,u:number)=>{
    if(Math.abs(u)>=.91)return 0;
    return q.stroke*Math.sin(u*Math.PI/.91)*(q.art==='h'?.16:1);
  };
  const attack=lerp(stroke(now,age),stroke(next,-left),smooth(-.32,.32,age-left));
  return {fret:fret+vib*smooth(0,.64,left),bend,strum:attack*(bass?.023:.061)};
}

// The model has 36 whites and 25 blacks, C2 through C7, facing the room.
export function keyboardAt(step:number,side:number) {
  const {now,next,age,left}=passage(parts().keys,step);
  const x=(q:Keys)=>{
    const n=(side>0?q.low:q.high)-36;
    const k=Math.floor(n/12)*7+[0,.5,1,1.5,2,3,3.5,4,4.5,5,5.5,6][n%12];
    return (17.5-k)*.028;
  };
  const travel=1-smooth(.01,Math.min(.92,next.at-now.at||1),left);
  const hold=smooth(0,.32,left)*(1-smooth(1.4,5.8,age));
  return {x:lerp(x(now),x(next),travel),hold};
}
