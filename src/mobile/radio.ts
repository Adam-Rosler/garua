import { assetURL } from '../core/gbin';

/** Causa FM for the light client. It plays the same programme file as the
 * desktop station (public/mobile/audio/radio/causa.json, made by
 * tools/audio/causa): short breaks by Lima hosts between radio edits of the
 * game's own songs. One song is decoded at a time. */
export type RadioMode = 'off'|'car'|'always';
export type RadioLine = {who:string; es:string; en:string; seconds:number};
export type RadioNow = {station:string; freq:string; kind:string; title:{es:string;en:string}; artist:string; at:number; seconds:number};
type Item = {id:string; type:string; file:string; dur:number; next?:string[];
  when?:{hours?:[number,number]; weather?:string}; lines:{t:number;d:number;name:string;es:string;en:string}[]};
type Song = {id:string; title:string; artist:string; file:string; dur:number; intro:number};
type Programme = {station:{name:string;freq:number}; items:Item[]; songs:Song[]};
type Piece = {item?:Item; song?:Song};
type Part = {source:AudioBufferSourceNode; gain:GainNode};
type Playing = {piece:Piece; start:number; end:number; talkAt:number; parts:Part[]; told:number};

const FILE = 'mobile/audio/radio/causa.json';
const CLOCK = ['id','song','street','dj','market','song','sport','dj','id','street','song','call','dj','spot','song'];
const KIND:Record<string,{es:string;en:string}> = {id:{es:'En vivo',en:'On air'},street:{es:'La calle',en:'Street talk'},
  sport:{es:'La pichanga',en:'Sunday football'},market:{es:'Desde el mercado',en:'From the market'},
  call:{es:'Llamada al aire',en:'Caller on air'},spot:{es:'Avisos',en:'Commercials'}};

export class CausaRadio {
  /** 'car' plays in vehicles only, 'always' also on foot. */
  mode:RadioMode = 'car';
  /** Relative to the default level, 0 to 1.5. */
  volume = 1;
  /** Game clock, 0 to 24. Without it day and night decide what fits. */
  hour?:number;
  /** 'garua' lets the drizzle break play. */
  weather?:string;
  /** Called when a host starts a sentence that can be heard. Optional subtitles. */
  onLine?:(line:RadioLine)=>void;
  private programme?:Programme;
  private loading?:Promise<void>;
  private playing?:Playing;
  private ready?:{piece:Piece; talk?:AudioBuffer; music?:AudioBuffer};
  private preparing?:AbortController;
  private wheel = 0;
  private past:string[] = [];
  private retry = 0;
  private delay = 2;
  private wanted = false;
  private since = 0;
  private quietUntil = 0;
  private bus?:GainNode;
  private level = -1;
  private left?:{piece:Piece; offset:number; at:number};
  private night = false;

  /** What the station plays now, for a title on screen. Undefined when silent. */
  get now():RadioNow|undefined {
    const p=this.playing, s=this.programme?.station;
    if(!p||!s||!this.bus) return;
    const {item,song}=p.piece;
    return {station:s.name,freq:s.freq.toFixed(1),kind:song?'song':item!.type,
      title:song?{es:song.title,en:song.title}:KIND[item!.type]??KIND.id,
      artist:song?.artist??item?.lines[0]?.name??'',at:Math.max(0,this.bus.context.currentTime-p.start),seconds:p.end-p.start};
  }
  /** Skip what is on. */
  next() { this.halt(.15); this.left=undefined; }
  /** Connection is back. */
  online() { this.retry=0; this.delay=2; }

  /** Returns true while the station has the floor, so no score should play.
   * `speech` = a story line is being spoken. */
  update(ctx:AudioContext,out:AudioNode,driving:boolean,night:boolean,speech:boolean) {
    const now=ctx.currentTime, on=this.mode==='always'||this.mode==='car'&&driving;
    this.night=night;
    if(speech) this.quietUntil=now+5;
    if(!on) {
      if(this.wanted) { this.keep(now); this.halt(.35); this.wanted=false; }
      return false;
    }
    if(!this.wanted) { this.wanted=true; this.since=now; }
    if(this.bus?.context!==ctx) { this.bus=ctx.createGain(); this.bus.gain.value=0; this.bus.connect(out); this.level=-1; }
    // Dialogue always wins: a song steps back, another voice nearly vanishes.
    const p=this.playing, talking=!!p&&!!p.piece.item&&now>=p.talkAt-.1&&now<p.talkAt+p.piece.item.dur;
    const level=.72*Math.max(0,Math.min(1.5,this.volume))*(speech?talking?.1:.3:1);
    if(Math.abs(level-this.level)>.002) { this.bus.gain.setTargetAtTime(level,now,speech?.08:.35); this.level=level; }
    if(p) {
      this.say(p,now,speech);
      if(now>=p.end) { this.release(p); this.playing=undefined; }
    }
    if(!this.ready&&!this.preparing&&now>=this.retry&&(!p||p.end-now<9)) void this.prepare(ctx);
    if(!this.playing&&this.ready) {
      const r=this.ready;
      // Do not talk over the story. A song may start under it.
      if(!speech&&now>=this.quietUntil||!r.piece.item) this.begin(ctx,r);
      else if(!this.preparing) this.ready=undefined;
    }
    return !!this.playing||!!this.ready||now-this.since<4&&now>=this.retry;
  }
  dispose() { this.halt(0); this.ready=undefined; this.programme=undefined; this.wanted=false; }

  private halt(fade:number) {
    this.preparing?.abort(); this.preparing=undefined;
    const p=this.playing; this.playing=undefined;
    if(!p) return;
    const now=p.parts[0]?.gain.context.currentTime??0;
    for(const {source,gain} of p.parts) {
      gain.gain.cancelScheduledValues(now); gain.gain.setTargetAtTime(0,now,Math.max(.01,fade/3));
      try {source.stop(now+fade+.05);} catch { /* Already over. */ }
    }
  }
  /** The programme runs on while nobody listens; a short stop finds the same song again. */
  private keep(now:number) {
    const p=this.playing;
    this.left=p?.piece.song?{piece:{song:p.piece.song},offset:now-p.start,at:now}:undefined;
  }
  private release(p:Playing) { for(const {source} of p.parts) try {source.stop();} catch { /* Already over. */ } }
  private say(p:Playing,now:number,speech:boolean) {
    const lines=p.piece.item?.lines;
    if(!lines||p.told>=lines.length) return;
    const l=lines[p.told];
    if(now<p.talkAt+l.t) return;
    p.told++;
    if(!speech&&now<p.talkAt+l.t+1.2) this.onLine?.({who:l.name,es:l.es,en:l.en,seconds:l.d});
  }
  private fits(i:Item) {
    const w=i.when, h=this.hour??(this.night?21:13);
    if(!w) return true;
    if(w.hours) { const [a,b]=w.hours; if(a<b?h<a||h>=b:h<a&&h>=b) return false; }
    return !w.weather||w.weather===this.weather;
  }
  private pick<X extends {id:string}>(list:X[]):X|undefined {
    if(!list.length) return;
    const old=[...list].sort((a,b)=>this.past.lastIndexOf(a.id)-this.past.lastIndexOf(b.id));
    const x=old[Math.floor(Math.random()*Math.ceil(old.length*.45))];
    this.past=this.past.filter(id=>id!==x.id); this.past.push(x.id);
    return x;
  }
  private plan(quiet:boolean):Piece|undefined {
    const {items,songs}=this.programme!;
    for(let n=0;n<CLOCK.length;n++) {
      const kind=quiet?'song':CLOCK[this.wheel++%CLOCK.length];
      if(kind==='song') return {song:this.pick(songs)};
      const item=this.pick(items.filter(i=>i.type===kind&&this.fits(i)));
      if(!item) continue;
      if(kind!=='dj') return {item};
      const song=this.pick(songs.filter(s=>item.next?.some(q=>s.id.startsWith(q))));
      if(song) return {item,song};
    }
    return {song:this.pick(songs)};
  }
  private async prepare(ctx:AudioContext) {
    const req=this.preparing=new AbortController();
    const load=async(file:string)=>{
      const r=await fetch(assetURL(file),{signal:req.signal});
      if(!r.ok) throw Error('Missing radio file');
      return ctx.decodeAudioData(await r.arrayBuffer());
    };
    try {
      this.loading??=fetch(assetURL(FILE)).then(async r=>{ if(!r.ok) throw Error('Missing programme'); this.programme=await r.json(); });
      try {await this.loading;} catch(e) {this.loading=undefined; throw e;}
      if(req.signal.aborted) return;
      const l=this.left, gone=l?l.offset+ctx.currentTime-l.at:0;
      const back=l&&l.piece.song!.dur-gone>12;
      if(!back) this.left=undefined;
      const piece=back?l.piece:this.plan(ctx.currentTime<this.quietUntil);
      if(!piece?.item&&!piece?.song) throw Error('Empty programme');
      const [talk,music]=await Promise.all([piece.item&&load(piece.item.file),piece.song&&load(piece.song.file)]);
      if(!req.signal.aborted) { this.ready={piece,talk,music}; this.delay=2; }
    } catch {
      if(req.signal.aborted) return;
      // The score plays instead. Ask again later, less and less often.
      this.retry=ctx.currentTime+this.delay; this.delay=Math.min(60,this.delay*2);
    } finally {if(this.preparing===req) this.preparing=undefined;}
  }
  private begin(ctx:AudioContext,r:NonNullable<CausaRadio['ready']>) {
    this.ready=undefined;
    const now=ctx.currentTime+.05, {item,song}=r.piece, parts:Part[]=[];
    const part=(b:AudioBuffer,at:number,offset=0)=>{
      const source=ctx.createBufferSource(), gain=ctx.createGain();
      source.buffer=b; source.connect(gain); gain.connect(this.bus!); source.start(at,offset);
      source.onended=()=>{source.disconnect();gain.disconnect();};
      parts.push({source,gain}); return gain.gain;
    };
    let songAt=now, talkAt=now, offset=0, end=now+(item?.dur??0);
    if(song&&r.music) {
      const length=Math.min(song.dur,r.music.duration), l=this.left;
      if(l&&l.piece===r.piece) offset=Math.max(0,Math.min(length-10,l.offset+now-l.at));
      // The host finishes just before the melody comes in.
      if(item) { const spare=song.intro-.4-item.dur; if(spare>=0) talkAt=now+Math.min(spare,1.6); else songAt=now-spare; }
      const g=part(r.music,songAt,offset); end=songAt+length-offset;
      if(offset) { g.setValueAtTime(0,songAt); g.linearRampToValueAtTime(1,songAt+.5); }
      else g.setValueAtTime(1,songAt);
      if(item) {
        const a=Math.max(songAt,talkAt-.2), b=talkAt+item.dur;
        g.setValueAtTime(a===songAt?.34:1,a); g.linearRampToValueAtTime(.34,a+.25);
        g.setValueAtTime(.34,Math.max(a+.26,b-.05)); g.linearRampToValueAtTime(1,Math.max(a+.27,b)+.5);
      }
      g.setValueAtTime(1,end-1.4); g.linearRampToValueAtTime(0,end);
    }
    if(item&&r.talk) part(r.talk,talkAt).setValueAtTime(song?1.3:1,talkAt);
    this.left=undefined;
    this.playing={piece:r.piece,start:Math.min(songAt,talkAt),end,talkAt,parts,told:0};
  }
}
