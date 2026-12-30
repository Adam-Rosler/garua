// Tandem paraglider: laying out and raising the wing, the launch run, gliding, soaring the cliff, spiral, stall, flare, landing where you like, crashing where you do not.
// Point mass with a lift curve that answers brakes, speed bar and weight shift like a 40 m² tandem wing at 185 kg: trim 10.4 m/s, sink 1.1–1.2 m/s, best sink about 1.0, full bar 13 m/s.
import { LAYER, type Actor, type Q4Like, type V3Like } from '../core/types';
import { clamp, damp, quat, sat, smooth, v3, wrapAngle } from '../core/math';
import { Airflow } from './airflow';
import { PARAPUERTO } from './places';
import { approach, ease, fromYaw, noise1, rest, rotY } from './util';
import type { Mode, Player, State } from './player';

const RHO = 1.18, S = 40, M = 185, G = 9.81, LINE = 7.1, SPAN = 11.2;
/** The simulated point is where the feet of a standing pilot would be. HANG = karabiners above it; SIT = karabiners above the root of the seated pose (y, z). */
const HANG = 1.27, SIT = [.9, .05], SITF = .75;
export interface GliderData { issue?: 'wind' | 'blocked'; state: 'layout' | 'raise' | 'run' | 'fly' | 'stall' | 'spiral' | 'landing'; airspeed: number; ground: number; vario: number; sink: number; alt: number; agl: number; bank: number; brakes: [number, number]; bar: number; wind: [number, number, number]; lift: number; time: number; gain: number; dist: number; ears: number }
export class Glide implements State {
  readonly name = 'glide'; readonly mode: Mode = 'glide'; readonly air: Airflow; data: GliderData | null = null; phase: GliderData['state'] = 'layout'; private t = 0; private flyT = 0;
  v = [0, 0, 0]; private wv = [0, 0, 0]; private bl = 0; private br = 0; private bar = 0; /** the key that made the launch run is still held: not yet a foot on the speed bar */ private barOk = true; private ws = 0; psi = 0; phi = 0; private dphi = 0; private cl = .7; private dcl = 0; /** slow angle of the flight path */ private gamma = 0; private stallT = 0; private stalled = false; private spiralT = 0; private hold = 0; private ears = 0; private colL = 0; private colR = 0; private probeT = 0; agl = 0; private vario = 0; private top = 0; /** seconds since the pilot sat back into the harness, −1 = legs still running */ private sitT = -1; private legs = ''; private runV = 0; private raise = 0; private L = [0, 1, 0]; private swing = 0; private dswing = 0; private start = [0, 0, 0]; private wing: any = null; private wingQ = [0, 0, 0, 1]; private hang = [0, 0, 0]; private launches: { pos: number[]; yaw: number; r: number; it: any }[] = []; passenger: Actor | null = null; private stamp = 0; private wasPhase = ''; private laid = [0, 0, 0]; private leftover: { w: any; t: number }[] = [];
  private school = false;
  private blocked = 0;
  constructor(private P: Player) { this.air = new Airflow(P.ctx); }
  init() {
    // The finale uses the same lawn and E key for the breakfast conversations.
    // Its own tandem launch must be the only way to leave the ground.
    this.addLaunch({
      // Include the marked launch at the lip as well as the original lawn.
      // Set the lines out on the clear runway, away from hedges and the kiosk.
      pos: [PARAPUERTO.x - 3, NaN, PARAPUERTO.z + 2], yaw: PARAPUERTO.yaw, r: PARAPUERTO.r + 4,
      ramp: [-939.27, 70.72, 508.5],
      enabled: () => this.P.ctx.game?.mission?.id !== 'm19' && Math.abs(this.P.p[1] - 70.72) < 3,
    });
  }
  addLaunch(o: { pos: V3Like; yaw: number; r?: number; ramp?: V3Like; enabled?: () => boolean }) { const P = this.P, r = o.r ?? 6, L = { pos: [o.pos[0], o.pos[1], o.pos[2]], yaw: o.yaw, r, it: null as any }; const at = [L.pos[0], 0, L.pos[2]]; L.it = P.ctx.ents.addInteraction({ pos: () => { const d = Math.hypot(P.p[0] - L.pos[0], P.p[2] - L.pos[2]), k = d > r - 1 ? (r - 1) / Math.max(d, .01) : 1; at[0] = L.pos[0] + (P.p[0] - L.pos[0]) * k; at[2] = L.pos[2] + (P.p[2] - L.pos[2]) * k; at[1] = P.p[1]; return at; }, radius: 1.6, priority: -.6, label: o.ramp ? { es: 'Preparar el parapente en la rampa', en: 'Set up the wing at the ramp' } : { es: 'Volar en parapente', en: 'Fly the paraglider' }, enabled: () => P.state === P.foot && P.grounded && !P.locked && (o.enabled?.() ?? true), action: () => { void this.prepare({ pos: o.ramp, yaw: L.yaw }); } }); (L.it as any).noLook = true; this.launches.push(L); return { remove: () => { P.ctx.ents.removeInteraction(L.it); this.launches = this.launches.filter(x => x !== L); } }; }

  /** wing laid out behind the pilot, ready to be raised with W */
  async prepare(o: { pos?: V3Like; yaw?: number; passenger?: Actor | null; air?: boolean; speed?: number } = {}): Promise<boolean> {
    const P = this.P, U = P.ctx.ui; await this.air.load(); const w = this.air.speed(); if (w > 11.5 && !o.air) { U?.toast?.('Demasiado viento para volar', 'Too windy to fly', { kind: 'bad' }); return false; } if (P.state === P.ride) P.ride.drop(); if (o.pos) await P.teleport(o.pos, o.yaw, { air: !!o.air }); else if (o.air) P.p[1] += .01; this.passenger = o.passenger ?? null; this.psi = o.yaw ?? P.y1;
    this.wingFold(); if (!o.air && P.state === P.foot) await P.intent.drive(P.p, { yaw: this.psi, stop: .5, timeout: 2.5 }); if (!o.air) this.lane(P.p, this.psi); P.go(this, { air: !!o.air, speed: o.speed }); return true;
  }
  begin(o: { air?: boolean; speed?: number } = {}) {
    const P = this.P; P.intent.jumpT = 9; this.t = 0; this.flyT = 0; this.bl = this.br = this.bar = this.ws = 0; this.phi = this.dphi = 0; this.cl = .7; this.dcl = 0; this.gamma = -.115; this.stalled = false; this.stallT = this.spiralT = this.hold = this.ears = this.colL = this.colR = 0; this.runV = 0; this.raise = 0; this.swing = this.dswing = 0; this.vario = 0; this.top = P.p[1]; this.start = P.p.slice(); P.crouching = false; this.agl = o.air ? 50 : 0; this.probeT = 0; this.sitT = -1; this.legs = ''; const f = fromYaw(this.psi, 0, -LINE, [0, P.p[1], 0], P.p); f[1] = P.floorAt(f[0], P.p[1] + 2, f[2], 12); this.laid = f; this.wing = (P.ctx.vehicles as any)?.wing?.({ color: P.who === 'teo' ? 'teo' : 'maca', pos: f }) ?? null; this.data = { state: 'layout', airspeed: 0, ground: 0, vario: 0, sink: 0, alt: P.p[1], agl: 0, bank: 0, brakes: [0, 0], bar: 0, wind: [0, 0, 0], lift: 0, time: 0, gain: 0, dist: 0, ears: 0 }; const L: any = P.char; if (o.air) { this.L = [0, 1, 0]; this.A = [0, 1, 0]; const s = o.speed ?? 10.4; this.air.at(P.p[0], P.p[1], P.p[2], 60, this.wv); this.v = [Math.sin(this.psi) * s + this.wv[0], -1.1, Math.cos(this.psi) * s + this.wv[2]]; this.raise = 1; this.flyT = 3; this.sitT = 9; this.set('fly'); L?.enable?.(false); } else this.set('layout'); if (this.passenger) { (this.passenger as any).brain = 'player'; }
    this.school = !o.air && Math.hypot(P.p[0] - PARAPUERTO.x, P.p[2] - PARAPUERTO.z) < 36 && Math.abs(P.p[1] - 70.72) < 3;
    this.blocked = 0;
    P.ctx.events.emit('glider', { on: true, who: P.ent });
  }
  end() { const P = this.P; this.wingFold(); this.data = null; this.phase = 'layout'; const G = (P.ent as any).grasp; if (G) G[0] = G[1] = null; (P.char as any)?.enable?.(true); P.char?.teleport(P.p); P.ent.ikL = P.ent.ikR = null; P.ctx.events.emit('glider', { on: false, who: P.ent }); P.base(null, { fade: .25 }); const a: any = this.passenger, fell = this.fell; this.passenger = this.fell = null; if (a) { a.stop(undefined, .3); a.gait.style = undefined; a.gait.speed = 0; a.seat = null; if (fell && a.setRagdollVel) { rotY(a.quat, a.yaw ?? this.psi); a.brain = 'game'; a.stun = 1.8; a.setRagdollVel(fell); } else this.pax = { a, t: 0, q: [a.quat[0], a.quat[1], a.quat[2], a.quat[3]], p: [a.pos[0] - P.pos[0], a.pos[1] - P.pos[1], a.pos[2] - P.pos[2]] }; } }
  /** speed with which both are thrown to the ground */ private fell: number[] | null = null; /** still strapped to the pilot while running out the landing */ private pax: { a: any; t: number; q: number[]; p: number[] } | null = null;
  private runOut(dt: number) {
    const x = this.pax!, P = this.P, a = x.a, y = P.yaw, v = P.foot.sp; x.t += dt; const k = smooth(0, .35, x.t), d = .5 + .2 * smooth(0, .6, x.t), s = Math.sin(y) * d, c = Math.cos(y) * d, q = a.pos as number[]; if (a.removed) { this.pax = null; return; }
    q[0] = P.pos[0] + x.p[0] + (s - x.p[0]) * k; q[2] = P.pos[2] + x.p[2] + (c - x.p[2]) * k; const g = P.floorAt(q[0], P.pos[1] + .6, q[2], 2.5); q[1] = P.pos[1] + x.p[1] * (1 - k) + (Math.abs(g - P.pos[1]) < .7 ? g - P.pos[1] : 0) * k; rotY(this.tq, y); quat.slerp(a.quat, x.q, this.tq, k); a.yaw = y; a.gait.speed = v; a.gait.strafe = 0; for (let i = 0; i < 3; i++) a.vel[i] = P.act[i]; P.ctx.ents.moved(a);
    if (P.state !== P.foot || x.t > .7 && v < .3 || x.t > 3.2) { this.pax = null; a.gait.speed = 0; a.brain = 'game'; }
  }
  private set(s: GliderData['state']) { this.phase = s; this.t = 0; const P = this.P; if (s === 'layout') P.play('glide_launch', { upper: true, loop: true, fade: .4, speed: .12, weight: .75 }); else if (s === 'raise') P.play('glide_launch', { upper: true, loop: true, fade: .3, speed: .5 }); else if (s === 'run') P.play('glide_launch', { upper: true, loop: true, fade: .15, speed: 1.2 }); else if (P.ent.actU) P.ent.stop('glide_launch', .3); }
  /** a wing that is still up is dropped (starting again) */ private wingFold() { if (this.wing) { this.fold(this.wing); this.wing = null; } }

  fixed(dt: number) {
    const P = this.P, I = P.intent, p = P.p; this.t += dt; P.crouchK = 0; const pad = P.ctx.input.lastDevice === 'pad', on = !P.locked, bL = pad && on ? P.ctx.input.get('aim') : 0, bR = pad && on ? P.ctx.input.get('fire') : 0;
    this.air.at(p[0], p[1] + LINE, p[2], Math.max(2, this.agl + LINE), this.wv); if ((this.probeT -= dt) <= 0) { this.probeT = .06; const f = P.floorAt(p[0], p[1] + 1, p[2], 400); this.agl = Math.max(0, p[1] - Math.max(f, P.waterY > -1e8 ? P.waterY : -1e9)); }
    if (this.phase === 'layout' || this.phase === 'raise' || this.phase === 'run') this.ground(dt); else this.fly(dt, I.x, I.y, bL, bR); if (this.data) this.hud(dt);
  }
  // ---- on the lawn
  private ground(dt: number) {
    const P = this.P, I = P.intent, p = P.p, C = P.char; const head = -(this.wv[0] * Math.sin(this.psi) + this.wv[2] * Math.cos(this.psi)); // headwind
    if (P.grounded && (I.useTap || I.enterTap) && (this.phase !== 'layout' || this.t > .6)) {
      I.useTap = I.enterTap = false;
      P.go(P.foot, { speed: 0 }); return;
    }
    if (this.phase === 'layout') {
      if (I.y > .3 && this.t > .4) this.set('raise');
      else if (I.y < -.5 && this.t > .6) { P.go(P.foot, { speed: 0 }); return; }
    }
    if (this.phase === 'raise') {
      this.raise = Math.min(1, this.raise + dt / (1.5 + 1.2 * sat(1 - head / 5)));
      // Releasing forward with the wing up used to leave the pilot creeping
      // forever: two opposing speed filters settled above zero.
      this.runV = damp(this.runV, I.y > .3 ? .8 * sat(this.raise * 2) : 0, I.y > .3 ? 3 : 6, dt);
      if (I.y < -.5) {
        this.raise -= dt * 2;
        if (this.raise <= 0) { this.raise = this.runV = 0; this.set('layout'); }
      }
      if (this.raise >= 1 && I.y > .3) this.set('run');
    }
    if (this.phase === 'run') {
      // With no headwind the usual 5.6 m/s run cannot reach the 6 m/s
      // airspeed gate. Use the pilot's existing sprint on the school runway.
      const light = this.school && head < .8;
      const want = I.y > .2 ? (I.sprint || light ? 6.4 : 5.6) : 0;
      const V = Math.max(0, this.runV + head), q = .5 * RHO * S * V * V, drag = q * .12 / M;
      this.runV = clamp(this.runV + ((want > this.runV ? 3.6 : -5) - drag * .6) * dt, 0, 7);
      if (I.y < -.4 && this.t > .3) {
        this.raise -= dt * 1.4;
        if (this.raise < .4) { this.set('layout'); this.raise = this.runV = 0; }
      }
      this.cl = .85;
      this.psi = wrapAngle(this.psi - I.x * .7 * dt);
      const sin = Math.sin(this.psi), cos = Math.cos(this.psi);
      const f = P.floorAt(p[0], p[1] + .6, p[2], 3);
      const lift = q * .98 / (M * G);
      // The capsule follows a sloped cliff downhill. Look one stride ahead
      // instead of waiting for an air gap directly beneath the pilot's feet.
      const drop = this.school && this.runV > 3.5 && p[1] - P.floorAt(p[0] + sin * 1.8, p[1] + .6, p[2] + cos * 1.8, 6) > .8;
      const ready = this.school ? (drop || p[1] - f > .45) && V > 6 : lift > 1.02 || (p[1] - f > .45 && V > 6);
      if (this.t > .35 && ready) {
        this.v = [sin * this.runV, .35, cos * this.runV]; this.cl = .95; this.dcl = 0;
        this.flyT = 0; this.start = p.slice(); this.top = p[1]; (C as any)?.enable?.(false);
        this.sitT = -1; this.legs = ''; this.barOk = false; this.set('fly');
        P.ctx.events.emit('launch', { who: P.ent, pos: p.slice(), speed: this.runV, wind: head }); return;
      }
    }
    const ox = p[0], oy = p[1], oz = p[2]; const vy = P.grounded ? 0 : P.v[1] - G * dt * .55; P.wish3[0] = Math.sin(this.psi) * this.runV; P.wish3[1] = vy; P.wish3[2] = Math.cos(this.psi) * this.runV; P.v[1] = vy; if (C) { C.move(P.wish3, dt); for (let i = 0; i < 3; i++) p[i] = C.pos[i]; P.grounded = C.grounded; } else { p[0] += P.wish3[0] * dt; p[2] += P.wish3[2] * dt; p[1] = P.floorAt(p[0], p[1] + .5, p[2]); } P.act[0] = (p[0] - ox) / dt; P.act[1] = (p[1] - oy) / dt; P.act[2] = (p[2] - oz) / dt; P.y1 = wrapAngle(P.y0 + clamp(wrapAngle(this.psi - P.y0) * 8, -4, 4) * dt); P.gait(this.runV, 0, P.turn, 0); for (let i = 0; i < 3; i++) this.v[i] = P.act[i];
    const stuck = this.phase === 'run' && I.y > .2 && this.runV > 2 && Math.hypot(P.act[0], P.act[2]) < .7;
    this.blocked = stuck ? this.blocked + dt : 0;
    this.data!.issue = this.blocked > .65 || (this.school && Math.cos(this.psi - PARAPUERTO.yaw) < .65)
      ? 'blocked' : head < .8 ? 'wind' : undefined;
    const lean = this.phase === 'layout' ? 0 : this.raise; const a = (1 - ease.soft(lean)) * 1.62; this.L[0] = -Math.sin(this.psi) * Math.sin(a); this.L[1] = Math.cos(a); this.L[2] = -Math.cos(this.psi) * Math.sin(a);
  }
  // ---- in the air
  private fly(dt: number, sx: number, sy: number, padL: number, padR: number) {
    const P = this.P, I = P.intent, p = P.p, v = this.v, agile = P.leads.spec(P.who).skill === 'agile'; this.flyT += dt; if (P.locked) { sx = sy = 0; }
    // hands and feet: S pulls both brakes (a little at first, deep when held: slow, but it still flies), S with sprint all the way (that is a stall), A/D brake + weight shift, W speed bar, space folds the tips
    const pull = Math.max(0, -sy); this.hold = pull > .5 ? this.hold + dt : 0; const all = pull > .5 && I.sprint, flare = this.agl < 7 && pull > .4; /* the closer to the ground the deeper the pull: a flare that starts a little early still ends softly */ const sym = flare ? pull * clamp(1.3 - this.agl / 3.4, .4, 1) : pull * (.55 + .29 * smooth(1.1, 2.4, this.hold) + (all ? .3 : 0)); const most = flare || all ? 1 : .88, tl = Math.max(Math.min(most, sym + Math.max(0, -sx) * .52), padL), tr = Math.max(Math.min(most, sym + Math.max(0, sx) * .52), padR), rb = flare ? 3.4 : 1.9; this.bl = approach(this.bl, tl, rb * dt); this.br = approach(this.br, tr, rb * dt); this.ws = approach(this.ws, sx, 2.2 * dt); if (sy < .2 || this.flyT > 5 && this.agl > 15) this.barOk = true; this.bar = approach(this.bar, this.barOk ? sat(sy) : 0, 1.1 * dt); this.ears = approach(this.ears, I.jumpHeld && !flare ? 1 : 0, .8 * dt); const b = (this.bl + this.br) / 2, diff = this.br - this.bl;
    const ax = v[0] - this.wv[0], ay = v[1] - this.wv[1], az = v[2] - this.wv[2], V = Math.max(.5, Math.hypot(ax, ay, az)), ux = ax / V, uy = ay / V, uz = az / V;
    // side vector of the flow (to the right) and lift direction
    let rx = -uz, rz = ux; const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;
    const n0 = -rz * uy, n1 = rz * ux - rx * uz, n2 = rx * uy; const c = Math.cos(this.phi), s = Math.sin(this.phi); const L = this.L; L[0] = n0 * c + rx * s; L[1] = n1 * c; L[2] = n2 * c + rz * s;
    // bank: weight shift and the inner brake; held long and hard it winds up into a spiral
    const u = clamp(this.ws * .5 + diff * .95, -1, 1); this.spiralT = Math.abs(u) > .8 && !this.stalled ? this.spiralT + dt : Math.max(0, this.spiralT - dt * 1.6); const wound = smooth(2.2, 5.5, this.spiralT); const col = this.colR - this.colL; const phT = u * (.62 + .5 * wound) + col * .8 + .05 * noise1(P.ctx.time.now * .5, 31) * sat(this.wv[1] * .3 + .4), om = (agile ? 1.75 : 1.5) * (1 - .35 * wound); this.dphi += (om * om * (phT - this.phi) - 1.45 * om * this.dphi) * dt; this.phi = clamp(this.phi + this.dphi * dt, -1.25, 1.25);
    // lift coefficient follows brakes and bar with the swing of the pendulum
    const gam = Math.asin(clamp(uy, -1, 1)); this.gamma += (gam - this.gamma) * (1 - Math.exp(-dt / 1.9)); const calm = clamp((this.gamma - gam) * .85, -.22, .22); /* the attitude of the wing lags behind its path: a steeper descent meets a higher angle of attack, that is what calms the long pitching */ const clT = this.stalled ? .28 : .70 + .5 * b + .1 * Math.abs(diff) - .24 * this.bar + calm; const w = this.stalled ? 5 : 2.5; this.dcl += (w * w * (clT - this.cl) - 2 * .5 * w * this.dcl) * dt; this.cl = clamp(this.cl + this.dcl * dt, .15, 1.5);
    // flare: practised hands hold the wing just off the ground while the speed bleeds away; started too high it runs out of speed, too late it runs out of height
    let fl = 0; if (flare && !this.stalled) { const q1 = .5 * RHO * S * V * V / M, sk = clamp(this.agl * .42, .3, 1.3), need = clamp((G + 4 * (-sk - v[1])) / Math.max(1, q1 * L[1]), .5, 1.6); this.cl += (need - this.cl) * (1 - Math.exp(-dt * 7)); this.dcl = 0; fl = pull * sat((7.5 - this.agl) / 3); }
    if (!this.stalled) { this.stallT = this.cl > 1.17 && V < (flare ? 5 : 8.4) ? this.stallT + dt : Math.max(0, this.stallT - dt * 2); if (this.stallT > (this.agl < 6 ? 2.2 : 1.1)) { this.stalled = true; this.set('stall'); P.cam.trauma(.35); P.ctx.audio?.play?.('wing_collapse', { follow: P.ent, gain: .9 }); } } else if (b < .3) { this.stallT -= dt * 2; if (this.stallT < 0) { this.stalled = false; this.stallT = 0; this.cl = .45; this.dcl = 0; this.set('fly'); } } else this.stallT = 1;
    const area = S * (1 - .32 * this.ears) * (1 - .38 * Math.min(1, this.colL + this.colR)), gnd = 1 - .28 * Math.exp(-this.agl / 5), cl = this.cl, cd = this.stalled ? .55 : (.046 + .0707 * cl * cl * gnd + .032 * b * b + .012 * this.bar + .05 * this.ears + .12 * Math.min(1, this.colL + this.colR) + .03 * wound + .27 * fl) * (agile ? .96 : 1); const q = .5 * RHO * area * V * V / M;
    v[0] += (q * (cl * L[0] - cd * ux)) * dt; v[1] += (q * (cl * L[1] - cd * uy) - G) * dt; v[2] += (q * (cl * L[2] - cd * uz)) * dt; const psiA = Math.atan2(ux, uz); this.psi = wrapAngle(this.psi + wrapAngle(psiA - this.psi) * (1 - Math.exp(-dt * 4)) - this.dphi * .06 * dt);
    // the pilots swing below the wing (surge and dive)
    const sg = clamp((cl - .7) * -.55 - (this.stalled ? .5 : 0), -.7, .5); this.dswing += ((sg - this.swing) * 7 - this.dswing * 2.6) * dt; this.swing += this.dswing * dt; const load = Math.hypot(q * cl, 0) / G; if (P.ctx.time.now - this.stamp > .1) { this.stamp = P.ctx.time.now; P.cam.wind(sat((V - 7) / 14), load); }
    // move, touching things
    const ox = p[0], oy = p[1], oz = p[2], ph = P.ctx.physics, sp = Math.hypot(v[0], v[1], v[2]), st = sp * dt; if (ph && this.flyT > .25) { const d = [v[0] / sp, v[1] / sp, v[2] / sp]; const h = ph.sphereCast([p[0] - d[0] * .3, p[1] + .85 - d[1] * .3, p[2] - d[2] * .3], d, st + .3, .42, LAYER.world | LAYER.vehicle | LAYER.dynamic | LAYER.glass | LAYER.foliage, P.char?.body ?? 0); if (h) { const vn = -(v[0] * h.normal[0] + v[1] * h.normal[1] + v[2] * h.normal[2]); if (h.normal[1] > .55) { this.touch(h.surface); return; } this.crashInto(h.point, h.normal, vn, h.body && ph.mass(h.body) < 60 ? .4 : 1); return; } if (this.tick10(dt)) this.tips(ph); }
    for (let i = 0; i < 3; i++) p[i] += v[i] * dt; P.act[0] = (p[0] - ox) / dt; P.act[1] = (p[1] - oy) / dt; P.act[2] = (p[2] - oz) / dt; P.plat[0] = P.plat[1] = P.plat[2] = 0; P.v[0] = v[0]; P.v[1] = v[1]; P.v[2] = v[2]; P.grounded = false; P.air = 0; P.y1 = this.psi; P.gait(0, 0, 0, 0, 'glide'); this.stance(dt);
    if (P.waterY > -1e8 && p[1] < P.waterY + .05) { const hs = Math.hypot(v[0], v[2]); P.ctx.events.emit('touchdown', { who: P.ent, speed: hs, sink: -v[1], ok: true, water: true }); P.go(P.swim, { vy: v[1] }); return; }
    if (this.flyT > .4 && this.agl < .06) this.touch(P.groundSurface);
  }
  private n10 = 0; private tick10(dt: number) { this.n10 += dt; if (this.n10 < .1) return false; this.n10 = 0; return true; }
  /** the wing tips brush trees and façades */
  private tips(ph: any) { const P = this.P, p = P.p, L = this.L, r = -Math.cos(this.psi), rz = Math.sin(this.psi), top = [p[0] + L[0] * LINE, p[1] + 1.1 + L[1] * LINE, p[2] + L[2] * LINE]; for (const s of [-1, 1]) { const d = [r * s * Math.cos(this.phi), -Math.sin(this.phi) * s, rz * s * Math.cos(this.phi)]; const h = ph.raycast(top, d, SPAN / 2, LAYER.world | LAYER.foliage); if (h) { if (s > 0) this.colR = 1; else this.colL = 1; P.cam.trauma(.12); } else if (s > 0) this.colR = Math.max(0, this.colR - .09); else this.colL = Math.max(0, this.colL - .09); } }
  /** set down here and now (scripts) */
  land() { if (this.phase === 'layout' || this.phase === 'raise' || this.phase === 'run') { this.P.go(this.P.foot, { speed: this.runV, dir: this.psi }); return; } this.v[0] *= .25; this.v[1] = -.8; this.v[2] *= .25; this.touch(this.P.groundSurface); }
  /** feet on the ground: run it out, stumble, or tumble */
  private touch(surface: number) {
    const P = this.P, v = this.v, e = P.ent, hs = Math.hypot(v[0], v[2]), vs = Math.max(0, -v[1]), f = P.floorAt(P.p[0], P.p[1] + 1.2, P.p[2], 4); if (P.p[1] - f < 1.3) P.p[1] = f; if (!this.barOk && this.flyT < 6 && P.intent.y > .2 && vs < 2.2 && hs < 9 && hs > 1) { /* the lawn is flat and the wing does not carry yet: the legs run on */ (P.char as any)?.enable?.(true); P.char?.teleport(P.p); P.grounded = true; P.v[1] = 0; this.runV = Math.min(6.6, hs); this.sitT = -1; this.set('run'); return; } const dir = hs > .5 ? Math.atan2(v[0], v[2]) : this.psi, up = this.A.slice(); const hard = vs / 3.1 + Math.max(0, hs - 6.5) / 5.5, ok = hard < 1; P.ctx.events.emit('touchdown', { who: e, speed: hs, sink: vs, ok, surface, time: this.flyT, dist: this.data?.dist ?? 0, gain: this.data?.gain ?? 0 });
    if (ok) { // the drawn body hangs a little above the point that flies: it eases down while the legs take over
      const off = [e.pos[0] - P.p[0], e.pos[1] - P.p[1], e.pos[2] - P.p[2]]; P.cam.land(2 + vs * 1.5); P.go(P.foot, { speed: Math.min(hs, 6.4), dir }); P.foot.runOut(1.9); P.easeFrom(off, .32); P.foot.recover(up); if (hs < 2.3) { P.play('glide_land', { fade: .3, from: .1, speed: 1.05 }); P.foot.hold(.95); } else P.play('glide_flare', { upper: true, fade: .2, dur: 1.1 }); if (hard > .62) { P.foot.stagger([Math.sin(dir), 0, Math.cos(dir)], .7); P.vitals.damage({ amount: (hard - .6) * 18, type: 'fall', point: P.p.slice(), dir: [0, 1, 0], impulse: 0 }); } }
    else { const out = this.fell = [v[0] * .8, Math.max(-2, v[1] * .3) + 1, v[2] * .8]; P.go(P.foot, { speed: 0 }); P.vitals.tumble(out, 1.4 + hard * .4); P.vitals.damage({ amount: Math.min(160, (hard - .8) ** 1.25 * 38), type: 'fall', point: P.p.slice(), dir: [0, 1, 0], impulse: 0 }); }
  }
  private crashInto(pt: number[], n: number[], vn: number, k: number) { const P = this.P, v = this.v; P.ctx.events.emit('touchdown', { who: P.ent, speed: vn, sink: -v[1], ok: false, wall: true }); const out = [n[0] * 1.8 + v[0] * .15, Math.min(1, v[1] * .3), n[2] * 1.8 + v[2] * .15]; this.fell = out.slice(); P.go(P.foot, { speed: 0 }); P.vitals.tumble(out, 1.6); P.vitals.damage({ amount: Math.max(0, vn - 2.5) ** 1.45 * 3.1 * k, type: 'impact', point: pt, dir: n, impulse: 0 }); P.cam.trauma(.6); }
  /** the canopy comes down behind (no wind) or beside us and lies there until nobody looks */
  private fold(w: any) {
    const P = this.P, H = this.hang.slice(), q0 = this.wingQ.slice(), L = this.L, back = this.raise > .3 ? 1 : 0, y = this.psi, a = -1.42, q1 = back ? quat.mul([0, 0, 0, 1], quat.yaw([0, 0, 0, 1], y), quat.euler([0, 0, 0, 1], 0, a, 0)) : q0, g0 = P.floorAt(H[0], H[1] + .3, H[2], 40), g = P.waterY > -1e8 ? Math.max(g0, P.waterY) : g0; let k = back ? 0 : 1; void L;
    this.sink(w, H, q0, q1, g, k); }
  /** hang point H goes down to height g while the canopy turns from pose a to pose b and loses its air */
  private sink(w: any, H: number[], a: Q4Like, b: Q4Like, g: number, k = 0) { w.fall = (dt: number) => { if (k > 1.2) return; k += dt / (1.15 + .55 * k); const u = Math.min(1, k), e = u * u * (1.6 - .6 * u); w.set?.([H[0], H[1] + (g + .25 - H[1]) * e, H[2]], quat.slerp([0, 0, 0, 1], a, b, e), 0, 0, .15 + .8 * e, 7 * (1 - u)); if (u > .8) w.lines?.(false); }; this.leftover.push({ w, t: 40 }); }
  /** wings of others that stand in the lane of the run: the helpers let them down; they stand again when we are far away */
  private lane(p: ArrayLike<number>, psi: number) {
    const c = this.P.ctx, W: any = c.world, V: any = c.vehicles; if (!W?.propsNear || !W.removeProp) return; const s = Math.sin(psi), k = Math.cos(psi); for (const r of [...W.propsNear(p, 44)]) {
      if (r.model !== 'paraglider_canopy' || r.state !== 'up' || typeof r.key !== 'string') continue; const dx = r.pos[0] - p[0], dz = r.pos[2] - p[2], al = dx * s + dz * k, la = dz * s - dx * k; if (al < -13 || al > 34 || Math.abs(la) > 13) continue; const H = [r.pos[0], r.pos[1] + 1.1, r.pos[2]], y = r.yaw ?? 0, a = quat.yaw([0, 0, 0, 1], y), b = quat.mul([0, 0, 0, 1], a, quat.euler([0, 0, 0, 1], 0, -1.42, 0)); this.down.push({ key: r.key, p: [...r.pos] }); W.removeProp(r); const w = V?.wing?.({ color: 'school', pos: H }); if (w) { w.set?.(H, a, 0, 0, .1, 4); this.sink(w, H, a, b, r.pos[1]); }
    }
  }
  private down: { key: string; p: number[] }[] = [];
  /** wings left lying about; also runs while walking */
  after(dt: number) { if (this.pax) this.runOut(dt); const c = this.P.ctx; if (this.down.length && !this.data) { const q = this.down[0], v = c.view.pos as number[], d = Math.hypot(q.p[0] - v[0], q.p[2] - v[2]); if (d > 260 || d > 60 && (q.p[0] - v[0]) * (c.view.fwd[0] as number) + (q.p[2] - v[2]) * (c.view.fwd[2] as number) < -.2 * d) { this.down.shift(); (c.world as any)?.restoreProp?.(q.key); } } for (let i = this.leftover.length - 1; i >= 0; i--) { const l = this.leftover[i], w = l.w; w.fall?.(dt); const p = w.p as number[] | undefined, v = c.view.pos, d = p ? Math.hypot(p[0] - (v[0] as number), p[1] - (v[1] as number), p[2] - (v[2] as number)) : 99, seen = p && d < 90 && ((p[0] - (v[0] as number)) * (c.view.fwd[0] as number) + (p[2] - (v[2] as number)) * (c.view.fwd[2] as number)) / d > .35; l.t -= seen ? dt * .12 : dt; if (l.t <= 0) { w.remove?.(); this.leftover.splice(i, 1); } } }

  /** legs: run on in the air, sit back into the harness, get out of it again before the landing */
  private stance(dt: number) {
    const P = this.P; if (this.sitT < 0) { if (this.flyT > .9 && (this.agl > 1.5 || this.flyT > 2)) this.sitT = 0; } else this.sitT += dt; const low = this.flyT > 3 && this.agl < 7 && this.v[1] < .4, flare = low && ((this.bl + this.br) / 2 > .3 || this.agl < 2.8);
    if (this.sitT < 0) P.base('glide_launch', { fade: .2, speed: 1.25, force: true }); else P.base(flare ? 'glide_flare' : 'glide_idle', { fade: this.sitT < .1 ? SITF : .5, force: true });
  }
  frame(dt: number) {
    const P = this.P, e = P.ent, fly = this.phase === 'fly' || this.phase === 'stall' || this.phase === 'spiral', L = this.L, f = [Math.sin(this.psi), 0, Math.cos(this.psi)], H = this.hang, u = this.uu, r = this.rr, fw = this.ff;
    // karabiners; +Y of the wing frame points along the lines, +Z forward
    H[0] = P.pos[0] + f[0] * .1; H[1] = P.pos[1] + (fly ? HANG : 1.18); H[2] = P.pos[2] + f[2] * .1; const sw = Math.sin(this.swing) * .8, A = this.A, ka = fly ? 1 - Math.exp(-dt * (this.stalled ? 3 : 7)) : 1, st = this.stalled; /* a stalled wing carries nothing: it drops back over the pilots instead of standing square to the air from below */ for (let i = 0; i < 3; i++) A[i] += ((st ? (i === 1 ? 1 : f[i] * -.38) : L[i]) - A[i]) * ka; u[0] = A[0] + f[0] * sw; u[1] = A[1]; u[2] = A[2] + f[2] * sw; v3.norm(u, u); v3.norm(r, v3.cross(r, u, f)); v3.cross(fw, r, u); quat.basis(this.wingQ, r, u, fw);
    if (this.wing) this.wing.set?.(H, this.wingQ, this.bl, this.br, this.phase === 'layout' ? .85 : Math.max(this.stalled ? .55 : 0, (1 - this.raise) * .7, Math.max(this.colL, this.colR) * .6, this.ears * .25), Math.hypot(this.v[0] - this.wv[0], this.v[1] - this.wv[1], this.v[2] - this.wv[2]), /* the half that touched something folds first */ this.colL === this.colR ? 0 : this.colL > this.colR ? 1 : -1);
    if (fly) { // the body hangs from the karabiners along the lines and leans into the turn with the hips
      const k = this.sitT < 0 ? 0 : 1 - rest(this.sitT, SITF), q = this.bq, a = this.tq; quat.euler(a, 0, this.swing * -.25, this.ws * .13 * k); quat.mul(q, this.wingQ, a); if (k < 1) quat.slerp(q, quat.yaw(a, this.psi), q, .35 + .65 * k); const o = this.oo; o[0] = 0; o[1] = HANG + (SIT[0] - HANG) * k; o[2] = .1 + (SIT[1] - .1) * k; v3.rot(o, o, q); for (let i = 0; i < 3; i++) P.pos[i] = (e.pos as number[])[i] = H[i] - o[i]; quat.copy(e.quat, q); P.ctx.ents.moved(e);
      const hand = (s: number, b: number, w: number[]) => { w[0] = s * .27; w[1] = 1.38 - .64 * b; w[2] = .06 - .09 * b; v3.rot(w, w, q); for (let i = 0; i < 3; i++) w[i] += e.pos[i] as number; return w; }; const G = (e as any).grasp; if (k > .4) { e.ikL = hand(1, Math.max(this.bl, .06), this.hl); e.ikR = hand(-1, Math.max(this.br, .06), this.hr2); if (G) G[0] = G[1] = 'wheel'; } else e.ikL = e.ikR = null;
      const y = P.cam.yaw; this.look[0] = P.pos[0] + Math.sin(y) * 30; this.look[1] = P.pos[1] + 1 + Math.sin(P.cam.pitch) * 20; this.look[2] = P.pos[2] + Math.cos(y) * 30; e.lookAt = Math.abs(wrapAngle(y - this.psi)) < 1.7 ? this.look : null;
    } else { e.ikL = e.ikR = null; if (this.phase !== 'run') { this.look[0] = P.pos[0] + f[0] * 20; this.look[1] = P.pos[1] + (this.phase === 'raise' ? 6 : 1); this.look[2] = P.pos[2] + f[2] * 20; e.lookAt = this.look; } else e.lookAt = null; }
    const a = this.passenger; if (a) { const q = a.pos as number[]; if (fly) { const o = this.oo; o[0] = 0; o[1] = SIT[0] + .09; o[2] = SIT[1] - .46; v3.rot(o, o, this.bq); for (let i = 0; i < 3; i++) q[i] = H[i] - o[i]; quat.copy(a.quat, this.bq); const c = this.legs = this.flyT > 3 && this.agl < 3.2 ? 'glide_flare' : 'glide_passenger'; if ((a as any).act?.name !== P.clip(c)) a.play({ clip: P.clip(c) ?? 'glide_passenger', loop: true, fade: .5, root: 'none' } as any); } else { q[0] = P.pos[0] + f[0] * .56; q[1] = P.pos[1]; q[2] = P.pos[2] + f[2] * .56; rotY(a.quat as any, this.psi); } a.yaw = this.psi; for (let i = 0; i < 3; i++) (a.vel as number[])[i] = P.act[i]; a.gait.speed = fly ? 0 : this.runV; a.gait.strafe = 0; a.gait.style = fly ? 'glide' : undefined; P.ctx.ents.moved(a); }
  }
  private A = [0, 1, 0]; private uu = [0, 1, 0]; private rr = [1, 0, 0]; private ff = [0, 0, 1]; private bq = [0, 0, 0, 1]; private tq = [0, 0, 0, 1]; private oo = [0, 0, 0];
  private hl = [0, 0, 0]; private hr2 = [0, 0, 0]; private look = [0, 0, 0];
  private hud(dt: number) { const d = this.data!, P = this.P, v = this.v, V = Math.hypot(v[0] - this.wv[0], v[1] - this.wv[1], v[2] - this.wv[2]); this.vario = damp(this.vario, v[1], 1.6, dt); const fly = this.phase === 'fly' || this.phase === 'stall'; d.state = fly ? this.stalled ? 'stall' : this.spiralT > 3 ? 'spiral' : this.agl < 9 && v[1] < 0 ? 'landing' : 'fly' : this.phase; d.airspeed = V; d.ground = Math.hypot(v[0], v[2]); d.vario = fly ? this.vario : 0; d.sink = -v[1]; d.alt = P.p[1]; d.agl = this.agl; d.bank = this.phi; d.brakes[0] = this.bl; d.brakes[1] = this.br; d.bar = this.bar; d.ears = this.ears; d.wind[0] = this.wv[0]; d.wind[1] = this.wv[1]; d.wind[2] = this.wv[2]; d.lift = this.wv[1]; if (fly) { d.time += dt; d.dist += d.ground * dt; if (P.p[1] > this.top) this.top = P.p[1]; d.gain = this.top - this.start[1]; } if (d.state !== this.wasPhase) { this.wasPhase = d.state; P.ctx.events.emit('gliderState', { state: d.state }); } }
}
