// Finds the best animation for a combat motion among whatever clips the character pipeline ships, by name first, then by tags. Returns null when there is nothing suitable (callers then use hands-only motion through Actor.hold).
import type { Actor, Ctx } from './types';
type Want = { names: RegExp[]; tags?: string[]; not?: RegExp };
const W = (tags: string | null, ...names: RegExp[]): Want => ({ names, tags: tags ? tags.split(' ') : undefined });
/** meaning → name patterns in order of preference, and tags as a last resort */
export const WANT: Record<string, Want> = {
  punch_l: W('punch left', /^(?:[mf]_)?(?:jab(?:_l)?|punch_left)$/, /punch_l/), punch_r: W('punch right', /^(?:[mf]_)?(?:cross(?:_r)?|punch_right)$/, /punch_r/), hook_l: W('punch hook left', /hook_l/), hook_r: W('punch hook right', /hook_r/, /hook/), uppercut: W('punch uppercut', /uppercut/), kick_front: W('kick', /kick_front/, /front_kick/, /kick_push/, /kick/), kick_low: W('kick low', /kick_low/, /low_kick/), shove: W('shove', /shove/, /push/), knee: W('knee', /knee_strike/, /knee/),
  block: W('block', /block_idle/, /guard_idle/, /block/, /guard/), fight_idle: W('fight idle', /fight_idle/, /combat_idle/, /boxing_idle/, /fight_stance/, /guard_idle/), dodge_b: W('dodge back', /dodge_b/), dodge_l: W('dodge left', /dodge_l/), dodge_r: W('dodge right', /dodge_r/),
  swing_1h_a: W('swing onehand', /swing_1h_a/, /swing_1h/, /slash/, /swing_r/), swing_1h_b: W('swing onehand', /swing_1h_b/, /backhand/, /swing_l/), swing_2h_a: W('swing twohand', /swing_2h_a/, /swing_2h/, /bat_swing/), swing_2h_b: W('swing twohand', /swing_2h_b/), swing_over: W('swing overhead', /swing_over/, /overhead/), stab: W('stab', /stab/, /thrust/),
  throw: W('throw', /throw_over/, /^._throw$/, /throw(?!_under)/), throw_under: W('throw underhand', /throw_under/), hit_head: W('hit head', /hit_head/, /react_head/), hit_body: W('hit body', /hit_body/, /hit_torso/, /hit_chest/, /hit_front/), hit_leg: W('hit leg', /hit_leg/), hit_arm: W('hit arm', /hit_arm/, /hit_shoulder/), stagger: W('stagger', /stagger_b/, /stagger/, /stumble/),
  hands_up: W('hands_up surrender', /hands_up/, /surrender/), kneel: W('kneel surrender', /kneel_hands_head/, /kneel_hands/, /kneel_surrender/), cuffed: W('cuffed', /cuffed/), cuff: W('cuff arrest', /cuff_other/, /arrest/, /cuff/), treat: W('treat medic', /treat_ground/, /treat/, /cpr/, /m_work_low/), cover_low: W('cover low', /cover_low/), cover_high_l: W('cover', /cover_high_l/), cover_high_r: W('cover', /cover_high_r/), aim_pistol: W('aim pistol', /aim_pistol/, /pistol_aim/), aim_rifle: W('aim rifle', /aim_rifle/, /rifle_aim/, /aim_long/), reload_pistol: W('reload pistol', /reload_pistol/, /pistol_reload/), reload_rifle: W('reload rifle', /reload_rifle/, /rifle_reload/),
  cpr: W('cpr', /cpr/), push: W('push cart', /push_cart_idle/, /walk_push/, /trolley_idle/), point: W('point', /point/),
  phone: W('phone talk', /cell_phone_talk/, /phone_talk/), phone_dial: W('phone text', /phone_text/), talk: W('talk neutral', /gestic_talk_neutral/), talk_angry: W('talk angry', /gestic_talk_angry/), listen: W('listen neutral', /gestic_listen_neutral/), note: W('documents write', /documents_note/), wave: W('wave', /wave_01/), look_around: W('idle fidget', /idle_look_around/), cower: W('cower', /cower/, /crouch_idle/), get_out: W('exit car', /exit_car/, /car_exit/), pick_up: W('pick up', /pick_up/, /pickup/), hose: W('work', /work_mid/), carry: W('carry', /carry_idle/, /trolley_idle/), stretcher: W('trolley', /trolley_idle/) };
export class Clips { private cache = new Map<string, string | null>(); private n = -1; constructor(private ctx: Ctx) { }
  find(a: { sex?: 'm' | 'f' }, key: string): string | null { const C = this.ctx.actors?.clips; if (!C?.size) return null; if (C.size !== this.n) { this.n = C.size; this.cache.clear(); } const sex = a.sex ?? 'm', k = sex + key; const c = this.cache.get(k); if (c !== undefined) return c; const r = this.search(C, sex, key); this.cache.set(k, r); return r; }
  private search(C: Map<string, any>, sex: string, key: string): string | null { // Exact authored names come before aliases. A loose /cross/ used to select sit_ground_cross for punch_r.
    if (C.has(sex + '_' + key)) return sex + '_' + key;
    if (C.has(key)) return key;
    const w = WANT[key]; const names = [...C.keys()]; const pick = (re: RegExp) => { const m = names.filter(n => re.test(n)); return m.find(n => n.startsWith(sex + '_')) ?? m.find(n => !/^[mf]_/.test(n)) ?? m[0]; }; if (!w) return pick(new RegExp(key)) ?? null; for (const re of w.names) { const r = pick(re); if (r) return r; } if (w.tags) { let best: string | null = null, bs = 0; for (const [n, m] of C) { const t: string[] = m?.tags ?? m?.meta?.tags ?? []; let s = 0; for (const q of w.tags) if (t.includes(q)) s++; if (s === w.tags.length && (n.startsWith(sex + '_') ? s + .5 : s) > bs) { bs = n.startsWith(sex + '_') ? s + .5 : s; best = n; } } return best; } return null; }
  dur(name: string): number { const m = this.ctx.actors?.clips.get(name); return m?.dur ?? m?.duration ?? (m?.frames ? m.frames / (m.fps ?? 30) : 1); }
  /** The runtime clip stores normalized seconds. Raw metadata uses frame indices. */
  event(name: string | null, key: string): number | undefined {
    const c = name ? this.ctx.actors?.clips.get(name) : null;
    if (!c) return;
    if (Array.isArray(c.events)) {
      const t = c.events.find((e: { name: string }) => e.name === key)?.t;
      if (Number.isFinite(t)) return t;
    }
    const mark = c.meta?.events?.[key] ?? c.events?.[key];
    const frame = Array.isArray(mark) ? mark[0] : mark;
    if (Number.isFinite(frame)) return frame / (c.fps || 30);
  }
  /** plays the motion if a clip exists; returns its length or 0 */
  play(a: Actor, key: string, o: { fade?: number; speed?: number; loop?: boolean; upper?: boolean; root?: 'none' | 'move' | 'offset'; weight?: number; onEnd?(): void } = {}): number { const c = this.find(a, key); if (!c) return 0; a.play({ clip: c, fade: .12, ...o }); return this.dur(c) / (o.speed ?? 1); }
}
