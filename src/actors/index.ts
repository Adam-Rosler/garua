// actors: bodies of people and animals. Contract: ActorService / Actor in core/types.ts + docs/runtime/actors.md
import { detachRider } from '../core/seat';
import type { Actor, ActorService, Ctx, Damage, Q4Like, System, V3Like } from '../core/types'; import { GROUND_PS, LAYER } from '../core/types'; import { IF, type ModelHandle } from '../gfx/scene';
import { hash32 } from '../core/rng'; import { Clip, ClipLib } from './clips'; import { J, NCORE, NJ, SK, loadSkeleton, type SkelClass } from './skel'; import { Human, type Playing } from './human'; import { AGE, Cast, makeLook, type Want } from './look'; import { palette, sat, clamp } from './pose'; import { upper, toWorld, flinch, initGrips } from './upper'; import { face } from './face'; import { qBasis, qFromTo, qMul, qRot, type F32 } from './qmath'; import type { Foot } from './feet'; import { ALIAS, GROUPS } from './alias'; import { driveRag, fallClip, release, riseClip, startRag } from './rag'; import { hitTest, humanCaps, type BodyHit } from './hit'; import { Props } from './props'; import { boneName, spot, type Spot } from './sockets'; import { Zoo } from './zoo'; import type { Animal } from './animal'; import { HeroStyling } from './heroes'; import { JoseStyling } from './jose';
export type { Human } from './human'; export type { Animal } from './animal'; export type { PlayOpt, Hold } from './human'; export type { BodyHit } from './hit';
export interface Attachment { inst: number; bone: string; pos: number[]; quat: number[]; scale: number; remove(): void; set(pos?: V3Like, quat?: Q4Like): void; show(v: boolean): void; visible: boolean; handle: ModelHandle | null; /** 0..1 stays upright although the hand turns */ up: number; fresh: boolean; onHead?: boolean; /** hidden in first-person view (chest/collar hero styling) */ hideFP?: boolean }
const HEADY = /^(head|hat|glasses|mouth|ear_[lr]|eyes?(_[lr])?|jaw)$/; const BLOCK = 46000, HEAD = 5, V = new Float32Array(16), B0 = new Float32Array(3), B1 = new Float32Array(3), N0 = [0, 0, 0], Q0 = [0, 0, 0, 1], RP = [0, 0, 0], LP = [0, 0, 0];
/** limp bodies simulated at the same time; more fall with clips */ const MAXRAG = 16;
export class Service implements ActorService {
  ready: Promise<void>; humans: any[] = []; clips = new Map<string, any>(); all = new Set<Actor>(); lib = new ClipLib(); cast: Cast; people = new Set<Human>(); zoo: Zoo; props: Props; heroes: HeroStyling; jose: JoseStyling; private done!: () => void; private blk = [0, 0]; private cur = 0; private used = 0; private queue: (() => void)[] = []; private missed = new Set<string>(); frame = 0; private waiting: Human[] = []; private limp = new Set<Human>();
  /** tests and demos: replaces world/physics as ground: (x, y, z) → height or null */ groundFn: ((x: number, y: number, z: number) => number | null) | null = null; stats = { people: 0, animals: 0, eval: 0, ms: 0, max: 0, joints: 0, bones: 0, limp: 0 }; private camV = [0, 0, 0]; /** measurements: full quality for everybody, no waiting for textures */ testing = false; noFeet = false;
  constructor(public ctx: Ctx) { this.ready = new Promise(r => this.done = r); this.cast = new Cast(ctx); this.zoo = new Zoo(ctx, this); this.props = new Props(ctx, this); this.heroes = new HeroStyling(ctx, this); this.jose = new JoseStyling(ctx, this); this.cast.onMesh = (name, g) => { this.heroes.registerMesh(name, g); this.jose.registerMesh(name, g); }; }
  async init() {
    const S = this.ctx.gfx.scene, raw = this.ctx.params.get('anim') === 'raw'; this.blk[0] = S.allocBones(BLOCK); this.blk[1] = S.allocBones(BLOCK); await Promise.all([loadSkeleton().then(initGrips), this.lib.load(raw ? { raw: 'anim/human.gbin', pr: 5 } : { core: 'anim/core.gbin', rest: 'anim/rest.gbin', raw: 'anim/human.gbin', pr: 5 }), this.cast.init()]); this.clips = this.lib.map as any; this.humans = this.cast.all; this.zoo.init(this.cast.man);
    await Promise.all([this.cast.warm(this.ctx.params.has('nocast') ? 2 : 8), Promise.race([this.lib.all, new Promise(r => setTimeout(r, 3500))])]); this.ctx.gfx.addFeature({ name: 'actors-lod', pre: () => this.guard() }); this.done();
  }
  // ---------------------------------------------------------------- spawning
  spawnHuman(o: Want & { pos: V3Like; yaw?: number; name?: string; faction?: any; collider?: boolean; look?: any }): Human {
    const seed = o.seed ?? hash32(Math.round(o.pos[0] * 100), Math.round(o.pos[2] * 100), this.all.size, this.frame); let av = this.cast.pick({ ...o, seed }); this.cast.need(av); const look = makeLook(this.cast, av, seed, { ...(o.palette ?? {}), ...(o.look ?? {}) });
    const h = new Human(this, this.ctx, { av, cls: this.classOf(av), pos: o.pos, yaw: o.yaw ?? 0, seed, scale: look.scale, age: AGE(av) }); h.look = look; if ((o.palette as any)?.persona ?? (o.look as any)?.persona) (h as any).persona = (o.palette as any)?.persona ?? (o.look as any)?.persona; h.name = o.name; if (o.faction) h.faction = o.faction; this.ctx.ents.add(h as any); h.role = o.role && !/^(child|infant|pupil|teen)$/i.test(o.role) ? o.role : av.role; av.users = (av.users ?? 0) + 1; av.last = this.ctx.time.now; this.cast.recent.push({ x: o.pos[0], z: o.pos[2], name: av.name, t: this.ctx.time.now }); if (this.cast.recent.length > 160) this.cast.recent.shift();
    this.all.add(h); this.people.add(h); h.nextIdle(true); this.waiting.push(h); if (av.state === 2 && this.textured(h)) this.show(h); return h;
  }
  /** proportions an avatar is built on */ classOf(av: any): SkelClass { return SK.classes[av?.skeletonClass] ?? SK.classes.m; }
  /** nobody appears with half-loaded textures */
  textured(h: { av: any }): boolean { const a = h.av; if (a.texOk || this.testing) return true; if (a.state !== 2) return false; const M = this.ctx.gfx.mats, X = this.ctx.gfx.tex; for (const m of a.h.mats) { const set = M.defs[m]?.set; if (!set) continue; const st = X.sets.get(set)?.state; if (st !== 'ready' && st !== 'failed') return false; } return a.texOk = true; }
  private show(h: Human) { const i = this.waiting.indexOf(h); if (i >= 0) this.waiting.splice(i, 1); if (h.inst >= 0) return; h.inst = this.ctx.gfx.scene.addInstance(h.av.h, { pos: h.pos, quat: [0, 0, 0, 1], scale: h.scale, dynamic: true, bone: this.blk[0] + 1, bonePrev: this.blk[0] + 5, light: [0, 0, 1, 1] }); this.ctx.gfx.scene.setFlag(h.inst, IF.HIDDEN, true); h.shown = false; h.fade = 0; h.lightT = 0; this.heroes.ensure(h); this.jose.ensure(h); }
  spawnAnimal(species: string, o: { pos: V3Like; yaw?: number; seed?: number; coat?: string; scale?: number; name?: string; model?: string }): Animal { return this.zoo.spawn(species, o); }
  remove(a: Actor) {
    if (!this.all.has(a)) return;
    detachRider(a);
    const h = a as any; if (h.atts) for (const t of [...h.atts]) t.remove(); if (h.rag) { h.rag.R.remove(); h.rag = null; this.limp.delete(h); } h.clear?.(); if (h.inst >= 0) this.ctx.gfx.scene.removeInstance(h.inst); h.inst = -1; if (h.twin) { this.ctx.gfx.scene.removeInstance(h.twin.inst); h.twin = null; } this.all.delete(a); if (this.people.delete(h)) { if (h.av) h.av.users--; } else this.zoo.drop(h); this.ctx.ents.remove(a); h.removed = true;
  }
  /** call when an actor was moved by hand outside the usual flow */ moved(h: any) { this.ctx.ents.moved(h); }
  later(f: () => void) { this.queue.push(f); }
  // ---------------------------------------------------------------- clips by name or meaning
  resolve(name: string, sex: 'm' | 'f'): Clip | null { const L = this.lib, k = name + '|' + sex; let c = this.rc.get(k); if (c !== undefined) return c; const other = sex === 'm' ? 'f' : 'm', tryN = (n: string) => L.get(`${sex}_${n}`) ?? L.get(`${sex}_${n}_01`) ?? L.get(n) ?? L.get(`${n}_${sex}`); c = null; const bare = name.replace(/^([mf]|\$)_/, ''); for (const n of [bare, ...(ALIAS[bare] ?? [])]) { c = tryN(n) ?? L.get(`${other}_${n}`) ?? L.get(`${other}_${n}_01`); if (c) break; } if (!c) for (const g of GROUPS) if (c = tryN(g + bare)) break; if (!c && /_\d+$/.test(bare)) { /* another take of the same thing */ const st = bare.replace(/_\d+$/, ''), t = L.list.filter(q => q.name.startsWith(`${sex}_${st}_`) || q.name.startsWith(`${sex}_gestic_${st}_`) || q.name.startsWith(st + '_')); if (t.length) c = t[hash32(+bare.match(/\d+$/)![0], 3) % t.length]; else if (st !== bare) c = this.resolve(st, sex); } if (c && /^[mf]_/.test(name) && L.get(name)) c = L.get(name); this.rc.set(k, c); return c; }
  private rc = new Map<string, Clip | null>();
  /** body models of the two main characters, once the manifest has them */ get leads() { return this.cast.leads; }
  has(name: string, sex: 'm' | 'f' = 'm') { return !!this.resolve(name, sex); } duration(name: string, sex: 'm' | 'f' = 'm') { return this.resolve(name, sex)?.dur ?? 0; } tagged(q: string, sex?: 'm' | 'f') { return this.lib.tagged(q, sex).map(c => c.name); }
  miss(n: string) { if (!this.missed.has(n)) { this.missed.add(n); console.warn('[actors] no clip for', n); } }
  onClipEvent(h: Human, p: Playing, name: string, data: any) { h.onClip?.(name, data, p.name); }
  // ---------------------------------------------------------------- frame
  fixedUpdate(dt: number) { if (this.limp.size) for (const h of this.limp) driveRag(h, dt); this.zoo.fixedUpdate(dt); }
  update(dt: number) { this.frame++; if (this.queue.length) { const q = this.queue; this.queue = []; for (const f of q) f(); } this.cast.step(this.ctx.time.now); for (let i = this.waiting.length - 1; i >= 0; i--) { const h = this.waiting[i]; if (h.removed) this.waiting.splice(i, 1); else if (h.av.state === 2 && this.textured(h)) this.show(h); } this.zoo.update(dt); }
  lateUpdate(dt: number) {
    const t0 = performance.now(), S = this.ctx.gfx.scene, view = this.ctx.view, st = this.stats; st.eval = st.joints = 0; this.cur ^= 1; this.used = 0; this.camV[0] = view.pos[0]; this.camV[1] = view.pos[1]; this.camV[2] = view.pos[2]; this.K = Math.tan(view.fov / 2) / .6 / (this.ctx.settings?.q.detail ?? 1); const light = this.ctx.settings?.q.tier === 'low'; this.slowest = light ? 1 / 24 : 1 / 40; this.lazyFrom = light ? 45 : 60;
    for (const h of this.people) { /* far away and out of sight: thinks when the next key pose is due, in between it only glides along */ if (h.lazy && h.kn === 2 && h.kt + dt < h.kd && !h.rag && !h.seat) { h.ua += dt; h.glide(); } else { const u = h.ua; h.ua = 0; h.update(dt + u); } this.draw(h, dt, S, view); } this.heroes.tick(); this.jose.tick(dt); this.zoo.lateUpdate(dt); S.touchBones(this.blk[this.cur], this.used); st.people = this.people.size; st.animals = this.zoo.all.size; st.bones = this.used; st.limp = this.limp.size; const ms = performance.now() - t0; st.ms += (ms - st.ms) * .08; st.max = Math.max(ms, st.max * .995);
  }
  /** LOD factor of the lens, as on the GPU */ K = 1;
  /** Longest frame in which people in the middle distance are still posed every second time only. In the two lighter modes also at 25 pictures a second: their poses are then up to 1/12 s apart, no more than those of the people behind them */ private slowest = 1 / 40;
  /** LOD distance from which somebody only thinks when the next key pose is due */ private lazyFrom = 60;
  /** joints the GPU may ask for at the LOD distance l (with margin) */
  private joints(l: number, h: Human) { const D = h.av.h.dist, N = h.av.joints!; for (let i = 0; i < 3; i++) if (l < D[i] * 1.09 + .7) return N[i]; return N[3]; }
  /** is a box around p (half width r, from lo to hi) in the picture? */
  inView(p: ArrayLike<number>, r: number, lo: number, hi: number) { if (!this.ctx.gfx.view) return true; B0[0] = p[0] - r; B0[1] = p[1] + lo; B0[2] = p[2] - r; B1[0] = p[0] + r; B1[1] = p[1] + hi; B1[2] = p[2] + r; return this.ctx.gfx.inView(0, B0 as any, B1 as any); }
  private draw(h: Human, dt: number, S: any, view: any) {
    if (h.inst < 0) return; const p = h.rag ? h.vis : h.pos, dx = p[0] - view.pos[0], dy = p[1] + 1 - view.pos[1], dz = p[2] - view.pos[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz), far = d * this.K / h.scale > 325; h.dist = d;
    const on = h.visible && (!far || this.testing); if (on !== h.shown) { h.shown = on; S.setFlag(h.inst, IF.HIDDEN, !on); h.prevO = -1; h.kn = 0; if (!on && h.atts) for (const a of h.atts) if (a.inst >= 0) S.setFlag(a.inst, IF.HIDDEN, true); } if (!on) return;
    const T = this.testing, inV = d < 3 || this.inView(p, 1.3, -.8, 2.4), seen = inV || d < 6, l = d * this.K / h.scale, n = T ? NJ : this.joints(l, h), keyed = !T && !h.rag && (l > 27 || !seen), pv = h.prevO >= 0 && h.prevF === this.frame - 1 ? h.prevO + HEAD : -1; h.inView = inV; h.lazy = false; let mix = false;
    if (keyed) { // reduced rate, interpolated between two predicted key poses
      h.kt += dt; const N = n * 12; if (!h.K || h.K.length < N * 2) { h.K = new Float32Array(N * 2); h.kn = 0; } const K = h.K, W = K.length >> 1; if (h.kj < n) h.kn = 0;
      if (h.kn !== 2 || h.kt >= h.kd) { const go = h.kn !== 2, lk = d * this.K; h.kd = (inV ? lk < 60 ? 1 / 16 : lk < 130 ? 1 / 12 : 1 / 9 : 1 / 7) * (.94 + .12 * h.rng.next()); h.kt = 0;
        // A sampled pose comes due on a display frame. Predict and blend
        // across that whole interval, leaving the evaluation budget alone.
        h.span = dt > 0 ? Math.ceil(h.kd / dt) * dt : h.kd;
        h.evaluate(h.span, n, false, -h.span); h.ki ^= 1; palette(K, h.ki * W, h.wp, h.wq, h.cls.ib, n, h.look.build); if (go) { /* goes on from what was on the screen; joints that were not needed there follow the nearest one that was */ const o = (h.ki ^ 1) * W; if (pv >= 0) { const B = S.bonesCpu as Float32Array, q = pv * 4, m = Math.min(n, h.prevN); for (let i = 0; i < m * 12; i++) K[o + i] = B[q + i]; for (let j = m; j < n; j++) { let a = j; while (a >= m) a = SK.par[a]; K.copyWithin(o + j * 12, o + a * 12, o + a * 12 + 12); } } else K.copyWithin(o, h.ki * W, h.ki * W + N); } h.kn = 2; h.kj = n; this.stats.eval++; this.stats.joints += n; }
      const o = this.slot(h, n, S); if (o >= 0) { const u = sat(h.kt / h.span), B = S.bonesCpu as Float32Array, a = (h.ki ^ 1) * W, b = h.ki * W, q = (o + HEAD) * 4; for (let i = 0; i < N; i++) { const x = K[a + i]; B[q + i] = x + (K[b + i] - x) * u; } }
      h.lazy = (l > this.lazyFrom || !seen) && !h.seat && !h.anchor && !h.fall && h.kind !== 'player' && h.pushT <= 0 && (!h.act || h.act.root === 'none');
    } else {
      /* middle distance: every second frame, the frame between shows the way between both */ const half = !T && !h.rag && l > 13 && dt < this.slowest && !h.twin && !h.noHead && h.kind !== 'player' && h.rode < this.frame - 2; h.kt = h.kn === 3 ? h.kt + dt : dt; const go = !half || h.kn !== 3 || h.kj < n || (this.frame + h.id & 1) === 0 || h.kt > this.slowest * 1.8; if (go) { mix = half && h.kn === 3 && pv >= 0 && h.prevN >= n; h.evaluate(h.kt, n, T || seen && d < 34, 0); h.kt = 0; h.kj = n; this.stats.eval++; this.stats.joints += n; } h.kn = half ? 3 : 0;
      const o = this.slot(h, n, S); if (o >= 0) { const B = S.bonesCpu as Float32Array, q = (o + HEAD) * 4; palette(B, q, h.wp, h.wq, h.cls.ib, n, h.look.build); if (mix) { const v = pv * 4, N = n * 12; for (let i = 0; i < N; i++) B[q + i] = (B[q + i] + B[v + i]) * .5; } if (h.noHead || h.twin) this.headless(h, n, o, S); } if (go || h.seat) h.root();
    }
    if (keyed) h.root(); RP[0] = h.rx; RP[1] = h.ry; RP[2] = h.rz; S.setTransform(h.inst, RP, h.rootQ, h.scale); if (mix && !h.seat) { const F = S.inst.f32 as Float32Array, o = h.inst * 32; for (let i = o; i < o + 12; i++) F[i] = (F[i] + F[i + 12]) * .5; } if (h.fade < 1) { h.fade = Math.min(1, h.fade + (this.frame < 5 || !inV ? 1 : dt * 3.2)); S.setFade(h.inst, h.fade); }
    if (h.twin) { S.setTransform(h.twin.inst, RP, h.rootQ, h.scale); S.setFade(h.twin.inst, 0); } this.light(h, dt, S, 1.1); if (h.atts?.length) this.placeAtts(h, S, d, mix || keyed);
  }
  /** first-person view: everything that hangs on the head shrinks into the neck; a second body that only the shadow maps see (fully faded out in the picture) keeps the shadow whole */
  private headless(h: Human, n: number, o: number, S: any) {
    if (!h.noHead) { if (h.twin) { S.removeInstance(h.twin.inst); h.twin = null; S.setFlag(h.inst, IF.NOSHADOW | IF.FIRST_PERSON | IF.FIRST_PERSON_ARMS, false); } return; } if (!h.twin) { const inst = S.addInstance(h.av.h, { pos: h.pos, quat: [0, 0, 0, 1], scale: h.scale, dynamic: true, bone: this.blk[0] + 1, bonePrev: this.blk[0] + 5, light: [0, 0, 1, 1] }); S.setFade(inst, 0); S.setFlag(h.inst, IF.NOSHADOW | IF.FIRST_PERSON, true); h.twin = { inst, look: h.look, prevO: -1, prevN: 0, prevF: -9 }; }
    // The weapon can come closer than the collar, especially on reload.
    // Apply the arm exception only to the local body, never its shadow.
    S.setFlag(h.inst, IF.FIRST_PERSON_ARMS, !!h.hold && h.hold.w > .01);
    const B = S.bonesCpu as Float32Array, t = this.slot(h.twin, n, S); if (t >= 0) B.copyWithin((t + HEAD) * 4, (o + HEAD) * 4, (o + HEAD + n * 3) * 4); const k = J.head * 3, x = h.wp[k], y = h.wp[k + 1], z = h.wp[k + 2]; for (let j: number = J.head; j < n; j++) { let a: number = j; while (a > J.head) a = SK.par[a]; if (a !== J.head) continue; const q = (o + HEAD) * 4 + j * 12; B.fill(0, q, q + 12); B[q + 3] = x; B[q + 7] = y; B[q + 11] = z; }
  }
  /** daylight and lamps of the room somebody stands in */
  light(h: any, dt: number, S: any, up: number) {
    // A door or fast travel can change the lead's illumination in a single
    // frame. Keep the slower sampling rate for the rest of the crowd.
    if (h !== this.ctx.player?.ent && (h.lightT -= dt) > 0) return;
    h.lightT = .28;
    const p = h.pos;
    LP[0] = p[0]; LP[1] = p[1] + up; LP[2] = p[2];
    const l = this.ctx.interiors?.light?.(LP);
    const day = l?.day ?? 0, lamp = l?.lamp ?? 0, sky = l ? l.sky ?? 0 : 1;
    if (day === h.lDay && lamp === h.lLamp && sky === h.lSky) return;
    h.lDay = day; h.lLamp = lamp; h.lSky = sky;
    S.setLight(h.inst, day, lamp, 1, sky);
    if (h.atts) for (const a of h.atts) if (a.inst >= 0) S.setLight(a.inst, day, lamp, 1, sky);
  }
  /** palette memory of this frame: [hair, upper, lower, shoes, skin][rows]. Packed tightly, everything is rewritten every frame. −1 = full */
  slot(h: { inst: number; look: { tint: Float32Array }; prevO: number; prevN: number; prevF: number }, n: number, S: any): number { const sz = HEAD + n * 3; if (this.used + sz > BLOCK) return -1; const o = this.blk[this.cur] + this.used; this.used += sz; (S.bonesCpu as Float32Array).set(h.look.tint, o * 4); const pv = h.prevO >= 0 && h.prevN >= n && h.prevF === this.frame - 1 ? h.prevO + HEAD : o + HEAD; S.setBones(h.inst, o + 1, pv); h.prevO = o; h.prevN = n; h.prevF = this.frame; return o; }
  /** the camera may have moved after the poses were made (cuts): nobody may be drawn with too few joints */
  private guard() { const v = this.ctx.gfx.view, c = this.camV; if (!v) return; const K = Math.tan(v.fov / 2) / .6 / (this.ctx.settings?.q.detail ?? 1); /* a longer lens (smaller K) shows more joints */ if (Math.hypot(v.pos[0] - c[0], v.pos[1] - c[1], v.pos[2] - c[2]) < .8 && K > this.K / 1.06) return; this.K = K; const S = this.ctx.gfx.scene; let fix = 0; for (const h of this.people) { if (h.inst < 0 || !h.shown) continue; const d = Math.hypot(h.pos[0] - v.pos[0], h.pos[1] + 1 - v.pos[1], h.pos[2] - v.pos[2]), n = this.joints(d * K / h.scale, h); if (n > h.prevN) { h.evaluate(0, n, false, 0); h.kn = 0; const o = this.slot(h, n, S); if (o >= 0) { palette(S.bonesCpu, (o + HEAD) * 4, h.wp, h.wq, h.cls.ib, n, h.look.build); S.setBones(h.inst, o + 1, o + HEAD); } fix++; } } if (fix) { S.touchBones(this.blk[this.cur], this.used); S.flush(); } }
  // ---------------------------------------------------------------- stages called by Human.evaluate
  upper(h: Human, dt: number, fine: boolean) { upper(h, dt, fine); } face(h: Human, dt: number) { face(h, dt); } touchUp?: (h: Human, dt: number) => void;
  /** ground below a point: out = height, normal.x/y, normal.z/y */
  ground(x: number, y: number, z: number, out: F32, h: { body?: number; pos: ArrayLike<number> }): boolean {
    out[1] = out[2] = 0; if (this.groundFn) { const g = this.groundFn(x, y, z); if (g === null) return false; const e = .06, gx = this.groundFn(x + e, y, z), gz = this.groundFn(x, y, z + e); out[0] = g; if (gx !== null && Math.abs(gx - g) < .06) out[1] = (g - gx) / e; if (gz !== null && Math.abs(gz - g) < .06) out[2] = (g - gz) / e; return true; }
    const P = this.ctx.physics; if (P?.J) { R0[0] = x; R0[1] = y + .5; R0[2] = z; const r = P.raycast(R0, DOWN, 1.25, LAYER.world | LAYER.dynamic | LAYER.vehicle, h.body); if (r) { if (r.normal[1] < .5) return false; out[0] = r.point[1]; out[1] = r.normal[0] / r.normal[1]; out[2] = r.normal[2] / r.normal[1]; return true; } }
    const W = this.ctx.world; if (W?.floorY) { const g = W.floorY(x, y + .45, z); if (isFinite(g)) { out[0] = g; return Math.abs(g - y) < 1; } } out[0] = h.pos[1]; return true;
  }
  /** how far a body can be pushed towards (x, z): not through a wall, not over an edge */
  room(h: Human, x: number, z: number, d: number): number { const P = this.ctx.physics; if (P?.J) { R0[0] = h.rx; R0[1] = h.ry + .9 * h.scale; R0[2] = h.rz; RD[0] = x; RD[2] = z; const r = P.raycast(R0, RD, d + .3, LAYER.world | LAYER.dynamic | LAYER.vehicle, h.body); if (r) d = Math.max(0, r.dist - .3); } for (; d > .05; d *= .6) if (this.ground(h.rx + x * (d + .1), h.ry, h.rz + z * (d + .1), V, h) && Math.abs(V[0] - h.ry) < .35) return d; return 0; }
  footstep(h: Human, side: number, f: Foot) { if (h.dist > 28) return; const w: any = this.ctx.world; let s = 0; if (w?.surface) { s = w.surface(f.bx, f.bz); s = GROUND_PS[s] ?? s; } h.onFoot?.(side, f, s); LP[0] = f.bx; LP[1] = f.g; LP[2] = f.bz; this.ctx.audio?.footstep(s, LP, h.spd, h.wet ?? 0); }
  // ---------------------------------------------------------------- bones, props
  /** world position (and orientation) of a joint, socket or named place (docs/runtime/actors.md) */
  bone(h: Human, name: string, out: number[], q?: number[]): number[] {
    if (!h.nEval) { h.evaluate(0, NCORE, false, 0); h.root(); } const s = spot(name, h.cls); let j = s.j; const direct = j < h.nEval; while (j >= h.nEval) j = SK.par[j]; const a = j * 3, b = j * 4, wp = h.wp, wq = h.wq; let x = wp[a], y = wp[a + 1], z = wp[a + 2]; if (s.off && direct) { qRot(V, 0, wq, b, s.off[0], s.off[1], s.off[2]); x += V[0]; y += V[1]; z += V[2]; }
    toWorld(h, x, y, z, out); if (q) { qMul(V, 4, h.rootQ, 0, wq, b); if (s.q) { qMul(V, 8, V, 4, s.q, 0); q[0] = V[8]; q[1] = V[9]; q[2] = V[10]; q[3] = V[11]; } else { q[0] = V[4]; q[1] = V[5]; q[2] = V[6]; q[3] = V[7]; } } return out;
  }
  attach(h: any, model: string | ModelHandle, bone: string, pos?: V3Like, quat?: Q4Like, scale = 1): Attachment {
    const S = this.ctx.gfx.scene; const a: Attachment = { inst: -1, onHead: h.rig ? false : HEADY.test(bone), bone, pos: [...(pos ?? N0)], quat: [...(quat ?? Q0)], scale, visible: true, handle: null, up: 0, fresh: true, remove: () => { const i = h.atts.indexOf(a); if (i >= 0) h.atts.splice(i, 1); if (a.inst >= 0) S.removeInstance(a.inst); a.inst = -1; }, set: (p, q) => { if (p) for (let i = 0; i < 3; i++) a.pos[i] = p[i]; if (q) for (let i = 0; i < 4; i++) a.quat[i] = q[i]; }, show: v => { a.visible = v; } };
    (h.atts ??= []).push(a); const place = (m: ModelHandle | null) => { if (!m || !h.atts.includes(a)) return; a.handle = m; a.inst = S.addInstance(m, { pos: h.pos, dynamic: true, light: [h.lDay ?? 0, h.lLamp ?? 0, 1, h.lSky ?? 1] }); S.setFlag(a.inst, IF.HIDDEN, true); a.fresh = true; }; if (typeof model !== 'string') place(model); else { const m = this.model(model); if (m instanceof Promise) m.then(place); else place(m); } return a;
  }
  /** prop models by id; replaceable */
  model(id: string): ModelHandle | null | Promise<ModelHandle | null> { return this.props.model(id); }
  propFor(h: Human, c: Clip, what: boolean | string, flip = false) { return this.props.hold(h, c, what, flip); }
  /** drawn = the picture lies between two poses of the body */
  placeAtts(h: any, S: any, d: number, drawn = false) {
    const P = AP, Q = AQ; for (const a of h.atts as Attachment[]) { if (a.inst < 0) continue; const size = a.handle!.radius * a.scale, on = a.visible && h.visible && d < 25 + size * 220; S.setFlag(a.inst, IF.HIDDEN, !on); if (!on) { a.fresh = true; continue; } if (drawn) this.drawn(h, a.bone, P, Q); else h.bonePos(a.bone, P, Q); V[0] = Q[0]; V[1] = Q[1]; V[2] = Q[2]; V[3] = Q[3]; V[8] = a.quat[0]; V[9] = a.quat[1]; V[10] = a.quat[2]; V[11] = a.quat[3]; qMul(V, 12, V, 0, V, 8);
      if (a.up > 0) { /* cups and umbrellas: towards the vertical */ qRot(V, 4, V, 12, 0, 1, 0); const x = V[4] * (1 - a.up), y = V[5] * (1 - a.up) + a.up, z = V[6] * (1 - a.up), l = Math.hypot(x, y, z) || 1; qFromTo(V, 8, V[4], V[5], V[6], x / l, y / l, z / l); qMul(V, 4, V, 8, V, 12); V[12] = V[4]; V[13] = V[5]; V[14] = V[6]; V[15] = V[7]; }
      qRot(V, 4, V, 0, a.pos[0], a.pos[1], a.pos[2]); P[0] += V[4]; P[1] += V[5]; P[2] += V[6]; S.setTransform(a.inst, P, V.subarray(12, 16), a.scale); const f = h.noHead && (a.onHead || a.hideFP) ? 0 : h.fade ?? 1; if (f < 1 || (a as any).f < 1) S.setFade(a.inst, (a as any).f = f); if (a.fresh) { a.fresh = false; const F = S.inst.f32, o = a.inst * 32; F.copyWithin(o + 12, o, o + 12); } }
  }
  /** like bone(), but of the body as it is in the picture right now: people who are posed at a reduced rate are drawn between two poses, what they carry has to go with them */
  private drawn(h: Human, name: string, out: number[], q: number[]) {
    const s = spot(name, h.cls), S = this.ctx.gfx.scene, B = S.bonesCpu as Float32Array, F = S.inst.f32 as Float32Array, o = h.inst * 32; let j = s.j; const direct = j < h.prevN; while (j >= h.prevN) j = SK.par[j]; const b = h.cls.wp, bq = h.cls.wq, k = j * 3, m = (h.prevO + HEAD) * 4 + j * 12; let x = b[k], y = b[k + 1], z = b[k + 2]; if (s.off && direct) { qRot(V, 0, bq, j * 4, s.off[0], s.off[1], s.off[2]); x += V[0]; y += V[1]; z += V[2]; }
    const X = B[m] * x + B[m + 1] * y + B[m + 2] * z + B[m + 3], Y = B[m + 4] * x + B[m + 5] * y + B[m + 6] * z + B[m + 7], Z = B[m + 8] * x + B[m + 9] * y + B[m + 10] * z + B[m + 11]; for (let i = 0; i < 3; i++) out[i] = F[o + i * 4] * X + F[o + i * 4 + 1] * Y + F[o + i * 4 + 2] * Z + F[o + i * 4 + 3];
    const l0 = 1 / Math.hypot(B[m], B[m + 4], B[m + 8]), l1 = 1 / Math.hypot(B[m + 1], B[m + 5], B[m + 9]), l2 = 1 / Math.hypot(B[m + 2], B[m + 6], B[m + 10]); qBasis(V, 0, B[m] * l0, B[m + 4] * l0, B[m + 8] * l0, B[m + 1] * l1, B[m + 5] * l1, B[m + 9] * l1, B[m + 2] * l2, B[m + 6] * l2, B[m + 10] * l2); qMul(V, 4, h.rootQ, 0, V, 0); qMul(V, 8, V, 4, bq, j * 4); if (s.q) { qMul(V, 4, V, 8, s.q, 0); for (let i = 0; i < 4; i++) q[i] = V[4 + i]; } else for (let i = 0; i < 4; i++) q[i] = V[8 + i];
  }
  // ---------------------------------------------------------------- damage, ragdoll
  damage(h: any, d: Damage) { const C: any = this.ctx.combat; if (C?.damage) { C.damage(h, d); return; } this.hurt(h, d); }
  /** simple rules used without a combat system */
  hurt(h: any, d: Damage) { if (!h.alive) return; let a = d.amount; if (h.armor > 0 && d.type === 'bullet') { const s = Math.min(h.armor, a * .6); h.armor -= s; a -= s; } h.hp -= a; h.flinch(d.bone, d.dir, clamp(a / 40, .2, 1)); this.ctx.events.emit('hurt', { victim: h, damage: d }); if (h.hp <= 0) { h.hp = 0; h.alive = false; h.setRagdoll(true, [d.dir[0] * d.impulse, d.dir[1] * d.impulse, d.dir[2] * d.impulse], d.bone); this.ctx.events.emit('killed', { victim: h, damage: d }); } }
  flinch(h: Human, bone: string | undefined, dir: V3Like, k: number) { const b = bone ? boneName(bone) : undefined; if (h.rag) { if (k > .05) h.rag.R.hit(b, [dir[0] * k * 14, dir[1] * k * 14, dir[2] * k * 14]); return; } flinch(h, b, dir, k); }
  /** limp body on: falls, or is pushed when it lies already. off: gets up when it can */
  ragdoll(h: Human, on: boolean, impulse?: V3Like, bone?: string, vel?: V3Like) {
    if (on) {
      if (h.seat) h.seat = null; const b = bone ? boneName(bone) : undefined, near = h.dist < 60 || h.kind === 'player'; if (h.rag || near && this.awake() < MAXRAG || !h.fall && h.kind === 'player') { if (startRag(h, impulse, b, vel)) { this.limp.add(h); h.fall = null; return; } } if (h.fall && !(h.fall.dead = h.fall.dead || !h.alive || h.hp <= 0)) return; fallClip(h, impulse ?? (vel ? [vel[0] * 70, 0, vel[2] * 70] : undefined)); return; }
    const st = h.gait.style; if (h.rag) { if (h.kind === 'player' && (!h.alive || st === 'swim' || st === 'dive') || st === 'swim' || st === 'dive') this.stand(h, .5); else h.rag.want = true; } else if (h.fall) h.fall.want = true; else if (!h.gettingUp) h.ragdoll = false;
  }
  private awake() { let n = 0; for (const h of this.limp) if (!h.rag!.R.asleep) n++; return n; }
  /** the simulation of this body is over (called by rag.ts) */ limpEnd(h: Human) { this.limp.delete(h); }
  private stand(h: Human, fade: number) { if (h.rag) { release(h, fade); this.limp.delete(h); } h.fall = null; h.ragdoll = false; }
  /** alive again, standing where pos is */
  revive(h: Human) { h.alive = true; if (!(h.hp > 0)) h.hp = 100; h.stun = 0; if (h.expression === 'dead' || h.expression === 'pain') h.expression = undefined; if (h.rag) this.stand(h, .4); else if (h.fall) { h.clear(); h.fall = null; h.ragdoll = false; h.gettingUp = false; h.anchor = null; h.blend(.4); } h.reset(); h.nextIdle(true); }
  rise(h: Human) { riseClip(h); }
  /** animals whose body is simulated */ limpAnimal(a: Animal, on: boolean) { this.zoo.limped(a, on); }
  /** nearest body on a ray, exact capsules of the drawn pose; all people and animals */
  hitTest(from: V3Like, dir: V3Like, max: number, o?: { ignore?: any; only?: any; radius?: number }): BodyHit | null { return hitTest(this.all, from, dir, max, o); }
  caps(h: Human) { return humanCaps(h.cls); }
}
const R0 = [0, 0, 0], RD = [0, 0, 0], DOWN = [0, -1, 0], AP = [0, 0, 0], AQ = [0, 0, 0, 1]; export type { Spot };
export default (ctx: Ctx): System => { const s = new Service(ctx); ctx.actors = s as any; return { name: 'actors', init: () => s.init(), fixedUpdate: dt => s.fixedUpdate(dt), update: dt => s.update(dt), lateUpdate: dt => s.lateUpdate(dt) }; };
