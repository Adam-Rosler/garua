// The full game's vehicles: every part of a level merged into four draws (body, tyres, glass, plate).
import { PhysicalMaterial } from '../extra';
import * as T from 'three';
import { loadGBin, loadJSON, type GBin } from '../../../core/gbin';
import { CHARS, plateAtlas, plateOf } from '../../../vehicles/plates';
import type { MobileCar } from '../../../mobile/models';
import type { Textures, TexSet } from './textures';
import type { Patch } from './plants';

/** Vehicle numbers of the light client. `first` = its colour for number 0. */
const FLEET: { id: string; first: number }[] = [
  { id: 'taxi_puquio', first: 1 }, { id: 'city_wawa', first: 9 }, { id: 'suv_apu', first: 2 }, { id: 'sports_relampago', first: 0 },
  { id: 'pickup_runa', first: 0 }, { id: 'sedan_puquio', first: 5 }, { id: 'old_sedan', first: 0 }, { id: 'van_rutero', first: 2 }, { id: 'police_puquio', first: 0 },
];
export const MOTOTAXI = 'trimoto', MICRO = 'minibus';
const HEAVY = new Set([MOTOTAXI, MICRO, 'van_rutero']);
/** where the next level starts, metres */
const RANGE: Record<string, number[]> = { trimoto: [0, 13, 36, 100] };
const RANGE_CAR = [0, 17, 46, 120], RANGE_HEAVY = [0, 16, 42, 115];

// Lamp groups; the number is stored per vertex.
const LAMP = { none: 0, head: 1, day: 2, tail: 3, brake: 4, left: 5, right: 6, reverse: 7, sign: 8, fog: 9, cabin: 10, red: 11, blue: 12 } as const;
const LAMPS = 13, PARTS = 8;
function lampOf(name: string, x: number): number {
  if (!name.startsWith('em_')) return 0;
  if (/head|high/.test(name)) return LAMP.head;
  if (/drl/.test(name)) return LAMP.day;
  if (/tail/.test(name)) return LAMP.tail;
  if (/brake/.test(name)) return LAMP.brake;
  if (/ind/.test(name)) return x >= 0 ? LAMP.left : LAMP.right;
  if (/rev/.test(name)) return LAMP.reverse;
  if (/taxi|sign/.test(name)) return LAMP.sign;
  if (/fog/.test(name)) return LAMP.fog;
  if (/lamp/.test(name)) return LAMP.cabin;
  if (/red/.test(name)) return LAMP.red;
  if (/blue/.test(name)) return LAMP.blue;
  return 0;
}

const MOVE_PARS = /* glsl */`
  attribute vec4 wear;
  attribute vec4 kind;
  uniform vec3 axle[${PARTS}], hinge[${PARTS}];
  uniform vec2 turn[${PARTS}];
  uniform vec3 lean;
  uniform float gone;
  mat3 aboutX(float a){float s=sin(a),c=cos(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}
  mat3 aboutY(float a){float s=sin(a),c=cos(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}
  mat3 aboutZ(float a){float s=sin(a),c=cos(a);return mat3(c,s,0.,-s,c,0.,0.,0.,1.);}
`;
// part 0 = body (leans on its springs), 1.. = wheels, the last = fork of the mototaxi
const MOVE_NORMAL = /* glsl */`
  int part = int(kind.w*255.+.5);
  if (part>0) objectNormal = aboutY(turn[part].y)*(aboutX(turn[part].x)*objectNormal);
  else objectNormal = aboutZ(lean.x)*(aboutX(lean.y)*objectNormal);
`;
const MOVE_POINT = /* glsl */`
  #include <begin_vertex>
  int seg = int(kind.w*255.+.5);
  if (seg>0) {
    transformed = aboutX(turn[seg].x)*(transformed-axle[seg])+axle[seg];
    transformed = aboutY(turn[seg].y)*(transformed-hinge[seg])+hinge[seg];
    if (abs(float(seg)-gone)<.5) transformed = vec3(0.,-50.,0.);
  } else transformed = aboutZ(lean.x)*(aboutX(lean.y)*(transformed-vec3(0.,lean.z,0.)))+vec3(0.,lean.z,0.);
`;

interface Rig {
  axle: { value: T.Vector3[] }; hinge: { value: T.Vector3[] }; turn: { value: T.Vector2[] };
  lean: { value: T.Vector3 }; gone: { value: number };
  paint: { value: T.Color }; dirt: { value: number }; glow: { value: T.Vector3[] };
}
interface Piece { solid?: T.BufferGeometry; tyre?: T.BufferGeometry; glass?: T.BufferGeometry; plate?: T.BufferGeometry; rust?: T.BufferGeometry }
interface Paint { rgb: number[]; metallic?: number }
interface Model {
  id: string; levels: Piece[]; range: number[]; paints: Paint[]; skins: TexSet[]; tyre: TexSet; rust?: TexSet; heavy: boolean;
  length: number; width: number; height: number; limit: number; shift: number;
  axles: T.Vector3[]; hinges: T.Vector3[]; radius: number[]; steers: boolean[]; first: number;
  /** wheel places of the light client: front pair first */ wheels: number[][]; order: number[]; seat: number[]; /** left and right hand on wheel or bar, seen from the seat */ hands?: number[][];
}

class Builder {
  pos: number[] = []; nrm: number[] = []; uv: number[] = []; tone: number[] = []; kind: number[] = []; wear: number[] = []; idx: number[] = [];
  finish(): T.BufferGeometry | undefined {
    if (!this.idx.length) return;
    const g = new T.BufferGeometry(), n = this.pos.length / 3;
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new T.BufferAttribute(new Int16Array(this.nrm), 4, true));
    g.setAttribute('uv', new T.BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute('tone', new T.BufferAttribute(new Uint8Array(this.tone), 4, true));
    g.setAttribute('kind', new T.BufferAttribute(new Uint8Array(this.kind), 4, true));
    g.setAttribute('wear', new T.BufferAttribute(new Uint8Array(this.wear), 4, true));
    g.setIndex(new T.BufferAttribute(n > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx), 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}
const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));

/** Colours are the vehicle's own (solid colour x mean of its detail texture); lettering and skins stay textures. */
function assemble(g: GBin, lod: any, nodes: any[], offsets: number[][], partOf: number[], mean: Map<string, TexSet>, heavy: boolean, shift: number): Piece {
  const a = g.arr, solid = new Builder(), tyre = new Builder(), glass = new Builder(), plate = new Builder(), rust = new Builder();
  const fine = a.nrm16 as Int16Array | undefined;
  for (const p of lod.prims) {
    const m = g.meta.materials[p.mat], name = m.name as string, [ox, oy, oz] = offsets[p.node];
    const out = name === 'rust' ? rust : m.alphaMode === 'blend' ? glass : name === 'tyre' ? tyre : name === 'plate' ? plate : solid;
    const base = out.pos.length / 3, v0 = p.baseVertex;
    const skin = name === 'paint' && m.set ? 1 : 0, painted = name === 'paint' && !skin ? 1 : 0;
    const set = m.set && !skin ? mean.get(m.set) : undefined;
    const c = [0, 1, 2].map(i => m.baseColor[i] * (set && out === solid ? set.tint.toArray()[i] : 1));
    const rough = m.roughness * (set && out === solid ? set.rough : 1);
    const lens = name.startsWith('lens') || name === 'glass_vinyl';
    // three.js would light a pane like white paint: keep the tint of the lenses, let the panes only darken and reflect
    const tint = out === glass && !lens ? c.map(v => v * .05) : c;
    const t4 = [...tint.map(v => byte(Math.sqrt(Math.min(1, v)))), byte(rough)];
    const metal = out === glass ? m.baseColor[3] : painted ? .5 : m.metalness, coat = m.clearcoat ?? 0;
    const cx = ox + (nodes[p.node].name.match(/_(f|r|s)?l$/) ? 1 : nodes[p.node].name.match(/_(f|r|s)?r$/) ? -1 : 0);
    for (let v = v0; v < v0 + p.vertexCount; v++) {
      const x = a.pos[v * 3] + ox;
      out.pos.push(x, a.pos[v * 3 + 1] + oy, a.pos[v * 3 + 2] + oz + shift);
      if (fine) out.nrm.push(fine[v * 4], fine[v * 4 + 1], fine[v * 4 + 2], 0);
      else out.nrm.push(a.nrm[v * 4] * 258, a.nrm[v * 4 + 1] * 258, a.nrm[v * 4 + 2] * 258, 0);
      out.uv.push(a.uv[v * 2], a.uv[v * 2 + 1]);
      out.tone.push(t4[0], t4[1], t4[2], t4[3]);
      out.kind.push(byte(metal), byte(coat), lampOf(name, Math.abs(cx) > .5 ? cx : x), partOf[p.node]);
      const ao = a.col[v * 4] / 255;
      out.wear.push(byte(heavy ? ao : ao * ao), a.col[v * 4 + 3], skin * 255, painted * 255);
    }
    for (let i = p.firstIndex; i < p.firstIndex + p.indexCount; i++) out.idx.push(a.idx[i] + base);
  }
  return { solid: solid.finish(), tyre: tyre.finish(), glass: glass.finish(), plate: plate.finish(), rust: rust.finish() };
}

export class Cars {
  private models = new Map<string, Model>();
  private pending = new Map<string, Promise<void>>();
  private plates: T.MeshStandardMaterial[] = [];
  /** the trip borders on Comas */
  private comas = false;
  private plateDepth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
  private live = new Set<MobileCar>();
  constructor(private tex: Textures, private patch: () => Patch | undefined) { }

  /** all vehicles of the trips; `moto` and `micro` only where they drive */
  load(moto: boolean, comas = false) { this.comas = comas; return Promise.all([...FLEET.map(f => f.id), ...(moto ? [MOTOTAXI] : []), MICRO].map(id => this.need(id))); }
  need(id: string) { let p = this.pending.get(id); if (!p) this.pending.set(id, p = this.read(id)); return p; }
  ready(variant: number) { return this.models.has(this.idOf(variant)); }

  idOf(variant: number) {
    const id = Math.abs(Math.trunc(variant));
    if (id % 16 === 9) return MOTOTAXI;
    // every third minibus slot is the bigger micro
    if (id % 8 === 7 && id !== 8) return (id >>> 3) % 3 === 2 ? MICRO : 'van_rutero';
    return FLEET[id === 8 ? 8 : id % 8].id;
  }

  private async read(id: string) {
    const heavy = HEAVY.has(id), base = `models/vehicles/${id}`;
    const [g, sheet] = await Promise.all([loadGBin(base + '.gmdl', 6), loadJSON<any>(base + '.json', 6)]);
    const M = g.meta.models[0], nodes = M.nodes as any[], sets = new Set<string>();
    let tyrePath = '', rustPath = '';
    for (const m of g.meta.materials) if (m.set) { if (m.name === 'tyre') tyrePath = m.set; else if (m.name === 'rust') rustPath = m.set; else if (m.name !== 'plate' && m.name !== 'paint') sets.add(m.set); }
    const mean = new Map<string, TexSet>();
    const skinPaths: string[] = id === MOTOTAXI ? sheet.liveries.filter((l: any) => l.name === 'vuela_bajito' || (this.comas && l.name === 'rey_baches')).map((l: any) => l.set) : [];
    // The awnings of the other mototaxis name places: Comas and Collique (right next door to them only), San Juan de Miraflores (nowhere here).
    // Combi and micro: their liveries name lines and streets of Miraflores, wrong in every trip. Plain paint until there is a neutral one.
    const [tyre, skins] = await Promise.all([
      this.tex.get(tyrePath, { albedo: 1024, normal: 1024, orm: 256 }),
      Promise.all(skinPaths.map(p => this.tex.get(p, { normal: 0, orm: 512 }, false))),
      // only the mean colour of the small detail sets is used
      ...[...sets].map(async s => { mean.set(s, await this.tex.get(s, { albedo: 0, normal: 0, orm: 0 })); }),
    ]);
    const rust = rustPath ? await this.tex.get(rustPath, { normal: 512, orm: 256 }) : undefined;
    const offsets: number[][] = [];
    nodes.forEach((n, i) => { const o = n.parent >= 0 ? offsets[n.parent] : [0, 0, 0]; offsets[i] = [o[0] + n.t[0], o[1] + n.t[1], o[2] + n.t[2]]; });
    const b = sheet.bounds, shift = id === MOTOTAXI ? 0 : -(b.min[2] + b.max[2]) / 2;
    const axles = [new T.Vector3()], hinges = [new T.Vector3()], radius = [1], steers = [false], partOf = nodes.map(() => 0), order: number[] = [];
    const forkNode = nodes.findIndex(n => n.name === 'fork');
    const fork = forkNode >= 0 ? new T.Vector3(offsets[forkNode][0], offsets[forkNode][1], offsets[forkNode][2] + shift) : undefined;
    const under = (i: number, root: number): boolean => i === root || (nodes[i].parent >= 0 && under(nodes[i].parent, root));
    for (const w of sheet.wheels) {
      const node = nodes.findIndex(n => n.name === w.node), k = axles.length, at = new T.Vector3(w.pos[0], w.pos[1], w.pos[2] + shift);
      const o = offsets[node];
      axles.push(new T.Vector3(o[0], o[1], o[2] + shift)); hinges.push(fork && w.steer ? fork : at); radius.push(w.r); steers.push(!!w.steer);
      nodes.forEach((_, i) => { if (under(i, node)) partOf[i] = k; });
      order.push(k);
    }
    if (fork) { const k = axles.length; axles.push(fork); hinges.push(fork); radius.push(1e9); steers.push(true); nodes.forEach((_, i) => { if (!partOf[i] && under(i, forkNode)) partOf[i] = k; }); }
    while (axles.length < PARTS) { axles.push(new T.Vector3()); hinges.push(new T.Vector3()); }
    const levels = M.lods.slice(0, 4).map((l: any) => assemble(g, l, nodes, offsets, partOf, mean, heavy, shift));
    const main = order.filter(k => !/_2$/.test(sheet.wheels[k - 1].node)).sort((p, q) => axles[q].z - axles[p].z || axles[q].x - axles[p].x);
    this.models.set(id, {
      id, levels, heavy, skins, tyre, rust, shift, paints: sheet.paints, range: RANGE[id] ?? (heavy ? RANGE_HEAVY : RANGE_CAR),
      length: id === MOTOTAXI ? 2.78 : sheet.dims[2], width: id === MOTOTAXI ? 1.44 : sheet.dims[0], height: sheet.dims[1], limit: (sheet.steerMax ?? 38) * Math.PI / 180,
      axles, hinges, radius, steers, first: FLEET.find(f => f.id === id)?.first ?? 0,
      wheels: main.map(k => [axles[k].x, radius[k], axles[k].z]), order: main,
      seat: [sheet.seats[0].pos[0], sheet.seats[0].pos[1], sheet.seats[0].pos[2] + shift], hands: this.hands(g, M.lods[0], nodes, offsets, sheet),
    });
  }

  /** The rim is measured on the model itself: its widest points and its highest one. */
  private hands(g: GBin, lod: any, nodes: any[], offsets: number[][], sheet: any): number[][] | undefined {
    const seat = sheet.seats[0].pos as number[], from = (p: number[]) => p.map((v, i) => v - seat[i]);
    const bar = sheet.rider?.grips as number[][] | undefined;
    if (bar) return [...bar].sort((a, b) => b[0] - a[0]).map(from);
    const rim: number[][] = [];
    for (const p of lod.prims) if (/^steering_wheel/.test(nodes[p.node].name)) {
      const o = offsets[p.node];
      for (let v = p.baseVertex; v < p.baseVertex + p.vertexCount; v++) rim.push([0, 1, 2].map(i => g.arr.pos[v * 3 + i] + o[i]));
    }
    if (!rim.length) return;
    const left = rim.reduce((a, b) => b[0] > a[0] ? b : a), right = rim.reduce((a, b) => b[0] < a[0] ? b : a), top = rim.reduce((a, b) => b[1] > a[1] ? b : a);
    const c = left.map((v, i) => (v + right[i]) / 2), r = (left[0] - right[0]) / 2 - .015, tilt = Math.atan2(top[2] - c[2], top[1] - c[1]);
    const up = Math.cos(1.4) * r;
    return [1, -1].map(k => from([c[0] + k * Math.sin(1.4) * r, c[1] + up * Math.cos(tilt), c[2] + up * Math.sin(tilt)]));
  }

  /** for the driver, by the variant of the car */
  reach(variant: number) { const m = this.models.get(this.idOf(variant)); return m?.hands && { id: m.id, hands: m.hands }; }

  private rigged(m: T.Material, rig: Rig, how: 'solid' | 'tyre' | 'glass' | 'rust' | 'depth', skin: boolean) {
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, rig);
      s.vertexShader = MOVE_PARS + s.vertexShader.replace('#include <begin_vertex>', MOVE_POINT);
      if (how === 'depth') return;
      s.vertexShader = 'attribute vec4 tone; varying vec4 vTone,vKind,vWear; varying float vLamp;\n' + s.vertexShader
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + MOVE_NORMAL)
        .replace('#include <project_vertex>', `#include <project_vertex>
          vTone = tone; vKind = kind; vWear = wear; vLamp = kind.z*255.;`);
      let f = `varying vec4 vTone,vKind,vWear; varying float vLamp;
        uniform vec3 paint, glow[${LAMPS}]; uniform float dirt;
        ` + s.fragmentShader;
      if (how === 'rust') { /* texture and its own coverage */ } else if (how === 'tyre') {
        f = f.replace('#include <color_fragment>', `
          float film = (1.-vWear.y)*dirt;
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.23,.19,.14),film*.55);`);
      } else {
        // `skin` = lettering, dust and rust painted over the lacquer (coverage in its alpha)
        f = f.replace('#include <map_fragment>', '').replace('#include <color_fragment>', `
          vec3 own = vTone.rgb*vTone.rgb;
          float coat = vKind.y, rough = vTone.a, metal = vKind.x, film = (1.-vWear.y)*dirt;
          own = mix(own,paint,max(vWear.w,vWear.z));
          ${skin ? `if (vWear.z>.5) {
            vec4 mark = texture2D(map,vMapUv), worn = texture2D(roughnessMap,vMapUv);
            own = mix(paint,mark.rgb,mark.a); rough = worn.g; metal = worn.b; coat *= 1.-smoothstep(.45,.85,worn.g);
          }` : ''}
          ${how === 'glass' ? 'diffuseColor = vec4(own,vKind.x); metal = 0.;' : `
          diffuseColor.rgb = mix(own,vec3(.27,.225,.165),film*.62);
          rough = mix(rough,.9,film*.8); metal *= 1.-film*.8; coat *= 1.-film*.75;`}`)
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
          .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
          .replace('#include <emissivemap_fragment>', `
            int lamp = int(vLamp+.5);
            if (lamp>0&&lamp<${LAMPS}) totalEmissiveRadiance += glow[lamp];`);
      }
      if (how === 'solid') f = f.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.clearcoat *= coat;');
      f = f.replace('#include <aomap_fragment>', `#include <aomap_fragment>
        reflectedLight.indirectDiffuse *= vWear.x;
        reflectedLight.indirectSpecular *= mix(vWear.x,1.,.25);
        ${how === 'solid' ? 'clearcoatSpecularIndirect *= smoothstep(0.,.55,vWear.x);' : ''}`);
      if (how === 'glass') {
        // a pane adds its reflection in full and only holds back what is behind it
        f = f.replace('#include <opaque_fragment>', `
          float pane = diffuseColor.a;
          vec3 shine = reflectedLight.directSpecular+reflectedLight.indirectSpecular;
          float mirror = .04+.96*pow(1.-saturate(dot(normal,normalize(vViewPosition))),5.);
          gl_FragColor = vec4((reflectedLight.directDiffuse+reflectedLight.indirectDiffuse+totalEmissiveRadiance)*pane+shine,max(pane,mirror));`)
          .replace('#include <premultiplied_alpha_fragment>', '');
      }
      s.fragmentShader = f;
    };
    m.customProgramCacheKey = () => `kit-car-${how}${skin ? '-skin' : ''}`;
    return m;
  }

  private plate(n: number) {
    if (this.plates.length) return this.plates[n % this.plates.length];
    const letters = plateAtlas();
    for (let i = 0; i < 24; i++) {
      const c = document.createElement('canvas'); c.width = 512; c.height = 256;
      const g = c.getContext('2d')!, text = plateOf(i * 7919 + 31);
      g.fillStyle = '#eceee9'; g.fillRect(0, 0, 512, 256);
      g.strokeStyle = '#1b1c1e'; g.lineWidth = 7; g.beginPath(); g.roundRect(9, 9, 494, 238, 22); g.stroke();
      g.globalCompositeOperation = 'multiply'; g.filter = 'invert(1)';
      g.drawImage(letters, 0, 256, 640, 64, 176, 14, 420, 48);
      [...text].forEach((ch, k) => { const j = CHARS.indexOf(ch); g.drawImage(letters, j % 13 * 48 + 2, Math.floor(j / 13) * 80 + 2, 44, 76, 24 + k * 67, 70, 64, 160); });
      const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; map.flipY = false; map.anisotropy = 8;
      const m = new T.MeshStandardMaterial({ name: 'Plate', map, roughness: .4, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
      this.patch()?.(m);
      this.plates.push(m);
    }
    return this.plates[n % 24];
  }

  car(variant: number, name = this.idOf(variant)): MobileCar & { driver: number[]; height: number } | undefined {
    const model = this.models.get(name);
    if (!model) return;
    const id = Math.abs(Math.trunc(variant)), k = name === MOTOTAXI ? id >>> 4 : Math.floor(id / 8);
    const coat = model.paints[(name === MOTOTAXI ? [1, 2, 3, 0][k % 4] : model.first + k * 3) % model.paints.length];
    const skin = model.skins[k % Math.max(1, model.skins.length)];
    const age = ((id * 2654435761) >>> 0) / 2 ** 32;
    const rig: Rig = {
      axle: { value: model.axles }, hinge: { value: model.hinges }, turn: { value: Array.from({ length: PARTS }, () => new T.Vector2()) },
      lean: { value: new T.Vector3(0, 0, .42) }, gone: { value: -1 }, paint: { value: new T.Color(coat.rgb[0], coat.rgb[1], coat.rgb[2]) },
      dirt: { value: .3 + age * .6 }, glow: { value: Array.from({ length: LAMPS }, () => new T.Vector3()) },
    };
    const solid = new PhysicalMaterial({ name: name + ' body', roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: .05, map: skin?.albedo ?? null, roughnessMap: skin?.orm ?? null });
    const rubber = new T.MeshStandardMaterial({ name: name + ' tyre', color: model.heavy ? 0xf2f2f2 : new T.Color(.05, .05, .052), roughness: 1, metalness: 0, map: model.tyre.albedo, normalMap: model.tyre.normal, roughnessMap: model.tyre.orm });
    rubber.normalScale.set(1, -1);
    const pane = new T.MeshStandardMaterial({ name: name + ' glass', transparent: true, premultipliedAlpha: true, depthWrite: false, roughness: 1, metalness: 1 });
    const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
    this.rigged(solid, rig, 'solid', !!skin); this.rigged(rubber, rig, 'tyre', false); this.rigged(pane, rig, 'glass', false); this.rigged(depth, rig, 'depth', false);
    const mine: T.Material[] = [solid, rubber, pane];
    // corroded edges and burnt lacquer, 1.7 mm above the paint
    const worn = model.rust && new T.MeshStandardMaterial({ name: name + ' rust', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, roughness: 1, metalness: 0, map: model.rust.albedo, normalMap: model.rust.normal, roughnessMap: model.rust.orm });
    if (worn) { worn.normalScale.set(1, -1); this.rigged(worn, rig, 'rust', false); mine.push(worn); }
    for (const m of mine) this.patch()?.(m);
    const root = new T.Group(), lod = new T.LOD();
    root.name = name; root.add(lod);
    model.levels.forEach((L, i) => {
      const g = new T.Group();
      const add = (geo: T.BufferGeometry | undefined, m: T.Material, d: T.Material) => {
        if (!geo) return;
        const o = new T.Mesh(geo, m);
        o.castShadow = o.receiveShadow = true; o.customDepthMaterial = d; o.name = m.name;
        if (m === pane || m === worn) { o.castShadow = false; o.userData.noPrepass = true; o.renderOrder = m === pane ? 3 : 2; }
        g.add(o);
      };
      add(L.solid, solid, depth); add(L.tyre, rubber, depth); add(L.plate, this.plate(id * 5 + name.length), this.plateDepth); if (worn) add(L.rust, worn, depth); add(L.glass, pane, depth);
      lod.addLevel(g, model.range[i], .04);
    });
    const seat = new T.Group(); seat.name = 'occupant'; seat.position.fromArray(model.seat); root.add(seat);
    let clock = age, last = 0, steering = 0;
    const lean = rig.lean.value, turn = rig.turn.value, glow = rig.glow.value;
    const car: MobileCar & { driver: number[]; height: number } = {
      root, length: model.length, width: model.width, height: model.height, wheels: model.wheels, driver: model.seat,
      unbolt(wheel) { rig.gone.value = wheel < 0 ? -1 : model.order[wheel] ?? -1; },
      update(dt, speed, steer, brake, night) {
        if (!Number.isFinite(speed)) speed = last; // a step of no time at all
        const s = T.MathUtils.clamp(steer, -1, 1), ease = 1 - Math.exp(-dt * 10);
        steering += (s * model.limit - steering) * ease;
        for (let i = 1; i < model.radius.length; i++) {
          turn[i].x = (turn[i].x + dt * speed / model.radius[i]) % (Math.PI * 2);
          turn[i].y = model.steers[i] ? steering : 0;
        }
        const pull = T.MathUtils.clamp((speed - last) / Math.max(.016, dt), -12, 12); last = speed;
        lean.x += (s * Math.min(.052, speed * speed * .00042) - lean.x) * ease;
        lean.y += (-pull * .0019 - lean.y) * ease;
        clock = (clock + dt * 1.45) % 1;
        const blink = clock < .5 && Math.abs(s) > .48 ? Math.sign(s) : 0, n = night ? 1 : 0;
        glow[LAMP.head].set(8, 7.4, 6.2).multiplyScalar(n);
        glow[LAMP.day].set(1.5, 1.5, 1.48).multiplyScalar(n ? .7 : 1);
        glow[LAMP.tail].set(2, .05, .03).multiplyScalar(n);
        glow[LAMP.brake].set(5, .14, .08).multiplyScalar(brake ? 1 : 0);
        glow[LAMP.left].set(4.4, 1.7, .1).multiplyScalar(blink > 0 ? 1 : 0);
        glow[LAMP.right].set(4.4, 1.7, .1).multiplyScalar(blink < 0 ? 1 : 0);
        glow[LAMP.reverse].set(2.6, 2.6, 2.4).multiplyScalar(speed < -.12 ? 1 : 0);
        glow[LAMP.sign].set(1.1, .88, .42).multiplyScalar(n);
        glow[LAMP.cabin].set(.5, .42, .3).multiplyScalar(n * (model.heavy ? 1 : 0));
      },
      dispose: () => {
        if (!this.live.delete(car)) return;
        root.removeFromParent();
        for (const m of mine) m.dispose(); depth.dispose();
      },
    };
    car.update(0, 0, 0, false, false);
    this.live.add(car);
    return car;
  }

  dispose() {
    for (const c of [...this.live]) c.dispose();
    for (const m of this.models.values()) for (const L of m.levels) for (const g of Object.values(L)) (g as T.BufferGeometry | undefined)?.dispose();
    for (const p of this.plates) { p.map?.dispose(); p.dispose(); }
    this.plateDepth.dispose(); this.models.clear(); this.plates = [];
  }
}
