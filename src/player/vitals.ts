// Health, armour, falls, being knocked over, death and arrest.
import type { Damage, V3Like } from '../core/types';
import { clamp, damp, sat, smooth } from '../core/math';
import { wait } from './util';
import { clinicNear, policeNear, wardNear } from './places';
import type { Who } from './leads';
import type { Mode, Player, State } from './player';

export type Hold = Promise<{ pos: V3Like; yaw?: number; keepTime?: boolean } | void | null>;
/** The body is limp or on its way up. The actors system owns pose, position and heading meanwhile; we follow the pelvis and ask for getting up. */
export class Down implements State {
  readonly name = 'down'; readonly mode: Mode = 'foot'; private t = 0; private min = 1; private still = 0; private b = [0, 0, 0]; private asked = 0; private from = [0, 0, 0]; private rising = false; private soaked = 0;
  constructor(private P: Player) { }
  /** pose and place belong to the actors */ get limp(): boolean { const e: any = this.P.ent; return !!(e.ragdoll || e.gettingUp); }
  begin(o: { t: number }) { this.t = 0; this.min = o.t; this.still = this.asked = this.soaked = 0; this.rising = false; const c: any = this.P.char; c?.enable?.(false); this.P.sprinting = false; this.P.tilt = null; }
  end() { const P = this.P, c: any = P.char; (P.ent as any).hurry = false; c?.enable?.(true); c?.teleport(P.p); }
  /** knocked down again while lying or getting up */ again(t: number) { this.min = Math.max(this.min - this.t, t); this.t = 0; this.still = this.asked = 0; if (this.rising) { this.rising = false; (this.P.char as any)?.enable?.(false); } }
  fixed(dt: number) {
    const P = this.P, e: any = P.ent, I = P.intent, c: any = P.char, b = this.b; this.t += dt; P.gait(0, 0, 0, 0); P.v[0] = P.v[1] = P.v[2] = 0; P.crouchK = 0; const limp = this.limp;
    if (limp) {
      if (this.t < .04) return; /* the bones follow one frame later */ e.bonePos('pelvis', b); if (!isFinite(b[0])) return; const f = P.floorAt(b[0], b[1] + .3, b[2], 30), deep = P.waterY - f; const up = b[1] - f; let x = b[0], y = f + Math.max(0, up - .3) * smooth(.8, 1.9, up), z = b[2]; const A = e.gettingUp ? e.anchor as number[] | null : null;
      if (A) { const a = e.act, D = a ? P.clipDur(a.name) : 0, k = D ? smooth(.45, .95, a.t / D) : 1; x += (A[0] - x) * k; y += (A[1] - y) * k; z += (A[2] - z) * k; } for (let i = 0; i < 3; i++) P.act[i] = ((i === 0 ? x : i === 1 ? y : z) - P.p[i]) / dt; P.p[0] = x; P.p[1] = y; P.p[2] = z; P.y0 = P.y1 = e.yaw ?? P.y1; P.grounded = b[1] - f < .7;
      if (e.gettingUp && !this.rising) { this.rising = true; c?.enable?.(true); c?.setHeight(1.14); } if (c && (this.rising)) c.teleport(P.p);
      // the sea takes over from the ragdoll
      this.soaked = P.waterY > -1e8 && deep > 1.35 && b[1] < P.waterY + .12 && e.ragdoll ? this.soaked + dt : 0; if (this.soaked > .55 && !P.vitals.dead) { P.gait(0, 0, 0, 0, 'swim'); e.stun = 0; e.setRagdoll(false); P.warp([b[0], Math.max(f + .05, Math.min(b[1] - .9, P.waterY - 1.35)), b[2]], e.yaw); P.go(P.swim); return; }
    } else P.act[0] = P.act[1] = P.act[2] = 0;
    if (P.vitals.dead) return; const s = Math.hypot(P.act[0], P.act[1], P.act[2]); this.still = s < .6 ? this.still + dt : 0; const push = !P.locked && (I.mag > .5 || I.jumpT < .3); e.hurry = push || e.hurry && this.t < 4;
    if (e.stub) { if (this.t > this.min) this.up(); return; } if (e.ragdoll) { if (this.t > (push ? .55 : 1) * this.min && (this.still > (push ? .06 : .3) || this.t > 5)) { this.asked += dt; e.stun = 0; e.setRagdoll(false); if (this.asked > 7) { P.gait(0, 0, 0, 0, 'swim'); e.setRagdoll(false); } } return; } if (e.gettingUp) { this.asked = 0; /* whoever wants to run runs out of the last part of it */ const a = e.act, D = a ? P.clipDur(a.name) : 0; if (I.mag > .4 && !P.locked && D && a.t / D > .74 && e.settleAnchor && a.name.startsWith('getup')) { e.gettingUp = false; e.settleAnchor(); e.stop(a.name, .3); this.up(); } return; } this.up();
  }
  /** back on the feet: the capsule goes to the nearest place where it fits, the drawn body eases there */
  private up() {
    const P = this.P, e: any = P.ent, C = P.char, at = P.spotNear(P.p) ?? P.spotNear(P.p, 1.14);
    // Moving can shorten the get-up. End the matching combat stun when the
    // motor actually regains control, without healing any of the other wounds.
    e.stun = 0;
    if (e.wounds) { e.wounds.stun = 0; e.wounds.ko = false; }
    const o = [0, 0, 0]; if (at) for (let i = 0; i < 3; i++) { o[i] = P.p[i] - at[i]; P.p[i] = at[i]; } if (at) o[1] += at[3]; C?.teleport(P.p); if (C?.setHeight(1.72) === false) { P.crouching = true; C.setHeight(1.14); } P.y0 = P.y1 = e.yaw ?? P.y1; for (let i = 0; i < 3; i++) P.pp[i] = P.p[i]; P.go(P.foot, { speed: 0 }); if (at) { P.foot.sink(at[3]); P.easeFrom(o, .5); } }
}
export class Vitals {
  dead = false; /** 1 = fine, less = limping */ legs = 1; private safe = 9; busted = false; down: Down; private lastHp = 100; private low = 0; cause = ''; private flowId = 0; private fading = false; private fadeSerial?: number; lastHit: { t: number; dir: number[]; amount: number } | null = null; invul = 0; /** a mission holds the walk home from the clinic back until this resolves; a place makes the lead wake up there instead */ holdRespawn?: Hold | ((who: Who, why: 'wasted' | 'busted') => Hold | undefined);
  constructor(private P: Player) {
    this.down = new Down(P); const E = P.ctx.events; E.on('killed', (e: any) => { if (e?.victim && e.victim === P.ent) this.die(e.damage?.type ?? 'hit'); }); E.on('busted', (e: any) => { if (e?.from !== 'player') this.bust(true); }); E.on('hurt', (e: any) => { if (e?.victim === P.ent) this.felt(e.damage); });
    E.on('explosion', (e: any) => { if (e?.pos) P.cam.blast(e.pos, e.power ?? 1); });
  }
  heal(n: number) { const e = this.P.ent; if (this.dead) return; e.hp = clamp(e.hp + n, 0, 100); this.lastHp = e.hp; }
  damage(d: Damage) {
    const P = this.P, e = P.ent, C = P.ctx.combat as any; if (this.dead || this.invul > 0 || (P.ctx as any).god) return; /* the machine that has just thrown us off tumbles along with us */ const off = P.ride.off; if (off && d.weapon === 'vehicle' && d.source === off.v && P.ctx.time.now - off.t < 1.6) { if (d.amount < 6) return; d = { ...d, amount: 3 + d.amount * .12 }; } if (C?.damage && d.type !== 'fall' && d.type !== 'drown') { C.damage(e, d); return; }
    let a = d.amount; if (e.armor > 0 && (d.type === 'bullet' || d.type === 'melee' || d.type === 'explosion')) { const s = Math.min(e.armor, a * .7); e.armor -= s; a -= s; } e.hp = Math.max(0, e.hp - a); P.ctx.events.emit('hurt', { victim: e, damage: d }); if (d.impulse > 220 && e.hp > 0) this.knock([d.dir[0] * d.impulse, Math.max(20, d.dir[1] * d.impulse), d.dir[2] * d.impulse], d.bone, 1.2); if (e.hp <= 0) this.die(d.type);
  }
  private felt(d: Damage) { const P = this.P; this.safe = 0; this.lastHit = { t: P.ctx.time.now, dir: d?.dir ? [d.dir[0], d.dir[1], d.dir[2]] : [0, 0, 0], amount: d?.amount ?? 0 }; if (d?.dir) P.cam.impulse(d.dir, sat((d.amount ?? 5) / 60) * .8); if (P.intent.scripted) P.intent.cancel(); }
  /** landing speed (already softened by the ground) → hurt; true when it knocked us over */
  fall(v: number): boolean {
    const P = this.P, tough = P.leads.spec(P.who).move.agility > 1 ? 1.1 : 1, x = v / tough; if (x < 8) return false; const a = x < 10.5 ? (x - 8) * 9 : 22 + (x - 10.5) ** 1.35 * 11.4; this.legs = Math.min(this.legs, x > 9 ? .55 : .8); if (x > 10.3) { this.tumble([P.v[0] * .6, -1, P.v[2] * .6], 1.3 + (x - 10) * .12); this.damage({ amount: a, type: 'fall', point: P.p.slice(), dir: [0, 1, 0], impulse: 0 }); return true; } this.damage({ amount: a, type: 'fall', point: P.p.slice(), dir: [0, 1, 0], impulse: 0 }); return false;
  }
  knock(j?: V3Like, bone?: string, seconds = 1.2) { const P = this.P; if (P.state === P.ride && P.ride.v) { return; } P.intent.cancel(); (P.ent as any).stun = Math.max((P.ent as any).stun ?? 0, seconds); P.ent.setRagdoll(true, j, bone); this.lie(seconds); P.ctx.events.emit('knocked', { who: P.ent }); P.cam.trauma(.25); }
  private lie(t: number) { const P = this.P; if (P.state === this.down) this.down.again(t); else P.go(this.down, { t }); }
  /** ragdoll that keeps a velocity (m/s) */
  tumble(v: number[], seconds: number) { const P = this.P, e = P.ent, V = e.vel as number[]; for (let i = 0; i < 3; i++) { P.act[i] = v[i]; V[i] = v[i]; } const a: any = e; if (a.setRagdollVel) { a.stun = seconds; a.setRagdollVel(v); this.lie(seconds); P.ctx.events.emit('knocked', { who: e }); } else this.knock([v[0] * 12, v[1] * 12, v[2] * 12], 'pelvis', seconds); }

  fixed(dt: number) { const P = this.P, e = P.ent; this.invul -= dt; P.ride.tick(dt); if (this.dead) return; if (e.hp <= 0) { this.die('hit'); return; } if (e.ragdoll && P.state !== this.down && P.state !== P.hold && P.state !== P.puppetS) { /* somebody else threw us down */ P.intent.cancel(); P.ride.cancel(); this.lie(Math.max(.9, (e as any).stun ?? 0)); P.ctx.events.emit('knocked', { who: e }); } if (e.hp < this.lastHp - .01) { this.safe = 0; } this.lastHp = e.hp; this.safe += dt; const cap = 50; if (this.safe > 8 && e.hp < cap) e.hp = Math.min(cap, e.hp + dt * 4.2); this.legs = Math.min(1, this.legs + dt * (this.safe > 4 ? .06 : .01)); if (e.hp < 22) this.legs = Math.min(this.legs, .78); P.breath = P.state === P.swim ? P.breath : Math.min(1, P.breath + dt * .5); }
  frame(dt: number) { const P = this.P, e = P.ent; this.low = damp(this.low, this.dead ? 1 : sat((26 - e.hp) / 26), 3, dt); (P as any).lowHealth = this.low; }

  die(cause: string) {
    const P = this.P; if (this.dead || this.busted) return; this.dead = true; this.cause = cause; P.ent.hp = 0; P.ent.alive = false; P.intent.cancel(); P.ride.cancel(); if (P.state === P.ride && P.ride.v) { if (P.ride.two) P.ride.eject([0, 2, 0]); else P.play(['car_dead', 'car_slump'], { fade: .3, loop: true }); } if (P.state !== P.ride) { P.ent.setRagdoll(true); P.go(this.down, { t: 99 }); } P.setSlow('death', .32); P.cam.death(); P.ctx.events.emit('wasted', { pos: [...P.pos], cause, who: P.who }); void this.flow(false);
  }
  bust(from = false) { const P = this.P; if (this.dead || this.busted) return; this.busted = true; P.lock('busted'); P.intent.cancel(); if (P.state === P.ride && P.ride.v && Math.abs(P.ride.v.speed) < 2) void P.ride.leave(); P.play(['hands_up_idle', 'kneel_hands_head'], { loop: true, fade: .4 }); if (!from) P.ctx.events.emit('busted', { pos: [...P.pos], who: P.who, from: 'player' }); void this.flow(true); }
  private async fade(to: number, sec: number) {
    const c = this.P.ctx, hud = (c.game as any)?.hud;
    if (hud?.fade) {
      // A load or cutscene can take over while the clinic is streaming.
      if (!to && this.fadeSerial != null && hud.releaseFade) {
        const serial = this.fadeSerial;
        this.fadeSerial = undefined;
        await hud.releaseFade(serial, sec);
      } else {
        const animation = hud.fade(null, to, sec);
        this.fadeSerial = to ? hud.fadeSerial : undefined;
        await animation;
      }
    }
    else if (c.ui?.fade) await c.ui.fade(to, sec);
    else if (sec > 0) await wait(sec);
  }

  /** A retry or a loaded save supersedes any clinic/police trip, even if the mission is still holding it. */
  cancelRespawn() {
    this.flowId++;
    this.holdRespawn = undefined;
    if (this.fading) {
      this.fading = false;
      void this.fade(0, 0).catch(e => console.warn('[player] clearing respawn fade', e));
    }
    if (this.dead || this.busted) this.restoreBody();
  }

  /** The death card stays up 3.5 seconds. A checkpoint can take over at any await. */
  private async flow(bust: boolean) {
    const P = this.P, c = P.ctx, pos = P.pos.slice(), id = ++this.flowId;
    try {
      await wait(2.7);
      while (id === this.flowId && c.ui?.paused) await wait(.1);
      if (id !== this.flowId) return;
      const H = this.holdRespawn, hold = typeof H === 'function' ? H(P.who, bust ? 'busted' : 'wasted') : H;
      const to = hold ? (await hold) || null : null;
      if (id !== this.flowId) return;
      this.fading = true;
      await this.fade(1, .8);
      if (id !== this.flowId) return;
      const at = to?.pos ? { x: to.pos[0], y: to.pos[1], z: to.pos[2], yaw: to.yaw ?? P.yaw, kind: 'retry' } : { y: NaN, ...(bust ? policeNear(pos) : clinicNear(pos)) };
      const G = c.game;
      if (!hold) G?.addMoney?.(-Math.min(G.money ?? 0, bust ? 350 : 180), bust ? 'fine' : 'clinic');
      c.police?.clear?.();
      if (bust && !to?.pos) P.inventory.confiscate();
      if (!to?.keepTime) c.env.setTime?.(c.env.tod + (bust ? 5 : 3));
      this.restoreBody();
      if (to?.pos) await this.place([at.x, at.y, at.z], at.yaw, id);
      else await this.wake(at.x, at.z, at.yaw, id);
      if (id === this.flowId) c.events.emit('respawn', { pos: [...P.pos], who: P.who, place: at.kind });
    } catch (e) {
      if (id !== this.flowId) return;
      console.warn('[player] interrupted respawn', e);
      // A failed stream must not leave the player in Hold behind an opaque veil.
      if (this.dead || this.busted) this.restoreBody();
      if (P.state === P.hold || P.state === this.down) P.go(P.foot, { speed: 0 });
      c.events.emit('respawn', { pos: [...P.pos], who: P.who, place: 'recovery' });
    } finally {
      if (id === this.flowId) {
        this.holdRespawn = undefined;
        if (this.fading) {
          this.fading = false;
          await this.fade(0, 1.2).catch(e => console.warn('[player] clearing respawn fade', e));
        }
      }
    }
  }

  /** Clear both the animation and combat state. Clearing only the actor's stun lets DamageRules put it straight back. */
  private restoreBody() {
    const P = this.P, e = P.ent;
    if (P.state === P.ride) P.ride.drop();
    P.setSlow('death', null);
    if (this.busted) P.unlock('busted');
    this.dead = this.busted = false;
    e.alive = true; e.hp = this.lastHp = 100; e.armor = 0;
    this.lastHit = null; this.legs = 1; this.safe = 9; this.invul = 3;
    P.stamina = P.breath = 1; P.wet = P.dirt = P.energy = 0;
    (e as any).stun = 0;
    e.stop(undefined, .1);
    P.ctx.combat?.revive?.(e, 100);
    if (e.ragdoll) e.setRagdoll(false);
    (e as any).revive?.();
    P.cam.reset();
  }

  async respawn(p?: V3Like, yaw?: number) {
    const down = this.dead || this.busted;
    this.cancelRespawn();
    if (!down) this.restoreBody();
    if (p) await this.place(p, yaw);
    else { const c = clinicNear(this.P.pos); await this.wake(c.x, c.z, yaw ?? c.yaw); }
  }

  /** At a health post or police station: on the pavement in front of it, for a house may stand on the spot itself.
   * Going there first makes that part of the city load first; the picture is still dark. On a line too slow for
   * that one wakes up on the pavement near where it happened: that ground is there. */
  private async wake(x: number, z: number, yaw?: number, id = this.flowId) {
    const P = this.P, c: any = P.ctx, T = c.game?.travel, valid = () => id === this.flowId;
    if (!T?.outside) return this.place([x, NaN, z], yaw, id);
    const from = [...P.pos], end = performance.now() + 30000, kept = [c.world?.retain?.(from), c.buildings?.retain?.(from)];
    const look = (p: number[], seconds: number) => T.outside(p[0], p[2], valid, seconds).catch(() => null);
    try {
      await Promise.race([this.place([x, NaN, z], yaw, id), wait(24)]);
      if (!valid()) return;
      if (P.state !== P.hold) P.go(P.hold); // the ground may still be missing
      const s = await look([x, NaN, z], Math.max(6, (end - performance.now()) / 1000)) ?? (valid() ? await look(from, 6) : null);
      if (!valid()) return;
      this.invul = Math.max(this.invul, 3);
      await P.teleport(s?.p ?? from, s?.yaw ?? yaw, { ready: true, air: true, valid });
    } finally {
      for (const free of kept) free?.();
      if (P.state === P.hold && !P.moving) P.go(P.foot, { speed: 0 });
    }
  }

  /** Saves made before that: whoever stands on the ground floor of such a house goes out to its door. */
  async leaveWard(valid: () => boolean = () => true) {
    const P = this.P, B: any = P.ctx.buildings, id = B?.at?.(P.pos[0], P.pos[2])?.id;
    const c = id && wardNear(P.pos);
    if (!c || B.at(c.x, c.z)?.id !== id || Math.abs(P.pos[1] - (P.ctx.world?.groundY?.(P.pos[0], P.pos[2]) ?? NaN)) > 2) return;
    const s = await (P.ctx.game as any)?.travel?.outside?.(c.x, c.z, valid);
    if (!s || !valid()) return;
    this.invul = Math.max(this.invul, 3);
    await P.teleport(s.p, s.yaw, { ready: true, air: true, valid });
  }

  private async place(p?: V3Like, yaw?: number, id = this.flowId) {
    const P = this.P;
    const q = p ? [p[0], p[1], p[2]] : (() => { const c = clinicNear(P.pos); return [c.x, NaN, c.z]; })();
    const n = P.ctx.nav as any;
    if (!isFinite(q[1])) {
      const way = n?.walkRoute?.([q[0], 0, q[2]], [q[0] + 30, 0, q[2] + 30]);
      if (way?.length && Math.hypot(way[0][0] - q[0], way[0][2] - q[2]) < 60) { q[0] = way[0][0]; q[2] = way[0][2]; }
    }
    await P.teleport(q, yaw, { valid: () => id === this.flowId });
  }
}
