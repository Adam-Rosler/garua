// One vehicle with a driver. S = metres along its own path, measured at the leading bumper (rear when backing out). The path is a chain of lane pieces plus a sideways offset that is a function of S.
import type { Kind, Temper } from './kinds'; import type { OnPath } from './cycle'; import { Rng } from '../../core/rng';
export interface Seg { /** lane */ l: number; /** S at which the lane begins */ o: number; /** used from S = a to b */ a: number; b: number }
export interface Occ { a: Agent; /** S of the lane origin on the agent's path */ o: number }
/** a planned passage through a junction. Order numbers tell who was allowed first onto a piece of ground */
export interface Claim { a: Agent; j: number; c: number; /** S of the end of the lane (zero point of the zones), of the connector end and of the place where I wait (before the first metre anybody else sweeps, Zones.pre) */ in: number; out: number; sl: number; /** S up to which I may drive (in = nothing yet, Infinity = through) */ go: number; /** waiting points inside the junction I was allowed to, one after the other: metres after the line, order number */ hs: number[]; /** order number of the full passage */ q2: number; /** arrival at the line (sim s), Infinity before */ t0: number; /** signal group and controller */ sj: number; sg: number; prev: number; dst: number; /** given together with the junction before (no room to wait in between) */ ch: boolean }
export const enum Why { free, leader, signal, exit, yield, order, body, ped, stop, obstacle, end, merge, react }
export const WHY = ['frei', 'leader', 'signal', 'exit', 'yield', 'order', 'body', 'ped', 'stop', 'obstacle', 'end', 'merge', 'react'];
export const enum Mode { /** follows its lanes */ drive, /** scripted path (parking, turning round) */ manoeuvre, parked, /** physics, my driver holds the wheel */ sim, dead }
/** external thing on the road: the player's car, wrecks, sim vehicles, props, road blocks */
export interface Body { id: number; x: number; y: number; z: number; tx: number; tz: number; hl: number; hw: number; vx: number; vz: number; ent: any; /** agent that owns it */ a: Agent | null; hard: boolean; /** a person: judged by the walkers code, not by the body scan */ soft?: boolean }

export class Agent {
  backing: import('./backing').Backing | null = null;
  id = 0; kind!: Kind; T!: Temper; seed = 0; rng!: Rng; mode: Mode = Mode.drive; near = true; /** ticks between two decisions */ every = 4; /** somebody is so close that every move is checked against his outline */ guard = true;
  // along the path
  /** lane under the front bumper */ lane = -1; /** when I entered it, −1 unknown */ tl = -1; S = 0; v = 0; acc = 0; want = 0; segs: Seg[] = []; cur = 0; claims: Claim[] = []; occ: { l: number; o: number }[] = []; occNext = -1e9; occBack = 1e9; horizon = 0; /** no further path: S of the end */ end = Infinity;
  // sideways
  base = 0; /** where in the lane this driver likes to drive */ home = 0; /** triples S0, S1, value */ kn: number[] = []; lat = 0; /** lane kept registered while the body still sticks into it */ side: { l: number; o: number; until: number } | null = null;
  // pose: origin between the axles, heading, axles, body centre
  x = 0; y = 0; z = 0; tx = 0; tz = 1; fx = 0; fz = 0; rx = 0; rz = 0; cx = 0; cz = 0; g = 0; steer = 0; hint = 0; L = 0; W = 0; hl = 0; hw = 0; wb = 0; of = 0; or = 0;
  /** reversing until S reaches this */ rev = Infinity; revT = 0; /** a ring of waiting vehicles was opened: not again before then */ knotT = 0; /** seconds he has wanted to drive but would have touched this body with the first centimetre */ pin = 0; pinB: Body | null = null; /** how many in front asked me to go back */ revN = 0; /** connector that did not work out, and until when I avoid it */ avoid = -1; avoidT = 0; /** drives backwards right now */ reverse = false; /** rear axle trail: S, x, z */ trail: Float32Array | null = null; private tn = 0;
  // decisions
  lead: Agent | null = null; gap = Infinity; leadV = 0; why: Why = Why.free; block: any = null; /** seconds standing */ still = 0; /** seconds waiting for the current reason */ waited = 0; since = 0; hold = 0; brakeHard = 0; stuck = 0; lastMove = 0; clamps = 0;
  dest = -1; /** fixed route: connectors to take, in order */ route: number[] | null = null; ri = 0; task: any = null; arrived = false; chg = 0; chgAt = -1e9; chgWant = 0; chgSince = 0; taste = 0; /** lets this one in until then */ letIn: Agent | null = null; letT = -99;
  ind: -1 | 0 | 1 | 2 = 0; braking = false; horn = 0; hornKind = ''; lights = 0; siren = false; speedCap = Infinity; vfMul = 1; bypass = 0; filter = 0; filterCrawl = false; stopAt = Infinity; stopWhy = ''; stopFor = 0; pull = 0;
  /** highest street class used so far (radius of life) */ cmax = 0; /** cell of the population grid this vehicle was sent to, −1 */ via = -1; /** detail level: 0 near, 1 visible far away, 2 out of sight; slot in its schedule */ lod = 0; slot = 0; idx = -1; moved = 0; beat = 0; v0 = 14; // current desired speed
  // embodiment (bridge)
  veh: any = null; far = -1; paint: any = null; plate = ''; vseed = 0; driver: any = null; born = 0; hidden = false; /** row in the list of light instances (bridge.ts), −1; the move its road height was taken after; is among the lamps in the distance (streams.ts) */ lit = -1; gT = -1; beam = false; tag: any = null; keep = false; extra: any = null; body: Body | null = null; man: any = null; dist = 0; inView = false; pitch = 0; roll = 0; hy = 0; mood = 0;
  /** road height under the front and rear axle, cross slope (left higher = +); pose of the last tick */ yf = 0; yr = 0; ro = 0; px = 0; pz = 0; /** variant of the paint job */ variant: string | undefined = undefined; /** wanted as a real vehicle */ real = false; /** rank by distance */ score = 0; /** curves are taken this much faster than usual */ cfMul = 1; /** signals and right of way do not count (fear, crime) */ wild = false; /** people on board and the seat of a light two-wheeler (people.ts) */ crew: any[] | null = null; perch: any = null; /** taxi: 0 = free, looking for customers */ fare = -1; /** S where I stop to let somebody cross (or yieldW drive past an obstacle), −1; until when */ yieldS = -1; /** how many more I have let through after the first */ yieldN = 0; /** when a siren was last right behind me */ pushT = -99; yieldT = 0; yieldW: Agent | null = null; /** what I am driving round: body, agent or null; S where I am past it */ passB: any = null; passS = 0; passT = 0; hornT = 0; pedT = 0; /** physics without lanes: chases, off the road */ free = false; /** controller of the physical vehicle */ pilot: any = null; /** state of free driving (free.ts) */ hunt: any = null; /** brakes to a standstill, then the vehicle is given back */ halting = false; /** lane the fixed route ends on, −1 */ last = -1; /** seconds a person has been in my way */ seenT = 0; /** which way I pass (−1 left, 1 right) */ passD = 0; /** determined to drive round this until then */ keenT = -1; keenB: any = null; /** no turning round before then; nobody gets through in front of me */ turnT = 0; jam = false; /** a cyclist on a path of his own (cycle.ts): no lanes, no junctions */ path: OnPath | null = null; yawT = 0; /** what the driver is doing about a crash or a threat (react.ts) */ shock: any = null; /** bus or combi (bus.ts) */ line: any = null; /** passenger ride (taxi.ts) */ ride: any = null; /** open doors (one bit per seat), since when: he waits until they are shut */ ajar = 0; ajarT = 0; /** what the people of this vehicle are doing outside (errands.ts) */ errand: any = null; /** when the driver last did something for a siren; simulated in full detail until then */ sirenT = -99; closeT = -1; /** the vehicle belongs to traffic and goes with the agent; false = it was lent by somebody else */ own = true;
  setKind(k: Kind) { this.kind = k; this.L = k.l; this.W = k.w; this.hl = k.l / 2; this.hw = k.w / 2; this.wb = k.wb; this.of = k.of; this.or = k.or; }
  /** sideways offset at path position S (metres right of the lane centre) */
  off(S: number): number { let v = this.base; const k = this.kn; for (let i = 0; i < k.length; i += 3) { const a = k[i], b = k[i + 1]; if (S >= b) v = k[i + 2]; else if (S > a) { let t = (S - a) / (b - a); t = t * t * (3 - 2 * t); v += (k[i + 2] - v) * t; break; } else break; } return v; }
  /** drop finished transitions, keep those the rear axle still needs */
  tidy(S: number) { const k = this.kn; while (k.length && S >= k[1]) { this.base = k[2]; k.splice(0, 3); } }
  /** steer to offset v between S0 and S1; later transitions are dropped */
  shift(S0: number, S1: number, v: number) {
    const k = this.kn;
    for (let i = 0; i < k.length; i += 3) if (k[i + 1] > S0) {
      const start = k[i];
      if (start < S0) {
        // Preserve the offset already reached by the axle and the rest of
        // the curve up to S0. A step at S0 would briefly put the front
        // wheels back in the original lane when replanning a pass.
        const axle = Math.max(start, Math.min(S0, this.S - this.of));
        const here = this.off(axle), end = this.off(S0);
        k.length = i;
        if (start < axle) k.push(start, axle, here);
        if (axle < S0) k.push(axle, S0, end);
      } else k.length = i;
      break;
    }
    k.push(S0, S1, v);
  }
  /** remember where the rear axle has been (for reversing) */
  track() { const T = this.trail ??= new Float32Array(3 * 32).fill(-1e9), i = ((this.tn + 31) & 31) * 3; if (this.S - T[i] < .5) return; const k = this.tn * 3; T[k] = this.S; T[k + 1] = this.rx; T[k + 2] = this.rz; this.tn = (this.tn + 1) & 31; }
  trailAt(S: number): number { const T = this.trail; if (!T) return -1; let b = -1, d = .8; for (let i = 0; i < 32; i++) { const e = Math.abs(T[i * 3] - S); if (e < d) { d = e; b = i; } } return b; }
  /** index of the segment that contains S */
  segAt(S: number, i = this.cur): number { const s = this.segs; if (i >= s.length) i = s.length - 1; if (i < 0) i = 0; while (i < s.length - 1 && S >= s[i].b) i++; while (i > 0 && S < s[i].a) i--; return i; }
  get s() { const q = this.segs[this.cur]; return q ? this.S - q.o : 0; } get yaw() { return Math.atan2(this.tx, this.tz); } get len() { return this.L; } get wid() { return this.W; }
  get pos() { return [this.x, this.y, this.z]; }
}
