import {cleanProfile,ownLabel,type Own,type Profile as IdentityProfile} from '../player/identity';
import {OWN_ORIGINS,leadOf} from '../player/own';
import {draft} from '../player/creator';
import {readLooks,type Wardrobe} from './wardrobe/choices';
import {lookFromColors} from './wardrobe/palette';
import {readShows,type ShowRecords} from './concert/records';
import {readStories,type StoryBook} from './story/records';
import {emptyBook,readBook,type StreetBook} from './barrio/book';
import {readVicioRecords,type VicioRecords} from './vicio/records';
import {TRAFFIC_PRESETS,trafficLabel,trafficPreset,type TrafficPreset} from '../ai/traffic/preset';

export {TRAFFIC_PRESETS as trafficModes,trafficLabel,trafficPreset,type TrafficPreset};

export const weatherModes = ['auto','clear','haze','drizzle'] as const;
export type Weather = typeof weatherModes[number];
export function weatherLabel(mode:Weather,es:boolean) {
  const labels=es?['Automático','Despejado','Bruma','Garúa']:['Automatic','Clear','Haze','Drizzle'];
  return labels[weatherModes.indexOf(mode)] ?? labels[0];
}

export type Skill = 'none'|'focus'|'agile';
export type Profile = {
  runHint?:boolean;
  /** Follows the story: the next chapter is offered. Otherwise they stroll. */
  plan?:'story';
  /** First lessons already done: 1 walk, 2 look, 4 the yellow button. */
  learned?:number;
  /** Places a stroll has been to (src/game/ahora/ideas.ts). */
  paseo?:string[];
  potholes?:boolean;
  stories?:StoryBook;
  shows?:ShowRecords;
  looks?:Wardrobe;
  /** Shared character-creator record (exact same Identity Profile format as desktop). */
  me?:IdentityProfile;
  /** The shared character (src/player/creator.ts) as this phone last saw it. Another one there now was made or changed on the computer since. */
  seen?:string;
  /** Street food, courier orders and what the neighbourhood remembers. */
  street:StreetBook;
  /** Best results in the 4 Lima street minigames (Sapo, Karaoke, Fulbito, Frontón). */
  vicio?:VicioRecords;
  sound:boolean; justice:boolean; x:number; z:number; yaw:number; hour:number; money:number;
  vehicle?:number; level?:number; batterySaver?:boolean;
  lead?:'maca'|'teo';
  weather?:Weather;
  traffic?:TrafficPreset;
  language?:'en'|'es'; resumed:boolean; shifts:number; combiShifts:number; chapter:number; active:number; stage:number; stamps:number; best:number; quality:0|1|2;
};
const key = 'garua.mobile.save.v1';
// A room invitation runs a separate, in-memory free roam. Keep this out of
// JSON so a stored value cannot prevent a normal game's saves.
const guests = new WeakSet<Profile>();
// Start between the bench and the twin trunks, with a clear walk to the
// passenger side of the yellow cab just beyond the zebra crossing.
export const startPoint = {x:-166.2,z:-43.4,yaw:1.9};
export const cabPoint = {x:-161.96,z:-43.46,yaw:-.616};
export const limits = {west:-3598,east:3638,north:-2598,south:2678};
export const within = (x:number,z:number) => x>=limits.west && x<=limits.east && z>=limits.north && z<=limits.south;

export const hasIdentity = (me?:IdentityProfile|null):me is IdentityProfile => Boolean(me && (me.own || me.maca || me.teo));
export const activeOwn = (p:Pick<Profile,'me'>):Own|null => p.me?.on && p.me.own ? p.me.own : null;
export const activeLead = (p:Pick<Profile,'lead'|'me'>):'maca'|'teo' => {
  const own=activeOwn(p);
  return own ? leadOf(own.body) : p.lead==='teo' ? 'teo' : 'maca';
};
export const activeSkill = (p:Pick<Profile,'me'>):Skill => {
  const own=activeOwn(p);
  return own ? OWN_ORIGINS[own.origin].skill : 'none';
};
export const activeName = (p:Pick<Profile,'lead'|'me'>):string => {
  const own=activeOwn(p);
  return own ? ownLabel(own) : activeLead(p)==='teo' ? 'Teo' : 'Maca';
};

const mark = (own?:Own) => own ? JSON.stringify(own) : '';
/** After the creator, and only then: the character becomes the one the computer offers too. What the computer keeps about Maca and Teo stays. */
export function shareOwn(p:Profile) {
  if(guests.has(p) || !p.me?.own)return;
  draft.write(cleanProfile({...draft.read(),own:p.me.own,on:p.me.on,lead:activeLead(p)}));
  p.seen=mark(p.me.own);
}

export function readProfile(invite=false):Profile {
  const device=typeof navigator==='undefined'?undefined:navigator as Navigator & {deviceMemory?:number;connection?:{saveData?:boolean}};
  const savePower=device?.connection?.saveData || (device?.deviceMemory??8)<=2;
  const p:Profile={...startPoint,street:emptyBook(),lead:'maca',weather:'auto',traffic:'normal',potholes:false,justice:false,sound:true,hour:9.5,money:90,resumed:false,shifts:0,combiShifts:0,chapter:0,active:-1,stage:0,stamps:0,best:0,quality:savePower?0:1,batterySaver:false};
  if(invite)guests.add(p);
  let v:Record<string,any>={};
  try {
    const parsed=JSON.parse(localStorage.getItem(key) || '{}');
    if(parsed && typeof parsed==='object' && !Array.isArray(parsed)) v=parsed;
  } catch { /* Private browsing, storage denied or corrupted JSON: start from defaults. */ }
  if(v.lead==='teo')p.lead='teo';
  if(weatherModes.includes(v.weather))p.weather=v.weather;
  if(v.traffic!==undefined)p.traffic=trafficPreset(v.traffic);
  if (v.language==='es' || v.language==='en') p.language=v.language;
  if (typeof v.justice==='boolean') p.justice=v.justice;
  if (typeof v.sound==='boolean') p.sound=v.sound;
  if ([0,1,2].includes(v.quality)) {
    p.quality=v.quality;
    // Before Performance was added, a saved 0 always meant Battery saver.
    p.batterySaver=v.quality===0 && v.batterySaver!==false;
  }
  if(v.looks)p.looks=readLooks(v.looks);
  // One character for computer and phone, and the last change counts. A device that never had a phone game takes over
  // everything the computer knows. In a game that exists Maca and Teo keep their place: the character is there to choose.
  const old=Object.keys(v).length>0, shared=draft.read(), now=mark(shared.own);
  let me=cleanProfile(old?v.me:shared);
  if(old && now && now!==v.seen) me=cleanProfile({...me,own:shared.own,on:me.on});
  p.seen=now||undefined;
  if(hasIdentity(me)) {
    p.me=me;
    if(me.on && me.own) p.lead=leadOf(me.own.body);
    else if(!old && me.lead) p.lead=me.lead;
    if(!old) {
      const maca=lookFromColors(me.maca), teo=lookFromColors(me.teo);
      if(maca || teo) p.looks={...(maca?{maca}:{}),...(teo?{teo}:{})};
    }
  }
  if(typeof v.potholes==='boolean')p.potholes=v.potholes;
  if(invite)return p;
  if(v.runHint===true)p.runHint=true;
  if(v.plan==='story'||v.plan===undefined&&Number(v.chapter)>0)p.plan='story';
  // Whoever has played before these lessons came can walk already.
  p.learned=Number.isInteger(v.learned)?v.learned&7:v.resumed?7:0;
  if(Array.isArray(v.paseo))p.paseo=v.paseo.filter((id:unknown)=>typeof id==='string').slice(0,40);
  if(v.shows)p.shows=readShows(v.shows);
  if(v.street)p.street=readBook(v.street);
  if(v.vicio)p.vicio=readVicioRecords(v.vicio);
  if(v.stories)p.stories=readStories(v.stories);
  if (v.resumed && [v.x,v.z,v.yaw,v.hour].every(Number.isFinite) && within(v.x,v.z) && v.hour>=0 && v.hour<24) {
    Object.assign(p,{x:v.x,z:v.z,yaw:v.yaw,hour:v.hour,resumed:true});
    if(Number.isInteger(v.vehicle)&&v.vehicle>=0&&v.vehicle<64)p.vehicle=v.vehicle;
    if(Number.isFinite(v.level)&&v.level>=0&&v.level<200)p.level=v.level;
  }
  for(const k of ['money','shifts','combiShifts','chapter','active','stage','stamps','best'] as const)
    if (Number.isSafeInteger(v[k]) && v[k]>=0 && v[k]<1e9) p[k]=v[k];
  return p;
}
export function storeProfile(p:Profile) {
  if(guests.has(p))return true;
  if(p.me) {
    const cleaned=cleanProfile(p.me);
    p.me=hasIdentity(cleaned)?cleaned:undefined;
    if(p.me?.on && p.me.own) p.lead=leadOf(p.me.own.body);
  }
  try {
    const data=JSON.stringify(p);
    localStorage.setItem(key,data);
    return localStorage.getItem(key)===data;
  } catch { return false; }
}
