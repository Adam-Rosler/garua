// Desktop 3D FULBITO street futsal penalties on the real public municipal pitch of Complejo Deportivo "Chino Vásquez"
// (tg_area_rec OSM way/359674191, props/-18_-7.json).
// Anchors directly to the real pre-existing baked goal_futsal prop (-2237.05, -837.80, yaw 0) via propsNear —
// ZERO invented permanent goal structure! Includes athletic Keeper dive IK, ground ball shadow, and Braulio host.
import type { Actor } from '../../core/types';
import type { Human } from '../../actors/human';
import type { Game } from '../game';
import type { ActDef, Spot } from '../acts';
import type { Scr } from '../script';
import { Cancelled } from '../flow';
import { T, floorAt, yawTo } from '../util';
import { clamp, lerp, quat, smooth } from '../../core/math';
import { el, hasDom, key } from '../minis';
import { ball, flat, thing } from '../acts/shapes';
import { project } from '../../ui/state';
import { MEDAL, medalOf } from '../acts/common';
import { VICIO_VENUES } from './venues';
import { FULBITO_GOAL, FulbitoGame } from './fulbito.core';
import {
  addNightLight,
  injectVicioCss,
  localToWorld,
  pickDifficulty,
  pickQuip,
  pickStake,
  putActor,
  requireOnFoot,
  settleMatch,
  speak,
  takeHost,
} from './kit';

const V = VICIO_VENUES.fulbito;
/** Real baked city goal_futsal at north end of Complejo Deportivo Chino Vásquez turf pitch (props/-18_-7.json). */
const REAL_GOAL_HINT: [number, number, number] = [-2237.05, 0, -837.80];

/** Locate the real pre-existing city goal_futsal prop so we never build an invented goal into the real city. */
function findRealGoal(g: Game, fallbackPos: [number, number, number], fallbackYaw: number) {
  const hint: [number, number, number] = [
    REAL_GOAL_HINT[0],
    floorAt(g.ctx, REAL_GOAL_HINT[0], REAL_GOAL_HINT[2], fallbackPos[1] + 1.2),
    REAL_GOAL_HINT[2],
  ];
  try {
    const list: any[] = [...((g.ctx.world as any)?.propsNear?.(hint, 8) ?? [])];
    const q = list.find(r => r.model === 'goal_futsal' && r.state !== 'gone');
    if (q) return { pos: [q.pos[0], q.pos[1], q.pos[2]] as [number, number, number], yaw: q.yaw as number };
  } catch {}
  return { pos: hint, yaw: fallbackYaw };
}

/** Athletic goalkeeper crouch & outstretched IK diving pose (inspired by football.ts). */
export function poseKeeper(
  g: Game,
  a: Actor,
  goalPos: [number, number, number],
  yaw: number,
  k: { x: number; y: number; side: number; high: number; dived: boolean; t: number },
  ballPos: [number, number, number],
  time: number,
) {
  const h = a as unknown as Human;
  const sc = h.scale ?? 1;
  const S = Math.sin(yaw), C = Math.cos(yaw);
  const ex = [C, 0, -S], ez = [S, 0, C];

  if (k.dived && k.side !== 0) {
    const phi = k.side * 1.38 * smooth(0, 0.34, k.t) * (k.high ? 0.90 : 1.0);
    const hipY = k.high
      ? lerp(0.92 * sc, 1.12 * sc, smooth(0, 0.25, k.t)) - Math.max(0, k.t - 0.35) * 0.8
      : lerp(0.92 * sc, 0.28, smooth(0.04, 0.36, k.t));
    const rootX = k.x - Math.sin(phi) * 0.92 * sc;
    const rootY = Math.max(0.05, hipY - Math.cos(phi) * 0.92 * sc);
    const c = Math.cos(phi), s = Math.sin(phi);
    const q = quat.basis([0, 0, 0, 1], [c * ex[0], -s, c * ex[2]] as any, [s * ex[0], c, s * ex[2]] as any, ez as any);
    putActor(g, a, localToWorld(g, goalPos, yaw, rootX, rootY, 0.22, false), yaw, q as any);
    a.gait.crouch = 0;
    // Outstretched diving hands reaching straight for the ball!
    const reachX = k.x + Math.sin(phi) * 0.45;
    const reachY = Math.max(0.24, k.y + 0.08);
    h.ikL = localToWorld(g, goalPos, yaw, reachX + Math.cos(phi) * 0.14, reachY - Math.sin(phi) * 0.14, 0.38, false);
    h.ikR = localToWorld(g, goalPos, yaw, reachX - Math.cos(phi) * 0.14, reachY + Math.sin(phi) * 0.14, 0.38, false);
    if (h.grasp) { h.grasp[0] = 'open'; h.grasp[1] = 'open'; }
  } else if (k.dived && k.side === 0) {
    const jump = Math.max(0, Math.sin(Math.min(1, k.t / 0.55) * Math.PI)) * (k.high ? 0.38 : 0.05);
    putActor(g, a, localToWorld(g, goalPos, yaw, 0, jump, 0.22, jump < 0.02), yaw);
    a.gait.crouch = k.high ? 0.05 : 0.38;
    const hy = k.high ? 1.72 * sc + jump : 0.72 * sc;
    h.ikL = localToWorld(g, goalPos, yaw, 0.26, hy, 0.42, false);
    h.ikR = localToWorld(g, goalPos, yaw, -0.26, hy, 0.42, false);
    if (h.grasp) { h.grasp[0] = 'open'; h.grasp[1] = 'open'; }
  } else {
    // Athletic ready stance between the posts: deep crouch, bobbing side-to-side, gloved hands wide & ready
    const sway = Math.sin(time * 3.2) * 0.07;
    putActor(g, a, localToWorld(g, goalPos, yaw, k.x + sway, 0, 0.22, true), yaw);
    a.gait.crouch = 0.38;
    const bob = Math.sin(time * 4.5) * 0.03;
    h.ikL = localToWorld(g, goalPos, yaw, k.x + sway + 0.48, 0.86 * sc + bob, 0.52, true);
    h.ikR = localToWorld(g, goalPos, yaw, k.x + sway - 0.48, 0.86 * sc - bob, 0.52, true);
    if (h.grasp) { h.grasp[0] = 'open'; h.grasp[1] = 'open'; }
  }
  a.lookAt = ballPos;
}

function clearFootPose(a: Actor) {
  const h = a as unknown as Human;
  h.ikL = h.ikR = null;
  if (h.grasp) { h.grasp[0] = null; h.grasp[1] = null; }
  a.gait.speed = a.gait.strafe = a.gait.crouch = 0;
  a.lookAt = null;
}

export async function runFulbito(s: Scr, at: Spot) {
  const g = s.g, c = s.ctx, I = c.input, P: any = c.player, me = s.me;
  requireOnFoot(s, at);

  // Snap directly onto the real pre-existing municipal goal_futsal at Chino Vásquez (ZERO invented permanent goal!)
  const realGoal = findRealGoal(g, at.pos, at.yaw);
  const goalPos = realGoal.pos;
  const yaw = realGoal.yaw;
  const spotGroundY = localToWorld(g, goalPos, yaw, 0, 0, FULBITO_GOAL.spotZ, true)[1];
  const hostPos = localToWorld(g, goalPos, yaw, 1.8, 0, 3.2, true);
  const braulio = takeHost(s, V.host.id, hostPos, yawTo(hostPos, me.pos));
  braulio.a.name = V.host.name;

  // Use GARÚA's real patterned 3D football prop when loaded, with a procedural sphere fallback + dark contact ground shadow
  const spotMark = thing(g, flat(g, 'fb_spot', [0.95, 0.95, 0.92], 0, 0.35), localToWorld(g, goalPos, yaw, 0, 0.015, FULBITO_GOAL.spotZ, true), undefined, [0.16, 0.02, 0.16]);
  const ballProp = s.prop('football', localToWorld(g, goalPos, yaw, 0, 0, FULBITO_GOAL.spotZ, true), yaw, { own: true, solid: false, moving: true }).ref as any;
  const ballModel = ball(g, 'fulbito_ball', [0.94, 0.94, 0.90], 0.34);
  const ballThing = thing(g, ballModel, localToWorld(g, goalPos, yaw, 0, FULBITO_GOAL.r, FULBITO_GOAL.spotZ, true), undefined, FULBITO_GOAL.r);
  const ballShadow = thing(g, flat(g, 'fb_ball_shadow', [0.015, 0.02, 0.015], 0), localToWorld(g, goalPos, yaw, 0, 0.014, FULBITO_GOAL.spotZ, true), undefined, [0.16, 0.01, 0.16]);
  s.f.defer(() => { spotMark.remove(); ballThing.remove(); ballShadow.remove(); });
  addNightLight(s, localToWorld(g, goalPos, yaw, 0, 4.8, 2.8), 20, [60, 56, 46]);

  const diff = await pickDifficulty(s, V);
  if (diff === -1) return;
  const bet = await pickStake(s, V);

  const sim = new FulbitoGame(diff, Math.floor(g.time * 1000) + 33);
  let settled = false;
  s.f.defer(() => {
    if (!settled && bet > 0 && sim.me.length === 0 && sim.rival.length === 0) {
      g.economy.add(bet, T('Apuesta devuelta', 'Bet returned'));
    }
  });

  (c.combat as any)?.holster?.(me, true);
  s.f.defer(g.hush(goalPos, 15));
  P.lock?.('fulbito');
  P.puppet?.(true);
  braulio.puppet = true;
  s.f.defer(() => {
    clearFootPose(me);
    clearFootPose(braulio.a);
    P.puppet?.(false);
    P.unlock?.('fulbito');
    braulio.puppet = false;
    me.stop?.(undefined, 0.18);
    braulio.a.stop?.(undefined, 0.18);
    I.clear?.(k => k === 'fwd' || k === 'back' || k === 'left' || k === 'right');
    I.suppressPadUntilUp?.();
  });

  s.f.defer(s.cine.take());
  s.cine.shot({
    from: () => sim.turn === 0
      ? localToWorld(g, goalPos, yaw, 0.72, 1.50, FULBITO_GOAL.spotZ + 3.45)
      : localToWorld(g, goalPos, yaw, 0.55, 1.62, -2.55),
    look: () => sim.turn === 0
      ? localToWorld(g, goalPos, yaw, sim.aimX * 0.25, 0.95, 0)
      : localToWorld(g, goalPos, yaw, sim.ball.x * 0.25, 0.88, FULBITO_GOAL.spotZ * 0.75),
    fov: 42,
    clear: false,
    hand: 0.18,
  });

  // HUD: score dots + projected reticle + power/curve bar + dive/kick buttons
  injectVicioCss();
  let uiHold = false, uiQuit = false;
  let uiDive: { side: -1 | 0 | 1; high: 0 | 1 } | null = null;
  let headTitle!: HTMLElement, headMsg!: HTMLElement, headScore!: HTMLElement, fillEl!: HTMLElement;
  let dotsRoot: HTMLElement | null = null, rowMe!: HTMLElement, rowHe!: HTMLElement;
  let retEl: HTMLElement | null = null;
  let root: HTMLElement | null = null;

  if (hasDom()) {
    headTitle = el('b', '', g.hud.t(V.short));
    headMsg = el('em', '', '');
    headScore = el('strong', '', '0 – 0');
    const zone = el('div', 'gv-zone');
    zone.style.left = '48%';
    zone.style.width = '30%';
    fillEl = el('div', 'gv-fill');
    const bar = el('div', 'gv-bar-wrap', zone, fillEl);

    const kickBtn = el('button', 'gv-btn', g.hud.t(T('Patear / Atajar', 'Kick / Dive'))) as HTMLButtonElement;
    kickBtn.type = 'button';
    kickBtn.onpointerdown = e => {
      e.preventDefault();
      if (sim.turn === 0) uiHold = true;
      else uiDive = { side: 0, high: 1 };
      kickBtn.classList.add('on');
    };
    const up = () => { uiHold = false; kickBtn.classList.remove('on'); };
    kickBtn.onpointerup = up; kickBtn.onpointercancel = up; kickBtn.onpointerleave = up;

    const quitBtn = el('button', 'gv-btn quit', g.hud.t(T('Salir', 'Leave'))) as HTMLButtonElement;
    quitBtn.type = 'button';
    quitBtn.onclick = () => { uiQuit = true; };

    const keys = el(
      'div', 'gv-keys',
      el('span', '', key(g, 'left'), key(g, 'right'), key(g, 'fwd'), key(g, 'back'), g.hud.t(T('Apuntar / Volar', 'Aim / Dive'))),
      el('span', '', key(g, 'jump'), key(g, 'fire'), g.hud.t(T('Potencia / Centro', 'Power / Center'))),
      kickBtn,
      quitBtn,
    );
    root = el('div', 'gv-box', el('div', 'gv-head', headTitle, headMsg, headScore), bar, keys);
    g.hud.mini('fulbito', root);

    rowMe = el('span');
    rowHe = el('span');
    dotsRoot = el('div', 'gv-pk-dots', el('b', '', g.hud.t(T('Tú', 'You'))), rowMe, el('b', '', V.host.name), rowHe);
    retEl = el('div', 'gv-reticle', el('u'));
    if (s.ctx.uiRoot) {
      (s.ctx.uiRoot as HTMLElement).append(dotsRoot, retEl);
    }
    s.f.defer(() => {
      g.hud.mini(null, root!);
      dotsRoot?.remove();
      retEl?.remove();
    });
  }

  let botActive = false, botHold = false, botAimX = 1.05, botAimY = 1.35;
  let botDive: { side: -1 | 0 | 1; high: 0 | 1 } | null = null;
  let quipN = 0, ballSpin = 0;

  await s.f.step('fulbito', s.f.poll(dt => {
    if (dt <= 0 || g.hud.busy) return;
    if (uiQuit || I.pressed('enter')) throw new Cancelled('left fulbito');
    if (g.downReason || me.ragdoll || me !== P.ent) throw new Cancelled('interrupted');

    const ax = botActive ? clamp((botAimX - sim.aimX) * 4, -1, 1) : clamp(I.axis('left', 'right') + (I.lookX ?? 0) * 1.6, -1, 1);
    const ay = botActive ? clamp((botAimY - sim.aimY) * 4, -1, 1) : clamp(I.axis('back', 'fwd') - (I.lookY ?? 0) * 1.6, -1, 1);
    const shootHold = botActive ? botHold : (uiHold || I.held('fire') || I.held('jump') || I.held('use'));

    let dive = botActive ? botDive : uiDive;
    botDive = null;
    uiDive = null;
    if (!botActive && !dive && (sim.phase === 'keep_tell' || sim.phase === 'keep_fly')) {
      const lr = (I.pressed('right') ? -1 : 0) + (I.pressed('left') ? 1 : 0);
      if (lr !== 0) dive = { side: lr as -1 | 1, high: I.held('fwd') ? 1 : 0 };
      else if (I.pressed('jump') || I.pressed('use') || I.pressed('fire')) dive = { side: 0, high: 1 };
    }

    const events = sim.step(dt, { ax, ay, shootHold, dive });
    for (const ev of events) {
      if (ev.kind === 'kick') {
        s.sfx('ball_kick', localToWorld(g, goalPos, yaw, 0, 0.2, FULBITO_GOAL.spotZ));
        const kicker = sim.turn === 0 ? me : braulio.a;
        kicker.play({ clip: 'kick_low', fade: 0.08, speed: 1.25 });
      } else if (ev.kind === 'goal') {
        s.sfx('cloth', goalPos, { gain: 1.1 });
        s.sfx('cheer_small', goalPos, { gain: sim.turn === 0 ? 0.7 : 0.4 });
        if (sim.turn === 0) speak(s, V.host.name, pickQuip(V.host.quips.good, quipN++), 1.9);
      } else if (ev.kind === 'save') {
        s.sfx('punch', goalPos, { gain: 0.7 });
        if (sim.turn === 1) {
          s.sfx('cheer_small', goalPos, { gain: 0.65 });
          speak(s, V.host.name, pickQuip(V.host.quips.good, quipN++), 1.9);
        }
      } else if (ev.kind === 'post') {
        s.sfx('hit_metal_ring', goalPos, { gain: 0.9 });
        speak(s, V.host.name, pickQuip(V.host.quips.bad, quipN++), 1.9);
      } else if (ev.kind === 'miss') {
        s.sfx('ball_bounce', goalPos, { gain: 0.5 });
        if (sim.turn === 0) speak(s, V.host.name, pickQuip(V.host.quips.bad, quipN++), 1.8);
      }
    }

    // Position 3D kicker (with run-up gait) & athletic IK diving keeper cleanly on the real turf
    const kickerA = sim.turn === 0 ? me : braulio.a;
    const keeperA = sim.turn === 0 ? braulio.a : me;
    // Follow actual ground slope between goal line (z=0) and penalty spot (z=spotZ) so the ball lies flush on the grass
    const ballBaseY = lerp(goalPos[1], spotGroundY, clamp(sim.ball.z / FULBITO_GOAL.spotZ, 0, 1));
    const ballRaw = localToWorld(g, goalPos, yaw, sim.ball.x, 0, sim.ball.z, false);
    const ballWorld: [number, number, number] = [ballRaw[0], ballBaseY + sim.ball.y, ballRaw[2]];

    clearFootPose(kickerA);
    const runOffset = sim.phase === 'charge' || sim.phase === 'keep_tell'
      ? 0.48
      : sim.phase === 'fly' || sim.phase === 'keep_fly'
        ? 0.28
        : 1.38;
    const leanX = sim.turn === 1 && sim.tell.show ? -sim.tell.side * 0.28 : 0;
    const kickYaw = yaw + Math.PI + (sim.turn === 1 && sim.tell.show ? sim.tell.side * 0.24 : 0);
    putActor(g, kickerA, localToWorld(g, goalPos, yaw, leanX, 0, FULBITO_GOAL.spotZ + runOffset, true), kickYaw);
    kickerA.gait.speed = sim.phase === 'charge' || sim.phase === 'keep_tell' ? 1.8 : 0;
    kickerA.lookAt = localToWorld(g, goalPos, yaw, sim.turn === 0 ? sim.aimX : sim.tell.side * 0.9, 1.0, 0);

    poseKeeper(g, keeperA, goalPos, yaw, sim.keeper, ballWorld, g.time);

    ballSpin += Math.hypot(sim.ball.vx, sim.ball.vz) * dt * 2.5;
    const ballQ = quat.euler([0, 0, 0, 1], yaw, ballSpin, 0);
    if (ballProp && ballProp.inst >= 0 && c.gfx?.scene?.setTransform) {
      ballThing.show(false);
      const drawAt: [number, number, number] = [ballWorld[0], ballWorld[1] - FULBITO_GOAL.r, ballWorld[2]];
      ballProp.pos = drawAt;
      c.gfx.scene.setTransform(ballProp.inst, drawAt, ballQ as any, 1);
    } else {
      ballThing.show(true);
      ballThing.set(ballWorld, ballQ, FULBITO_GOAL.r);
    }
    const shadowR = clamp(0.175 - sim.ball.y * 0.035, 0.075, 0.175);
    ballShadow.set(localToWorld(g, goalPos, yaw, sim.ball.x, 0.014, sim.ball.z, true), undefined, [shadowR, 0.01, shadowR]);

    if (root) {
      headTitle.textContent = sim.turn === 0
        ? g.hud.t(T('Tu turno · Patea', 'Your kick · Shoot'))
        : g.hud.t(T('Tu turno · Ataja', 'Your turn · Save'));
      headScore.textContent = `${sim.myGoals} – ${sim.rivalGoals}`;

      if (sim.lastRes) {
        const resLabel = {
          goal: T('¡GOOOL!', 'GOAL!'),
          save: T('¡ATAJADÓN!', 'SAVED!'),
          post: T('¡PALO!', 'POST!'),
          wide: T('¡AFUERA!', 'WIDE!'),
          over: T('¡POR ARRIBA!', 'OVER!'),
        }[sim.lastRes];
        headMsg.textContent = g.hud.t(resLabel);
        const goodForMe = (sim.turn === 0 && sim.lastRes === 'goal') || (sim.turn === 1 && sim.lastRes !== 'goal');
        headMsg.dataset.mood = goodForMe ? 'good' : 'bad';
      } else if (sim.turn === 0) {
        headMsg.textContent = g.hud.t(
          sim.phase === 'charge'
            ? (sim.sweetSpot ? T('¡Suelta ya! Comba limpia', 'Release now! Clean curve') : T('Suelta en la zona dorada', 'Release in the gold zone'))
            : T('Apunta y mantén para patear', 'Aim & hold to shoot'),
        );
        headMsg.dataset.mood = sim.sweetSpot && sim.phase === 'charge' ? 'good' : '';
      } else {
        const tellDir = sim.tell.show
          ? (sim.tell.side < 0 ? T('Se perfila a tu derecha…', 'Leaning to your right…')
            : sim.tell.side > 0 ? T('Se perfila a tu izquierda…', 'Leaning to your left…')
              : T('Va al centro…', 'Lining up center…'))
          : T('Mira el cuerpo de Braulio…', 'Watch Braulio’s body lean…');
        headMsg.textContent = g.hud.t(tellDir);
        headMsg.dataset.mood = '';
      }

      const pct = Math.round(clamp(sim.turn === 0 && sim.phase === 'charge' ? sim.power / 1.15 : 0, 0, 1) * 100);
      fillEl.style.width = `${pct}%`;
      fillEl.className = 'gv-fill' + (sim.sweetSpot && sim.phase === 'charge' ? ' hot' : sim.power > 0.92 ? ' red' : '');

      const count = Math.max(5, sim.me.length + (sim.turn === 0 ? 1 : 0), sim.rival.length + (sim.turn === 1 ? 1 : 0));
      const drawRow = (arr: boolean[], activeTurn: boolean) =>
        Array.from({ length: count }, (_, idx) =>
          el('i', idx < arr.length ? (arr[idx] ? 'y' : 'n') : (idx === arr.length && activeTurn ? 'c' : '')),
        );
      rowMe.replaceChildren(...drawRow(sim.me, sim.turn === 0 && sim.phase !== 'done'));
      rowHe.replaceChildren(...drawRow(sim.rival, sim.turn === 1 && sim.phase !== 'done'));

      if (retEl) {
        if (sim.turn === 0 && (sim.phase === 'aim' || sim.phase === 'charge')) {
          const out = [0, 0, 0];
          const wp = localToWorld(g, goalPos, yaw, sim.aimX, sim.aimY, 0);
          if (project(c, wp, out)) {
            retEl.style.visibility = '';
            retEl.style.transform = `translate(${out[0]}px, ${out[1]}px)`;
            retEl.classList.toggle('hot', sim.sweetSpot && sim.phase === 'charge');
          } else {
            retEl.style.visibility = 'hidden';
          }
        } else {
          retEl.style.visibility = 'hidden';
        }
      }
    }

    return sim.over;
  }, 'fulbito'), {
    do: 'script',
    tick: () => {
      botActive = true;
      if (sim.phase === 'aim') {
        botAimX = sim.me.length % 2 === 0 ? 1.05 : -1.05;
        botAimY = 1.35;
        botHold = true;
      } else if (sim.phase === 'charge' && sim.power >= 0.72) {
        botHold = false;
      } else if (sim.phase === 'keep_tell' && !sim.keeper.dived) {
        botDive = { side: sim.tell.side, high: sim.tell.high };
      }
    },
  });

  settled = true;
  const diffGoals = Math.max(0, sim.myGoals - sim.rivalGoals);
  await settleMatch(s, V, {
    diff,
    bet,
    won: sim.won,
    draw: sim.draw,
    medal: sim.medal,
    score: sim.won ? sim.myGoals * 10 + diffGoals : sim.myGoals,
    cardTitle: T(`Fulbito · ${sim.myGoals} a ${sim.rivalGoals}`, `Fulbito · ${sim.myGoals} – ${sim.rivalGoals}`),
    cardSub: sim.won
      ? T('Ganaste la tanda en el Chino Vásquez', 'You won the shoot-out at Chino Vásquez')
      : sim.draw
        ? T('Empate cerrado', 'Dead even')
        : T('Ganó Braulio «El Profe»', 'Braulio “El Profe” wins'),
  });
}

export const fulbitoAct = (_g: Game): ActDef => ({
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
  host: { id: V.host.id, at: [1.6, 0.9], turn: Math.PI, clip: V.host.idle },
  spots: g => [{ id: 'chino_vasquez_turf', pos: [V.pos[0], floorAt(g.ctx, V.pos[0], V.pos[2], 60), V.pos[2]], yaw: V.yaw, mark: true }],
  done: g => medalOf(g, V.id),
  best: g => {
    const st = g.acts.data.vicio?.[V.id];
    const m = medalOf(g, V.id);
    if (!st?.played) return undefined;
    return m
      ? T(`${MEDAL[m].es} · ${st.wins} ganadas`, `${MEDAL[m].en} · ${st.wins} won`)
      : T(`${st.wins} ganadas`, `${st.wins} won`);
  },
  run: runFulbito,
});
