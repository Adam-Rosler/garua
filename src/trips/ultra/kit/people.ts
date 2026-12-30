// The full game's walkers on the light client's movement: both use the same 54 joints and the same bind pose, so every
// gesture of the trips drives the detailed body as it is. Drivers sit in the full game's own driving pose.
import * as T from 'three';
import { loadGBin, loadJSON } from '../../../core/gbin';
import type { MobileCar, MobilePerson } from '../../../mobile/models';
import type { Patch } from './plants';
import * as poses from './poses';
import type { Textures, TexSet } from './textures';

const JOINTS = 64, RANGE = [0, 8, 22, 60];
/** passers-by of the light client that also sit behind the wheel: no further textures */
const DRIVERS = ['m_adult_08', 'm_adult_06', 'f_adult_17', 'm_business_06', 'm_adult_03', 'f_adult_13', 'm_adult_12', 'f_business_01', 'm_sport_04', 'f_adult_02'];
type Pose = keyof typeof poses;
export interface Reach { id: string; /** left, right, from the seat */ hands: number[][] }
interface Rig { palm: number[]; t: Float32Array; r: Float32Array; bind: T.Matrix4[]; parent: number[]; /** finger joint relative to the skin of its hand, relaxed */ rest: (T.Matrix4 | undefined)[] }
interface Body { rig: string; levels: { geo: T.BufferGeometry; part: string }[][]; sets: Record<string, TexSet>; avg: Record<string, number[]>; palette: Record<string, string | null> }

const HEAD = /* glsl */`
  attribute vec4 joints, weights;
  uniform mat4 pose[${JOINTS}];
  mat4 kitSkin() { return pose[int(joints.x)]*weights.x+pose[int(joints.y)]*weights.y+pose[int(joints.z)]*weights.z+pose[int(joints.w)]*weights.w; }
`;
/** the scans are more orange than any measured skin, the palest turned white in the sun: same correction as the full game */
const TONE = /* glsl */`vec3 kitSkinTone(vec3 c){float l=dot(c,vec3(.2126,.7152,.0722)),pale=smoothstep(.22,.38,l);return mix(vec3(l),c,mix(.62,.86,pale))*vec3(.99,1.,1.06)*(1.-.2*pale);}\n`;
const unit = new T.Vector3(1, 1, 1);

export class People {
  private bodies = new Map<string, Body>();
  private pending = new Map<string, Promise<void>>();
  private rigs: Record<string, Rig> = {};
  private sheet: any;
  private base?: Promise<void>;
  private seated = new Map<string, Float32Array>();
  private live = new Set<{ base: MobilePerson; pose: Float32Array; root: T.Object3D; free: () => void }>();
  private gone = new Set<() => void>();
  constructor(private tex: Textures, private patch: () => Patch | undefined) { }

  private prepare() {
    return this.base ??= (async () => {
      const [sheet, S] = await Promise.all([loadJSON<any>('chars/manifest.json', 5), loadJSON<any>('chars/skeleton.json', 5)]);
      this.sheet = sheet;
      const names = S.joints.map((j: any) => j.name), parent = S.joints.map((j: any) => typeof j.parent === 'number' ? j.parent : names.indexOf(j.parent));
      for (const k of ['m', 'f']) {
        const c = S.classes[k], bind: T.Matrix4[] = [];
        for (let j = 0; j < JOINTS; j++) { const m = new T.Matrix4(), v = c.invBind; m.set(v[j * 12], v[j * 12 + 1], v[j * 12 + 2], v[j * 12 + 3], v[j * 12 + 4], v[j * 12 + 5], v[j * 12 + 6], v[j * 12 + 7], v[j * 12 + 8], v[j * 12 + 9], v[j * 12 + 10], v[j * 12 + 11], 0, 0, 0, 1); bind.push(m); }
        const rig: Rig = { t: new Float32Array(c.t), r: new Float32Array(c.r), bind, parent, rest: [], palm: ['l', 'r'].map(s => names.indexOf('middle1_' + s)) };
        // fingers hang a little bent when the clip does not move them
        for (let j = 26; j < 54; j++) {
          const hand = j < 40 ? 9 : 13, chain: number[] = [];
          for (let i = j; i !== hand; i = parent[i]) chain.unshift(i);
          const m = new T.Matrix4();
          for (const i of chain) {
            const q = new T.Quaternion(rig.r[i * 4], rig.r[i * 4 + 1], rig.r[i * 4 + 2], rig.r[i * 4 + 3]);
            if (!names[i].startsWith('thumb')) q.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), .16));
            m.multiply(new T.Matrix4().compose(new T.Vector3(rig.t[i * 3], rig.t[i * 3 + 1], rig.t[i * 3 + 2]), q, unit));
          }
          rig.rest[j] = m.multiply(bind[j]);
        }
        this.rigs[k] = rig;
      }
    })();
  }

  need(name: string) { let p = this.pending.get(name); if (!p) this.pending.set(name, p = this.read(name)); return p; }
  loadDrivers() { return Promise.all(DRIVERS.map(n => this.need(n))); }

  private async read(name: string) {
    await this.prepare();
    const a = this.sheet.avatars.find((x: any) => x.name === name);
    if (!a || a.age === 'child' || a.age === 'teen') throw Error('No adult body ' + name);
    const lead = !!a.lead;
    // hair, glasses and caps only where the person has them
    const files = a.files.textures as string[], parts = files.map(f => f.slice(f.lastIndexOf('_') + 1, -5));
    const [g, ...sets] = await Promise.all([loadGBin(a.files.model, 5), ...(files.map((f, i) =>
      this.tex.get(f, parts[i] !== 'body' && parts[i] !== 'head' ? { normal: 512, orm: 256 } : { albedo: lead ? 2048 : 1024, normal: lead ? 1024 : 512, orm: 512 }, false)))]);
    const M = g.meta.models[0], r = g.arr;
    const levels = M.lods.slice(0, 4).map((l: any) => l.prims.map((p: any) => {
      const v0 = p.baseVertex, v1 = v0 + p.vertexCount, o = new T.BufferGeometry();
      o.setAttribute('position', new T.BufferAttribute(r.pos.slice(v0 * 3, v1 * 3), 3));
      o.setAttribute('normal', new T.BufferAttribute(r.nrm.slice(v0 * 4, v1 * 4), 4, true));
      o.setAttribute('uv', new T.BufferAttribute(r.uv.slice(v0 * 2, v1 * 2), 2));
      o.setAttribute('joints', new T.BufferAttribute(r.jnt.slice(v0 * 4, v1 * 4), 4));
      o.setAttribute('weights', new T.BufferAttribute(r.wgt.slice(v0 * 4, v1 * 4), 4, true));
      o.setIndex(new T.BufferAttribute(Uint16Array.from(r.idx.subarray(p.firstIndex, p.firstIndex + p.indexCount)), 1));
      o.boundingSphere = new T.Sphere(new T.Vector3(0, .8, 0), 1.95);
      o.boundingBox = new T.Box3(new T.Vector3(-1, -.6, -1.2), new T.Vector3(1, 2.4, 1.2));
      return { geo: o, part: g.meta.materials[p.mat].name };
    }));
    this.bodies.set(name, {
      rig: M.meta?.class ?? a.skeletonClass, levels, sets: Object.fromEntries(parts.map((p, i) => [p, sets[i]])),
      avg: a.regionAvg, palette: a.regionPalette,
    });
  }

  private dye(b: Body, region: 'upper' | 'lower', seed: number) {
    const list = this.sheet.palettes[b.palette[region] ?? ''] as { color: string; weight: number }[] | undefined, avg = b.avg[region];
    if (!list || !avg) return { to: new T.Vector4(0, 0, 0, 0), avg: new T.Vector3(1, 1, 1) };
    let k = seed * list.reduce((s, x) => s + x.weight, 0), pick = list[0];
    for (const x of list) { pick = x; if ((k -= x.weight) <= 0) break; }
    return { to: new T.Vector4(...this.sheet.colors[pick.color], 1), avg: new T.Vector3(...avg) };
  }

  /** one body; `seed` < 0 keeps the clothes as painted */
  private build(name: string, pose: Float32Array, seed: number) {
    const b = this.bodies.get(name)!, free: (() => void)[] = [], mats: Record<string, [T.Material, T.Material]> = {};
    const u = this.dye(b, 'upper', seed < 0 ? 0 : seed), l = this.dye(b, 'lower', seed < 0 ? 0 : (seed * 7.31) % 1);
    if (seed < 0) u.to.w = l.to.w = 0;
    const get = (part: string) => mats[part] ??= (() => {
      const set = b.sets[part] ?? b.sets.body, hair = part === 'hair', cloth = part === 'body';
      const m = new T.MeshStandardMaterial({ name: `${name} ${part}`, map: set.albedo, normalMap: set.normal, roughnessMap: set.orm, metalnessMap: set.orm, roughness: 1, metalness: hair ? 0 : 1, side: hair ? T.DoubleSide : T.FrontSide, alphaTest: hair ? .4 : 0, alphaToCoverage: hair });
      m.normalScale.set(1, -1);
      const d = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map: hair ? set.albedo : null, alphaTest: hair ? .4 : 0, side: hair ? T.DoubleSide : T.FrontSide });
      const bones = (s: { uniforms: Record<string, T.IUniform>; vertexShader: string }) => {
        s.uniforms.pose = { value: pose };
        s.vertexShader = HEAD + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=(kitSkin()*vec4(position,1.)).xyz;');
      };
      d.onBeforeCompile = s => bones(s); d.customProgramCacheKey = () => 'kit-person-depth' + +hair;
      m.onBeforeCompile = s => {
        bones(s);
        s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal=mat3(kitSkin())*normal;');
        if (cloth) {
          Object.assign(s.uniforms, { upperTo: { value: u.to }, upperAvg: { value: u.avg }, lowerTo: { value: l.to }, lowerAvg: { value: l.avg } });
          s.fragmentShader = TONE + `uniform vec4 upperTo,lowerTo;uniform vec3 upperAvg,lowerAvg;
            vec3 kitDye(vec3 c,vec3 avg,vec3 to){const vec3 w=vec3(.2126,.7152,.0722);return to*mix(vec3(clamp(dot(c,w)/dot(avg,w),0.,3.)),c/avg,.25);}\n` + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
            {
              // the region of the garment is an exact number: read texels, never a mixture
              vec2 size=vec2(textureSize(roughnessMap,0));vec2 g=fwidth(vMapUv)*size;
              int lod=int(clamp(log2(max(max(g.x,g.y),1.)),0.,5.));
              ivec2 dim=textureSize(roughnessMap,lod);
              float region=texelFetch(roughnessMap,clamp(ivec2(vMapUv*vec2(dim)),ivec2(0),dim-1),lod).a*255.;
              if(region>30.&&region<94.&&upperTo.w>.5)diffuseColor.rgb=kitDye(diffuseColor.rgb,upperAvg,upperTo.rgb);
              else if(region>94.&&region<160.&&lowerTo.w>.5)diffuseColor.rgb=kitDye(diffuseColor.rgb,lowerAvg,lowerTo.rgb);
              if(region<30.)diffuseColor.rgb=kitSkinTone(diffuseColor.rgb);
              else diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.2126,.7152,.0722))),diffuseColor.rgb,.76)*.94+.012;
            }`);
        }
        if (part === 'head') s.fragmentShader = TONE + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n if(texture2D(roughnessMap,vMapUv).a<.8)diffuseColor.rgb=kitSkinTone(diffuseColor.rgb);').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          #if NUM_DIR_LIGHTS > 0
            // light that wanders under the skin past the edge of the shade
            float under=saturate((dot(normal,directLight.direction)+.35)/1.35)-saturate(dot(normal,directLight.direction));
            reflectedLight.directDiffuse+=directLight.color*RECIPROCAL_PI*material.diffuseContribution*vec3(1.,.36,.22)*max(0.,under)*.55;
          #endif`);
        s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectDiffuse*=texelRoughness.r;reflectedLight.indirectSpecular*=texelRoughness.r;');
      };
      m.customProgramCacheKey = () => 'kit-person-' + part;
      this.patch()?.(m);
      free.push(() => { m.dispose(); d.dispose(); });
      return [m, d];
    })();
    const lod = new T.LOD(); lod.name = 'Body';
    b.levels.forEach((L, i) => {
      const g = new T.Group();
      for (const { geo, part } of L) {
        const [m, d] = get(part), o = new T.Mesh(geo, m);
        o.castShadow = o.receiveShadow = true; o.customDepthMaterial = d; o.userData.moves = true;
        g.add(o);
      }
      lod.addLevel(g, RANGE[i], .06);
    });
    return { lod, free: () => { lod.removeFromParent(); for (const f of free) f(); } };
  }

  /** Gives a person of the light client the full body as soon as its files are there. Everything else about the person stays. */
  dress(p: MobilePerson, seed = Math.random()) {
    const name = p.root.name, motion = p.motion;
    if (!motion || (motion.kind !== 'm' && motion.kind !== 'f')) return p;
    let over = false;
    const end = p.dispose;
    void this.need(name).then(() => {
      if (over || !this.bodies.has(name)) return;
      const pose = new Float32Array(JOINTS * 16), body = this.build(name, pose, name === 'maca' || name === 'teo' ? -1 : seed), light = p.root.children.slice();
      for (const o of light) o.visible = false;
      p.root.add(body.lod);
      const one = { base: p, pose, root: p.root as T.Object3D, free: () => { body.free(); for (const o of light) o.visible = true; this.live.delete(one); } };
      this.copy(one); this.live.add(one);
    }, () => { /* no such body: the light one stays */ });
    p.dispose = () => { over = true; for (const o of this.live) if (o.base === p) o.free(); p.dispose = end; end(); };
    return p;
  }

  private copy(o: { base: MobilePerson; pose: Float32Array }) {
    const m = o.base.motion!, rig = this.rigs[m.kind as string], P = o.pose;
    m.evaluate();
    P.set(m.matrices);
    if (m.n < 54) this.fingers(P, rig);
    for (let j = 54; j < JOINTS; j++) P.copyWithin(j * 16, 5 * 16, 6 * 16);
  }
  private fingers(P: Float32Array, rig: Rig) {
    const w = new T.Matrix4(), inv = new T.Matrix4();
    for (const [hand, a, b] of [[9, 26, 40], [13, 40, 54]]) {
      inv.copy(rig.bind[hand]).invert(); w.fromArray(P, hand * 16).multiply(inv); // where the hand is
      for (let j = a; j < b; j++) new T.Matrix4().multiplyMatrices(w, rig.rest[j]!).toArray(P, j * 16);
    }
  }
  private sitting(kind: string, how: Pose, reach?: Reach) {
    const id = kind + how + (reach?.id ?? ''); let P = this.seated.get(id);
    if (P) return P;
    const rig = this.rigs[kind], src = poses[how], world: T.Matrix4[] = [], q = new T.Quaternion(), t = new T.Vector3();
    P = new Float32Array(JOINTS * 16);
    for (let j = 0; j < 54; j++) {
      q.fromArray(src, j * 4).normalize();
      if (j) t.fromArray(rig.t, j * 3); else t.set(0, 0, 0);
      const m = world[j] = new T.Matrix4().compose(t, q, unit);
      if (j) m.premultiply(world[rig.parent[j]]);
    }
    if (reach) [7, 11].forEach((arm, side) => this.hold(world, rig, arm, new T.Vector3(...reach.hands[side] as [number, number, number])));
    for (let j = 0; j < 54; j++) {
      const m = world[j];
      new T.Matrix4().multiplyMatrices(m, rig.bind[j]).toArray(P, j * 16);
    }
    for (let j = 54; j < JOINTS; j++) P.copyWithin(j * 16, 5 * 16, 6 * 16);
    this.seated.set(id, P);
    return P;
  }

  /** Bends one arm until the middle of the palm lies on `to`; the elbow stays on its side, the hand keeps its direction. */
  private hold(world: T.Matrix4[], rig: Rig, arm: number, to: T.Vector3) {
    const at = (j: number) => new T.Vector3().setFromMatrixPosition(world[j]);
    const S = at(arm), E = at(arm + 1), W = at(arm + 2), palm = at(rig.palm[arm === 7 ? 0 : 1]).sub(W).multiplyScalar(.8);
    const a = S.distanceTo(E), b = E.distanceTo(W), goal = to.clone().sub(palm), way = goal.clone().sub(S);
    const d = Math.min(way.length(), (a + b) * .995); way.normalize(); goal.copy(S).addScaledVector(way, d);
    const pole = E.clone().sub(S); pole.addScaledVector(way, -pole.dot(way)).normalize();
    const along = (a * a - b * b + d * d) / (2 * d), out = Math.sqrt(Math.max(0, a * a - along * along));
    const elbow = S.clone().addScaledVector(way, along).addScaledVector(pole, out);
    const swing = (j: number, from: T.Vector3, was: T.Vector3, now: T.Vector3) => {
      const q = new T.Quaternion().setFromUnitVectors(was.clone().normalize(), now.clone().normalize());
      world[j].premultiply(new T.Matrix4().makeTranslation(-from.x, -from.y, -from.z)).premultiply(new T.Matrix4().makeRotationFromQuaternion(q));
    };
    swing(arm, S, E.clone().sub(S), elbow.clone().sub(S)); world[arm].premultiply(new T.Matrix4().makeTranslation(S.x, S.y, S.z));
    swing(arm + 1, E, W.clone().sub(E), goal.clone().sub(elbow)); world[arm + 1].premultiply(new T.Matrix4().makeTranslation(elbow.x, elbow.y, elbow.z));
    const move = new T.Matrix4().makeTranslation(goal.x - W.x, goal.y - W.y, goal.z - W.z), under = (j: number): boolean => j === arm + 2 || (j > 0 && under(rig.parent[j]));
    for (let j = 1; j < 54; j++) if (under(j)) world[j].premultiply(move);
  }

  /** Somebody at the wheel. Appears when the vehicle first moves (parked cars stay empty), inside the group 'occupant'. */
  drive(car: MobileCar & { driver: number[] }, seed: number, moto: boolean, reach?: Reach) {
    const seat = car.root.getObjectByName('occupant') as T.Group | undefined;
    if (!seat) return;
    const name = moto ? DRIVERS[[0, 1, 4, 6][Math.floor(seed * 4) % 4]] : DRIVERS[Math.floor(seed * DRIVERS.length) % DRIVERS.length];
    let over = false, body: ReturnType<People['build']> | undefined, asked = moto;
    const place = () => {
      if (over || body || !asked || !this.bodies.has(name)) return;
      body = this.seat(name, moto, reach, (seed * 13.7) % 1);
      seat.add(body.lod);
    };
    void this.need(name).then(place, () => { });
    const update = car.update, end = car.dispose;
    car.update = (dt, speed, steer, brake, lights) => { update(dt, speed, steer, brake, lights); if (!asked && Math.abs(speed) > .4) { asked = true; place(); } if (this.rider?.car !== car && Math.abs(speed) > 2.5) seat.visible = true; };
    const free = () => { over = true; body?.free(); body = undefined; this.gone.delete(free); };
    this.gone.add(free);
    car.dispose = () => { free(); end(); };
  }

  private rider?: { car: MobileCar; name: string; over: boolean; free?: () => void };
  /** The player at the wheel of `car` in place of its driver; nothing = got out. Cheap to call every frame. */
  board(car?: MobileCar & { driver: number[] }, name = 'maca', reach?: Reach) {
    if (this.rider?.car === car && (!car || this.rider?.name === name)) return;
    if (this.rider) { this.rider.over = true; this.rider.free?.(); this.rider = undefined; }
    const seat = car?.root.getObjectByName('occupant') as T.Group | undefined;
    if (!car || !seat) return;
    const me: NonNullable<People['rider']> = this.rider = { car, name, over: false }, moto = car.root.name === 'trimoto';
    void this.need(name).then(() => {
      if (me.over || !this.bodies.has(name)) return;
      const body = this.seat(name, moto, reach, -1), place = new T.Group(); place.name = 'player';
      place.position.copy(seat.position); place.add(body.lod); car.root.add(place); seat.visible = false;
      me.free = () => { body.free(); place.removeFromParent(); }; // the car stays empty until traffic drives it again
    }, () => { });
  }
  private seat(name: string, moto: boolean, reach: Reach | undefined, seed: number) {
    const s = .96, hands = reach && { id: reach.id, hands: reach.hands.map(h => [h[0] / s, (h[1] + .02) / s, h[2] / s]) };
    const body = this.build(name, this.sitting(this.bodies.get(name)!.rig, moto ? 'moto' : 'car', hands), seed);
    body.lod.scale.setScalar(s); body.lod.position.y = -.02;
    return body;
  }

  /** after everybody has been moved, before the first pass */
  update(eye: T.Vector3) {
    for (const o of this.live) {
      if (!o.root.visible) continue;
      const p = o.root.position;
      if ((p.x - eye.x) ** 2 + (p.z - eye.z) ** 2 < 120 ** 2) this.copy(o);
    }
  }
  dispose() {
    this.board();
    for (const o of [...this.live]) o.free();
    for (const f of [...this.gone]) f();
    for (const b of this.bodies.values()) for (const L of b.levels) for (const x of L) x.geo.dispose();
    this.bodies.clear();
  }
}
