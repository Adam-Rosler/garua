// Desktop 3D SAPO activity: authentic carved Peruvian wooden Juego de Sapo cabinet on turned legs,
// front compartmented coin-return drawer, sculpted 3D brass frog with gaping mouth & crouched legs,
// arched brass bridges, 4-blade molino spinner, numbered wooden deck, coin in hand bone, Don Pepe host.
import type { Human } from '../../actors/human';
import type { Game } from '../game';
import type { ActDef, Spot } from '../acts';
import type { Scr } from '../script';
import { Cancelled } from '../flow';
import { T, ahead, floorAt, yawTo } from '../util';
import { clamp, quat } from '../../core/math';
import { el, hasDom, key } from '../minis';
import { box, lathe, put, rod } from '../dressing';
import { flat, thing, type Thing } from '../acts/shapes';
import type { MeshData } from '../../gfx/scene';
import { MEDAL, medalOf } from '../acts/common';
import { VICIO_VENUES } from './venues';
import { SAPO_HOLES, SAPO_TABLE, SapoGame } from './sapo.core';
import {
  addNightLight,
  injectVicioCss,
  localToWorld,
  pickDifficulty,
  pickQuip,
  pickStake,
  putActor,
  regModel,
  requireOnFoot,
  settleMatch,
  speak,
  takeHost,
  vicioSheet,
} from './kit';

const V = VICIO_VENUES.sapo;

/**
 * Authentic traditional Peruvian Juego de Sapo cabinet:
 * - 4 turned baluster hardwood legs with open airy cross-rail stretchers & lower coin-tray shelf
 * - Rich varnished mahogany/cedar upper box with recessed side molding & cornice lip
 * - Front compartmented wooden score drawer with 10 individual coin-return cubbies & brass pulls
 * - Carved arched dark-wood headboard with subtle brass corner trim (NO plain yellow sign!)
 * - Sculpted 3D cast-brass crouching frog (plump body, wide gaping open mouth facing thrower,
 *   protruding golden eye domes, muscular folded hind legs & splayed front feet)
 * - Mini brass ranita, twin curved arched brass bridges (puentes), and 4-blade brass molino spinner
 */
export function sapoCabinetModel(g: Game) {
  return regModel(g, 'sapo_cabinet_v2', M => {
    const cedar = M('sapo_cedar', [0.30, 0.14, 0.055], 0.36, 0.04, { clearcoat: 0.35 });
    const darkWood = M('sapo_dark_wood', [0.16, 0.075, 0.030], 0.42, 0.02, { clearcoat: 0.25 });
    const inner = M('sapo_inner', [0.06, 0.032, 0.016], 0.86);
    const hole = M('sapo_hole', [0.012, 0.011, 0.011], 0.94);
    const brass = M('sapo_brass', [0.86, 0.64, 0.18], 0.22, 0.92);
    const antiqueBrass = M('sapo_ant_brass', [0.74, 0.52, 0.13], 0.28, 0.88);
    const pupil = M('sapo_pupil', [0.015, 0.012, 0.010], 0.15, 0.1, { clearcoat: 0.8 });

    const meshes: MeshData[] = [];

    // ---- 1. Four carved turned wooden baluster legs (y = 0..0.44) + lower stretchers
    const legProf: [number, number][] = [
      [0.001, 0], [0.030, 0.004], [0.030, 0.025], [0.020, 0.055], [0.028, 0.11],
      [0.034, 0.18], [0.024, 0.25], [0.028, 0.32], [0.033, 0.39], [0.034, 0.44], [0.001, 0.44],
    ];
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        meshes.push(put(lathe(legProf, 14, darkWood), [sx * 0.255, 0, sz * 0.255]));
      }
    }
    // Perimeter lower wood stretchers & open lower slatted stretcher shelf (y = 0.15)
    meshes.push(box(0.255, 0.018, 0.018, darkWood, [0, 0.145, -0.255]));
    meshes.push(box(0.255, 0.018, 0.018, darkWood, [0, 0.145, 0.255]));
    meshes.push(box(0.018, 0.018, 0.255, darkWood, [-0.255, 0.145, 0]));
    meshes.push(box(0.018, 0.018, 0.255, darkWood, [0.255, 0.145, 0]));
    for (let i = -2; i <= 2; i++) {
      meshes.push(box(0.24, 0.008, 0.026, cedar, [0, 0.165, i * 0.088]));
    }

    // ---- 2. Upper varnished cedar cabinet box (y = 0.42..0.88) with front compartmented score drawer
    // Rear & side main cabinet walls (recessed open cavity in front z > 0.16 for compartmented cubbies!)
    meshes.push(box(0.30, 0.23, 0.21, cedar, [0, 0.42, -0.09])); // rear/core volume z = -0.30..+0.12
    meshes.push(box(0.035, 0.23, 0.10, cedar, [-0.265, 0.42, 0.20])); // left cheek
    meshes.push(box(0.035, 0.23, 0.10, cedar, [0.265, 0.42, 0.20])); // right cheek
    meshes.push(box(0.30, 0.024, 0.30, darkWood, [0, 0.42, 0])); // lower apron cornice
    meshes.push(box(0.315, 0.022, 0.315, darkWood, [0, 0.84, 0])); // upper molded tabletop rim
    // Dark recessed interior backing for the front coin-return cubbies
    meshes.push(box(0.245, 0.19, 0.012, inner, [0, 0.46, 0.13]));
    // Front compartmented score drawer: 2 rows × 5 coin cubbies + angled brass-rimmed coin lips + lower pull drawer!
    meshes.push(box(0.245, 0.012, 0.095, cedar, [0, 0.65, 0.21])); // middle horizontal divider
    meshes.push(box(0.245, 0.014, 0.095, cedar, [0, 0.54, 0.21])); // lower cubby floor
    for (let k = -2; k <= 2; k++) {
      const vx = k * 0.096;
      if (Math.abs(k) < 2) {
        meshes.push(box(0.008, 0.135, 0.088, darkWood, [vx + 0.048, 0.55, 0.21]));
      }
      // Small brass lip handle on each coin cubby slot
      meshes.push(box(0.024, 0.006, 0.009, brass, [vx, 0.675, 0.295]));
      meshes.push(box(0.024, 0.006, 0.009, brass, [vx, 0.565, 0.295]));
    }
    // Bottom pull-out coin collection drawer (y = 0.45..0.53) with twin turned brass knobs
    meshes.push(box(0.235, 0.04, 0.022, darkWood, [0, 0.455, 0.29]));
    meshes.push(put(lathe([[0.001, 0], [0.009, 0.003], [0.012, 0.015], [0.001, 0.020]], 10, brass), [-0.10, 0.495, 0.31], 0, Math.PI / 2));
    meshes.push(put(lathe([[0.001, 0], [0.009, 0.003], [0.012, 0.015], [0.001, 0.020]], 10, brass), [0.10, 0.495, 0.31], 0, Math.PI / 2));
    // Carved side decorative recessed panel trim
    for (const sx of [-1, 1]) {
      meshes.push(box(0.010, 0.145, 0.21, darkWood, [sx * 0.302, 0.50, 0]));
      meshes.push(box(0.014, 0.12, 0.185, cedar, [sx * 0.304, 0.525, 0]));
    }

    // ---- 3. Carved scalloped dark-wood headboard & tapered side coin-guard cheeks (NO giant yellow box!)
    // Sloped side coin-guard cheeks (taller at rear, lower at front)
    for (const sx of [-1, 1]) {
      meshes.push(box(0.018, 0.13, 0.15, cedar, [sx * 0.30, 0.88, -0.15]));
      meshes.push(box(0.018, 0.065, 0.15, cedar, [sx * 0.30, 0.88, 0.15]));
      meshes.push(rod([sx * 0.30, 1.13, -0.29], [sx * 0.30, 1.01, 0.29], 0.016, darkWood, 8));
      // Brass corner reinforcement angle brackets
      meshes.push(box(0.022, 0.022, 0.022, antiqueBrass, [sx * 0.305, 0.87, 0.305]));
    }
    // Ornate carved wooden backboard with stepped arched crown & turned side finials
    meshes.push(box(0.31, 0.16, 0.018, cedar, [0, 0.88, -0.30]));
    meshes.push(box(0.24, 0.055, 0.018, darkWood, [0, 1.18, -0.30]));
    meshes.push(box(0.15, 0.04, 0.020, darkWood, [0, 1.24, -0.30]));
    meshes.push(put(lathe([[0.001, 0], [0.022, 0.01], [0.026, 0.04], [0.014, 0.08], [0.018, 0.105], [0.001, 0.12]], 12, darkWood), [-0.30, 1.12, -0.30]));
    meshes.push(put(lathe([[0.001, 0], [0.022, 0.01], [0.026, 0.04], [0.014, 0.08], [0.018, 0.105], [0.001, 0.12]], 12, darkWood), [0.30, 1.12, -0.30]));
    // Subtle small antique-brass emblem medallion centered in the carved crown
    meshes.push(put(lathe([[0.001, 0], [0.042, 0], [0.044, 0.008], [0.036, 0.012], [0.001, 0.012]], 18, antiqueBrass), [0, 1.23, -0.28], 0, Math.PI / 2));

    // ---- 4. UNMISTAKABLY SCULPTED 3D CAST-BRASS FROG (EL SAPO) at center (0, 0.88, -0.02)
    // Plump squatting amphibian torso tilted backwards at ~34 deg so its chest & gaping mouth rise toward the thrower!
    const frogBodyProf: [number, number][] = [
      [0.001, -0.068], [0.036, -0.062], [0.058, -0.042], [0.070, -0.012],
      [0.072, 0.022], [0.064, 0.052], [0.048, 0.074], [0.001, 0.084],
    ];
    meshes.push(put(lathe(frogBodyProf, 22, brass, { squash: 1.08 }), [0, 0.942, -0.040], 0, -0.58));
    // Broad sculpted frog head & upper snout arching forward over the open mouth
    const headProf: [number, number][] = [
      [0.001, 0], [0.044, 0.005], [0.056, 0.022], [0.052, 0.042], [0.034, 0.055], [0.001, 0.058],
    ];
    meshes.push(put(lathe(headProf, 20, brass, { squash: 1.18 }), [0, 0.975, -0.012], 0, 0.35));
    // Thick projecting brass lower jaw rim (forms the iconic wide open frog mouth target!)
    meshes.push(put(lathe([[0.001, 0], [0.048, 0.002], [0.054, 0.014], [0.046, 0.022], [0.001, 0.022]], 18, antiqueBrass, { squash: 1.12 }), [0, 0.922, 0.016], 0, 0.42));
    // Deep matte-black gaping oval mouth cavity tilted upward toward the thrower so you see straight inside!
    meshes.push(put(lathe([[0.001, 0], [0.042, 0.002], [0.044, 0.024], [0.001, 0.026]], 18, hole, { squash: 0.72 }), [0, 0.948, 0.026], 0, 1.05));
    // Two prominent bulging golden brass frog eye-domes on top of the brow with dark glossy pupils!
    const eyeProf: [number, number][] = Array.from({ length: 9 }, (_, i) => {
      const a = (i / 8) * Math.PI;
      return [Math.max(0.001, Math.sin(a) * 0.019), -Math.cos(a) * 0.019];
    });
    const pupilProf: [number, number][] = Array.from({ length: 7 }, (_, i) => {
      const a = (i / 6) * Math.PI;
      return [Math.max(0.001, Math.sin(a) * 0.009), -Math.cos(a) * 0.009];
    });
    for (const sx of [-1, 1]) {
      meshes.push(put(lathe(eyeProf, 14, brass), [sx * 0.031, 1.022, -0.002]));
      meshes.push(put(lathe(pupilProf, 10, pupil), [sx * 0.033, 1.026, 0.014]));
      // Folded muscular hind thighs & bent lower legs crouched on the deck
      meshes.push(put(lathe([[0.001, 0], [0.024, 0.018], [0.031, 0.048], [0.024, 0.082], [0.001, 0.095]], 14, antiqueBrass), [sx * 0.056, 0.902, -0.072], sx * 0.55, 1.15));
      meshes.push(rod([sx * 0.072, 0.910, -0.022], [sx * 0.068, 0.890, -0.082], 0.014, antiqueBrass, 10));
      // Splayed webbed hind foot toes
      meshes.push(rod([sx * 0.068, 0.888, -0.072], [sx * 0.098, 0.888, -0.035], 0.007, brass, 6));
      meshes.push(rod([sx * 0.068, 0.888, -0.072], [sx * 0.104, 0.888, -0.062], 0.007, brass, 6));
      meshes.push(rod([sx * 0.068, 0.888, -0.072], [sx * 0.092, 0.888, -0.088], 0.007, brass, 6));
      // Stout front forelegs bracing the frog's chest up
      meshes.push(rod([sx * 0.044, 0.952, -0.006], [sx * 0.060, 0.890, 0.032], 0.013, brass, 10));
      meshes.push(rod([sx * 0.060, 0.888, 0.032], [sx * 0.082, 0.888, 0.052], 0.0065, brass, 6));
      meshes.push(rod([sx * 0.060, 0.888, 0.032], [sx * 0.066, 0.888, 0.062], 0.0065, brass, 6));
    }

    // ---- 5. Miniature brass ranita behind the big frog at (0, 0.88, -0.175)
    meshes.push(put(lathe([[0.001, -0.032], [0.034, -0.012], [0.036, 0.018], [0.022, 0.038], [0.001, 0.042]], 14, antiqueBrass), [0, 0.912, -0.180], 0, -0.45));
    meshes.push(put(lathe([[0.001, 0], [0.022, 0.002], [0.023, 0.012], [0.001, 0.014]], 12, hole, { squash: 0.7 }), [0, 0.916, -0.155], 0, 1.0));
    for (const sx of [-1, 1]) {
      meshes.push(put(lathe([[0.001, -0.009], [0.009, 0], [0.001, 0.009]], 10, brass), [sx * 0.016, 0.946, -0.172]));
    }

    // ---- 6. Twin curved arched brass bridges (puentes) on left & right (x = ±0.155, z = -0.02)
    for (const bx of [-0.155, 0.155]) {
      const segs = 8, rx = 0.042, ry = 0.068;
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI;
        const a1 = ((i + 1) / segs) * Math.PI;
        meshes.push(rod(
          [bx - Math.cos(a0) * rx, 0.884 + Math.sin(a0) * ry, -0.02],
          [bx - Math.cos(a1) * rx, 0.884 + Math.sin(a1) * ry, -0.02],
          0.0085, brass, 8,
        ));
      }
      // Small decorative brass finial knob on top of each arch
      meshes.push(put(lathe([[0.001, 0], [0.011, 0.008], [0.011, 0.016], [0.001, 0.022]], 10, brass), [bx, 0.952, -0.02]));
    }

    // ---- 7. Authentic 4-blade brass molino (pinwheel spinner) at (0, 0.88, 0.145)
    meshes.push(rod([-0.046, 0.884, 0.145], [-0.046, 0.956, 0.145], 0.007, antiqueBrass, 8));
    meshes.push(rod([0.046, 0.884, 0.145], [0.046, 0.956, 0.145], 0.007, antiqueBrass, 8));
    meshes.push(rod([-0.052, 0.942, 0.145], [0.052, 0.942, 0.145], 0.0055, brass, 8));
    for (let b = 0; b < 4; b++) {
      const ang = (b * Math.PI) / 2 + 0.35;
      meshes.push(put(box(0.036, 0.016, 0.003, brass, [0, 0.006, 0]), [0, 0.942, 0.145], 0, ang));
    }

    // ---- 8. Dark recessed brass-rimmed scoring holes inlaid on the wooden deck
    for (const h of SAPO_HOLES) {
      if (h.kind === 'frog' || h.kind === 'ranita') continue;
      meshes.push(put(lathe([[0.001, 0], [h.r, 0], [h.r, 0.007], [0.001, 0.007]], 18, hole), [h.x, 0.882, h.z]));
      meshes.push(put(lathe([[h.r, 0], [h.r + 0.006, 0], [h.r + 0.006, 0.009], [h.r, 0.009]], 18, antiqueBrass), [h.x, 0.882, h.z]));
    }
    return meshes;
  }, 95);
}

/** High-resolution flat wooden tabletop deck sheet with crisp point numbers beneath every hole. */
export function sapoDeckSheet(g: Game, origin: [number, number, number], yaw: number) {
  return vicioSheet(
    g,
    localToWorld(g, origin, yaw, 0, SAPO_TABLE.topY + 0.006, 0),
    yaw,
    0.58,
    0.58,
    (ctx2, w, h) => {
      // Rich varnished cedar wood planks with subtle grain lines
      const grad = ctx2.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#5a2c12');
      grad.addColorStop(0.5, '#6b3617');
      grad.addColorStop(1, '#4a220c');
      ctx2.fillStyle = grad;
      ctx2.fillRect(0, 0, w, h);
      ctx2.strokeStyle = 'rgba(26, 10, 3, 0.38)';
      ctx2.lineWidth = Math.max(1.5, w * 0.004);
      for (let i = 1; i < 6; i++) {
        const px = (w * i) / 6;
        ctx2.beginPath(); ctx2.moveTo(px, 0); ctx2.lineTo(px, h); ctx2.stroke();
      }
      // Inlaid brass-tone border frame
      ctx2.strokeStyle = '#d6a53a';
      ctx2.lineWidth = Math.max(3, w * 0.012);
      ctx2.strokeRect(w * 0.025, h * 0.025, w * 0.95, h * 0.95);

      const toPx = (lx: number, lz: number) => [
        w * (0.5 + lx / 0.58),
        h * (0.5 + lz / 0.58),
      ];
      // Paint dark recessed holes + gold brass rims + crisp point numbers!
      for (const hole of SAPO_HOLES) {
        const [px, py] = toPx(hole.x, hole.z);
        const r = (hole.r / 0.58) * w;
        ctx2.beginPath();
        ctx2.arc(px, py, r, 0, Math.PI * 2);
        ctx2.fillStyle = hole.kind === 'frog' ? '#8c6114' : '#090707';
        ctx2.fill();
        ctx2.strokeStyle = '#e5b842';
        ctx2.lineWidth = Math.max(2, w * 0.007);
        ctx2.stroke();

        // Crisp readable score label right in front of each hole (readable from the thrower's side!)
        const ly = py + r + Math.max(12, h * 0.036);
        ctx2.fillStyle = 'rgba(18, 9, 4, 0.78)';
        const pillW = hole.pts >= 1000 ? w * 0.16 : w * 0.125;
        const pillH = h * 0.056;
        ctx2.fillRect(px - pillW / 2, ly - pillH * 0.76, pillW, pillH);
        ctx2.fillStyle = hole.kind === 'frog' ? '#ffd75e' : '#fff2cf';
        ctx2.font = `800 ${Math.round(h * 0.044)}px system-ui, sans-serif`;
        ctx2.textAlign = 'center';
        ctx2.fillText(String(hole.pts), px, ly);
      }
    },
    { kind: 'matte', res: 400, pitch: -Math.PI / 2 },
  );
}

/** Front drawer numbered fascia plaque showing compartment point values. */
export function sapoDrawerSheet(g: Game, origin: [number, number, number], yaw: number) {
  return vicioSheet(
    g,
    localToWorld(g, origin, yaw, 0, 0.862, 0.319),
    yaw,
    0.54,
    0.044,
    (ctx2, w, h) => {
      ctx2.fillStyle = '#241006';
      ctx2.fillRect(0, 0, w, h);
      ctx2.strokeStyle = '#d4a33b';
      ctx2.lineWidth = 2;
      ctx2.strokeRect(2, 2, w - 4, h - 4);
      const nums = ['300', '250', '1000', '250', '300'];
      ctx2.fillStyle = '#f5cf64';
      ctx2.font = `800 ${Math.round(h * 0.62)}px system-ui, sans-serif`;
      ctx2.textAlign = 'center';
      ctx2.textBaseline = 'middle';
      nums.forEach((n, i) => ctx2.fillText(n, ((i + 0.5) / nums.length) * w, h * 0.54));
    },
    { kind: 'matte', res: 480 },
  );
}

export function brassCoinModel(g: Game) {
  return regModel(g, 'sapo_ficha_v2', M => {
    const brass = M('ficha_brass', [0.94, 0.74, 0.20], 0.18, 0.96);
    const rim = M('ficha_rim', [0.78, 0.58, 0.12], 0.26, 0.92);
    return [
      lathe([[0.001, 0], [0.025, 0], [0.025, 0.0055], [0.001, 0.0055]], 20, brass),
      lathe([[0.021, 0.005], [0.025, 0.005], [0.025, 0.0065], [0.021, 0.0065]], 20, rim),
    ];
  }, 60);
}

export async function runSapo(s: Scr, at: Spot) {
  const g = s.g, c = s.ctx, I = c.input, P: any = c.player, me = s.me;
  requireOnFoot(s, at);

  const origin: [number, number, number] = [at.pos[0], floorAt(c, at.pos[0], at.pos[2], at.pos[1] + 0.8), at.pos[2]];
  const yaw = at.yaw;
  const hostPos = localToWorld(g, origin, yaw, 0.94, 0, 0.28, true);
  const pepe = takeHost(s, V.host.id, hostPos, yawTo(hostPos, me.pos));
  pepe.a.name = V.host.name;

  // Place the carved 3D wooden Sapo cabinet + numbered deck + compartment fascia immediately
  const cab = thing(g, sapoCabinetModel(g), origin, quat.euler([0, 0, 0, 1], yaw, 0, 0), 1);
  const deck = sapoDeckSheet(g, origin, yaw);
  const fascia = sapoDrawerSheet(g, origin, yaw);
  s.f.defer(() => { cab.remove(); deck.remove(); fascia.remove(); });
  addNightLight(s, localToWorld(g, origin, yaw, 0, 2.25, 0.45), 11, [62, 42, 22]);

  const diff = await pickDifficulty(s, V);
  if (diff === -1) return;
  const bet = await pickStake(s, V);

  const sim = new SapoGame(diff, Math.floor(g.time * 1000) + 17);
  let settled = false;
  s.f.defer(() => {
    if (!settled && bet > 0 && sim.thrown === 0) {
      g.economy.add(bet, T('Apuesta devuelta', 'Bet returned'));
    }
  });

  (c.combat as any)?.holster?.(me, true);
  s.f.defer(g.hush(origin, 11));
  P.lock?.('sapo');
  P.puppet?.(true);
  pepe.puppet = true;

  // Attach brass coin into right hand bone (visible while aiming/charging!)
  const coinH = brassCoinModel(g);
  const handCoin = coinH ? (me as unknown as Human).attach?.(coinH, 'grip_r', [0.01, 0.01, 0.032], quat.euler([0, 0, 0, 1], 0, 0.2, 0) as any) : null;

  s.f.defer(() => {
    handCoin?.remove?.();
    const hm = me as unknown as Human;
    hm.ikR = hm.ikL = null;
    (hm as any).ikRq = (hm as any).ikLq = null;
    if (hm.grasp) { hm.grasp[0] = null; hm.grasp[1] = null; }
    me.gait.crouch = 0;
    me.lookAt = null;
    P.puppet?.(false);
    P.unlock?.('sapo');
    pepe.puppet = false;
    me.stop?.(undefined, 0.18);
    pepe.a.stop?.(undefined, 0.18);
    I.clear?.(k => k === 'fwd' || k === 'back' || k === 'left' || k === 'right');
    I.suppressPadUntilUp?.();
  });

  const throwStand = localToWorld(g, origin, yaw, -0.18, 0, SAPO_TABLE.throwZ, true);
  putActor(g, me, throwStand, yaw + Math.PI);
  putActor(g, pepe.a, hostPos, yawTo(hostPos, origin));
  pepe.a.play({ clip: 'm_idle_neutral_02', loop: true, fade: 0.2 });

  // Flying brass coin + glowing golden target ring on the Sapo deck + arc dots
  const coinThing = thing(g, coinH, [0, -900, 0]);
  const aimRing = thing(g, flat(g, 'sapo_aim', [0.98, 0.72, 0.08], 0.72, 1.4), [0, -900, 0], undefined, [0.052, 0.04, 0.052]);
  const arcDots: Thing[] = Array.from({ length: 8 }, () =>
    thing(g, flat(g, 'sapo_dot', [0.95, 0.85, 0.45], 0, 0.9), [0, -900, 0], undefined, [0.014, 0.014, 0.014]),
  );
  const landedCoins: Thing[] = [];
  s.f.defer(() => {
    coinThing.remove();
    aimRing.remove();
    for (const d of arcDots) d.remove();
    for (const t of landedCoins) t.remove();
  });

  // Hero 3/4 angled camera showing carved legs, compartmented drawer, sculpted brass frog, numbered deck, AND Don Pepe
  s.f.defer(s.cine.take());
  s.cine.shot({
    from: () => localToWorld(g, origin, yaw, 0.62, 1.54, 1.82),
    look: () => localToWorld(g, origin, yaw, sim.liveAim.x * 0.22 + 0.04, 0.86, 0.02),
    fov: 42,
    clear: false,
    hand: 0.14,
  });

  // Interactive HUD (keyboard + gamepad + clickable throw/quit buttons)
  injectVicioCss();
  let uiHold = false, uiQuit = false;
  let headTitle!: HTMLElement, headMsg!: HTMLElement, headScore!: HTMLElement, fillEl!: HTMLElement;
  let root: HTMLElement | null = null;
  if (hasDom()) {
    headTitle = el('b', '', g.hud.t(V.short));
    headMsg = el('em', '', '');
    headScore = el('strong', '', '0');
    const zone = el('div', 'gv-zone');
    zone.style.left = '56%';
    zone.style.width = '30%';
    fillEl = el('div', 'gv-fill');
    const bar = el('div', 'gv-bar-wrap', zone, fillEl);
    const throwBtn = el('button', 'gv-btn', g.hud.t(T('Mantener y soltar ficha', 'Hold & release coin'))) as HTMLButtonElement;
    throwBtn.type = 'button';
    throwBtn.onpointerdown = e => { e.preventDefault(); uiHold = true; throwBtn.classList.add('on'); };
    const up = () => { uiHold = false; throwBtn.classList.remove('on'); };
    throwBtn.onpointerup = up;
    throwBtn.onpointercancel = up;
    throwBtn.onpointerleave = up;
    const quitBtn = el('button', 'gv-btn quit', g.hud.t(T('Salir', 'Leave'))) as HTMLButtonElement;
    quitBtn.type = 'button';
    quitBtn.onclick = () => { uiQuit = true; };
    const keys = el(
      'div', 'gv-keys',
      el('span', '', key(g, 'left'), key(g, 'right'), key(g, 'fwd'), key(g, 'back'), g.hud.t(T('Apuntar', 'Aim'))),
      el('span', '', key(g, 'jump'), key(g, 'fire'), g.hud.t(T('Lanzar', 'Toss'))),
      throwBtn,
      quitBtn,
    );
    root = el('div', 'gv-box', el('div', 'gv-head', headTitle, headMsg, headScore), bar, keys);
    g.hud.mini('sapo', root);
    s.f.defer(() => g.hud.mini(null, root!));
  }

  let botActive = false, botHold = false, botAimX = 0, botAimZ = -0.02;
  let quipCount = 0;
  let tossAnimT = 0;

  await s.f.step('sapo', s.f.poll(dt => {
    if (dt <= 0 || g.hud.busy) return;
    if (uiQuit || I.pressed('enter')) throw new Cancelled('left sapo');
    if (g.downReason || me.ragdoll || me !== P.ent) throw new Cancelled('interrupted');

    const aimX = botActive ? clamp((botAimX - sim.aimX) * 5, -1, 1) : clamp(I.axis('left', 'right') + (I.lookX ?? 0) * 1.4, -1, 1);
    const aimZ = botActive ? clamp((sim.aimZ - botAimZ) * 5, -1, 1) : clamp(I.axis('back', 'fwd') - (I.lookY ?? 0) * 1.4, -1, 1);
    const hold = botActive ? botHold : (uiHold || I.held('fire') || I.held('jump') || I.held('use'));

    const events = sim.step(dt, { aimX, aimZ, hold });
    tossAnimT = Math.max(0, tossAnimT - dt);
    for (const ev of events) {
      if (ev.kind === 'throw') {
        tossAnimT = 0.34;
        s.sfx('coin_drop', throwStand, { gain: 0.55, pitch: 1.3 });
      } else if (ev.kind === 'wood') {
        s.sfx('hit_wood', origin, { gain: 0.5, pitch: 1.5 });
      } else if (ev.kind === 'brass') {
        s.sfx('hit_metal_ring', origin, { gain: 0.72, pitch: 1.25 });
        s.sfx('coins', origin, { gain: 0.5 });
      } else if (ev.kind === 'frog') {
        s.sfx('hit_metal_ring', origin, { gain: 0.95, pitch: 1.45 });
        s.sfx('cheer_small', origin, { gain: 0.7 });
        pepe.a.play({ clip: 'cheer', fade: 0.15 });
        speak(s, V.host.name, pickQuip(V.host.quips.good, quipCount++), 2.2);
      } else if (ev.kind === 'score') {
        s.sfx('coin_insert', origin, { gain: 0.7 });
        if ((ev.pts ?? 0) >= 250) {
          pepe.a.play({ clip: 'clap', fade: 0.15 });
          speak(s, V.host.name, pickQuip(V.host.quips.good, quipCount++), 1.9);
        }
      } else if (ev.kind === 'miss') {
        s.sfx('hit_wood', origin, { gain: 0.4, pitch: 0.95 });
        if (sim.thrown % 3 === 0) {
          pepe.a.play({ clip: 'laugh', fade: 0.15 });
          speak(s, V.host.name, pickQuip(V.host.quips.bad, quipCount++), 1.9);
        }
      }
    }

    // Animate player tossing arm smoothly with coin in hand
    const hm = me as unknown as Human;
    const sc = hm.scale ?? 1;
    const showAim = sim.phase === 'aim' || sim.phase === 'charge';
    handCoin?.show?.(showAim);
    const frogWorld = localToWorld(g, origin, yaw, 0, SAPO_TABLE.topY + 0.08, -0.02);
    me.lookAt = frogWorld;
    if (tossAnimT > 0) {
      const u = 1 - tossAnimT / 0.34;
      hm.ikR = ahead(me.pos, me.yaw, (0.28 + 0.30 * Math.sin(u * Math.PI)) * sc, 0.22 * sc, (0.98 + 0.36 * Math.sin(u * Math.PI)) * sc) as any;
      if (hm.grasp) hm.grasp[1] = 'open';
    } else if (sim.phase === 'charge') {
      const pullback = sim.charge * 0.16;
      hm.ikR = ahead(me.pos, me.yaw, (0.24 - pullback) * sc, 0.24 * sc, (1.02 - pullback * 0.5) * sc) as any;
      me.gait.crouch = 0.08 + sim.charge * 0.08;
      if (hm.grasp) hm.grasp[1] = 'fore';
    } else {
      hm.ikR = ahead(me.pos, me.yaw, 0.30 * sc, 0.24 * sc, 1.04 * sc) as any;
      me.gait.crouch = 0.06;
      if (hm.grasp) hm.grasp[1] = 'fore';
    }

    // Update 3D flying coin & aim indicator
    aimRing.show(showAim);
    if (showAim) {
      const a = sim.liveAim;
      aimRing.set(localToWorld(g, origin, yaw, a.x, SAPO_TABLE.topY + 0.015, a.z));
      const arc = sim.previewArc(arcDots.length);
      for (let i = 0; i < arcDots.length; i++) {
        const pt = arc[i + 1];
        arcDots[i].show(sim.phase === 'charge');
        if (pt) arcDots[i].set(localToWorld(g, origin, yaw, pt[0], pt[1], pt[2]));
      }
    } else {
      for (const d of arcDots) d.show(false);
    }

    if (sim.coin && sim.coin.alive) {
      coinThing.show(true);
      coinThing.set(
        localToWorld(g, origin, yaw, sim.coin.x, sim.coin.y, sim.coin.z),
        quat.euler([0, 0, 0, 1], yaw, sim.coin.angle, 0.35),
      );
    } else {
      coinThing.show(false);
    }

    while (landedCoins.length < sim.settled.length) {
      const st = sim.settled[landedCoins.length];
      const t = thing(
        g,
        coinH,
        st.hit ? [0, -900, 0] : localToWorld(g, origin, yaw, st.x, SAPO_TABLE.topY + 0.01, st.z),
      );
      if (st.hit) t.show(false);
      landedCoins.push(t);
    }

    if (root) {
      const windStr = Math.abs(sim.windX) < 0.08
        ? ''
        : ` · ${sim.windX > 0 ? '→' : '←'} ${g.hud.t(T('Brisa', 'Wind'))}`;
      headTitle.textContent = `${g.hud.t(V.short)} · ${sim.left}/${SAPO_TABLE.totalCoins}${windStr}`;
      headScore.textContent = `${sim.score} / ${sim.target}`;
      if (sim.lastLabel) {
        headMsg.textContent = g.hud.t(sim.lastLabel);
        headMsg.dataset.mood = sim.lastPts > 0 ? 'good' : 'bad';
      } else {
        headMsg.textContent = g.hud.t(
          sim.phase === 'charge' ? T('¡Suelta en lo amarillo!', 'Release in the gold zone!') : T('Apunta al sapo y mantén', 'Aim at the frog & hold'),
        );
        headMsg.dataset.mood = '';
      }
      const pct = Math.round(clamp(sim.phase === 'charge' ? sim.charge : 0, 0, 1) * 100);
      fillEl.style.width = `${pct}%`;
      fillEl.className = 'gv-fill' + (sim.releaseQuality > 0.72 && sim.phase === 'charge' ? ' hot' : sim.charge > 0.92 ? ' red' : '');
    }

    return sim.over;
  }, 'sapo'), {
    do: 'script',
    tick: () => {
      botActive = true;
      botAimX = 0;
      botAimZ = -0.02;
      if (sim.phase === 'aim') botHold = true;
      else if (sim.phase === 'charge' && sim.charge >= 0.70) botHold = false;
    },
  });

  settled = true;
  await settleMatch(s, V, {
    diff,
    bet,
    won: sim.won,
    medal: sim.medal,
    score: sim.score,
    cardTitle: T(`${sim.score} puntos en Sapo`, `${sim.score} pts at Sapo`),
    cardSub: sim.won
      ? T(`${sim.frogs} sapo(s) · Meta ${sim.target}`, `${sim.frogs} frog(s) · Target ${sim.target}`)
      : T(`Meta: ${sim.target} pts`, `Target: ${sim.target} pts`),
  });
}

export const sapoAct = (_g: Game): ActDef => ({
  id: V.id,
  kind: V.kind,
  title: V.title,
  desc: V.desc,
  icon: V.icon,
  label: V.label,
  mark: true,
  r: 2.3,
  total: 3,
  hours: V.hours,
  closed: V.closed,
  host: { id: V.host.id, at: [0.35, 0.9], turn: Math.PI, clip: V.host.idle },
  spots: g => [{ id: 'figari', pos: [V.pos[0], floorAt(g.ctx, V.pos[0], V.pos[2], 60), V.pos[2]], yaw: V.yaw, mark: true }],
  done: g => medalOf(g, V.id),
  best: g => {
    const b = g.acts.best[V.id];
    const m = medalOf(g, V.id);
    if (b === undefined) return undefined;
    return m ? T(`${MEDAL[m].es} · ${b} pts`, `${MEDAL[m].en} · ${b} pts`) : T(`${b} pts`, `${b} pts`);
  },
  run: runSapo,
});
