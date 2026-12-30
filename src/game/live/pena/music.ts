import type { AudioSystem, Snd } from '../../../audio';
import type { Bank } from '../../../audio/bank';
import { SR } from '../../../audio/core';
import { OFF, SIZE, V } from '../../../audio/dsp/layout';
import type { Game } from '../../game';
import type { P3 } from '../../types';
import { BAR, BEAT, COUNT, changes, drums, LOOP, TICK, wrap, type Part, type Voice } from './score';

const prefix = '#pena_';
const sample = (sec: number) => new Float32Array(Math.round(SR * sec));
const pitch = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** A decaying mode of a string or a wooden soundboard. The recurrence
 * keeps the cost per sample to two multiplies. */
function mode(x: Float32Array, hz: number, amplitude: number, decay: number) {
  const a = Math.exp(-1 / (SR * decay)), w = hz * Math.PI * 2 / SR;
  const m = 2 * Math.cos(w) * a, n = a*a;
  let b = 0, c = amplitude * Math.sin(w);
  const end = Math.min(x.length, Math.ceil(decay * 7 * SR));
  for (let i = 0; i < end; i++) {
    x[i] += c;
    const d = m*c - n*b;
    b = c;
    c = d;
  }
}

// Seeded, band-limited noise. Each hand contact has a short initial
// crack and softer reflections from the palm, knuckles or the nail.
function rustle(x: Float32Array, seed: number, at: number, decay: number, volume: number, color: number) {
  const k = Math.exp(-1 / (SR * decay)), start = Math.round(at * SR);
  let lo = 0, mid = 0;
  for (let i = start; i < x.length && volume > .00003; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    mid += (seed / 2147483648 - mid) * color;
    lo += (mid - lo) * .15;
    x[i] += volume * (mid - lo);
    volume *= k;
  }
}
function pluck(midi: number) {
  const f = pitch(midi), x = sample(.93), pick = .155 + .006 * (midi % 5);
  // The position of the pluck suppresses specific harmonics. The upper
  // partials die first. The two wood modes are independent of fret position.
  for (let h = 1; h <= 12; h++) {
    const hz = h * f * (1 + .000018*h*h);
    const amp = .56 * Math.sin(Math.PI * pick * h) / (h ** 1.2);
    mode(x, hz, amp, .33 / (1 + .045 * h*h + f/1650));
  }
  mode(x, 104, .047, .073);
  mode(x, 207, -.028, .039);
  rustle(x, midi, 0, .008, .089, .54);
  for (let i = 0; i < 96; i++) x[i] *= i/96;
  return x;
}
function hand(v: Voice) {
  const x = sample(v === 'bass' ? .45 : .25);
  if (v === 'clap') {
    rustle(x, 871, 0, .003, .77, .83);
    rustle(x, 354, .006, .004, .66, .67);
    rustle(x, 676, .013, .021, .59, .52);
    mode(x, 835, .125, .017);
    mode(x, 1240, .084, .011);
  } else {
    const low = v === 'bass';
    mode(x, 89, low ? .49 : .083, low ? .084 : .055);
    mode(x, 171, low ? .22 : .09, .051);
    mode(x, 314, low ? -.093 : .19, .029);
    mode(x, 501, -.09, .021);
    mode(x, 742, low ? .035 : .102, .011);
    rustle(x, 2244, 0, .007, low ? .33 : .84, .81);
    rustle(x, 142, .003, low ? .012 : .033, low ? .15 : .46, .54);
  }
  return x;
}

function mix(x: Float32Array, sound: Float32Array, at: number, gain: number, duration = 1) {
  const n = Math.min(sound.length, Math.round(duration * SR)), release = Math.min(n, Math.floor(.046 * SR));
  let j = Math.round(at * SR) % x.length;
  for (let i = 0; i < n; i++) {
    x[j] += sound[i] * gain * Math.min(1, (n-i) / release);
    if (++j === x.length) j = 0;
  }
}

/** The entire repertoire is authored here. Two mono loops, spatialized
 * separately, plus three playable transients. Yield between voices so
 * creating it on first approach doesn't consume a frame. */
export function* arrange(put: (id: string, pcm: Float32Array, loop: boolean) => void) {
  const bass = hand('bass');
  put('bass', bass, false);
  yield;
  const edge = hand('edge');
  put('edge', edge, false);
  yield;
  put('clap', hand('clap'), false);
  yield;
  const guitar = sample(LOOP), drum = sample(LOOP);
  const notes = new Map<number, Float32Array>();
  for (const [i,n] of drums.entries()) {
    mix(drum, n.voice === 'bass' ? bass : edge, n.at, n.force * .86);
    if (i % 4 === 0) yield;
  }
  for (let i = 0; i < changes.length; i++) {
    const c = changes[i], t = i * BAR;
    for (const m of [c.bass, ...c.strings, c.lead, c.reply]) {
      if (notes.has(m)) continue;
      notes.set(m,pluck(m));
      yield;
    }
    const play = (m: number, offset: number, gain: number, length: number) =>
      mix(guitar, notes.get(m)!, t + offset, gain * .81, length);
    play(c.bass, 0, .88, .66);
    play(c.lead, .006, .68, .43);
    if (i % 4 === 2 || i === 7) play(c.reply, TICK + .014, .53, .25);
    // Roll the fingers across four strings, with a shorter upstroke
    // and a little space before the pickup into the next measure.
    for (let s = 0; s < 4; s++) {
      play(c.strings[s], BEAT + s * .008, .36 + s*.03, .32);
      play(c.strings[3-s], BEAT*2 + s * .006, .31 + (3-s)*.024, .23);
    }
    play(c.reply, 5*TICK - .006, .64, .284);
    yield;
  }
  put('guitarra', guitar, true);
  put('cajon', drum, true);
}

const jobs = new WeakMap<Bank, Generator<void>>();
function ready(bank: Bank) {
  if (!bank.has(prefix + 'cajon')) {
    let job = jobs.get(bank);
    if (!job) {
      job = arrange((name,x,loop) => bank.synth(prefix+name, x, {loop,gain:1,cat:'music',min:3,max:39}));
      jobs.set(bank, job);
    }
    const end = performance.now() + .68;
    do {
      if (job.next().done) { jobs.delete(bank); break; }
    } while (performance.now() < end);
  }
  return bank.cache.get(prefix+'guitarra')?.state === 2 && bank.cache.get(prefix+'cajon')?.state === 2;
}

export class Music {
  time = 0;
  private strings?: Snd;
  private skin?: Snd;
  private part?: Part;
  private hits: Snd[] = [];
  private readonly audio?: AudioSystem;
  constructor(private g: Game, private neck: P3, private box: P3) {
    const audio = g.ctx.audio as AudioSystem;
    if (audio?.bank?.synth && audio?.core) this.audio = audio;
  }
  start(part: Part) {
    this.stop(.09);
    this.time = -COUNT;
    this.part = part;
  }
  finish() {
    this.part = undefined;
    this.skin?.gain(.76,.28);
    if (this.skin) this.skin.prio = 1;
    if (this.strings) this.strings.prio = 1;
  }
  private get volume() {
    const c=this.g.ctx;
    return c.params?.has('nomusic') ? 0 : (c.settings.user.music??.6);
  }
  strike(what: Voice, pos: P3, strength = 1, audience=false) {
    const a = this.audio;
    if (!a?.ok || a.bank.cache.get(prefix+what)?.state !== 2) return;
    const volume=audience?this.volume:(this.g.ctx.settings.user.sfx??1);
    if(!volume) return;
    this.hits = this.hits.filter(h => h.playing);
    const h = a.play(prefix+what,{pos,bus:audience?'music':'sfx',world:true,min:3.3,max:23,prio:audience?1:2,gain:strength*.58,send:.44*volume}) as Snd;
    if (h?.playing) this.hits.push(h);
  }
  update(dt: number) {
    this.time += dt;
    const a = this.audio;
    if (!a?.ok) return;
    const volume=this.volume;
    // Space feeds a common reverb return, separate from the music bus.
    // Pull the voices too when the listener silences diegetic music.
    if (!volume) {
      if(this.strings || this.skin) this.stop(.04);
      if(this.part && !a.bank.has(prefix+'clap')) ready(a.bank);
      return;
    }
    if (!ready(a.bank)) return;
    if (!this.strings?.playing || !this.skin?.playing) {
      // Start both on the same mixer frame, after BOTH samples have been
      // converted. Virtualized voices can resume at exactly this offset.
      this.stop(.05);
      const play = (name: string,pos: P3,gain: number) => a.play(prefix+name,{
        pos, gain, bus:'music', world:true, loop:true, prio:this.part ? 2 : 1,
        start:wrap(this.time), radius:.42, min:3.6, max:39, fade:.085, send:.42*volume,
      }) as Snd;
      this.strings = play('guitarra',this.neck,1.25);
      this.skin = play('cajon',this.box,this.part === 'cajon' ? .42 : .76);
      return;
    }
    this.strings.send=this.skin.send=.42*volume;
    // The actual playhead can differ from accumulated dt after a GPU
    // hitch. Use the mixer's acknowledged cursor, never the wall clock.
    // Logic tests and fixed-step films deliberately own their own clock.
    const s = this.strings, core = a.core;
    if (this.g.testing || s.k < 0 || a.actx.state !== 'running') return;
    const i = OFF.v + s.k * SIZE.v;
    if (core.u[i+V.ack] !== core.u[i+V.seq] || core.i[i+V.state] !== 2 /* ST_ON */) return;
    const pos = core.f[i + V.cursor] / SR;
    const drift = wrap(pos - this.time + LOOP/2) - LOOP/2;
    this.time += Math.max(-dt, Math.abs(drift) > .085 ? drift : drift * Math.min(1,dt*9));
  }
  stop(fade = .16) {
    this.strings?.stop(fade);
    this.skin?.stop(fade);
    this.skin = this.strings = undefined;
    for (const hit of this.hits) hit.stop(fade);
    this.hits.length = 0;
  }
}
