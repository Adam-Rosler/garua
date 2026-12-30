// Safari-compatible small files from the game's original soundtrack & effects.
import {mkdirSync, existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const root=resolve(process.argv[2]||'public');
assert(existsSync(join(root,'data/city/city-0.gbin')), 'Use the public game');
const out=resolve('public/mobile/audio');
mkdirSync(out,{recursive:true});
function encode(name,sources,args=[],music=false) {
  const flags=sources.flatMap(s=>['-i',join(root,'audio',s+'.ogg')]);
  execFileSync('ffmpeg',['-v','error','-y',...flags,...args,'-map_metadata','-1','-ac',music?'2':'1','-ar',music?'44100':'32000',
    '-codec:a','libmp3lame','-b:a',music?'112k':'56k',join(out,name+'.mp3')]);
}
for(const effect of ['cardoor_close_2','door_open_2','crash_medium_1','horn_taxi_1','eng_i4_low_on','tyre_skid_asphalt','land_concrete_1','foot_concrete_1','foot_concrete_3','punch_whoosh_1','punch_2','ui_checkpoint','ui_cash_in_1','ui_objective','siren_police']) encode(effect,['sfx/'+effect]);
for(const amb of ['city_day','ocean_mid']) encode(amb,['amb/amb_'+amb],['-t','16','-af','afade=t=in:d=0.4,afade=t=out:st=15.5:d=0.5']);
for(const name of ['calm','night','race']) encode(name,['bed','pulse','drums','lead'].map(stem=>'music/cue_'+name+'_'+stem),['-filter_complex','amix=inputs=4:normalize=0,alimiter=limit=0.92:level=0'],true);
