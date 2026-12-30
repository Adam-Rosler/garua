// Spoken lines: voice (audio.line), lips, gestures, gaze and subtitles. Lines come from story/lines.json (compiled from the screenplay by tools/game/lines.mjs).
import type { Actor, Entity } from '../core/types'; import type { Game } from './game'; import type { L } from './types'; import { Flow, quiet } from './flow'; import { clamp } from '../core/math'; import LINES from './story/lines.json'; import BLOCKS from './story/blocks.json'; import CAST from './story/cast.json';
export interface Line { id: string; who: string; es: string; en: string; mood: string }
export const lines = new Map<string, Line>((LINES as Line[]).map(l => [l.id, l])); export const blocks = BLOCKS as unknown as Record<string, string[]>;
const who = CAST as unknown as Record<string, { name: string; color?: string }>;
export const speakerName = (id: string) => who[id]?.name ?? id;
export type Fx = 'none' | 'phone' | 'radio' | 'megaphone' | 'pa';
export interface SayOpt { fx?: Fx; /** silence between lines */ gap?: number; /** who embodies a speaker */ body?: (speaker: string) => Entity | null | undefined; onLine?: (l: Line, e: Entity | null, dur: number) => void; /** the player may skip single lines (cutscenes) */ skippable?: boolean; gestures?: boolean; prio?: number; /** other names for speakers: strangers introduce themselves */ names?: Record<string, string>; /** speak(): the recording of these words, see live/spoken.ts */ id?: string }
/** seconds a line needs when there is no recording */
export const readTime = (l: L) => clamp(.55 + l.es.length * .061, 1.1, 14);

type Style = 'neutral' | 'relaxed' | 'excited' | 'angry' | 'nervous' | 'sad' | 'cool' | 'self_assured'; export type Face = 'neutral' | 'happy' | 'smile' | 'sad' | 'angry' | 'scared' | 'surprised';
const S = (st: Style, fc: Face, moods: string) => moods.split(' ').map(m => [m, [st, fc]] as [string, [Style, Face]]);
const MOODS = new Map<string, [Style, Face]>([
  ...S('relaxed', 'smile', 'warm soft kind tender sweet friendly smiling cheerful_low touched moved polite calm_warm'), ...S('relaxed', 'neutral', 'calm neutral nostalgic quiet thoughtful careful reading whispering low'), ...S('excited', 'happy', 'cheerful glad delighted proud triumphant hopeful amused laughing charming innocent greedy realizing'), ...S('excited', 'surprised', 'amazed surprised awed incredulous alert'),
  ...S('angry', 'angry', 'outraged furious sharp hard shouting exasperated annoyed impatient bitter indignant'), ...S('nervous', 'scared', 'nervous scared alarmed worried panicked uneasy hurried embarrassed shaken wary tense breathless desperate anxious doubtful confused faint queasy improvising defensive'), ...S('sad', 'sad', 'sad tired broken ashamed weary weak grave pained hurt resigned upset solemn drunk'),
  ...S('cool', 'neutral', 'dry wry teasing sly silky oily cold deadpan bored suspicious knowing conspiratorial gruff'), ...S('self_assured', 'neutral', 'firm focused serious precise instructive dignified commanding phone radio megaphone')]);
export const styleOf = (mood: string): [Style, Face] => MOODS.get(mood) ?? ['neutral', 'neutral'];
const TALK: Record<Style, string[]> = { neutral: ['talk_neutral_01', 'talk_neutral_02', 'talk_neutral_05'], relaxed: ['talk_relaxed_01', 'talk_neutral_01'], excited: ['talk_excited_01'], angry: ['talk_angry_01'], nervous: ['talk_nervous_01'], sad: ['talk_sad_01'], cool: ['talk_cool', 'talk_neutral_05'], self_assured: ['talk_self_assured_01'] };
const LISTEN: Record<Style, string> = { neutral: 'listen_neutral_01', relaxed: 'listen_relaxed_01', excited: 'listen_excited_01', angry: 'listen_angry_01', nervous: 'listen_nervous_01', sad: 'listen_sad_01', cool: 'listen_neutral_01', self_assured: 'listen_neutral_01' };

export class Dialog {
  /** what is being said right now (camera and gaze follow it) */ now: { line: Line; ent: Entity | null; t: number; dur: number } | null = null; private barkI = new Map<string, number>(); private barkT = new Map<string, number>(); /** speeds up everything in automated tests */ fast = 1; /** ids spoken in this session, for tests */ log: string[] = [];
  constructor(private g: Game) { }
  /** ids for a block, a single line id, or [] */ ids(ref: string): string[] { return blocks[ref] ?? (lines.has(ref) ? [ref] : []); }
  has(ref: string) { return !!blocks[ref] || lines.has(ref); } speaker(id: string) { return lines.get(id)?.who ?? ''; }
  /** play a block (or one line) from start to end */
  async say(f: Flow, ref: string, o: SayOpt = {}): Promise<void> { const ids = this.ids(ref); if (!ids.length) { console.warn('[dialog] unknown block', ref); return; } for (let i = 0; i < ids.length; i++) { await this.line(f, lines.get(ids[i])!, o); if (i < ids.length - 1) await f.sleep((o.gap ?? .16) / this.fast); } }
  /** ad-hoc text (life-model people, shopkeepers): silent unless `o.id` names its recording */
  async speak(f: Flow, e: Entity | null, name: string, t: L, o: SayOpt = {}) { const r0 = o.id ? lines.get(o.id) : undefined, r = r0 && this.g.guise?.mute(r0.who) ? undefined : r0; await this.line(f, { id: r?.id ?? '', who: r?.who ?? '', es: t.es, en: t.en, mood: 'neutral' }, { ...o, ...(r && !e && !o.fx ? { fx: 'none' as Fx } : {}), body: () => e }, name); }
  async line(parent: Flow, l: Line, o: SayOpt = {}, name?: string): Promise<void> {
    /* words recorded by Maca or Teo while somebody else is being played: they stay unsaid, a nod answers */
    if (l.who && this.g.guise?.mute(l.who)) { await parent.run('nod ' + l.id, async f => { this.log.push('nod:' + l.id); const a = this.g.ctx.player?.ent; if (a && !a.seat && !a.ragdoll) a.play?.({ clip: 'nod', upper: true, loop: false, fade: .25 }); await f.sleep((l.es.length > 24 ? .75 : .5) / this.fast); }); return; }
    await parent.run('line ' + (l.id || l.es.slice(0, 20)), async f => {
      const ctx = this.g.ctx, e = (o.body?.(l.who) ?? null) as Entity | null, est = readTime(l) / this.fast; const me = { line: l, ent: e, t: 0, dur: est }; this.now = me; f.defer(() => { if (this.now === me) this.now = null; }); if (l.id) this.log.push(l.id);
      const far = !e || e === this.g.ctx.player?.ent ? false : Math.hypot(e.pos[0] - ctx.view.pos[0], e.pos[2] - ctx.view.pos[2]) > 45; const fx: Fx = o.fx ?? (l.mood === 'megaphone' ? 'megaphone' : l.mood === 'radio' ? 'radio' : l.mood === 'phone' || (!e && l.id && !['hernando', 'ursula'].includes(l.who)) || far ? 'phone' : (l.who === 'hernando' || l.who === 'ursula') && !e ? 'radio' : 'none');
      const w = who[l.who]; this.g.hud.speech(name ?? o.names?.[l.who] ?? w?.name ?? l.who, l, est, w?.color); o.onLine?.(l, e, est); const [st, face] = styleOf(l.mood); const a = e as Actor | null; const human = !!a && (a.kind === 'ped' || a.kind === 'player') && typeof a.play === 'function';
      if (human) { const seated = !!a!.seat || !!(a as any).sitting; a!.expression = face === 'neutral' ? undefined : face; if (o.gestures !== false && !seated && !a!.ragdoll && Math.abs(a!.gait?.speed ?? 0) < .4) { const c = TALK[st], clip = `${a!.sex}_gestic_${c[(l.es.length + l.who.length) % c.length]}`; a!.play({ clip, upper: true, fade: .35, loop: true }); f.defer(() => { a!.stop?.(clip, .45); }); } f.defer(() => { a!.expression = undefined; a!.speaking = 0; }); }
      let done = false, silent = !l.id || !ctx.audio?.line, t = 0; if (!silent) { try { const h: any = ctx.audio!.line(l.id, e ?? undefined, { fx: fx === 'none' ? undefined : fx === 'megaphone' || fx === 'pa' ? 'mega' : fx, who: l.who, es: l.es, en: l.en, dur: est, prio: o.prio ?? 5, subtitle: false }); Promise.resolve(h).then(() => { done = true; }, () => { done = true; silent = true; }); f.defer(() => { if (!done) (ctx.audio as any)?.stopLine?.(l.id); }); } catch { silent = true; } }
      await f.poll(dt => {
        t += dt; me.t = t; if (o.skippable && t > .25 && (ctx.input?.pressed?.('jump') || ctx.input?.pressed?.('use'))) { this.g.hud.hush(); return true; }
        if (done && !silent && t < Math.min(.4, est * .3)) silent = true;                       // resolved at once: nothing recorded yet
        if (silent && human) { const k = clamp(1 - t / est, 0, 1); a!.speaking = k > .04 ? .25 + .5 * Math.abs(Math.sin(t * 11.3) * Math.sin(t * 4.1 + l.es.length)) : 0; }
        return silent || this.fast > 1 ? t >= est : done || t > est * 3 + 5; // fast: only test robots, they do not wait for the recording
      }, 'line');
    });
  }
  /** a comment on the side: next unused line of the block, never over another line; true when it was said */
  bark(f: Flow, ref: string, o: SayOpt & { every?: number; force?: boolean } = {}): boolean { if (!f.alive || (this.now && !o.force)) return false; const now = this.g.time, last = this.barkT.get(ref) ?? -1e9; if (now - last < (o.every ?? 12)) return false; const ids = this.ids(ref); if (!ids.length) return false; const i = this.barkI.get(ref) ?? 0; if (this.g.guise?.mute(lines.get(ids[i % ids.length])?.who ?? '')) return false; this.barkI.set(ref, i + 1); this.barkT.set(ref, now); quiet(this.line(f, lines.get(ids[i % ids.length])!, o)); return true; }
  resetBarks(prefix: string) { for (const k of [...this.barkI.keys()]) if (k.startsWith(prefix)) { this.barkI.delete(k); this.barkT.delete(k); } }
  /** listeners react to the tone of the speaker */ listenClip(a: Actor, mood: string) { return `${a.sex}_gestic_${LISTEN[styleOf(mood)[0]]}`; }
}
