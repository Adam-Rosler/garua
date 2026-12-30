// Working lifts: one cabin per shaft that travels between the storeys, landing doors with floor displays, call buttons, a panel to choose the floor.
import type { Core } from '../plan.types';
import type { Ctx, V3Like } from '../../core/types'; import { LAYER, PS } from '../../core/types'; import type { LevelRT } from './runtime'; import { yawQ } from './runtime'; import type { IntStream, Site } from './stream'; import type { NodeLib, NodeSet } from './nodes'; import { partPose } from './nodes'; import { IF } from '../../gfx/scene'; import type { ModelHandle } from '../../gfx/scene'; import type { Sign } from '../../gfx/signs'; import type { DoorRT } from './doors'; import { MeshB } from './mesh'; import type { LightHandle } from '../../gfx/lights';
interface Landing { li: number; L: LevelRT; y: number; root: number; leaf: number[]; sill: number; call: number; button: number; sideButton: boolean; sign: Sign | null; body: number; k: number; vis: boolean; door: DoorRT | null; lit: boolean }
const ease = (t: number) => t * t * (3 - 2 * t);
export class Lift { land = new Map<number, Landing>(); y: number; v = 0; at = 0; goal = 0; queue: number[] = []; state: 'idle' | 'opening' | 'open' | 'closing' | 'run' = 'idle'; k = 0; t = 0; private cab: number[] = []; private body = 0; private sign: Sign | null = null; private lamps: LightHandle[] = []; from: number; to: number; ys: number[]; x: number; z: number; nx: number; nz: number; yaw: number; cx: number; cz: number; private vis = false; private set: NodeSet | null = null; private dset: NodeSet | null = null; private shown = 0; private waiting = 0; power = true;
  private scale: 1 | [number, number, number] = 1;
  private halfWidth = .76;
  private back = .74;
  private front = .78;
  constructor(private M: Lifts, public s: Site, public key: string,
      yaw: number, from: number, to: number, private shaft: Core) {
    this.yaw = yaw;
    this.nx = Math.sin(yaw); this.nz = Math.cos(yaw);
    this.from = from; this.to = to;
    const O = s.plan.origin;
    this.ys = s.plan.levels.map(l => O[1] + l.y);
    // Landing panels and the moving car must share a fixed track. The
    // first storey streamed in can have a different doorway or lining.
    const face = shaft.d / 2 + .1;
    this.x = O[0] + shaft.x + face * this.nx;
    this.z = O[2] + shaft.z + face * this.nz;
    this.cx = this.x - this.nx * .885; this.cz = this.z - this.nz * .885;
    // The standard cabin is 1.58 m across. In a narrow core it would
    // protrude through the shared wall into the adjacent staircase.
    // Keep 10 cm of lining on each side and the sill at the same depth.
    if (shaft.w < 1.78 || shaft.d < 1.64) {
      const sx = Math.min(1, (shaft.w - .2) / 1.58), sz = Math.min(1, (shaft.d - .2) / 1.44);
      this.scale = [sx, 1, sz];
      this.halfWidth *= sx; this.back *= sz; this.front *= sz;
      const depth = .185 + .7 * sz;
      this.cx = this.x - depth * this.nx;
      this.cz = this.z - depth * this.nz;
    }
    this.at = Math.max(from, Math.min(to, 0)); this.goal = this.at; this.y = this.ys[this.at];
  }
  private S() { return this.M.ctx.gfx.scene; }
  init(cab: NodeSet, door: NodeSet) {
    const scale = this.scale;
    if (scale !== 1) {
      // The asset is shared with full-size lifts. Move only this cabin's
      // sliding leaves, and use the same proportions as its solid body.
      cab = { ...cab, nodes: cab.nodes.map(n => {
        const k = n.type === 'slide' ? scale[n.axis === 'x' ? 0 : n.axis === 'z' ? 2 : 1] : 1;
        return { ...n, t: n.t.map((v, i) => v * scale[i]), range: [n.range[0] * k, n.range[1] * k] };
      }) };
    }
    this.set = cab; this.dset = door;
    const S = this.S(), q = yawQ(this.yaw), p = [this.cx, this.y, this.cz];
    const light: [number, number, number, number] = [0, .55, 1, 0];
    if (cab.root) this.cab.push(S.addInstance(cab.root, { pos: p, quat: q, scale, dynamic: true, light, flags: IF.HIDDEN }));
    for (const n of cab.nodes) {
      const [a, b] = partPose(n, 0, p, q, 1);
      this.cab.push(S.addInstance(n.h, { pos: a, quat: b, scale, dynamic: true, light, flags: IF.HIDDEN }));
    }
    for (const l of this.land.values()) this.dress(l);
  }
  private bodyOn() { const P = this.M.ctx.physics as any; if (this.body || !P?.add) return;
    const b = (c: number[], h: number[]) => {
      if (this.scale !== 1) {
        c[0] *= this.scale[0]; c[2] *= this.scale[2];
        h[0] *= this.scale[0]; h[2] *= this.scale[2];
      }
      return { shape: { type: 'box', half: h }, pos: c, surface: PS.metal };
    };
    this.body = P.add({ motion: 'kinematic', layer: LAYER.world, pos: [this.cx, this.y, this.cz], quat: yawQ(this.yaw), surface: PS.metal, shape: { type: 'compound', parts: [b([-.77, 1.14, 0], [.02, 1.14, .7]), b([.77, 1.14, 0], [.02, 1.14, .7]), b([0, 1.14, -.72], [.75, 1.14, .02]), b([0, -.05, .04], [.77, .06, .78]), b([0, 2.3, 0], [.77, .03, .72]), b([-.62, 1.14, .7], [.15, 1.14, .025]), b([.62, 1.14, .7], [.15, 1.14, .025])] }, user: { lift: this, interior: true } }); }
  // Keep the call station on the landing side of any return wall.
  // Compact lifts may have only the chamfered steel jamb for a button.
  private buttonAt(L: LevelRT, hall: number): [number, boolean] {
    const room = L.o.rooms[hall];
    if (!room) return [.54, false];
    const clear = (side: number, depth: number) => {
      const p = this.off(side, 0, depth), [u, v] = L.uv(p[0], p[2]);
      return room.clear.some(r => u >= r.u0 && u <= r.u1 && v >= r.v0 && v <= r.v1);
    };
    for (const x of [.79, -.79, .69, -.69, .54, -.54, .51, -.51]) {
      if (Math.abs(x) + .05 > this.shaft.w / 2) continue;
      if (clear(x - .045, .06) && clear(x + .045, .06) && clear(x, .25)) return [x, false];
    }
    // Some passage walls meet the moving leaves on both sides.
    // Mount on the return, facing into the passage instead.
    if (clear(.3, .25) && !clear(.62, .25)) {
      let lo = .3, hi = .62;
      for (let i = 0; i < 10; i++) {
        const x = (lo + hi) / 2;
        if (clear(x, .25)) lo = x;
        else hi = x;
      }
      return [lo - .004, true];
    }
    return [.54, false];
  }
  add(li: number, L: LevelRT, door: DoorRT | null, hall?: number) { const old = this.land.get(li);
    if (old?.L === L) { old.door = door; return; }
    if (old) this.drop(li);
    const [button, sideButton] = this.buttonAt(L, hall ?? (door ? L.o.rooms[door.roomA]?.type === 'elevator' ? door.roomB : door.roomA : -1));
    const l: Landing = { li, L, button, sideButton, y: this.ys[li], root: -1, leaf: [], sill: -1, call: -1, sign: null, body: 0, k: li === this.at ? this.k : 0, vis: false, door, lit: false }; this.land.set(li, l); this.wall(l); if (this.dset) this.dress(l); }
  private dress(l: Landing) { const S = this.S(), D = this.dset!; if (l.root >= 0) return; const q = yawQ(this.yaw), p = [this.x, l.y, this.z]; const li = this.lightAt(l); if (D.root) l.root = S.addInstance(D.root, { pos: p, quat: q, light: li, flags: IF.HIDDEN }); for (const n of D.nodes) { const [a, b] = partPose(n, l.k, p, q, 1); l.leaf.push(S.addInstance(n.h, { pos: a, quat: b, light: li, dynamic: true, flags: IF.HIDDEN })); } l.sill = S.addInstance(this.M.sill(), { pos: p, quat: q, light: li, flags: IF.HIDDEN });
    const jamb = Math.abs(l.button) < .62;
    const offset = jamb ? (Math.abs(l.button) - .46) * .08 / .14 - .039 : .004;
    const c = this.off(l.button, 1.08, l.sideButton ? .25 : offset);
    const angle = l.sideButton ? this.yaw - Math.PI / 2 :
      jamb ? this.yaw - Math.sign(l.button) * Math.atan2(.08, .14) : this.yaw;
    l.call = S.addInstance(this.M.call(), { pos: [c[0], l.y + c[1], c[2]], quat: yawQ(angle), light: li, emissive: .05, flags: IF.HIDDEN });
    const n = this.off(0, 2.263, .0405); const me = this; l.sign = this.M.ctx.signs.add({ pos: [n[0], l.y + n[1], n[2]], quat: q, w: .1, h: .054, kind: 'screen', res: 900, dist: 16, light: [0, 0, .3, 0], paint: (g, w, h) => me.digits(g, w, h) }); l.vis = false; this.wall(l); }
  /** point in front of the landing doors: right, up, out */ private off(r: number, y: number, o: number) { return [this.x + this.nz * r + this.nx * o, y, this.z - this.nx * r + this.nz * o]; }
  private lightAt(l: Landing): [number, number, number, number] { const o: [number, number] = [.1, .3]; const id = l.door ? (l.L.o.rooms[l.door.roomA]?.type === 'elevator' ? l.door.roomB : l.door.roomA) : -1, r = l.L.byId.get(id); if (r) { const p = this.off(0, 0, .3); l.L.light(r, [p[0], l.y + 1.2, p[2]], o); } return [o[0], o[1], 1, 0]; }
  relight(l: Landing) { const v = this.lightAt(l), S = this.S(); for (const i of [l.root, ...l.leaf, l.sill, l.call]) if (i >= 0) S.setLight(i, v[0], v[1], v[2], v[3]); }
  private digits(g: OffscreenCanvasRenderingContext2D, w: number, h: number) { g.fillStyle = '#050404'; g.fillRect(0, 0, w, h); if (!this.power) return; g.fillStyle = '#ff5a1e'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = `700 ${Math.round(h * .86)}px 'Garua Text', sans-serif`; g.fillText(String(this.shown + 1), w * .62, h * .54); const d = Math.sign(this.goal - this.at); if (this.state === 'run' && d) { g.beginPath(); const x = w * .2, y = h * .5, s = h * .26; if (d > 0) { g.moveTo(x - s, y + s * .7); g.lineTo(x + s, y + s * .7); g.lineTo(x, y - s * .8); } else { g.moveTo(x - s, y - s * .7); g.lineTo(x + s, y - s * .7); g.lineTo(x, y + s * .8); } g.fill(); } }
  drop(li: number) { const l = this.land.get(li); if (!l) return; const S = this.S(), P = this.M.ctx.physics as any; for (const i of [l.root, ...l.leaf, l.sill, l.call]) if (i >= 0) S.removeInstance(i); if (l.sign) this.M.ctx.signs.remove(l.sign); if (l.body) P?.remove(l.body); this.land.delete(li); }
  remove() { for (const k of [...this.land.keys()]) this.drop(k); const S = this.S(); for (const i of this.cab) S.removeInstance(i); this.cab = []; if (this.body) (this.M.ctx.physics as any)?.remove(this.body); this.body = 0; for (const h of this.lamps) this.M.ctx.gfx.lights.remove(h); this.lamps = []; if (this.sign) this.M.ctx.signs.remove(this.sign); this.sign = null; }
  /** closed landing doors are a wall */ private wall(l: Landing) { const P = this.M.ctx.physics as any; if (!P?.add) return; const want = l.L.phys && l.k < .55; if (want && !l.body) { const c = this.off(0, 0, -.07); l.body = P.add({ motion: 'static', layer: LAYER.world, surface: PS.metal, shape: { type: 'box', half: [.5, 1.05, .02] }, pos: [c[0], l.y + 1.05, c[2]], quat: yawQ(this.yaw), user: { lift: this, interior: true } }); } else if (!want && l.body) { P.remove(l.body); l.body = 0; } }
  // ---------------------------------------------------------------- use
  inside(p: V3Like, m = .0) { const x = p[0] - this.cx, z = p[2] - this.cz, a = x * this.nz - z * this.nx, b = x * this.nx + z * this.nz; return Math.abs(a) < this.halfWidth + m && b > -this.back - m && b < this.front + m && p[1] > this.y - .4 && p[1] < this.y + 2.3; }
  /** Landing meshes can be unloaded while the layout stays in the site.
   * A private room or setback in front of this shaft may leave no stop at
   * all. Only offer unexamined floors or floors with a real landing. */
  serves(li: number) {
    if (!Number.isInteger(li) || li < this.from || li > this.to) return false;
    const l = this.s.lays[li];
    if (l === undefined) return true;
    if (!l) return false;
    const core = this.s.plan.cores.filter(c => !c.exterior && c.from <= li && li <= c.to).indexOf(this.shaft);
    if (core < 0) return false;
    return l.rooms.some(r => r.core === core && r.type === 'elevator' &&
      r.doors.some(i => l.doors[i].kind === 'elevator'));
  }
  call(li: number): boolean {
    if (!this.power || this.s.dead || !this.serves(li)) return false;
    if (li === this.at && !this.moving) {
      if (this.state !== 'open') this.state = 'opening';
      this.t = 0; return true;
    }
    if (this.queue.includes(li) || this.moving && this.goal === li) return false;
    this.queue.push(li);
    this.M.S.pin(this.s, li, 45);
    const l = this.land.get(li);
    if (l) { l.lit = true; if (l.call >= 0) this.S().setEmissive(l.call, 1); }
    return true;
  }
  get moving() { return this.state === 'run'; }
  private occupied() { const p = this.M.ctx.player?.pos; return !!p && this.inside(p, .05); }
  private ready(l?: Landing) {
    return !!l && !l.L.dead && !!l.door && l.L.byId.has(l.door.roomA) && l.L.byId.has(l.door.roomB);
  }
  private nearest() {
    let best: Landing | undefined;
    for (const l of this.land.values()) {
      if (this.ready(l) && (!best || Math.abs(l.y - this.y) < Math.abs(best.y - this.y))) best = l;
    }
    return best;
  }
  /** A battery stop needs an actual landing. The geographically nearest floor
   * may be missing entirely (a setback), still streaming or already destroyed. */
  mains(on: boolean) {
    if (this.power === on) return;
    this.power = on;
    for (const l of this.land.values()) {
      if (!on) l.lit = false;
      if (l.call >= 0) this.S().setEmissive(l.call, on ? .05 : 0);
      if (l.sign) l.sign.d.light = [0, 0, on ? .3 : 0, 0];
    }
    if (!on) {
      this.queue.length = 0;
      if (this.moving) {
        this.goal = this.nearest()?.li ?? this.at; this.v = Math.min(this.v, .3); this.waiting = 0;
      } else if (this.state === 'closing' || this.occupied() || this.blocked()) {
        this.state = 'opening'; this.t = 0;
      }
    }
    this.touch();
  }
  private travel(dt: number) {
    const y1 = this.ys[this.goal], d = y1 - this.y, a = .9, vm = !this.power ? .35 : Math.abs(d) > 14 ? 2.2 : 1.5;
    const stop = this.v * this.v / (2 * a), want = Math.abs(d) <= stop + .01 ? 0 : vm;
    this.v += Math.max(-a * dt, Math.min(a * dt, want - this.v)); this.v = Math.max(.05, this.v);
    this.y += Math.sign(d) * Math.min(Math.abs(d), this.v * dt);
    let f = this.from;
    for (let i = this.from; i <= this.to; i++) if (Math.abs(this.ys[i] - this.y) < Math.abs(this.ys[f] - this.y)) f = i;
    if (f !== this.shown) { this.shown = f; this.touch(); }
    if (Math.abs(y1 - this.y) >= .002) return;
    this.y = y1; this.v = 0;
    const l = this.land.get(this.goal);
    if (!l || !this.ready(l)) {
      this.waiting += dt;
      if (this.waiting >= 8 || !this.serves(this.goal)) {
        // Return to the last intact landing. Never open onto an empty shaft.
        const home = this.land.get(this.at);
        const next = this.ready(home) ? home : this.nearest();
        if (next) {
          if (l) { l.lit = false; if (l.call >= 0) this.S().setEmissive(l.call, this.power ? .05 : 0); }
          this.goal = next.li; this.waiting = 0;
        }
      }
      return;
    }
    this.at = this.goal; this.shown = this.at; this.waiting = 0; this.t = 0;
    this.state = 'opening'; this.touch();
    this.M.ctx.audio?.play?.('elevator_ding', { pos: this.off(0, this.y + 2.1, .1) });
    l.lit = false; if (l.call >= 0) this.S().setEmissive(l.call, this.power ? .05 : 0);
  }
  /** 60 Hz */
  fixed(dt: number) {
    const P = this.M.ctx.physics as any, near = this.M.near(this);
    if (near && this.land.size) this.bodyOn();
    else if (this.body && !near) { P?.remove(this.body); this.body = 0; }
    this.t += dt;
    const here = this.land.get(this.at);
    switch (this.state) {
      case 'idle':
        // A queued stop may have been inspected since the call.
        while (this.queue.length && !this.serves(this.queue[0])) this.queue.shift();
        if (this.queue.length) {
          this.goal = this.queue.shift()!;
          this.state = this.goal === this.at ? 'opening' : 'run'; this.v = 0; this.t = 0; this.touch();
        }
        break;
      case 'opening':
        if (!this.ready(here)) {
          this.M.S.pin(this.s, this.at, 10);
          if (this.t > 8 && !this.k) {
            const next = this.nearest();
            if (next && this.occupied()) { this.goal = next.li; this.state = 'run'; }
            else this.state = 'idle';
            this.t = 0;
          }
          break;
        }
        this.k = Math.min(1, this.k + dt / 1.5);
        if (this.k >= 1) { this.state = 'open'; this.t = 0; }
        break;
      case 'open':
        if (this.power && this.t > (this.queue.length ? 2.2 : 5)) {
          if (this.blocked() || !this.queue.length && this.occupied()) this.t = 1.2;
          else this.state = 'closing';
        }
        break;
      case 'closing':
        if (this.blocked()) { this.state = 'opening'; this.t = 0; break; }
        this.k = Math.max(0, this.k - dt / 1.7);
        if (this.k <= 0) { this.state = 'idle'; this.t = 0; }
        break;
      case 'run':
        // Keep the origin available even on a ride longer than a streaming lease.
        this.M.S.pin(this.s, this.at, 15);
        this.M.S.pin(this.s, this.goal, 15);
        this.travel(dt);
        break;
    }
    for (const l of this.land.values()) {
      l.k = l.li === this.at && !this.moving ? this.k : 0;
      this.wall(l); // physics may have become active long after mounting
    }
    if (this.body) P.moveKinematic(this.body, [this.cx, this.y, this.cz], yawQ(this.yaw), dt);
  }
  private touch() { for (const l of this.land.values()) if (l.sign) this.M.ctx.signs.touch(l.sign); if (this.sign) this.M.ctx.signs.touch(this.sign); }
  private blocked() { const E = this.M.ctx.ents, c = this.off(0, this.y, -.13); for (const e of E.near(c, .9, ['ped', 'player'], this.nb)) { const x = e.pos[0] - c[0], z = e.pos[2] - c[2], b = x * this.nx + z * this.nz, a = x * this.nz - z * this.nx; if (Math.abs(b) < .38 && Math.abs(a) < .6 && Math.abs(e.pos[1] - this.y) < 1.5) return true; } return false; } private nb: any[] = [];
  /** drawing: cabin and leaves */
  frame() { if (!this.set || !this.cab.length) return; const S = this.S(), c = this.M.ctx; let see = false; for (const l of this.land.values()) { const id = l.door ? (l.L.o.rooms[l.door.roomA]?.type === 'elevator' ? l.door.roomB : l.door.roomA) : -1; const on = !!l.L.byId.get(id)?.vis || this.inside(c.view.pos, .1); if (on !== l.vis) { l.vis = on; for (const i of [l.root, ...l.leaf, l.sill, l.call]) if (i >= 0) S.setFlag(i, IF.HIDDEN, !on); if (l.sign?.inst !== undefined && l.sign.inst >= 0) S.setFlag(l.sign.inst, IF.HIDDEN, !on); if (on) this.relight(l); } if (on && (l.k > 0 || this.inside(c.view.pos, .1))) see = true; if (on && l.k !== (l as any).kd) { (l as any).kd = l.k; const p = [this.x, l.y, this.z], q = yawQ(this.yaw); this.dset!.nodes.forEach((n, i) => { const [a, b] = partPose(n, ease(l.k), p, q, 1); S.setTransform(l.leaf[i], a, b, 1); }); } }
    if (see !== this.vis) { this.vis = see; for (const i of this.cab) S.setFlag(i, IF.HIDDEN, !see); if (see && !this.lamps.length) for (const x of [-.36, .36]) this.lamps.push(c.gfx.lights.add({ pos: [0, 0, 0], color: [70, 71, 74], range: 3.2, spot: true, dir: [0, -1, 0], inner: .6, outer: 1.35, radius: .08, importance: .8 })); } for (const h of this.lamps) h.on = see && this.power; if (!see) return;
    let y = this.y; const P = c.physics as any; if (this.body && P?.pose) { P.pose(this.body, this.pp, this.qq); y = this.pp[1]; } const p = [this.cx, y, this.cz], q = yawQ(this.yaw); let j = 0; if (this.set.root) S.setTransform(this.cab[j++], p, q, this.scale); for (const n of this.set.nodes) { const [a, b] = partPose(n, ease(this.k), p, q, 1); S.setTransform(this.cab[j++], a, b, this.scale); } this.lamps.forEach((h, i) => { const x = (i ? .36 : -.36) * (this.scale === 1 ? 1 : this.scale[0]); h.pos[0] = this.cx + this.nz * x; h.pos[1] = y + 2.21; h.pos[2] = this.cz - this.nx * x; }); }
  private pp = [0, 0, 0]; private qq = [0, 0, 0, 1];
  /** where the panel is */ panel(): number[] {
    const x = this.scale === 1 ? .6 : .6 * this.scale[0], z = this.scale === 1 ? .3 : .3 * this.scale[2];
    return [this.cx + this.nz * x + this.nx * z, this.y + 1.2, this.cz - this.nx * x + this.nz * z];
  }
  callPos(li: number): number[] { const p = this.off(this.land.get(li)?.button ?? .79, 0, .25); return [p[0], this.ys[li] + 1.08, p[2]]; } }
export class Lifts { all = new Map<string, Lift>(); private cabS: NodeSet | null = null; private doorS: NodeSet | null = null; private asked = false; private hs: ModelHandle | null = null; private hc: ModelHandle | null = null; private open = false;
  constructor(public ctx: Ctx, public S: IntStream, private N: NodeLib) { }
  sill(): ModelHandle { if (this.hs) return this.hs; const b = new MeshB(); b.box({ m: 'steel_brushed_clean' }, -.5, -.03, -.128, .5, .002, .0, 8 | 32 | 4); return this.hs = this.ctx.gfx.scene.registerModel('int:liftsill', [b.data()], [25]); }
  call(): ModelHandle { if (this.hc) return this.hc; const b = new MeshB(); b.box({ m: 'steel_brushed_clean' }, -.045, -.11, -.004, .045, .11, .008, 63, { bevel: .003 }); for (const y of [.035, -.035]) { b.cyl({ m: 'metal_dark' }, [0, y, .008], [0, y, .0105], .021, .021, 20, 2); b.cyl({ m: 'int_led', t: [1, .42, .12] }, [0, y, .009], [0, y, .0112], .0165, .0165, 20, 2); b.cyl({ m: 'steel_brushed_clean' }, [0, y, .0105], [0, y, .0128], .0125, .012, 20, 2); } return this.hc = this.ctx.gfx.scene.registerModel('int:liftcall', [b.data()], [16]); }
  /** a storey has new rooms: hang its landing doors */
  mounted(s: Site, L: LevelRT) { for (const d of L.o.doors) { if (d.kind !== 'elevator') continue; const ra = L.o.rooms[d.a], rb = L.o.rooms[d.b]; if (!ra || !rb) continue; const up = ra.type === 'elevator'; /* landing side */ const sg = up ? 1 : -1; const f = L.o.f; const n = d.ax === 0 ? [sg * f.c, -sg * f.s] : [sg * f.s, sg * f.c]; const coreId = (up ? ra : rb).core;
      // The layout numbers only cores present on this floor. A spatial hash of
      // door centres can merge adjacent shafts or split one on an offset floor.
      const core = s.plan.cores.filter(c => !c.exterior && c.from <= L.o.li && c.to >= L.o.li)[coreId];
      if (core?.kind !== 'elevator') continue;
      const k = s.id + '|' + core.id;
      let q = this.all.get(k);
      if (q && q.s !== s) { q.remove(); this.all.delete(k); q = undefined; }
      if (!q) {
        q = new Lift(this, s, k, Math.atan2(n[0], n[1]), core.from, Math.min(core.to, s.plan.levels.length - 2), core);
        this.all.set(k, q); if (this.cabS && this.doorS) q.init(this.cabS, this.doorS); else void this.load(); } q.add(L.o.li, L, L.doors.find(x => x.d.id === d.id) ?? null, up ? d.b : d.a); } }
  private async load() { if (this.asked) return; this.asked = true; const [a, b] = await Promise.all([this.N.get('elevator_cabin'), this.N.get('elevator_door')]); if (!a || !b) return; this.cabS = a; this.doorS = b; for (const l of this.all.values()) l.init(a, b); }
  /** storeys that are gone */
  sweep() { for (const [k, l] of this.all) { for (const [li, q] of l.land) if (q.L.dead) l.drop(li); if (l.s.dead) { l.remove(); this.all.delete(k); } } }
  near(l: Lift) { const p = this.ctx.player?.pos ?? this.ctx.view.pos; return Math.hypot(p[0] - l.cx, p[2] - l.cz) < 22; }
  fixed(dt: number) { for (const l of this.all.values()) if (l.land.size) l.fixed(dt); }
  frame() { for (const l of this.all.values()) if (l.land.size) l.frame(); }
  /** the panel in the cabin */
  async choose(l: Lift) {
    const player = this.ctx.player;
    if (this.open || !player || !l.power || !l.inside(player.pos, .05)) return;
    const ent = player.ent;
    this.open = true;
    try {
      const U = this.ctx.ui as any;
      const items = [], ids: number[] = [];
      for (let i = l.to; i >= l.from; i--) {
        const k = l.s.plan.levels[i]?.kind;
        items.push({ es: `Piso ${i + 1}`, en: `Floor ${i + 1}`,
          detail: i === l.from ? U?.lang?.('Salida', 'Exit') : k === 'office' ? 'Oficinas' : undefined,
          disabled: !l.serves(i) || i === l.at && l.state === 'open' || l.moving && i === l.goal || l.queue.includes(i) });
        ids.push(i);
      }
      if (!U?.choose) return;
      let n: number;
      try { n = await U.choose('Ascensor', items); }
      catch { return; } // The old screen may be disposed during a load.
      if (!Number.isInteger(n) || !items[n] || items[n].disabled || this.all.get(l.key) !== l ||
          this.ctx.ui !== U || !this.ctx.player || this.ctx.player.ent !== ent || !l.inside(this.ctx.player.pos, .05)) return;
      const li = ids[n];
      if (!l.call(li)) return;
      if (l.state === 'open') l.t = Math.max(l.t, 1.6);
      this.ctx.events.emit('use', { type: 'elevator', id: l.key, pos: l.panel(), level: li, bldg: l.s.id, by: ent });
    } finally { this.open = false; }
  }
}
