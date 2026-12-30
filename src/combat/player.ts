// The player's hands: reads the buttons, keeps the weapon on the crosshair, shapes recoil for the camera, and fills the HUD record. Movement and camera belong to the player system.
import { clamp, damp, sat, smooth, wrapAngle } from '../core/math'; import { LAYER } from '../core/types';
import type { Actor, CombatHud, Ctx, Entity } from './types'; import type { Combat } from './hub'; import { castBody, chestOf, newBodyHit } from './limbs'; import { WEAPONS } from './weapons'; import type { Wielder } from './wield'; import { wounds } from './damage';
import { canParry } from './melee';
import { driveByPane } from './cabin';
const KINDS: any[] = ['ped', 'animal'];
export const newHud = (): CombatHud => ({ show: false, weapon: 'fists', es: 'Puños', en: 'Fists', icon: 'fists', kind: 'melee', mag: 0, magSize: 0, reserve: 0, infinite: false, reload: 0, aim: 0, aimStyle: 'none', spread: 0, target: 'none', blocked: null, hits: [], dmg: [], arc: null, arcN: 0, lock: null, guard: false, guardHeld: false, parry: false, counter: false, charge: 0, suppressed: 0, bleeding: 0 });
export class PlayerHands {
  private last: Actor | null = null; private who = ''; private loads: Record<string, any> = {}; private fireT = 0; private debt = [0, 0]; private pend = [0, 0]; private near: Entity[] = []; private hit = newBodyHit(); private tmp = newBodyHit(); private from = [0, 0, 0]; private dir = [0, 0, 1]; private mz = [0, 0, 0]; private bar = [0, 0, 1]; private blk = 0; private friction = 1; private hooked = false; private aimT = 0; private idleT = 0; private swapT = 0; private lockT = 0;
  private eyeTarget = [0, 0, 0];
  readonly aimPoint = [0, 0, 0]; aimDist = 60; aimEnt: Entity | null = null; /** something of the player's is up and could be seen as a threat */ brandish = 0;
  constructor(private ctx: Ctx, private hub: Combat) { }
  get w(): Wielder | null { const e = this.ctx.player?.ent; return e ? this.hub.wielder(e) : null; }
  private hook() { if (this.hooked) return; this.hooked = true; const I = this.ctx.input as any, begin = I.begin; if (typeof begin !== 'function') return; I.begin = () => { begin.call(I); if (I.lastDevice === 'pad' && I.pad && this.friction < 1) { I.lookX *= this.friction; I.lookY *= this.friction; } }; }
  /** camera takes the punch of a shot; most of it comes back */
  recoil(w: Wielder) { const g = w.def.gun!, R = g.recoil, i = Math.min(w.burst - 1, R.pattern.length - 1), p = R.pattern[Math.max(0, i)]; const st = (this.ctx.player as any)?.cover ? .75 : 1, cr = (w.a.gait?.crouch ?? 0) > .5 ? .8 : 1; const up = R.up * p[0] * st * cr * (.62 + .38 * w.aimK), side = R.side * p[1] * st * cr; this.pend[0] += up; this.pend[1] += side; this.debt[0] += up * R.recover; this.debt[1] += side * R.recover; const cam: any = this.ctx.camera; if (cam) { if (g.recoil.back > .05) cam.shake?.(.12, .16); else if (w.def.id === 'service_pistol') cam.shake?.(.035, .09); } this.ctx.input.pad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: g.pellets > 1 ? 140 : 55, strongMagnitude: g.pellets > 1 ? .9 : .35, weakMagnitude: .5 }).catch?.(() => { }); }
  private camera(dt: number, w: Wielder) { const cam: any = this.ctx.camera; if (!cam) return; const k = 1 - Math.exp(-dt * 42), a = this.pend[0] * k, b = this.pend[1] * k; this.pend[0] -= a; this.pend[1] -= b; let pitch = a, yaw = b; const I = this.ctx.input; if (I.lookY > .0004 && this.debt[0] > 0) this.debt[0] = Math.max(0, this.debt[0] - I.lookY * .8); if (Math.abs(I.lookX) > .001) this.debt[1] *= .8; if (w.sinceShot > .07) { const r = 1 - Math.exp(-dt * (w.def.gun?.recoil.rate ?? 7)); const c = this.debt[0] * r, d = this.debt[1] * r; this.debt[0] -= c; this.debt[1] -= d; pitch -= c; yaw -= d; } if (Math.abs(pitch) + Math.abs(yaw) > 1e-6) { if (cam.kick) cam.kick(pitch, yaw); else { cam.pitch = (cam.pitch ?? 0) + pitch; cam.yaw = (cam.yaw ?? 0) + yaw; } } }
  /** where the camera looks: every frame */
  private ray() { const { ctx, from, dir } = this, cam: any = ctx.camera; if (cam?.aimRay) cam.aimRay(from, dir); else { const v = ctx.view; for (let i = 0; i < 3; i++) { from[i] = v.pos[i]; dir[i] = v.fwd[i]; } } const l = Math.hypot(dir[0], dir[1], dir[2]) || 1; dir[0] /= l; dir[1] /= l; dir[2] /= l; }
  /** the world point and the creature under the crosshair: every frame while something is up, ten times a second otherwise */
  private trace(a: Actor, hot: boolean) { if (!hot && (++this.traceN % 6)) return; const { ctx, from, dir, o } = this; chestOf(a, this.mz); /* start beside the shoulder, not behind the back */ const t0 = Math.max(0, (this.mz[0] - from[0]) * dir[0] + (this.mz[1] - from[1]) * dir[1] + (this.mz[2] - from[2]) * dir[2] + .15); for (let i = 0; i < 3; i++) o[i] = from[i] + dir[i] * t0; const max = hot ? 220 : 60, ig = this.ig; ig.length = 0; ig.push((a as any).body ?? -1); const v = a.seat?.v; if (v?.body !== undefined) ig.push(v.body as number); const h = ctx.physics?.raycast(o, dir, max, LAYER.world | LAYER.dynamic | LAYER.vehicle | LAYER.glass | LAYER.debris, ig) ?? null; let best = h ? h.dist : max; this.aimEnt = h?.entity ?? null;
    if ((this.nearN -= 1) <= 0 || !hot) { this.nearN = 7; ctx.ents.near(o, hot ? 130 : 45, KINDS, this.near); } for (const e of this.near) { if (e === a || e.removed || e.alive === false) continue; const x = e.pos[0] - o[0], y = e.pos[1] + .9 - o[1], z = e.pos[2] - o[2], t = x * dir[0] + y * dir[1] + z * dir[2]; if (t < -1 || t > best + 1.5 || x * x + y * y + z * z - t * t > 2.6 + t * .02) continue;
      // Reticle tolerance scales with distance to this person. Using the
      // previous hit (or the sky) could add 28 cm to a companion's body
      // at arm's length and make the shot depend on iteration order.
      if (castBody(e, o, dir, best, this.tmp, .02 + Math.max(0, t) * .0012)) { best = this.tmp.t; this.aimEnt = e; } } this.aimDist = best + t0; for (let i = 0; i < 3; i++) this.aimPoint[i] = o[i] + dir[i] * best; } private traceN = 0; private upT = 0; private foe: Entity | null = null; private foeT = 0; private track = [0, 0, 0]; private nearN = 0; private o = [0, 0, 0]; private ig: number[] = [];
  /** shooting from the wheel with a pad: the most dangerous one near the middle of the picture; the hand needs a moment to get there and stays a little behind somebody fast */
  private seek(a: Actor, dt: number) { const { ctx, hub, from, aimPoint: p, track: k } = this; if ((this.foeT -= dt) <= 0 || !this.foe || this.foe.removed || this.foe.alive === false) { this.foeT = .25; let b: Entity | null = null, bs = .95; const yaw = this.camYaw(); for (const e of ctx.ents.near(a.pos, 52, KINDS, this.near)) { if (e === a || e.kind !== 'ped' || e.removed || e.alive === false || (e as any).ragdoll || hub.relation(e, a) !== 'hostile') continue; const x = e.pos[0] - from[0], z = e.pos[2] - from[2], g = Math.abs(wrapAngle(Math.atan2(x, z) - yaw)); if (g > .8) continue; const s = g + Math.hypot(x, z) * .008 - (e === this.foe ? .14 : 0); if (s < bs) { bs = s; b = e; } } if (b && !this.foe) for (let i = 0; i < 3; i++) k[i] = p[i]; this.foe = b; hub.hud.lock = b; } const f = this.foe; if (!f) return; chestOf(f, this.mz); const q = 1 - Math.exp(-dt * 9); for (let i = 0; i < 3; i++) p[i] = k[i] += (this.mz[i] - k[i]) * q; this.aimEnt = f; this.aimDist = Math.hypot(p[0] - from[0], p[1] - from[1], p[2] - from[2]); }
  private kindOf(e: Entity | null, a: Actor): CombatHud['target'] { if (!e || (e.kind !== 'ped' && e.kind !== 'vehicle')) return 'none'; if (e.alive === false) return 'none'; if (e.kind === 'vehicle') { const d = (e as any).driver; return d && d !== a ? this.kindOf(d, a) : 'none'; } const r = this.hub.relation(e, a); return r === 'hostile' ? e.faction === 'police' ? 'police' : 'hostile' : e.faction === 'police' ? 'police' : r === 'friend' ? 'friend' : 'neutral'; }
  /** pad only: the stick turns slower while the crosshair is over somebody, a little earlier for moving people */
  private assist(dt: number, aiming: boolean) { let f = 1; if (this.ctx.input.lastDevice === 'pad' && aiming) { const e = this.aimEnt; if (e && (e.kind === 'ped' || e.kind === 'player')) f = .52; else { let b = 1; for (const q of this.near) { if (q.alive === false || q === this.last) continue; const dx = q.pos[0] - this.from[0], dy = q.pos[1] + 1.1 - this.from[1], dz = q.pos[2] - this.from[2], l = Math.hypot(dx, dy, dz) || 1; const c = (dx * this.dir[0] + dy * this.dir[1] + dz * this.dir[2]) / l; if (c > .99) b = Math.min(b, .55 + .45 * smooth(0, 1, Math.acos(Math.min(1, c)) / .12)); } f = b; } } this.friction = damp(this.friction, f, 18, dt); }
  cycle(d: number) { const w = this.w; if (!w) return; const L = w.load.items; let i = L.findIndex(x => x.id === ((w as any).pending ?? w.load.cur)); if (i < 0) i = 0; w.equip(L[(i + d + L.length) % L.length].id); }
  private aimToggle = false;
  private chargeHeld = false;
  private shotT = 0;
  private fireBlocked = false;
  private lastWeapon = '';
  private scanT = 0;
  private swingLook = 0;

  reset(a: Actor) {
    this.aimToggle = this.chargeHeld = false;
    this.fireT = this.shotT = this.upT = this.aimT = 0;
    this.lockT = this.scanT = this.swingLook = 0;
    this.foe = null;
    this.debt[0] = this.debt[1] = this.pend[0] = this.pend[1] = 0;
    this.fireBlocked = this.ctx.input.held('fire');
    this.guardClip(a, false);
    Object.assign(this.hub.hud, { lock: null, face: null, guard: false, guardHeld: false, parry: false, counter: false, charge: 0, blocked: null });
  }

  /** Keep the same opponent through small camera corrections. Recheck sight periodically
   * and only retarget on a deliberate sweep of the camera. */
  private lockOn(a: Actor, dt: number) {
    const { hud, melee } = this.hub;
    this.lockT -= dt;
    this.scanT -= dt;
    this.swingLook = this.swingLook * Math.exp(-dt * 5) + this.ctx.input.lookX;
    const sweep = Math.abs(this.swingLook) > .22 && this.lockT <= 0;
    if (hud.lock && !melee.available(a, hud.lock, 6.25, this.scanT <= 0)) {
      hud.lock = null; this.scanT = 0;
    }
    if (sweep || (!hud.lock && this.scanT <= 0)) {
      const target = melee.pick(a, this.camYaw(), 6, 1.2);
      if (target) hud.lock = target;
      this.lockT = .32; this.swingLook = 0;
    }
    if (this.scanT <= 0) this.scanT = .12;
  }

  update(dt: number) {
    const { ctx, hub } = this, P = ctx.player as any, hud = hub.hud, I = ctx.input;
    this.hook();
    if (!P?.ent) { hud.show = false; return; }
    const a: Actor = P.ent, w = hub.wielder(a);
    if (a !== this.last || (P.who ?? 'maca') !== this.who) {
      this.change(a, P.who ?? 'maca');
      this.reset(a);
    }

    const W = wounds(a), F = hub.melee.of(a), police = ctx.police as any;
    const inVeh = P.mode === 'vehicle', foot = P.mode === 'foot' || P.mode === undefined;
    const wheel = I.held('wheel') || !!(ctx.ui as any)?.fan?.isOpen;
    const free = P.control !== false && !P.locked && !ctx.ui?.paused && !ctx.freeCam &&
      !P.vitals?.dead && !P.arrested && !police?.cuffing && !police?.surrendered &&
      !a.ragdoll && !(a as any).gettingUp && a.alive !== false && W.stun <= 0;
    const ok = free && !P.ride?.busy && !P.carrying && !P.inventory?.busy && P.state?.name !== 'down' &&
      (foot && !a.seat || inVeh && (!P.ride || P.ride.phase === 'drive'));
    w.speed = inVeh ? 0 : Math.hypot(a.vel?.[0] ?? 0, a.vel?.[2] ?? 0);
    if (ok && !wheel) {
      if (I.pressed('nextWeapon')) this.cycle(1);
      if (I.pressed('prevWeapon')) this.cycle(-1);
      if (I.pressed('drop') && foot) hub.dropWeapon(a);
    }
    const df = w.def, gun = df.gun, melee = df.kind === 'melee';
    w.stow = !ok || inVeh && (!gun || df.model === 'pump_shotgun');
    const usable = !w.stow && !wheel && w.mode !== 'holster';
    const canFight = usable && foot && !P.cover && P.grounded !== false;
    const changed = this.lastWeapon !== '' && this.lastWeapon !== df.id;
    this.lastWeapon = df.id;
    if (!usable || changed) {
      if (F.move || F.dodge > 0 || F.queued || F.guard || F.open > 0) hub.melee.cancel(a);
      this.reset(a);
      if (w.stow) { w.cancel(); w.up = 0; }
    }
    if (!I.held('fire') || I.pressed('fire') && usable) this.fireBlocked = false;
    const pedals = inVeh && I.lastDevice === 'pad' && (a.seat?.i ?? 0) === 0;
    const up = pedals && usable && I.held('jump');
    this.upT = up ? this.upT + dt : 0;
    const toggle = !!(ctx.settings?.user as any)?.holdToggle?.aim;
    if (!usable || pedals || !toggle) this.aimToggle = false;
    else if (I.pressed('aim')) this.aimToggle = !this.aimToggle;
    const aimBtn = pedals ? up : usable && (toggle ? this.aimToggle : I.held('aim'));
    const press = usable && !pedals && I.pressed('fire') && !this.fireBlocked;
    const held = pedals ? up && this.upT > .3 && w.readyK > .85 : usable && I.held('fire') && !this.fireBlocked;
    if (w.fired) this.shotT = 0;
    if (gun && press && !w.reloading) {
      // A tap often ends before the arm has cleared the holster or cover.
      this.shotT = Math.max(P.cover ? .45 : .18, w.mode === 'equip' ? w.dur - w.t + .1 : 0);
      w.fired = false;
    }
    const fireBtn = held || press || this.shotT > 0;
    this.shotT = Math.max(0, this.shotT - dt);
    this.ray(); this.trace(a, aimBtn || fireBtn || w.aimK > .02 || w.sinceShot < 1);
    const guardHeld = melee && canFight && aimBtn;
    if (up) this.seek(a, dt);
    else {
      this.foe = null;
      if (guardHeld) this.lockOn(a, dt);
      else { hud.lock = null; this.scanT = this.swingLook = 0; }
    }
    w.aim = usable && (gun ? aimBtn || !!P.cover && (fireBtn || w.sinceShot < .45) : df.kind === 'throw' && aimBtn);
    w.exitPane = gun && inVeh && (w.aim || fireBtn) ? driveByPane(a.seat, this.aimPoint) : null;
    const obstructed = w.exitPane === -1 || !!P.cover &&
      (!P.cover.ready || !!gun && fireBtn && !this.clearOfCover(a, w));
    // Block the round, but keep the physical trigger down. Sweeping the
    // sights past a car pillar or a cover edge mustn't rearm a pistol.
    w.trigger = !!gun && usable && fireBtn;
    w.shotBlocked = obstructed;
    w.point = null;
    if (w.stow) a.aimAt = null;
    else if (gun) {
      if (w.aim || w.trigger || w.sinceShot < 1.6 || (w.up > 0 && w.readyK > .4)) w.point = this.aimPoint;
      const face = w.aim || w.trigger || w.sinceShot < 1.2;
      this.aimT = face ? .25 : Math.max(0, this.aimT - dt);
      a.aimAt = face || this.aimT > 0 ? this.aimPoint : null;
      // A counter just beyond the eyes can be above or behind the wrists.
      // Pose along the sightline in first person. Keep the actual nearby
      // point on w.point for the projectile and the barrel obstruction test.
      if (a.aimAt && !inVeh && ctx.camera?.mode === 'first' && this.aimDist < 15) {
        for (let i = 0; i < 3; i++) this.eyeTarget[i] = this.from[i] + this.dir[i] * 15;
        a.aimAt = this.eyeTarget;
      }
      w.steady = (P.cover ? .72 : 1) * ((a.gait?.crouch ?? 0) > .5 ? .78 : 1) * (P.focus ? .6 : 1);
      const pad = I.lastDevice === 'pad';
      const nearFoe = pad && canFight && I.pressed('melee') && !!hub.melee.pick(a, this.camYaw(), 1.7, .9);
      if (usable && I.pressed('reload') && !nearFoe) w.reload();
      if (canFight && I.pressed('melee') && (!pad || nearFoe)) hub.melee.attack(a, 'whip', { yaw: this.camYaw() });
    } else if (melee) {
      if (hud.lock) {
        chestOf(hud.lock, this.mz);
        a.aimAt = [this.mz[0], this.mz[1] + .15, this.mz[2]];
      } else a.aimAt = null;
      if (canFight) {
        const yaw = hud.lock ? Math.atan2(hud.lock.pos[0] - a.pos[0], hud.lock.pos[2] - a.pos[2]) : this.camYaw();
        const o = { target: hud.lock ?? undefined, yaw };
        if (guardHeld && I.pressed('jump')) {
          const m = this.stick();
          hub.melee.dodge(a, m ? m[0] : -Math.sin(yaw), m ? m[1] : -Math.cos(yaw));
          this.chargeHeld = false;
        } else if (I.pressed('melee')) {
          hub.melee.attack(a, guardHeld ? 'shove' : 'kick', { ...o, low: (a.gait?.crouch ?? 0) > .5 });
          this.chargeHeld = false;
        } else if (press) {
          this.fireT = 0;
          this.chargeHeld = true;
          hub.melee.attack(a, F.open > 0 ? 'counter' : 'light', o);
        }
        if (held && this.chargeHeld && (this.fireT += dt) >= .3) {
          this.chargeHeld = false;
          hub.melee.attack(a, 'heavy', o);
        }
      }
      if (!canFight || !held) this.chargeHeld = false;
    } else {
      a.aimAt = w.aim ? this.aimPoint : null;
      const v = hub.thrown.along(this.dir, df.throw!.speed);
      if (w.aim && w.mode !== 'throw') {
        w.grip(this.mz, [0, 0, 0, 1]);
        const o = [this.mz[0] + this.dir[0] * .35, Math.max(this.mz[1], a.pos[1] + 1.55), this.mz[2] + this.dir[2] * .35];
        hub.thrown.preview(o, v, (a as any).body);
      }
      if (press && canFight) w.throwAtPoint(v);
      if (w.mode === 'throw') w.steer(v);
      if (canFight && I.pressed('melee')) hub.melee.attack(a, 'kick', { yaw: this.camYaw() });
    }
    if (w.mode !== 'throw' || w.t === 0) w.lit = df.id === 'fire_bottle' && (w.aim || w.mode === 'throw');
    hub.melee.guard(a, guardHeld && !held && !hub.melee.busy(a));
    this.guardClip(a, F.guard);
    hud.guard = F.guard; hud.guardHeld = guardHeld; hud.parry = canParry(F); hud.counter = F.open > 0;
    const busy = F.move && F.t < F.hitT + .1;
    hud.face = !usable ? null : (gun && (w.aim || w.trigger || w.sinceShot < .9) || df.kind === 'throw' && (w.aim || w.mode === 'throw')) ? this.camYaw()
      : busy && F.face !== null ? F.face : hud.lock ? Math.atan2(hud.lock.pos[0] - a.pos[0], hud.lock.pos[2] - a.pos[2]) : guardHeld || F.dodge > 0 ? this.camYaw() : null;
    // Carry the zero-velocity end of the dodge into the motor so braking and facing
    // are still controlled when the leading step finishes.
    if (F.pushT > 0 || busy || F.dodge > 0) P.lunge?.(F.push, hud.face);
    if (gun && w.point && w.readyK > .5) {
      if (obstructed) { hud.blocked = this.aimPoint.slice(); this.blk = 0; }
      else if ((this.blk -= dt) <= 0) { this.blk = .06; hud.blocked = this.muzzleBlocked(a, w); }
    } else hud.blocked = null;
    w.blockedAt = hud.blocked; this.assist(dt, w.aim); this.camera(dt, w);
    if (usable && (gun && (w.aim || w.trigger) || melee && df.id !== 'fists')) this.brandish = Math.min(5, this.brandish + dt); else this.brandish = Math.max(0, this.brandish - dt * 2);
    // --- HUD
    const now = ctx.time.now; hud.weapon = df.id; hud.es = df.es; hud.en = df.en; hud.icon = df.id; hud.kind = df.kind; hud.mag = gun ? w.item.mag : df.kind === 'throw' ? w.item.n : 0; hud.magSize = gun ? gun.mag : 0; hud.reserve = w.reserve(); hud.infinite = !!w.load.infinite; hud.reload = w.reloadK; hud.aim = w.aimK; hud.aimStyle = gun || df.kind === 'throw' ? df.aimStyle : hud.lock ? 'melee' : 'none'; if (melee && hud.lock) hud.aim = damp(hud.aim, 1, 1e3, dt); hud.spread = gun ? w.spread() : 0; hud.target = this.kindOf(this.aimEnt, a); hud.arc = df.kind === 'throw' && w.aim ? hub.thrown.arc : null; hud.arcN = hud.arc ? hub.thrown.arcN : 0; hud.charge = melee && this.chargeHeld ? sat(this.fireT / .3) : 0; hud.suppressed = w.suppress; hud.bleeding = W.bleed > 0 ? sat(W.bleed / 4) : 0; hud.stamina = F.stamina;
    this.idleT = w.aim || w.trigger || w.reloading || F.move || hud.lock || w.sinceShot < 3 ? 0 : this.idleT + dt; this.swapT = w.idle ? this.swapT + dt : 0; hud.show = usable && (this.idleT < 4 || df.kind !== 'melee' && this.swapT < 6); while (hud.hits.length && now - hud.hits[0].t > 1.2) hud.hits.shift(); while (hud.dmg.length && now - hud.dmg[0].t > 2.5) hud.dmg.shift(); this.mirror(P, w); }
  /** leaving the guard stance is the job of the walk style; without it, a clip on the upper body */
  private guardClip(a: Actor, on: boolean) { const w = (a as any).wield as Wielder | undefined; if (w?.armed && w.def.kind === 'melee') on = false; const was = (a as any).guardOn; if (on === !!was) return true; (a as any).guardOn = on; if (on) this.hub.clips.play(a, 'block', { loop: true, upper: true, fade: .14 }); else { const c = this.hub.clips.find(a, 'block'); if (c) a.stop(c, .16); } return true; }
  private camYaw() { return Math.atan2(this.dir[0], this.dir[2]); }
  private stick(): number[] | null { const I = this.ctx.input, x = I.axis('left', 'right'), y = I.axis('back', 'fwd'); if (Math.hypot(x, y) < .3) return null; const c = this.ctx.camera?.yaw ?? this.camYaw(); const s = Math.sin(c), k = Math.cos(c); return [s * y - k * x, k * y + s * x]; }
  /** Animation and IK follow the motor. The motor can be up while the pistol is
   * still behind the wall, or already clipping through it. Check both segments. */
  private clearOfCover(a: Actor, w: Wielder): boolean {
    const ph = this.ctx.physics;
    if (!ph) return true;
    const { mz, bar, o, aimPoint } = this;
    chestOf(a, o);
    w.muzzle(mz);
    const mask = LAYER.world | LAYER.vehicle | LAYER.dynamic;
    for (let i = 0; i < 2; i++) {
      const from = i ? mz : o, to = i ? aimPoint : mz;
      for (let j = 0; j < 3; j++) bar[j] = to[j] - from[j];
      const d = Math.hypot(...bar);
      if (d < .01) continue;
      for (let j = 0; j < 3; j++) bar[j] /= d;
      if (ph.raycast(from, bar, i ? Math.min(1.3, d + .02) : d + .02, mask, a.body ?? -1)) return false;
    }
    return true;
  }

  /** something between the muzzle and the crosshair? */
  private muzzleBlocked(a: Actor, w: Wielder): number[] | null { const { mz, bar, aimPoint: p } = this; w.muzzle(mz, bar); const x = p[0] - mz[0], y = p[1] - mz[1], z = p[2] - mz[2], l = Math.hypot(x, y, z); if (l < .6) return null; const ig = [(a as any).body ?? -1]; if (a.seat?.v?.body !== undefined) ig.push(a.seat.v.body as number); const h = this.ctx.physics?.raycast(mz, [x / l, y / l, z / l], l - .12, LAYER.world | LAYER.vehicle | LAYER.dynamic, ig); return h && h.dist < l - Math.max(.45, l * .03) ? h.point.slice() : null; }
  /** the other lead takes over: everybody keeps their own things */
  private change(a: Actor, who: string) { const old = this.last; if (old && old !== a && !old.removed) { const ow = this.hub.wielder(old); ow.shotBlocked = false; this.loads[this.who] = ow.save(); if (old.kind !== 'player') { ow.aim = ow.trigger = false; ow.equip('fists', true); } } else if (old === a && this.who && this.who !== who) { this.loads[this.who] = this.hub.wielder(a).save(); } if (this.who !== who || old !== a) { const w = this.hub.wielder(a); if (this.loads[who]) w.restore(this.loads[who]); } this.last = a; this.who = who; this.debt[0] = this.debt[1] = this.pend[0] = this.pend[1] = 0; (a as any).brain = 'player'; this.hub.rules.install(a); }
  private mirror(P: any, w: Wielder) { const inv = P.inventory; if (!inv) return; const L = w.load; const sig = L.cur + L.items.map(i => i.id + i.mag + i.n).join() + L.ammo['9mm'] + '|' + L.ammo['12g']; if (sig === (this as any).sig) return; (this as any).sig = sig; try { inv.weapons = L.items.filter(i => i.id !== 'fists').map(i => ({ id: i.id, clip: i.mag, ammo: WEAPONS[i.id].gun ? L.ammo[WEAPONS[i.id].gun!.ammo] : i.n })); } catch { /* read-only mirror */ } try { P.weapon = L.cur === 'fists' ? null : w.def; } catch { /* getter */ } }
  save() { const w = this.w; if (w && this.who) this.loads[this.who] = w.save(); return { loads: this.loads }; }
  load(s: any) { this.loads = s?.loads ?? {}; const w = this.w; if (w && this.who) w.restore(this.loads[this.who] ?? null); }
  static clampYaw = (y: number, c: number, m: number) => c + clamp(wrapAngle(y - c), -m, m);
}
