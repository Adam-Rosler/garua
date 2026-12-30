// What the three incidents share: masked people, talk, the chase on wheels and on foot, giving the loot back, tidy endings.
import type { Actor, V3Like, Vehicle } from '../../../core/types';
import type { Human } from '../../../actors/human';
import type { Player } from '../../../player/player';
import { helmet } from '../../../ai/traffic/gear';
import { detachRider } from '../../../core/seat';
import type { Body } from '../../cast';
import { Cancelled, quiet, type Flow } from '../../flow';
import type { NpcOpt, Scr } from '../../script';
import type { L, P3 } from '../../types';
import { T, ahead, d2, d3, floorAt, soles, yawTo } from '../../util';
import { fleeSpeed, footSpeed, lostAfter, pressure, toll, Toll } from './rules';
import { NAME, type Loot, type LootKind } from './loot';
import { mine, recorded } from '../spoken';
import { ROLE, VOICE } from './lines';
import { wear } from './wear';

export type Words = readonly [es: string, en: string, ...rest: unknown[]];
export const pick = <X>(a: readonly X[]): X => a[Math.floor(Math.random() * a.length)];
export const player = (s: Scr) => s.ctx.player as Player;
export const onFoot = (s: Scr) => { const P = player(s); return P.mode === 'foot' && !s.car && !s.me.seat && !s.me.ragdoll; };

// ---------------------------------------------------------------- people
const THIEF: { model: string; palette: any }[] = [
  { model: 'm_adult_17', palette: { upper: 'charcoal', lower: 'black_denim' } }, { model: 'm_adult_11', palette: { upper: 'grey_melange', lower: 'black_denim' } },
  { model: 'm_adult_06', palette: { upper: 'navy', lower: 'charcoal' } }, { model: 'm_adult_12', palette: { upper: 'olive', lower: 'black_denim' } },
];
/** long hair fits under a helmet, not under a knotted cloth */
const MASKED = [0, 1, 3], CAPPED = 'm_adult_17'; // comes with a cap of his own
const NEIGHBOUR: (Partial<NpcOpt> & { name: string })[] = [
  { name: 'Yesenia', model: 'f_adult_04', sex: 'f', palette: { upper: 'mustard', lower: 'mid_denim' } }, { name: 'Milagros', model: 'f_adult_07', sex: 'f', palette: { upper: 'teal', lower: 'charcoal' } },
  { name: 'Fabián', model: 'm_adult_09', sex: 'm', palette: { upper: 'sky', lower: 'khaki' } }, { name: 'Doña Charo', model: 'f_adult_14', sex: 'f', palette: { upper: 'coral', lower: 'navy' } },
  { name: 'Edson', model: 'm_adult_02', sex: 'm', palette: { upper: 'cream', lower: 'brown' } }, { name: 'Rosaura', model: 'f_business_01', sex: 'f', palette: { upper: 'forest', lower: 'black' } },
];
let turn = Math.floor(Math.random() * 90);
export function neighbour(s: Scr, key: string, pos: V3Like, yaw: number, o: { sex?: 'm' | 'f'; who?: number; seat?: [Vehicle, number] } = {}): Body {
  const L = o.sex ? NEIGHBOUR.filter(n => n.sex === o.sex) : NEIGHBOUR, n = L[(o.who ?? turn++) % L.length];
  const b = s.npc(key, 'vecino_' + key, pos, yaw, { ...n, age: 'adult', seed: 9200 + NEIGHBOUR.indexOf(n) * 13, seat: o.seat });
  b.a.name = n.name; return b;
}

/** somebody with a covered face. Blows from the player make him let go; nobody dies of it and no patrol is called for it */
export class Thief {
  hits = 0; private things: { remove(): void }[] = [];
  constructor(readonly s: Scr, readonly b: Body, readonly cover: 'helmet' | 'mask', n: number, /** voice */ readonly role = '') {
    const a: any = b.a, c = s.ctx; a.name = 'Choro';
    if (cover === 'helmet') this.put(helmet(c, 'full', n % 2 ? 4 : 0)); else { this.put(wear(c, 'bandana', n % 2 ? 'red' : 'black', a.model !== 'm_adult_12')); if (a.model !== CAPPED) this.put(wear(c, 'cap', n % 2 ? 'black' : 'blue', a.model !== 'm_adult_12')); }
    const f = a.damage;
    if (f && !a._choro) { a._choro = true; a.damage = (d: any) => { const was = a.faction; if (d?.source === s.me || d?.source === s.car) this.hits++; a.faction = 'gang'; try { f.call(a, d); } finally { a.faction = was; } }; }
  }
  private put(m: any) { if (!m) return; const h = (this.b.a as any).attach?.(m, 'hat'); if (h) this.things.push(h); }
  get pos() { return this.b.pos; } get a(): Human { return this.b.a as unknown as Human; }
  /** cannot go on with what he was doing */ get out() { const a: any = this.b.a; return !this.b.alive || !!a.ragdoll; }
  /** thrown to the ground; gets up again by himself */
  fall(push: V3Like) {
    const a: any = this.b.a; detachRider(a); this.b.stop(); a.ikL = a.ikR = null; a.setRagdoll?.(true, [push[0], push[1], push[2]], 'spine_02'); (this.s.ctx.audio as any)?.speech?.cry?.(a, 'pain');
  }
  async rise(s: Scr, after = 2.2) { await s.wait(after); const a: any = this.b.a; if (this.b.alive && a.ragdoll) a.setRagdoll(false); let t = 0; await s.f.poll(dt => (t += dt) > 4 || t > .3 && !a.ragdoll && !a.gettingUp, 'on his feet'); }
}
export function thief(s: Scr, key: string, pos: V3Like, yaw: number, n: number, cover: 'helmet' | 'mask', seat?: [Vehicle, number]): Thief {
  const k = THIEF[cover === 'mask' ? MASKED[n % MASKED.length] : n % THIEF.length], b = s.npc(key, 'choro_' + key, pos, yaw, { ...k, sex: 'm', age: 'adult', seed: 9400 + n * 17, seat });
  return new Thief(s, b, cover, n, ROLE[key]);
}

/** lines recorded in the voice of this neighbour, one of them */
export const own = (b: Body, a: readonly Words[]): Words => pick(mine(VOICE[b.a.name ?? ''], a, w => w[0]));
/** says it with the recording of his voice, if there is one */
export function say(s: Scr, who: Body | Thief | null, name: string, w: Words): Promise<void> { const b = who instanceof Thief ? who.b : who; return s.g.dialog.speak(s.f, b?.a ?? null, name, T(w[0], w[1]), { id: recorded(who instanceof Thief ? who.role : VOICE[name], w[0]) }); }
export const shout = (s: Scr, who: Body | Thief | null, name: string, w: Words, cry?: string) => { const b = who instanceof Thief ? who.b : who; if (cry && b) (s.ctx.audio as any)?.speech?.cry?.(b.a, cry); quiet(say(s, who, name, w)); };
export const face = (b: Body, e: Actor['expression'] | undefined) => { (b.a as any).expression = e; };

// ---------------------------------------------------------------- the player reaches in
/** a prompt that follows the player and is there only while it makes sense */
export function reach(s: Scr, label: L, ok: () => boolean, act: () => void, priority = 8): { off(): void } {
  const c = s.ctx, i = c.ents.addInteraction({ pos: () => s.pos, radius: 3, label, key: 'use', priority, enabled: () => s.f.alive && ok(), action: act }); let on = true;
  const h = { off: () => { if (on) { on = false; c.ents.removeInteraction(i); } } }; s.f.defer(h.off); return h;
}
export const gesture = (s: Scr, clip: string) => { if (onFoot(s)) s.me.play({ clip, upper: true, fade: .08, speed: 1.2 } as any); };

// ---------------------------------------------------------------- chases
export type Escape = 'dropped' | 'down' | 'lost';
/** Thieves on wheels, the player behind. Staying close makes them nervous; a wreck, a fall or a blow ends it at once.
 * The loot is on the ground afterwards unless they got away. */
export async function wheels(s: Scr, v: Vehicle, crew: Thief[], fling: (why: 'nerves' | 'crash') => void, o: { goal?: L; patience?: number; bark?: Words[] } = {}): Promise<Escape> {
  if (o.goal) s.g.setGoal(o.goal);
  return await s.f.run('flight', async f => {
    const q = s.on(f), hud = s.g.hud; let nerves = 0, lost = 0, cap = 0, since = 9, t = 0, barked = 0, pace = 0, stuck = 0; const last = [s.pos[0], s.pos[2]];
    q.blip({ pos: () => v.pos, icon: 'enemy', color: 'coral', label: T('Los choros', 'The thieves') });
    f.defer(() => hud.bar(null)); f.defer(() => { if (s.wheels.has(v)) s.halt(v); });
    const steer = (speed: number) => { cap = speed; since = 0; s.drive(v, { flee: s.me, style: 'race', speed }); };
    steer(fleeSpeed(d2(v.pos, s.pos), !!s.car));
    return await f.step('flight', f.poll<Escape>(dt => {
      t += dt; since += dt; const d = d2(v.pos, s.pos), car = !!s.car;
      // What counts is the ground the player really covers behind them, on wheels, on foot or as somebody's passenger.
      if (dt > 0) { pace += (Math.min(40, Math.hypot(s.pos[0] - last[0], s.pos[2] - last[1]) / dt) - pace) * Math.min(1, dt * 1.5); last[0] = s.pos[0]; last[1] = s.pos[2]; }
      if (v.removed) return 'lost';
      if ((v as any).wreck || v.hp <= 0 || crew.some(c => c.out || c.hits > 0) || v.type === 'moto' && !v.seats[0]) { fling('crash'); return 'down'; }
      const want = fleeSpeed(d, car); if (Math.abs(want - cap) > 1.4 && since > 1.6) steer(want);
      // Boxed in by traffic with somebody at the window: no need to run for them to give up.
      stuck = Math.hypot(v.vel?.[0] ?? 0, v.vel?.[2] ?? 0) < 1.2 && d < 10 ? stuck + dt : 0;
      nerves = pressure(nerves, d, stuck > 3 ? 9 : pace, dt * (car ? 1 : .7)); if (nerves >= 1) { fling('nerves'); return 'dropped'; }
      if (o.bark && nerves > .3 + barked * .35 && barked < o.bark.length) shout(q, crew[crew.length - 1], 'Choro', o.bark[barked++]);
      hud.bar(car || d < 30 ? { v: nerves, danger: d > 60, ...T('Pégateles', 'Stay on them') } : null);
      const lim = lostAfter(d, car); lost = lim < 1e8 ? lost + dt : Math.max(0, lost - dt * 2);
      if (lost > lim || t > (o.patience ?? 150) || !car && t > 40 && d > 60) return 'lost';
      return null;
    }, 'flight'), { do: 'follow', who: () => v, near: 4, far: 13 }) as Escape;
  });
}

/** a thief runs; the player catches him, hits him, runs him over or loses him */
export async function afoot(s: Scr, th: Thief, o: { goal?: L; to?: P3; breath?: number; from?: V3Like } = {}): Promise<Escape> {
  if (o.goal) s.g.setGoal(o.goal);
  return await s.f.run('afoot', async f => {
    const q = s.on(f), b = th.b, hud = s.g.hud; let t = 0, far = 0, over = true, grab = false, leg = 0;
    q.blip({ pos: () => b.pos, icon: 'enemy', color: 'coral', label: T('El choro', 'The thief') }); f.defer(() => hud.bar(null));
    b.gaze(null); th.a.expression = 'scared' as any;
    const next = () => {
      over = false; const y = yawTo(leg ? s.pos : o.from ?? s.pos, b.pos) + (leg ? (Math.random() - .5) * 1.1 : 0), p = leg++ === 0 && o.to ? o.to : ahead(b.pos, y, 130); p[1] = floorAt(s.ctx, p[0], p[2], b.pos[1] + 1);
      const w = s.ctx.nav?.walkRoute?.(b.pos, p), end = w?.length ? w[w.length - 1] : p; void b.goTo([end[0], end[1], end[2]], { speed: 5 }).then(() => { over = true; });
    };
    reach(q, T('Agarrarlo', 'Grab him'), () => onFoot(s) && !th.out && d3(b.pos, s.pos) < 2.5, () => { grab = true; });
    const r = await f.step('afoot', f.poll<Escape>(dt => {
      t += dt; const d = d3(b.pos, s.pos), k: any = b.task;
      if (!b.alive) return 'down'; if (th.out || th.hits > 0) return 'down'; if (grab) return 'dropped';
      if (over) next(); if (k.k === 'path') k.speed = footSpeed(d, t, o.breath);
      far = d > 85 ? far + dt : Math.max(0, far - dt); if (far > 4 || t > 100) return 'lost';
      hud.bar({ v: 1 - Math.min(1, d / 60), danger: d > 45, ...T('No lo pierdas', 'Do not lose him') }); return null;
    }, 'afoot'), { do: 'act', pos: () => b.pos, r: 2.3, act: () => { grab = true; } }) as Escape;
    if (r === 'lost') return r;
    if (r === 'dropped') { gesture(s, 'shove'); const y = yawTo(s.pos, b.pos); s.sfx('cloth', b.pos, { gain: 1 }); th.fall([Math.sin(y) * 95, 40, Math.cos(y) * 95]); }
    return r;
  });
}

/** the thief picks himself up and makes off */
export function slink(s: Scr, th: Thief, w?: Words) {
  s.side('slink', async q => { await th.rise(q); if (!th.b.alive) return; if (w) shout(q, th, 'Choro', w); face(th.b, 'scared' as any); const p = ahead(th.pos, yawTo(s.pos, th.pos), 70); p[1] = floorAt(s.ctx, p[0], p[2], th.pos[1] + 1); await Promise.resolve(th.b.goTo(p, { speed: 4.2 })); });
}

// ---------------------------------------------------------------- giving it back
/** pick the loot up and bring it to its owner. `kept`: the player walked away with it */
export async function recover(s: Scr, loot: Loot, owner: Body | null, o: { goal?: L; mine?: boolean; far?: number } = {}): Promise<'back' | 'kept' | 'left'> {
  const name = NAME[loot.kind], g = s.g, away = (p: () => V3Like, max: number, sec: number) => (f: Flow) => { let t = 0; return f.poll(dt => { t = d2(p(), s.pos) > max ? t + dt : 0; return t > sec; }, 'away'); };
  g.setGoal(T(`Recoge ${name.es}`, `Pick up ${name.en}`));
  if ((await s.f.race<any>(f => s.on(f).use(() => loot.pos, T('Recoger', 'Pick up'), { r: 2, clip: 'pickup_floor', icon: loot.kind === 'phone' ? 'phone' : 'shop', enabled: () => loot.loose && onFoot(s), priority: 9 }), away(() => loot.pos, 130, 6)))[0]) return 'left';
  loot.hold(s.me, 'l'); s.sfx(loot.kind === 'purse' ? 'bag_rustle' : 'cloth', s.pos, { gain: .7 });
  if (o.mine || !owner) { await s.wait(.7); loot.remove(); return 'back'; }
  if (!owner.alive) return 'left';
  g.setGoal(o.goal ?? T(`Devuélvele ${name.es} a ${owner.a.name}`, `Give ${name.en} back to ${owner.a.name}`));
  // The owner comes to meet the player halfway.
  s.side('owner', async q => { while (true) { const d = d2(owner.pos, s.pos); if (d > 4 && d < 45 && !owner.busy) void owner.goTo([s.pos[0], s.pos[1], s.pos[2]], { speed: d > 14 ? 3.6 : 1.9, stop: 1.7 }); else if (d < 2.4 && owner.busy) owner.stop(); owner.gaze(s.me); await q.wait(.8); } });
  if ((await s.f.race<any>(f => s.on(f).use(() => owner.pos, T('Devolver', 'Give it back'), { r: 2.5, clip: 'give_item', icon: 'person', enabled: () => onFoot(s), priority: 9 }), away(() => owner.pos, o.far ?? 150, 8)))[0]) return 'kept';
  owner.stop(); void owner.turnTo(s.pos); await s.wait(.35); loot.hold(owner.a, 'r'); face(owner, 'happy' as any); return 'back';
}
/** thanks, money, the name one has in the barrio */
export function reward(s: Scr, cash: number, rep: number, why: L) {
  if (cash) s.g.addMoney(cash, why); s.g.addRep(s.pos, rep, 'vecino'); s.sfx('ui_good');
}
/** what a snatched wallet costs, safe against every way the incident can end */
export function robbed(s: Scr): Toll {
  const g = s.g, W = T('Te robaron', 'You were robbed'), B = T('Recuperaste tu billetera', 'You got your wallet back');
  const t = new Toll(toll(g.money), n => { g.economy.add(n, n < 0 ? W : B); }); s.ctx.events.emit('robbed', { by: 'thief' } as any); s.f.defer(() => { t.back(); }); return t;
}

/** a place for the scene; what an earlier incident left standing in the way goes first, behind a short fade */
export async function clearFor<X>(s: Scr, find: () => X | null, r = 80): Promise<X | null> {
  const k = find(), g = s.g; if (k) return k; const old = g.later.filter(v => !v.removed && v !== s.car && d2(v.pos, s.pos) < r); if (!old.length) return null;
  await s.black(true, .35); for (const v of old) { for (const x of v.seats) if (x) { const b = [...g.cast.bodies].find(b => b.a === x); if (b) g.cast.drop(b); } if (!v.seats.some(Boolean)) s.ctx.vehicles?.despawn(v); }
  const n = find(); await s.black(false, .35); return n;
}

// ---------------------------------------------------------------- the frame of a spontaneous incident
/** nothing went wrong, there is just no story here any more */
export class Quit extends Error { constructor(why: string) { super('[theft] ' + why); this.name = 'Quit'; } }
export const count = (s: Scr, id: string) => { const d = s.g.acts.data.theft ??= {}; d[id] = (d[id] ?? 0) + 1; return d[id] as number; };
/** Runs an incident and leaves nothing behind however it ends: done, abandoned, cancelled, player down. */
export async function incident(s: Scr, body: (s: Scr) => Promise<void>): Promise<void> {
  const g = s.g, goal = g.goal;
  try {
    await s.f.race(f => body(s.on(f)), f => f.until(() => g.downReason || (g.ctx.police?.level ?? 0) > 1, 'theft watch'));
  } catch (e) { if (!(e instanceof Quit)) throw e; if (g.testing) console.info(e.message); }
  finally { s.cleanup(true); g.hud.bar(null); if (g.goal !== goal) g.setGoal(null); }
}
/** a last word at the end of the street scene, only when the player still is there to read it */
export const close = async (s: Scr, who: Body, w: Words) => { if (d2(who.pos, s.pos) < 14) { void who.turnTo(s.pos); await say(s, who, who.a.name ?? '', w); } };
export { Cancelled, soles }; export type { LootKind };
