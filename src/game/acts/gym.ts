// Fierro Vivo: Maritza and three stations (bench, bag, treadmill). What is trained stays: wind, grip, punch. And at dawn, on the Malecón, the Invencibles: five ladies, one loudspeaker, no mercy.
import { Cancelled } from '../flow';
import type { Actor } from '../../core/types'; import type { Action } from '../../core/input'; import type { Game } from '../game'; import type { ActDef, Spot } from './index'; import type { Scr } from '../script'; import type { Body } from '../cast'; import type { L, P3, Who } from '../types'; import { clamp, damp, lerp } from '../../core/math'; import { quat } from '../../core/math'; import { T, ahead, d2, floorAt, yawTo } from '../util'; import { Points, award, medalOf, some } from './common'; import { barbell, gallows, thing, type Thing } from './shapes'; import { Keys, el, hasDom, key, style } from '../minis'; import { clearing, indoor } from '../rooms'; import { FESTEJO, copySteps, type Phrase } from './steps';

// ---------------------------------------------------------------- what training changes
export interface Fit { arms: number; fists: number; legs: number } export type Part = keyof Fit; const PARTS: Part[] = ['arms', 'fists', 'legs'], STEP = [1, 2, 4, 6, 9]; const lvl = (n: number) => STEP.filter(v => n >= v).length;
/** sessions of every part and lead; levels 0..5 come from them */ const book = (g: Game): Record<Who, Fit> => g.flags.fit ??= { maca: { arms: 0, fists: 0, legs: 0 }, teo: { arms: 0, fists: 0, legs: 0 } };
export const fit = (g: Game, who: Who = g.who): Fit => { const b = book(g)[who]; return { arms: lvl(b.arms), fists: lvl(b.fists), legs: lvl(b.legs) }; };
const raw = new WeakMap<object, any>();
/** wind, legs, grip and punch of both leads as they are now; cheap, called twice a second */
export function fitness(g: Game) { if (!g.flags.fit) return; const P: any = g.ctx.player; for (const who of ['maca', 'teo'] as Who[]) { const m = P?.leads?.spec?.(who)?.move; if (!m) continue; let b = raw.get(m); if (!b) raw.set(m, b = { stamina: m.stamina, sprint: m.sprint, agility: m.agility }); const f = fit(g, who); m.stamina = b.stamina * (1 + .1 * f.legs); if (b.sprint) m.sprint = b.sprint * (1 + .012 * f.legs); if (b.agility) m.agility = b.agility * (1 + .03 * f.arms); } const e: any = P?.ent; if (e) { const f = fit(g); e.punch = 1 + .07 * f.fists + .03 * f.arms; } }
const mem = (g: Game) => g.acts.data.gym ??= { day: {}, met: {}, w: 0, run: 0 };
/** one session of a part: counts once a day. Returns the new level if it went up */
function trained(g: Game, part: Part, q: number): number { const D = mem(g), k = g.who + part, first = D.day[k] !== g.clock.day; g.stat('gym', 1); if (!first || q < .4) return 0; D.day[k] = g.clock.day; const b = book(g)[g.who], old = lvl(b[part]); b[part]++; fitness(g); const n = lvl(b[part]); return n > old ? n : 0; }
const WORD: Record<Part, L> = { arms: T('Fuerza', 'Strength'), fists: T('Puños', 'Fists'), legs: T('Aire', 'Wind') };

// ---------------------------------------------------------------- the place
interface Pose { p: P3; yaw: number } interface Hall { real: boolean; door: P3; yaw: number; mid: P3; tread: Pose | null; own: boolean }
const loc = (q: Pose, x: number, y: number, z: number): P3 => { const s = Math.sin(q.yaw), c = Math.cos(q.yaw); return [q.p[0] + s * z + c * x, q.p[1] + y, q.p[2] + c * z - s * x]; };
const pose = (g: Game, a: Actor, p: P3, yaw: number, q?: number[]) => { const A: any = a, o = a.pos as number[]; for (let i = 0; i < 3; i++) o[i] = p[i]; a.yaw = yaw; if (A.vel) A.vel[0] = A.vel[1] = A.vel[2] = 0; const r = q ?? [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]; for (let i = 0; i < 4; i++) A.quat[i] = r[i]; g.ctx.ents.moved(a); };
/** hands and feet belong to the exercise from here on */
function claim(s: Scr, why: string) { const P: any = s.ctx.player, A: any = s.me; s.g.ctx.combat && (s.ctx.combat as any).holster?.(s.me, true); P.puppet?.(true); P.lock?.(why); s.f.defer(() => { A.ikL = A.ikR = A.ikFootL = A.ikFootR = A.lookAt = null; A.sitting = false; A.seatH = undefined; A.gait.speed = A.gait.crouch = 0; A.stop?.(undefined, .2); P.puppet?.(false); P.unlock?.(why); }); }
async function hall(s: Scr): Promise<Hall> {
  const g = s.g, D = g.places.at('gym'), R = await indoor(g, g.places.bldg('gym'), 0, D), t = R.list.filter(x => x.type === 'exercise' && /tread|^$/.test(x.role ?? '')).sort((a, b) => d2(a.pos, D.p) - d2(b.pos, D.p))[0]; const door: P3 = [D.p[0], D.p[1], D.p[2]];
  if (t) return { real: true, own: false, door, yaw: D.yaw, mid: [t.pos[0], floorAt(g.ctx, ...([t.pos[0], t.pos[2]] as [number, number]), t.pos[1] - .2), t.pos[2]], tread: { p: t.pos, yaw: t.yaw } };
  const q = R.list.find(x => x.type === 'reception' || x.type === 'counter' || x.type === 'queue'); if (q) return { real: true, own: true, door, yaw: D.yaw, mid: q.pos, tread: null }; return { real: false, own: true, door, yaw: D.yaw, mid: s.at(door, D.yaw, -3.1, 1.5), tread: null };
}
/** free floor for a machine; in front of the door when the room is full */
const room = (s: Scr, H: Hall, w: number, d: number): Pose => { const q = clearing(s.g, H.mid, w, d, { r: H.real ? 11 : 9, yaw: H.yaw, ok: H.real ? undefined : p => d2(p, H.door) > 2.2 }); return q ? { p: q.pos, yaw: q.yaw } : { p: H.real ? s.at(H.mid, H.yaw, 1.6, 0) : s.at(H.door, H.yaw, -3.4, 2.4), yaw: H.yaw + Math.PI / 2 }; };

// ---------------------------------------------------------------- bench press
const KG = [40, 60, 80, 100, 120];
const LV = `.g-lv{width:40rem}.g-lv .rp{display:flex;gap:.45rem;justify-content:center;margin-bottom:1rem}.g-lv .rp i{width:2.6rem;height:.55rem;background:rgb(236 226 204/.22);transform:skewX(-20deg)}.g-lv .rp i.on{background:#f2a900}.g-lv .rp i.lo{background:rgb(236 226 204/.7)}.g-lv .tb{position:relative;height:2.2rem;border-radius:1.1rem;background:linear-gradient(rgb(160 190 40/.55),rgb(95 125 20/.75));box-shadow:inset 0 .2rem .5rem rgb(255 255 255/.35),inset 0 -.3rem .6rem rgb(0 0 0/.45),0 0 0 .25rem rgb(8 21 23/.8);overflow:hidden}.g-lv .tb u{position:absolute;top:0;bottom:0;width:.16rem;background:rgb(8 21 23/.7)}.g-lv .tb b{position:absolute;top:.25rem;width:4.4rem;height:1.3rem;margin-left:-2.2rem;border-radius:.8rem;background:rgb(246 255 214/.82);box-shadow:inset 0 -.25rem .5rem rgb(90 120 20/.5)}.g-lv.bad .tb{background:linear-gradient(rgb(234 90 67/.7),rgb(140 35 25/.8))}.g-lv .ks{display:flex;justify-content:space-between;margin-top:1rem}.g-lv .ks span{display:inline-flex;gap:.7rem;align-items:center}`;
/** builder's level: the bubble shows how crooked the bar is */
class Level { private r: HTMLElement | null = null; private b!: HTMLElement; private pips: HTMLElement[] = []; constructor(s: Scr, need: number) { if (!hasDom()) return; style(LV, 'g-lv'); this.pips = Array.from({ length: need }, () => el('i')); this.b = el('b'); const L = el('u'), R = el('u'); L.style.left = '38%'; R.style.left = '62%'; this.r = el('div', 'g-mini g-lv', el('div', 'rp', ...this.pips), el('div', 'tb', L, R, this.b), el('div', 'ks', el('span', '', key(s.g, 'left'), key(s.g, 'right'), s.g.hud.t(T('Nivelar', 'Level it'))), el('span', '', key(s.g, 'jump'), s.g.hud.t(T('Empujar', 'Push'))))); s.g.hud.mini('level', this.r); s.f.defer(() => s.g.hud.mini(null, this.r!)); }
  set(tilt: number, reps: number, clean: boolean[]) { if (!this.r) return; this.b.style.left = `${50 - clamp(tilt, -1, 1) * 44}%`; this.r.classList.toggle('bad', Math.abs(tilt) > .62); this.pips.forEach((p, i) => { p.className = i < reps ? clean[i] ? 'on' : 'lo' : ''; }); } }
export interface Lift { reps: number; clean: number; saved: boolean }
/** the bar as numbers, without a body: tests use it too. push: −1..1 side = correcting hand (+ = right) */
export class BarSim { h = 1; v = 0; tilt = 0; tv = 0; tired = 0; reps = 0; clean: boolean[] = []; up = false; stuck = 0; hard = false; fail = false; private t = Math.random() * 90; private worst = 0; private drop = 0; private hold = 0; constructor(private load: number, private need: number) { }
  step(dt: number, push: boolean, side: number): 'touch' | 'rep' | 'bounce' | null {
    if (this.fail || this.reps >= this.need) return null; this.t += dt; const W = this.load, F = (1.16 - .5 * this.tired) / (.5 + .62 * W), stick = 1 - .42 * Math.exp(-(((this.h - .42) / .16) ** 2)); let to = push ? (F * 1.75 - .72) * stick : -.72 - .25 * W; if (this.h >= 1 && !push) to = -.72; this.v = damp(this.v, to, push ? 7 : 5, dt); const old = this.v; this.h += this.v * dt; let ev: any = null;
    if (push) { this.tired = Math.min(1, this.tired + dt * (.05 + .075 * W)); this.hold += dt; } else { this.tired = Math.max(0, this.tired - dt * (this.h > .96 ? .05 : .012)); this.hold = 0; }
    if (this.h <= 0) { this.h = 0; if (!this.up) { this.up = true; const b = old < -.88; if (b) { this.hard = true; ev = 'bounce'; } else ev = 'touch'; this.drop = old; } this.v = Math.max(this.v, 0); } else if (this.h >= 1) { this.h = 1; if (this.up) { this.up = false; this.reps++; this.clean.push(!this.hard && this.worst < .6); this.hard = false; this.worst = 0; ev = 'rep'; } this.v = Math.min(this.v, 0); }
    const n = Math.sin(this.t * 1.9) + Math.sin(this.t * 3.7 + 1.3) * .8 + Math.sin(this.t * .83 + 4) * .7, wob = (.55 + 1.35 * this.tired) * (.45 + W) * (push ? 1 : .6); this.tv += (n * wob * .9 + this.tilt * 1.5 + side * 5.2) * dt; this.tv *= Math.exp(-2.4 * dt); this.tilt += this.tv * dt; this.worst = Math.max(this.worst, Math.abs(this.tilt)); if (Math.abs(this.tilt) > 1) this.fail = true;
    this.stuck = push && this.h > .02 && this.h < .97 && Math.abs(this.v) < .09 ? this.stuck + dt : Math.max(0, this.stuck - dt); if (this.stuck > 3.2 || push && this.up && this.h <= 0 && this.hold > 3.2 && this.v <= .01) this.fail = true; return ev;
  } }
async function bench(s: Scr, H: Hall, mz: Body, kg: number, need = 8): Promise<Lift> {
  const g = s.g, c = s.ctx, I = c.input, A: any = s.me; let out: Lift = { reps: 0, clean: 0, saved: false }; await s.f.run('bench', async f => {
    const q = s.on(f), B = room(q, H, 2.5, 3), N = await g.props.parts('bench_press'), own: Thing[] = []; f.defer(() => own.forEach(t => t.remove())); const yq = quat.euler([0, 0, 0, 1], B.yaw, 0, 0); if (N) { for (const k in N) if (k !== 'barbell') own.push(thing(g, N[k].h, loc(B, N[k].at[0], N[k].at[1], N[k].at[2]), yq)); } else q.prop('bench_press', B.p, B.yaw, { own: true, solid: false }); const bar = thing(g, barbell(g, kg), loc(B, 0, 1.008, -.56), yq); own.push(bar);
    claim(q, 'bench'); const f3 = [Math.sin(B.yaw), 0, Math.cos(B.yaw)], lie = quat.basis([0, 0, 0, 1], [-f3[2], 0, f3[0]], [-f3[0], 0, -f3[2]], [0, 1, 0]) as number[]; const root = loc(B, 0, .44, .42); A.stop?.(undefined, 0); A.sitting = true; A.play({ clip: `${A.sex}_sit_chair_idle_neutral_01`, loop: true, fade: 0 }); const seat = [0, 0, 0], hips = [0, 0, 0]; let n = 0;
    /** the hips lie on the pad wherever the clip has them */ const down = () => { const w = loc(B, 0, .44 + .115, .3); if (n++ > 1 && A.bonePos?.('hips', hips)) for (let i = 0; i < 3; i++) seat[i] += clamp(w[i] - hips[i], -.4, .4) * (n < 12 ? .8 : .1); pose(g, A, [root[0] + seat[0], root[1] + seat[1], root[2] + seat[2]], B.yaw, lie); A.ikFootL = loc(B, .3, .09, .74); A.ikFootR = loc(B, -.3, .09, .74); };
    mz.a.stop?.(undefined, 0); mz.put(loc(B, .12, 0, -1.28), B.yaw); mz.gaze(null); mz.a.lookAt = loc(B, 0, .8, -.2); const S = new BarSim(kg / (56 + fit(g).arms * 15 + (g.who === 'teo' ? 9 : 0)), need), lv = new Level(q, need), M: any = mz.a; f.defer(() => { M.ikL = M.ikR = M.lookAt = null; }); f.defer(q.cine.take()); const eye = loc(B, 1.75, 1.02, 1.5), aim = loc(B, 0, .8, -.22); q.cine.shot({ from: () => eye, look: () => aim, fov: 38, clear: H.real, hand: .3 }); let go = false, grab = 0, bot: { p: boolean; s: number } | null = null, breath = 0, t = 0;
    const rest = loc(B, 0, 1.008, -.56); const hand = (x: number, y: number, z: number, r: number) => loc(B, x * Math.cos(r), y + x * Math.sin(r), z);
    f.every(dt => {
      down(); t += dt; if (go && !S.fail && S.reps < need) { const p = bot ? bot.p : I.held('jump') || I.held('use') || I.held('fire'), k = bot ? bot.s : I.axis('left', 'right'), ev = S.step(dt, p, k); breath -= dt; if (p && breath <= 0 && S.v > 0) { breath = 1.9; q.sfx(A.sex === 'f' ? 'effort_f' : 'effort_m', A.pos, { gain: .35 + S.tired * .4, pitch: 1.04 }); } if (ev === 'rep') { q.sfx('gym_plates', bar.pos, { gain: .5 }); q.talkOver('gy_n' + Math.min(10, S.reps)); } else if (ev === 'bounce') { q.sfx('gym_plates', bar.pos, { gain: .7 }); q.bark('gy_bench_bounce', 9); } else if (Math.abs(S.tilt) > .58) q.bark('gy_bench_tilt', 7); else if (S.stuck > .9) q.bark('gy_bench_slow', 6); }
      const over = S.fail || S.reps >= need || !go; grab = damp(grab, S.fail ? 1 : 0, 5, dt); lv.set(S.tilt, S.reps, S.clean); const h = S.h, r = -S.tilt * .17, y = .72 + h * .47, z = lerp(-.02, -.13, h); const back = go && !over ? 0 : clamp(go ? (t - endT) / 1.1 : 1 - t / .9, 0, 1), P = hand(0, lerp(y, 1.008, back), lerp(z, -.56, back), 0); const R = quat.euler([0, 0, 0, 1], B.yaw, 0, r * (1 - back)); bar.set(P, R); const Y = lerp(y, 1.008, back), Z = lerp(z, -.56, back), rr = r * (1 - back); A.ikL = hand(.41, Y - .01, Z, rr); A.ikR = hand(-.41, Y - .01, Z, rr); if (!over) endT = t; if (grab > .05 || back > .2 && go) { M.ikL = hand(-.2, Y + .01, Z, rr); M.ikR = hand(.2, Y + .01, Z, rr); } else M.ikL = M.ikR = null; A.lookAt = [P[0], P[1] + .3, P[2]]; }); let endT = 0; void rest;
    q.goal('Mantén Espacio para empujar y suelta para bajar. A/D: que no se ladee', 'Hold Space to push, let go to lower. A/D: keep the bar level'); await s.black(false, .5); q.talkOver('gy_bench_in'); await q.wait(1); go = true; t = 0;
    const tick = () => { bot = { p: S.up || S.h < .02, s: clamp(-S.tilt * 2.6 - S.tv * 1.1, -1, 1) }; }; await f.step('bench', f.until(() => S.fail || S.reps >= need, 'bench'), { do: 'script', tick }); q.goal(null, ''); out = { reps: S.reps, clean: S.clean.filter(Boolean).length, saved: S.fail }; if (S.fail) { q.sfx('gym_plates', bar.pos); q.talkOver(some(g, 'gy_bench_saved')); } await q.wait(1.9);
  }); return out;
}

// ---------------------------------------------------------------- heavy bag
type Blow = 'jab' | 'cross' | 'hook' | 'kick' | 'duck'; const BK: Record<Blow, Action> = { jab: 'left', cross: 'right', hook: 'fwd', kick: 'back', duck: 'jump' }, CLIP: Record<Blow, [string, number, number, number]> = { jab: ['jab_l', .2, 1.05, .15], cross: ['punch_r', .27, 1.7, -.2], hook: ['hook_l', .33, 1.2, -1.25], kick: ['kick_low', .37, 2, .9], duck: ['dodge_b', .3, 0, 0] };
/** the calls of the trainer, line by line in the screenplay, with what they mean */
const CALLS: [string, Blow[]][][] = [[['c_12', ['jab', 'cross']], ['c_1', ['jab']], ['c_112', ['jab', 'jab', 'cross']], ['c_123', ['jab', 'cross', 'hook']], ['c_1k', ['jab', 'kick']]], [['c_121', ['jab', 'cross', 'jab']], ['c_12k', ['jab', 'cross', 'kick']], ['c_d12', ['duck', 'jab', 'cross']], ['c_2k3', ['cross', 'kick', 'hook']], ['c_123', ['jab', 'cross', 'hook']], ['c_112', ['jab', 'jab', 'cross']]], [['c_1232', ['jab', 'cross', 'hook', 'cross']], ['c_d3', ['duck', 'hook']], ['c_12k', ['jab', 'cross', 'kick']], ['c_1123k', ['jab', 'jab', 'cross', 'hook', 'kick']], ['c_d12', ['duck', 'jab', 'cross']], ['c_1232', ['jab', 'cross', 'hook', 'cross']]]];
async function bag(s: Scr, H: Hall, mz: Body): Promise<number> {
  const g = s.g, c = s.ctx, I = c.input, A: any = s.me; let good = 0, all = 0; await s.f.run('bag', async f => {
    const q = s.on(f), B = room(q, H, 2.4, 3.3), F: Pose = { p: loc(B, 0, 0, -.55), yaw: B.yaw }, up = loc(F, 0, 2.34, 0), yq = quat.euler([0, 0, 0, 1], F.yaw, 0, 0), own = [thing(g, gallows(g), F.p, yq)]; f.defer(() => own.forEach(t => t.remove())); const N = await g.props.parts('punching_bag'); let sack: Thing | null = null; if (N) for (const k in N) { const t = thing(g, N[k].h, up, yq); own.push(t); if (k === 'bag') sack = t; } else q.prop('punching_bag', up, F.yaw, { own: true, solid: false });
    claim(q, 'bag'); const me = loc(F, .06, 0, .86), my = F.yaw + Math.PI; mz.put(loc(F, 1.25, 0, .35), yawTo(loc(F, 1.25, 0, .35), me)); mz.a.play({ clip: 'clap', loop: false, upper: true }); mz.gaze(A); let th = [0, 0], tv = [0, 0], busy = 0, t = 0; const pend: { t: number; b: Blow }[] = []; const guard = () => A.play({ clip: 'block_idle', loop: true, fade: .18 }); guard(); f.defer(() => A.stop?.('block_idle', .2)); f.defer(q.cine.take()); const eye = loc(F, -1.95, 1.5, 1.75), aim = loc(F, .1, 1.2, .4); q.cine.shot({ from: () => eye, look: () => aim, fov: 42, clear: H.real, hand: .4 });
    const hit = (b: Blow) => { const [, , k, side] = CLIP[b]; if (!k) return; const s0 = Math.sin(side), c0 = Math.cos(side); tv[0] -= c0 * k * (1 + .08 * fit(g).fists); tv[1] += s0 * k; q.sfx(b === 'kick' ? 'kick' : 'punch', loc(F, 0, 1.3, .15), { gain: .8, pitch: .86 + Math.random() * .1 }); c.fx?.burst?.('dust_impact', loc(F, 0, b === 'kick' ? .7 : 1.4, .18), { n: 3, scale: .22 } as any); (q.ctx.camera as any)?.shake?.(.05 * k, .14); };
    const throwIt = (b: Blow) => { const [clip, at] = CLIP[b]; A.play({ clip, loop: false, fade: .05, speed: 1.15 }); busy = b === 'duck' ? .42 : at + .1; pend.push({ t: at / 1.15, b }); g.after(at + .32, () => { if (f.alive && busy <= 0) guard(); }); q.sfx(b === 'duck' ? 'whoosh' : 'punch_whoosh', A.pos, { gain: .35 }); };
    f.every(dt => { t += dt; busy -= dt; pose(g, A, [me[0], me[1], me[2]], my); for (let i = pend.length - 1; i >= 0; i--) if ((pend[i].t -= dt) <= 0) { hit(pend[i].b); pend.splice(i, 1); } for (const i of [0, 1]) { tv[i] += (-6.2 * th[i] - .85 * tv[i]) * dt; th[i] += tv[i] * dt; } if (th[0] > .16) { th[0] = .16; tv[0] *= -.3; } sack?.set([up[0], up[1] - .045, up[2]], quat.mul([0, 0, 0, 1], yq as any, quat.euler([0, 0, 0, 1], 0, -th[0], th[1]) as any)); });
    const keys = new Keys(q, 'bag'), pts = new Points(q, T('Golpes limpios', 'Clean hits')); await s.black(false, .5); q.goal('A izquierda, D derecha, W gancho, S patada, Espacio esquivar', 'A left, D right, W hook, S kick, Space duck'); await q.say('gy_bag_in');
    for (let r = 0; r < CALLS.length; r++) { if (r) { await q.wait(.6); await q.say('gy_bag_round' + (r + 1)); await q.wait(.5); } const list = CALLS[r].slice(); if (r) for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
      for (const [ref, L] of list) { keys.size(L.length); keys.text(null); L.forEach((b, i) => keys.set(i, r === 0 ? BK[b] : null, i ? '' : 'on')); q.talkOver('gy_' + ref); let i = 0, left = [1.6, 1.25, .95][r] + L.length * [.8, .62, .52][r], bad = false, bt = .5; mz.a.play({ clip: 'clap', loop: false, upper: true, fade: .15 }); let auto: Blow | null = null;
        await f.step('combo', f.poll(dt => { left -= dt; let got: Blow | null = auto; auto = null; if (busy <= 0) for (const b in BK) if (I.pressed(BK[b as Blow])) got = b as Blow; if (got && busy <= 0) { throwIt(got); const ok = got === L[i]; all++; if (ok) { good++; pts.set(good); } else { bad = true; q.bark('gy_bag_bad', 5); } keys.set(i, BK[L[i]], ok ? 'ok' : 'bad'); i++; if (i < L.length) keys.set(i, r === 0 ? BK[L[i]] : null, 'on'); } if (left <= 0 && i < L.length) { all += L.length - i; for (; i < L.length; i++) keys.set(i, BK[L[i]], 'bad'); bad = true; q.bark('gy_bag_slow', 7); } return i >= L.length ? { bad } : false; }, 'combo'), { do: 'script', tick: dt => { if ((bt -= dt) < 0 && busy <= 0 && i < L.length) { auto = Math.random() < .93 ? L[i] : 'jab'; bt = .08; } } }); await q.wait(.5); if (!bad && L.length > 2) q.bark('gy_bag_good', 8); await q.wait([.75, .5, .35][r]); } }
    q.goal(null, ''); keys.size(0); await q.wait(.4);
  }); return all ? good / all : 0;
}

// ---------------------------------------------------------------- treadmill
const PACE = [{ v: [2.1, 3], sec: 50 }, { v: [2.7, 3.9], sec: 60 }, { v: [3.2, 4.9], sec: 70 }], CON = `.g-tm{width:44rem}.g-tm .bt{position:relative;height:1.3rem;margin:1rem 0;background:repeating-linear-gradient(90deg,rgb(8 21 23/.85) 0 1.4rem,rgb(30 44 46/.85) 1.4rem 1.6rem);background-position-x:var(--b,0)}.g-tm .bt u{position:absolute;top:-.3rem;bottom:-.3rem;left:38%;width:24%;box-shadow:inset 0 0 0 .16rem rgb(242 169 0/.8)}.g-tm .bt b{position:absolute;top:-.6rem;bottom:-.6rem;width:1rem;margin-left:-.5rem;background:#fff6df;transform:skewX(-14deg)}.g-tm.bad .bt b{background:#ea5a43}.g-tm .ks{display:flex;justify-content:center;gap:5rem}.g-tm .ks span{display:inline-flex;gap:.7rem;align-items:center;opacity:.4}.g-tm .ks span.on{opacity:1}`;
/** the runner on the belt: x −1 (falls off behind) … 1 (climbs the console), 0 = in step with the motor */
export class BeltSim { x = 0; c = 0; d = 0; t = 0; inside = 0; next: 0 | 1 | null = null; fell = false; bump = 0; private since = 9; private last = .5; constructor(private L: { v: number[]; sec: number }) { } get v() { return lerp(this.L.v[0], this.L.v[1], clamp(this.t / this.L.sec, 0, 1)) * clamp(this.t / 3, .35, 1); } get want() { return .47 - this.v * .038; } get over() { return this.t >= this.L.sec; }
  press(k: 0 | 1) { if (this.fell) return; if (this.next !== null && k !== this.next) { this.c *= .72; this.since += .1; return; } this.next = k ? 0 : 1; this.last = lerp(this.last, clamp(this.since, .12, .9), .55); this.since = 0; }
  step(dt: number) { if (this.fell) return; this.t += dt; this.d += this.v * dt; this.since += dt; const gap = Math.max(this.last, this.since), r = this.t < 2.2 ? 1 : this.want / gap; this.c = damp(this.c, r, 6, dt); this.x += clamp(this.c - 1, -.9, .8) * .62 * dt; this.x -= this.x * .05 * dt; if (Math.abs(this.x) < .3) this.inside += dt; if (this.x > .92) { this.x = .7; this.bump = 1; this.last = this.want * 1.25; } if (this.x < -1) this.fell = true; } }
async function belt(s: Scr, H: Hall, mz: Body, k: number): Promise<{ q: number; m: number; fell: boolean }> {
  const g = s.g, c = s.ctx, I = c.input, A: any = s.me; let out = { q: 0, m: 0, fell: false }; await s.f.run('belt', async f => {
    const q = s.on(f); let R: Pose; if (H.tread) R = H.tread; else { const B = room(q, H, 1.3, 2.7), y = H.own && !H.real ? B.yaw : B.yaw; q.prop('treadmill', B.p, y, { own: true, solid: false }); R = { p: loc({ p: B.p, yaw: y }, 0, .16, .1), yaw: y + Math.PI }; }
    claim(q, 'belt'); mz.put(s.at(loc(R, -1.35, 0, .2), R.yaw, 0, 0), 0); mz.put(mz.pos as any, yawTo(mz.pos, R.p)); mz.gaze(A); mz.a.play({ clip: 'write', loop: true, upper: true, fade: .2 }); const S = new BeltSim(PACE[k]); let root: HTMLElement | null = null, mk: HTMLElement, bt: HTMLElement, ks: HTMLElement[] = []; if (hasDom()) { style(CON, 'g-tm'); mk = el('b'); bt = el('div', 'bt', el('u'), mk); ks = [el('span', '', key(g, 'left'), g.hud.t(T('Izquierda', 'Left'))), el('span', '', key(g, 'right'), g.hud.t(T('Derecha', 'Right')))]; root = el('div', 'g-mini g-tm', bt, el('div', 'ks', ...ks)); g.hud.mini('belt', root); f.defer(() => g.hud.mini(null, root!)); }
    const hum: any = q.sfx('treadmill_loop', R.p, { loop: true, gain: .5 }); f.defer(() => hum?.stop?.(.6)); f.defer(q.cine.take()); q.cine.shot({ from: () => loc(R, 1.5, 1.28, 1.75), look: () => loc(R, 0, 1.02, -.05), fov: 42, clear: H.real, hand: .35 }); const pts = new Points(q, T('metros', 'metres')); let go = false, ft = 0, auto: 0 | 1 | null = null, off = 0;
    f.every(dt => { if (go) { if (I.pressed('left')) S.press(0); if (I.pressed('right')) S.press(1); if (auto !== null) { S.press(auto); auto = null; } S.step(dt); if (S.bump) { S.bump = 0; q.sfx('hit_plastic', R.p, { gain: .5 }); q.bark('gy_run_front', 9); } if (S.x < -.6) q.bark('gy_run_back', 6); pts.set(S.d); } off += S.v * dt; const run = go ? clamp(S.c, .72, 1.3) : 0; if (!S.fell) { pose(g, A, loc(R, 0, 0, S.x * .42), R.yaw); A.gait.speed = go ? S.v * run : 0; } ft -= dt * run; if (go && ft < 0 && !S.fell) { ft = S.want; q.sfx('foot_wood', A.pos, { gain: .35 + S.v * .06 }); } hum?.pitch?.(.8 + S.v * .1); if (root) { mk.style.left = `${50 + S.x * 46}%`; bt.style.setProperty('--b', `${-off * 6}rem`); root.classList.toggle('bad', Math.abs(S.x) > .62); ks.forEach((e, i) => e.classList.toggle('on', S.next === null || S.next === i)); } });
    q.goal('Alterna A y D, un paso cada vez. Quédate en el centro de la faja', 'Alternate A and D, one step at a time. Stay in the middle of the belt'); await s.black(false, .5); await q.say('gy_run_in'); go = true; let bt2 = 0, foot: 0 | 1 = 0, chat = 0; q.side('chat', async z => { for (; ;) { await z.wait(9 + Math.random() * 4); if (++chat === 2 || chat === 4) z.talkOver(some(g, 'gy_run_fast')); else z.talkOver(some(g, 'gy_run_chat')); } });
    await f.step('belt', f.until(() => S.over || S.fell, 'belt'), { do: 'script', tick: dt => { if ((bt2 -= dt) <= 0) { auto = foot; foot = foot ? 0 : 1; bt2 = S.want * (S.x > .15 ? 1.12 : S.x < -.15 ? .88 : 1) * (.95 + Math.random() * .1); } } }); q.goal(null, ''); out = { q: S.inside / PACE[k].sec, m: Math.round(S.d), fell: S.fell };
    if (S.fell) { q.sfx('body_fall', A.pos); const P: any = c.player; P.puppet?.(false); P.knock?.([-Math.sin(R.yaw) * 2.6, 1.1, -Math.cos(R.yaw) * 2.6], undefined, 1.6); await q.wait(1.1); q.talkOver(some(g, 'gy_run_fall')); await q.wait(2.4); } else { go = false; await q.wait(.7); }
  }); return out;
}

// ---------------------------------------------------------------- the session
async function run(s: Scr, at: Spot) {
  const g = s.g, D = mem(g), mz = s.npc('maritza', 'maritza', ahead(at.pos, at.yaw, .4, .6) as P3, at.yaw + Math.PI, { tough: true, gaze: true }); const first = !D.met.any; if (!D.met[s.who]) { D.met[s.who] = 1; await s.converse('gy_first_' + s.who, [s.me, mz], { wide: true }); } else await s.say(some(g, 'gy_again')); D.met.any = 1; const H = await hall(s); let rounds = 0, inside = false, said = false;
  for (; ;) {
    const f = fit(g), w = Math.min(KG.length - 1, D.w), pace = Math.min(2, D.run); const price = first || rounds ? 0 : 12, i = await s.choice(T('Maritza señala con la botella de agua, como quien elige equipo.', 'Maritza points with her water bottle, like someone picking a team.'), [T(`La banca (${KG[w]} kilos)`, `The bench (${KG[w]} kilos)`), T('El saco', 'The bag'), T(`La corredora (${['paseo', 'trote', 'en serio'][pace]})`, `The treadmill (${['stroll', 'jog', 'for real'][pace]})`), rounds ? T('Por hoy basta', 'That is enough for today') : T('Solo vine a mirar', 'I only came to watch')], { who: 'Maritza', label: 'gym', timeout: 25, fallback: 3 });
    if (i > 2) { await s.say(rounds ? some(g, 'gy_bye') : 'gy_no'); break; } if (price) { if (g.money >= price) g.addMoney(-price, T('Fierro Vivo, entrada del día', 'Fierro Vivo, day pass')); else await s.say('gy_poor'); } const part = PARTS[i]; if (D.day[g.who + part] === g.clock.day && !said) { said = true; await s.say('gy_tired'); } await s.black(true, .4); if (!inside) { inside = true; if (H.real) { await g.teleport(H.mid, H.yaw); await s.wait(.5); } else { s.talkOver('gy_street'); } } mz.a.stop?.(undefined, .1); rounds++; let q = 0, m = 0; const id = 'gym_' + part;
    // Finish the exercise and return both people to the same spot before
    // advancing time. A cancelled load must never improve the next lead.
    let record: string, score: number, heavier = false, faster = false;
    const regroup = async () => {
      await s.black(true, .35);
      await g.teleport(s.at(H.mid, H.yaw, .6, 0), H.yaw, () => s.f.alive);
      if (!s.f.alive) throw new Cancelled(s.f.why);
      mz.put(s.at(H.mid, H.yaw, 1.9, .3), H.yaw + Math.PI);
      await s.black(false, .4);
    };
    if (i === 0) {
      const r = await bench(s, H, mz, KG[w]);
      q = r.saved ? r.reps / 16 : .5 + r.clean / 16;
      m = r.saved ? 0 : Math.min(3, (r.clean >= 8 ? 2 : 1) + (w >= 3 ? 1 : 0));
      await regroup();
      if (!r.saved) {
        await s.say(some(g, 'gy_bench_done'));
        heavier = r.clean >= 6 && w < KG.length - 1 && w <= f.arms + 1;
      }
      g.hud.card({ title: T(`${r.reps} repeticiones`, `${r.reps} reps`), sub: T(`${KG[w]} kilos, ${r.clean} limpias`, `${KG[w]} kilos, ${r.clean} of them clean`), dur: 3.6, kind: 'activity' } as any);
      record = 'gym_kg'; score = r.saved ? 0 : KG[w];
    } else if (i === 1) {
      q = await bag(s, H, mz);
      m = q >= .94 ? 3 : q >= .8 ? 2 : q >= .6 ? 1 : 0;
      await regroup();
      await s.say('gy_bag_done' + (m === 2 ? 1 : m));
      g.hud.card({ title: T(`${Math.round(q * 100)} de cada 100`, `${Math.round(q * 100)} out of 100`), sub: T('golpes donde iban', 'blows where they belonged'), dur: 3.6, kind: 'activity' } as any);
      record = 'gym_bag'; score = Math.round(q * 100);
    } else {
      const r = await belt(s, H, mz, pace);
      q = r.fell ? .35 : .45 + r.q * .55;
      m = r.fell ? 0 : Math.min(3, (r.q > .8 ? 2 : 1) + (pace === 2 ? 1 : 0));
      await regroup();
      if (!r.fell) {
        await s.say(some(g, 'gy_run_done'));
        faster = r.q > .6 && D.run < 2;
      }
      g.hud.card({ title: T(`${r.m} metros`, `${r.m} metres`), sub: r.fell ? T('Más cinco de vuelo', 'Plus five in the air') : T('sin salir del local', 'without leaving the building'), dur: 3.6, kind: 'activity' } as any);
      record = 'gym_run'; score = r.m;
    }
    mz.gaze(s.me);
    if (!await g.passTime((g.clock.hour + .6) % 24, T('Media hora de fierro', 'Half an hour of iron')) || !s.f.alive) throw new Cancelled('workout interrupted');
    if (heavier) D.w = w + 1;
    if (faster) D.run++;
    g.acts.record(record, score);
    award(g, id, m, [0, 0, 0], WORD[part]);
    const up = trained(g, part, q);
    (s.ctx.player as any).heal?.(6);
    if (heavier) await s.say('gy_bench_up');
    if (up) {
      s.sting('passed');
      g.hud.toast(T(`${WORD[part].es}: nivel ${up}`, `${WORD[part].en}: level ${up}`), { kind: 'good', icon: 'gym', title: T('Se te nota', 'It shows') });
      await s.say(PARTS.every(p => fit(g)[p] >= 5) ? 'gy_max' : some(g, 'gy_level'));
    }

  }
}

// ---------------------------------------------------------------- the Invencibles
const LADIES = ['betty', 'vilma', 'zoila', 'nena'], PLAN: Phrase[] = [{ n: 4, gap: 2 }, { n: 4, gap: 2 }, { n: 4, gap: 2, blind: true }, { n: 6, gap: 1 }, { n: 6, gap: 2, blind: true }, { n: 8, gap: 1 }, { n: 8, gap: 1, blind: true }];
async function dawn(s: Scr, at: Spot) {
  const g = s.g, D = mem(g), N = s.npc('nelly', 'nelly', at.pos, at.yaw, { tough: true, gaze: true }), y = at.yaw, spots: [number, number][] = [[-2.3, -1.5], [-2.5, 1.45], [-3.9, -.75], [-4, .95]], L = LADIES.map((id, i) => s.npc(id, id, s.at(at.pos, y, spots[i][0], spots[i][1]), y, { tough: true })); const box = s.at(at.pos, y, 1.2, -1.3); s.prop('ph:boombox', box, y + Math.PI + .3, { solid: false });
  if (!D.met['dawn' + s.who]) { D.met['dawn' + s.who] = 1; await s.converse('gy_inv_first_' + s.who, [N, s.me], { wide: true }); } else await s.say(some(g, 'gy_inv_again')); const go = await s.choice(T('Te han guardado un sitio en la segunda fila.', 'They have kept you a place in the second row.'), [T('Ponerse en la fila', 'Take your place'), T('Mirar desde la baranda', 'Watch from the railing')], { who: 'Nelly', label: 'dawn', timeout: 20, fallback: 1 }); if (go) { await s.say('gy_inv_no'); return; }
  await s.black(true, .4); const mine = s.at(at.pos, y, -2.05, 0); await g.teleport(mine, y); N.put(s.at(at.pos, y, .55, -.2), y); N.gaze(null); L.forEach((b, i) => { b.put(s.at(at.pos, y, spots[i][0], spots[i][1]), y); b.gaze(null); }); await s.black(false, .5); s.goal('Mira a Nelly y repite sus movimientos al compás', 'Watch Nelly and repeat her moves on the beat'); const who = ['gy_inv_betty', 'gy_inv_vilma', 'gy_inv_zoila', 'gy_inv_nena']; let said = 0;
  const q = await copySteps(s, { song: FESTEJO, box, leader: N, group: L.map((b, i) => ({ b, late: [.02, .11, .05, .08][i], wild: [.02, .1, .05, .22][i] })), phrases: PLAN, from: () => ahead([mine[0], mine[1] + 1.85, mine[2]], y, -3.6, .75) as P3, look: () => ahead([mine[0], mine[1] + 1.08, mine[2]], y, 2.6, -.1) as P3, fov: 46, onCall: (i, m) => { if (i === 0) s.talkOver('gy_inv_count'); else if (i === 3 || i === 5) s.talkOver('gy_inv_call_' + m); }, onDone: (_i, v) => { if (v > .85) s.bark('gy_inv_good', 13); else if (v < .45) s.bark('gy_inv_bad', 11); else if (said < 4 && Math.random() < .6) s.bark(who[said++], 9); } });
  s.goal(null); const m = q >= .9 ? 3 : q >= .74 ? 2 : q >= .52 ? 1 : 0; for (const b of [N, ...L]) b.a.play({ clip: m > 1 ? 'cheer' : 'clap', fade: .2 }); s.sfx('cheer_small', at.pos); g.acts.record('dawn', Math.round(q * 100)); award(g, 'dawn', m, [0, 0, 0], T('Las Invencibles', 'The Invincibles')); g.hud.card({ title: T(`${Math.round(q * 100)} % invencible`, `${Math.round(q * 100)}% invincible`), sub: T('El resto es rodilla', 'The rest is knee'), dur: 4, kind: 'activity' } as any); await s.wait(1); N.gaze(s.me); await s.say('gy_inv_end' + m);
  trained(g, 'legs', .4 + q * .6); g.addRep('malecon', 2, 'dawn class'); (s.ctx.player as any).heal?.(12); if (m && D.tale !== g.clock.day) { const tip = g.acts.cats.gossip?.() ?? g.acts.kites.gossip?.(); if (tip) { D.tale = g.clock.day; await s.say(some(g, 'gy_inv_gossip')); s.sfx('ui_waypoint', undefined, { bus: 'ui' }); g.hud.notify('Las Invencibles', tip, 'cat', 'map'); } }
}
/** the open-air machines between palms and railing */
const lawn = (g: Game): Spot[] => { const P = (g.places as any).raw; const L = ['gym_a', 'gym_b', 'gym_c'].filter(k => P?.[k]).map(k => g.places.p(k)); if (!L.length) return []; const m: P3 = [0, 0, 0]; for (const p of L) for (let i = 0; i < 3; i++) m[i] += p[i] / L.length; const sea = Math.atan2(-.85, .53) /* the horizon lies to the south-west */, q = ahead(m, sea + Math.PI / 2, 0, 0), y = sea; const spot = ahead(q, y, -1, 6.5) as P3; spot[1] = floorAt(g.ctx, spot[0], spot[2], m[1] + 1); return [{ id: 'lawn', pos: spot, yaw: y }]; };

export const gym = (_g: Game): ActDef[] => [{
  id: 'gym', kind: 'gym', title: T('Fierro Vivo', 'Fierro Vivo'), desc: T('Maritza, una banca, un saco y una corredora. Lo que entrenas se queda: aire, brazos y puños.', 'Maritza, a bench, a bag and a treadmill. What you train stays with you: wind, arms and fists.'), icon: 'gym', label: T('Entrenar con Maritza', 'Train with Maritza'), total: 3, hours: [6, 23], closed: T('Fierro Vivo está cerrado. El fierro también duerme.', 'Fierro Vivo is closed. Iron sleeps too.'), host: { id: 'maritza', at: [.4, .6], turn: Math.PI },
  spots: g => { const p = g.places.at('gym'), o = ahead(p.p, p.yaw, -1.5) as P3; o[1] = floorAt(g.ctx, o[0], o[2], p.p[1] + .5); return [{ id: 'gym', pos: o, yaw: p.yaw }]; }, done: g => PARTS.filter(p => medalOf(g, 'gym_' + p) >= 2).length,
  best: g => { const f = fit(g); return f.arms + f.fists + f.legs ? T(`Fuerza ${f.arms} · Puños ${f.fists} · Aire ${f.legs}`, `Strength ${f.arms} · Fists ${f.fists} · Wind ${f.legs}`) : undefined; }, run,
}, {
  id: 'gym_out', kind: 'gym', title: T('Las Invencibles', 'The Invincibles'), desc: T('Cinco señoras, un parlante y el mar. Entre las cinco y media y las nueve, quien pasa, baila.', 'Five ladies, a loudspeaker and the sea. Between half past five and nine, whoever walks by, dances.'), icon: 'gym', label: T('Sumarte a la clase', 'Join the class'), total: 3, hours: [5.5, 9], closed: T('Las Invencibles entrenan al amanecer. A esta hora mandan.', 'The Invincibles train at dawn. At this hour they are busy giving orders.'), host: { id: 'nelly', clip: 'f_idle_stretch_arms_01' }, spots: lawn, done: g => medalOf(g, 'dawn'), best: g => g.acts.best.dawn === undefined ? undefined : T(`${g.acts.best.dawn} % invencible`, `${g.acts.best.dawn}% invincible`), run: dawn,
}];
