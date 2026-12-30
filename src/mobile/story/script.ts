import type {Beat,Speech} from '../story';
import type {Weather} from '../profile';
import type {Labels} from './guide';
import {speaker,type Actor} from './cast';
import {chapter,episodes,section,type Checkpoint,type EpisodeId,type StoryBook} from './records';
import rows from './lines.json';
import road from './coast.json';

export type Point=[number,number];
export const coast=road as {follow:Point[];escape:Point[]};
export const shore=(forward:number,right=-2):Point=>[
  -432.2+Math.sin(1.025)*forward-Math.cos(1.025)*right,
  1166.7+Math.cos(1.025)*forward+Math.sin(1.025)*right,
];
export function offset([x,z]:Point,angle:number,f:number,r=0):Point{
  return [x+Math.sin(angle)*f-Math.cos(angle)*r,z+Math.cos(angle)*f+Math.sin(angle)*r];
}
export type Option={id:string;title:string;detail?:string;cost?:number};
export type Evidence={title:string;paper:string;ask:string;choices:string[];answer:number;explain:string};
export type SetPiece='ledger'|'cart'|'desk'|'box'|'blue'|'green'|'orange'|'wing'|'case'|'podium'|'truck'|'van'|'lunch'|'cash'|'radio';
export interface Extra {
  cast?:Actor[];
  art?:SetPiece;
  decision?:{question:string;options:Option[]};
  evidence?:Evidence;
  activity?:'fight'|'flight'|'seam'|'pull'|'rescue'|'record'|'climb'|'downstairs'|'snap';
  chase?:{kind:'runner'|'van'|'truck'|'pickup';path:Point[];speed:number;messages?:{at:number;lines:Speech[]}[]};
  roof?:boolean;
  parkingYaw?:number;
  timed?:boolean;
  limit?:number;
  air?:{launch:Speech[];expired:Speech[]};
  shield?:boolean;
  rendezvous?:Point;
}
export type Step=Beat&Extra;
export type Script={
  steps:Step[];hour:number;weather:Weather;ending?:string;reward:number;cost:number;answers:number;
};
const dialogue=rows as Record<string,string[][]>;
const prefixes={maca:'origen_maca_',teo:'origen_teo_',jose:'jose_',deuda:'deuda_',blindado:'blindado_'};

export class Writer {
  readonly script:Script={steps:[],hour:16,weather:'auto',reward:0,cost:0,answers:0};
  constructor(readonly t:Labels,readonly run:Checkpoint,readonly book:StoryBook){}
  time(hour:number,weather:Weather='auto'){
    this.script.hour=hour;this.script.weather=weather;
  }
  get lead(){return this.run.lead}
  get maca(){return this.lead==='maca'}
  get selected(){return this.book.origins[this.lead]===this.run.id}
  prior(id:EpisodeId){return chapter(this.book,id,this.lead)?.current}
  // Keep cue IDs and row numbers in sync with the original Spanish recordings.
  say=(...cues:(string|false|undefined)[]):Speech[]=>cues.flatMap(cue=>{
    if(!cue)return [];
    const [key,...indices]=cue.split(' ');
    const id=prefixes[section(this.run.id)]+key;
    const block=dialogue[id]??dialogue[id+'_'+this.lead];
    if(!block)throw Error('Unknown story cue '+id);
    const prefix=dialogue[id]?id:id+'_'+this.lead;
    return (indices.length?indices.map(Number):block.map((_,i)=>i)).map(n=>{
      const [who,es,en]=block[n];
      return {speaker:speaker(who),text:this.t(es,en),barrio:prefix+'_'+n};
    });
  });
  add(kind:Beat['kind'],[x,z]:Point,name:string,objective:string,extra:Partial<Step>={}){
    const step:Step={kind,x,z,name,objective,...extra};
    this.script.steps.push(step);
    return step;
  }
  use(point:Point,name:string,objective:string,use:string,extra:Partial<Step>={}){
    return this.add('use',point,name,objective,{use,radius:3.8,...extra});
  }
  meet(point:Point,actors:Actor[],objective:string,lines:Speech[],extra:Partial<Step>={}){
    return this.use(point,speaker(actors[0]),objective,this.t('Hablar','Talk'),{cast:actors,lines,...extra});
  }
  board(at:Point,name:string,lines:Speech[]=[],extra:Partial<Step>={}){
    return this.add('board',at,name,this.t('Sube al auto','Get in the car'),{lines,...extra});
  }
  branch(point:Point,name:string,question:string,options:Option[],extra:Partial<Step>={}){
    const step=this.use(point,name,question,this.t('Decidir','Choose'),{decision:{question,options},...extra});
    const index=this.script.answers++;
    const chosen=this.run.answers[index];
    const opt=options.find(o=>o.id===chosen);
    if(chosen&&!opt)throw Error('Invalid story answer');
    if(opt?.cost)this.script.cost+=opt.cost;
    return {step,answer:opt?.id};
  }
  finish(ending:string,reward=0){
    this.script.ending=ending;
    this.script.reward=reward;
    const part=section(this.run.id);
    if((part==='maca'||part==='teo')&&!this.prior(this.run.id)){
      const more=episodes.filter(id=>section(id)===part&&this.prior(id)).length;
      if(more){
        const step=this.script.steps.at(-1)!;
        step.lines=[...step.lines??[],...this.say(part==='maca'?(more===2?'completo':'puente'):(more===2?'third':'match'))];
      }
    }
  }
}
