// The people of the story: fixed faces and clothes, and a small controller that walks, follows, sits and looks for them.
import { detachRider, pruneRiders } from '../core/seat';
import type { Actor, Entity, V3Like, Vehicle } from '../core/types'; import { LAYER } from '../core/types'; import type { Game } from './game'; import type { P3, Who } from './types'; import { speakerName } from './dialog'; import { clamp, damp, wrapAngle } from '../core/math'; import { copy3, d2, d3, floorAt, yawTo } from './util'; import { beside, LEVEL } from './standing';
export interface LookDef { model: string; sex: 'm' | 'f'; age?: string; role?: string; seed: number; palette?: any; /** walking style */ style?: string; idle?: string }
export const LOOKS: Record<string, LookDef> = {
  maca: { model: 'maca', sex: 'f', seed: 7001 }, teo: { model: 'teo', sex: 'm', seed: 7002 },
  beto: { model: 'm_adult_10', sex: 'm', seed: 7003, palette: { upper: 'mustard', lower: 'indigo_denim', build: -.8, scale: .98 } },
  elvira: { model: 'f_adult_09', sex: 'f', age: 'old', seed: 7004, palette: { upper: 'burgundy', lower: 'charcoal', hair: [2.3, 2.3, 2.35], scale: .9, build: .5 }, idle: 'f_idle_neutral_02' },
  renzo: { model: 'm_business_07', sex: 'm', seed: 7005, palette: { upper: 'charcoal', lower: 'charcoal' }, idle: 'm_idle_neutral_03' }, tello: { model: 'f_business_03', sex: 'f', seed: 7006, palette: { upper: 'navy', lower: 'black' }, idle: 'f_idle_waiting_01' },
  chato: { model: 'm_adult_13', sex: 'm', seed: 7007, palette: { upper: 'teal', lower: 'khaki', build: .9, scale: .93 }, idle: 'm_idle_neutral_05' }, wili: { model: 'm_adult_14', sex: 'm', seed: 7008, palette: { upper: 'cream', lower: 'brown', scale: .93, build: .35 }, idle: 'm_idle_neutral_02' },
  rolando: { model: 'm_business_06', sex: 'm', seed: 7009, palette: { build: -.4, scale: .94 }, idle: 'm_idle_nervous_01' }, hernando: { model: 'm_adult_05', sex: 'm', seed: 7010, palette: { upper: 'olive', lower: 'charcoal' } }, ursula: { model: 'f_adult_05', sex: 'f', seed: 7011, palette: { upper: 'mustard', lower: 'black_denim' } },
  cusi: { model: 'm_police_04', sex: 'm', seed: 7012, idle: 'm_idle_yawn_01' }, gringo: { model: 'm_adult_16', sex: 'm', seed: 7013 }, zoila: { model: 'f_adult_14', sex: 'f', age: 'old', seed: 7014, palette: { upper: 'rose', lower: 'slate', hair: [2.5, 2.5, 2.6], scale: .88, build: .4 } }, paredes: { model: 'm_medical_03', sex: 'm', seed: 7015 },
  lucho: { model: 'm_adult_03', sex: 'm', age: 'old', seed: 7016, palette: { upper: 'white', lower: 'black' }, style: 'drunk', idle: 'm_idle_drunk_01' }, katy: { model: 'f_adult_08', sex: 'f', seed: 7017, palette: { upper: 'fuchsia', lower: 'black_denim' }, idle: 'f_idle_waiting_02' }, zubiate: { model: 'm_business_04', sex: 'm', seed: 7018, palette: { upper: 'black', lower: 'black', build: .5, scale: 1 }, idle: 'm_idle_neutral_07' },
  guard1: { model: 'm_business_02', sex: 'm', seed: 7019, palette: { upper: 'black', lower: 'black', build: .8 } }, guard2: { model: 'm_security_01', sex: 'm', seed: 7020 }, valet: { model: 'm_adult_01', sex: 'm', seed: 7021, palette: { upper: 'burgundy', lower: 'black' }, idle: 'm_idle_waiting_01' }, nena: { model: 'f_business_02', sex: 'f', age: 'old', seed: 7022, palette: { upper: 'plum', hair: [2, 2, 2.05], scale: .9 } },
  anselmo: { model: 'm_business_05', sex: 'm', seed: 7023, palette: { upper: 'black', lower: 'black', hair: [1.9, 1.95, 2] } }, hilario: { model: 'm_gardener_01', sex: 'm', age: 'old', seed: 7024, palette: { upper: 'navy', lower: 'charcoal', hair: [2.5, 2.5, 2.6], scale: .93 } }, noemi: { model: 'f_business_01', sex: 'f', seed: 7025, palette: { upper: 'forest', lower: 'khaki' }, idle: 'f_idle_nervous_01' },
  casera: { model: 'f_adult_02', sex: 'f', seed: 7026, palette: { upper: 'coral', lower: 'navy', build: .6, scale: .9 } }, cargador: { model: 'm_worker_01', sex: 'm', seed: 7027 }, clerk: { model: 'm_adult_18', sex: 'm', seed: 7028, idle: 'm_idle_waiting_02' }, bride: { model: 'f_party_01', sex: 'f', seed: 7029, palette: { upper: 'white', lower: 'white' } }, groom: { model: 'm_business_01', sex: 'm', seed: 7030, palette: { upper: 'black', lower: 'black' } },
  // passengers who come back
  meche: { model: 'f_adult_14', sex: 'f', seed: 7101, palette: { upper: 'terracotta', lower: 'charcoal', scale: .9, build: .7 }, idle: 'f_idle_neutral_05' }, ulises: { model: 'm_business_03', sex: 'm', seed: 7102, palette: { upper: 'slate', lower: 'charcoal' }, idle: 'm_idle_yawn_01' }, ofelia: { model: 'f_adult_11', sex: 'f', seed: 7103, palette: { upper: 'lilac', lower: 'navy' }, idle: 'f_idle_yawn_01' }, julia: { model: 'f_medical_01', sex: 'f', seed: 7104, palette: { scale: .98 }, idle: 'f_idle_waiting_01' },
  abel: { model: 'm_adult_02', sex: 'm', seed: 7105, palette: { upper: 'forest', lower: 'brown', build: -.5 }, idle: 'm_idle_nervous_01' }, baltazar: { model: 'm_business_07', sex: 'm', age: 'old', seed: 7106, palette: { upper: 'camel', lower: 'brown', hair: [2.4, 2.4, 2.45], scale: .95 }, idle: 'm_idle_neutral_02' }, carmen: { model: 'f_business_02', sex: 'f', seed: 7107, palette: { upper: 'royal', lower: 'black' }, idle: 'f_idle_nervous_01' },
  fefa: { model: 'f_business_03', sex: 'f', seed: 7108, palette: { upper: 'cream', lower: 'camel' }, idle: 'f_idle_waiting_02' }, dani: { model: 'f_adult_03', sex: 'f', seed: 7109, palette: { upper: 'mint', lower: 'light_denim' }, idle: 'f_idle_neutral_03' }, joaco: { model: 'm_adult_09', sex: 'm', seed: 7110, palette: { upper: 'sky', lower: 'khaki' }, idle: 'm_idle_nervous_01' }, pirulin: { model: 'm_adult_08', sex: 'm', seed: 7111, palette: { upper: 'fuchsia', lower: 'yellow', hair: [2.6, .5, .1], build: .9, scale: 1.03 }, idle: 'm_idle_neutral_05' },
  nancy: { model: 'f_adult_07', sex: 'f', seed: 7112, palette: { upper: 'teal', lower: 'charcoal', scale: .93 }, idle: 'f_idle_neutral_05' }, ismael: { model: 'm_adult_05', sex: 'm', seed: 7113, palette: { upper: 'grey_melange', lower: 'charcoal', scale: .95 }, idle: 'm_idle_neutral_03' }, abuelina: { model: 'f_adult_09', sex: 'f', age: 'old', seed: 7114, palette: { upper: 'plum', lower: 'slate', hair: [2.4, 2.4, 2.5], scale: .9 }, idle: 'f_idle_neutral_02' }, luciana: { model: 'f_adult_01', sex: 'f', seed: 7115 },
  jhon: { model: 'm_sport_02', sex: 'm', seed: 7116, idle: 'm_idle_neutral_05' }, contador: { model: 'm_business_04', sex: 'm', seed: 7117, palette: { upper: 'slate', lower: 'slate', build: -.4 }, idle: 'm_idle_neutral_01' },
  s_mozo: { model: 'm_adult_20', sex: 'm', seed: 7120, palette: { upper: 'white', lower: 'black' }, idle: 'm_idle_waiting_01' }, s_cocinero: { model: 'm_adult_08', sex: 'm', seed: 7121, palette: { upper: 'white', lower: 'charcoal', build: .8 }, idle: 'm_idle_neutral_05' }, s_cajera: { model: 'f_adult_17', sex: 'f', seed: 7122, palette: { upper: 'red', lower: 'black' }, idle: 'f_idle_waiting_02' }, s_farma: { model: 'f_medical_02', sex: 'f', seed: 7123, idle: 'f_idle_neutral_01' },
  // races, sport, trades
  luna: { model: 'f_sport_02', sex: 'f', age: 'adult', seed: 8177, palette: { upper: 'teal', lower: 'black' } },
  ines: { model: 'f_adult_04', sex: 'f', seed: 7130, palette: { upper: 'black', lower: 'black_denim' }, idle: 'f_idle_waiting_01' }, vilma: { model: 'f_adult_13', sex: 'f', age: 'old', seed: 7131, palette: { upper: 'plum', lower: 'slate', hair: [2.2, 2.2, 2.3], scale: .9, build: .6 }, idle: 'f_idle_waiting_02' }, kike: { model: 'm_adult_17', sex: 'm', seed: 7132, palette: { upper: 'royal', lower: 'black_denim', scale: .96 }, idle: 'm_idle_neutral_02' }, koko: { model: 'm_adult_17', sex: 'm', seed: 7132, palette: { upper: 'red', lower: 'black_denim', scale: .96 }, idle: 'm_idle_neutral_03' }, andres: { model: 'm_adult_10', sex: 'm', seed: 7133, palette: { upper: 'cream', lower: 'khaki', build: -.3 }, idle: 'm_idle_nervous_01' }, yoni: { model: 'm_adult_06', sex: 'm', seed: 7134, palette: { upper: 'olive', lower: 'charcoal', build: .8 }, idle: 'm_idle_yawn_01' },
  cabanillas: { model: 'm_adult_04', sex: 'm', age: 'old', seed: 7135, palette: { upper: 'camel', lower: 'brown', hair: [2.4, 2.4, 2.5], scale: .95, build: -.4 }, idle: 'm_idle_neutral_01' }, toribio: { model: 'm_worker_01', sex: 'm', age: 'old', seed: 7136, palette: { upper: 'navy', lower: 'slate', hair: [2.3, 2.3, 2.4], scale: .93 }, idle: 'm_idle_neutral_05' }, samanta: { model: 'f_sport_01', sex: 'f', seed: 7137, idle: 'f_idle_neutral_03' }, maritza: { model: 'f_sport_02', sex: 'f', seed: 7138, palette: { upper: 'fuchsia', lower: 'black' }, idle: 'f_idle_neutral_01' },
  tono: { model: 'm_adult_18', sex: 'm', age: 'old', seed: 7150, palette: { upper: 'khaki', lower: 'navy', hair: [2.2, 2.2, 2.3], scale: .95, build: .5 }, idle: 'm_idle_neutral_02' }, betty: { model: 'f_business_02', sex: 'f', age: 'old', seed: 7151, palette: { upper: 'lilac', lower: 'charcoal', hair: [2.3, 2.2, 2.2], scale: .9, build: .3 }, idle: 'f_idle_neutral_05' }, ariana: { model: 'f_adult_03', sex: 'f', seed: 7152, palette: { upper: 'yellow', lower: 'mid_denim' } },
  nelly: { model: 'f_sport_02', sex: 'f', age: 'old', seed: 7153, palette: { upper: 'coral', lower: 'plum', hair: [2.5, 2.5, 2.6], scale: .89, build: .1 }, idle: 'f_idle_waiting_01' },
  bufanda: { model: 'm_business_05', sex: 'm', age: 'old', seed: 7154, palette: { upper: 'burgundy', lower: 'charcoal', hair: [2.5, 2.5, 2.6], scale: .97, build: -.6 }, idle: 'm_idle_neutral_03' },
  paloma: { model: 'f_adult_15', sex: 'f', seed: 7155, palette: { upper: 'khaki', lower: 'olive', hair: [.35, .22, .14], scale: .95 }, idle: 'f_idle_neutral_03' },
  jose: { model: 'm_business_05', sex: 'm', age: 'adult', role: 'business', seed: 7090, palette: { upper: 'burgundy', lower: 'black', skin: [.94, .88, .82], hair: [.45, .42, .40], scale: .955, build: .05, persona: 'jose' }, idle: 'm_idle_neutral_03' },
  dario: { model: 'm_business_02', sex: 'm', age: 'adult', role: 'business', seed: 7091, palette: { upper: 'cream', lower: 'charcoal', skin: [.84, .77, .70], hair: [.55, .52, .50], scale: .972, build: -.05, persona: 'dario' }, idle: 'm_idle_neutral_02' },
  luana: { model: 'f_sport_02', sex: 'f', seed: 7140 }, mateo: { model: 'm_sport_02', sex: 'm', seed: 7141 }, piero: { model: 'm_sport_04', sex: 'm', seed: 7142, palette: { scale: .92 } },
  elder: { model: 'm_adult_03', sex: 'm', age: 'old', seed: 7031, palette: { upper: 'camel', lower: 'brown', scale: .94 } }, cobrador: { model: 'm_adult_11', sex: 'm', seed: 7032, palette: { upper: 'sky', lower: 'mid_denim' } }, crowd: { model: 'm_adult_07', sex: 'm', seed: 7033 }, photographer: { model: 'f_adult_15', sex: 'f', seed: 7034 }, listener: { model: 'm_adult_12', sex: 'm', seed: 7042, palette: { upper: 'mustard', lower: 'black_denim', scale: .95 } },
};
export interface GoOpt { run?: boolean; speed?: number; /** arrive within */ stop?: number; /** face this yaw at the end */ yaw?: number; /** exact points instead of navigation */ path?: V3Like[]; straight?: boolean }
const SPEED = { stroll: .95, walk: 1.38, fast: 1.8, jog: 2.7, run: 4.3, sprint: 6 };
type Task = { k: 'idle' } | { k: 'path'; pts: number[][]; i: number; speed: number; stop: number; yaw?: number; done(ok: boolean): void } | { k: 'follow'; e: Entity; dist: number; run: boolean; t: number; pts: number[][]; i: number; straight?: boolean; goal?: number[]; /** where the other one has walked, a step a metre: the way after them where no footpath is known (tunnels, roofs, a beach) */ trail?: number[][] } | { k: 'turn'; yaw: number; done(ok: boolean): void } | { k: 'sit' };
/** one scripted person */
export class Body {
  task: Task = { k: 'idle' }; private speed = 0; private stuck = 0; private lastP: P3; private lastT = 0; private avoid = 0; private avoidT = 0; private probe = 0; private gazeAt: Entity | V3Like | null = null; private home: any; gone = false; /** companions keep up by themselves when far behind */ keepUp = false; style?: string;
  constructor(private g: Game, public a: Actor, public id: string, public mine: boolean) { this.home = (a as any).brain; (a as any).brain = 'game'; this.lastP = copy3(a.pos); }
  get pos() { return this.a.pos; } get alive() { return !this.gone && this.a.alive !== false && !this.a.removed && (this.a.hp ?? 100) > 0; }
  get busy() { return this.task.k !== 'idle' && this.task.k !== 'sit'; }
  private finish(ok: boolean) { const t = this.task as any; this.task = { k: 'idle' }; t.done?.(ok); }
  stop() { this.finish(false); this.speed = 0; this.a.gait.speed = 0; this.a.gait.turn = 0; }
  goTo(p: V3Like, o: GoOpt = {}): Promise<boolean> { if (this.a.seat) this.leaveSeat(); this.finish(false); const sp = o.speed ?? (o.run ? SPEED.run : SPEED.walk); const pts = o.path ? o.path.map(q => [q[0], q[1], q[2]]) : this.route(p, o.straight); if (o.path) pts.push([p[0], p[1], p[2]]); return new Promise(res => { this.task = { k: 'path', pts, i: 0, speed: sp, stop: o.stop ?? .3, yaw: o.yaw, done: res }; }); }
  private route(p: V3Like, straight?: boolean): number[][] { const end = [p[0], p[1], p[2]]; if (straight || d2(this.a.pos, p) < 7) return [end]; const c = this.g.ctx; try { const r = c.nav?.walkRoute?.(this.a.pos, p); if (r && r.length) { const L = r.map(q => [q[0], q[1], q[2]]); while (L.length > 1 && d2(L[0], this.a.pos) < 1.2) L.shift(); L.push(end); return L; } } catch { } return [end]; }
  /** the rest of a trail from the step nearest to me, if I stand on it */ private behind(T?: number[][]): number[][] | null { let k = -1, b = 3.5; T?.forEach((p, i) => { const d = d2(p, this.a.pos); if (d <= b && Math.abs(p[1] - this.a.pos[1]) < 1.6) { b = d; k = i; } }); return k >= 0 && T!.length - k > 2 ? T!.slice(k + 1).map(p => [...p]) : null; }
  /** `straight`: over open ground (parks, squares, rooms) without asking the pavement network */
  follow(e: Entity, dist = 1.8, run = true, straight = false) { if (this.a.seat) this.leaveSeat(); this.finish(false); this.task = { k: 'follow', e, dist, run, t: 0, pts: [], i: 0, straight }; }
  turnTo(at: V3Like | number): Promise<boolean> { this.finish(false); const yaw = typeof at === 'number' ? at : yawTo(this.a.pos, at); return new Promise(res => { this.task = { k: 'turn', yaw, done: res }; }); }
  gaze(at: Entity | V3Like | null) { this.gazeAt = at; if (!at) this.a.lookAt = null; }
  play(clip: string, o: { loop?: boolean; upper?: boolean; fade?: number; speed?: number } = {}): Promise<void> { return new Promise(res => { let over = false; const end = () => { if (!over) { over = true; res(); } }; this.a.play({ clip, loop: false, fade: .25, ...o, onEnd: end }); if (o.loop) end(); else this.g.after(8, end); }); }
  clip(name: string) { return `${this.a.sex}_${name}`; }
  /** seat in a vehicle, at once */
  sitIn(v: Vehicle, i: number): boolean {
    if (!this.alive || v.removed || i < 0 || i >= v.seats.length) return false;
    pruneRiders(v);
    if ((v.seats[i] && v.seats[i] !== this.a) || (i === 0 && v.driver && v.driver !== this.a)) return false;
    this.finish(false);
    this.speed = 0;
    detachRider(this.a);
    // a standing idle that was already running would keep the body upright in the seat, head through the roof
    const act = (this.a as any).act;
    if (act && !act.c?.tags?.has('vehicle')) this.a.stop(act.name, .2);
    v.seats[i] = this.a;
    this.a.seat = { v, i };
    if (i === 0) v.driver = this.a;
    this.a.gait.speed = 0;
    this.g.ctx.ents.moved(this.a);
    return true;
  }
  leaveSeat(): void {
    const s = this.a.seat;
    if (!s) return;
    const out = [0, 0, 0];
    try { s.v.doorPos(s.i, out); } catch { out[0] = s.v.pos[0] + 2; out[2] = s.v.pos[2]; }
    detachRider(this.a);
    this.put([out[0], floorAt(this.g.ctx, out[0], out[2], s.v.pos[1] + 1), out[2]], s.v.yaw);
  }
  /** Walk to the door, open it, then re-check ownership after every wait. */
  async board(v: Vehicle, i: number, alive: () => boolean = () => true): Promise<boolean> {
    const current = () => alive() && this.alive && !v.removed;
    if (!current() || i < 0 || i >= v.seats.length) return false;
    if (this.a.seat?.v === v) return v.seats[this.a.seat.i] === this.a;
    const dp = [0, 0, 0];
    for (let tries = 0; tries < 40; tries++) {
      if (!current()) return false;
      v.doorPos(i, dp);
      const d = d2(dp, this.a.pos);
      if (d < .8) break;
      void this.goTo(dp, { speed: d > 6 ? 2.7 : 1.5, straight: d < 9, stop: .35 });
      await this.g.wait(.35);
    }
    if (!current()) return false;
    this.stop();
    v.openDoor?.(i, true);
    try {
      await this.g.wait(.45);
      if (!current() || this.a.seat || !this.sitIn(v, i)) return false;
      await this.g.wait(.55);
      return current() && v.seats[i] === this.a;
    } finally {
      if (!v.removed) v.openDoor?.(i, false);
    }
  }
  async alight(): Promise<void> {
    const s = this.a.seat;
    if (!s) return;
    s.v.openDoor?.(s.i, true);
    try {
      await this.g.wait(.4);
      if (this.gone || this.a.removed || this.a.seat !== s || s.v.removed) return;
      this.leaveSeat();
      await this.g.wait(.5);
    } finally {
      if (!s.v.removed) s.v.openDoor?.(s.i, false);
    }
  }
  /** h: height of the seat above the ground */ sit(pos: V3Like, yaw: number, clip?: string, h?: number) { this.finish(false); this.put(pos, yaw); (this.a as any).sitting = true; if (h) (this.a as any).seatH = h; this.a.play({ clip: clip ?? this.clip('sit_chair_idle_neutral_01'), loop: true, fade: .2 }); this.task = { k: 'sit' }; }
  standUp() { if ((this.a as any).sitting) { (this.a as any).sitting = false; (this.a as any).seatH = undefined; this.a.stop(); this.task = { k: 'idle' }; } }
  put(p: V3Like, yaw?: number) { const a = this.a; a.pos[0] = p[0]; a.pos[1] = p[1]; a.pos[2] = p[2]; if (yaw !== undefined) a.yaw = yaw; a.quat[0] = a.quat[2] = 0; a.quat[1] = Math.sin((a.yaw ?? 0) / 2); a.quat[3] = Math.cos((a.yaw ?? 0) / 2); if (a.vel) (a.vel as number[]).fill(0); a.gait.speed = 0; this.speed = 0; this.g.ctx.ents.moved(a); this.lastP = copy3(p); }
  release() { this.stop(); this.gaze(null); (this.a as any).brain = this.home === 'game' ? 'peds' : this.home; this.gone = true; }
  /** a script moves the body itself (surfboard, wing) */ puppet = false;
  tick(dt: number) {
    const a = this.a, c = this.g.ctx; if (this.gone || a.removed || this.puppet) return; if ((a as any).brain !== 'game') return; const gz = this.gazeAt as any; if (gz) { const q = gz.pos ?? gz, h = gz.pos ? (gz.kind === 'vehicle' ? .9 : (gz.height ?? 1.7) * .92) : 0; a.lookAt = [q[0], q[1] + h, q[2]]; }
    if (a.ragdoll || a.alive === false || a.seat) { this.speed = 0; return; }
    const t = this.task; let want = 0, dir = a.yaw ?? 0, tgt: ArrayLike<number> | null = null, left = 1e9;
    if (t.k === 'path') { while (t.i < t.pts.length - 1 && d2(a.pos, t.pts[t.i]) < Math.max(.55, this.speed * .22)) t.i++; tgt = t.pts[t.i]; left = d2(a.pos, tgt); for (let i = t.i; i < t.pts.length - 1 && left < 12; i++) left += d2(t.pts[i], t.pts[i + 1]); if (t.i === t.pts.length - 1 && left <= t.stop) { const y = t.yaw; this.finish(true); if (y !== undefined) this.task = { k: 'turn', yaw: y, done() { } }; } else want = Math.min(t.speed, Math.max(.7, left * 2.2)); }
    else if (t.k === 'follow') { const e = t.e, d = d2(a.pos, e.pos); left = d; { const T = t.trail ??= [], q = T[T.length - 1]; if (!q || d2(q, e.pos) > 1 || Math.abs(q[1] - e.pos[1]) > 1) { if (q && (d2(q, e.pos) > 6 || Math.abs(q[1] - e.pos[1]) > 3)) T.length = 0; /* carried off by a car or put elsewhere: that is no trail */ T.push([e.pos[0], e.pos[1], e.pos[2]]); if (T.length > 120) T.shift(); } } if ((t.t -= dt) <= 0) { t.t = d > 14 ? 1.2 : .4; const sameFloor = Math.abs(a.pos[1] - e.pos[1]) < 2.5; if (!t.straight && (d > 9 || !sameFloor)) { if (!t.goal || t.i >= t.pts.length - 1 || d2(t.goal, e.pos) > 4 + d * .3) { t.goal = [e.pos[0], e.pos[1], e.pos[2]]; t.pts = this.behind(t.trail) ?? this.route(e.pos); t.i = 0; } } else { t.goal = undefined; t.pts = [[e.pos[0], e.pos[1], e.pos[2]]]; t.i = 0; } } while (t.i < t.pts.length - 1 && d2(a.pos, t.pts[t.i]) < .9) t.i++; if (d > t.dist + .25 || (this.speed > .3 && d > t.dist)) { tgt = t.pts[t.i] ?? e.pos; const es = Math.hypot(e.vel?.[0] ?? 0, e.vel?.[2] ?? 0); want = d > 7 ? (t.run ? 5.2 : 2.7) : d > 3.4 ? Math.max(es + .6, 2.4) : Math.max(1, Math.min(es + .15, 4.6)); }
      if (this.keepUp && d > 38) { const cam = c.view; const seen = this.g.inView(a.pos, 60); if (!seen) { /* on the trail, where there is room to stand; twelve metres behind the camera may be solid rock */ const step = t.trail?.findLast(p => d2(p, e.pos) > 9 && !this.g.inView(p, 60)); if (step) this.put([...step]); else { const back = Math.atan2(cam.fwd[0], cam.fwd[2]) + Math.PI, q = beside(c, e.pos, [e.pos[0] + Math.sin(back) * 12, e.pos[1], e.pos[2] + Math.cos(back) * 12]); if (q) this.put(q); } } } }
    else if (t.k === 'turn') { const e = wrapAngle(t.yaw - (a.yaw ?? 0)); const r = clamp(e * 5, -4.2, 4.2); a.yaw = (a.yaw ?? 0) + r * dt; a.gait.turn = r; if (Math.abs(e) < .05) { a.gait.turn = 0; this.finish(true); } }
    if (tgt) {
      dir = yawTo(a.pos, tgt); if ((this.probe -= dt) <= 0) { this.probe = .16; this.sense(dir); } if (this.avoidT > 0) { this.avoidT -= dt; dir += this.avoid; }
      const e = wrapAngle(dir - (a.yaw ?? 0)), r = clamp(e * 7, -5.5, 5.5); a.yaw = wrapAngle((a.yaw ?? 0) + r * dt); a.gait.turn = r; want *= clamp(1.25 - Math.abs(e) * .75, .15, 1);
    } else if (t.k !== 'turn') a.gait.turn = 0;
    this.speed = want > this.speed ? Math.min(want, this.speed + 3.6 * dt) : Math.max(want, this.speed - 6 * dt); const s = this.speed, y = a.yaw ?? 0, vx = Math.sin(y) * s, vz = Math.cos(y) * s;
    if (s > .01) { let nx = a.pos[0] + vx * dt, nz = a.pos[2] + vz * dt, f = floorAt(c, nx, nz, a.pos[1]); /* no floor at this height, only one far above: that is solid rock beside a tunnel. Slide along it; without this one is lifted through the hill */ if (f > a.pos[1] + LEVEL && floorAt(c, a.pos[0], a.pos[2], a.pos[1]) < a.pos[1] + 1) { const fx = floorAt(c, nx, a.pos[2], a.pos[1]), fz = floorAt(c, a.pos[0], nz, a.pos[1]); if (fx < a.pos[1] + 1 && (Math.abs(vx) > Math.abs(vz) || !(fz < a.pos[1] + 1))) { nz = a.pos[2]; f = fx; } else if (fz < a.pos[1] + 1) { nx = a.pos[0]; f = fz; } else { nx = a.pos[0]; nz = a.pos[2]; f = a.pos[1]; } } a.pos[0] = nx; a.pos[2] = nz; if (Math.abs(f - a.pos[1]) < 1.6 || f > a.pos[1]) a.pos[1] = damp(a.pos[1], f, 16, dt); else a.pos[1] = Math.max(f, a.pos[1] - 6 * dt); c.ents.moved(a); this.lastT += dt; if (this.lastT > 1.2) { const m = d3(this.lastP, a.pos); this.stuck = m < s * .3 ? this.stuck + 1 : 0; this.lastP = copy3(a.pos); this.lastT = 0; if (this.stuck > 3 && t.k === 'path') { this.stuck = 0; const q = t.pts[t.i]; if (!this.g.inView(a.pos, 70) || this.stuckHard++ > 2) { this.put([q[0], floorAt(c, q[0], q[2], q[1]), q[2]]); this.stuckHard = 0; } } } }
    a.gait.speed = s; a.gait.style = this.style; if (a.vel) { a.vel[0] = vx; a.vel[1] = 0; a.vel[2] = vz; } a.quat[0] = 0; a.quat[1] = Math.sin(y / 2); a.quat[2] = 0; a.quat[3] = Math.cos(y / 2);
  }
  private stuckHard = 0;
  /** look one step ahead and pick a free side */
  private sense(dir: number) {
    const a = this.a, ph = this.g.ctx.physics; if (!ph || this.speed < .3) return; const o = [a.pos[0], a.pos[1] + .75, a.pos[2]], m = LAYER.world | LAYER.vehicle | LAYER.dynamic, L = .7 + this.speed * .45; const free = (da: number) => { const h = ph.raycast(o, [Math.sin(dir + da), 0, Math.cos(dir + da)], L, m, a.body ?? 0); return !h || h.entity === a; }; if (free(0)) { if (this.avoidT <= 0) this.avoid = 0; return; }
    for (const d of [.5, .95, 1.4]) { const s = this.avoid < 0 ? -1 : 1; if (free(d * s)) { this.avoid = d * s; this.avoidT = .55; return; } if (free(-d * s)) { this.avoid = -d * s; this.avoidT = .55; return; } }
  }
}
/** keeps every scripted person of the game area */
export class Cast {
  bodies = new Set<Body>(); constructor(private g: Game) { }
  /** the named character that is already in the world, whoever put it there */ find(id: string): Body | null { for (const b of this.bodies) if (b.id === id && b.alive) return b; return null; }
  /** entity that embodies a speaker: the active lead, a scripted person, or null (then the voice comes from the phone) */
  entity(id: string): Entity | null { const p = this.g.ctx.player; if (p && p.who === id) return p.ent; return this.find(id)?.a ?? null; }
  spawn(id: string, pos: V3Like, yaw = 0, o: Partial<LookDef> & { name?: string } = {}): Body {
    const c = this.g.ctx, L = { ...(LOOKS[id] ?? { model: undefined as any, sex: 'm' as const, seed: 9000 + this.bodies.size }), ...o }; const p: P3 = [pos[0], Number.isFinite(pos[1]) ? pos[1] : floorAt(c, pos[0], pos[2]), pos[2]];
    if ((id === 'maca' || id === 'teo') && c.player) { const other = this.otherLead(id as Who); if (other) { const b = new Body(this.g, other, id, false); b.put(p, yaw); this.add(b); return b; } }
    // a lead who is not around yet comes in the body and the clothes chosen for them
    const W: any = (id === 'maca' || id === 'teo') && !o.model && !o.palette ? (c.player as any)?.wardrobe : null, own = W?.request?.(id);
    const a = c.actors!.spawnHuman({ model: L.model, role: L.role, sex: L.sex, age: L.age, seed: L.seed, pos: p, yaw, palette: L.palette, ...(own?.model ? own : {}) }); a.name = o.name ?? (LOOKS[id] ? speakerName(id) : a.name); a.faction ??= 'neutral'; a.kind ??= 'ped' as any; if (own) W.paint(a, id, own.outfit); const b = new Body(this.g, a, id, true); if (L.style) b.style = L.style; this.add(b); if (L.idle) a.play({ clip: L.idle, loop: true, fade: 0 }); return b;
  }
  /** take over somebody who already lives in the world */ adopt(a: Actor, id = 'extra'): Body { for (const b of this.bodies) if (b.a === a) return b; const b = new Body(this.g, a, id, false); this.add(b); return b; }
  private add(b: Body) { this.bodies.add(b); return b; }
  /** body of the lead who is not being played, if the player system keeps one around */
  otherLead(who: Who): Actor | null { const c = this.g.ctx, p: any = c.player; if (p?.who === who) return null; const l = p?.leads?.[who]; const e = l?.ent ?? l?.actor; if (e && !e.removed) return e; for (const a of c.actors?.all ?? []) if ((a as any).lead === who && a !== p?.ent && !a.removed) return a; return null; }
  drop(b: Body, fade = false) { if (!this.bodies.has(b)) return; this.bodies.delete(b); const a = b.a; detachRider(a); if (b.mine) { b.gone = true; void fade; this.g.ctx.actors?.remove(a); } else b.release(); }
  /** let somebody walk away and vanish when nobody looks */
  dismiss(b: Body, to?: V3Like) { if (!this.bodies.has(b)) return; if (!b.mine) { this.bodies.delete(b); b.release(); return; } if (to) void b.goTo(to); (b as any).leaving = this.g.time; }
  update(dt: number) { for (const b of this.bodies) { if (b.a.removed) { detachRider(b.a); b.gone = true; this.bodies.delete(b); continue; } b.tick(dt); const l = (b as any).leaving; if (l !== undefined && this.g.time - l > 4 && !this.g.inView(b.a.pos, 55)) this.drop(b); } }
}
