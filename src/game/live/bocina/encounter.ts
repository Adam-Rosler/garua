// Live in-world choreography and gameplay loop for Bocina (wrong-way road-rage standoff).
// Uses real GARÚA vehicles, adult cast, animations, combat, audio, witnesses, police, and news.
import { calledAs } from '../../../player/identity';
import { clamp, wrapAngle } from '../../../core/math';
import type { Actor, Entity, V3Like, Vehicle } from '../../../core/types';
import type { Body } from '../../cast';
import type { Game } from '../../game';
import type { Scr } from '../../script';
import type { L, P3 } from '../../types';
import { T, ahead, d2, floorAt, soles, yawTo } from '../../util';
import { award, MEDAL, medalOf } from '../../acts/common';
import { BocinaFSM } from './fsm';
import {
  ACT_TITLE,
  ARGUE_LINES,
  BRAWL_LINES,
  CHOICE_OPTIONS,
  CHOICE_PROMPT,
  DEFUSE_FOLLOWUP_OPTIONS,
  DEFUSE_FOLLOWUP_PROMPT,
  DEFUSE_LINES,
  ESCALATE_LINES,
  GOALS,
  INTERVENE_LINES,
  newsCopy,
  RESOLVE_LINES,
  SPEAKERS,
  WITNESS_ARGUE,
} from './lines';
import { recorded } from '../spoken';
import { beside, boardLow, Braking, setActorPose, stride, within } from './moves';
import { findRoadStage, findSpontaneousStage } from './stage';
import type {
  BocinaConsequences,
  BocinaLine,
  BocinaOptions,
  BocinaPhase,
  BocinaRecord,
  EscalationKind,
  RoadStage,
} from './types';
import { BOCINA_ACT_ID } from './types';

export interface ActiveBocinaSnapshot {
  phase: BocinaPhase;
  tension: number;
  escalation: EscalationKind;
  stance: string;
  street: string;
  center: P3;
  rightCar: Vehicle | null;
  wrongCar: Vehicle | null;
  braulio: Actor | null;
  ramiro: Actor | null;
  witnesses: Actor[];
}

let activeSnapshot: ActiveBocinaSnapshot | null = null;
export const getActiveBocina = (): ActiveBocinaSnapshot | null => activeSnapshot;

export function bocinaRecord(g: Game): BocinaRecord {
  return (g.acts.data.bocina ??= {
    played: 0,
    defused: 0,
    stopped: 0,
    backedAway: 0,
    escalations: 0,
    lastEventMin: -1e9,
    bestMedal: 0,
  });
}

function playerHoldingFirearm(g: Game): boolean {
  const c: any = g.ctx.combat;
  const me = g.ctx.player?.ent;
  if (!c || !me) return false;
  const w = c.all?.get?.(me.id);
  return !!w && w.def?.kind === 'gun' && w.def?.id !== 'stun_gun';
}

function isPlayerSource(g: Game, src: Entity | null | undefined): boolean {
  if (!src) return false;
  if (src === g.ctx.player?.ent) return true;
  if (src.kind === 'vehicle' && (src as Vehicle) === g.ctx.player?.vehicle) return true;
  return false;
}

async function speakLine(
  s: Scr,
  line: BocinaLine,
  actors: { ramiro: Body; braulio: Body; witness: Body },
  pace: number,
  /** false: he keeps the pose he is in while he talks */ gestures = true,
): Promise<void> {
  if (!s.f.alive) return;
  let ent: Entity | null = null;
  let name: string = SPEAKERS.ramiro;
  if (line.who === 'ramiro') {
    ent = actors.ramiro.alive ? actors.ramiro.a : null;
    name = SPEAKERS.ramiro;
  } else if (line.who === 'braulio') {
    ent = actors.braulio.alive ? actors.braulio.a : null;
    name = SPEAKERS.braulio;
  } else if (line.who === 'witness') {
    ent = actors.witness.alive ? actors.witness.a : null;
    name = SPEAKERS.witness;
  } else {
    ent = s.me;
    name = calledAs(s.ctx);
  }
  const D = s.g.dialog;
  const prevFast = D.fast;
  // Street arguments are snappy and heated (~1.65x faster than calm exposition).
  const boost = s.g.testing ? Math.max(prevFast, 12) : Math.max(prevFast, pace * 1.65);
  D.fast = boost;
  const who = line.who === 'player' ? s.g.guise.on ? '' : s.who : line.who;
  try {
    await D.line(
      s.f,
      { id: recorded(who, line.text.es), who, es: line.text.es, en: line.text.en, mood: line.mood },
      { body: () => ent, gestures, ...(ent ? {} : { fx: 'none' as const }) },
      name,
    );
  } finally {
    D.fast = prevFast;
  }
}

/** Smoothly rolls both vehicles head-on in the same lane, then slams brakes bumper-to-bumper. */
async function runApproachAndBrake(
  s: Scr,
  stage: RoadStage,
  rightCar: Vehicle,
  wrongCar: Vehicle,
  fsm: BocinaFSM,
  pace: number,
): Promise<void> {
  const g = s.g;
  const rightYaw = stage.yaw;
  const wrongYaw = wrapAngle(stage.yaw + Math.PI);

  rightCar.engineOn = true;
  wrongCar.engineOn = true;
  rightCar.headlights = 1;
  wrongCar.headlights = 2; // high-beams blasting wrong-way

  const approachDur = 1.45 / pace;
  const brakeStart = 0.56; // fraction of approach when brakes slam
  let braked = false;
  let honked = false;

  // Nobody drives into the scene while the two are on their way.
  const road = (g.ctx.traffic as any)?.block?.({ x: stage.center[0], z: stage.center[2], r: 24 });
  s.f.defer(() => road?.remove?.());
  const right = new Braking(g, rightCar, stage.rightStart, stage.rightStop, rightYaw, approachDur);
  const wrong = new Braking(g, wrongCar, stage.wrongStart, stage.wrongStop, wrongYaw, approachDur, u => (u > 0.3 && u < 0.7 ? -0.14 : 0));
  s.f.defer(() => { right.stop(); wrong.stop(); });
  // The drivers take their seats and the cars stand on the road before anything moves.
  await s.f.frame();
  await s.f.frame();
  await s.f.frame();
  right.go = wrong.go = true;

  await s.f.poll(() => {
    const u = right.u, rp = rightCar.pos, wp = wrongCar.pos;

    if (!honked && u >= 0.25) {
      honked = true;
      wrongCar.horn = true;
      s.sfx('horn_suv', wp, { gain: 0.72 });
    }
    if (!braked && u >= brakeStart) {
      braked = true;
      fsm.advance('brake');
      rightCar.braking = true;
      wrongCar.braking = true;
      rightCar.horn = true;
      s.sfx('tyre_skid_asphalt', stage.center, { gain: 0.75 });
      s.sfx('brake_squeak', rp, { gain: 0.55 });
      s.sfx('horn_taxi', rp, { gain: 0.78 });
      // Subtle tyre-brake smoke puffs at the front wheels.
      const fx = g.ctx.fx;
      fx?.burst?.('smoke', [rp[0], rp[1] + 0.2, rp[2]], { n: 6, scale: 0.65, dir: [0, 1, 0] });
      fx?.burst?.('smoke', [wp[0], wp[1] + 0.2, wp[2]], { n: 6, scale: 0.65, dir: [0, 1, 0] });
    }

    return right.done && wrong.done;
  }, 'bocina_approach');

  // From here on they are real cars, held by their brakes until somebody drives off.
  right.release();
  wrong.release();
  road?.remove?.();
  rightCar.indicators = 2; // hazard flashers on
  wrongCar.indicators = 2;

  await s.wait(0.32 / pace);
  rightCar.horn = false;
  wrongCar.horn = false;
  // Furious follow-up double horn blast right before doors fly open.
  s.sfx('horn_taxi', rightCar.pos, { gain: 0.68 });
  await s.wait(0.22 / pace);
  s.sfx('horn_suv', wrongCar.pos, { gain: 0.65 });
}

/** Both adult drivers swing doors open, climb out, and march nose-to-nose between the headlights. */
async function driversClimbOut(
  s: Scr,
  stage: RoadStage,
  rightCar: Vehicle,
  wrongCar: Vehicle,
  braulio: Body,
  ramiro: Body,
  pace: number,
): Promise<{ braulioMark: P3; ramiroMark: P3 }> {
  s.sfx('cardoor_open', rightCar.pos, { gain: 0.65 });
  s.sfx('cardoor_open', wrongCar.pos, { gain: 0.65 });
  await s.all(
    () => braulio.alight(),
    () => ramiro.alight(),
  );
  s.sfx('cardoor_close', rightCar.pos, { gain: 0.62 });
  s.sfx('cardoor_close', wrongCar.pos, { gain: 0.62 });

  const braulioMark = s.at(stage.center, stage.yaw, -0.68, 0.08);
  const ramiroMark = s.at(stage.center, stage.yaw, 0.68, -0.08);
  const bYaw = yawTo(braulioMark, ramiroMark);
  const rYaw = yawTo(ramiroMark, braulioMark);

  await s.all(
    q => q.go(braulio, braulioMark, { speed: 2.9 * pace, straight: true, yaw: bYaw, stop: 0.14 }),
    q => q.go(ramiro, ramiroMark, { speed: 3.0 * pace, straight: true, yaw: rYaw, stop: 0.14 }),
  );
  braulio.stop();
  ramiro.stop();
  braulio.gaze(ramiro.a);
  ramiro.gaze(braulio.a);
  void stride(s, braulio, [braulioMark], { speed: 0.8 * pace, face: ramiroMark, eyes: ramiro.a }).catch(() => {});
  void stride(s, ramiro, [ramiroMark], { speed: 0.8 * pace, face: braulioMark, eyes: braulio.a }).catch(() => {});
  braulio.a.expression = 'angry';
  ramiro.a.expression = 'angry';
  return { braulioMark, ramiroMark };
}

/** Choreographed kinetic fistfight exchange between two adult NPCs until escalation or player intervention. */
async function npcFistfightExchange(
  s: Scr,
  stage: RoadStage,
  braulio: Body,
  ramiro: Body,
  witnesses: Body[],
  fsm: BocinaFSM,
  checkInterrupt: () => boolean,
  pace: number,
): Promise<boolean> {
  const g = s.g;

  // Beat 1: Ramiro shoves Braulio hard!
  ramiro.a.play({ clip: 'shove', loop: false, fade: 0.06, speed: 1.05 });
  s.sfx('shove', ramiro.pos, { gain: 0.72 });
  void speakLine(s, BRAWL_LINES.shove, { ramiro, braulio, witness: witnesses[0] }, pace);
  await s.wait(0.28 / pace);
  if (!s.f.alive || checkInterrupt()) return true;

  braulio.a.play({ clip: 'hit_body_f', loop: false, fade: 0.05, speed: 1.0, root: 'none' } as any);
  // The push sends him two steps back.
  void stride(s, braulio, [s.at(braulio.pos, stage.yaw, -0.5, 0)], { speed: 1.9 * pace, face: ramiro.pos, eyes: ramiro.a }).catch(() => {});
  witnesses[0].a.play({ clip: 'm_gestic_talk_nervous_01', upper: true, loop: true, fade: 0.25 });
  s.sfx('crowd_gasp', witnesses[0].pos, { gain: 0.65 });
  await s.wait(0.45 / pace);
  if (!s.f.alive || checkInterrupt()) return true;

  // Both square up in fight stance.
  braulio.a.play({ clip: 'fight_idle', loop: true, fade: 0.14 });
  ramiro.a.play({ clip: 'fight_idle', loop: true, fade: 0.14 });
  const clashB = s.at(stage.center, stage.yaw, -0.41, 0.05);
  const clashR = s.at(stage.center, stage.yaw, 0.53, -0.05);
  await s.all(
    q => stride(q, braulio, [clashB], { speed: 1.9 * pace, face: clashR, eyes: ramiro.a }),
    q => stride(q, ramiro, [clashR], { speed: 1.5 * pace, face: clashB, eyes: braulio.a }),
  );
  if (!s.f.alive || checkInterrupt()) return true;

  const beats: {
    attacker: Body;
    defender: Body;
    clip: string;
    react: string;
    sfx: string;
    dmg: number;
    blocked?: boolean;
  }[] = [
    { attacker: braulio, defender: ramiro, clip: 'punch_r', react: 'hit_body_f', sfx: 'punch', dmg: 12 },
    { attacker: ramiro, defender: braulio, clip: 'hook_r', react: 'block_hit', sfx: 'block_hit', dmg: 4, blocked: true },
    { attacker: ramiro, defender: braulio, clip: 'punch_l', react: 'hit_body_f', sfx: 'punch', dmg: 14 },
    { attacker: braulio, defender: ramiro, clip: 'hook_r', react: 'hit_body_f', sfx: 'punch', dmg: 16 },
    { attacker: ramiro, defender: braulio, clip: 'hook_r', react: 'hit_body_b', sfx: 'punch', dmg: 15 },
  ];

  let elapsed = 0;
  for (let i = 0; i < beats.length; i++) {
    if (!s.f.alive || checkInterrupt()) return true;
    const b = beats[i];
    const yAtk = yawTo(b.attacker.pos, b.defender.pos);
    const yDef = yawTo(b.defender.pos, b.attacker.pos);
    setActorPose(g, b.attacker.a, b.attacker.pos, yAtk);
    setActorPose(g, b.defender.a, b.defender.pos, yDef);

    b.attacker.a.play({ clip: b.clip, loop: false, fade: 0.05, speed: 1.08 });
    s.sfx('punch_whoosh', b.attacker.pos, { gain: 0.52 });
    if (b.blocked) b.defender.a.play({ clip: 'block_idle', loop: false, fade: 0.05 });

    await s.wait(0.24 / pace);
    if (!s.f.alive || checkInterrupt()) return true;

    b.defender.a.play({ clip: b.react, loop: false, fade: 0.04, speed: 1.1 });
    s.sfx(b.sfx, b.defender.pos, { gain: 0.68 });
    b.defender.a.hp = Math.max(25, (b.defender.a.hp ?? 100) - b.dmg);
    fsm.addTension(0.08);

    if (i === 1) {
      void speakLine(s, BRAWL_LINES.braulioHit, { ramiro, braulio, witness: witnesses[0] }, pace);
    } else if (i === 3) {
      void speakLine(s, BRAWL_LINES.witnessGasp, { ramiro, braulio, witness: witnesses[0] }, pace);
    }

    await s.wait(0.42 / pace);
    elapsed += 0.72;
    b.attacker.a.play({ clip: 'fight_idle', loop: true, fade: 0.12 });
    b.defender.a.play({ clip: 'fight_idle', loop: true, fade: 0.12 });

    // Check if Ramiro snaps and escalates to a weapon!
    const hpRatio = (ramiro.a.hp ?? 100) / 100;
    if (fsm.triggerEscalation(hpRatio, elapsed) !== 'none') {
      return false;
    }
  }
  return false;
}

function scatterWitnesses(s: Scr, stage: RoadStage, witnesses: Body[], source: Actor) {
  s.ctx.peds?.panic?.(stage.center, 30, source);
  witnesses.forEach((w, idx) => {
    if (!w.alive) return;
    w.gaze(null);
    w.a.expression = 'scared';
    const dir = idx % 2 === 0 ? 1 : -1;
    const fleeTo = s.at(stage.center, stage.yaw, dir * 24, 6.5 + idx * 1.5);
    void w.goTo(fleeTo, { run: true, straight: true, stop: 1.0 });
  });
}

/** Hands Ramiro over to GARÚA's real combat AI (or Brawl fallback in headless tests) against the player. */
function engageAggressorCombat(
  s: Scr,
  ramiro: Body,
  weaponId: 'fists' | 'machete' | 'service_pistol',
): () => void {
  const c: any = s.ctx.combat;
  const a = ramiro.a;
  a.faction = 'gang';
  if (c?.makeFighter) {
    try {
      c.give?.(a, weaponId, weaponId === 'service_pistol' ? 15 : undefined);
      c.equip?.(a, weaponId);
      const squadId = `${s.id}:ramiro`;
      const f = c.makeFighter(a, {
        role: weaponId === 'service_pistol' ? 'gunman' : 'thug',
        faction: 'gang',
        squad: squadId,
        weapon: weaponId,
        roe: weaponId === 'service_pistol' ? 'shoot' : 'beat',
        skill: weaponId === 'service_pistol' ? 0.34 : 0.42,
        nerve: 0.85,
        hostileTo: ['player'],
      });
      f.squad.fearless = false;
      f.squad.provoke(s.me, s.me.pos);
      f.arm(weaponId === 'service_pistol' ? 'gun' : weaponId === 'fists' ? 'none' : 'melee');
      return () => {
        try {
          c.release?.(a);
        } catch {
          /* ignore */
        }
        a.faction = 'neutral';
        (a as any).brain = 'game';
      };
    } catch (e) {
      console.warn('[bocina] makeFighter fallback', e);
    }
  }
  s.g.brawl.add(ramiro, weaponId);
  return () => {
    a.faction = 'neutral';
  };
}

/** Drives the wrong-way driver back into his SUV and clears him off the avenue after defusal or flee. */
async function clearCarsCalmly(
  s: Scr,
  stage: RoadStage,
  rightCar: Vehicle,
  wrongCar: Vehicle,
  braulio: Body,
  ramiro: Body,
  pace: number,
  fleeFast = false,
): Promise<void> {
  if (ramiro.alive && !ramiro.a.ragdoll && !wrongCar.removed) {
    await boardLow(s, ramiro, wrongCar);
    wrongCar.indicators = 0;
    wrongCar.ctrl.handbrake = 0;
    wrongCar.ctrl.brake = 0;
    // Reverse out of the oncoming lane cleanly.
    const backTarget = s.at(stage.center, stage.yaw, 28, 0);
    s.drive(wrongCar, { target: backTarget, style: fleeFast ? 'hurry' : 'calm', speed: fleeFast ? 14 : 7 });
  }
  await s.wait(0.8 / pace);
  if (braulio.alive && !braulio.a.ragdoll && !rightCar.removed) {
    await boardLow(s, braulio, rightCar);
    rightCar.indicators = 0;
    rightCar.ctrl.handbrake = 0;
    rightCar.ctrl.brake = 0;
    const fwdTarget = s.at(stage.center, stage.yaw, 34, 0);
    s.drive(rightCar, { target: fwdTarget, style: 'normal', speed: 10 });
  }
  await s.wait(1.1 / pace);
}

/** Applies realistic barrio, economy, police, news, and activity consequences. */
function applyConsequences(
  s: Scr,
  stage: RoadStage,
  fsm: BocinaFSM,
  opts: BocinaOptions,
): BocinaConsequences {
  const g = s.g;
  const res = fsm.finalize();
  const rec = bocinaRecord(g);
  rec.played++;
  if (res.outcome === 'defused') rec.defused++;
  if (res.outcome === 'stopped_aggressor') rec.stopped++;
  if (res.outcome === 'backed_away') rec.backedAway++;
  if (fsm.escalation !== 'none') rec.escalations++;
  rec.bestMedal = Math.max(rec.bestMedal, res.medal);
  if (!opts.activity) rec.lastEventMin = g.clock.minutes;

  if (res.barrioRep !== 0) g.addRep(stage.center, res.barrioRep, 'bocina');
  if (res.respect > 0) g.addRespect(res.respect);
  if (res.cash > 0) {
    g.addMoney(res.cash, T('Agradecimiento en la vía', 'Street gratitude'));
    s.sfx('coins', s.pos, { gain: 0.55 });
  }

  // Realistic police consequence ONLY if the player committed a public crime.
  if (res.policeCrime) {
    g.ctx.police?.crime?.(res.policeCrime, stage.center, res.policeCrime === 'shooting' ? 5 : 3, s.me);
  }

  // Publish a fresh Diario La Neblina article about the Miraflores traffic standoff.
  const copy = newsCopy(res.newsKind, stage.street);
  g.feed.mine(
    `bocina_${Math.round(g.clock.minutes)}_${rec.played}`,
    res.newsKind === 'armed' || res.newsKind === 'chaos' ? 'policial' : 'local',
    res.newsKind === 'defused' ? 'Hernando Luna' : 'Redacción',
    copy.title,
    copy.body,
  );

  // Record activity medal & score when played as the replayable ActDef.
  if (opts.activity && res.medal > 0) {
    award(g, BOCINA_ACT_ID, res.medal, [0, 0, 0], ACT_TITLE);
    g.acts.record(BOCINA_ACT_ID, res.medal, true);
  }

  const sub: L =
    res.cash > 0
      ? T(`${res.summary.es} (+${soles(res.cash)})`, `${res.summary.en} (+${soles(res.cash)})`)
      : res.summary;
  const title: L =
    opts.activity && res.medal > 0
      ? T(`${ACT_TITLE.es} · ${MEDAL[res.medal].es}`, `${ACT_TITLE.en} · ${MEDAL[res.medal].en}`)
      : ACT_TITLE;
  g.hud.toast(sub, {
    title,
    kind: res.outcome === 'chaotic' ? 'bad' : res.medal >= 2 ? 'good' : 'info',
    icon: 'car',
  });

  return res;
}

/** Main entry point for both the spontaneous BarrioEvent and replayable ActDef. */
export async function runBocinaEncounter(s: Scr, opts: BocinaOptions = {}): Promise<BocinaConsequences> {
  const g = s.g;
  const pace = opts.pace ?? (g.testing ? 6 : 1);
  const stage =
    opts.stage ??
    findSpontaneousStage(g) ??
    findRoadStage(g, g.pos, { fallbackYaw: g.ctx.player?.yaw ?? 0, fallbackStreet: 'Miraflores' })!;

  const seed = opts.seed ?? Math.abs(Math.round(stage.center[0] * 13 + stage.center[2] * 7 + g.clock.minutes));
  const fsm = new BocinaFSM({ seed, forcedEscalation: opts.escalation });

  // Clear the whole run of both cars, bumpers included. Beyond it the traffic of
  // Miraflores is free to pile up behind them.
  s.clear(stage.center, Math.max(d2(stage.center, stage.rightStart), d2(stage.center, stage.wrongStart)) + 6);
  // Preload actual game vehicles: crimson Wanka Apu SUV (wrong-way) vs yellow Cóndor Puquio taxi (right-way).
  await Promise.race([
    g.ctx.vehicles?.preload?.(['suv_apu', 'taxi_puquio', 'sedan_puquio']),
    new Promise(r => setTimeout(r, 3500)),
  ]);
  if (!s.f.alive) return fsm.finalize();

  const rightSpec = g.ctx.vehicles?.specs?.has?.('taxi_puquio') ? 'taxi_puquio' : 'sedan_puquio';
  const rightCar = await s.car2('bocina_right', rightSpec, stage.rightStart, stage.yaw, {
    mode: 'rail',
    paint: [0.94, 0.72, 0.08], // classic Lima taxi yellow
    plate: 'B7K-418',
    engine: true,
  });
  const wrongCar = await s.car2('bocina_wrong', 'suv_apu', stage.wrongStart, wrapAngle(stage.yaw + Math.PI), {
    mode: 'rail',
    paint: [0.52, 0.08, 0.09], // aggressive crimson SUV
    plate: 'F4L-902',
    engine: true,
  });

  // Spawn fictional adult cast seated at the wheel + two adult sidewalk witnesses.
  const braulio = s.npc('bocina_braulio', 'chato', stage.rightStart, stage.yaw, {
    model: 'm_adult_13',
    sex: 'm',
    age: 'adult',
    seed: 9411,
    name: SPEAKERS.braulio,
    palette: { upper: 'mustard', lower: 'indigo_denim', build: 0.2, scale: 0.97 },
    seat: [rightCar, 0],
    tough: true,
  });
  const ramiro = s.npc('bocina_ramiro', 'renzo', stage.wrongStart, wrapAngle(stage.yaw + Math.PI), {
    model: 'm_business_07',
    sex: 'm',
    age: 'adult',
    seed: 9422,
    name: SPEAKERS.ramiro,
    palette: { upper: 'burgundy', lower: 'charcoal', build: 0.45, scale: 1.02 },
    seat: [wrongCar, 0],
    tough: true,
  });
  const witness1 = s.npc('bocina_wit1', 'ursula', stage.witnesses[0], yawTo(stage.witnesses[0], stage.center), {
    model: 'f_adult_05',
    sex: 'f',
    age: 'adult',
    seed: 9433,
    name: SPEAKERS.witness,
    palette: { upper: 'teal', lower: 'black_denim' },
    tough: true,
  });
  const witness2 = s.npc('bocina_wit2', 'hernando', stage.witnesses[1], yawTo(stage.witnesses[1], stage.center), {
    model: 'm_adult_05',
    sex: 'm',
    age: 'adult',
    seed: 9444,
    name: SPEAKERS.witness2,
    palette: { upper: 'olive', lower: 'khaki' },
    tough: true,
  });
  const witnesses = [witness1, witness2];

  // Track live telemetry for QA, tests, and trailer capture.
  const syncSnap = () => {
    activeSnapshot = {
      phase: fsm.phase,
      tension: fsm.tension,
      escalation: fsm.escalation,
      stance: fsm.stance,
      street: stage.street,
      center: stage.center,
      rightCar,
      wrongCar,
      braulio: braulio.a,
      ramiro: ramiro.a,
      witnesses: witnesses.map(w => w.a),
    };
  };
  syncSnap();
  s.f.every(() => {
    syncSnap();
  });

  // Ensure combat releases and telemetry reset cleanly on any cancellation or completion.
  let releaseCombat: (() => void) | null = null;
  s.f.defer(() => {
    releaseCombat?.();
    releaseCombat = null;
    if (s.ctx.combat) {
      try {
        (s.ctx.combat as any).take?.(ramiro.a);
      } catch {
        /* ignore */
      }
    }
    rightCar.horn = false;
    wrongCar.horn = false;
    activeSnapshot = null;
  });

  // Listen for real physical player interference (punching, ramming, shooting).
  let physicalTrigger: 'intervene' | 'hostile' | 'back_away' | null = null;
  const offHurt = s.ctx.events.on('hurt', (e: any) => {
    const v = e?.victim as Entity | undefined;
    const src = e?.damage?.source as Entity | undefined;
    if (!v || !isPlayerSource(g, src)) return;
    const withGun = e?.damage?.type === 'bullet';
    if (v === ramiro.a) {
      fsm.recordPlayerAssault('aggressor', withGun);
      physicalTrigger ??= 'intervene';
    } else if (v === braulio.a || witnesses.some(w => w.a === v)) {
      fsm.recordPlayerAssault('victim', withGun);
      physicalTrigger = 'hostile';
    }
  });
  const offShot = s.ctx.events.on('gunshot', (e: any) => {
    if (!isPlayerSource(g, e?.who)) return;
    if (d2(e?.pos ?? g.pos, stage.center) < 35) {
      fsm.recordPlayerGunshot();
      physicalTrigger ??= 'intervene';
    }
  });
  s.f.defer(offHurt);
  s.f.defer(offShot);

  // Subtle radar blip so the player can always spot the traffic clash on the street.
  s.blip({ pos: () => stage.center, icon: 'car', color: 'amber', label: ACT_TITLE });
  s.goal(GOALS.watch.es, GOALS.watch.en);

  // ---- PHASE 1: WRONG-WAY APPROACH & HARD BRAKING
  fsm.advance('approach');
  await runApproachAndBrake(s, stage, rightCar, wrongCar, fsm, pace);
  if (!s.f.alive) return fsm.finalize();

  // Witnesses turn and pull out a phone / react to the screeching brakes.
  witness1.gaze(ramiro.a);
  witness2.gaze(braulio.a);
  witness1.a.play({ clip: 'take_picture', upper: true, loop: true, fade: 0.3 });

  // ---- PHASE 2: CLIMB OUT & HEATED ARGUMENT
  fsm.advance('exit');
  await driversClimbOut(s, stage, rightCar, wrongCar, braulio, ramiro, pace);
  if (!s.f.alive) return fsm.finalize();

  fsm.advance('argue');
  s.goal(GOALS.decide.es, GOALS.decide.en);

  // First two explosive lines establish the wrong-way offense immediately.
  const actors = { ramiro, braulio, witness: witness1 };
  braulio.a.play({ clip: 'point', upper: true, loop: false, fade: 0.15 });
  await speakLine(s, ARGUE_LINES[0], actors, pace);
  if (!s.f.alive) return fsm.finalize();
  if (!physicalTrigger) {
    ramiro.a.play({ clip: 'm_gestic_talk_angry_01', upper: true, loop: true, fade: 0.15 });
    await speakLine(s, ARGUE_LINES[1], actors, pace);
    ramiro.a.stop?.('m_gestic_talk_angry_01', 0.2);
  }
  if (!s.f.alive) return fsm.finalize();

  // ---- PLAYER AGENCY WINDOW (Defuse / Back Away / Intervene, or physical action)
  let picked: 'defuse' | 'back_away' | 'intervene' | 'hostile' = physicalTrigger ?? 'back_away';
  if (!physicalTrigger) {
    if (opts.autoChoice) {
      picked = opts.autoChoice;
    } else if (d2(g.pos, stage.center) > 32) {
      // Player walked/drove far away during the standoff -> organic back away.
      picked = 'back_away';
    } else {
      // Continue shouting in the background while the player chooses or acts physically.
      let choiceIdx = 1;
      const winner = await s.any(
        async q => {
          choiceIdx = await q.choice(CHOICE_PROMPT, CHOICE_OPTIONS, {
            who: stage.street,
            timeout: g.testing ? 2 : 12,
            fallback: 1,
            label: 'bocina_choice',
          });
        },
        async q => {
          await q.f.until(() => {
            if (physicalTrigger) return true;
            if (d2(g.pos, stage.center) > 32) {
              physicalTrigger = 'back_away';
              return true;
            }
            return false;
          }, 'bocina_physical');
        },
        async q => {
          await q.wait(1.8 / pace);
          await speakLine(q, ARGUE_LINES[2], actors, pace);
          await q.wait(0.8 / pace);
          await speakLine(q, WITNESS_ARGUE, actors, pace);
          await q.wait(0.8 / pace);
          await speakLine(q, ARGUE_LINES[3], actors, pace);
          // Never resolve this background banter branch before timeout/choice.
          await q.wait(999);
        },
      );
      if (winner === 1) {
        picked = physicalTrigger ?? 'intervene';
      } else {
        picked = choiceIdx === 0 ? 'defuse' : choiceIdx === 2 ? 'intervene' : 'back_away';
      }
    }
  }
  if (!s.f.alive) return fsm.finalize();

  // ---- PATH A: DEFUSE ATTEMPT
  if (picked === 'defuse') {
    const armed = playerHoldingFirearm(g);
    s.faceMe(stage.center);
    await speakLine(s, DEFUSE_LINES.playerStart, actors, pace);
    if (!s.f.alive) return fsm.finalize();
    ramiro.gaze(s.me);
    braulio.gaze(s.me);
    setActorPose(g, ramiro.a, ramiro.pos, yawTo(ramiro.pos, s.pos));
    setActorPose(g, braulio.a, braulio.pos, yawTo(braulio.pos, s.pos));

    if (armed) {
      // Realistic consequence: trying to "calm down" while waving a gun provokes panic/escalation!
      fsm.attemptDefuse(true, true);
      await speakLine(s, DEFUSE_LINES.armedDefuseFail, actors, pace);
      picked = 'intervene';
    } else {
      await speakLine(s, DEFUSE_LINES.ramiroPushback, actors, pace);
      let firm = true;
      if (!opts.autoChoice && !physicalTrigger) {
        const subIdx = await s.choice(DEFUSE_FOLLOWUP_PROMPT, DEFUSE_FOLLOWUP_OPTIONS, {
          who: SPEAKERS.ramiro,
          timeout: g.testing ? 2 : 10,
          fallback: 0,
          label: 'bocina_defuse_followup',
        });
        firm = subIdx === 0;
      }
      if (!physicalTrigger && fsm.attemptDefuse(false, firm)) {
        await speakLine(s, DEFUSE_LINES.playerClose, actors, pace);
        ramiro.a.expression = 'neutral';
        braulio.a.expression = 'smile';
        await speakLine(s, DEFUSE_LINES.ramiroFold, actors, pace);
        await speakLine(s, DEFUSE_LINES.braulioThanks, actors, pace);
        witness1.a.play({ clip: 'clap', upper: true, loop: false, fade: 0.2 });
        await clearCarsCalmly(s, stage, rightCar, wrongCar, braulio, ramiro, pace, false);
        return applyConsequences(s, stage, fsm, opts);
      } else {
        picked = 'intervene';
      }
    }
  }

  // ---- PATH B & C: FISTFIGHT + OPTIONAL WEAPON ESCALATION
  if (picked === 'intervene') {
    fsm.chooseIntervene();
    if (!physicalTrigger) {
      s.faceMe(ramiro.pos);
      await speakLine(s, INTERVENE_LINES.playerChallenge, actors, pace);
      await speakLine(s, INTERVENE_LINES.ramiroSnap, actors, pace);
    }
  } else if (picked === 'back_away') {
    fsm.chooseBackAway();
  }

  // Start the fistfight!
  fsm.advance('brawl');
  s.goal(
    fsm.stance === 'intervene' || fsm.stance === 'hostile' ? GOALS.fight.es : GOALS.watch.es,
    fsm.stance === 'intervene' || fsm.stance === 'hostile' ? GOALS.fight.en : GOALS.watch.en,
  );

  // Brief choreographed fistfight opening so the traffic brawl is always visible on the asphalt.
  const interruptedDuringBrawl = await npcFistfightExchange(
    s,
    stage,
    braulio,
    ramiro,
    witnesses,
    fsm,
    () =>
      (fsm.stance === 'intervene' || fsm.stance === 'hostile') &&
      (physicalTrigger !== null || d2(g.pos, ramiro.pos) < 3.4),
    pace,
  );
  if (!s.f.alive) return fsm.finalize();

  // If the player stepped in, or if we reached escalation, resolve the active fight!
  if (fsm.stance === 'intervene' || fsm.stance === 'hostile' || interruptedDuringBrawl) {
    // Check whether Ramiro escalates to blade or handgun!
    const esc = fsm.escalation !== 'none' ? fsm.escalation : fsm.triggerEscalation(0.65, 4.0);
    if (esc === 'blade') {
      await runBladeEscalation(s, stage, rightCar, ramiro, braulio, witnesses, pace);
      s.goal(GOALS.disarmBlade.es, GOALS.disarmBlade.en);
      releaseCombat = engageAggressorCombat(s, ramiro, 'machete');
    } else if (esc === 'handgun') {
      await runHandgunEscalation(s, stage, rightCar, ramiro, braulio, witnesses, pace);
      s.goal(GOALS.disarmGun.es, GOALS.disarmGun.en);
      releaseCombat = engageAggressorCombat(s, ramiro, 'service_pistol');
    } else {
      releaseCombat = engageAggressorCombat(s, ramiro, 'fists');
    }

    // Live combat until Ramiro is neutralized/surrenders, OR the player backs off (>34m).
    const combatStart = s.f.t;
    await s.f.step(
      'bocina_combat',
      s.f.poll(() => {
        if (!ramiro.alive || (ramiro.a.hp ?? 100) <= 28 || s.down(ramiro.a)) {
          fsm.markAggressorStopped(true);
          return true;
        }
        if (d2(g.pos, stage.center) > 36 && s.f.t - combatStart > 2.5) {
          fsm.chooseBackAway();
          return true;
        }
        // Keep a sensible cap in automated/idle cases so the street encounter never hangs forever.
        if (s.f.t - combatStart > (g.testing ? 8 : 48)) {
          fsm.markAggressorStopped(true);
          return true;
        }
        return false;
      }, 'bocina_combat'),
      {
        do: 'script',
        tick: () => {
          // Bot helper in automated tests: land non-lethal blows on Ramiro until he surrenders.
          ramiro.a.damage?.({
            amount: 24,
            type: 'melee',
            point: ramiro.pos,
            dir: [0, 0, 1],
            impulse: 30,
            source: s.me,
            weapon: 'fists',
          });
        },
      },
    );

    // Stop combat AI cleanly and play Ramiro's non-gory surrender / disarmament!
    releaseCombat?.();
    releaseCombat = null;

    if (fsm.aggressorDown && ramiro.alive) {
      const c: any = s.ctx.combat;
      try {
        c?.dropWeapon?.(ramiro.a);
      } catch {
        /* ignore */
      }
      ramiro.stop();
      (ramiro.a as any).surrendered = true;
      ramiro.a.expression = 'scared';
      ramiro.a.play({ clip: 'hands_up_idle', loop: true, fade: 0.2 });
      await speakLine(s, RESOLVE_LINES.ramiroSurrender, actors, pace);
      relieved(braulio);
      if (braulio.alive && !fsm.playerHitVictim) {
        braulio.a.expression = 'smile';
        braulio.gaze(s.me);
        await speakLine(s, RESOLVE_LINES.braulioGrateful, actors, pace);
      }
    }
  } else {
    // Player backed away / stayed on the sidewalk watching the road-rage unfold natively.
    const esc = fsm.escalation !== 'none' ? fsm.escalation : fsm.triggerEscalation(0.6, 4.0);
    if (esc === 'blade') {
      const { said } = await runBladeEscalation(s, stage, rightCar, ramiro, braulio, witnesses, pace);
      ramiro.a.play({ clip: 'swing_1h_a', loop: false, fade: 0.08 });
      s.sfx('blade_swing', ramiro.pos, { gain: 0.72 });
      await s.wait(0.75 / pace);
      // Nobody steps in, so the frightened man gets to finish what he is saying.
      await said;
    } else if (esc === 'handgun') {
      const { said } = await runHandgunEscalation(s, stage, rightCar, ramiro, braulio, witnesses, pace);
      await s.wait(0.9 / pace);
      await said;
    }
    // Distant siren cue snaps Ramiro out of his rage so the street scene resolves cleanly.
    s.sfx('siren_blip', stage.center, { gain: 0.65 });
    await speakLine(s, RESOLVE_LINES.ramiroFlee, actors, pace);
    try {
      (s.ctx.combat as any)?.holster?.(ramiro.a, true);
    } catch {
      /* ignore */
    }
    // He gets up once the weapon is really put away.
    await s.wait(0.55 / pace);
    relieved(braulio);
    await speakLine(s, RESOLVE_LINES.braulioShaken, actors, pace);
    await clearCarsCalmly(s, stage, rightCar, wrongCar, braulio, ramiro, pace, true);
  }

  return applyConsequences(s, stage, fsm, opts);
}

async function runBladeEscalation(
  s: Scr,
  stage: RoadStage,
  rightCar: Vehicle,
  ramiro: Body,
  braulio: Body,
  witnesses: Body[],
  pace: number,
): Promise<{ said: Promise<void> }> {
  const c: any = s.ctx.combat;
  await speakLine(s, ESCALATE_LINES.blade.draw, { ramiro, braulio, witness: witnesses[0] }, pace);
  c?.give?.(ramiro.a, 'machete');
  c?.equip?.(ramiro.a, 'machete');
  s.sfx('weapon_draw', ramiro.pos, { gain: 0.72 });
  s.sfx('crowd_gasp', witnesses[0].pos, { gain: 0.75 });
  scatterWitnesses(s, stage, witnesses, ramiro.a);
  // Braulio backs off with his hands up, as far as his own bumper lets him.
  const [left] = within(rightCar, braulio.pos), nose = rightCar.spec.dims[2] / 2;
  const retreat = beside(s.g, rightCar, clamp(left, -0.4, 0.4), nose + 0.5);
  scared(braulio);
  void stride(s, braulio, [retreat], { speed: 1.5 * pace, face: ramiro.pos, eyes: ramiro.a }).catch(() => {});
  const said = speakLine(s, ESCALATE_LINES.blade.react, { ramiro, braulio, witness: witnesses[0] }, pace, false)
    .then(() => { if (braulio.alive) braulio.a.expression = 'scared'; }, () => {});
  await s.wait(0.5 / pace);
  return { said };
}

/** Frightened until the weapon is down: the pose stays while he talks and backs off. */
function scared(b: Body) {
  b.a.expression = 'scared';
  b.a.play({ clip: 'hands_up_idle', loop: true, fade: 0.16, root: 'none' } as any);
}
/** The weapon is down or gone: he stands up straight again. */
function relieved(b: Body) {
  if (!b.alive) return;
  b.a.gait.crouch = 0;
  b.a.stop?.(undefined, 0.35);
}

async function runHandgunEscalation(
  s: Scr,
  stage: RoadStage,
  rightCar: Vehicle,
  ramiro: Body,
  braulio: Body,
  witnesses: Body[],
  pace: number,
): Promise<{ said: Promise<void> }> {
  const c: any = s.ctx.combat;
  await speakLine(s, ESCALATE_LINES.handgun.draw, { ramiro, braulio, witness: witnesses[0] }, pace);
  c?.give?.(ramiro.a, 'service_pistol', 15);
  c?.equip?.(ramiro.a, 'service_pistol');
  s.sfx('weapon_draw', ramiro.pos, { gain: 0.75 });
  ramiro.a.play({ clip: 'pistol_aim', upper: true, loop: true, fade: 0.12 });
  await s.wait(0.35 / pace);

  // Dramatic skyward warning shot: real muzzle flash, sound, camera shake, zero harm to bystanders!
  const y = ramiro.a.yaw ?? stage.yaw;
  const from: P3 = [ramiro.pos[0] + Math.sin(y) * 0.45, ramiro.pos[1] + 1.55, ramiro.pos[2] + Math.cos(y) * 0.45];
  const dir: P3 = [Math.sin(y) * 0.18, 0.96, Math.cos(y) * 0.18];
  if (c?.fire) {
    c.fire(ramiro.a, 'service_pistol', from, dir);
  } else {
    s.sfx('gun_pistol', from, { gain: 0.9 });
  }
  s.ctx.camera?.shake?.(0.08, 0.22);
  s.sfx('crowd_gasp', witnesses[0].pos, { gain: 0.85 });
  scatterWitnesses(s, stage, witnesses, ramiro.a);
  // Report NPC gunfire realistically to police (attributed to Ramiro, NOT the player).
  s.ctx.police?.crime?.('shooting', stage.center, 4, ramiro.a);

  // Braulio ducks round the front corner of his own taxi and stays down beside
  // the wheel, on the side away from the gun.
  const [gun] = within(rightCar, ramiro.pos), side = gun > 0 ? -1 : 1, [w, , l] = rightCar.spec.dims;
  const axle = Math.max(l * 0.2, ...(rightCar.spec.wheels ?? []).map((q: any) => q.pos[2]));
  const corner = beside(s.g, rightCar, side * (w / 2 + 0.35), l / 2 + 0.4), wheel = beside(s.g, rightCar, side * (w / 2 + 0.42), axle);
  braulio.a.expression = 'scared';
  // The fighting stance would keep him upright and hold his legs: off with it, he runs bent double.
  braulio.a.stop?.(undefined, 0.16);
  braulio.a.gait.crouch = 1;
  s.f.defer(() => { braulio.a.gait.crouch = 0; });
  void stride(s, braulio, [corner, wheel], { speed: 2.5 * pace, face: 'ahead', then: ramiro.pos, eyes: ramiro.a })
    .then(there => { if (there && braulio.a.gait.crouch) braulio.a.play({ clip: 'crouch_idle', loop: true, fade: 0.3 }); }, () => {});
  const said = speakLine(s, ESCALATE_LINES.handgun.react, { ramiro, braulio, witness: witnesses[0] }, pace, false)
    .then(() => { if (braulio.alive) braulio.a.expression = 'scared'; }, () => {});
  await s.wait(1.6 / pace);
  return { said };
}
