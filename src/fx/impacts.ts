// What a hit looks like on every physical surface. Energy in joules (fist 40, 9 mm 500, rifle 3500, thrown brick 60, car against wall 50 000+)
import { PS, type V3Like } from '../core/types'; import { clamp, type V3 } from '../core/math'; import type { Fx } from './index';
export interface ImpactO { dir?: V3Like; body?: number; exit?: boolean; caliber?: string; tint?: V3Like; decal?: boolean; chips?: boolean; melee?: boolean; physics?: boolean; by?: number; speed?: number; mass?: number; splash?: boolean;[k: string]: any }
interface Row { dust: V3; /** amount of dust */ k: number; chips?: string; ck?: number; /** colour of the chips, default = dust */ cc?: V3; spark?: number; hole?: string; size?: number; tint?: V3; also?: string; ak?: number }
const T: Record<number, Row> = {
  [PS.none]: { dust: [.45, .43, .40], k: .7, chips: 'concrete_chips', ck: .5, hole: 'bullet_concrete', size: .09 },
  [PS.asphalt]: { dust: [.27, .255, .24], k: .9, chips: 'concrete_chips', cc: [.105, .101, .098], spark: .25, hole: 'bullet_concrete', size: .10, tint: [.60, .59, .58] },
  [PS.concrete]: { dust: [.55, .53, .49], k: 1, chips: 'concrete_chips', spark: .15, hole: 'bullet_concrete', size: .13 },
  [PS.tile]: { dust: [.62, .59, .54], k: .7, chips: 'plaster_chips', cc: [.60, .55, .48], spark: .3, hole: 'bullet_concrete', size: .10 },
  [PS.stone]: { dust: [.50, .47, .42], k: .9, chips: 'concrete_chips', cc: [.40, .37, .33], spark: .45, hole: 'bullet_concrete', size: .11 },
  [PS.brick]: { dust: [.47, .25, .16], k: 1.15, chips: 'brick_chips', hole: 'bullet_concrete', size: .13, tint: [1.02, .50, .33] },
  [PS.plaster]: { dust: [.72, .69, .64], k: 1.1, chips: 'plaster_chips', hole: 'bullet_concrete', size: .17, tint: [1.34, 1.34, 1.34] },
  [PS.wood]: { dust: [.46, .34, .21], k: .35, chips: 'wood_splinters', ck: .8, hole: 'bullet_wood', size: .085 },
  [PS.metal]: { dust: [.4, .4, .4], k: 0, spark: 1, hole: 'bullet_metal', size: .07 },
  [PS.glass]: { dust: [.8, .85, .84], k: 0, chips: 'glass_shards', ck: .5, also: 'glass_dust', ak: 1, hole: 'bullet_glass', size: .30 },
  [PS.grass]: { dust: [.24, .19, .12], k: .55, chips: 'grass_bits', cc: [.16, .25, .06], also: 'soil', ak: .6 },
  [PS.soil]: { dust: [.30, .22, .15], k: 1, chips: 'soil', cc: [.13, .085, .05], hole: 'bullet_concrete', size: .12, tint: [.32, .2, .12] },
  [PS.sand]: { dust: [.56, .46, .34], k: .6, chips: 'sand_kick', ck: 1.4, cc: [.52, .43, .31] },
  [PS.gravel]: { dust: [.44, .41, .37], k: .8, chips: 'concrete_chips', ck: 1.5, cc: [.33, .30, .27], also: 'sand_kick', ak: .5, spark: .3 },
  [PS.carpet]: { dust: [.40, .37, .34], k: .30, hole: 'bullet_wood', size: .05, tint: [.3, .3, .3] },
  [PS.fabric]: { dust: [.52, .50, .47], k: .30, hole: 'bullet_wood', size: .04, tint: [.3, .3, .3] },
  [PS.plastic]: { dust: [.55, .55, .55], k: .15, chips: 'concrete_chips', ck: .5, cc: [.35, .35, .36], hole: 'bullet_metal', size: .055, tint: [.6, .6, .6] },
  [PS.foliage]: { dust: [.2, .24, .1], k: 0, chips: 'leaves_burst', ck: .45 },
  [PS.ceramic]: { dust: [.82, .81, .78], k: .6, chips: 'plaster_chips', cc: [.84, .83, .80], also: 'glass_dust', ak: .5, hole: 'bullet_glass', size: .16 },
  [PS.paper]: { dust: [.7, .67, .6], k: .1, chips: 'paper', ck: .4, hole: 'bullet_wood', size: .035, tint: [.4, .4, .4] },
  [PS.rubber]: { dust: [.12, .12, .12], k: .25, chips: 'concrete_chips', ck: .4, cc: [.03, .03, .03], hole: 'bullet_metal', size: .045, tint: [.12, .12, .12] },
  [PS.adobe]: { dust: [.49, .37, .25], k: 1.4, chips: 'plaster_chips', cc: [.42, .30, .20], hole: 'bullet_concrete', size: .15, tint: [.95, .74, .54] } };
const HARD = new Set<number>([PS.asphalt, PS.concrete, PS.tile, PS.stone, PS.brick, PS.metal, PS.gravel]); const BRITTLE = new Set<number>([PS.concrete, PS.plaster, PS.brick, PS.adobe, PS.tile, PS.stone]);
export function impact(f: Fx, surface: number, p: V3, n: V3, E: number, o: ImpactO) { if (!(E > 1) || f.budget < 1) return; const dist = f.dist(p); if (dist > 420) return; const l = Math.hypot(n[0], n[1], n[2]) || 1; n = [n[0] / l, n[1] / l, n[2] / l];
  if (surface === PS.water) { f.budget -= 2; const s = Math.cbrt(E / 220); if (s < 1.1) f.burst('water_splash_s', p, { scale: clamp(s, .35, 1.3) }); else if (s < 4) f.burst('water_splash_m', p, { scale: clamp(s * .55, .6, 1.8) }); else f.burst('water_splash_l', p, { scale: clamp(s * .22, .7, 2.6) }); return; }
  const shot = o.caliber !== undefined || o.exit === true || (!o.physics && !o.melee && E >= 180 && !o.mass), low = !!o.physics && E < 60; if (low) return; const d: V3 = o.dir ? [o.dir[0], o.dir[1], o.dir[2]] : [-n[0], -n[1], -n[2]], dn = d[0] * n[0] + d[1] * n[1] + d[2] * n[2];
  // debris leaves along the normal, bent towards the mirrored direction of the hit (exit: along the flight)
  const r: V3 = o.exit ? [n[0] * .6 + d[0] * .4, n[1] * .6 + d[1] * .4, n[2] * .6 + d[2] * .4] : [n[0] * .72 + (d[0] - 2 * dn * n[0]) * .28, n[1] * .72 + (d[1] - 2 * dn * n[1]) * .28, n[2] * .72 + (d[2] - 2 * dn * n[2]) * .28], q: V3 = [p[0] + n[0] * .012, p[1] + n[1] * .012, p[2] + n[2] * .012];
  if (surface === PS.flesh) { if (shot) { f.budget -= 1; f.burst('blood_mist', q, { dir: r, scale: clamp(Math.cbrt(E / 900), .4, 1.2) }); if (o.exit) f.burst('blood_spray', q, { dir: d, scale: clamp(Math.cbrt(E / 900), .4, 1.3) }); } return; }
  const R = T[surface] ?? T[0], s = shot ? clamp(Math.cbrt(E / 500), .45, 2.3) * (o.exit ? 1.25 : 1) : clamp(Math.cbrt(E / 2600), .12, 4.5), tint = o.tint ? [o.tint[0], o.tint[1], o.tint[2]] : null; f.budget -= 1 + s * 2;
  const dust: V3 = tint ? [tint[0] * .6 + R.dust[0] * .4, tint[1] * .6 + R.dust[1] * .4, tint[2] * .6 + R.dust[2] * .4] : R.dust, dk = R.k * (shot ? 1 : clamp((E - 30) / 400, .15, 1)); if (dk > .02 && f.dist(p) < 160) { if (!shot && s > 1.7) f.burst('dust_wall', q, { dir: r, normal: n, scale: s * .42 * Math.sqrt(R.k), color: dust }); else f.burst('dust_impact', q, { dir: r, normal: n, scale: s * (shot ? .72 : 1) * Math.cbrt(dk), color: dust, dens: Math.min(1, .45 + .55 * dk) }); }
  if (o.chips !== false && R.chips && dist < 80 && (shot || E > 350)) f.burst(R.chips, q, { dir: r, normal: n, scale: shot ? s : Math.min(1.6, s), n: undefined, color: (tint as V3) ?? R.cc ?? R.dust, dens: 1, cone: 1, life: 1, light: false }); if (R.also && dist < 60 && (shot || E > 350)) f.burst(R.also, q, { dir: r, normal: n, scale: s * (R.ak ?? 1) });
  const sp = R.spark ?? 0; if (shot && sp > 0 && !o.exit && (sp >= 1 || Math.random() < sp)) f.burst('sparks_metal', q, { dir: r, scale: s * (sp >= 1 ? .8 : .4), n: sp >= 1 ? undefined : 8 }); if (!shot && E > 1100 && ((o.by === PS.metal && HARD.has(surface)) || (surface === PS.metal && (o.by === undefined || HARD.has(o.by))))) f.burst('sparks_metal', q, { dir: r, scale: clamp(Math.cbrt(E / 16000), .35, 2), n: clamp(E / 220, 8, 120) }); if (!shot && o.by === PS.wood && E > 700) f.burst('wood_splinters', q, { dir: r, scale: clamp(s, .4, 1.4), n: 8 });
  if (o.decal === false) return; const life = 240; if (shot) { if (R.hole && dist < 130) f.decal(R.hole, p, n, R.size! * (.8 + .35 * Math.random()) * clamp(s, .75, 1.5) * (o.exit ? 1.35 : 1), { life, tint: R.tint, body: o.body, depth: .06 }); } else if (E > 14000 && BRITTLE.has(surface) && !o.body) f.decal(surface === PS.tile || surface === PS.stone ? 'crack_d' : 'crack', p, n, clamp(Math.cbrt(E / 14000) * .55, .4, 1.8), { life: 600 }); }
