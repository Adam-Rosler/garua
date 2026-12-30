// Plaster, brick, asphalt, slabs, lawn and soil of the full game as texture arrays in world metres, for any material of the trips.
import { BlockArrayTexture } from '../extra';
import * as T from 'three';
import { openTexture } from '../../../gfx/texheads';

/** `free` = no joints: two samples are mixed so that the repeat does not show */
interface Layer { file: string; metres: number; avg: [number, number, number]; free: boolean; bump: number; /** share of the material's own colour against the plain colour of the map */ own: number }
const LAYERS: Layer[] = [
  { file: 'asphalt_worn', metres: 3, avg: [.22, .22, .21], free: true, bump: 1, own: 0.25 },
  { file: 'sidewalk_slab', metres: 3, avg: [.4324, .4134, .3693], free: false, bump: 1, own: 0.2 },
  { file: 'sidewalk_slab_old', metres: 4, avg: [.3433, .3275, .2911], free: false, bump: 1, own: 0.2 },
  { file: 'pavers_red', metres: 2, avg: [.2542, .194, .1819], free: false, bump: 1, own: 0.35 },
  { file: 'grass_lawn', metres: 2.4, avg: [.0846, .1251, .0341], free: true, bump: 1, own: 0.72 },
  { file: 'soil', metres: 2.4, avg: [.1249, .089, .0576], free: true, bump: .8, own: 0.4 },
  { file: 'lot_concrete', metres: 3.6, avg: [.3005, .288, .2599], free: false, bump: 1, own: 0.3 },
  { file: 'roof_concrete_dusty', metres: 4, avg: [.3232, .2927, .251], free: true, bump: 1, own: 0.3 },
  { file: 'plaster_medium', metres: 2, avg: [.6009, .6009, .6009], free: true, bump: .8, own: 0 },
  { file: 'plaster_weathered', metres: 3, avg: [.4999, .4999, .4999], free: true, bump: .8, own: 0 },
  { file: 'plaster_peeling', metres: 2.4, avg: [.5288, .5249, .5179], free: true, bump: .7, own: 0 },
  { file: 'brick_red', metres: 2.8, avg: [.2701, .1349, .0881], free: false, bump: 1, own: 0.62 },
];
// cell of the façade atlas -> layer; cells without an entry keep their picture (windows, shops, doors, shutters)
const CELLS: Record<number, number> = { 0: 0, 1: 0, 2: 1, 3: 2, 4: 3, 5: 3, 6: 3, 7: 3, 8: 1, 9: 4, 10: 4, 11: 5, 12: 5, 19: 7, 21: 6, 22: 7, 24: 8, 25: 9, 26: 11, 29: 8, 60: 10, 62: 9 };

const N = LAYERS.length;
export const surfaceLib = /* glsl */`
precision highp sampler2DArray;
uniform sampler2DArray kitAlbedo, kitNormal, kitOrm;
uniform float kitLayerOf[64];
uniform vec4 kitAvg[${N}];   // mean colour, repeats per metre
uniform vec3 kitWay[${N}];   // mix two samples, strength of the relief, share of the material's own colour
struct KitSurface { vec3 colour, bump; float rough, shade, height; };
/** true when the cell is a plain surface of the kit */
float kitLayer(float cell) { return kitLayerOf[int(clamp(cell,0.,63.)+.5)]; }
float kitHash(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float kitNoise(vec2 p) {
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(kitHash(i),kitHash(i+vec2(1.,0.)),f.x),mix(kitHash(i+vec2(0.,1.)),kitHash(i+1.),f.x),f.y);
}
/** layer, colour of the map (linear), world position and flat world normal, distance to the eye.
 *  bump: subtract it from the world normal. shade: occlusion in the joints, for ambient light only. */
KitSurface kitSurface(float layer, vec3 paint, vec3 p, vec3 n, float away) {
  int k = int(layer+.5);
  vec4 mean = kitAvg[k]; vec3 way = kitWay[k];
  bool flat_ = abs(n.y)>.7;
  // along the wall, whatever its bearing; the picture's v runs down
  vec3 t = flat_ ? vec3(1.,0.,0.) : normalize(vec3(n.z,0.,-n.x)), b = flat_ ? vec3(0.,0.,1.) : vec3(0.,-1.,0.);
  vec2 q = vec2(dot(p,t),dot(p,b))*mean.w, dx = dFdx(q), dy = dFdy(q);
  vec4 c = textureGrad(kitAlbedo,vec3(q,layer),dx,dy);
  vec3 o = textureGrad(kitOrm,vec3(q,layer),dx,dy).rga;
  vec2 g = textureGrad(kitNormal,vec3(q,layer),dx,dy).rg*2.-1.;
  if (way.x>.5) {
    const mat2 turn = mat2(.788,.616,-.616,.788);
    vec2 r = turn*q*.83+vec2(.37,.61), rx = turn*dx*.83, ry = turn*dy*.83;
    vec4 c2 = textureGrad(kitAlbedo,vec3(r,layer),rx,ry);
    vec3 o2 = textureGrad(kitOrm,vec3(r,layer),rx,ry).rga;
    vec2 g2 = (textureGrad(kitNormal,vec3(r,layer),rx,ry).rg*2.-1.)*vec2(1.,-1.);
    g2 = (transpose(turn)*g2)*vec2(1.,-1.);
    float m = smoothstep(.3,.7,kitNoise(q*.9)+(o2.z-o.z)*.5);
    c = mix(c,c2,m); o = mix(o,o2,m); g = mix(g,g2,m);
  }
  KitSurface s;
  // the map's colour, varied by the material; alpha = where the coat of paint still is
  vec3 vary = clamp(c.rgb/mean.rgb,vec3(0.),vec3(2.6));
  if (k>=8&&k<=10) vary = mix(vec3(1.),vary,.42);   // a coat of paint is far more even than bare plaster; the relief stays
  float coat = k==10 ? mix(1.,c.a,smoothstep(.56,.78,kitNoise(q*.31+layer))) : c.a;   // paint comes off in places, not everywhere
  s.colour = mix(c.rgb,mix(paint*vary,c.rgb*1.15,way.z),coat);
  float near_ = 1.-smoothstep(25.,80.,away);
  s.bump = -(t*g.x-b*g.y)/max(.35,sqrt(max(0.,1.-dot(g,g))))*way.y*near_;
  s.rough = o.y; s.shade = o.x; s.height = o.z;
  return s;
}
`;

/** For the façade and street shader: after its own `diffuseColor.rgb*=tone*...` line. Uses fin, tone, tint, glass, jamb, wp, wn, away, vColor.
 *  Gives kitW (0..1) and kitS; the caller mixes its roughness, bump and shade by kitW afterwards. */
export const surfaceCells = /* glsl */`
  float kitCell = fin.x+fin.y*8., kitW = 0.; KitSurface kitS;
  kitS.bump = vec3(0.); kitS.rough = .9; kitS.shade = 1.; kitS.height = .5; kitS.colour = vec3(0.);
  float kitL = kitLayer(kitCell);
  if (kitL>-.5) kitW = 1.;
  else if (fin.y>3.5&&fin.y<5.5) { kitL = 8.; kitW = tint*(1.-glass)*(1.-smoothstep(.05,.14,abs(tone.g-.515))); } // plaster between the windows, not sills and frames
  if (kitW>0.) {
    kitS = kitSurface(kitL,vColor.rgb,wp,wn,away);
    if (dot(jamb,jamb)>0.) kitS.bump = vec3(0.);
    diffuseColor.rgb = mix(diffuseColor.rgb,kitS.colour,kitW);
  }
`;

export class Surfaces {
  readonly uniforms: Record<string, T.IUniform> = {};
  bytes = 0;
  private arrays: T.CompressedArrayTexture[] = [];
  constructor(private anisotropy: number) { }
  async load() {
    const files = await Promise.all(LAYERS.map(async l => {
      const g = await openTexture(`tex/world/${l.file}.gtex`, 6);
      await g.need(Object.keys(g.desc), 6);
      return g;
    }));
    const make = (k: 'albedo' | 'normal' | 'orm', format: number) => {
      const first = files[0].meta.maps[k], levels: { data: Uint8Array; width: number; height: number }[] = [];
      for (let m = 0; m < first.mips; m++) {
        const one = (files[0].get(`${k}.${m}`) as Uint8Array).byteLength, data = new Uint8Array(one * N);
        files.forEach((g, i) => {
          const part = g.get(`${k}.${m}`) as Uint8Array;
          if (part?.byteLength !== one) throw Error('Surface of another size: ' + LAYERS[i].file);
          data.set(part, one * i);
        });
        this.bytes += data.byteLength;
        levels.push({ data, width: first.width >> m, height: first.height >> m });
      }
      const t = new BlockArrayTexture(levels as any, first.width, first.height, N, format as any, T.UnsignedByteType);
      t.colorSpace = k === 'albedo' ? T.SRGBColorSpace : T.NoColorSpace;
      t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter;
      t.anisotropy = this.anisotropy; t.generateMipmaps = false; t.name = 'kit ' + k; t.needsUpdate = true;
      this.arrays.push(t);
      return t;
    };
    const layerOf = new Array(64).fill(-1); for (const c in CELLS) layerOf[+c] = CELLS[c];
    Object.assign(this.uniforms, {
      kitAlbedo: { value: make('albedo', T.RGBA_BPTC_Format) }, kitNormal: { value: make('normal', T.RED_GREEN_RGTC2_Format) }, kitOrm: { value: make('orm', T.RGBA_BPTC_Format) },
      kitLayerOf: { value: layerOf },
      kitAvg: { value: LAYERS.map(l => new T.Vector4(...l.avg, 1 / l.metres)) },
      kitWay: { value: LAYERS.map(l => new T.Vector3(l.free ? 1 : 0, l.bump, l.own)) },
    });
    for (const g of files) g.free();
  }
  dispose() { for (const t of this.arrays) t.dispose(); this.arrays = []; }
}
