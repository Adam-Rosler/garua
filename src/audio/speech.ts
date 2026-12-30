/** People's voices. `bark`: somebody says something fitting out of public/audio/voice.json; sex, age and trade decide who can say a line, everybody keeps one voice for life and nobody repeats himself.
 *  `line`: the lines of the story, one after another per speaker. Both move the lips of the speaker with the real level of the recording. */
import { displayName, leadName, ownOf, standIn } from '../player/identity';
import type { Entity, V3Like } from '../core/types'; import { hash01, hashStr } from '../core/rng'; import { loadJSON } from '../core/gbin'; import { OFF, SIZE, V } from './dsp/layout'; import type { AudioSystem } from './index'; import type { PlayOpts, Snd } from './voices';
const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, dB = (x: number) => Math.pow(10, x / 20);
interface Rec { id: string; es: string; en: string; ctx: string; voice: string; sex: 'm' | 'f'; yrs: number; dur: number; fx: string; reply: string; k: number }
const YEARS: Record<string, number> = { young: 23, adult: 38, senior: 58, old: 68, elder: 76 };
/** people of the story: nobody else speaks with their voice */ const NAMED = /^(maca|teo|beto|elvira|renzo|tello|chato|r_|x_)/;
/** contexts by other names */ const SAME: Record<string, string> = { bumped: 'bump', push: 'bump', hit: 'knocked', scared: 'fear', panic: 'fear', run: 'flee', crash: 'driver_crash', jam: 'driver_jam', angry: 'driver_angry', hello: 'greet', talk: 'gossip', chat: 'gossip', taxi: 'taxi_offer', police: 'police_idle', police_gun: 'police_stop', vendor: 'vendor_call', player: 'maca_react' };
/** how loud people are in a situation: dB above talking, reach in metres of the full level */ const EFFORT: Record<string, [number, number]> = { fear: [6, 2.6], flee: [6, 2.6], vendor_call: [6, 2.8], combi: [6, 2.6], police_stop: [5, 2.4], police_chase: [5, 2.4], police_arrest: [2, 1.8], driver_angry: [5, 2.2], driver_crash: [3, 1.9], driver_jam: [2, 1.8], near_miss: [6, 2.4], knocked: [4, 2], carjacked: [6, 2.4], bump: [3, 1.8], lifeguard: [7, 3.2], football: [2, 1.8], shop_robbed: [5, 2.2], witness: [2, 1.7], surf: [3, 2], parking: [3, 2], romance: [-4, 1.2], phone: [0, 1.5],
  combat_huh: [1, 1.6], combat_warn: [3, 1.9], combat_spot: [7, 2.6], combat_lost: [4, 2], combat_reload: [6, 2.4], combat_cover: [7, 2.6], combat_flank: [4, 2], combat_push: [7, 2.6], combat_suppress: [7, 2.6], combat_down: [7, 2.6], combat_retreat: [7, 2.6], combat_surrender: [5, 2.2], combat_taunt: [5, 2.2], combat_boss: [6, 2.4], combat_fire: [8, 2.8], combat_smoke: [6, 2.4], police_gun: [7, 2.6], police_shots: [7, 2.6], police_lost: [4, 2], police_free: [2, 1.8], police_heli: [6, 3], police_heli_search: [6, 3], medic_move: [3, 1.9], medic_help: [1, 1.6], medic_hold: [2, 1.8], fire_go: [7, 2.6], fire_out: [1, 1.7] }; const TALK: [number, number] = [0, 1.5];
/** words without capitals, accents and signs, to find a recording by its text */ const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(), words = (s: string) => new Set(plain(s).split(' ').filter(w => w.length > 3));
interface Talk { /** radio traffic and the like: does not push the rest of the world aside */ side?: boolean; s: Snd | null; e: Entity | null; r: Rec | null; id: string; ctx: string; story: boolean; end: number; lips: boolean; done?: () => void; key: string; near: boolean }
export class Speech {
  recs = new Map<string, Rec>(); private by = new Map<string, Rec[]>(); private order: Rec[] = []; ready: Promise<void>; active: Talk[] = []; private cast = new Map<number, string>(); private heard = new Map<number, number>(); private said = new Map<string, number>(); private own = new Set<string>(); private lastTalk: { r: Rec; t: number; p: number[]; key: string }[] = []; private chain = new Map<string, Promise<void>>(); private heads = new Map<string, number>(); /** a line of the story is being spoken */ story = false; time = 0; private texts = new Map<string, Rec[]>(); /** situations a voice has words for */ private wide = new Map<string, Set<string>>(); private cried = new Map<string, number>(); private police = 6;
  constructor(private a: AudioSystem) { this.ready = this.load(); }
  private barrio = new Set<string>();
  private async load() {
    // Keep the original line order for campaign prefetch and voice matching.
    // A missing patch index must leave the radio and the main cast intact.
    const banks = await Promise.all(['voice.json','barrio/voice.json'].map(path =>
      loadJSON('audio/' + path, 4).catch(() => null)));
    if (!banks[0]) console.warn('[audio] no campaign voices yet: subtitles only');
    for (const [i, bank] of banks.entries()) for (const l of bank?.lines ?? []) {
      if (this.recs.has(l.id) || !/^[\w-]+$/.test(l.id)) continue;
      if (i === 1) this.barrio.add(l.id);
      const r: Rec = { id:l.id, es:l.text_es, en:l.text_en, ctx:l.context, voice:l.voice, sex:l.sex,
        yrs:YEARS[l.age] ?? 38, dur:l.dur, fx:l.fx && l.fx !== 'none' ? l.fx : '', reply:l.reply_to ?? '', k:this.order.length };
      this.recs.set(r.id,r); this.order.push(r);
      const t = plain(r.es), T = this.texts.get(t);
      if (T) T.push(r); else this.texts.set(t,[r]);
      let L = this.by.get(r.ctx); if (!L) this.by.set(r.ctx,L=[]);
      L.push(r);
      if (r.ctx !== 'story') {
        let w = this.wide.get(r.voice);
        if (!w) this.wide.set(r.voice,w=new Set());
        w.add(r.ctx);
      }
    }
  }
  get contexts() { return [...this.by.keys()]; }
  /** the recording of a line: by its id, by the same words under another id, or - for texts put together at run time, like the police radio with its street names - the member of the family (`id_…`) that says nearly the same */
  find(id: string, es = '', e: any = null): Rec | null {
    const r = this.recs.get(id); if (r) return r; if (!es) return null; const T = this.texts.get(plain(es)); if (T?.length) { if (T.length === 1 || !e) return T[0]; const key = this.key(e), sex = this.sex(e), mine = this.cast.get(key); let b = T[0], bs = -1e9; for (const q of T) { const v = (q.voice === mine ? 20 : 0) + (q.sex === sex ? 8 : 0) - Math.abs(q.yrs - this.years(e)) / 10 + hash01(key, hashStr(q.voice) & 0xffffff); if (v > bs) { bs = v; b = q; } } return b; }
    let F = this.fam.get(id); if (!F) this.fam.set(id, F = this.order.filter(q => q.id.startsWith(id + '_'))); if (!F.length) return null; const W = words(es); let b: Rec | null = null, bs = .3; for (const q of F) { const w = words(q.es); let n = 0; for (const x of w) if (W.has(x)) n++; const v = n / Math.max(3, Math.min(w.size, W.size)) - .02 * Math.abs(w.size - W.size); if (v > bs) { bs = v; b = q; } } return b;
  }
  private fam = new Map<string, Rec[]>(); sex(e: any): 'm' | 'f' { const pl = this.a.c.player; if (pl && e === pl.ent) return pl.who === 'teo' ? 'm' : 'f'; return e.sex ?? (hash01(this.key(e), 3) < .32 ? 'f' : 'm'); }
  private file(r: Rec | string, pr = 1) {
    const id=typeof r==='string'?r:r.id;
    return this.a.bank.get((this.barrio.has(id)?'barrio/':'voice/')+id+'.ogg',pr);
  }

  // ---------------------------------------------------------------- who is it
  private key(e: any): number { return e.person || e.seed || e.id || 0; }
  years(e: any): number { const c = e.years ?? (e.person ? (this.a.c.peds as any)?.of?.(e)?.age : undefined); if (typeof c === 'number') return c; const g = String(e.age ?? 'adult'); const y = YEARS[g] ?? 38; return y + (hash01(this.key(e), 21) - .5) * (g === 'adult' ? 22 : 6); }
  private named(e: any): string { const pl = this.a.c.player; if (pl && e === pl.ent) return ownOf(this.a.c) ? '' : pl.who ?? 'maca'; if (e.lead && standIn(this.a.c, e.lead)) return ''; return String(e.lead ?? e.voice ?? e.cast ?? '').toLowerCase(); }
  name(e: any): string { const l = (es: string, en: string) => this.a.c.settings.user.lang === 'en' ? en : es; const pl = this.a.c.player; if (pl && e === pl.ent) return ownOf(this.a.c) ? displayName(this.a.c) : pl.who === 'teo' ? 'Teo' : 'Maca'; if (e.title) return String(e.title); if (e.lead) return standIn(this.a.c, e.lead) ? leadName(this.a.c, e.lead) : e.lead === 'teo' ? 'Teo' : 'Maca'; if (e.kind === 'vehicle') return ''; return e.faction === 'police' ? l('Policía', 'Police') : ''; }
  private pick(ctx: string, e: any, force: boolean, old = this.heard.get(this.key(e)) ?? -1e9): Rec | null {
    const L = this.by.get(ctx); if (!L?.length) return null; const me = this.named(e), /* somebody the player made: the voices of the story are not theirs */ lone = !me && (e === this.a.c.player?.ent || !!e.lead), key = this.key(e), veh = e.kind === 'vehicle', sex = this.sex(e), yrs = this.years(e), mine = this.cast.get(key), tourist = /tour/.test(String(e.role ?? '')), free = L.every(r => NAMED.test(r.voice)), now = this.time, rnd = this.a.voices.rng; let best: Rec | null = null, bs = -1e9; const mv = !!mine && L.some(r => r.voice === mine); if (mine && !mv && !force && now - old < 150 && !L.some(r => r.fx === 'radio' || r.fx === 'pa')) return null; // nobody changes his voice within earshot, he rather keeps silent
    let reply = ''; for (const q of this.lastTalk) if (now - q.t < 9 && q.r.ctx === ctx && q.key !== String(key) && Math.hypot(q.p[0] - e.pos[0], q.p[2] - e.pos[2]) < 6) reply = q.r.id;
    for (const r of L) {
      const nm = NAMED.test(r.voice); if (nm && r.voice !== me && (!free || lone)) continue; if (nm && !free && r.voice === me) { /* own voice */ } else if (!nm && me && NAMED.test(me)) continue; const radio = r.fx === 'radio' || r.fx === 'pa'; let s = 0; if (!nm && !radio) { if (r.sex !== sex) continue; const d = Math.abs(r.yrs - yrs); if ((r.yrs < 14) !== (yrs < 14)) continue; s -= d / 8; if (/^t_/.test(r.voice) !== tourist && r.voice[0] === 't') s -= 9; else if (tourist && r.voice[0] !== 't') s -= 4; }
      if (mv && !radio) { if (r.voice !== mine) continue; } else s += hash01(key, hashStr(r.voice) & 0xffffff) * 2.5 + (radio ? 0 : Math.min(20, this.wide.get(r.voice)?.size ?? 0) * .09); /* the first word decides about the voice: better one that has something to say later */ if (veh && /^d_/.test(r.voice)) s += 1.5; const u = this.said.get(r.id); if (u !== undefined && now - u < 900) s -= 7 * (1 - (now - u) / 900) + (now - u < 45 ? 8 : 0); if (this.own.has(key + r.id)) s -= force ? 5 : 40; if (r.reply) s += r.reply === reply ? 14 : reply ? 0 : -6; else if (reply && L.some(q => q.reply === reply)) s -= 5; s += rnd.next() * .9; if (s > bs) { bs = s; best = r; }
    }
    return best && (bs > -14 || force) ? best : null;
  }

  // ---------------------------------------------------------------- short remarks
  bark(context: string, e: Entity, o: { force?: boolean; say?: string; fx?: 'mega'; quiet?: boolean } = {}): number {
    const a = this.a; if (!a.ok || !e?.pos || e.alive === false || (a.c.game?.cine?.active && !o.say && !o.force)) return 0; const ctx = this.by.has(context) ? context : SAME[context] ?? context, ear = a.space.ear, d = Math.hypot(e.pos[0] - ear[0], e.pos[1] - ear[1], e.pos[2] - ear[2]), ef = EFFORT[ctx] ?? TALK; const reach = o.fx === 'mega' ? 160 : ef[0] > 3 ? 48 : 26; if (d > reach) return 0; const key = String(this.key(e)); let busy = 0; for (const t of [...this.active]) { if (t.key === key || t.e === e && t.lips) { if (!o.force || t.story) return 0; this.end(t, .06); } else if (!t.story && t.near) busy++; }
    if (!o.force && (busy >= 4 || (this.story && d < 14 && ctx !== 'fear'))) return 0; const now = this.time, id = this.key(e), old = this.heard.get(id) ?? -1e9; if (this.cast.has(id)) this.heard.set(id, now); /* he is still here */ const r = o.say ? this.recs.get(o.say) ?? null : this.pick(ctx, e, !!o.force, old); if (!r) return 0; if (!o.force && now - (this.said.get(r.id) ?? -1e9) < 25) return 0;
    this.said.set(r.id, now); this.heard.set(this.key(e), now); this.own.add(this.key(e) + r.id); if (this.own.size > 6000) this.own.clear(); if (!NAMED.test(r.voice) && !r.fx && !this.cast.has(this.key(e))) this.cast.set(this.key(e), r.voice); this.lastTalk.push({ r, t: now + r.dur, p: [e.pos[0], e.pos[1], e.pos[2]], key }); if (this.lastTalk.length > 8) this.lastTalk.shift();
    const v = e.kind === 'vehicle' ? e as any : (e as any).vehicle ?? null, same = !!v && v === a.c.player?.vehicle, mega = o.fx === 'mega' || r.fx === 'megaphone'; const po: PlayOpts = { follow: e, off: v === e ? [.4, 1.15, .2] : undefined, gain: dB(-9 + ef[0] + (mega ? 9 : -2.5 * a.space.indoor) /* nobody talks in a room as loud as against the traffic */), min: mega ? 7 : ef[1], max: reach + 8, prio: o.force ? 2.4 : 1.5, late: 1.4, pitch: NAMED.test(r.voice) || r.fx ? 1 : .955 + .09 * hash01(this.key(e), 44), fx: o.fx === 'mega' && !r.fx ? 'mega' : undefined, lp: v && !same && !mega ? 5200 : undefined }; const s = a.voices.file(this.file(r, 2), po); s.dur = r.dur; if (same) s.own = true;
    const t: Talk = { s, e, r, id: r.id, ctx, story: false, end: now + r.dur + 1.5, lips: !r.fx || mega, key, near: d < 25 }; this.active.push(t); s.onEnd = () => this.drop(t); const pp = a.c.player?.pos; const dp = pp && !a.c.freeCam ? Math.hypot(e.pos[0] - pp[0], e.pos[2] - pp[2]) : d; if (!o.quiet && (dp < (ef[0] > 3 ? 12 : 7.5) || mega && dp < 60 || same) && a.c.settings.user.subtitles !== false) a.c.ui?.subtitle?.(this.name(e), r.es, r.en, r.dur); return r.dur;
  }

  /** something from a mouth without words: pain, scream, effort, laugh, cough, sneeze, gasp, sigh. Interrupts what the person was saying (not the story) */
  cry(e: Entity | null | undefined, what: string, gain = 1, o: PlayOpts = {}): boolean {
    const a = this.a; if (!a.ok || !e?.pos) return false; const key = String(this.key(e)), now = this.time, h = e as any, sex = this.sex(e); if (now - (this.cried.get(key) ?? -9) < (what === 'pain' || what === 'scream' ? .7 : 1.6)) return false; let id = `${what}_${sex}`; if (!a.bank.has(id)) id = a.bank.has(what) ? what : what === 'gasp' ? 'breath_surface' : ''; if (!id) return false; const ear = a.space.ear; if (Math.hypot(e.pos[0] - ear[0], e.pos[2] - ear[2]) > (what === 'scream' ? 90 : 45)) return false;
    for (const t of [...this.active]) if (t.key === key || t.e === e && t.lips) { if (t.story) return false; this.end(t, .04); } this.cried.set(key, now); if (this.cried.size > 400) this.cried.clear(); const y = this.years(e), s = a.voices.play(id, { follow: e, gain, pitch: (.95 + .1 * hash01(this.key(e), 44)) * (y < 13 ? 1.28 : y > 62 ? .95 : 1), variant: what === 'sigh' ? (sex === 'f' ? 0 : 1) : undefined, prio: e === a.c.player?.ent ? 2.2 : 1.3, ...o }) as Snd; if (s.kind === undefined) return false; const t: Talk = { s, e, r: null, id, ctx: what, story: false, end: now + 4, lips: true, key, near: false }; this.active.push(t); s.onEnd = () => this.drop(t); h.speaking = Math.max(h.speaking ?? 0, .2); return true;
  }

  // ---------------------------------------------------------------- the story
  line(id: string, e?: Entity | null, o: { fx?: 'phone' | 'radio' | 'mega' | 'pa' | 'none'; who?: string; es?: string; en?: string; dur?: number; prio?: number; subtitle?: boolean; queue?: boolean } = {}): Promise<void> {
    const key = o.who ?? (e ? 'e' + e.id : 'x'); const run = () => new Promise<void>(res => this.speak(id, e ?? null, o, key, res)); if (o.queue === false) return run(); const w = this.chain.get(key), n = this.active.some(t => t.story && t.key === key) || w ? (w ?? Promise.resolve()).then(run) : run(); this.chain.set(key, n); n.then(() => { if (this.chain.get(key) === n) this.chain.delete(key); }); return n;
  }
  /** decode these soon */ prepare(ids: string[]) { for (const id of ids) if (this.recs.has(id)) this.file(id, 0); }
  private speak(id: string, e: Entity | null, o: any, key: string, res: () => void) {
    const a = this.a, side = o.prio !== undefined && o.prio < 2, r = this.find(id, o.es, e), es = o.es ?? r?.es ?? '', en = o.en ?? r?.en ?? '', same0 = !!r && (!o.es || o.es === r.es), est = same0 ? r!.dur : Math.max(r?.dur ?? 0, o.dur ?? clamp(.55 + es.length * .061, 1.1, 14)); if (es && o.subtitle !== false && a.c.settings.user.subtitles !== false) a.c.ui?.subtitle?.(e ? this.name(e) || (o.who ?? '') : o.who ?? '', es, en, est);
    const t: Talk = { s: null, e, r, id, ctx: 'story', story: true, side, end: this.time + est, lips: !!e, key, near: true, done: res }; this.active.push(t); if (!r || !a.ok) return; // no recording: the time of the line passes in silence, lips included
    const fx = r.fx || !o.fx || o.fx === 'none' ? undefined : o.fx, ear = a.space.ear, d = e ? Math.hypot(e.pos[0] - ear[0], e.pos[1] - ear[1], e.pos[2] - ear[2]) : 0, inEar = !e || (o.fx === 'phone' || r.fx === 'phone') && e !== a.c.player?.ent, v = e && ((e as any).vehicle ?? (e.kind === 'vehicle' ? e : null)), same = !!v && v === a.c.player?.vehicle; const po: PlayOpts = inEar || d > 60 ? { gain: dB(side ? -13 : fx === 'phone' || r.fx === 'phone' ? -9.5 : -8.5), flat: true } : { follow: e!, gain: dB(o.fx === 'mega' || r.fx === 'megaphone' ? -3 : -8), min: o.fx === 'mega' ? 9 : 3, max: 90 }; const s = a.voices.file(this.file(r, 5), { ...po, prio: 3, late: 8, fx, send: .55 }); s.dur = r.dur; if (same || inEar) s.own = true; if (same) s.clear = true; t.s = s; t.end = this.time + r.dur + 9; const until = this.time + est; s.onEnd = () => { if (!s.loading || this.time >= until) { this.drop(t); return; } /* never came: the words stay as long as they would have lasted */ t.s = null; t.end = until; }; this.said.set(id, this.time); const next = this.order[r.k + 1]; if (next && next.ctx === r.ctx) this.file(next, 0); const n2 = this.order[r.k + 2]; if (n2 && n2.ctx === r.ctx) this.file(n2, -.5);
  }
  stopLine(id?: string) { for (const t of [...this.active]) if (id ? t.id === id : t.story) this.end(t, .09); }
  private end(t: Talk, fade: number) { t.s?.stop(fade); if (t.s) t.s.onEnd = null; this.drop(t); }
  private drop(t: Talk) { const k = this.active.indexOf(t); if (k >= 0) this.active.splice(k, 1); if (t.lips && t.e) (t.e as any).speaking = 0; const f = t.done; t.done = undefined; f?.(); }

  update(dw: number) {
    this.time += dw; const u = this.a.core.f; let st = false; for (const t of [...this.active]) {
      if (t.story && !t.side) st = true; if (this.time > t.end || (t.e && (t.e as any).removed)) { this.end(t, .1); continue; } if (!t.lips || !t.e) continue; const s = t.s, h = t.e as any; if (h.alive === false && !t.story) { this.end(t, .08); continue; } let l = 0; if (s && s.k >= 0) l = clamp((u[OFF.v + s.k * SIZE.v + V.level] - .02) * 1.9, 0, 1); else if (!s) l = .3 + .55 * Math.abs(Math.sin(this.time * 9.3 + t.id.length) * Math.sin(this.time * 4.9)); else if (!s.loading && s.age > 0) l = .3 * Math.abs(Math.sin(this.time * 9.3)); h.speaking = l; }
    this.story = st; this.a.duckFor(st);
    // the set in a patrol car talks to itself; close by one hears it through the window
    if (dw > 0 && (this.police -= dw) <= 0) { this.police = 2.5; const ear = this.a.space.ear; let b: any = null, bd = 16; for (const v of (this.a.c.vehicles as any)?.all ?? []) { if (v.wreck || !(v.engineOn || v.siren) || !/police|patrul|serenaz/.test(String(v.spec?.cls ?? '') + (v.spec?.id ?? '') + (v.livery ?? ''))) continue; const d = Math.hypot(v.pos[0] - ear[0], v.pos[2] - ear[2]); if (d < bd) { bd = d; b = v; } } if (b) { const n = this.radio(this.by.has('dispatch') && this.a.voices.rng.bool(.4) ? 'dispatch' : 'police_radio', b, b === this.a.c.player?.vehicle ? 1.6 : 1); this.police = n + this.a.voices.rng.range(5, 17); } }
  }
  /** loudspeaker of a patrol car, helicopter, lifeguard */ megaphone(ctx: string, e: Entity) { const L = this.by.get(ctx)?.filter(r => r.fx === 'megaphone'); if (L?.length && this.a.voices.rng.bool(.5)) return this.bark(ctx, e, { force: true, say: this.a.voices.rng.pick(L).id }); return this.bark(ctx, e, { force: true, fx: 'mega' }); }
  /** voice out of a radio set at a point (patrol car, taxi) */ radio(ctx: string, e: Entity, vol = 1): number { const r = this.pick(ctx, e, false); if (!r || this.active.some(t => t.ctx === ctx)) return 0; this.said.set(r.id, this.time); const s = this.a.voices.file(this.file(r, 1), { follow: e, off: [.2, .95, .55], gain: dB(-17) * vol, min: 1.2, max: 22, prio: 1, late: 1.5, fx: r.fx === 'radio' ? undefined : 'radio' }); s.dur = r.dur; if ((e as any) === this.a.c.player?.vehicle) s.own = true; const t: Talk = { s, e, r, id: r.id, ctx, story: false, end: this.time + r.dur + 2, lips: false, key: 'radio' + e.id, near: false }; this.active.push(t); s.onEnd = () => this.drop(t); return r.dur; }
}
export type { V3Like };
