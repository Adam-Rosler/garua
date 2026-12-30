// What closes a garage, a driveway or a garden door. One answer for the near mesh (nopen.ts, nlot.ts) and for the city pass (cityenc.ts), so nothing changes its colour or height when you come closer. Pure.
import type { FenceReq } from './compose'; import { albedo, F, mixc, mulc, tintOf, whash } from './look'; import { hex, type C3, type Fin, type StyleInst } from './styles';
const pick = (st: StyleInst, k: number, n: number) => whash(st.seed >>> 0, k, 77) % n, lum = (c: ArrayLike<number>) => c[0] * .21 + c[1] * .72 + c[2] * .07;
const PANEL: C3[] = [[.62, .6, .55], [.45, .42, .38], [.33, .24, .17], [.55, .55, .54], [.10, .06, .035], [.045, .085, .06], [.07, .10, .14], [.13, .035, .03]], SWING = ['3a4640', '4b3a30', '6d6b66', '2e3a48', '8c8778', '2b2c2d', '5a2f28', 'b9b4a8', '2f4a3c'].map(q => hex('#' + q));
const WOOD = ['door_wood_dark', 'garage_wood', 'wood_slats', 'wood_panel', 'door_wood_light', 'plywood'];
/** boards stained in this colour: the wood that is nearest in brightness; what no wood can look like is painted */
export function timber(c: C3): Fin { const L = lum(c), stained = c[0] > c[1] * 1.12 && c[1] > c[2] * .98 || L < .06 && c[0] >= c[2] * .92; if (!stained || L > .42) return F('bld/gloss', c); let m = WOOD[0], b = 1e9; for (const w of WOOD) { const d = Math.abs(Math.log(lum(albedo(w)) / Math.max(L, .004))); if (d < b) { b = d; m = w; } } return F(m, c); }
/** finish of a garage door or driveway gate in this style of leaf; an observed colour (gdoor) wins */
export function garageFin(st: StyleInst, style: string): Fin { const g = st.gateC; switch (style) {
  case 'slat': return g ? F('bld/steel', g) : pick(st, 42, 3) === 0 ? F('wood_slats', [.3, .17, .09]) : F('bld/steel', st.frame === 'alu_light' ? [.42, .42, .41] : mulc(st.frameC, 1.1));
  case 'panel': return F('garage_panel', g ?? PANEL[pick(st, 43, PANEL.length)]); case 'wood': return g ? timber(g) : F('garage_wood', [.17, .09, .05]); case 'swing': return F('bld/steel', g ?? SWING[pick(st, 44, SWING.length)]);
  default: return F('shutter_rolling', g ?? [.5, .5, .49]); } }
/** colour a finish has in the end (tint times texture) */ export const shown = (f: Fin): C3 => { const t = tintOf(f.mat, f.c), a = albedo(f.mat); return [t[0] * a[0], t[1] * a[1], t[2] * a[2]]; };
/** height of the masonry foot under the railing of an open garden wall */
export const plinthOf = (f: FenceReq) => f.type === 'high_wall' ? Math.max(.9, f.h - .95) : .28 + .3 * (whash(f.seed >>> 0, 1, 41) & 1023) / 1024;
/** wall with a railing on top */ export const openWall = (f: FenceReq) => f.type === 'fence' || f.type === 'gate' || f.type === 'high_wall' && f.style === 3;
/** gate number gi of a garden wall. closed: sheet or timber, otherwise ironwork like the fence; wall: it stands in an opening of a closed wall with a lintel above. known: the survey says what the garage door looks like */
export function gateLook(st: StyleInst, f: FenceReq, gi: number, known: boolean): { garage: boolean; wall: boolean; closed: boolean; h: number; style: string; leaf: number; fin: Fin } {
  const garage = f.gates[gi].kind === 'garage', H = f.h, pk = (k: number, m: number) => whash(f.seed >>> 0, k, 42) % m, wall = f.type === 'high_wall' && f.style !== 3; const h = wall ? garage ? Math.min(H, 2.5) : Math.min(H, 2.15) : f.type === 'low_wall' ? Math.max(1.0, H + .1) : f.type === 'hedge' ? Math.max(1.1, H) : H; const closed = garage && f.style < 2 && H > 1.6 || wall;
  const style = known && st.garage.style !== 'roll' ? st.garage.style : ['slat', 'panel', 'wood', 'swing'][pk(20, 4)], leaf = pk(21, 5); let fin = f.iron;
  if (closed) { if (garage) fin = garageFin(st, style); else if (known && st.gateC && leaf !== 2) { /* the small door is made like the garage door beside it */ fin = style === 'wood' ? timber(st.gateC) : F('bld/steel', st.gateC); } else fin = leaf === 0 ? F('wood_slats', [.3, .17, .09]) : leaf === 1 ? F('garage_wood', [.17, .09, .05]) : F('bld/steel', leaf === 2 ? [.045, .05, .05] : leaf === 3 ? [.3, .28, .25] : mixc(st.frameC, [.2, .13, .08], .4)); }
  return { garage, wall, closed, h, style, leaf, fin }; }
