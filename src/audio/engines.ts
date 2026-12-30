/** Vehicles as sound sources. The most audible ones get a physical engine of the DSP (dsp/engine.inc) fed with speed of rotation, throttle, road and wind; everything else that belongs to a vehicle
 *  (horn, siren, alarm, squeal, air brakes, starter, reverse beeper, rattling bodywork) hangs on the same record. Vehicles on rails get a gearbox and a driver's foot of their own from their motion. */
import type { Vehicle } from '../core/types'; import { PS } from '../core/types'; import { hash01 } from '../core/rng'; import { E, OFF, SIZE, T } from './dsp/layout'; import { KINDS, def, kindOf } from './enginedefs'; import type { AudioSystem } from './index'; import type { Snd } from './voices';
const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, dB = (x: number) => Math.pow(10, x / 20), mixHz = (hz: number, k: number) => 20000 * Math.pow(hz / 20000, k);
/** vehicles further away than this belong to the city bed (ambience.ts); sirens carry further */ const RANGE = 150, FAR = 900;
/** rolling sound by surface: level dB, centre Hz, loose stones 0..1 */
const ROLL: Record<number, [number, number, number]> = { [PS.asphalt]: [0, 800, 0], [PS.concrete]: [1, 950, 0], [PS.tile]: [0, 1100, 0], [PS.stone]: [6, 420, 0], [PS.brick]: [4, 520, 0], [PS.wood]: [3, 300, 0], [PS.metal]: [4, 600, 0], [PS.grass]: [-4, 380, .06], [PS.soil]: [-1, 420, .3], [PS.sand]: [-3, 320, .22], [PS.gravel]: [2, 520, 1], [PS.water]: [-6, 700, 0] }; const ROLL0: [number, number, number] = [0, 800, 0];
/** loudness of a class compared with a car */ const TYRE: Record<string, number> = { bus: 3, truck: 3, minibus: 1.5, van: .5, moto: -4, atv: -1, buggy: 1, sports: 1.5, bicycle: -17, scooter: -13, jetski: -60, boat: -60, heli: -60 };
const HORN: Record<string, string> = { city: 'horn_city', hatch: 'horn_city', sedan: 'horn_sedan', ev: 'horn_sedan', sports: 'horn_suv', suv: 'horn_suv', pickup: 'horn_suv', police: 'horn_suv', taxi: 'horn_taxi', van: 'horn_combi', minibus: 'horn_combi', bus: 'horn_bus', truck: 'horn_truck', trimoto: 'horn_moto', moto: 'horn_moto', atv: 'horn_moto', buggy: 'horn_moto' };
const START: Record<string, string> = { i4: 'starter_i4', i4old: 'starter_i4', i3: 'starter_i4', b4: 'starter_i4', v6: 'starter_v6', f6: 'starter_v6', d4: 'starter_diesel', d4big: 'starter_diesel', d6: 'starter_bus', m1: 'starter_moto', m2: 'starter_moto', i1: 'starter_moto', jet: 'starter_moto', outboard: 'starter_moto' };
export const VEHICLE_IDS = [...new Set([...Object.values(HORN), ...Object.values(HORN).filter(h => h !== 'horn_truck' && h !== 'horn_bus').map(h => h + '_loop'), ...Object.values(START), 'engine_off', 'air_brake', 'brake_squeak', 'gear_shift', 'moto_shift', 'turbo_blowoff', 'tyre_squeal_asphalt', 'tyre_skid_asphalt', 'tyre_chirp'])];

/** what a vehicle on rails does not simulate: gears, revs and the driver's foot, from speed and acceleration */
export class Drive {
  rpm = 800; gear = 1; thr = 0; private acc = 0; private v0 = 0; private wait = 0; private first = true; shifted = 0;
  step(dt: number, spec: any, v: number, idle: number, red: number, lazy: number) {
    const G: number[] = spec?.gears?.length ? spec.gears : [3.6, 2.05, 1.38, 1.03, .82], fin = (spec?.final ?? 4), r = spec?.wheels?.[0]?.r ?? .31, per = 60 / (2 * Math.PI * r) * fin; if (this.first) { this.v0 = v; this.first = false; let g = 1; while (g < G.length && v * per * G[g - 1] > red * .45) g++; this.gear = g; } const a = clamp((v - this.v0) / Math.max(dt, 1e-3), -12, 12); this.v0 = v; this.acc += (a - this.acc) * Math.min(1, dt * 5);
    const top = Math.max(8, spec?.topSpeed ?? 45), need = this.acc > -.35 && v > .3 || this.acc > .15 ? clamp(.10 + this.acc * (.26 + .3 * v / top) + .55 * (v / top) ** 2, 0, 1) : 0; this.wait -= dt; this.shifted = 0; const thr = this.wait > 0 ? 0 : need; this.thr += (thr - this.thr) * Math.min(1, dt * (thr < this.thr ? 14 : 6));
    let w = v * per * G[this.gear - 1]; const up = idle + (red - idle) * (.27 + .5 * need + lazy * .12), dn = idle + (red - idle) * (.07 + .22 * need); if (this.wait <= 0 && G.length > 1) { if (w > up && this.gear < G.length) { this.gear++; this.wait = .28 + lazy * .25; this.shifted = 1; } else if (w < dn && this.gear > 1) { this.gear--; this.wait = .2; this.shifted = -1; } w = v * per * G[this.gear - 1]; }
    const slip = this.gear === 1 && this.thr > .04 ? idle * (1 + 1.1 * this.thr) : idle, tgt = Math.max(w, slip); this.rpm += (tgt - this.rpm) * Math.min(1, dt * (this.wait > 0 ? 6 : 13)); return this;
  }
}
/** everything audio remembers about one vehicle */
export class Car {
  kind: number; k: any; name: string; cls: string; slot = -1; parts: Snd[] = []; split = false; drv = new Drive(); score = 0; dist = 0; seen = 0; pitch: number; old: number; heavy: number;
  rpm = 0; load = 0; on = 0; cold = 0; boost = 0; starting = 0; gear = 0; prevOn: boolean; prevThr = 0; prevV = 0; stopped = true; braked = false; airT = 0; shiftT = 0; hornT = 0; /** time not yet worked through */ due = 0; limiter = 0; tickId = ''; v1 = 0; v2 = 0; hand = false; belt = 0;
  cut = 0;
  siren: Snd | null = null; wail = 0; alarm: Snd | null = null; horn: Snd | null = null; squeal: Snd | null = null; squealId = ''; beep: Snd | null = null; loop: Snd | null = null; loop2: Snd | null = null; tick: Snd | null = null; rattle: Snd | null = null; blink: Snd | null = null;
  constructor(public v: Vehicle) { const s = v.spec ?? {}; this.kind = kindOf(s); this.k = this.kind >= 0 ? def(this.kind) : null; this.name = this.kind >= 0 ? KINDS[this.kind] : ''; this.cls = String(s.cls ?? 'sedan'); this.pitch = .97 + .06 * hash01(v.id ?? 1, 7); this.old = clamp((v as any).wear ?? +(s.raw?.sound?.rattle ?? (s.age ?? 6) / 24), 0, 1); if (s.id === 'van_rutero') this.old = Math.max(.78, this.old);
    else if (this.cls === 'trimoto') this.old = Math.max(.46, this.old);
    this.heavy = clamp((s.mass ?? 1300) / 9000, 0, 1); this.prevOn = !!v.engineOn; this.on = v.engineOn ? 1 : 0; this.rpm = v.rpm || this.k?.idle || 0; this.prevV = Math.abs(v.speed ?? 0); this.stopped = this.prevV < .4; }
}
export class Engines {
  cars = new Map<Vehicle, Car>(); max = 26; active = 0; /** how closed the listener's own cabin is */ cabin = 0; own: Car | null = null; private scanT = 0; private tick = 0; private frames = 0; private list: Car[] = []; private lastMode = '';
  private honked = -10;
  private sirenGain = 1;
  constructor(private a: AudioSystem) { }
  private get c() { return this.a.c; }

  private scan() {
    let close = 0; const V = this.c.vehicles?.all; this.tick++; const L = this.list; L.length = 0; const e = this.a.space.ear, pv = this.c.player?.vehicle ?? null; if (V) for (const v of V) {
      if ((v as any).removed) continue;
      const p = v.pos, dx = p[0] - e[0], dy = p[1] - e[1], dz = p[2] - e[2], d2 = dx * dx + dy * dy + dz * dz, far = v.siren || v.type === 'heli' || (v as any).alarm; let k = this.cars.get(v); if (!(d2 <= (far ? FAR * FAR : RANGE * RANGE))) continue; if (!k) { if (v.mode === 'parked' && !v.engineOn && !far && !v.horn && d2 > 3600) continue; this.cars.set(v, k = new Car(v)); } k.seen = this.tick; k.dist = Math.sqrt(d2);
      if (v.siren && !(v as any).wreck && k.dist < 50) close++;
      const running = v.engineOn && !(v as any).wreck, sp = Math.abs(v.speed ?? 0); if (k.kind < 0 || !(running || sp > .7 || k.on > .02) || d2 > RANGE * RANGE) { k.score = 0; this.detach(k); continue; } const base = k.name === 'ev' ? .35 : k.heavy > .4 ? 1.7 : k.cls === 'moto' ? 1.5 : 1; k.score = v === pv ? 1e6 : base * (.6 + .5 * k.load + .05 * sp) / Math.max(4, k.dist) * (k.slot >= 0 ? 1.35 : 1) * (v.mode === 'sim' ? 1.2 : 1); L.push(k); }
    this.sirenGain = 1 / Math.sqrt(Math.max(1, close));
    for (const [v, k] of this.cars) if (k.seen !== this.tick || (v as any).removed) this.drop(v, k); L.sort((x, y) => y.score - x.score); for (let i = 0; i < L.length; i++) { const k = L[i]; if (i < this.max) { if (k.slot < 0) this.attach(k, v_own(k, pv)); else if (k.split !== v_own(k, pv)) {
        // Crossfade on boarding and leaving. A released slot stays reserved
        // until all its voices finish, including voices already virtual.
        this.detach(k); this.attach(k, v_own(k, pv));
      } } else if (k.slot >= 0) this.detach(k); } this.own = pv ? this.cars.get(pv) ?? null : null;
  }
  private drop(v: Vehicle, k: Car) { this.detach(k); for (const s of [k.siren, k.alarm, k.horn, k.squeal, k.beep, k.loop, k.loop2, k.tick, k.rattle, k.blink]) s?.stop(.2); this.cars.delete(v); }
  private attach(k: Car, split: boolean) {
    const core = this.a.core, slot = core.takeEngine(); if (slot < 0) return; k.slot = slot; k.split = split; this.active++; const o = OFF.e + slot * SIZE.e; core.i[o + E.def] = k.kind; this.write(k, 0); core.u[o + E.seq] = (core.u[o + E.seq] + 1) >>> 0 || 1;
    let remaining = split ? 3 : 1;
    const S = k.v.spec ?? {}, dims = S.dims ?? [1.8, 1.5, 4.4], ex = S.exhaust?.[0] ?? [.4, .3, -dims[2] * .46], en = S.enginePos ?? [0, .6, dims[2] * .3], G = (off: number[], p: number[], min = 4) => { const s = this.a.voices.gen(T.ENGINE, { as: String(S.id ?? k.name), follow: k.v, off, src: slot, p, ring: true, min, max: RANGE + 10, prio: split ? 3 : 1.15, fade: k.on > .5 && !split ? .3 : .02 }); s.own = split; s.pk = .03; s.onEnd = () => { if (--remaining === 0) core.freeEngine(slot); }; return s; };
    k.parts = split ? [G([ex[0], ex[1], ex[2]], [1, 0, 0]), G([en[0], en[1], en[2]], [0, 1, 0]), G([0, .15, 0], [0, 0, 1])] : [G([0, .5, 0], [1, 1, 1])]; if (!split) k.parts[0].echo = 1;
  }
  private detach(k: Car) { if (k.slot < 0) return; k.slot = -1; this.active--; const P = k.parts; k.parts = []; for (const s of P) s.stop(.22); }

  /** targets of the DSP for this frame */
  private write(k: Car, dt: number) {
    const v = k.v as any, f = this.a.core.f, o = OFF.e + k.slot * SIZE.e, d = k.k, sp = Math.abs(v.speed ?? 0), env = this.c.env?.state as any, own = k.split, ev = k.name === 'ev'; const small = k.cls === 'scooter';
    f[o + E.rpm] = small ? k.rpm * 5 : k.rpm; f[o + E.load] = k.load; f[o + E.on] = k.on; const lod = this.a.core.i; lod[o + E.lod] = own || k.dist < (lod[o + E.lod] ? 13 : 18) ? 0 : 1; const hurt = 1 - (v.damageState?.engine ?? 1); f[o + E.wear] = Math.min(2.2, k.old * .8 + hurt * 2); f[o + E.cold] = k.cold; const rn = (k.rpm - d.idle) / Math.max(1, d.red - d.idle); f[o + E.pops] = k.load < .1 && rn > .33 && !ev ? (d.pops ?? 0) * (own ? 1 : .6) : 0;
    const surf = v.ground || 1, R = ROLL[surf] ?? ROLL0, down = v.mode === 'rail' || (v.wheelsOnGround ?? 4) > 0 ? 1 : 0; const lv = -47 + 21 * Math.log10(Math.max(sp, .3) / 2.8) + R[0] + (TYRE[k.cls] ?? 0); f[o + E.roll] = down * .1 * dB(lv + 28.7) * ss(.2, 2.2, sp); f[o + E.rollHz] = (R[1] + 9 * sp) * (1 - .35 * k.heavy); const wet = surf === PS.water ? 1 : (env?.wet ?? 0) * (R[2] > .1 ? .3 : 1), boat = k.cls === 'jetski' || k.cls === 'boat';
    f[o + E.wet] = boat ? .05 * ss(1, 14, sp) + .006 * Math.min(1, k.load) : down * .034 * wet * Math.pow(sp / 14, 1.35) * (1 + .8 * k.heavy); f[o + E.gravel] = down * R[2] * .12 * Math.min(1.3, Math.pow(sp / 8, 1.1)); f[o + E.wind] = sp > 9 ? .1 * Math.pow(sp / 28, 2) * (own ? .5 : 1) : 0; f[o + E.windHz] = 260 + 9 * sp;
    const S = v.spec ?? {}, r = S.wheels?.[0]?.r ?? .31, ws = sp / (2 * Math.PI * r), fin = S.final ?? 4, rev = k.gear < 0; f[o + E.whineHz] = rev ? ws * fin * 47 : ws * fin * 13; f[o + E.whine] = ev || boat ? 0 : ss(.4, 5, sp) * (.0009 + (rev ? .013 : 0) + .0022 * k.heavy + .0016 * k.old) * (.35 + .65 * k.load) * (own ? 1.2 : 1);
    const tb = S.engine?.turbo > 0 || k.name[0] === 'd'; if (tb) { k.boost += (clamp(k.load * 1.15 * ss(-.1, .55, rn), 0, 1) - k.boost) * Math.min(1, dt * (k.name === 'f6' ? 3.4 : 2.2)); f[o + E.turboHz] = 1500 + 7600 * k.boost; f[o + E.turbo] = k.boost * k.boost * (k.name === 'f6' ? .008 : .0045) * (own ? 1 : .7); } else f[o + E.turbo] = 0;
    const sq = !ev && k.braked && sp < 3.4 && k.old > .45 && hash01(v.id ?? 1, 31) > .4 ? .035 * (k.old - .4) * ss(.1, .7, sp) * ss(3.4, 1.6, sp) : 0; f[o + E.brake] = sq; f[o + E.brakeHz] = 1750 + 1500 * hash01(v.id ?? 1, 3) + 40 * sp;
    // about how loud this is at four metres (same rule as `target` in tests/audio/engines.py): decides who gets a voice, how a tunnel answers and what the picture of the mix says
    const x = clamp(rn, 0, 1), y = x > .01 ? d.lufs[0] + (d.lufs[1] - d.lufs[0]) * (.28 + .72 * x) : d.lufs[0] + 1.5, z = x > .01 ? y - (d.off ?? 4.3) : d.lufs[0], en = dB(z + (y - z) * k.load) * k.on, ro = Math.hypot(down * dB(lv) * ss(.2, 2.2, sp), f[o + E.wet] * .95, f[o + E.gravel] * .31, f[o + E.wind] * .23), Q = k.parts; if (Q.length === 1) Q[0].pk = Math.hypot(en, ro); else if (Q.length === 3) { Q[0].pk = Q[1].pk = en * .72; Q[2].pk = ro; }
    // which side of it we hear, and what the listener's own cabin leaves over
    const P = k.parts; if (P.length === 1) { const e = this.a.space.ear, dx = e[0] - v.pos[0], dz = e[2] - v.pos[2], y = v.yaw ?? 0, q = (dx * Math.sin(y) + dz * Math.cos(y)) / Math.max(2, Math.hypot(dx, dz)), p = P[0].par!; p[0] = 1.02 - .30 * q; p[1] = 1.02 + .30 * q; p[2] = 1; P[0].echo = k.dist < 42 ? 5 : 1; P[0].lpOwn = 20000 - 10500 * ss(8, 17, k.dist); }
    else if (P.length === 3) { const c = this.cabin; P[0].lpOwn = mixHz(380, c); const pull = 1 + .41 * k.load, body = k.cls === 'trimoto' ? .76 : k.cls === 'bus' ? 1.18 : 1;
      P[0].gain((1 - .56 * c) * body * pull); P[1].lpOwn = mixHz(1250, c); P[1].gain((1 - .32 * c) * (1.14 + .36 * k.load + .16 * k.old)); P[2].lpOwn = mixHz(620, c); P[2].gain(.86 - .13 * c); }
  }

  update(dt: number, dw: number) {
    const c = this.c; const me = c.player, pv = me?.vehicle ?? null, mode = String(c.camera?.mode ?? ''), closed = pv && !['moto', 'trimoto', 'scooter', 'bicycle', 'atv', 'buggy', 'jetski', 'boat'].includes(String(pv.spec?.cls)); const open = (pv as any)?.openness ?? 0; const tgt = closed && !c.freeCam ? (mode === 'first' ? .82 : .1) * (1 - .55 * open) : 0; this.cabin += (tgt - this.cabin) * Math.min(1, dt * 8); this.a.space.cabin = this.cabin;
    if ((this.scanT -= dt) <= 0 || mode !== this.lastMode) { this.lastMode = mode; this.scanT = .1; this.scan(); } if (dw <= 0) return; const n = ++this.frames; for (const k of this.cars.values()) { k.due += dw; /* distant cars are looked at less often, the mixer glides between */ const e = k.split || k.dist < 26 || k.horn ? 1 : k.dist < 70 ? 2 : 4; if (e > 1 && (n + (k.v.id ?? 0)) % e) continue; this.step(k, Math.min(.12, k.due)); k.due = 0; }
  }
  private step(k: Car, dt: number) {
    const v = k.v as any, V = this.a.voices, sp = Math.abs(v.speed ?? 0), run = !!v.engineOn && !v.wreck, near = k.dist < 60, own = k.split, S = v.spec ?? {};
    // --- starting and stopping
    if (run !== k.prevOn) { k.prevOn = run; if (k.kind >= 0 && near) { if (run && k.name !== 'ev') { const id = START[k.name] ?? 'starter_i4', n = V.dur(id) || 1.8; const cut = k.old > .5 ? .1 : Math.min(.55, n * .3); V.play(id, { follow: v, off: S.enginePos ?? [0, .6, 1], start: cut, gain: own ? .46 : .6, prio: own ? 2.5 : 1 }); k.starting = Math.max(.3, n - cut - .34); k.cold = 1; } else if (!run && !v.wreck && k.name !== 'ev') V.play('engine_off', { follow: v, off: S.enginePos ?? [0, .6, 1], gain: .6 }); } }
    if (k.starting > 0) k.starting -= dt * (v.throttle > .1 ? 1.5 : 1); const flare = run && k.cold > .97; const goal = run && k.starting <= 0 ? 1 : 0; k.on += (goal - k.on) * Math.min(1, dt * (goal ? 9 : 5)); if (k.cold > 0) k.cold = Math.max(0, k.cold - dt / 45);
    // --- revs and load
    const previousGear = k.gear;
    const sim = v.mode === 'sim' && v.rpm > 1; let gear = v.gear ?? 1; if (k.kind >= 0) {
      const idle = S.engine?.idle ?? k.k.idle, red = S.engine?.redline ?? k.k.red, ev = k.name === 'ev'; if (sim) { k.rpm = v.rpm; k.load = clamp(Math.max(v.throttle ?? 0, v.load ?? 0), 0, 1); if (!ev && v.rpm > red * .988 && k.load > .8) { k.limiter = (k.limiter + dt * 17) % 1; if (k.limiter < .45) k.load = 0; } } else if (ev) { const r = S.wheels?.[0]?.r ?? .31, a = (sp - k.prevV) / Math.max(dt, 1e-3); k.rpm = sp * 60 / (2 * Math.PI * r) * (S.final ?? 9) * (S.gears?.[0] ?? 1); k.load += (clamp(.12 + a * .3, 0, 1) * ss(.1, 1, sp) - k.load) * Math.min(1, dt * 6); } else { const q = k.drv.step(dt, S, sp, idle, red, k.heavy); k.rpm = run ? q.rpm : Math.max(0, k.rpm - dt * 900); k.load = q.thr; gear = q.gear; if (v.gear < 0) gear = -1; }
      if (sim && run && !ev) {
        // Physics reports neutral while the clutch is out. A quick unload
        // also covers remote telemetry which jumps straight to the next gear.
        if (!gear || (gear > 0 && previousGear > 0 && gear !== previousGear)) k.cut = .105;
        if (k.cut > 0) { k.load *= 1 - .94 * Math.min(1, k.cut / .075); k.cut -= dt; }
      }
      if (!run && !ev) k.rpm = Math.max(0, k.rpm - dt * 1400); if (flare && !sim) k.rpm = Math.max(k.rpm, idle * (1 + .5 * ss(.97, .985, k.cold))); if (ev && small(k)) k.load *= .7;
      if (gear !== k.gear) { if (near && run && k.gear !== 0 && k.shiftT <= 0) { const up = gear > k.gear; if (k.cls === 'moto' || k.cls === 'trimoto' || k.cls === 'atv') V.play('moto_shift', { follow: v, off: [0, .4, 0], gain: own ? .8 : .5 }); else if (own && !ev) V.play('gear_shift', { follow: v, off: [0, .5, .3], gain: .35 + .4 * this.cabin }); if (k.heavy > .5 && up && hash01(k.rpm | 0, 3) < .45) V.play('air_brake', { follow: v, off: [0, .5, -1.5], variant: 0, gain: .3 }); k.shiftT = .35; } k.gear = gear; } k.shiftT -= dt;
      if (k.name === 'f6' && near && k.prevThr > .55 && k.load < .15 && k.boost > .5) { V.play('turbo_blowoff', { follow: v, off: S.enginePos ?? [0, .6, -1.2], gain: .5 + .6 * k.boost }); k.boost *= .3; } k.prevThr += (k.load - k.prevThr) * Math.min(1, dt * 9); }
    // --- brakes
    k.braked = !!v.braking || (sim && (v.ctrl?.brake ?? 0) > .1); if (sp > 3) k.stopped = false; else if (!k.stopped && sp < .25) { k.stopped = true; if (near && k.heavy > .4) { V.play('air_brake', { follow: v, off: [0, .5, -1], variant: 1, delay: .12, gain: .9 }); } } if (!k.stopped && near && k.heavy + k.old > .6 && k.braked && sp < 2.6 && k.prevV >= 2.6 && hash01(v.id ?? 1, Math.floor(this.a.voices.time / 7)) < .55) V.play('brake_squeak', { follow: v, off: [0, .4, 1.2], gain: .5 + .5 * k.old, pitch: k.pitch + .1 * hash01(v.id ?? 1, 5) }); if (k.stopped && k.heavy > .4 && k.prevV < .3 && sp >= .3 && near) V.play('air_brake', { follow: v, off: [0, .5, -1], variant: 0, gain: .7 }); k.prevV = sp;
    // --- tyres losing grip
    const surf = v.slipSurface || v.ground || 1, sl = v.mode === 'sim' && k.dist < 130 ? clamp((v.slip ?? 0), 0, 1) : 0; if (sl > .16 || k.squeal) { const R = ROLL[surf] ?? ROLL0, wet = (this.c.env?.state as any)?.wet ?? 0, id = surf === PS.grass ? 'tyre_skid_grass' : surf === PS.gravel ? 'tyre_skid_gravel' : surf === PS.sand || surf === PS.soil ? 'tyre_skid_sand' : surf === PS.concrete || surf === PS.tile ? 'tyre_squeal_concrete' : sl > .82 ? 'tyre_skid_asphalt' : 'tyre_squeal_asphalt'; const hard = R[2] < .05 && surf !== PS.grass, g = ss(.14, .85, sl) * (hard ? 1 - .72 * wet : ss(.5, 6, sp)) * ss(.2, 1.6, sp + sl * 2);
      if (g < .03) { k.squeal?.stop(.12); k.squeal = null; } else { if (!k.squeal || (k.squealId !== id && k.squeal.age > .35)) { k.squeal?.stop(.18); k.squealId = id; k.squeal = V.play(id, { follow: v, off: [0, .1, -.3], loop: true, gain: 0, fade: .05, prio: own ? 2.2 : 1.4, ring: true }) as Snd; if (!k.squeal.pos) k.squeal = null; } k.squeal?.gain?.(g, .05); k.squeal?.pitch?.((hard ? .86 + .26 * sl : .8 + .3 * Math.min(1, sp / 15)) * k.pitch * (1 - .12 * k.heavy), .06); } }
    if (v.mode === 'sim') { if ((v.wheelsOnGround ?? 4) === 0) k.airT += dt; else { if (k.airT > .32 && near) { V.play('bump', { follow: v, off: [0, .3, 0], gain: Math.min(1.6, .6 + k.airT), pitch: .85, prio: 1.4 }); if (ROLL[surf]?.[2] === 0) V.play('tyre_chirp', { follow: v, off: [0, .1, 0], gain: Math.min(1, .4 + k.airT * .6) }); } k.airT = 0; } }
    // --- horn, siren, alarm, beeper, indicator relay
    k.hornT -= dt; if (v.horn && !v.wreck) { if (!k.horn && k.hornT <= 0) { const id = HORN[k.cls]; if (id) k.horn = V.play(id + '_loop', { follow: v, off: [0, .6, 1.4], pitch: k.pitch, start: 0, fade: .012, gain: own ? .92 : .73, prio: own ? 2.6 : 1.5 }) as Snd; else if (k.cls === 'bicycle' || k.cls === 'scooter') { V.play('bike_bell', { follow: v, off: [0, 1, .5] }); k.hornT = 1.2; } } } else if (k.horn) { k.horn.stop(.05); k.horn = null; }
    if (v.siren && !v.wreck) { if (!k.siren) k.siren = V.play(sirenOf(v), { follow: v, off: [0, 1.6, 0], pitch: .985 + .03 * hash01(v.id ?? 1, 9), fade: .1, prio: 2 }) as Snd; /* the ear gives way to a siren that stays: 3 dB at once, 6 more within a quarter of a minute */ k.wail = Math.min(1, k.wail + dt / 14 * (k.dist < 40 ? 1 : -.5)); if (k.wail < 0) k.wail = 0; k.siren.gain(.72 * (1 - .48 * k.wail) * (k.dist < 50 ? this.sirenGain : 1), .16); } else if (k.siren) { k.siren.stop(.25); k.siren = null; k.wail = 0; }
    if (v.alarm && !v.wreck) { if (!k.alarm) k.alarm = V.play('car_alarm_loop', { follow: v, off: [0, .8, 1], pitch: .9 + .2 * hash01(v.id ?? 1, 11), start: 0, prio: 1.3 }) as Snd; } else if (k.alarm) { k.alarm.stop(.02); k.alarm = null; }
    if (gear < 0 && run && k.dist < 100 && (k.heavy > .3 || k.cls === 'van') && k.cls !== 'boat') { if (!k.beep) k.beep = V.play('reverse_beep', { follow: v, off: [0, 1, -2.5], pitch: k.pitch, start: 0 }) as Snd; } else if (k.beep) { k.beep.stop(.02); k.beep = null; }
    if (own && v.indicators && this.cabin > .3) { if (!k.blink) { k.blink = V.play('indicator_loop', { gain: .5, start: 0 }) as Snd; k.blink.own = true; } } else if (k.blink) { k.blink.stop(.02); k.blink = null; }
    if (own && k.kind >= 0) { const hb = (v.ctrl?.handbrake ?? 0) > .5; if (hb !== k.hand) { k.hand = hb; if (hb && sp < 1.5 && !/moto|atv|boat|jetski|heli/.test(k.cls)) V.play('handbrake', { follow: v, off: [.1, .7, .2], gain: .5 + .8 * this.cabin }); } if (run && k.belt >= 0) { k.belt += dt; if (k.belt > 2.4) { if (k.old < .4 && !/moto|scooter|bicycle|atv|buggy|boat|jetski|heli|bus|truck/.test(k.cls)) V.play('seatbelt_chime', { follow: v, off: [.3, .9, .7], gain: .7 }); k.belt = -1; } } if (gear < 0 && previousGear >= 0 && sp > 1.4 && k.old > .35 && k.name !== 'ev') V.play('gear_grind', { follow: v, off: [0, .5, .3], gain: .8 }); }
    // --- special craft: rotor, free-wheel, loose bodywork
    if (k.cls === 'heli') { const w = clamp((v.rpm ?? 0) / 380, 0, 1.1) || (v.mode === 'rail' && run ? 1 : 0); if (w > .08) { if (!k.loop) { k.loop = V.play('heli_loop', { follow: v, off: [0, 2.6, 0], ring: true, clear: true, radius: 4, prio: 2.4, fade: .4 }) as Snd; k.loop2 = V.play('heli_far_loop', { follow: v, off: [0, 2.6, 0], clear: true, prio: 1.6, fade: .4 }) as Snd; } const load = 1 + .18 * Math.abs(v.ctrl?.lift ?? 0) + .1 * Math.min(1, sp / 40); k.loop.gain(Math.pow(w, 1.6) * load * ss(1100, 500, k.dist), .1); k.loop.pitch(.45 + .55 * w, .1); k.loop2?.gain(Math.pow(w, 1.6) * ss(160, 420, k.dist), .1); k.loop2?.pitch(.45 + .55 * w, .1); const hn = ss(60, 14, k.dist) * Math.pow(w, 1.6); if (hn > .02) { if (!k.tick) k.tick = V.play('heli_near', { follow: v, off: [0, 2.6, 0], loop: true, clear: true, radius: 3, gain: 0, prio: 2, fade: .4, max: 120 }) as Snd; k.tick.gain?.(.7 * hn * load, .15); k.tick.pitch?.(.45 + .55 * w, .1); } else if (k.tick) { k.tick.stop(.5); k.tick = null; } } else if (k.loop) { k.loop.stop(.6); k.loop2?.stop(.6); k.tick?.stop(.6); k.loop = k.loop2 = k.tick = null; } }
    if (k.cls === 'bicycle' && (k.dist < 22 || k.tick)) { const pedal = (v.throttle ?? 0) > .1 || v.mode === 'rail' && k.v1 > -.25, id = sp < .8 || k.dist > 22 ? '' : pedal ? 'bike_pedal_loop' : 'bike_freewheel_loop'; k.v1 += ((sp - k.v2) / Math.max(dt, 1e-3) - k.v1) * Math.min(1, dt * 3); k.v2 = sp; if (k.tickId !== id) { k.tick?.stop(.12); k.tick = null; k.tickId = id; if (id) k.tick = V.play(id, { follow: v, off: [0, .3, -.3], loop: true, gain: 0, fade: .1, prio: own ? 1.6 : .5 }) as Snd; } if (k.tick) { k.tick.gain?.(clamp(.35 + sp * .1, .3, 1.1), .1); k.tick.pitch?.(pedal ? clamp(.6 + sp * .085, .6, 1.5) : clamp(sp / 5.6, .55, 1.7), .1); } if ((v.ctrl?.brake > .55 || v.mode === 'rail' && k.v1 < -2.2) && sp > 2.2 && k.hornT <= 0 && hash01(v.id ?? 1, 13) < .7) { k.hornT = 1.6; V.play('bike_brake', { follow: v, off: [0, .6, .4], gain: clamp(sp / 7, .4, 1), pitch: k.pitch * (.9 + .2 * hash01(v.id ?? 1, 17)) }); } }
    const rt = k.cls === 'trimoto' ? .6 : S.id === 'van_rutero' ? .93 : +(S.raw?.sound?.rattle ?? (k.old > .6 ? k.old * .7 : 0)); if (rt > .25 && k.dist < 26 && sp > 1.5 && !small(k)) { const R = ROLL[v.ground || 1] ?? ROLL0; const g = rt * ss(1, 11, sp) * (.5 + Math.max(0, R[0]) * .16) * (1 + .5 * Math.sin(this.a.voices.time * 1.7 + (v.id ?? 0)) * Math.sin(this.a.voices.time * .63)); if (!k.rattle) k.rattle = V.play('#rattle', { follow: v, off: [0, .8, -.6], loop: true, gain: 0, prio: .7 }) as Snd; k.rattle.gain?.(g, .08); } else if (k.rattle) { k.rattle.stop(.2); k.rattle = null; }
    if (k.slot >= 0) this.write(k, dt);
  }
  /** a driver uses the horn (event): short, long or angry */
  honk(v: Vehicle | null, kind = 'tap', pos?: ArrayLike<number>) { const k = v ? this.cars.get(v) : null; if (k?.horn || (v as any)?.wreck) return;
    if (!k?.split) {
      const now = this.a.voices.time;
      if (now - this.honked < .32 || (k && k.hornT > 0)) return;
      this.honked = now;
    }
    const cls = k?.cls ?? String(v?.spec?.cls ?? 'sedan'), id = HORN[cls]; if (!id) { this.a.voices.play('bike_bell', v ? { follow: v } : { pos: pos as any }); return; } const r = this.a.voices.rng, vr = kind === 'angry' ? r.pick([2, 3, 4, 2]) : kind === 'long' ? r.pick([2, 2, 1]) : r.pick([0, 0, 1, 3]); if (k) k.hornT = k.split ? .5 : 1.1; this.a.voices.play(id, { ...(v ? { follow: v, off: [0, .6, 1.4] } : { pos: pos as any }), variant: vr, pitch: k?.pitch ?? 1, gain: k?.split ? 1 : .77, prio: 1.4 }); }
  info(v: Vehicle) { const k = this.cars.get(v); return k ? { def: k.name || k.cls, rpm: k.rpm, load: k.load, level: k.slot >= 0 ? this.a.core.f[OFF.e + k.slot * SIZE.e + E.level] : 0, gear: k.gear, slot: k.slot } : null; }
}
const small = (k: Car) => k.cls === 'scooter' || k.cls === 'bicycle', v_own = (k: Car, pv: Vehicle | null) => k.v === pv;
export function sirenOf(v: any) {
  // The selected van livery lives on the visual style as an index. The
  // police and municipal builds share a mesh and its police sound tag.
  const livery = v.spec?.liveries?.[v.style?.livery];
  const id = [v.spec?.raw?.sound?.siren, v.spec?.id, v.livery, v.variant, livery?.name, livery?.role].join(' ');
  return /ambul/i.test(id) ? 'siren_ambulance' : /serenaz|fire|bomb/i.test(id) ? 'siren_serenazgo' : 'siren_police';
}
