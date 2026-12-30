import {assetURL} from '../../core/gbin';

// Load the optional barrio index on first use. Give a failed connection
// one minute to recover before a later line can try again.
// An unavailable recording leaves the bilingual on-screen conversation intact.
let index:Promise<Map<string,string>>|undefined,retry=Infinity;
async function fetchIndex(){
  const response=await fetch(assetURL('audio/barrio/voice.json'));
  if(!response.ok)throw Error('Missing story voices');
  const json=await response.json();
  const folder=String(json.base??'barrio/').replace(/^\/?(audio\/)?/,'');
  const prefix=folder.endsWith('/')?folder:folder+'/';
  const ext=String(json.ext??'.ogg');
  const paths=new Map<string,string>();
  if(!/^barrio\/(?:[\w-]+\/)*$/.test(prefix)||!/^\.(ogg|mp3|m4a|opus|wav)$/.test(ext))return paths;
  for(const row of json.lines??[]){
    if(typeof row?.id!=='string'||!/^(?:origen_(?:teo|maca)|jose|deuda|blindado|sabor|theft|esquina|bocina|perdido)_[a-z_0-9]+$/.test(row.id))continue;
    // Older phone browsers can play the MP3 mix without an Ogg decoder.
    // Only opt in when the complete phone bank is published.
    paths.set(row.id,json.mobile==='mp3'?'mobile/audio/barrio/'+row.id+'.mp3':'audio/'+prefix+row.id+ext);
  }
  return paths;
}
export function voices(){
  if(performance.now()>=retry){index=undefined;retry=Infinity;}
  return index??=fetchIndex().catch(()=>{
    retry=performance.now()+60000;
    return new Map<string,string>();
  });
}
