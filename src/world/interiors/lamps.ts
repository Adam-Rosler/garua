// Ceiling fixtures: which model, where, how strong. Positions feed the bake, a few merged real lights give highlights and shadows.
import { info } from './lib';
import type { RoomG } from './roomgeo'; import type { Lamp } from './bake'; import type { Item } from './items'; import { type Rect, rw, rd, rarea } from './geo'; import type { MeshB, V3 } from './mesh'; import { Rng } from '../../core/rng'; import { base } from './rooms';
export interface Fixtures { items: Item[]; lamps: Lamp[] }
interface Kind { m: string[]; /** lamp centre below the ceiling */ dy: number; r: number; kind: Lamp['kind']; sp: number; minH: number }
const K: Record<string, Kind> = { dome: { m: ['own:dome'], dy: .12, r: .16, kind: 'omni', sp: 4.6, minH: 0 }, pendant: { m: ['ceiling_lamp_a', 'ceiling_lamp_b'], dy: .82, r: .15, kind: 'down', sp: 3.6, minH: 2.45 }, chandelier: { m: ['chandelier', 'ph:chandelier_b', 'ph:chandelier_c', 'ph:chandelier_carved'], dy: .5, r: .3, kind: 'omni', sp: 6.5, minH: 2.5 }, fan: { m: ['ceiling_fan'], dy: .45, r: .15, kind: 'omni', sp: 5.5, minH: 2.55 }, down: { m: ['ceiling_downlight'], dy: .02, r: .05, kind: 'down', sp: 1.7, minH: 0 }, track: { m: ['own:track'], dy: .2, r: .08, kind: 'down', sp: 2.6, minH: 0 }, panel: { m: ['ceiling_panel_led'], dy: .04, r: .3, kind: 'panel', sp: 2.44, minH: 0 }, tube: { m: ['own:tube'], dy: .07, r: .25, kind: 'omni', sp: 3, minH: 0 }, bulb: { m: ['own:bulb'], dy: .42, r: .04, kind: 'omni', sp: 5, minH: 0 }, shop: { m: ['ceiling_panel_led'], dy: .04, r: .3, kind: 'panel', sp: 2.44, minH: 0 } };
/**
 * Furniture can request a light over a dining table or desk. An open part
 * of the same room may need a flush mount for head and camera clearance.
 */
export function lampsOf(g: RoomG, r: Rng, over: [number, number][] = []): Fixtures {
  const out: Fixtures = { items: [], lamps: [] };
  const S = g.skin, H = g.H;
  if (S.lamp === 'none' || g.outdoor) return out;
  let kn = S.lamp as string;
  if ((K[kn]?.minH ?? 0) > H) kn = 'dome';
  if ((kn === 'pendant' || kn === 'chandelier') && !over.length && H < 2.75 && !/dining/.test(base(g.room.type))) kn = 'dome';
  const k = K[kn] ?? K.dome, model = r.pick(k.m);
  // The light centre and bottom of the shade differ by up to half a metre.
  // Read the real bounds once. Fixed hanging lamps do not have a collider
  // that could keep the third-person camera clear of them.
  const hanging = kn === 'pendant' || kn === 'chandelier' || kn === 'fan';
  const prop = hanging ? info(model) : null;
  const bottom = H + (prop?.y0 ?? -k.dy - k.r);
  const put = (u: number, v: number, yaw: number, overFurniture = false) => {
    if (!g.inside(u, v, .1)) return;
    const clearance = overFurniture && kn !== 'fan' ? 1.5 : 2.25;
    const flush = hanging && bottom < clearance;
    const f = flush ? K.dome : k, panel = kn === 'panel';
    const y = H + (flush ? -f.dy : prop?.light?.pos?.[1] ?? -f.dy);
    out.lamps.push({ p: [u, y, v], k: 1, kind: f.kind, r: f.r, w: panel ? .6 : undefined, d: panel ? .6 : undefined });
    out.items.push({ m: flush ? f.m[0] : model, p: [u, H - (panel ? .002 : 0), v], yaw, k: 'c', room: g.id, em: 1, occ: 0 });
  };
  const rs = g.clear.filter(c => rarea(c) > 2.2 && Math.min(rw(c), rd(c)) > .8).sort((x, y) => rarea(y) - rarea(x)); const L = rs.length ? rs : g.clear.slice().sort((x, y) => rarea(y) - rarea(x)).slice(0, 1); let done = 0;
  if (over.length && (kn === 'pendant' || kn === 'chandelier' || kn === 'dome')) for (const [u, v] of over) { put(u, v, 0, true); done++; }
  const cover = (c: Rect) => { const nu = Math.max(1, Math.round(rw(c) / k.sp)), nv = Math.max(1, Math.round(rd(c) / k.sp)); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { let u = c.u0 + rw(c) * (i + .5) / nu, v = c.v0 + rd(c) * (j + .5) / nv; if (kn === 'panel') { u = g.bb.u0 + (Math.round((u - g.bb.u0) / .61 - .5) + .5) * .61; v = g.bb.v0 + (Math.round((v - g.bb.v0) / .61 - .5) + .5) * .61; } if (over.some(o => Math.hypot(o[0] - u, o[1] - v) < k.sp * .55)) continue; put(u, v, rw(c) >= rd(c) ? 0 : Math.PI / 2); } }; for (const c of L) { if (done && rarea(c) < 9) continue; cover(c); done++; } if (!out.lamps.length) { const c = L[0]; if (c) put((c.u0 + c.u1) / 2, (c.v0 + c.v1) / 2, 0); } return out; }
/** fixtures without a model in the library, built into the room mesh. Diffusers use em = 1: they glow with the room switch */
export function ownLamp(mb: MeshB, it: Item) { const [u, y, v] = it.p; mb.at(u, y, v, it.yaw); const glow = { m: 'int_lampglass' }, wh = { m: 'plastic_white' }, dk = { m: 'metal_dark' }; const em = (f: () => void) => { mb.emis = 1; mb.bake = 2; f(); mb.emis = 0; mb.bake = 0; }; switch (it.m) {
  case 'own:dome': mb.cyl({ m: 'brass' }, [0, 0, 0], [0, -.022, 0], .165, .165, 20); em(() => mb.lathe(glow, 0, 0, ([[0, -.115], [.05, -.11], [.1, -.092], [.135, -.062], [.15, -.022]] as [number, number][]), 20)); break;
  case 'own:bulb': mb.cyl(dk, [0, 0, 0], [0, -.03, 0], .045, .045, 12); mb.cyl({ m: 'rubber_black' }, [0, -.03, 0], [0, -.33, 0], .004, .004, 5, 0); mb.cyl(dk, [0, -.33, 0], [0, -.385, 0], .017, .017, 10); em(() => mb.lathe(glow, 0, 0, ([[0, -.48], [.018, -.475], [.029, -.455], [.031, -.435], [.02, -.4], [.014, -.385]] as [number, number][]), 14)); break;
  case 'own:tube': mb.box(wh, -.62, -.045, -.05, .62, 0, .05, 47, { bevel: .006 }); for (const z of [-.026, .026]) { em(() => mb.cyl(glow, [-.59, -.066, z], [.59, -.066, z], .013, .013, 8, 0)); for (const x of [-.6, .6]) mb.box(wh, x - .012, -.085, z - .012, x + .012, -.045, z + .012, 63); } break;
  case 'own:track': mb.box(dk, -.9, -.028, -.018, .9, 0, .018, 47); for (const x of [-.7, 0, .7]) { mb.cyl(dk, [x, -.028, 0], [x, -.075, 0], .008, .008, 6, 0); const t = x * .35; mb.cyl(dk, [x - t * .16, -.07, -.045], [x + t * .16, -.17, .06], .036, .042, 14, 1); em(() => { const d = [t * .32, -.1, .105], l = Math.hypot(...d); const q: V3 = [x + t * .16 - d[0] / l * .004, -.17 - d[1] / l * .004, .06 - d[2] / l * .004]; mb.cyl(glow, [q[0] - d[0] / l * .006, q[1] - d[1] / l * .006, q[2] - d[2] / l * .006], q, .037, .037, 14, 2); }); } break; } mb.world(); }
