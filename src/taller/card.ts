// Data only. Community scripts and arbitrary URLs are never evaluated.
import type { L } from '../game/types';
import places from '../game/story/places.json';

export type Choice = {text:L; place:string; goal:L; ending:L};
export type Card = {id:string; title:L; description:L; start:string; question:L; options:Choice[]};
export type Locale = keyof L;
export const limits = {id:36, title:58, description:240, question:164, text:68, goal:118, ending:195};
export const identifier = /^[a-z][a-z0-9_]{0,35}$/;
export const plain = (s:string) => !/[<>\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(s);
export const point = (id:string):number[] => places[id].p;
export function known(id:unknown):id is string {
  if(typeof id!=='string'||!Object.hasOwn(places,id))return false;
  const p=point(id);
  return Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
}
export function readCards(rows:unknown, editor=false):Card[] {
  if(!Array.isArray(rows))throw Error('Expected a list of stories');
  if(editor&&rows.length!==1)throw Error('Only one draft can be edited at a time');
  const ids=new Set<string>();
  return rows.map((row,i)=>{
    function fail(s:string):never {throw Error(`postcards.json, story ${i+1} · ${s}`);}
    const pick=(id:unknown)=>known(id)?id:fail('Use a place with a position in places.json');
    const phrase=(obj:unknown,k:keyof Omit<typeof limits,'id'>):L=>{
      const text=(lang:Locale)=>{
        const s=(obj as Partial<L>)?.[lang];
        if(typeof s!=='string'||!plain(s)||!s.trim()||s.length>limits[k])fail(`Invalid ${lang} text for ${k}`);
        return s.trim().replace(/\s+/g,' ');
      };
      return {es:text('es'),en:text('en')};
    };
    if(!row||typeof row.id!=='string'||!identifier.test(row.id)||ids.has(row.id))fail('Use a unique, lowercase id');
    ids.add(row.id);
    if(!Array.isArray(row.options)||row.options.length<2||row.options.length>4)fail('Write 2–4 options');
    const options=Array.from(row.options,(o:Partial<Choice>)=>{
      const place=pick(o?.place);
      return {text:phrase(o.text,'text'),place,goal:phrase(o.goal,'goal'),ending:phrase(o.ending,'ending')};
    });
    // Only the fields in this schema cross into the game, even for a hand-edited import.
    return {id:row.id,title:phrase(row.title,'title'),description:phrase(row.description,'description'),
      start:pick(row.start),question:phrase(row.question,'question'),options};
  });
}
export function parseDraft(raw:string):Card {
  if(raw.length>32768)throw Error('Draft too large');
  return readCards(JSON.parse(raw),true)[0];
}
export const trialKey='garua.postal.trial.1';
export function trialFromTab():Card|undefined {
  try {
    if(typeof window==='undefined'||new URLSearchParams(window.location.search).get('postal')!=='test')return;
    const raw=window.sessionStorage.getItem(trialKey);
    if(raw)return {...parseDraft(raw),id:'taller'};
  } catch { /* A missing or invalid tab draft cannot turn an ordinary visit into a rehearsal. */ }
}
export const trial=trialFromTab();

