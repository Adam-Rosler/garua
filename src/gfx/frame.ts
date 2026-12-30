import { registerShader } from './gpu';
/** Single definition of the per-frame uniform. The WGSL struct is generated from it, so the two can never disagree. */
const FIELDS: [string, 'm' | 'v', string][] = [
  ['viewProj', 'm', 'camera-relative world -> jittered clip'],
  ['viewProjNJ', 'm', 'same without jitter'],
  ['prevViewProjNJ', 'm', 'previous frame, relative to the previous camera'],
  ['invViewProj', 'm', 'jittered clip -> camera-relative world'],
  ['invViewProjNJ', 'm', ''],
  ['view', 'm', 'rotation only'],
  ['proj', 'm', ''],
  ['cam', 'v', 'xyz world position, w time (s)'],
  ['camDelta', 'v', 'cam - previous cam, w dt'],
  ['camF', 'v', 'forward, w near'],
  ['camR', 'v', 'right, w tan(fovX/2)'],
  ['camU', 'v', 'up, w tan(fovY/2)'],
  ['res', 'v', 'render w h 1/w 1/h'],
  ['out', 'v', 'output w h 1/w 1/h'],
  ['jitter', 'v', 'ndc jitter xy, previous zw'],
  ['misc', 'v', 'frame index (0 after a cut), tod hours, night 0..1, lamps 0..1'],
  ['sunDir', 'v', 'towards the sun, w = 1 if it is the moon'],
  ['sunLux', 'v', 'rgb illuminance at ground after atmosphere (lux), w angular radius'],
  ['skyLux', 'v', 'average sky irradiance rgb (lux), w sky glow'],
  ['interior', 'v', 'rgb daylight luminance scale for baked interiors, w lamp lux scale'],
  ['lampCol', 'v', 'rgb lamp tint, w emissive boost'],
  ['fog', 'v', 'density at sea level (1/m), height falloff, start, anisotropy'],
  ['fogCol', 'v', 'rgb scatter albedo, w garua mist'],
  ['weather', 'v', 'wetness, rain, cloud cover, puddles'],
  ['wind', 'v', 'dir xz, strength, on-foot follow view'],
  ['debug', 'v', 'mode, material mip bias, history length, indoor camera weight'],
  ['gi', 'v', 'fine irradiance volume: min corner (world), cell size (0 = off)'],
  ['gi1', 'v', 'coarse irradiance volume: min corner (world), cell size'],
  ['near', 'v', 'city height map around the camera: min corner x z (world), size (m), 1 = valid'],
  ['far', 'v', 'city height map of the whole city: min corner x z (world), texel size (m), 1 = valid'],
  ['player', 'v', 'player position, w radius'],
  ['spare', 'v', 'atmosphere: x y octahedral direction of the second sky body (moon by day, sun by night), z direct-sun share 0..1 under clouds, w moon illuminance'],
];
export const FO: Record<string, number> = {};
let off = 0;
for (const [n, t] of FIELDS) { FO[n] = off; off += t === 'm' ? 16 : 4; }
export const FRAME_FLOATS = off;
FO.atmos = FO.spare;
registerShader('frame_struct.wgsl', 'struct Frame {\n' + FIELDS.map(([n, t, c]) => `  ${n}: ${t === 'm' ? 'mat4x4f' : 'vec4f'}, ${c ? '// ' + c : ''}`).join('\n') + '\n}');
