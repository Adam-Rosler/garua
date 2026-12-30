// Shared uniform of all atmosphere passes (sky, clouds, fog, sea, rain). WGSL struct `Atm` is generated from FIELDS, include "atmo_struct.wgsl".
import { registerShader, buffer, BU, device } from '../../gpu'; import { FO } from '../../frame'; import type { Renderer } from '../../renderer'; import type { Env } from '../../../world/env'; import { twoStream, deckTau, transmittance } from '../../../world/env'; import { lerp, sat, smooth } from '../../../core/math';
const FIELDS: [string, string][] = [
  ['sun', 'to the sun, w weather factor of the sun 0..1'], ['moon', 'to the moon, w illuminance above the atmosphere (lux)'], ['moonX', 'unit vector in the disc plane towards the lit limb, w cos(phase angle)'],
  ['star0', 'equatorial → world rows, w star brightness'], ['star1', 'w twinkle time'], ['star2', 'w night 0..1'],
  ['cloud', 'cover, base (m), thickness (m), density'], ['cloud2', 'cells 0..1, altocumulus, cirrus, closed deck 0..1'], ['cloudO', 'drift of low clouds x z, high clouds x z (m)'], ['skyTop', 'rgb clear-sky illuminance on top of the clouds (lux), w mean cloud transmittance'], ['upLight', 'rgb luminance of ground and sea seen from above (nits), w city light share'],
  ['fogB', 'fog bank 0..1, bank top (m), drift x z (m)'], ['fogC', 'garua mist 0..1, light rays 0..1, time of the banks, rain 0..1'], ['glow', 'rgb city light leaving upwards (nits), w lamps 0..1'],
  ['sea', 'tide (m), swell Hs (m), wind U10 (m/s), time (s, wrapped at the period of the spectrum)'], ['dome', 'width, height of the cloud dome, 1/width, 1/height'], ['misc', 'moon is the active light 0/1, frame index, direct sun share, underwater 0..1']];
export const AO: Record<string, number> = {}; FIELDS.forEach(([n], i) => AO[n] = i * 4); export const ATM_FLOATS = FIELDS.length * 4;
registerShader('atmo_struct.wgsl', 'struct Atm {\n' + FIELDS.map(([n, c]) => `  ${n}: vec4f, // ${c}`).join('\n') + '\n}');
const oct = (x: number, y: number, z: number) => { const l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; let a = x / l, b = z / l; if (y < 0) { const u = (1 - Math.abs(b)) * (a >= 0 ? 1 : -1), v = (1 - Math.abs(a)) * (b >= 0 ? 1 : -1); a = u; b = v; } return [a * .5 + .5, b * .5 + .5]; };
/** one uniform buffer, written once per frame by whichever feature runs first */
export class AtmUniform { f = new Float32Array(ATM_FLOATS); buf: GPUBuffer; private frame = -1; underwater = 0; dome = [1, 1]; constructor() { this.buf = buffer(ATM_FLOATS * 4, BU.U, 'atm'); }
  put(n: string, ...v: number[]) { this.f.set(v, AO[n]); }
  update(r: Renderer, env: Env, force = false) { if (r.frame === this.frame && !force) return; this.frame = r.frame; const s = env.state, a = env.atm, w = a.w, put = this.put.bind(this); put('sun', a.sun[0], a.sun[1], a.sun[2], w.sun); put('moon', a.moon[0], a.moon[1], a.moon[2], a.moonLux);
    { const m = a.moon, d = a.sun, k = m[0] * d[0] + m[1] * d[1] + m[2] * d[2]; let x = d[0] - m[0] * k, y = d[1] - m[1] * k, z = d[2] - m[2] * k; const l = Math.hypot(x, y, z) || 1; put('moonX', x / l, y / l, z / l, -k); }
    const S = a.stars, tw = env.time % 1000; put('star0', S[0], S[1], S[2], 1); put('star1', S[3], S[4], S[5], tw); put('star2', S[6], S[7], S[8], s.night);
    put('cloud', w.cloud, w.base, w.thick, w.dens); put('cloud2', w.cell, a.alto, a.cirrus, a.oc); const P = 34000 * 12; put('cloudO', -a.lowX % P, -a.lowZ % P, -a.highX % P, -a.highZ % P);
    const moon = s.moon, L = moon ? a.moon : a.sun, up = Math.max(0, L[1]), T = transmittance(L[1], s.mie), E = moon ? a.moonLux : 125000 * w.sun; const sky = env.clearSky(); const below = [0, 1, 2].map(i => ((T[i] * E * up + sky[i]) * lerp(1, twoStream(deckTau(w)), a.oc)) * [.10, .105, .10][i] / Math.PI); put('skyTop', sky[0], sky[1], sky[2], twoStream(deckTau(w))); put('upLight', below[0], below[1], below[2], 0);
    put('fogB', w.bank, w.bankTop, -a.lowX * .45 % 4096, -a.lowZ * .45 % 4096); put('fogC', sat((w.fog - .0006) * 1400), 1 - a.oc * .7, env.time % 4096, w.rain); const g = s.lamps * lerp(.35, 1, s.night); put('glow', .40 * g, .32 * g, .23 * g, s.lamps);
    put('sea', a.tide, a.swell, a.U, env.time); put('dome', this.dome[0], this.dome[1], 1 / this.dome[0], 1 / this.dome[1]); put('misc', moon ? 1 : 0, r.frame % 65536, a.direct, this.underwater); device.queue.writeBuffer(this.buf, 0, this.f as any);
    // frame field 'spare': octahedral direction of the second body, share of direct sun under the clouds, moon illuminance
    const o = moon ? a.sun : a.moon, e = oct(o[0], o[1], o[2]); const k = FO.spare; r.F[k] = e[0]; r.F[k + 1] = e[1]; r.F[k + 2] = a.direct; r.F[k + 3] = a.moonLux; device.queue.writeBuffer((r as any).ubo, k * 4, r.F as any, k, 4);
    // whoever climbs into the closed deck sees nothing any more: extinction of the cloud around the camera
    const g0 = FO.fog, ic = a.oc > 0 ? .024 * a.oc * smooth(w.base - 60, w.base + 60, r.F[FO.cam + 1]) : 0; if (ic > 0) { r.F[g0 + 2] = ic; device.queue.writeBuffer((r as any).ubo, g0 * 4, r.F as any, g0, 4); } } }
let one: AtmUniform | null = null; export const atmUniform = () => one ??= new AtmUniform();
