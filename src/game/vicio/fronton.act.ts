// Desktop 3D PALETA FRONTÓN activity (Peruvian wall-paddle sport invented in Lima in 1945).
// Played on the public paved concrete court of Complejo Deportivo Municipal "Chino Vásquez"
// (tg_area_rec OSM way/359674190). Because Miraflores' only permanent frontón
// sits inside private Club Waikiki, Don Lucho rolls out a clearly mobile wheeled training wall on
// galvanized steel A-frames & sandbag ballast that is removed immediately after the match.
// Real contoured wooden paletas are attached directly to the hand bones (grip_r & grip_l) with dynamic
// IK arm swings, athletic ready stance, footwork, and visible ball + ground shadow.
import type { Actor } from '../../core/types';
import type { Human } from '../../actors/human';
import type { Game } from '../game';
import type { ActDef, Spot } from '../acts';
import type { Scr } from '../script';
import { Cancelled } from '../flow';
import { T, ahead, floorAt, yawTo } from '../util';
import { clamp, lerp, quat } from '../../core/math';
import { el, hasDom, key } from '../minis';
import { box, lathe, put, rod } from '../dressing';
import { ball, flat, thing } from '../acts/shapes';
import type { MeshData } from '../../gfx/scene';
import { MEDAL, medalOf } from '../acts/common';
import { VICIO_VENUES } from './venues';
import { FRONTON_COURT, FrontonGame, type FrontonShot } from './fronton.core';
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
} from './kit';

const V = VICIO_VENUES.fronton;

/**
 * Unmistakably mobile folding training frontón wall:
 * - 4 modular bolted marine-plywood/composite rebound panels inside a dark galvanized steel tube frame
 * - Visible vertical panel seams, rear diagonal steel A-frame struts, locking rubber caster wheels,
 *   and heavy canvas ballast sandbags on the base skids
 * - Bolted red steel chapa fault strip along the bottom 0.60 m + temporary white chalk tape court lines
 */
export function mobileFrontonWallModel(g: Game) {
  return regModel(g, 'fronton_mobile_wall_v2', M => {
    const panel = M('fr_panel', [0.80, 0.77, 0.70], 0.72);
    const steel = M('fr_steel', [0.36, 0.39, 0.41], 0.34, 0.84);
    const darkSteel = M('fr_dark_steel', [0.14, 0.17, 0.19], 0.42, 0.72);
    const chapa = M('fr_chapa', [0.76, 0.11, 0.08], 0.32, 0.58);
    const wheel = M('fr_rubber', [0.04, 0.042, 0.046], 0.85);
    const bag = M('fr_sandbag', [0.64, 0.54, 0.38], 0.92);
    const tape = M('fr_tape', [0.95, 0.95, 0.92], 0.75);

    const hw = FRONTON_COURT.hw, hh = FRONTON_COURT.wallH, ch = FRONTON_COURT.chapaH, dp = FRONTON_COURT.depth;
    const panels = 4;
    const pw = (hw * 2) / panels;
    const meshes: MeshData[] = [];

    // 4 distinct modular rebound panels with visible narrow joints & dark steel frame mullions
    for (let i = 0; i < panels; i++) {
      const cx = -hw + (i + 0.5) * pw;
      const halfP = pw * 0.5 - 0.035;
      // Upper rebound panel above chapa
      meshes.push(box(halfP, (hh - ch) / 2, 0.032, panel, [cx, ch, -0.05]));
      // Horizontal steel stiffening battens across the back of each panel
      meshes.push(box(halfP + 0.03, 0.035, 0.035, darkSteel, [cx, 1.55, -0.115]));
      meshes.push(box(halfP + 0.03, 0.035, 0.035, darkSteel, [cx, 3.15, -0.115]));
      meshes.push(box(halfP + 0.03, 0.035, 0.035, darkSteel, [cx, hh - 0.07, -0.115]));
    }

    // Bolted red steel chapa strip along bottom 0.60 m with steel clamping bolts
    meshes.push(box(hw, ch / 2, 0.022, chapa, [0, 0.09, -0.004]));
    meshes.push(box(hw + 0.08, 0.045, 0.05, darkSteel, [0, 0.09, -0.06]));
    meshes.push(box(hw + 0.08, 0.045, 0.05, darkSteel, [0, hh, -0.06]));

    // 5 vertical galvanized steel A-frame trusses with rear struts, wheel skids, locking casters, and ballast sandbags
    for (let i = 0; i <= panels; i++) {
      const x = -hw + i * pw;
      // Front vertical post (lifted 0.09 m off concrete so caster wheels & daylight are visible underneath!)
      meshes.push(rod([x, 0.09, -0.08], [x, hh + 0.08, -0.08], 0.042, steel, 10));
      // Base horizontal steel outrigger skid (extends forward 0.42 m and backward 1.55 m)
      meshes.push(rod([x, 0.13, 0.40], [x, 0.13, -1.58], 0.038, darkSteel, 10));
      // Diagonal front gusset brace on outer posts so mobile feet read cleanly even from the front camera!
      if (i === 0 || i === panels) {
        const sgn = i === 0 ? -1 : 1;
        meshes.push(rod([x + sgn * 0.02, 0.13, 0.36], [x + sgn * 0.02, 1.15, -0.08], 0.028, steel, 8));
        // Side outrigger stabilizer foot + caster
        meshes.push(rod([x, 0.13, -0.08], [x + sgn * 0.52, 0.13, -0.08], 0.035, darkSteel, 8));
        meshes.push(rod([x + sgn * 0.48, 0.13, -0.08], [x, 1.35, -0.08], 0.026, steel, 8));
        // Caster wheel under side outrigger
        meshes.push(put(lathe([[0.001, 0], [0.062, 0], [0.062, 0.04], [0.001, 0.04]], 14, wheel), [x + sgn * 0.48, 0.065, -0.08], 0, 0, Math.PI / 2));
        meshes.push(box(0.026, 0.04, 0.032, steel, [x + sgn * 0.48, 0.065, -0.08]));
      }
      // Tall rear A-frame diagonal struts supporting the 5m rebound panels
      meshes.push(rod([x, 0.13, -1.52], [x, 3.85, -0.10], 0.036, steel, 10));
      meshes.push(rod([x, 0.13, -0.82], [x, 1.95, -0.10], 0.026, steel, 8));
      // Swivel rubber caster wheels at front and rear of every skid
      for (const cz of [0.34, -1.48]) {
        meshes.push(put(lathe([[0.001, 0], [0.062, 0], [0.062, 0.042], [0.001, 0.042]], 14, wheel), [x - 0.021, 0.062, cz], 0, 0, Math.PI / 2));
        meshes.push(box(0.028, 0.045, 0.035, steel, [x, 0.06, cz]));
      }
      // Heavy canvas sandbag ballast weights resting across rear skids
      meshes.push(put(lathe([[0.001, 0], [0.11, 0.03], [0.13, 0.11], [0.12, 0.28], [0.10, 0.36], [0.001, 0.39]], 12, bag, { squash: 0.65 }), [x - 0.19, 0.16, -1.18], 0, 0, -Math.PI / 2));
      // Bolt heads along red chapa clamping strip
      meshes.push(box(0.022, 0.022, 0.015, steel, [x, 0.18, 0.024]));
      meshes.push(box(0.022, 0.022, 0.015, steel, [x, 0.58, 0.024]));
    }

    // Rear horizontal crossbar connecting all 5 A-frame skids
    meshes.push(rod([-hw, 0.14, -1.20], [hw, 0.14, -1.20], 0.03, darkSteel, 10));
    meshes.push(rod([-hw, 1.95, -0.78], [hw, 1.95, -0.78], 0.024, steel, 8));

    // Temporary white court tape lines on the concrete floor (removed when match finishes)
    meshes.push(box(0.045, 0.004, dp / 2, tape, [-hw, 0.008, dp / 2]));
    meshes.push(box(0.045, 0.004, dp / 2, tape, [hw, 0.008, dp / 2]));
    meshes.push(box(hw, 0.004, 0.045, tape, [0, 0.008, dp]));
    meshes.push(box(hw, 0.004, 0.038, tape, [0, 0.008, FRONTON_COURT.serveZ]));
    meshes.push(box(0.038, 0.004, (dp - FRONTON_COURT.serveZ) / 2, tape, [0, 0.008, (dp + FRONTON_COURT.serveZ) / 2]));

    return meshes;
  }, 160);
}

/**
 * Contoured Peruvian wooden Paleta Frontón (~46 cm total length, 20.5 cm wide, 1.9 cm thick).
 * Built in grip_r / grip_l socket coordinates:
 * - +Y runs out the thumb side of the fist along the handle and blade
 * - Blade striking faces lie parallel to the YZ plane (normal along ±X = palm direction)
 * - Sculpted elliptical hardwood blade with beveled edge, laminated trim, ergonomic wrapped grip, and butt cap
 */
export function paletaModel(g: Game, woodRgb: [number, number, number], stripeRgb: [number, number, number], id: string) {
  return regModel(g, 'paleta_v2_' + id, M => {
    const wood = M('pal_wood_' + id, woodRgb, 0.34, 0.04, { clearcoat: 0.45 });
    const edge = M('pal_edge_' + id, [woodRgb[0] * 0.62, woodRgb[1] * 0.56, woodRgb[2] * 0.50], 0.42);
    const stripe = M('pal_stripe_' + id, stripeRgb, 0.38);
    const grip = M('pal_grip_' + id, [0.04, 0.045, 0.052], 0.82);
    const band = M('pal_band_' + id, [0.85, 0.64, 0.16], 0.3, 0.8);

    // Smooth teardrop/oval beveled wooden blade mesh (width along Z, thickness along X, length along Y: 0.135..0.415)
    const buildBlade = (mat: number, y0: number, y1: number, rxMax: number, rzMax: number): MeshData => {
      const N = 16, K = 24;
      const pos: number[] = [], nrm: number[] = [], uv: number[] = [], idx: number[] = [];
      for (let i = 0; i <= N; i++) {
        const u = i / N;
        const y = lerp(y0, y1, u);
        // Teardrop outline: tapered throat at u=0..0.28, wide rounded upper oval at u=0.58..0.85, rounded tip at u=1
        const wShape = u < 0.02
          ? 0.01
          : u > 0.98
            ? 0.01
            : Math.sin(Math.pow(u, 0.72) * Math.PI);
        const rz = Math.max(0.002, rzMax * (0.22 + 0.78 * wShape) * (u > 0.94 ? (1 - u) / 0.06 : 1));
        const rx = Math.max(0.002, rxMax * Math.pow(Math.sin(Math.max(0.02, Math.min(0.98, u)) * Math.PI), 0.22));
        for (let k = 0; k <= K; k++) {
          const a = (k / K) * Math.PI * 2;
          const s = Math.sin(a), c = Math.cos(a);
          // Slightly flatter striking faces with rounded bevel along the rim
          const sx = Math.sign(s) * Math.pow(Math.abs(s), 0.68);
          const x = sx * rx;
          const z = c * rz;
          pos.push(x, y, z);
          const nx = s / rx, nz = c / rz;
          const ny = u < 0.08 ? -0.4 : u > 0.92 ? 0.6 : 0;
          const nl = Math.hypot(nx, ny, nz) || 1;
          nrm.push(nx / nl, ny / nl, nz / nl);
          uv.push(k / K, u);
        }
      }
      for (let i = 0; i < N; i++) {
        for (let k = 0; k < K; k++) {
          const a = i * (K + 1) + k, b = a + K + 1;
          idx.push(a, a + 1, b, b, a + 1, b + 1);
        }
      }
      return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), uv: new Float32Array(uv), idx: new Uint32Array(idx), mat };
    };

    const meshes: MeshData[] = [
      // Butt cap at bottom of grip
      lathe([[0.001, -0.068], [0.021, -0.066], [0.022, -0.056], [0.017, -0.050], [0.001, -0.050]], 14, grip, { squash: 1.24 }),
      // Ribbed black wrapped leather handle centered right in the closed fist (y = -0.052..0.088)
      lathe([[0.016, -0.052], [0.0155, -0.01], [0.016, 0.04], [0.0175, 0.088]], 16, grip, { squash: 1.25 }),
      // Grip collar tape band
      lathe([[0.0175, 0.086], [0.0185, 0.090], [0.0185, 0.100], [0.0175, 0.102]], 16, band, { squash: 1.25 }),
      // Tapered hardwood neck joining grip to blade
      lathe([[0.0165, 0.098], [0.015, 0.125], [0.012, 0.155], [0.0095, 0.180]], 16, edge, { squash: 1.55 }),
      // Main sculpted beveled wooden blade (~20.5 cm wide, ~1.9 cm thick, length y = 0.135..0.415)
      buildBlade(wood, 0.135, 0.415, 0.0098, 0.104),
      // Painted Lima club accent stripe across upper blade (slightly proud on both faces)
      box(0.0108, 0.022, 0.088, stripe, [0, 0.305, 0]),
    ];
    return meshes;
  }, 90);
}

/** Drive athletic ready stance, turning toward ball, footwork gait, and dynamic forehand/backhand IK swing. */
export function poseFrontonPlayer(
  a: Actor,
  side: 'r' | 'l',
  ballWorld: [number, number, number],
  vx: number,
  vz: number,
  swingT: number,
  lastShot: FrontonShot,
  readyToHit: boolean,
) {
  const h = a as unknown as Human;
  const sc = h.scale ?? 1;
  const sgn = side === 'r' ? -1 : 1; // local() X axis: +X is actor's left, -X is actor's right!
  const local = (x: number, y: number, z: number) => ahead(a.pos, a.yaw, z, -x, y) as [number, number, number];
  const rot = (dy: number, dp: number, dr: number) => quat.euler([0, 0, 0, 1], a.yaw + dy, dp, dr);

  // Real directional footwork gait from court movement velocity
  const sinY = Math.sin(a.yaw), cosY = Math.cos(a.yaw);
  a.gait.speed = clamp(vx * sinY + vz * cosY, -4.5, 4.5);
  a.gait.strafe = clamp(-(vx * cosY - vz * sinY), -4.5, 4.5);

  const swinging = swingT > 0.005;
  const u = swinging ? clamp(1 - swingT / 0.32, 0, 1) : 0; // 0 = start coil, 0.45 = impact, 1 = follow-through
  const speedMag = Math.hypot(vx, vz);
  // Athletic knees-bent ready crouch (deeper during low drop-shots or anticipating return)
  a.gait.crouch = swinging
    ? (lastShot === 'drop' ? 0.30 : 0.22)
    : readyToHit ? 0.24 : (speedMag > 0.4 ? 0.16 : 0.20);
  a.lookAt = ballWorld;

  let hx: number, hy: number, hz: number;
  let dy: number, dp: number, dr: number;
  let ox: number, oy: number, oz: number;

  if (swinging) {
    // 3-phase authentic Paleta Frontón swing: coil back -> whip through strike zone -> high follow-through
    const isSmash = lastShot === 'smash';
    const isDrop = lastShot === 'drop';
    if (u < 0.25) {
      const k = u / 0.25;
      hx = sgn * lerp(0.32, 0.48, k);
      hy = isSmash ? lerp(1.06, 1.48, k) : lerp(0.98, 0.88, k);
      hz = lerp(0.26, -0.14, k);
      dy = sgn * lerp(0.25, 1.05, k);
      dp = isSmash ? lerp(0.15, -0.55, k) : lerp(0.22, 0.38, k);
      dr = sgn * lerp(-0.18, -0.55, k);
    } else if (u < 0.62) {
      const k = (u - 0.25) / 0.37;
      const e = k * k * (3 - 2 * k);
      hx = sgn * lerp(0.48, -0.14, e);
      hy = isSmash ? lerp(1.48, 1.18, e) : isDrop ? lerp(0.88, 0.92, e) : lerp(0.88, 1.08, e);
      hz = lerp(-0.14, 0.56, e);
      dy = sgn * lerp(1.05, -0.55, e);
      dp = isSmash ? lerp(-0.55, 0.48, e) : lerp(0.38, 0.08, e);
      dr = sgn * lerp(-0.55, 0.38, e);
    } else {
      const k = (u - 0.62) / 0.38;
      const e = k * k * (3 - 2 * k);
      hx = sgn * lerp(-0.14, -0.26, e);
      hy = isSmash ? lerp(1.18, 1.32, e) : lerp(1.08, 1.34, e);
      hz = lerp(0.56, 0.34, e);
      dy = sgn * lerp(-0.55, -0.92, e);
      dp = lerp(0.08, -0.35, e);
      dr = sgn * lerp(0.38, 0.62, e);
    }
    // Off-hand pulls back naturally for rotational balance during stroke
    ox = -sgn * lerp(0.26, 0.42, Math.sin(u * Math.PI));
    oy = 1.02 + 0.14 * Math.sin(u * Math.PI);
    oz = lerp(0.32, 0.06, Math.sin(u * Math.PI));
  } else {
    // Live athletic ready stance: knees bent, paddle held out forward-side ready to strike, off-hand poised
    const bob = Math.sin(performance.now() * 0.005 + (side === 'l' ? 1.7 : 0)) * 0.025;
    hx = sgn * 0.34;
    hy = (readyToHit ? 1.00 : 0.96) + bob;
    hz = 0.36;
    dy = sgn * 0.28;
    dp = 0.16;
    dr = sgn * -0.22;
    ox = -sgn * 0.28;
    oy = 1.02 - bob * 0.6;
    oz = 0.34;
  }

  const pMain = local(hx * sc, hy * sc, hz * sc);
  const qMain = rot(dy, dp, dr);
  const pOff = local(ox * sc, oy * sc, oz * sc);
  const qOff = rot(-sgn * 0.35, 0.32, -sgn * 0.25);

  if (side === 'r') {
    h.ikR = pMain;
    (h as any).ikRq = qMain;
    h.ikL = pOff;
    (h as any).ikLq = qOff;
    if (h.grasp) { h.grasp[0] = 'open'; h.grasp[1] = 'handle'; }
  } else {
    h.ikL = pMain;
    (h as any).ikLq = qMain;
    h.ikR = pOff;
    (h as any).ikRq = qOff;
    if (h.grasp) { h.grasp[0] = 'handle'; h.grasp[1] = 'open'; }
  }
}

function clearAthletePose(a: Actor) {
  const h = a as unknown as Human;
  h.ikL = h.ikR = null;
  (h as any).ikLq = (h as any).ikRq = null;
  if (h.grasp) { h.grasp[0] = null; h.grasp[1] = null; }
  a.gait.speed = a.gait.strafe = a.gait.crouch = 0;
  a.lookAt = null;
}

export async function runFronton(s: Scr, at: Spot) {
  const g = s.g, c = s.ctx, I = c.input, P: any = c.player, me = s.me;
  requireOnFoot(s, at);

  const courtY = floorAt(c, at.pos[0], at.pos[2], at.pos[1] + 1.0);
  const yaw = at.yaw;
  // Place Don Lucho's mobile wheeled training wall 6.2 m north of the start spot (clear of both futsal goals on the 25m concrete court)
  const wallOrigin = localToWorld(g, [at.pos[0], courtY, at.pos[2]], yaw, 0, 0, -6.2, true);
  const hostPos = localToWorld(g, wallOrigin, yaw, 1.8, 0, 5.8, true);
  const lucho = takeHost(s, V.host.id, hostPos, yawTo(hostPos, me.pos));
  lucho.a.name = V.host.name;

  // Mobile training wall (exists ONLY for this match and is rolled away cleanly on exit)
  const wallThing = thing(g, mobileFrontonWallModel(g), wallOrigin, quat.euler([0, 0, 0, 1], yaw, 0, 0), 1);
  // Crisp visible dark rubber ball with warm rim contrast + ground contact shadow disc
  const rubberBall = thing(
    g,
    ball(g, 'fronton_ball_v2', [0.06, 0.07, 0.08], 0.24, 0.1),
    localToWorld(g, wallOrigin, yaw, 0, 1.0, 5.5),
    undefined,
    0.056,
  );
  const ballShadow = thing(
    g,
    flat(g, 'fronton_ball_shadow', [0.015, 0.018, 0.02], 0),
    [0, -900, 0],
    undefined,
    [0.095, 0.01, 0.095],
  );
  const bounceRing = thing(
    g,
    flat(g, 'fronton_ring', [0.96, 0.70, 0.08], 0.72, 1.5),
    [0, -900, 0],
    undefined,
    [0.46, 0.03, 0.46],
  );

  // Attach real wooden paletas directly into the hand bones (grip_r for player, grip_l for Don Lucho "El Zurdo")
  const myPaletaH = paletaModel(g, [0.76, 0.46, 0.17], [0.84, 0.18, 0.12], 'me');
  const hisPaletaH = paletaModel(g, [0.68, 0.44, 0.20], [0.12, 0.36, 0.62], 'lucho');
  const gripQ = quat.euler([0, 0, 0, 1], 0, 0.18, 0) as any;
  const hisAtt = hisPaletaH ? (lucho.a as unknown as Human).attach?.(hisPaletaH, 'grip_l', [0, 0, 0], gripQ) : null;
  let myAtt: any = null;

  s.f.defer(() => {
    wallThing.remove();
    rubberBall.remove();
    ballShadow.remove();
    bounceRing.remove();
    myAtt?.remove?.();
    hisAtt?.remove?.();
  });
  addNightLight(s, localToWorld(g, wallOrigin, yaw, 0, 5.6, 4.5), 22, [60, 56, 46]);

  const diff = await pickDifficulty(s, V);
  if (diff === -1) return;
  const bet = await pickStake(s, V);

  const backGroundY = localToWorld(g, wallOrigin, yaw, 0, 0, FRONTON_COURT.depth, true)[1];
  const sim = new FrontonGame(diff, Math.floor(g.time * 1000) + 45);
  let settled = false;
  s.f.defer(() => {
    if (!settled && bet > 0 && sim.meScore === 0 && sim.rivalScore === 0 && sim.rally === 0) {
      g.economy.add(bet, T('Apuesta devuelta', 'Bet returned'));
    }
  });

  (c.combat as any)?.holster?.(me, true);
  if (myPaletaH) myAtt = (me as unknown as Human).attach?.(myPaletaH, 'grip_r', [0, 0, 0], gripQ);
  s.f.defer(g.hush(wallOrigin, 16));
  P.lock?.('fronton');
  P.puppet?.(true);
  lucho.puppet = true;
  s.f.defer(() => {
    clearAthletePose(me);
    clearAthletePose(lucho.a);
    P.puppet?.(false);
    P.unlock?.('fronton');
    lucho.puppet = false;
    me.stop?.(undefined, 0.18);
    lucho.a.stop?.(undefined, 0.18);
    I.clear?.(k => k === 'fwd' || k === 'back' || k === 'left' || k === 'right');
    I.suppressPadUntilUp?.();
  });

  s.f.defer(s.cine.take());
  s.cine.shot({
    from: () => localToWorld(g, wallOrigin, yaw, sim.me.x * 0.22 + 0.65, 3.65, FRONTON_COURT.depth + 3.6),
    look: () => localToWorld(g, wallOrigin, yaw, sim.ball.x * 0.18, 1.55, 2.5),
    fov: 48,
    clear: false,
    hand: 0.16,
  });

  // HUD: score + rally + 3 shot buttons (Drive / Dejadita / Mate) + keyboard/gamepad glyphs
  injectVicioCss();
  let uiShot: FrontonShot | null = null, uiQuit = false;
  let headTitle!: HTMLElement, headMsg!: HTMLElement, headScore!: HTMLElement;
  let root: HTMLElement | null = null;
  if (hasDom()) {
    headTitle = el('b', '', g.hud.t(V.short));
    headMsg = el('em', '', g.hud.t(T('Saca con Espacio o Clic', 'Serve with Space or Click')));
    headScore = el('strong', '', '0 – 0');

    const mkBtn = (shot: FrontonShot, label: string) => {
      const b = el('button', 'gv-btn', label) as HTMLButtonElement;
      b.type = 'button';
      b.onpointerdown = e => { e.preventDefault(); uiShot = shot; b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 120); };
      return b;
    };
    const quitBtn = el('button', 'gv-btn quit', g.hud.t(T('Salir', 'Leave'))) as HTMLButtonElement;
    quitBtn.type = 'button';
    quitBtn.onclick = () => { uiQuit = true; };

    const keys = el(
      'div', 'gv-keys',
      el('span', '', key(g, 'left'), key(g, 'right'), key(g, 'fwd'), key(g, 'back'), g.hud.t(T('Moverse', 'Move'))),
      mkBtn('drive', g.hud.t(T('Drive (Espacio)', 'Drive (Space)'))),
      mkBtn('drop', g.hud.t(T('Dejadita (E)', 'Drop (E)'))),
      mkBtn('smash', g.hud.t(T('Mate (Q)', 'Smash (Q)'))),
      quitBtn,
    );
    root = el('div', 'gv-box', el('div', 'gv-head', headTitle, headMsg, headScore), keys);
    g.hud.mini('fronton', root);
    s.f.defer(() => g.hud.mini(null, root!));
  }

  let botActive = false, botMx = 0, botMz = 0, botShot: FrontonShot | null = null;
  let quipN = 0;
  let prevMeX = sim.me.x, prevMeZ = sim.me.z;
  let prevHisX = sim.rival.x, prevHisZ = sim.rival.z;
  let myYaw = yaw + Math.PI, hisYaw = yaw + Math.PI;

  await s.f.step('fronton', s.f.poll(dt => {
    if (dt <= 0 || g.hud.busy) return;
    if (uiQuit || I.pressed('enter')) throw new Cancelled('left fronton');
    if (g.downReason || me.ragdoll || me !== P.ent) throw new Cancelled('interrupted');

    const mx = botActive ? botMx : I.axis('left', 'right');
    const mz = botActive ? botMz : I.axis('back', 'fwd');
    let shot: FrontonShot | null = botActive ? botShot : uiShot;
    uiShot = null;
    botShot = null;
    if (!botActive && !shot) {
      if (I.pressed('melee') || I.pressed('sprint')) shot = 'smash';
      else if (I.pressed('use')) shot = 'drop';
      else if (I.pressed('jump') || I.pressed('fire')) shot = 'drive';
    }

    const events = sim.step(dt, { mx, mz, shot });
    for (const ev of events) {
      if (ev.kind === 'hit_me') {
        s.sfx('hit_wood', localToWorld(g, wallOrigin, yaw, sim.me.x, 1.0, sim.me.z), { gain: 0.72, pitch: ev.shot === 'smash' ? 1.3 : ev.shot === 'drop' ? 0.85 : 1.05 });
      } else if (ev.kind === 'hit_rival') {
        s.sfx('hit_wood', localToWorld(g, wallOrigin, yaw, sim.rival.x, 1.0, sim.rival.z), { gain: 0.65, pitch: 0.96 });
      } else if (ev.kind === 'wall') {
        s.sfx('hit_concrete', localToWorld(g, wallOrigin, yaw, sim.ball.x, sim.ball.y, 0.1), { gain: 0.6, pitch: 1.35 });
      } else if (ev.kind === 'chapa') {
        s.sfx('hit_metal_ring', localToWorld(g, wallOrigin, yaw, sim.ball.x, 0.4, 0.1), { gain: 0.95, pitch: 1.1 });
      } else if (ev.kind === 'bounce') {
        s.sfx('ball_bounce', localToWorld(g, wallOrigin, yaw, sim.ball.x, 0.1, sim.ball.z), { gain: 0.45, pitch: 1.45 });
      } else if (ev.kind === 'point_me') {
        s.sfx('cheer_small', wallOrigin, { gain: 0.55 });
        if ((sim.meScore + sim.rivalScore) % 2 === 1) speak(s, V.host.name, pickQuip(V.host.quips.good, quipN++), 1.9);
      } else if (ev.kind === 'point_rival') {
        speak(s, V.host.name, pickQuip(V.host.quips.bad, quipN++), 1.9);
      }
    }

    // Compute world velocity & natural body orientation facing the ball/wall
    const myPos = localToWorld(g, wallOrigin, yaw, sim.me.x, 0, sim.me.z, true);
    const hisPos = localToWorld(g, wallOrigin, yaw, sim.rival.x, 0, sim.rival.z, true);
    const ballBaseY = wallOrigin[1] + (backGroundY - wallOrigin[1]) * clamp(sim.ball.z / FRONTON_COURT.depth, 0, 1);
    const ballRaw = localToWorld(g, wallOrigin, yaw, sim.ball.x, 0, sim.ball.z, false);
    const ballWorld: [number, number, number] = [ballRaw[0], ballBaseY + sim.ball.y, ballRaw[2]];

    const invDt = 1 / Math.max(dt, 0.004);
    const myLocalVx = (sim.me.x - prevMeX) * invDt;
    const myLocalVz = (sim.me.z - prevMeZ) * invDt;
    const hisLocalVx = (sim.rival.x - prevHisX) * invDt;
    const hisLocalVz = (sim.rival.z - prevHisZ) * invDt;
    prevMeX = sim.me.x; prevMeZ = sim.me.z;
    prevHisX = sim.rival.x; prevHisZ = sim.rival.z;

    const sinY = Math.sin(yaw), cosY = Math.cos(yaw);
    const myVx = sinY * myLocalVz + cosY * myLocalVx;
    const myVz = cosY * myLocalVz - sinY * myLocalVx;
    const hisVx = sinY * hisLocalVz + cosY * hisLocalVx;
    const hisVz = cosY * hisLocalVz - sinY * hisLocalVx;

    // Smooth athletic turning toward ball + torso coil/follow-through during stroke
    const baseWallYaw = yaw + Math.PI;
    const toBallMe = yawTo(myPos, ballWorld);
    const toBallHis = yawTo(hisPos, ballWorld);
    const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    const mySwingTwist = sim.me.swingT > 0 ? Math.sin((1 - sim.me.swingT / 0.32) * Math.PI * 1.4 - 0.5) * 0.42 : 0;
    const hisSwingTwist = sim.rival.swingT > 0 ? -Math.sin((1 - sim.rival.swingT / 0.32) * Math.PI * 1.4 - 0.5) * 0.42 : 0;
    const targetMyYaw = baseWallYaw + clamp(wrap(toBallMe - baseWallYaw), -0.65, 0.65) + mySwingTwist;
    const targetHisYaw = baseWallYaw + clamp(wrap(toBallHis - baseWallYaw), -0.65, 0.65) + hisSwingTwist;
    myYaw += wrap(targetMyYaw - myYaw) * Math.min(1, dt * 11);
    hisYaw += wrap(targetHisYaw - hisYaw) * Math.min(1, dt * 11);

    putActor(g, me, myPos, myYaw);
    putActor(g, lucho.a, hisPos, hisYaw);
    poseFrontonPlayer(me, 'r', ballWorld, myVx, myVz, sim.me.swingT, sim.me.lastShot, sim.hitter === 0);
    poseFrontonPlayer(lucho.a, 'l', ballWorld, hisVx, hisVz, sim.rival.swingT, sim.rival.lastShot, sim.hitter === 1);

    // Update rubber ball + crisp ground shadow scaling smoothly with height
    rubberBall.set(ballWorld);
    const shadowR = clamp(0.115 - sim.ball.y * 0.016, 0.048, 0.115);
    ballShadow.show(true);
    ballShadow.set(localToWorld(g, wallOrigin, yaw, sim.ball.x, 0.014, sim.ball.z, true), undefined, [shadowR, 0.01, shadowR]);

    const showRing = sim.phase === 'rally' && sim.hitter === 0 && !!sim.landing;
    bounceRing.show(showRing);
    if (showRing && sim.landing) {
      bounceRing.set(localToWorld(g, wallOrigin, yaw, sim.landing.x, 0.02, sim.landing.z, true));
    }

    if (root) {
      headTitle.textContent = `${g.hud.t(V.short)} · ${g.hud.t(T(`Peloteo ${sim.rally}`, `Rally ${sim.rally}`))}`;
      headScore.textContent = `${sim.meScore} – ${sim.rivalScore}`;
      if (sim.phase === 'serve') {
        headMsg.textContent = g.hud.t(
          sim.server === 0 ? T('Tu saque · Espacio / Clic', 'Your serve · Space / Click') : T('Saca don Lucho…', 'Don Lucho serving…'),
        );
        headMsg.dataset.mood = '';
      } else if (sim.phase === 'pause' && sim.lastCall) {
        headMsg.textContent = g.hud.t(sim.lastCall);
        headMsg.dataset.mood = sim.events.some(e => e.kind === 'point_me') ? 'good' : 'bad';
      } else if (sim.canStrike) {
        headMsg.textContent = g.hud.t(T('¡PEGA AHORA!', 'STRIKE NOW!'));
        headMsg.dataset.mood = 'good';
      } else {
        headMsg.textContent = g.hud.t(sim.hitter === 0 ? T('Corre al aro dorado', 'Move to the gold ring') : T('Turno de don Lucho', 'Don Lucho’s return'));
        headMsg.dataset.mood = '';
      }
    }

    return sim.over;
  }, 'fronton'), {
    do: 'script',
    tick: () => {
      botActive = true;
      if (sim.phase === 'serve' && sim.server === 0) {
        botMx = 0; botMz = 0; botShot = 'drive';
        return;
      }
      if (sim.hitter === 0 && sim.landing) {
        botMx = clamp((sim.landing.x - sim.me.x) * 2.2, -1, 1);
        botMz = clamp((sim.me.z - sim.landing.z) * 2.2, -1, 1);
      } else {
        botMx = clamp((0 - sim.me.x) * 1.2, -1, 1);
        botMz = clamp((sim.me.z - 5.8) * 1.2, -1, 1);
      }
      if (sim.canStrike) botShot = sim.rally % 3 === 2 ? 'drop' : 'drive';
    },
  });

  settled = true;
  await settleMatch(s, V, {
    diff,
    bet,
    won: sim.won,
    medal: sim.medal,
    score: sim.won ? sim.meScore * 10 + (sim.meScore - sim.rivalScore) : sim.meScore,
    cardTitle: T(`Frontón · ${sim.meScore} a ${sim.rivalScore}`, `Frontón · ${sim.meScore} – ${sim.rivalScore}`),
    cardSub: T(`Peloteo máx. ${sim.longestRally} golpes`, `Longest rally ${sim.longestRally} hits`),
  });
}

export const frontonAct = (_g: Game): ActDef => ({
  id: V.id,
  kind: V.kind,
  title: V.title,
  desc: V.desc,
  icon: V.icon,
  label: V.label,
  mark: true,
  r: 2.5,
  total: 3,
  hours: V.hours,
  closed: V.closed,
  host: { id: V.host.id, at: [1.5, 0.8], turn: Math.PI, clip: V.host.idle },
  spots: g => [{ id: 'chino_vasquez_fronton', pos: [V.pos[0], floorAt(g.ctx, V.pos[0], V.pos[2], 60), V.pos[2]], yaw: V.yaw, mark: true }],
  done: g => medalOf(g, V.id),
  best: g => {
    const st = g.acts.data.vicio?.[V.id];
    const m = medalOf(g, V.id);
    if (!st?.played) return undefined;
    return m
      ? T(`${MEDAL[m].es} · ${st.wins} ganadas`, `${MEDAL[m].en} · ${st.wins} won`)
      : T(`${st.wins} ganadas`, `${st.wins} won`);
  },
  run: runFronton,
});
