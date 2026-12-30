import { Parks } from './parks';
import { RoadPits } from './roadPits';
import { tidx } from './grid'; import type { Ctx, System, V3Like, WorldService } from '../../core/types'; import { shareMats } from '../mats'; import { Heights } from './heights'; import { Roads, shortName } from './roads'; import { Zones } from './zones'; import { Streamer, type Focus } from './stream'; import { Slicer } from './slicer'; import { Ground } from './ground'; import { definePalette, means } from './palette'; import { Props, type PropRef } from './props'; import { Horizon } from './horizon'; import { FarGround } from './farground'; import { Lamps } from './lamps'; import { SignalLamps, type SignalState } from './signals'; import { Letters } from './letters'; import { Trees } from './trees'; import { Detail } from './detail'; import { Grass } from './grass'; import { Floors } from './floor'; import { Landmarks } from './landmarks'; import { Decks } from './decks'; import { Lines } from './lines'; import { Power } from './power'; import { Fountains } from './water'; import { Flora } from './flora'; import { Cloths } from './cloth'; import { Ambient } from './ambient'; import { Glow } from './glow'; import { Tone } from './tone';
/** World streaming: ground, street furniture, vegetation, landmarks, far city. Contract: docs/runtime/world.md */
export class World implements System {
  parks?: Parks;
  potholes?: RoadPits;
  name = 'world'; H = new Heights(); R = new Roads(); Z = new Zones(); Q = new Slicer(); S!: Streamer; ground!: Ground; props!: Props; horizon!: Horizon; far!: FarGround; lamps!: Lamps; lights!: SignalLamps; letters!: Letters; trees!: Trees; detail!: Detail; grass!: Grass; flora!: Flora; floors = new Floors(); places!: Landmarks; decks!: Decks; lines!: Lines; power!: Power; ambient: Ambient | null = null; tone = new Tone(); inited = false; private ex: { p: number[]; v: number[] } | null = null; private lp = [0, 0, 0]; private vel = [0, 0, 0]; private first = true; ms = { update: 0, peak: 0 }; parts: { name: string; update?(dt: number): void; stats?(): any }[] = [];
  constructor(public ctx: Ctx) { }
  async init() {
    const c = this.ctx; await Promise.all([this.H.load(), this.R.load().catch(e => console.warn('[world] roads', e.message)), this.Z.load(), this.tone.load(c.jobs).catch(e => console.error('[world] ground tones', e))]); await definePalette(c.gfx.mats); await shareMats(c); await c.jobs.broadcast('world.means', await means()); if (this.tone.ok) { c.gfx.addFeature(this.tone); this.parts.push(this.tone as any); }
    this.S = new Streamer((x, z) => this.H.at(x, z)); this.ground = new Ground(c, this.H, this.R, this.S, this.Q); this.props = new Props(c, this.S, this.Q); this.parts.push(new Cloths(c, this.props) as any); this.S.foci.push({ x: c.view.pos[0], y: c.view.pos[1], z: c.view.pos[2], body: true }); await this.props.load().catch(e => console.error('[world] props', e)); c.physics?.onContact?.(k => this.props.contact(k), 3); this.far = new FarGround(c, this.ground); this.far.load().catch(e => { this.far.ready = this.far.failed = true; console.error('[world] far ground', e); }); this.horizon = new Horizon(c, this.Q); this.horizon.load().then(() => { if (this.horizon.trees) this.trees?.addBelt(this.horizon.trees); const b: number[][] = this.props.meta?.beacons ?? []; if (b.length) this.horizon.addPoints(new Float32Array(b.flatMap(q => [q[0], q[1], q[2], 3, 1])), [[0, b.length, 0, 0, 0, 0, 0, 0]]); }).catch(e => console.error('[world] horizon', e)); this.parts.push({ name: 'horizon', stats: () => this.horizon.stats }); this.lamps = new Lamps(c, this.S, this.props, this.H, this.horizon); if (this.props.n) { this.lamps.start(); this.trees = new Trees(c, this.props); this.props.treeTint = (id, i, o) => this.trees.tintOf(id, i, o); this.trees.start(); this.detail = new Detail(c, this.S, this.Q, this.ground, this.R, this.props); this.detail.start(); this.parts.push(this.detail as any); this.grass = new Grass(c, this.S, this.Q, this.tone); this.grass.start(); this.flora = new Flora(c, this.S, this.Q, this.props, this.trees, this.tone); this.flora.start(); this.parts.push(this.flora as any); this.lines = new Lines(c, this.props); this.parts.push(this.lines); this.lines.start().catch(e => console.error('[world] lines', e)); this.lights = new SignalLamps(c, this.props); this.parts.push(this.lights = Object.assign(this.lights, { name: 'signals' })); this.letters = new Letters(c, this.S, this.props, this.R, this.Z); void this.letters.start(); this.props.onMove = (i, p, q) => this.letters.follow(i, p, q); } this.places = new Landmarks(c, this.Q, this.floors); this.parts.push(new Fountains(c, this.places) as any, new Glow(c, this.places) as any); this.decks = new Decks(c, this.Q, this.floors); this.power = new Power(c, this.props.n ? this.lamps : null, this.places, this.decks); this.parts.push(this.places as any, this.decks as any, this.power); if (this.props.n) this.parts.push(this.ambient = new Ambient(c, this.props, this.H, this.horizon, this.places) as any); this.places.start().then(() => this.decks.start(this.places.list.flatMap(l => [l.id, ...(l.m.skipDecks ?? [])]))).catch(e => console.error('[world] landmarks', e));
    this.parks = new Parks(c, this.S, this.Q, this.floors, this.ground, this.props, this.power);
    await this.parks.start();
    this.parts.push(this.parks);
    this.potholes = new RoadPits(c, this.ground);
    this.parts.push(this.potholes);
    this.inited = true; this.update(0);
  }
  fixedUpdate(dt: number) { if (!this.inited) return; if (this.props.n) this.props.fixed(dt); this.places.fixed(dt); }
  // ---- service
  groundY = (x: number, z: number) => { if (!this.ground) return this.H.at(x, z); const g = this.ground.open(x, z); if (g > -1e8) return this.parks?.grade(x, z, g) ?? g; /* opening in the ground: the landmark that fills it */ const h = this.H.at(x, z), f = this.floors.y(x, h + 2.5, z); return f > h - 4 ? f : h; };
  floorY = (x: number, y: number, z: number) => { const top = y + .35; let b = this.floors.y(x, top, z); const g = this.ground ? this.ground.open(x, z) : this.H.at(x, z); if (g <= top && g > b) b = b < -1e8 && this.parks ? this.parks.grade(x, z, g, top) : g; const i = (this.ctx.interiors as any)?.floorY?.(x, y, z); if (i !== undefined && i !== null && i <= top && i > b) b = i; return b > -1e8 ? b : this.groundY(x, z); };
  /** baked light inside landmarks (null elsewhere): shares of day and lamp light for scene.setLight, and how much sky is seen */ light = (p: V3Like) => this.places?.light(p) ?? null; doorsNear = (p: V3Like, r: number) => this.places?.doors.near(p, r) ?? []; landmark = (id: string) => this.places?.get(id) ?? null; /** 0 in the open … 1 in a closed room of a landmark or deep in an underpass */ indoors = (p: V3Like) => !this.inited ? 0 : Math.max(this.places.indoors(p), this.decks.inside(p)); get lifts() { return this.places?.lifts ?? []; }
  normal = (x: number, z: number, o?: number[]) => this.ground.normal(x, z, o); surface = (x: number, z: number) => { const s = this.ground ? this.ground.surface(x, z) : this.H.surface(x, z); return this.parks?.surface(x, z, s) ?? s; };
  waterY = (x: number, z: number) => (this.ctx.env as any).waterY?.(x, z) ?? (this.H.at(x, z) < .3 ? 0 : -1e9);
  ready = (p: V3Like, r = 40) => !!this.ground && this.far.ready && this.ground.ready(p[0], p[2], r) && this.decks.ready && this.places.solid(p[0], p[2], r) && (this.parks?.solid(p[0], p[2], r) ?? true);
  /** ready, and what one sees within r is drawn in its near version (ground, furniture, plants, places) */
  settled = (p: V3Like, r = 60) => this.ready(p, r) && this.S.settled(p[0], p[2], r) && this.places.shown(p[0], p[2], r) && (!this.props.n || this.props.settled);
  /** what a camera at p sees around it is there in its near version. Landmarks are looked for much farther than the rest: they are large */
  complete = (p: V3Like, r = 40, far = 120) => this.ready(p, 20) && this.places.shown(p[0], p[2], far) && this.props.stands(p[0], p[2], r);
  /** the screen is black: load with more time per frame, nobody sees a slow frame */ hurry = false;
  /** loads the surroundings of p, wherever the camera is. Resolves when they are solid and, at most `look` ms later, complete to the eye: open the picture then */
  whenReady = async (p: V3Like, r = 40, look = 8000, signal?: AbortSignal) => {
    const target = [p[0], p[1], p[2]], release = this.retain(target);
    const t0 = performance.now();
    let solid = 0;
    try {
      while (!signal?.aborted) {
        const t = performance.now();
        if (!solid && this.ready(target, r)) solid = t;
        if (solid && (t - solid >= look || this.settled(target, r))) break;
        if (!solid && t - t0 > 60000) { console.warn('[world] whenReady timed out', target[0], target[2]); break; }
        await new Promise(q => setTimeout(q, 30));
        if (this.ctx.engine?.hold || !this.ctx.engine?.running) this.update(0);
      }
    } finally { release(); }
  };
  /** Keep collision resident through the handoff to a different streaming system. */
  retain(p: V3Like) {
    const point = { x: p[0], y: p[1], z: p[2], body: true };
    this.requests.add(point);
    if (this.S) this.S.force = true;
    return () => { this.requests.delete(point); if (this.S) this.S.force = true; };
  }
  // Preloads may overlap each other and the moving camera's explicit focus.
  private readonly requests = new Set<Focus>();
  streets = { nameAt: (x: number, z: number) => this.R.nameAt(x, z), at: (x: number, z: number) => { const h = this.R.nearest(x, z, 60); return h && { name: h.name, short: shortName(h.name), cls: h.cls, dist: h.dist, dir: h.yaw, width: h.width, lane: h.lane, s: h.s }; }, corner: (x: number, z: number) => this.R.corner(x, z) };
  zoneAt = (x: number, z: number, withDistrict = false) => this.Z.at(x, z, withDistrict) || (this.H.at(x, z) < .2 ? 'Mar' : ''); propsNear = (p: V3Like, r: number, o: any[] = []) => this.props ? this.props.near(p, r, o) : (o.length = 0, o); prop = (k: string | number): PropRef | null => typeof k === 'string' ? this.props.byKey(k) : this.props.ofBody(k) ?? this.props.ofInst(k); removeProp = (r: PropRef) => this.props.remove(r); restoreProp = (k: string) => this.props.restore(k); knock = (r: PropRef, j: V3Like, at?: V3Like) => this.props.knock(r, j, at); addProp = (o: any) => this.props.add(o); /** overhead cables on a pole: [{a, b, length, radius, kind, remove()}] */ cablesOf = (r: PropRef) => this.lines?.cablesOf(r) ?? []; save = () => this.props.save(); load = (d: any) => this.props.restoreAll(d); signal = (id: number, s: SignalState) => this.lights?.set(id, s); signalLamp = (id: number) => this.lights?.state(id);
  /** ground that breaks away: new surface inside a polygon of [x, z] (world), undone with carve(id, null). Resolves when picture, heights and collision have changed; grass, plants and dirt on it follow */
  carve = async (id: string, poly: ArrayLike<number>[] | null, height?: (x: number, z: number) => number) => { const L = await this.ground.carve(id, poly, height); for (const i of L) for (const l of [this.detail?.lay, this.grass?.lay, ...(this.flora?.layers ?? [])]) if (l) this.S.redo(l, i); };
  /** pieces of the world that another system has cut by itself: results of the jobs world.ground / world.landmark with triangles taken out. null puts the original back */
  swapGround = async (tx: number, tz: number, r: any | null) => { await this.ground.swap(tx, tz, r); const i = tidx(tx, tz); for (const l of [this.detail?.lay, this.grass?.lay, ...(this.flora?.layers ?? [])]) if (l && i >= 0) this.S.redo(l, i); };
  swapLandmark = (id: string, r: any | null) => this.places.swap(id, r);
  focus(p: V3Like | null, v?: V3Like) { this.ex = p ? { p: [p[0], p[1], p[2]], v: v ? [v[0], v[1], v[2]] : [0, 0, 0] } : null; if (this.S) this.S.force = true; }
  // ---- frame
  update(dt: number) {
    if (!this.inited) return; const t0 = performance.now(), c = this.ctx, v = c.view.pos, L = this.lp; if (dt > 0) { const k = Math.min(1, dt * 4), ax = (v[0] - L[0]) / dt, ay = (v[1] - L[1]) / dt, az = (v[2] - L[2]) / dt; if (Math.hypot(ax, ay, az) < 150) { this.vel[0] += (ax - this.vel[0]) * k; this.vel[1] += (ay - this.vel[1]) * k; this.vel[2] += (az - this.vel[2]) * k; } else { this.vel[0] = this.vel[1] = this.vel[2] = 0; this.S.force = true; } } L[0] = v[0]; L[1] = v[1]; L[2] = v[2];
    const F: Focus[] = this.S.foci; F.length = 0; F.push({ x: v[0], y: v[1], z: v[2], body: v[1] - this.H.at(v[0], v[2]) < 80 }); const V = this.vel, sp = Math.hypot(V[0], V[2]); if (sp > 6) F.push({ x: v[0] + V[0] * 3, y: v[1] + V[1] * 1.5, z: v[2] + V[2] * 3, body: true });
    const pl = c.player, pp = pl?.pos ?? pl?.ent?.pos; if (pp) F.push({ x: pp[0], y: pp[1], z: pp[2], body: true }); if (this.ex) F.push({ x: this.ex.p[0], y: this.ex.p[1], z: this.ex.p[2], body: true }, { x: this.ex.p[0] + this.ex.v[0] * 3, y: this.ex.p[1], z: this.ex.p[2] + this.ex.v[2] * 3, body: true });
    for (const point of this.requests) F.push(point);
    this.S.dir = c.view.fwd as number[]; if (!(c as any).undecided) { this.S.update(dt); this.places.step(dt, F); } for (const p of this.parts) p.update?.(dt); this.places.hurry = this.hurry; this.Q.run(this.first ? 200 : this.hurry ? 24 : c.time.frame < 60 ? 12 : 1.0); this.first = false; const ms = performance.now() - t0; this.ms.update = ms; this.ms.peak = Math.max(this.ms.peak * .997, ms);
  }
  /** the camera stands now: free the exposure in our own rooms and underpasses (ctx.interiors does it for its rooms) */
  private ind = 0; private wrote = NaN;
  lateUpdate(dt: number) {
    if (!this.inited) return; const e = this.ctx.env as any, k = this.indoors(this.ctx.view.pos), r = Math.min(1, (dt || .016) * 3.2); this.ind = this.first || this.S.force ? k : this.ind + (k - this.ind) * r; if (this.ind < .002) this.ind = 0;
    const cur = e.indoors ?? 0, mine = cur === this.wrote; if (this.ind <= (mine ? 0 : cur)) { if (mine) this.wrote = NaN; if (!mine) return; e.indoors = 0; if (e.state) e.state.indoors = 0; return; }
    this.wrote = Math.min(1, this.ind) * .9998 + 1.234567e-4 * (this.ind < 1 ? this.ind : 1); e.indoors = this.wrote; if (e.state) e.state.indoors = this.wrote; }
  stats() { return { ms: this.ms, queue: this.Q.pending, layers: Object.fromEntries(this.S.layers.map(l => [l.name, [l.state.reduce((a, b) => a + (b === 2 ? 1 : 0), 0), l.busy]])), props: this.props.n ? this.props.stats() : null, ...Object.assign({}, ...this.parts.map(p => p.stats ? { [p.name]: p.stats() } : {})) }; }
}
export default (ctx: Ctx): System => { const w = new World(ctx); ctx.world = w as unknown as WorldService; return w; };
