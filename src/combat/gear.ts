// Models of everything combat puts into hands, on the ground or on the road. Own pack: tools/combat/gear.py; clubs, bottles and stones come from the prop packs.
import { loadGBin } from '../core/gbin'; import { packWith } from '../core/firstpack'; import { quat } from '../core/math'; import type { ModelHandle } from '../gfx/scene'; import type { Ctx } from './types';
/** a moving piece of a weapon; pose = where it rests in the frame of the grip (origin in the fist, +Z barrel, +Y up) */
export interface Part { key: string; h: ModelHandle; pos: number[]; quat: number[] }
const D = Math.PI / 180, e = (y: number, p: number, r = 0) => quat.euler([0, 0, 0, 1], y * D, p * D, r * D) as number[];
/** props that stand upright on their own origin → held at a point along their height; +Y of the prop becomes +Z of the grip */
const PROPS: Record<string, { pack: string; model: string; /** height of the fist on the prop */ at: number; roll?: number; flat?: boolean }> = {
  bat: { pack: 'small', model: 'bat', at: .1 }, crowbar: { pack: 'handtools', model: 'crowbar', at: .1, roll: 0 }, machete: { pack: 'handtools', model: 'machete', at: .075, roll: 0 },
  bottle_glass: { pack: 'kitchen', model: 'bottle_glass', at: .235, roll: 180 }, rock: { pack: 'rocks', model: 'rock', at: .036, flat: true }, megaphone: { pack: 'small', model: 'ph_megaphone', at: .06, flat: true }, flashlight: { pack: 'small', model: 'flashlight', at: .07, flat: true } };
/** parts of the own pack that move by themselves */
export const MOVING = new Set(['slide', 'mag', 'pump', 'bolt', 'trigger', 'hammer', 'pin', 'flame']);
export class Gear {
  /** weapon or thing → parts */ parts = new Map<string, Part[]>(); /** the same in one piece, for things lying around */ whole = new Map<string, ModelHandle>(); ready: Promise<void>; loaded = false;
  constructor(private ctx: Ctx) { this.ready = this.load().then(() => { this.loaded = true; }, err => { console.warn('[combat] gear', err?.message ?? err); this.loaded = true; }); }
  private async load() {
    const S = this.ctx.gfx.scene; const size = (m: any) => Math.hypot(...m.bounds.max.map((v: number, a: number) => v - m.bounds.min[a]) as number[]);
    const dist = (m: any) => { const s = size(m), k = s > .5 ? 1 : s > .12 ? .7 : .25; return m.lods.length > 2 ? [7 * k, 26 * k, 230 * k] : m.lods.length > 1 ? [8 * k, 170 * k] : [110 * k]; };
    const own = loadGBin('models/combat/gear.gmdl', 3).then(g => { const matPatch = (d: any) => { const s = /\/(gear_[ab])#/.exec(d.name); if (s) { d.set = `tex/combat/${s[1]}.gtex`; d.baseColor = [1, 1, 1, 1]; d.roughness = 1; d.metalness = d.metallic = 1; d.normalScale = 1; } }; const byNode = S.loadPack(g, { prefix: 'gear:', perNode: true, dist, matPatch }); const one = S.loadPack(g, { prefix: 'gearw:', dist, matPatch }); for (const k in one) this.whole.set(k, one[k]); for (const k in byNode) { const [m, n] = k.split('/'); const nd = byNode[k].meta?.node ?? {}; let l = this.parts.get(m); if (!l) this.parts.set(m, l = []); l.push({ key: n.replace(`${m}_`, ''), h: byNode[k], pos: [...(nd.t ?? [0, 0, 0])], quat: [...(nd.r ?? [0, 0, 0, 1])] }); } for (const p of this.parts.get('baton') ?? []) { const q = e(0, 90); p.pos = rot(p.pos, q); p.quat = quat.mul([0, 0, 0, 1], q, p.quat) as number[]; } }).catch(err => console.warn('[combat] own gear pack', err?.message ?? err));
    const packs = new Map<string, string[]>(); for (const k in PROPS) { const p = PROPS[k]; let l = packs.get(p.pack); if (!l) packs.set(p.pack, l = []); l.push(p.model); }
    const ph = [...packs].map(([pack, models]) => packWith(`models/props_ph/${pack}.gmdl`, models).then(p => loadGBin(p, 1)).then(g => { const r = S.loadPack(g, { prefix: 'gearp:', only: new Set(models), dist }); for (const k in PROPS) { const p = PROPS[k]; if (p.pack !== pack || !r[p.model]) continue; const h = r[p.model]; this.whole.set(k, h); const cx = (h.min[0] + h.max[0]) / 2, cz = (h.min[2] + h.max[2]) / 2; const q = p.flat ? [0, 0, 0, 1] : quat.mul([0, 0, 0, 1], e(0, 90), quat.yaw([0, 0, 0, 1], (p.roll === 180 ? Math.PI : 0) + Math.PI)) as number[]; const c = rot([cx, p.at, cz], q); this.parts.set(k, [{ key: 'body', h, pos: [-c[0], -c[1], -c[2]], quat: q }]); } }).catch(err => console.warn('[combat] props', pack, err?.message ?? err)));
    await Promise.all([own, ...ph]); }
  private more: Promise<void> | null = null; /** body of the fire engine, hoses, board of the depot: a pack of its own, loaded when the first of them is needed */
  rescue(): Promise<void> { return this.more ??= Promise.all([this.pack('rescue'), this.pack('rescue_flat')]).then(() => {}); }
  private pack(file: string) { return loadGBin(`models/combat/${file}.gmdl`, 3).then(g => { const S = this.ctx.gfx.scene;
    const dist = (m: any) => { const n = m.name as string, far = n === 'fire_kit' ? [26, 85, 520] : /^depot|^beacon/.test(n) ? [16, 50, 320] : n === 'fire_door' ? [0, 0, 180] : [7, 22, 150]; return m.lods.length > 2 ? far : [far[2]]; };
    const patch = (glow?: number[]) => (d: any) => { d.set = 'tex/combat/gear_c.gtex'; d.baseColor = [1, 1, 1, 1]; d.roughness = 1; d.metalness = d.metallic = 1; d.normalScale = 1; if (glow) d.emissive = glow; };
    const lamps = new Set<string>(), rest = new Set<string>(); for (const m of g.meta.models as any[]) (m.name.startsWith('beacon') ? lamps : rest).add(m.name);
    for (const r of [S.loadPack(g, { prefix: 'rescue:', only: rest, dist, matPatch: patch() }), ...(lamps.size ? [S.loadPack(g, { prefix: 'rescuelamp:', only: lamps, dist, matPatch: patch([1, .035, .02]) })] : [])]) for (const k in r) this.whole.set(k, r[k]); }).catch(err => { console.warn('[combat] rescue gear', file, err?.message ?? err); }); }
  /** parts of a weapon or null while the models are not there */
  of(id: string): Part[] | null { return this.parts.get(id) ?? null; }
}
function rot(a: number[], q: number[]) { const [x, y, z] = a, [qx, qy, qz, w] = q; const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x); return [x + w * tx + qy * tz - qz * ty, y + w * ty + qz * tx - qx * tz, z + w * tz + qx * ty - qy * tx]; }
