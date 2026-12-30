import {real} from './real';
import {PER} from './clock';
import map from './real-map.json';

// Shared with the radio programme. Deck resolves mobile/… with assetURL.
// There is no DJ voice on this tape. The studio master starts on beat one.
export const track=real?{file:map.file,bars:map.bars,duration:map.duration}:
  {file:'mobile/audio/radio/song_causa_rock.mp3',bars:48,duration:105};
export type Section='intro'|'riff'|'verse'|'chorus'|'breakdown'|'solo'|'break'|'final'|'ring';
const spans=map.sections as [number,Section][];
const spanAt=(bar:number)=>Math.max(0,spans.findLastIndex(s=>s[0]<=bar+1e-6));
export function section(bar:number):Section {
  if(real)return spans[spanAt(bar)][1];
  return bar<4?'intro':bar<8?'riff':bar<16?'verse':bar<24?'chorus':
    bar<28?'breakdown':bar<36?'solo':bar<40?'break':bar<47?'final':'ring';
}
/** Beats between which the singer hands an instrumental to the crowd. */
export function handover(beat:number):[number,number]{
  if(!real)return [128,144];
  const i=spanAt(beat/PER);
  return [spans[i][0]*PER,(spans[i+1]?.[0]??track.bars)*PER];
}
/** Whether somebody sings at this second of the recording. */
export function sung(time:number):boolean{
  if(real)return map.voice.some(([a,b])=>time>=a-.25&&time<=b+.15);
  const part=section(time/(4*60/112.5));
  return part==='chorus'||part==='final'||part==='verse'||part==='ring';
}
/** The bar of the last cue, which gets the most confetti. */
export const finale=real?map.cues[map.cues.length-1]?.bar??-1:47;
