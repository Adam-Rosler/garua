/** Every sounding thing of the game is a `Snd`. All of them live here; the audible ones (at most 64) own a voice of the DSP, the others are virtual: they keep their place in time and come back when they matter again.
 *  Level at the ear = sample gain (loudness table of the manifest) x volume x inverse distance law x what walls leave of it (space.ts). */
import { Siren } from './siren';
import type { Entity, SoundHandle, V3Like } from '../core/types'; import { Rng } from '../core/rng'; import { N, OFF, SIZE, V, T, VF, FXN, NTAP } from './dsp/layout'; import { C_AIR, SR, type Core } from './core'; import type { Bank, Def, Pcm } from './bank'; import type { Space } from './space'; import type { Clip, Deck, Tape } from './stream';
export const BUS = { sfx: 0, voice: 1, music: 2, ambience: 3, ui: 4 } as const; export type BusName = keyof typeof BUS;
export interface PlayOpts {
  pos?: V3Like; follow?: Entity; /** metres in the entity's own frame (x left of a car, y up, z ahead) */ off?: V3Like; gain?: number; pitch?: number; loop?: boolean; bus?: BusName; /** seconds */ delay?: number;
  /** 0 filler … 1 normal … 2 important … 3 never dropped */ prio?: number; fx?: keyof typeof FXN; /** source size in metres: inside it the sound is all around */ radius?: number; min?: number; max?: number; /** true Doppler + discrete reflections (fast or very loud things) */ ring?: boolean; /** 2-D: no position, stereo kept */ flat?: boolean; fade?: number; start?: number; variant?: number; /** false: keeps running while the game is paused */ world?: boolean; /** seconds a one-shot may start late because it was still loading */ late?: number; lp?: number; hp?: number; /** multiplies the reverb sends */ send?: number; /** exempt from occlusion (sky, far things, own body) */ clear?: boolean; width?: number; onEnd?: () => void; kind?: number; sub?: number; src?: number; p?: number[]; /** what the picture of the mix calls it */ as?: string;
}
interface Cat { bus: number; prio: number; ring?: boolean; send?: number; /** at most n of one id inside 120 ms */ burst?: number; vary?: number }
/** defaults per manifest category */
const CAT: Record<string, Cat> = {
  foot: { bus: 0, prio: .7, vary: .05, burst: 5 }, foley: { bus: 0, prio: .6, vary: .04, burst: 4 }, impact: { bus: 0, prio: .9, vary: .08, burst: 4 }, crash: { bus: 0, prio: 1.6, vary: .05, burst: 3, ring: true }, gun: { bus: 0, prio: 2, vary: .02, burst: 6, ring: true }, explosion: { bus: 0, prio: 2.6, vary: .04, burst: 3, ring: true },
  combat: { bus: 0, prio: 1.3, vary: .06, burst: 3 }, door: { bus: 0, prio: 1, vary: .03, burst: 3 }, engine: { bus: 0, prio: 1.2 }, tyre: { bus: 0, prio: 1.1 }, horn: { bus: 0, prio: 1.4, ring: true }, siren: { bus: 0, prio: 1.8, ring: true }, vehicle: { bus: 0, prio: .8, vary: .03, burst: 3 }, animal: { bus: 0, prio: .8, vary: .04, burst: 3 }, water: { bus: 0, prio: 1, vary: .05, burst: 3 }, fire: { bus: 0, prio: 1.1 }, machine: { bus: 0, prio: .7 }, phone: { bus: 0, prio: 2 }, ui_world: { bus: 0, prio: 1, burst: 3 }, vendor: { bus: 0, prio: .9 }, air: { bus: 0, prio: 1.6 }, weather: { bus: 3, prio: .8 },
  ambience: { bus: 3, prio: 1.2 }, crowd: { bus: 0, prio: 1.2, vary: .02, burst: 2 }, body: { bus: 0, prio: 1.1, vary: .03, burst: 2 }, stinger: { bus: 2, prio: 3 }, music: { bus: 2, prio: 3 }, radio: { bus: 0, prio: 1 }, ui: { bus: 4, prio: 3 }, church: { bus: 3, prio: 1.6 }, voice_fx: { bus: 1, prio: 1.4, vary: .02, burst: 3 }, voice: { bus: 1, prio: 1.8, send: .8 } };
const NOCAT: Cat = { bus: 0, prio: 1 };
/** longest path the propagation line holds; beyond it the pitch is shifted by the closing speed instead */ const RING_M = 160, /** other one-shots reserve their voice at most this long before they are heard */ NEAR_M = 68;
export class Snd implements SoundHandle {
  siren?: Siren;
  kind: number = T.SAMPLE; sub = 0; src = 0; d: Def | null = null; pcm: Pcm | null = null; par: Float32Array | null = null; id = ''; /** name it was asked for by, when that is another one */ as = '';
  x = 0; y = 0; z = 0; spatial = false; ent: Entity | null = null; ox = 0; oy = 0; oz = 0; off = false; /** m/s, from the entity or from pos() */ vx = 0; vy = 0; vz = 0;
  base = 1; vol = 1; volT = 1; volV = 0; rate = 1; rateT = 1; rateV = 0; min = 2; max = 60; radius = 0; bus = 0; prio = 1; fx = 0; loop = false; ring = false; world = true; flat = false; clear = false; send = 1; lpOwn = 20000; hp = 0; width = 1; fade = 0; start = 0; late = .3;
  /** voice slot, -1 = virtual */ k = -1; age = 0; wait = 0; dur = 0; loading = false; stopping = false; stolen = false; dead = false; onEnd: (() => void) | null = null;
  /** acoustics written by space.ts: amplitude left by obstacles, low-pass of the path, direction the sound seems to come from (point), share for the reverb of the street */ occ = 1; occT = 1; plp = 20000; plpT = 20000; ax = 0; ay = 0; az = 0; via = false; occS = 1; check = 0; blocked = false; cand = 0; cx = 0; cy = 0; cz = 0; cAtt = 0; cLp = 0; cOpen = 1; cT = -9; /** room it is in, '' = outdoors */ at = ''; /** when and where that was asked */ atT = -9; atX = 0; atZ = 0; /** how much of its power comes through the opening or the wall between two rooms, as amplitude */ hole = .45; first = true; extra = 0; extraT = 0;
  dist = 0; /** level with nothing in between */ open = 0; level = 0; near = false; /** belongs to the vehicle or body the listener sits in: not muffled by the cabin */ own = false; /** loudness of the material at gain 1 as amplitude: 20 lg(level · pk) = about LUFS at the ear. Decides who is heard, how the rooms answer very loud things, and the numbers of the picture */ pk = .2; /** discrete reflections: 0 none, 1 ground, 5 all */ echo = 5;
  /** long recordings: decoded only while they are heard */ long: { clips: Clip[]; tape: Tape | null; still: number } | null = null;
  constructor(private o: Voices) { }
  get playing() { return !this.dead && !this.stopping; }
  stop(fade = .06) { if (this.dead || this.stopping) return; this.stopping = true; this.o.halt(this, fade); }
  gain(v: number, t = 0) { this.volT = v; if (t <= 0) { this.vol = v; this.volV = 0; } else this.volV = Math.abs(v - this.vol) / t; }
  pitch(v: number, t = 0) { this.rateT = v; if (t <= 0) { this.rate = v; this.rateV = 0; } else this.rateV = Math.abs(v - this.rate) / t; }
  pos(p: V3Like) { this.x = p[0]; this.y = p[1]; this.z = p[2]; this.spatial = true; }
}
const HANDLE_OFF: SoundHandle = { stop() { }, gain() { }, pitch() { }, pos() { }, playing: false };
export class Voices {
  list: Snd[] = []; real = 0; hrtfR = 22; private hrtfN = 0; hrtfMax = 14; limit = 60; loudest = 0; /** −66 LUFS */ private floor = 5e-4; private odd = 0; time = 0; rng = new Rng('audio'); private bags = new Map<string, number[]>(); /** when and where the last eight of an id begin */ private recent = new Map<string, { w: Float64Array; x: Float32Array; z: Float32Array; i: number }>(); running = false; started = 0; stolen = 0; deck: Deck | null = null;
  constructor(public core: Core, public bank: Bank, public space: Space) { }
  /** next variant: every one once before any is heard again, never the same twice in a row */
  variant(d: Def): number { const n = d.files.length; if (n < 2) return 0; let b = this.bags.get(d.id); if (!b) this.bags.set(d.id, b = []); if (b.length < 1 || (b.length === 1 && b[0] < 0)) { const last = b[0] ?? 1e9; b.length = 0; for (let k = 0; k < n; k++) b.push(k); this.rng.shuffle(b); if (last < 0 && b[n - 1] === -last - 1) [b[0], b[n - 1]] = [b[n - 1], b[0]]; } let k = b.pop()!; if (k < 0) k = b.pop()!; if (!b.length) b.push(-k - 1); return k; }
  /** seconds of a sound (first or given variant) */ dur(id: string, k = 0) { return this.bank.defs.get(id)?.durs[k] ?? 0; }
  play(id: string, o: PlayOpts = {}): SoundHandle { const d = this.bank.def(id); return d ? this.make(d, o) ?? HANDLE_OFF : HANDLE_OFF; }
  private sirenSerial = 0;
  make(d: Def, o: PlayOpts): Snd | null {
    // Includes distant passes and script loops. Keep the short blips and
    // one-shots as recordings. Do not decode a siren to play a loop.
    if ((o.loop ?? d.loop) && /^(siren|siren_police|siren_ambulance|siren_serenazgo)$/.test(d.id)) {
      const seed = Math.imul(o.follow?.id ?? 17, 2654435761) ^ ++this.sirenSerial;
      const driver = new Siren(seed, d.id);
      const s = this.gen(T.TONE, { min: d.min, max: d.max, ring: true, prio: 1.8, ...o,
        p: [driver.advance(0), .31, 2, .17] });
      s.id = d.id;
      s.base = .113;
      s.siren = driver;
      return s;
    }
    const c = CAT[d.cat] ?? NOCAT; const loop = o.loop ?? d.loop; if (!loop && c.burst) { const q = o.pos ?? o.follow?.pos, w = this.time + (o.delay ?? 0); let r = this.recent.get(d.id); if (!r) this.recent.set(d.id, r = { w: new Float64Array(8).fill(-99), x: new Float32Array(8), z: new Float32Array(8), i: 0 }); let n = 0; for (let k = 0; k < 8; k++) { const gap = Math.abs(w - r.w[k]); if (gap > .12) continue; /* the same thing told twice (an event and a call for it) sounds once */ if (q && gap < .035 && Math.abs(q[0] - r.x[k]) + Math.abs(q[2] - r.z[k]) < .7) return null; n++; } if (n >= c.burst) return null; r.i = r.i + 1 & 7; r.w[r.i] = w; r.x[r.i] = q ? q[0] : 1e9; r.z[r.i] = q ? q[2] : 1e9; }
    if (!loop && (o.pos || o.follow) && !(o.prio! >= 3)) { const p = (o.pos ?? o.follow!.pos), e = this.space.ear; if (Math.hypot(p[0] - e[0], p[1] - e[1], p[2] - e[2]) > (o.max ?? d.max) * 1.05) return null; }
    if (d.m.stream || d.cat === 'ambience' && loop && d.durs[0] > 15) return this.tape(d, o, c, loop); const s = this.blank(o, c); s.d = d; s.id = d.id; s.base = d.gain; s.min = o.min ?? d.min; s.max = o.max ?? d.max; s.loop = loop; const k = Math.min(d.files.length - 1, o.variant ?? this.variant(d)); s.dur = d.durs[k] ?? d.durs[0]; s.pcm = this.bank.of(d, k, s.prio); s.loading = s.pcm.state !== 2; s.pk = s.pcm.lu; if (c.vary && !loop) s.rate = s.rateT = s.rate * (1 + this.rng.range(-c.vary, c.vary) * (o.pitch === undefined ? 1 : .5)); if (loop && o.start === undefined) s.start = this.rng.next() * s.dur * .8;
    if (!loop && s.spatial) { const e = this.space.ear; s.wait += Math.max(0, (Math.hypot(s.x - e[0], s.y - e[1], s.z - e[2]) - (s.ring ? RING_M : NEAR_M)) / C_AIR); } return this.add(s);
  }
  /** pieces of music and the long beds of the city, never decoded as a whole. Without loop points a repeated piece comes back after a few seconds of rest */
  private tape(d: Def, o: PlayOpts, c: Cat, loop: boolean): Snd | null { if (!this.deck) return null; const s = this.blank(o, c), k = o.variant ?? 0, dur = d.durs[k], n = Math.round(dur * SR), L = d.loops[k], f = d.files[k]; s.d = d; s.id = d.id; s.base = d.gain; s.kind = T.STREAM; s.min = o.min ?? d.min; s.max = o.max ?? d.max; s.loop = true; s.par = null; const g = SR * 7, clips: Clip[] = loop ? L ? [{ f, at: 0, n: 1e12, loop: [Math.round(L[0] * SR), Math.round(L[1] * SR)] }] : Array.from({ length: 40 }, (_, i) => ({ f, at: i * (n + g), n })) : [{ f, at: 0, n }]; s.dur = loop ? 1e9 : dur; if (loop && o.start === undefined) s.start = this.rng.next() * dur; s.long = { clips, tape: null, still: 0 }; return this.add(s); }
  /** pieces one after another with a pause between them, beginning anywhere: a street musician's afternoon */
  playlist(ids: string[], o: PlayOpts, rest = 8): Snd | null { const D = ids.map(id => this.bank.defs.get(id)).filter(d => d) as Def[]; if (!D.length || !this.deck) return null; const c = CAT.music, s = this.blank({ ...o, bus: o.bus ?? 'sfx' }, c), d = D[0], clips: Clip[] = []; let at = 0; for (let k = 0; k < 24; k++) { const q = D[(k + (this.rng.next() * D.length | 0)) % D.length], n = Math.round(q.durs[0] * SR); if (clips.length && clips[clips.length - 1].f === q.files[0] && D.length > 1) continue; clips.push({ f: q.files[0], at, n, gain: q.gain / d.gain }); at += n + Math.round(SR * rest * (.7 + .6 * this.rng.next())); } s.d = d; s.id = d.id; s.base = d.gain; s.kind = T.STREAM; s.min = o.min ?? d.min; s.max = o.max ?? d.max; s.loop = true; s.par = null; s.prio = o.prio ?? 1; s.dur = 1e9; s.start = o.start ?? this.rng.next() * d.durs[0] * .7; s.long = { clips, tape: null, still: 0 }; return this.add(s); }
  /** true when the tape of a long sound can be played */
  private wound(s: Snd, now: number): boolean { const l = s.long!; if (!l.tape) { const at = Math.round((s.age + s.start) * SR); l.tape = this.deck!.tape(l.clips.map(c => ({ ...c, at: c.at - at })).filter(c => c.at + c.n > 0), { world: s.world }); if (!l.tape) return false; } l.still = now; if (!l.tape.ready(.3)) return false; l.tape.start(); s.src = l.tape.k; return true; }
  /** generators, engines and streams: anything without a sample */ gen(kind: number, o: PlayOpts, bus: BusName = 'sfx'): Snd { const s = this.blank(o, NOCAT); s.kind = kind; s.pk = kind === T.NOISE ? (o.sub === N.WIND ? .53 : o.sub === N.AIR ? .27 : .05) : kind === T.TONE ? 1 : .2; s.sub = o.sub ?? 0; s.src = o.src ?? 0; s.loop = true; s.min = o.min ?? 2; s.max = o.max ?? 100; s.bus = BUS[o.bus ?? bus]; s.par = new Float32Array(20); if (o.p) s.par.set(o.p); return this.add(s); }
  /** decoded sample that is not in the manifest (speech files) */ file(p: Pcm, o: PlayOpts & { base?: number }): Snd { const s = this.blank(o, CAT.voice); s.id = p.file; s.pcm = p; s.base = o.base ?? 1; s.min = o.min ?? 1.6; s.max = o.max ?? 45; s.loop = !!o.loop; s.loading = p.state !== 2; s.pk = p.lu; s.late = o.late ?? 6; return this.add(s); }
  private blank(o: PlayOpts, c: Cat): Snd {
    const s = new Snd(this); if (o.follow) { s.ent = o.follow; s.spatial = true; if (o.off) { s.off = true; s.ox = o.off[0]; s.oy = o.off[1]; s.oz = o.off[2]; } else s.oy = o.follow.kind === 'ped' || o.follow.kind === 'player' ? 1.5 : Math.min(.7, (o.follow.height ?? 1) * .5); this.track(s); } else if (o.pos) { s.pos(o.pos); } if (o.flat) { s.spatial = false; s.flat = true; }
    s.bus = o.bus ? BUS[o.bus] : c.bus; s.prio = o.prio ?? c.prio; s.vol = s.volT = o.gain ?? 1; s.rate = s.rateT = o.pitch ?? 1; s.fx = o.fx ? FXN[o.fx] : 0; s.ring = (o.ring ?? !!c.ring) && s.spatial; s.world = o.world ?? (s.bus !== BUS.ui && s.bus !== BUS.music); s.clear = !!o.clear || !s.spatial; s.send = o.send ?? c.send ?? 1; s.radius = o.radius ?? 0; s.lpOwn = o.lp ?? 20000; s.hp = o.hp ?? 0; s.width = o.width ?? 1; s.fade = o.fade ?? 0; s.start = o.start ?? 0; s.late = o.late ?? .3; s.wait = o.delay ?? 0; s.onEnd = o.onEnd ?? null; if (o.as) s.as = o.as; return s;
  }
  private add(s: Snd): Snd { this.list.push(s); return s; }
  private track(s: Snd) { const e = s.ent!, p = (e as any).rpos ?? e.pos; if (s.off) { const y = e.yaw ?? 0, a = Math.sin(y), b = Math.cos(y); s.x = p[0] + s.ox * b + s.oz * a; s.y = p[1] + s.oy; s.z = p[2] - s.ox * a + s.oz * b; } else { s.x = p[0]; s.y = p[1] + s.oy; s.z = p[2]; } const v = e.vel; if (v) { s.vx = v[0]; s.vy = v[1]; s.vz = v[2]; } }
  halt(s: Snd, fade: number) { if (s.k < 0) { this.kill(s); return; } this.release(s, fade); }
  private release(s: Snd, fade: number) { const o = OFF.v + s.k * SIZE.v, c = this.core; c.f[o + V.fadeOut] = fade; c.u[o + V.rel] = c.u[o + V.seq]; }
  private kill(s: Snd) { if (s.dead) return; s.dead = true; if (s.long) { s.long.tape?.close(); s.long.tape = null; } const f = s.onEnd; s.onEnd = null; f?.(); }
  /** hand the slot back; the sound itself may live on virtually */ private detach(s: Snd) { if (s.k < 0) return; this.core.freeVoice(s.k); s.k = -1; this.real--; if (s.pcm) s.pcm.refs--; }
  stopAll(world = true) { for (const s of this.list) if (!world || s.world) s.stop(.15); }

  /** dt real seconds, dw seconds of the game world (0 while paused) */
  update(dt: number, dw: number) {
    const L = this.list, sp = this.space, ex = sp.ear[0], ey = sp.ear[1], ez = sp.ear[2]; this.time += dt; this.odd ^= 1; let loud = 0, nh = 0, n = 0, want = 0; const fl = Math.max(this.floor, this.loudest * .0035); const run = this.running, ko = 1 - Math.exp(-dt * 7);
    for (let i = 0; i < L.length; i++) {
      const s = L[i]; if (s.k >= 0 && this.core.voiceDone(s.k)) { this.detach(s); if (s.stolen) s.stolen = false; else this.kill(s); } if (s.dead) { if (s.k < 0) continue; } else if (s.stopping && s.k < 0) { this.kill(s); continue; }
      const dtS = s.world ? dw : dt;
      if (s.wait > 0) { s.wait -= dtS; if (s.wait > .02) { L[n++] = s; continue; } }
      if (s.loading) { const q = s.pcm!; if (q.state === 2) { s.loading = false; s.pk = q.lu; if (!s.dur) s.dur = q.dur; } else { s.age += s.loop ? 0 : dtS; if (q.state < 0 || (!s.loop && s.age > s.late) || s.stopping) { this.kill(s); continue; } L[n++] = s; continue; } s.age = 0; if (q.state === 2) s.dur = q.dur; }
      if (s.ent) { if ((s.ent as any).removed) { if (s.loop) s.stop(.2); s.ent = null; } else this.track(s); }
      if (s.volV) { const d = s.volT - s.vol, m = s.volV * dt; if (Math.abs(d) <= m) { s.vol = s.volT; s.volV = 0; } else s.vol += d > 0 ? m : -m; } if (s.rateV) { const d = s.rateT - s.rate, m = s.rateV * dt; if (Math.abs(d) <= m) { s.rate = s.rateT; s.rateV = 0; } else s.rate += d > 0 ? m : -m; }
      if (s.siren && !s.stopping) {
        s.base = .113 + .066 * Math.max(0, Math.min(1, (s.dist - 35) / 80));
        const exposure = Math.min(1, s.age / 17) * Math.max(0, Math.min(1, (55 - s.dist) / 25));
        s.par![0] = s.siren.advance(dtS) * s.rate;
        s.lpOwn = 6200 - 2900 * exposure;
      }
      // --- level at the ear
      let a = s.base * s.vol; if (s.spatial) {
        const dx = s.x - ex, dy = s.y - ey, dz = s.z - ez; let d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (!(d < 1e8)) d = 1e8; /* somebody reported a position that is not a number */ s.dist = d; d = Math.max(0, d - s.radius); const e = d / s.max; if (e >= 1) a = 0; else { a *= s.min / Math.max(d, s.min); if (e > .72) { const u = (1 - e) / .28; a *= u * u * (3 - 2 * u); } } s.open = a;
        if (!s.clear) { const heard = a * s.pk > fl * .5; if (heard) sp.want(s); if (s.first) { if (heard) { s.first = false; s.occ = s.occT; s.plp = s.plpT; s.extra = s.extraT; } } else { s.occ += (s.occT - s.occ) * ko; s.plp += (s.plpT - s.plp) * ko; s.extra += (s.extraT - s.extra) * ko; } a *= s.occ; } }
      s.level = a; a *= s.pk; if (a > loud && s.bus !== BUS.ui && s.bus !== BUS.music) loud = a; s.age += dtS;
      if (!s.loop && s.k < 0 && !s.stopping && s.age * s.rate + s.start > s.dur - .04) { this.kill(s); continue; } if (s.long) { if (s.age + s.start > s.dur) { s.stop(.05); if (s.dead) continue; } else if (s.k >= 0) s.long.still = this.time; else if (s.long.tape && this.time - s.long.still > 5) { s.long.tape.close(); s.long.tape = null; } }
      // --- real or virtual
      if (s.k < 0) { if (run && !s.stopping && (a > fl * 1.25 || s.prio >= 3)) { if (s.long && !this.wound(s, this.time)) { /* the first seconds are being decoded */ } else if (this.core.idleVoices > 0 && (this.real < this.limit || s.prio >= 2)) this.begin(s); else { want++; } } }
      else if (!s.stopping && !s.stolen && a < fl * .7 && s.prio < 3 && (s.loop || s.dur - s.age > .3)) { s.stolen = true; this.release(s, .08); }
      if (s.k >= 0) { if (s.near) nh++; /* what is near changes with every frame; the rest glides in the mixer and is told every second one */ if (s.near || s.ring || s.own || s.age < .1 || (i & 1) === this.odd) this.apply(s); }
      L[n++] = s;
    }
    L.length = n; this.loudest = Math.max(loud, this.loudest * Math.exp(-dt * 1.6)); this.hrtfN = nh; if (nh > this.hrtfMax) this.hrtfR = Math.max(3, this.hrtfR * .93); else if (nh < this.hrtfMax - 3) this.hrtfR = Math.min(26, this.hrtfR * 1.03 + .02);
    // --- make room: the least audible voices go first
    let over = Math.max(this.real - this.limit + (want ? 2 : 0), want && !this.core.idleVoices ? 1 : 0); while (over-- > 0) { let b: Snd | null = null, bs = 1e9; for (let i = 0; i < L.length; i++) { const s = L[i]; if (s.k < 0 || s.stopping || s.stolen || s.prio >= 3) continue; const q = s.level * s.pk * (.3 + s.prio); if (q < bs) { bs = q; b = s; } } if (!b) break; b.stolen = true; this.stolen++; this.release(b, .03); }
  }
  private begin(s: Snd) {
    const c = this.core, k = c.takeVoice(); if (k < 0) return; const o = OFF.v + k * SIZE.v, f = c.f, u = c.u, i = c.i, p = s.pcm; s.k = k; this.real++; this.started++; if (p) p.refs++; s.stolen = false;
    i[o + V.type] = s.kind; i[o + V.sub] = s.sub; i[o + V.src] = s.src; if (p) { u[o + V.ptr] = p.ptr; u[o + V.len] = p.len; u[o + V.ls] = p.ls; u[o + V.le] = p.le; i[o + V.ch] = p.ch; }
    const loopable = s.loop && p && p.le > p.ls; i[o + V.flags] = (loopable ? VF.LOOP : 0) | (s.world ? VF.WORLD : 0) | (s.spatial ? 0 : VF.FLAT) | (s.ring ? VF.RING : 0); i[o + V.bus] = s.bus; i[o + V.fx] = s.fx;
    // sound needs 2.9 ms per metre: ring voices carry it in their delay line, the others start later
    const late = s.spatial && !s.ring && !s.loop ? Math.min(NEAR_M, s.dist) / C_AIR : 0; const t0 = c.frame + 300 + Math.max(0, Math.round((late + Math.max(0, s.wait)) * SR)); u[o + V.t0lo] = t0 >>> 0; u[o + V.t0hi] = Math.floor(t0 / 4294967296);
    let at = (s.start + s.age * s.rate) * SR; if (p) { if (loopable) { const n = p.le - p.ls; at = p.ls + (at % n); } else if (s.age < .05) at = s.start * SR; } f[o + V.offset] = at; f[o + V.fadeIn] = s.age > .1 ? Math.max(s.fade, .06) : s.fade; f[o + V.tau] = .02;
    if (s.par) f.set(s.par, o + V.p); s.near = false; this.apply(s); u[o + V.rel] = 0; u[o + V.seq] = (u[o + V.seq] + 1) >>> 0 || 1;
  }
  private apply(s: Snd) {
    const c = this.core, f = c.f, o = OFF.v + s.k * SIZE.v, sp = this.space; let r = s.rate; f[o + V.hp] = s.hp; if (s.par) for (let j = 0; j < 20; j++) f[o + V.p + j] = s.par[j];
    if (!s.spatial) { f[o + V.gain] = s.level; f[o + V.rate] = r; f[o + V.lp] = s.lpOwn; f[o + V.air] = 20000; f[o + V.width] = s.width; f[o + V.send] = 0; f[o + V.send + 1] = 0; f[o + V.send + 2] = 0; return; }
    const ex = sp.ear[0], ey = sp.ear[1], ez = sp.ear[2]; let dx = s.x - ex, dy = s.y - ey, dz = s.z - ez; const d = Math.max(s.dist, .05); if (s.via) { const w = .85, ux = s.ax - ex, uy = s.ay - ey, uz = s.az - ez, l = d / Math.max(.3, Math.sqrt(ux * ux + uy * uy + uz * uz)); dx += (ux * l - dx) * w; dy += (uy * l - dy) * w; dz += (uz * l - dz) * w; }
    const R = sp.right, U = sp.up, F = sp.fwd, q = 1 / d; f[o + V.dx] = (dx * R[0] + dy * R[1] + dz * R[2]) * q; f[o + V.dy] = (dx * U[0] + dy * U[1] + dz * U[2]) * q; f[o + V.dz] = (dx * F[0] + dy * F[1] + dz * F[2]) * q;
    const inside = s.radius > 0 ? Math.min(1, s.radius / Math.max(d, .1)) : 0; f[o + V.spread] = Math.min(1, Math.max(inside * inside, d < .8 ? 1 - d / .8 : 0)); s.near = s.near ? d < sp.near * 1.25 && d < this.hrtfR * 1.2 : d < sp.near && d < this.hrtfR; f[o + V.hrtf] = s.near ? 1 : 0; f[o + V.width] = s.width * Math.min(1, inside + .15);
    const cab = s.own ? 0 : sp.cabin; let g = cab > .01 ? s.level * (1 - .6 * cab) : s.level; if (s.ring && s.echo && !sp.inside) g *= .8; /* the ground reflection adds the rest */ f[o + V.gain] = g; f[o + V.lp] = Math.min(s.plp, s.lpOwn, cab > .01 ? 20000 * Math.pow(.075, cab) : 20000); const L = d + s.extra; f[o + V.air] = L < 6 ? 20000 : Math.max(500, 5200 * Math.pow(100 / L, .62) * sp.airK);
    // reverberant field: independent of the distance inside a room, following the direct sound at a constant ratio far away
    sp.sends(s, d, s.open * Math.max(d, .5) * s.send, f, o + V.send);
    const far2 = L > RING_M; if (s.ring) { f[o + V.delay] = Math.min(L, RING_M) / C_AIR * SR; sp.taps(s, f, o + V.tap); }
    if (!s.ring || far2) { const vx = s.vx - sp.vel[0], vy = s.vy - sp.vel[1], vz = s.vz - sp.vel[2], vr = (vx * dx + vy * dy + vz * dz) * q; if ((s.ent || s.ring) && Math.abs(vr) > 2) r *= C_AIR / (C_AIR + Math.max(-120, Math.min(120, vr))); }
    // TONE integrates its own phase. Beyond the propagation ring the
    // radial correction belongs on the oscillator, not the PCM reader.
    if (s.siren && far2 && s.rate > 0) f[o + V.p] *= r / s.rate;
    f[o + V.rate] = r;
  }
}
