// Small save schema shared by title, active checkpoint and episode menus.
// Runtime dialogue, scenes and optional cast load only when needed.
export const outcomes={
  maca_ruta:['plate','partners'], maca_turno:['broadcast','original'], maca_azotea:['mother','twelve'],
  teo_termica:['testify','protect'], teo_norte:['warn','speak'], teo_deuda:['confess','surrender'],
  jose_teatro:['reservado','grabado'], jose_contratos:['declara','libro'], jose_amanecer:['ley','aire','plata'],
  deuda_cupo:['puno','plata','labia'], deuda_notario:['firma','limpio','vuelo','soplo'],
  deuda_amanecer:['firmado','arrepentido','limpio','soplo'], blindado:['rescate','devuelto','quedado'],
} as const;
export type EpisodeId=keyof typeof outcomes;
export type Lead='maca'|'teo';
export type Section=Lead|'jose'|'deuda'|'blindado';
export type RecordEntry={current:string;seen:string[];best?:number};
export type Checkpoint={
  id:EpisodeId; lead:Lead; step:number; answers:string[]; seconds:number; points:number
};
export type StoryBook={
  history:Record<string,RecordEntry>;
  origins:Partial<Record<Lead,EpisodeId>>;
  run?:Checkpoint;paused?:boolean;
};
export const episodes=Object.keys(outcomes) as EpisodeId[];
export const section=(id:EpisodeId)=>id.split('_')[0] as Section;
export const role=(id:EpisodeId,selected:Lead='maca'):Lead=>id.startsWith('teo_')?'teo':
  id.startsWith('maca_')||id==='blindado'?'maca':selected;
export const key=(id:EpisodeId,lead:Lead)=>section(id)==='deuda'?id+'_'+lead:id;
export const chapter=(book:StoryBook,id:EpisodeId,lead:Lead)=>book.history[key(id,lead)];
export function discoveries(book:StoryBook,id:EpisodeId){
  // Endings belong to the player. Each lead keeps a separate current deal.
  return outcomes[id].filter(o=>chapter(book,id,'maca')?.seen.includes(o)||chapter(book,id,'teo')?.seen.includes(o));
}
export function unlocked(book:StoryBook,id:EpisodeId,lead:Lead){
  if(id==='deuda_notario')return !!chapter(book,'deuda_cupo',lead);
  if(id==='deuda_amanecer')return !!chapter(book,'deuda_notario',lead);
  return true;
}
export function readStories(raw?:any):StoryBook{
  const book:StoryBook={history:{},origins:{}};
  if(!raw||typeof raw!=='object')return book;
  for(const lead of ['maca','teo'] as const){
    const origin=raw.origins?.[lead];
    if(episodes.includes(origin)&&section(origin)===lead)book.origins[lead]=origin;
    for(const id of episodes){
      const token=key(id,lead),entry=raw.history?.[token];
      const allowed:readonly string[]=outcomes[id];
      if(!entry||!allowed.includes(entry.current))continue;
      const seen=allowed.filter(value=>entry.current===value||Array.isArray(entry.seen)&&entry.seen.includes(value));
      const best=Number.isFinite(entry.best)&&entry.best>0&&entry.best<86400?entry.best:undefined;
      book.history[token]={current:entry.current,seen,best};
    }
  }
  const r=raw.run;
  if(r&&episodes.includes(r.id)&&(r.lead==='maca'||r.lead==='teo')&&role(r.id,r.lead)===r.lead&&unlocked(book,r.id,r.lead)
    &&Number.isInteger(r.step)&&r.step>=0&&r.step<48&&Array.isArray(r.answers)&&r.answers.length<=6
    &&r.answers.every((v:unknown)=>typeof v==='string'&&/^[a-z_]{1,18}$/.test(v))){
    if(raw.paused===true)book.paused=true;
    book.run={id:r.id,lead:r.lead,step:r.step,answers:[...r.answers],
      seconds:Number.isFinite(r.seconds)&&r.seconds>=0&&r.seconds<86400?r.seconds:0,
      points:Number.isInteger(r.points)&&r.points>=0&&r.points<=100?r.points:0};
  }
  return book;
}
