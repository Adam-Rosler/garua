// Hand to hand. Moves come from the authored clips (their hit frames decide when a blow lands); targets are chosen softly, blows can be blocked, parried and countered, and whoever is shoved into something feels it.
import { damp, sat, wrapAngle } from '../core/math'; import { Rng } from '../core/rng'; import { LAYER, PS, type Hit } from '../core/types';
import type { Actor, CombatDamage, Ctx, Entity, V3Like } from './types'; import type { Clips } from './clips'; import { wounds } from './damage'; import { bone, chestOf } from './limbs'; import type { Wielder } from './wield'; import { weapon } from './weapons';
export type Attack = 'light' | 'heavy' | 'kick' | 'shove' | 'counter' | 'whip';
interface Move { clip: string; /** playback speed for the player */ sp: number; /** share of the weapon's blow */ k: number; heavy?: boolean; bone: string[]; /** m/s given to the victim, and how much of it goes up */ push: number; lift?: number; knock: number; sound: 'fist' | 'kick' | 'weapon' | 'shove'; /** fallback length and hit time when a clip is missing */ dur: number; hit: number; reach?: number }
const M = (clip: string, sp: number, k: number, bone: string[], push: number, knock: number, sound: Move['sound'], dur: number, hit: number, o: Partial<Move> = {}): Move => ({ clip, sp, k, bone, push, knock, sound, dur, hit, ...o });
const MOVES: Record<string, Record<string, Move[]>> = {
  fists: { light: [M('punch_l', 1.15, .85, ['head', 'spine3'], .6, 12, 'fist', .55, .2), M('punch_r', 1.15, 1.05, ['head', 'spine3'], .9, 18, 'fist', .7, .27), M('hook_l', 1.15, 1.15, ['head'], 1, 22, 'fist', .8, .33), M('punch_r', 1.2, 1.1, ['head'], 1, 20, 'fist', .7, .27), M('hook_r', 1.15, 1.3, ['head'], 1.5, 34, 'fist', .85, .36)], heavy: [M('uppercut', 1.1, 1, ['head'], 1.4, 62, 'fist', .9, .36, { heavy: true, lift: 1.6 }), M('kick_front', 1.15, 1, ['spine1', 'pelvis'], 3.4, 52, 'kick', .9, .43, { heavy: true })] },
  onehand: { light: [M('swing_1h_a', 1.1, 1, ['head', 'spine3', 'upperarm_l'], 1.3, 26, 'weapon', .85, .37), M('swing_1h_b', 1.1, 1.05, ['head', 'spine3', 'upperarm_r'], 1.3, 28, 'weapon', .85, .37), M('swing_1h_a', 1.18, 1.15, ['head', 'spine3'], 1.6, 32, 'weapon', .85, .37)], heavy: [M('swing_over', 1.05, 1, ['head', 'clavicle_l'], 1.4, 64, 'weapon', 1, .5, { heavy: true })] },
  bat: { light: [M('swing_2h_a', 1.1, 1, ['spine2', 'head', 'upperarm_l'], 2, 34, 'weapon', 1, .43), M('swing_2h_b', 1.1, 1.05, ['spine2', 'head', 'upperarm_r'], 2, 36, 'weapon', 1, .43), M('swing_2h_a', 1.18, 1.2, ['head'], 2.6, 46, 'weapon', 1, .43)], heavy: [M('swing_over', 1.02, 1, ['head', 'clavicle_l'], 2, 80, 'weapon', 1.05, .5, { heavy: true })] },
  all: { kick: [M('kick_front', 1.2, .62, ['spine1', 'pelvis'], 3.2, 44, 'kick', .9, .43)], low: [M('kick_low', 1.15, .55, ['calf_l', 'calf_r'], .8, 26, 'kick', .8, .36)], shove: [M('shove', 1.25, .16, ['spine3'], 3.8, 30, 'shove', .8, .33)], counter: [M('hook_r', 1.35, 1.7, ['head'], 2, 60, 'fist', .8, .33), M('uppercut', 1.3, 1.5, ['head'], 1.6, 64, 'fist', .9, .36, { lift: 1.5 })], whip: [M('swing_1h_a', 1.35, 1.6, ['head'], 1.4, 46, 'weapon', .85, .37), M('stab', 1.2, 1.4, ['spine3'], 1.6, 34, 'weapon', .7, .3)] } };
const setOf = (id: string) => id === 'bat' ? 'bat' : id === 'fists' ? 'fists' : 'onehand';
interface AttackOptions { target?: Entity | null; yaw?: number; speed?: number; range?: number; low?: boolean }
interface QueuedAttack { kind: Attack; options: AttackOptions; weapon: string }
export interface Fight { move: Move | null; attack: Attack; t: number; dur: number; hitT: number; whooshT: number; landed: boolean; combo: number; comboT: number; queued: QueuedAttack | null; reach: number; target: Entity | null; /** holding the guard up */ guard: boolean; guardK: number; /** seconds since the guard went up (parry window) */ guardT: number; /** just parried somebody: a counter is open */ open: number; dodge: number; dodgeClip: string | null; /** velocity wanted from the legs during a lunge or a dodge */ push: number[]; pushT: number; face: number | null; /** nobody may start another blow before */ rest: number; speed: number; stamina: number; hits: number }
export const canBlock = (f: Fight) => f.guard && f.guardK > .4 && !f.move && f.dodge <= 0 && f.stamina > .05;
export const canParry = (f: Fight) => canBlock(f) && f.guardT < .26;
const fresh = (): Fight => ({ move: null, attack: 'light', t: 0, dur: 0, hitT: 0, whooshT: 0, landed: false, combo: 0, comboT: 0, queued: null, reach: .9, target: null, guard: false, guardK: 0, guardT: 9, open: 0, dodge: 0, dodgeClip: null, push: [0, 0, 0], pushT: 0, face: null, rest: 0, speed: 1, stamina: 1, hits: 0 });
export interface MeleeHooks { /** a blow landed on a person or thing; k = 0..1 weight */ landed?(a: Actor, victim: Entity | null, k: number, blocked: boolean): void; swing?(a: Actor, attack: Attack, target: Entity | null): void; hostile?(a: Entity, b: Entity): boolean }
const KINDS: any[] = ['player', 'ped', 'animal'];
export class Melee { active = new Set<Actor>(); private rng = new Rng(0x3e1ee); private near: Entity[] = []; private p = [0, 0, 0]; private q = [0, 0, 0]; private d = [0, 0, 0];
  constructor(private ctx: Ctx, private clips: Clips, private hooks: MeleeHooks = {}) { }
  of(a: Actor): Fight { return (a as any).fight ??= fresh(); }
  busy(a: Actor) { const f = (a as any).fight as Fight | undefined; return !!f && (!!f.move || f.dodge > 0); }
  /** A body behind a wall, through a car window or already out of the fight is not a lock target. */
  available(a: Actor, e: Entity, range: number, visible = false): boolean {
    if (e === a || e.alive === false || e.removed || (e as Actor).seat || (e as Actor).ragdoll && wounds(e).ko) return false;
    if (Math.abs(e.pos[1] - a.pos[1]) > 1.3 || Math.hypot(e.pos[0] - a.pos[0], e.pos[2] - a.pos[2]) > range) return false;
    if (!visible || !this.ctx.physics) return true;
    const { p, q, d } = this;
    chestOf(a, p); chestOf(e, q);
    for (let i = 0; i < 3; i++) d[i] = q[i] - p[i];
    const l = Math.hypot(...d);
    if (l < .3) return true;
    for (let i = 0; i < 3; i++) d[i] /= l;
    const h = this.ctx.physics.raycast(p, d, l - .2, LAYER.world | LAYER.glass | LAYER.vehicle, a.body ?? -1);
    return !h || h.entity === e;
  }
  /** Who a blow in this direction is meant for. */
  pick(a: Actor, yaw: number, range: number, wide = 1.15): Entity | null {
    const L = this.ctx.ents.near(a.pos, range, KINDS, this.near);
    let best: Entity | null = null, score = Infinity;
    for (const e of L) {
      if (!this.available(a, e, range)) continue;
      const dx = e.pos[0] - a.pos[0], dz = e.pos[2] - a.pos[2], distance = Math.hypot(dx, dz);
      const angle = Math.abs(wrapAngle(Math.atan2(dx, dz) - yaw));
      if (angle > wide && distance > .7) continue;
      let s = distance + angle * 1.25;
      if (this.hooks.hostile?.(e, a)) s -= .9;
      if (e.kind === 'animal') s += 1.2;
      if ((e as Actor).ragdoll) s += 1;
      if (s < score && this.available(a, e, range, true)) { score = s; best = e; }
    }
    return best;
  }

  /** Cancel an interrupted blow without stopping a new animation owned by a scene or vehicle. */
  cancel(a: Actor, revive = false) {
    const f = this.of(a), w = (a as any).wield as Wielder | undefined;
    if (f.move) { const c = this.clips.find(a, f.move.clip); if (c) a.stop(c, .1); }
    if (f.dodge > 0 && f.dodgeClip) a.stop(f.dodgeClip, .1);
    const stamina = revive ? 1 : f.stamina;
    Object.assign(f, fresh(), { stamina });
    if (w) { w.guardK = 0; w.stopMelee(); }
    if (stamina < 1) this.active.add(a); else this.active.delete(a);
  }

  /** Start a blow immediately, or remember a single follow-up including its facing and target. */
  attack(a: Actor, kind: Attack, o: AttackOptions = {}): boolean {
    const f = this.of(a), W = wounds(a);
    if (a.alive === false || a.ragdoll || a.seat || W.stun > 0 || W.stagger > .15) return false;
    const w = (a as any).wield as Wielder | undefined, id = w?.def.id ?? 'fists';
    if (f.move || f.dodge > 0 || f.rest > 0) {
      if (a.kind === 'player' && f.rest <= .15) {
        f.queued = { kind, options: { ...o }, weapon: id };
        this.active.add(a);
      }
      return false;
    }
    if (w && (w.stow || w.mode === 'holster' || w.mode === 'throw')) return false;
    const df = weapon(id), gun = df.kind === 'gun', melee = df.melee;
    if (gun && (kind === 'light' || kind === 'heavy')) kind = 'whip';
    if (kind === 'counter' && id !== 'fists') kind = 'heavy';
    const yaw = o.yaw ?? a.yaw ?? 0;
    const set = MOVES[melee ? setOf(id) : 'fists'];
    let target = o.target !== undefined ? o.target : this.pick(a, yaw, o.range ?? (melee?.reach ? 2.75 : 2.2));
    if (target && !this.available(a, target, o.range ?? 3, true)) target = null;
    const low = target && ((target.height ?? 1.7) < .9 || (target as Actor).ragdoll);
    if (low && id === 'fists') kind = 'kick';
    const list = kind === 'light' || kind === 'heavy' ? set[kind] : kind === 'kick' && (o.low || low) ? MOVES.all.low : MOVES.all[kind];
    if (f.comboT <= 0) f.combo = 0;
    let i = kind === 'light' ? f.combo % list.length : this.rng.int(0, list.length - 1);
    if (kind === 'whip') i = df.aimStyle === 'long' ? 1 : 0;
    const mv = list[i], c = this.clips.find(a, mv.clip), clip = c ? this.ctx.actors?.clips.get(c) : null;
    const slow = 1 - .25 * W.arm - .15 * W.pain - (f.stamina < .15 ? .2 : 0);
    const sp = mv.sp * (o.speed ?? 1) * (melee?.speed ?? 1) * slow;
    const hit = this.clips.event(c, 'hit') ?? mv.hit;
    f.move = mv; f.attack = kind; f.t = 0; f.speed = sp; f.dur = (c ? this.clips.dur(c) : mv.dur) / sp;
    f.hitT = hit / sp; f.whooshT = (this.clips.event(c, 'whoosh') ?? hit * .7) / sp;
    f.landed = false; f.queued = null; f.hits = 0; f.open = 0;
    if (kind === 'light') f.combo++;
    f.stamina = Math.max(0, f.stamina - (mv.heavy ? .16 : .06));
    const authored = clip?.meta?.hitDist ?? clip?.hitDist;
    const club = mv.sound === 'weapon' && melee ? melee.reach : 0;
    f.reach = gun && mv.sound === 'weapon' ? .9 : authored != null ? authored + Math.max(0, club - .55) : mv.reach ?? .85 + club;

    // One step toward a reachable target. Account for the time the feet need to accelerate.
    const T = Math.max(.09, f.hitT - .01), speed = 4.25;
    const maxStep = Math.min(.86, speed * (T - Math.min(T, speed / 42) * .5));
    const reach = Math.min(o.range ?? Infinity, f.reach + .30 + maxStep);
    if (target && !this.available(a, target, reach)) target = null;
    f.target = target;
    if (target) {
      const dx = target.pos[0] - a.pos[0], dz = target.pos[2] - a.pos[2], d = Math.hypot(dx, dz) || 1e-3;
      const step = Math.min(maxStep, Math.max(0, d - Math.max(.53, f.reach * .93)));
      f.face = Math.atan2(dx, dz);
      const v = Math.min(speed, step / Math.max(.05, T - Math.min(.05, step * .075)));
      f.push[0] = dx / d * v; f.push[2] = dz / d * v;
    } else {
      f.face = yaw;
      const v = mv.heavy ? .75 : .45;
      f.push[0] = Math.sin(yaw) * v; f.push[2] = Math.cos(yaw) * v;
    }
    f.pushT = T;
    // The physics capsule owns translation. Kicks need both legs, punches can blend with footwork.
    if (c) {
      const play = { clip: c, fade: .07, speed: sp, root: 'none', upper: mv.sound !== 'kick' && Math.hypot(f.push[0], f.push[2]) > 1.2 };
      a.play(play);
    }
    w?.meleeFor(f.dur * .92, f.dur, mv.sound === 'weapon' && melee ? mv.clip : '');
    this.active.add(a);
    this.hooks.swing?.(a, kind, target);
    return true;
  }

  guard(a: Actor, on: boolean) {
    const f = this.of(a);
    if (on === f.guard) return;
    f.guard = on;
    if (on) { f.guardT = 0; this.active.add(a); }
  }
  dodge(a: Actor, dx: number, dz: number): boolean {
    const f = this.of(a), W = wounds(a);
    if (f.dodge > 0 || a.ragdoll || a.alive === false || a.seat || W.stun > 0 || f.stamina < .14 || (f.move && f.t > f.hitT * .75 && f.t < f.hitT + .1)) return false;
    if (f.move) this.cancel(a);
    f.queued = null; f.dodge = .42; f.stamina -= .14;
    const l = Math.hypot(dx, dz) || 1;
    f.push[0] = dx / l * 3.8; f.push[2] = dz / l * 3.8; f.pushT = .24;
    const y = a.yaw ?? 0, side = dx / l * Math.cos(y) - dz / l * Math.sin(y), back = -(dx / l * Math.sin(y) + dz / l * Math.cos(y));
    // The bank has side and back dodges only. For an advance, play one
    // quick guarded step so the body doesn't recoil against the motor.
    const key = Math.abs(side) > Math.max(.5, back) ? (side > 0 ? 'dodge_l' : 'dodge_r')
      : back < 0 ? 'fight_walk_f' : 'dodge_b';
    f.dodgeClip = this.clips.find(a, key);
    const speed = key === 'fight_walk_f' && f.dodgeClip ? this.clips.dur(f.dodgeClip) / f.dodge : 1.35;
    this.clips.play(a, key, { fade: .05, speed, loop: false, root: 'none' });
    this.ctx.audio?.play('cloth_move', { follow: a, gain: .5 }); this.active.add(a); return true;
  }

  private followUp(a: Actor, f: Fight) {
    const q = f.queued;
    f.queued = null;
    if (!q || q.weapon !== ((a as any).wield?.def.id ?? 'fists')) return;
    this.attack(a, q.kind, q.options);
  }
  step(dt: number) {
    for (const a of this.active) {
      const f = this.of(a);
      if (a.removed) { this.active.delete(a); continue; }
      let busy = false;
      f.stamina = Math.min(1, f.stamina + dt * (f.guard ? .12 : .22));
      if (f.stamina < 1) busy = true;
      f.guardT += dt;
      f.guardK = damp(f.guardK, f.guard && !f.move ? 1 : 0, 14, dt);
      const w = (a as any).wield as Wielder | undefined;
      if (w) { w.guardK = f.guardK; if (f.guard) w.up = Math.max(w.up, .6); }
      if (f.guard || f.guardK > .01) busy = true;
      if (f.open > 0) { f.open -= dt; busy = true; }
      if (f.rest > 0) { f.rest -= dt; busy = true; }
      if (f.comboT > 0) { f.comboT -= dt; busy = true; }
      if (f.dodge > 0) { f.dodge -= dt; busy = true; }
      if (f.pushT > 0) { f.pushT -= dt; busy = true; if (f.pushT <= 0) f.push[0] = f.push[2] = 0; }
      const m = f.move;
      if (m) {
        busy = true;
        const W = wounds(a);
        if (a.ragdoll || a.alive === false || W.stun > 0 || (W.stagger > .2 && f.t < f.hitT - .06)) {
          f.move = null; f.queued = null; f.push[0] = f.push[2] = f.pushT = 0; f.rest = .25;
          w?.stopMelee();
        } else {
          const b = f.t; f.t += dt;
          if (b < f.whooshT && f.t >= f.whooshT) this.ctx.audio?.play('whoosh', { follow: a, gain: m.sound === 'weapon' ? .55 : .35, pitch: m.heavy ? .85 : this.rng.range(.95, 1.15) });
          if (!f.landed && f.t >= f.hitT) { f.landed = true; this.land(a, f, m); }
          if (f.landed && f.queued && f.t > f.hitT + (f.queued.kind === 'light' ? .13 : .2)) {
            f.move = null; f.comboT = .7;
            this.followUp(a, f);
          } else if (f.t >= f.dur * .86) {
            f.move = null; f.comboT = .5; f.rest = Math.max(f.rest, m.heavy ? .12 : .04); f.push[0] = f.push[2] = f.pushT = 0;
          }
        }
      } else if (f.queued && f.rest <= 0 && f.dodge <= 0) {
        this.followUp(a, f);
        busy = true;
      }
      if (!busy) this.active.delete(a);
    }
  }
  /** the moment of truth */
  private land(a: Actor, f: Fight, m: Move) {
    const { ctx, p, q, d } = this; const w = (a as any).wield as Wielder | undefined, df = weapon(w?.def.id ?? 'fists'), md = df.melee; const base = m.sound === 'weapon' ? (md ? (m.heavy ? md.heavy : md.light) : 15) : m.sound === 'kick' ? 17 : m.sound === 'shove' ? 12 : m.heavy ? 19 : 9; const amount = base * m.k * (a.kind === 'player' ? 1 : .8) * (.75 + .25 * f.stamina); const yaw = a.yaw ?? 0, reach = f.reach; let v = f.target;
    const ok = (e: Entity | null, tol: number, wide: number) => { if (!e || e.removed || e.alive === false || (e as Actor).seat) return false; const dx = e.pos[0] - a.pos[0], dz = e.pos[2] - a.pos[2], D = Math.hypot(dx, dz); return D < reach + tol && Math.abs(e.pos[1] - a.pos[1]) < 1.25 && (D < .55 || Math.abs(wrapAngle(Math.atan2(dx, dz) - yaw)) < wide); }; if (!ok(v, .34, 1.1)) { v = this.pick(a, yaw, reach + .3, .8); if (!ok(v, .3, .8)) v = null; }
    chestOf(a, p); if (v && this.fightOf(v)?.dodge! > .12) v = null; const bn = m.bone[Math.min(m.bone.length - 1, this.rng.next() < .62 ? 0 : this.rng.int(0, m.bone.length - 1))];
    if (v) { bone(v, bn, q); const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], l = Math.hypot(dx, dy, dz) || 1; d[0] = dx / l; d[1] = dy / l; d[2] = dz / l; const h = ctx.physics?.raycast(p, d, l, LAYER.world | LAYER.glass | LAYER.vehicle, (a as any).body ?? -1); if (h && h.dist < l - .25 && h.entity !== v) { this.thing(a, h, d, amount, df.id, md?.energy ?? .12, m); this.hooks.landed?.(a, null, .4, false); return; } this.strike(a, v, m, amount, bn, q.slice(), d.slice(), df.id, md?.mass ?? .6, f); return; }
    // nobody there: whatever stands in the way
    d[0] = Math.sin(yaw); d[1] = m.sound === 'kick' ? -.15 : -.05; d[2] = Math.cos(yaw); const h = ctx.physics?.raycast(p, d, reach + .15, LAYER.solid, (a as any).body ?? -1) ?? ctx.physics?.raycast([p[0], p[1] - .55, p[2]], d, reach + .1, LAYER.solid, (a as any).body ?? -1) ?? null; if (h) { this.thing(a, h, d, amount, df.id, md?.energy ?? .12, m); this.hooks.landed?.(a, h.entity, .5, false); } }
  private fightOf(e: Entity): Fight | null { return (e as any).fight ?? null; }
  private strike(a: Actor, v: Entity, m: Move, amount: number, bn: string, at: number[], dir: number[], id: string, mass: number, f: Fight) {
    const { ctx } = this, F = this.fightOf(v), au = ctx.audio; const facing = Math.abs(wrapAngle(Math.atan2(a.pos[0] - v.pos[0], a.pos[2] - v.pos[2]) - (v.yaw ?? 0))) < 1.15; const flat = Math.hypot(dir[0], dir[2]) || 1, hx = dir[0] / flat, hz = dir[2] / flat;
    if (F && canBlock(F) && facing && m.sound !== 'shove') { const parry = canParry(F); F.stamina = Math.max(0, F.stamina - (m.heavy ? .4 : .16)); this.clips.play(v as Actor, 'block_hit', { fade: .04, speed: 1.2 }); au?.play(m.sound === 'weapon' ? 'melee_block' : 'punch', { pos: at, gain: .7, pitch: .8 }); ctx.fx?.burst('dust_impact', at, { scale: .15 }); if (parry) { F.open = .9; f.rest = .8; const wa = wounds(a); wa.stagger = Math.max(wa.stagger, .55); if (typeof (a as any).stumble === 'function') (a as any).stumble([-hx, 0, -hz], .5); else this.clips.play(a, 'stagger', { fade: .06 }); } else if (m.heavy) { this.hurt(a, v, m, amount * .35, bn, at, dir, id, mass, 18); if (F.stamina < .1) { F.guard = false; this.push(v, hx, hz, 2.2, m, a, amount * .3); } } else if (F.stamina <= .02) F.guard = false; this.hooks.landed?.(a, v, .5, true); ctx.events.emit('meleeBlocked', { by: v, attacker: a, parry }); return; }
    const back = !facing && !(v as any).aware ? 1.5 : 1; const chain = 1 + Math.min(.35, f.combo * .05); this.hurt(a, v, m, amount * back * chain, bn, at, dir, id, mass, m.knock * back); if (F) F.open = 0; au?.play(m.sound === 'weapon' ? (id === 'machete' ? 'blade_hit' : 'bat_hit') : m.sound === 'kick' ? 'kick' : m.sound === 'shove' ? 'shove' : 'punch', { pos: at, gain: m.heavy ? 1 : .8, pitch: this.rng.range(.92, 1.08) }); this.push(v, hx, hz, m.push, m, a, amount); this.hooks.landed?.(a, v, m.heavy ? 1 : .6, false); }
  private hurt(a: Actor, v: Entity, m: Move, amount: number, bn: string, at: number[], dir: number[], id: string, mass: number, knock: number) { const d: CombatDamage = { amount, type: 'melee', point: at, dir: [dir[0], dir[1] + (m.lift ? .5 : 0), dir[2]], impulse: (m.sound === 'weapon' ? 40 + mass * 34 : m.sound === 'kick' ? 85 : m.sound === 'shove' ? 60 : 38) * (m.heavy ? 1.5 : 1), bone: bn, source: a, weapon: m.sound === 'weapon' ? id : m.sound === 'shove' ? 'shove' : 'fists', knock }; if (v.damage) v.damage(d); else (this.ctx.combat as any)?.damage?.(v, d); const r = m.bone[0] === 'head' ? 'head' : 'body'; const A = v as Actor; if (v.kind !== 'animal' && A.alive !== false && !A.ragdoll && typeof A.play === 'function' && m.sound !== 'shove') { const y = wrapAngle(Math.atan2(-dir[0], -dir[2]) - (v.yaw ?? 0)); const s = Math.abs(y) < .8 ? 'f' : Math.abs(y) > 2.3 ? 'b' : y > 0 ? 'l' : 'r'; if (!((v as any).fight?.move?.heavy)) { this.clips.play(A, `hit_${r}_${s}`, { fade: .05, speed: 1.1 }); const w = wounds(A); w.stagger = Math.max(w.stagger, .32 + (m.heavy ? .2 : 0)); } } }
  /** victims that are thrown against something */
  push(v: Entity, hx: number, hz: number, sp: number, m: Move | null, by: Actor, amount: number) { if (sp < 2.4 || v.kind === 'animal' || v.alive === false) { this.slide(v, hx, hz, sp * .5); return; } const { ctx, p } = this, A = v as Actor, ph = ctx.physics; chestOf(v, p); const lo = [v.pos[0], v.pos[1] + .45, v.pos[2]], dir = [hx, 0, hz], reach = .5 + sp * .32; const hi = ph?.raycast(p, dir, reach, LAYER.world | LAYER.glass | LAYER.vehicle | LAYER.dynamic, (v as any).body ?? -1) ?? null, low = ph?.raycast(lo, dir, reach, LAYER.world | LAYER.vehicle, (v as any).body ?? -1) ?? null;
    const src = { source: by, weapon: 'shove' }; if (hi && hi.surface === PS.glass) { (ctx.destruct as any)?.breakGlass?.(hi, hi.point, dir, { type: 'melee', energy: 190, r: .3 }); A.damage?.({ amount: 14, type: 'impact', point: hi.point, dir, impulse: 60, bone: 'spine3', ...src }); A.setRagdoll?.(true, [hx * 260, 60, hz * 260], 'spine3'); wounds(A).stun = Math.max(wounds(A).stun, 2.2); return; }
    if (low && (!hi || hi.dist > low.dist + .35)) { // waist-high: railing, bench, bonnet → over it
      const over = ph?.raycast([v.pos[0] + hx * (low.dist + .7), v.pos[1] + 1.2, v.pos[2] + hz * (low.dist + .7)], [0, -1, 0], 6, LAYER.world); wounds(A).stun = Math.max(wounds(A).stun, 1.8); A.setRagdoll?.(true, [hx * 210, 120, hz * 210], 'spine3'); if (low.entity?.kind === 'vehicle') low.entity.damage?.({ amount: 5, type: 'impact', point: low.point, dir, impulse: 90, ...src }); void over; return; }
    if (hi) { const e = hi.entity; A.damage?.({ amount: 6 + sp * 2.4 + amount * .2, type: 'impact', point: hi.point, dir: [-hx, 0, -hz], impulse: 70, bone: 'spine3', ...src }); ctx.audio?.play('body_impact', { pos: hi.point, gain: .9 }); ctx.audio?.impact(hi.surface, hi.point, 120, PS.flesh); ctx.fx?.burst('dust_impact', hi.point, { dir: hi.normal, scale: .5 }); if (e?.kind === 'vehicle') { e.damage?.({ amount: 6, type: 'impact', point: hi.point, dir, impulse: 120, ...src }); ctx.events.emit('carAlarm', { v: e, by }); } else if (e?.kind === 'prop') ctx.destruct?.hitProp(e, { amount: 14, type: 'impact', point: hi.point, dir, impulse: 90, ...src }); else { const ref = ctx.buildings?.wallOf?.(hi) ?? (ctx.interiors as any)?.wallOf?.(hi); if (ref) ctx.destruct?.hitWall(ref, hi.point, dir, .25); } const W = wounds(A); W.stagger = Math.max(W.stagger, .9); if (m?.heavy || sp > 3.6) { W.stun = Math.max(W.stun, 1.4); A.setRagdoll?.(true, [-hx * 40, 20, -hz * 40], 'spine3'); } else this.slide(v, hx, hz, Math.min(sp, hi.dist * 2)); return; }
    this.slide(v, hx, hz, sp); }
  /** knock-back for bodies on their feet; whoever moves the body adds it to its walk */
  private slide(v: Entity, hx: number, hz: number, sp: number) { const s = (v as any).shoved ??= [0, 0, 0]; s[0] += hx * sp; s[2] += hz * sp; const P: any = this.ctx.player; if (v.kind === 'player') { P?.stagger?.([hx, 0, hz], sat(sp / 4)); s[0] = s[2] = 0; } }
  /** a blow against a wall, a window, a prop, a car */
  private thing(a: Actor, h: Hit, dir: V3Like, amount: number, id: string, energy: number, m: Move) { const { ctx } = this; const bare = m.sound !== 'weapon'; const e = h.entity; ctx.fx?.impact(h.surface, h.point, h.normal, bare ? 25 : energy * 1000, { dir, melee: true }); ctx.audio?.impact(h.surface, h.point, bare ? 30 : energy * 1000, bare ? PS.flesh : id === 'bat' ? PS.wood : PS.metal); const D: CombatDamage = { amount: amount * (bare ? .5 : 1), type: 'melee', point: h.point, dir: [dir[0], dir[1], dir[2]], impulse: bare ? 45 : 60 + amount, source: a, weapon: id };
    // A glancing unarmed jab on a vehicle makes a sound, but does not dent steel or start a police chase.
    if (e?.kind === 'vehicle' && m.sound === 'fist' && !m.heavy) return;
    if (h.surface === PS.glass) { if (!bare || m.heavy || this.rng.bool(.35)) { (ctx.destruct as any)?.breakGlass?.(h, h.point, dir, { type: 'melee', energy: bare ? 70 : Math.max(60, energy * 1000), r: bare ? .08 : .12 }); ctx.events.emit('crime', { kind: 'vandalism', pos: h.point, by: a, severity: 1.5 }); if (bare) a.damage?.({ amount: 3, type: 'impact', point: h.point, dir: [-dir[0], 0, -dir[2]], impulse: 1, bone: 'hand_r', source: a }); } return; }
    if (e && e.kind !== 'building') { if (e.damage) e.damage(D); else if (e.kind === 'prop') ctx.destruct?.hitProp(e, D); if (e.kind === 'vehicle' && a.kind === 'player') ctx.events.emit('crime', { kind: 'vandalism', pos: h.point, by: a, severity: 1, target: e }); if (ctx.physics?.has(h.body) && e.kind !== 'vehicle') ctx.physics.impulse(h.body, [dir[0] * D.impulse * .6, 8, dir[2] * D.impulse * .6], h.point); return; }
    const ref = ctx.buildings?.wallOf?.(h) ?? (ctx.interiors as any)?.wallOf?.(h); if (ref && !bare) (ctx.destruct as any)?.hitWall(ref, h.point, dir, energy, { type: 'melee', source: a }); }
}
