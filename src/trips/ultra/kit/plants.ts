// Street trees of the full game: real trunk, branches and leaf cards, instanced, four levels that dissolve into each other.
import * as T from 'three';
import { loadGBin, type GBin } from '../../../core/gbin';
import type { PropData } from '../../../mobile/world/props';
import type { Textures } from './textures';

export type Patch = (m: T.Material) => void;
interface Kind { far?: false; bark: string; variants: number[]; tint: [number[], number[]] }
// Variants of a kind are brought to the height of variant 0, the one the map was laid out with.
const KINDS: Record<string, Kind> = {
  palm_royal: { bark: 'palm', variants: [0, 1, 2], tint: [[.97, 1, .97], [1.1, 1.03, .86]] },
  palm_washingtonia: { bark: 'palmrough', variants: [0, 1, 2], tint: [[.97, 1, .97], [1.1, 1.03, .86]] },
  palm_phoenix: { bark: 'palmrough', variants: [0, 1, 2], tint: [[.97, 1, .97], [1.1, 1.03, .86]] },
  ficus: { bark: 'ficus', variants: [0, 1, 2, 3], tint: [[.96, 1, .96], [1.06, 1.03, .9]] },
  molle_costeno: { bark: 'molle', variants: [0, 1, 2, 3], tint: [[.95, 1, .95], [1.08, 1.02, .88]] },
  ponciana: { bark: 'smooth', variants: [0, 1, 2], tint: [[.98, 1, .98], [1.15, 1.05, .78]] },
  jacaranda: { bark: 'jacaranda', variants: [0, 1, 2, 3], tint: [[.98, 1, 1], [1.14, 1.05, .8]] },
  tipa: { bark: 'tipa', variants: [0, 1, 2, 3], tint: [[.98, 1, .95], [1.22, 1.08, .66]] },
};
export const plantKinds = Object.keys(KINDS);
/** For the planters of the landmarks; fetched only where there are any. */
export const bushKinds = ['shrub_a', 'bougainvillea', 'ivy_wall'];
Object.assign(KINDS, {
  shrub_a: { bark: 'shrub', far: false, variants: [0, 1, 2], tint: [[.9, 1, .88], [1.12, 1.05, .8]] },
  bougainvillea: { bark: 'shrub', variants: [0, 1, 2], tint: [[.96, 1, .96], [1.06, 1, .94]] },
  ivy_wall: { bark: 'shrub', far: false, variants: [0, 1, 2], tint: [[.9, 1, .86], [1.12, 1.06, .8]] },
} satisfies Record<string, Kind>);

/** Shared by colour and depth materials: the same wind and the same dissolve, or the occlusion shimmers. */
export const air = {
  time: { value: 0 },
  /** direction x, z, strength 0..1 */
  wind: { value: new T.Vector3(.83, .56, .34) },
  /** observer, set by the kit (a shadow pass has a camera of its own) */
  eye: { value: new T.Vector3() },
};
const VERTEX = /* glsl */`
  attribute vec4 sway;
  uniform vec3 wind, eye;
  uniform float time;
  uniform vec4 band;
  varying float vShade;
  varying vec2 vMix;
  vec3 windAt(vec3 at, vec4 w) {
    float ph = w.y*6.2831853, s = wind.z;
    float g = .5+.5*sin(time*.7+at.x*.035+at.z*.041);
    float swing = (sin(time*1.3+ph)*.6+sin(time*2.9+ph*2.)*.25+.55*g)*s;
    vec3 leaf = vec3(sin(time*9.+ph*5.+at.x*3.),sin(time*11.+ph*3.+at.z*3.),sin(time*8.+ph*7.))*w.z*.035*(.35+s);
    return vec3(wind.x,-.12,wind.y)*(w.x*w.x*swing*.55)+leaf;
  }
`;
const PLACE = /* glsl */`
  vec4 mvPosition = instanceMatrix*vec4(transformed,1.);
  mvPosition.xyz += windAt(mvPosition.xyz,sway);
  vShade = sway.w;
  // Arrives over band.xy and leaves over band.zw. The next level arrives over the same metres with the other half of the grain.
  float away = distance(instanceMatrix[3].xyz,eye);
  vMix = vec2(smoothstep(band.x,band.y,away),smoothstep(band.z,band.w,away));
  mvPosition = modelViewMatrix*mvPosition;
  gl_Position = projectionMatrix*mvPosition;
`;
const DISSOLVE = /* glsl */`
  float grain = fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
  if (grain>=vMix.x||grain<vMix.y) discard;
`;
// Crown normals point out of the crown, not out of the card: a leaf seen from behind keeps them.
const CROWN = T.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', '');
const THROUGH = /* glsl */`
  #include <lights_fragment_end>
  #if NUM_DIR_LIGHTS > 0
    // Sun through the leaf; directLight still holds the sun with its shadow.
    float behind = saturate(.18-dot(normal,directLight.direction)*.82);
    float glare = pow(saturate(-dot(geometryViewDir,directLight.direction)),5.);
    reflectedLight.directDiffuse += directLight.color*RECIPROCAL_PI*material.diffuseContribution*vec3(1.05,1.16,.48)*texelRoughness.b*(behind*.52+glare*.3);
    // a crown is thousands of small bent mirrors: as one flat card it would turn white against the sun
    reflectedLight.directSpecular *= .3;
  #endif
`;
const AMBIENT = /* glsl */`
  #include <aomap_fragment>
  float leafShade = vShade*texelRoughness.r;
  reflectedLight.indirectDiffuse *= leafShade;
  reflectedLight.indirectSpecular *= leafShade*leafShade;
`;

type Band = { value: T.Vector4 };
function bend(m: T.Material, band: Band, leaf: boolean, colour: boolean) {
  m.onBeforeCompile = s => {
    s.uniforms.time = air.time; s.uniforms.wind = air.wind; s.uniforms.eye = air.eye; s.uniforms.band = band;
    s.vertexShader = VERTEX + s.vertexShader.replace('#include <project_vertex>', PLACE);
    s.fragmentShader = 'varying float vShade; varying vec2 vMix;\n' + s.fragmentShader.replace('#include <map_fragment>', DISSOLVE + '#include <map_fragment>');
    if (!colour) return;
    if (leaf) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', CROWN).replace('#include <lights_fragment_end>', THROUGH);
    s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', AMBIENT);
  };
  m.customProgramCacheKey = () => `kit-plant-${leaf ? 'leaf' : 'bark'}-${colour ? 'c' : 'd'}`;
}

interface Level { geo: T.BufferGeometry[]; mat: T.Material[]; depth: T.Material[]; band: Band; mesh: T.InstancedMesh[]; matrix?: T.InstancedBufferAttribute; tint?: T.InstancedBufferAttribute; n: number }
interface Model { height: number; levels: Level[]; trees: Set<Tree> }
interface Tree { x: number; y: number; z: number; m: Float32Array; c: [number, number, number] }

function rnd(x: number, z: number, k: number) {
  const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453;
  return s - Math.floor(s);
}
/** part of a .gmdl: vertices baseVertex..+vertexCount, indices relative to them */
export function slice(g: GBin, p: any) {
  const a = g.arr, v0 = p.baseVertex, v1 = v0 + p.vertexCount, src = a.idx as Uint32Array;
  const o = new T.BufferGeometry();
  o.setAttribute('position', new T.BufferAttribute((a.pos as Float32Array).slice(v0 * 3, v1 * 3), 3));
  o.setAttribute('normal', new T.BufferAttribute((a.nrm as Int8Array).slice(v0 * 4, v1 * 4), 4, true));
  o.setAttribute('uv', new T.BufferAttribute((a.uv as Float32Array).slice(v0 * 2, v1 * 2), 2));
  o.setAttribute('sway', new T.BufferAttribute((a.col as Uint8Array).slice(v0 * 4, v1 * 4), 4, true));
  const I = p.vertexCount > 65535 ? Uint32Array : Uint16Array;
  o.setIndex(new T.BufferAttribute(I.from(src.subarray(p.firstIndex, p.firstIndex + p.indexCount)), 1));
  return o;
}

/** All trees of the loaded blocks in one set of instanced draws. */
export class Plants {
  readonly object = new T.Group();
  private kinds = new Map<string, Model[]>();
  private at = new T.Vector3(Infinity, 0, 0);
  private dirty = false;
  constructor(private tex: Textures, private patch: () => Patch | undefined) { this.object.name = 'Ultra trees'; }
  get count() { let n = 0; for (const k of this.kinds.values()) for (const m of k) n += m.trees.size; return n; }
  /** triangles in the current instance lists */
  get tris() { let n = 0; for (const k of this.kinds.values()) for (const m of k) for (const l of m.levels) for (const g of l.geo) n += g.index!.count / 3 * l.n; return Math.round(n); }

  async load(names = plantKinds) { await Promise.all(names.map(n => this.read(n))); }
  owns(name: string) { return this.kinds.has(name); }

  private async read(name: string) {
    const K = KINDS[name];
    const [g, leaf, far, bark] = await Promise.all([
      loadGBin(`models/veg/${name}.gmdl`, 6),
      this.tex.get(`tex/veg/${name}.gtex`, { normal: 512, orm: 512 }),
      K.far === false ? undefined : this.tex.get(`tex/veg/${name}_far.gtex`, { normal: 256, orm: 256 }),
      this.tex.get(`tex/veg/bark_${K.bark}.gtex`, { albedo: 1024, normal: 1024, orm: 256 }),
    ]);
    const models: Model[] = [];
    for (const v of K.variants) {
      const M = g.meta.models[v], levels: Level[] = [];
      let from = 0;
      M.lods.forEach((lod: any, i: number) => {
        const to = i === M.lods.length - 1 ? 1e6 : lod.maxDist;
        const band = { value: new T.Vector4(from ? from * .88 : -2, from ? from * 1.12 : -1, to * .88, to * 1.12) };
        const L: Level = { geo: [], mat: [], depth: [], mesh: [], band, n: 0 };
        for (const p of lod.prims) {
          const q = g.meta.materials[p.mat], isLeaf = q.veg === 'leaf', set = !isLeaf ? bark : q.name.endsWith('_far') && far || leaf;
          const m = new T.MeshStandardMaterial({
            name: q.name, map: set.albedo, normalMap: set.normal, roughnessMap: set.orm, metalness: 0, roughness: 1,
            color: new T.Color(q.baseColor[0], q.baseColor[1], q.baseColor[2]),
            side: isLeaf ? T.DoubleSide : T.FrontSide, alphaTest: isLeaf ? .5 : 0, alphaToCoverage: isLeaf,
          });
          // uv runs down the picture, the green channel up
          m.normalScale.set(1, -1); m.userData.leaf = isLeaf;
          bend(m, band, isLeaf, true);
          const d = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map: isLeaf ? set.albedo : null, alphaTest: isLeaf ? .5 : 0, side: isLeaf ? T.DoubleSide : T.FrontSide });
          bend(d, band, isLeaf, false);
          this.patch()?.(m);
          L.geo.push(slice(g, p)); L.mat.push(m); L.depth.push(d);
        }
        levels.push(L);
        from = lod.maxDist;
      });
      models.push({ height: M.bounds?.[1]?.[1] ?? M.meta?.height ?? 0, levels, trees: new Set() });
    }
    // the height of the crown in the file, not the sheet: it decides the scale between variants
    for (const m of models) { const p = m.levels[0].geo; let h = 0; for (const o of p) { o.computeBoundingBox(); h = Math.max(h, o.boundingBox!.max.y); } m.height = h; }
    this.kinds.set(name, models);
  }

  /** Trees of one block. The list keeps its order; types that are not trees are left to the street furniture. */
  plant(data: PropData, at: (x: number, z: number) => number) {
    const mine: [Model, Tree][] = [];
    for (const [key, x, z, yaw, scale] of data.p) {
      const name = data.types[key], models = this.kinds.get(name);
      if (!models) continue;
      const pick = models[Math.floor(rnd(x, z, 1) * models.length) % models.length];
      const s = scale * models[0].height / pick.height, si = Math.sin(yaw) * s, co = Math.cos(yaw) * s, y = at(x, z);
      const [a, b] = KINDS[name].tint, k = rnd(x, z, 2), l = .93 + rnd(x, z, 3) * .14;
      const tree: Tree = {
        x, y, z, m: new Float32Array([co, 0, -si, 0, 0, s, 0, 0, si, 0, co, 0, x, y, z, 1]),
        c: [0, 1, 2].map(i => (a[i] + (b[i] - a[i]) * k) * l) as Tree['c'],
      };
      pick.trees.add(tree); mine.push([pick, tree]);
    }
    this.dirty = true;
    return { count: mine.length, dispose: () => { for (const [m, t] of mine) m.trees.delete(t); mine.length = 0; this.dirty = true; } };
  }

  /** One plant with a place, a turn and a size of its own (`m` for the model as it is in the file). */
  put(name: string, m: T.Matrix4) {
    const models = this.kinds.get(name); if (!models) return;
    const [x, y, z] = m.elements.slice(12), pick = models[Math.floor(rnd(x + y, z, 1) * models.length) % models.length];
    const [a, b] = KINDS[name].tint, k = rnd(x + y, z, 2), l = .9 + rnd(x + y, z, 3) * .2;
    const tree: Tree = { x, y, z, m: new Float32Array(m.elements), c: [0, 1, 2].map(i => (a[i] + (b[i] - a[i]) * k) * l) as Tree['c'] };
    pick.trees.add(tree); this.dirty = true;
    return () => { pick.trees.delete(tree); this.dirty = true; };
  }

  update(eye: T.Vector3) {
    air.eye.value.copy(eye);
    if (!this.dirty && this.at.distanceToSquared(eye) < 4) return;
    this.at.copy(eye); this.dirty = false;
    for (const models of this.kinds.values()) for (const m of models) {
      for (const L of m.levels) L.n = 0;
      if (!m.trees.size) { for (const L of m.levels) for (const o of L.mesh) o.visible = false; continue; }
      const lists: Tree[][] = m.levels.map(() => []);
      for (const t of m.trees) {
        const d = Math.hypot(t.x - eye.x, t.y - eye.y, t.z - eye.z);
        // 2.5 m of slack: the lists are renewed every two metres
        m.levels.forEach((L, i) => { const b = L.band.value; if (d > b.x - 2.5 && d < b.w + 2.5) lists[i].push(t); });
      }
      m.levels.forEach((L, i) => this.fill(L, lists[i]));
    }
  }

  private fill(L: Level, list: Tree[]) {
    L.n = list.length;
    if (!list.length) { for (const o of L.mesh) o.visible = false; return; }
    if (!L.matrix || L.matrix.count < list.length) {
      const room = Math.ceil(list.length * 1.5) + 4;
      for (const o of L.mesh) { o.removeFromParent(); o.dispose(); }
      L.matrix = new T.InstancedBufferAttribute(new Float32Array(room * 16), 16).setUsage(T.DynamicDrawUsage) as T.InstancedBufferAttribute;
      L.tint = new T.InstancedBufferAttribute(new Float32Array(room * 3), 3).setUsage(T.DynamicDrawUsage) as T.InstancedBufferAttribute;
      L.mesh = L.geo.map((g, i) => {
        const o = new T.InstancedMesh(g, L.mat[i], 1);
        o.instanceMatrix = L.matrix!; o.instanceColor = L.tint!;
        o.customDepthMaterial = L.depth[i];
        o.castShadow = o.receiveShadow = true;
        // the list surrounds the observer; the bounds of one tree would cull it
        o.frustumCulled = false; o.matrixAutoUpdate = false;
        o.name = L.mat[i].name; o.userData.near = L.band.value.x;
        this.object.add(o);
        return o;
      });
    }
    const a = L.matrix.array as Float32Array, c = L.tint!.array as Float32Array;
    list.forEach((t, i) => { a.set(t.m, i * 16); c.set(t.c, i * 3); });
    L.matrix.needsUpdate = L.tint!.needsUpdate = true;
    for (const o of L.mesh) { o.count = list.length; o.visible = true; }
  }

  dispose() {
    this.object.removeFromParent();
    for (const models of this.kinds.values()) for (const m of models) for (const L of m.levels) {
      for (const o of L.mesh) o.dispose();
      for (const g of L.geo) g.dispose();
      for (const q of [...L.mat, ...L.depth]) q.dispose();
    }
    this.kinds.clear(); this.object.clear();
  }
}
