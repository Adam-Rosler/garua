// Desktop 3D KARAOKE activity staged on the open pedestrian bar plaza of Pasaje San Ramón.
// Clean 3/4 staging so the portable glowing karaoke monitor (unclipped text), handheld mic attached to
// the singer's hand bone (grip_r) with rock/movement-style live singing IK, Maribel MC, AND a reacting
// adult bar crowd are all clearly visible simultaneously. Uses GARÚA's own Causa FM songs (0 extra audio bytes).
import type { Human } from '../../actors/human';
import type { Game } from '../game';
import type { ActDef, Spot } from '../acts';
import type { Scr } from '../script';
import type { AudioSystem, Snd } from '../../audio';
import { SR } from '../../audio/core';
import { T as DSP_T } from '../../audio/dsp/layout';
import type { Tape } from '../../audio/stream';
import { Cancelled } from '../flow';
import { T, ahead, floorAt, yawTo } from '../util';
import { quat } from '../../core/math';
import { el, hasDom, key } from '../minis';
import { box, lathe, put, rod } from '../dressing';
import { thing } from '../acts/shapes';
import { MEDAL, medalOf } from '../acts/common';
import { VICIO_VENUES } from './venues';
import { KaraokeGame, type KaraokeSong } from './karaoke.core';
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

const V = VICIO_VENUES.karaoke;
const LANE_COLORS = ['#f2a900', '#7dd8d1', '#ff7b54', '#c59bff'];
const LANE_KEYS_3 = ['left', 'back', 'right'] as const;
const LANE_KEYS_4 = ['left', 'back', 'right', 'fwd'] as const;
const LANE_PAD_4 = ['jump', 'use', 'melee', 'sprint'] as const;

/** Portable rolling bar karaoke AV cart + wide TV bezel + flanking PA speakers (removed on exit). */
export function karaokeBoothModel(g: Game) {
  return regModel(g, 'karaoke_booth_v2', M => {
    const dark = M('kr_dark', [0.04, 0.045, 0.055], 0.40, 0.35);
    const steel = M('kr_steel', [0.32, 0.34, 0.36], 0.35, 0.82);
    const wood = M('kr_wood', [0.22, 0.11, 0.05], 0.45);
    const gold = M('kr_gold', [0.88, 0.65, 0.16], 0.28, 0.88);
    const speaker = M('kr_spk', [0.025, 0.028, 0.032], 0.65);
    const ledA = M('kr_led_a', [0.02, 0.02, 0.02], 0.3, 0, { shading: 'emissive', emissive: [14, 9, 1] });
    const ledB = M('kr_led_b', [0.02, 0.02, 0.02], 0.3, 0, { shading: 'emissive', emissive: [2, 12, 11] });
    const meshes = [
      // Rolling AV cabinet on 4 steel casters + amplifier deck with glowing VU strips
      box(0.50, 0.40, 0.24, wood, [0, 0.09, 0]),
      box(0.52, 0.025, 0.26, dark, [0, 0.89, 0]),
      box(0.42, 0.06, 0.02, dark, [0, 0.66, 0.24]),
      box(0.16, 0.012, 0.012, ledA, [-0.14, 0.72, 0.255]),
      box(0.16, 0.012, 0.012, ledB, [0.14, 0.72, 0.255]),
      // Caster wheels under AV cart
      ...([-0.42, 0.42] as const).flatMap(cx =>
        ([-0.18, 0.18] as const).map(cz =>
          put(lathe([[0.001, 0], [0.042, 0], [0.042, 0.03], [0.001, 0.03]], 12, dark), [cx - 0.015, 0.042, cz], 0, 0, Math.PI / 2),
        ),
      ),
      // Dual steel upright TV stand posts + wide 16:9 TV frame (centered at y = 1.38)
      rod([-0.18, 0.90, -0.02], [-0.18, 1.38, -0.02], 0.024, steel, 10),
      rod([0.18, 0.90, -0.02], [0.18, 1.38, -0.02], 0.024, steel, 10),
      box(0.58, 0.34, 0.036, dark, [0, 1.04, 0]),
      // Subtle brass trim around TV bezel
      box(0.59, 0.012, 0.04, gold, [0, 1.71, 0]),
      box(0.59, 0.012, 0.04, gold, [0, 1.03, 0]),
      // Flanking PA speaker on the left of the cart
      box(0.18, 0.36, 0.17, speaker, [-0.74, 0, 0.04]),
      put(lathe([[0.001, 0], [0.105, 0], [0.105, 0.012], [0.088, 0.016], [0.001, 0.016]], 18, dark), [-0.74, 0.26, 0.21], 0, Math.PI / 2),
      put(lathe([[0.001, 0], [0.075, 0], [0.075, 0.012], [0.060, 0.016], [0.001, 0.016]], 16, gold), [-0.74, 0.54, 0.21], 0, Math.PI / 2),
    ];
    return meshes;
  }, 95);
}

/** Realistic 3D handheld dynamic stage microphone built along +Y in grip_r socket coordinates. */
export function handheldMicModel(g: Game) {
  return regModel(g, 'karaoke_hand_mic_v2', M => {
    const body = M('kr_mic_body', [0.04, 0.045, 0.052], 0.38, 0.45);
    const chrome = M('kr_mic_chrome', [0.78, 0.80, 0.82], 0.22, 0.94);
    const mesh = M('kr_mic_mesh', [0.64, 0.66, 0.70], 0.48, 0.82);
    const ring = M('kr_mic_ring', [0.90, 0.66, 0.14], 0.28, 0.88);
    // Spherical wire-mesh grille centered at y = 0.145
    const ballProf: [number, number][] = Array.from({ length: 11 }, (_, i) => {
      const a = (i / 10) * Math.PI;
      return [Math.max(0.001, Math.sin(a) * 0.027), 0.145 - Math.cos(a) * 0.029];
    });
    return [
      // Tapered matte-black microphone handle centered right in the closed fist (y = -0.07..0.108)
      lathe([[0.001, -0.072], [0.011, -0.070], [0.013, -0.02], [0.016, 0.05], [0.019, 0.108], [0.001, 0.108]], 16, body),
      // Gold accent collar + chrome ring below grille
      lathe([[0.0185, 0.105], [0.0205, 0.108], [0.0205, 0.118], [0.019, 0.120]], 16, chrome),
      // Silver wire-mesh ball capsule
      lathe(ballProf, 18, mesh),
      // Equatorial trim ring on the ball grille
      lathe([[0.0265, 0.142], [0.0282, 0.143], [0.0282, 0.148], [0.0265, 0.149]], 18, ring),
    ];
  }, 70);
}

/** Paint a crisp unclipped 16:9 karaoke monitor screen with generous padding and exact song details. */
export function makeKaraokeScreen(g: Game, boothPos: [number, number, number], boothYaw: number, song?: KaraokeSong) {
  return vicioSheet(
    g,
    localToWorld(g, boothPos, boothYaw, 0, 1.38, 0.046),
    boothYaw,
    1.08,
    0.61,
    (ctx2, w, h) => {
      const bg = ctx2.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#10242e');
      bg.addColorStop(1, '#071216');
      ctx2.fillStyle = bg;
      ctx2.fillRect(0, 0, w, h);

      // Clean double-line golden frame well inside the edge (zero clipping!)
      const m = Math.round(w * 0.04);
      ctx2.strokeStyle = '#f2a900';
      ctx2.lineWidth = Math.max(3, w * 0.012);
      ctx2.strokeRect(m, m, w - m * 2, h - m * 2);

      const maxW = w - m * 3.4;
      ctx2.textAlign = 'center';
      ctx2.textBaseline = 'middle';

      // Top header badge
      ctx2.fillStyle = '#f2a900';
      ctx2.font = `900 ${Math.round(h * 0.145)}px system-ui, sans-serif`;
      ctx2.fillText('KARAOKE EN VIVO', w * 0.5, h * 0.25, maxW);

      // Center live song title or inviting bar line
      ctx2.fillStyle = '#fff6df';
      ctx2.font = `800 ${Math.round(h * 0.135)}px system-ui, sans-serif`;
      ctx2.fillText(song ? `♪ ${song.title}` : 'PASAJE SAN RAMÓN', w * 0.5, h * 0.50, maxW);

      ctx2.fillStyle = '#8ad8d1';
      ctx2.font = `700 ${Math.round(h * 0.095)}px system-ui, sans-serif`;
      ctx2.fillText(song ? `${song.artist} · MIRAFLORES` : 'MIRAFLORES · LIMA', w * 0.5, h * 0.68, maxW);

      // Decorative equalizer bars across the lower band
      const bars = 16;
      const bw = (w - m * 4) / bars;
      for (let i = 0; i < bars; i++) {
        const bh = h * (0.04 + 0.09 * Math.abs(Math.sin(i * 0.85 + 0.7)));
        ctx2.fillStyle = i % 3 === 0 ? '#f2a900' : i % 3 === 1 ? '#7dd8d1' : '#ff7b54';
        ctx2.fillRect(m * 2 + i * bw + 3, h * 0.88 - bh, bw - 6, bh);
      }
    },
    { kind: 'screen', res: 320 },
  );
}

/** Streams one of GARÚA's own Causa FM MP3s via the game's AudioSystem without a second AudioContext. */
class KaraokeTrackPlayer {
  private tape?: Tape;
  private voice?: Snd;
  private clock: number;
  private stopped = false;

  constructor(private g: Game, private song: KaraokeSong, private pos: [number, number, number]) {
    this.clock = song.startAt;
    const a = g.ctx.audio as AudioSystem | undefined;
    if (!a?.ok || !a.deck?.tape || g.testing || g.ctx.params?.has?.('nomusic')) return;
    const from = Math.round(song.startAt * SR);
    const dur = song.endAt - song.startAt + 1.2;
    this.tape = a.deck.tape([{ f: song.file, at: 0, from, n: Math.round(dur * SR), gain: 0.95 }], { world: true }) ?? undefined;
  }

  start() {
    const a = this.g.ctx.audio as AudioSystem | undefined;
    if (!this.tape || !a?.ok || this.stopped) return;
    this.tape.start();
    const send = 0.45 * ((this.g.ctx.settings?.user as any)?.music ?? 0.6);
    this.voice = a.voices.gen(DSP_T.STREAM, {
      as: `karaoke · ${this.song.title}`,
      src: this.tape.k,
      pos: this.pos,
      world: true,
      clear: true,
      send,
      prio: 3,
      min: 6,
      max: 28,
      gain: 1,
      fade: 0.05,
    }, 'music');
  }

  tick(dt: number, paused: boolean): number {
    this.tape?.pause?.(paused);
    if (paused) return this.clock;
    const prev = this.clock;
    this.clock += dt;
    const a = this.g.ctx.audio as AudioSystem | undefined;
    if (this.tape?.started && !this.g.testing && a?.actx?.state === 'running' && this.tape.pos > 0) {
      const target = this.song.startAt + this.tape.pos / SR;
      const drift = target - this.clock;
      this.clock = Math.max(prev, this.clock + drift * (Math.abs(drift) > 0.1 ? 1 : Math.min(1, dt * 12)));
    }
    return this.clock;
  }

  stop() {
    if (this.stopped) return;
    this.stopped = true;
    this.voice?.stop(0.12);
    this.tape?.close();
  }
}

export async function runKaraoke(s: Scr, at: Spot) {
  const g = s.g, c = s.ctx, I = c.input, P: any = c.player, me = s.me;
  requireOnFoot(s, at);

  const origin: [number, number, number] = [at.pos[0], floorAt(c, at.pos[0], at.pos[2], at.pos[1] + 0.8), at.pos[2]];
  const yaw = at.yaw;

  // Clean 3/4 plaza staging on Pasaje San Ramón:
  // - Angled karaoke monitor cart on the left-back (-0.88, -0.58) turned cleanly toward BOTH camera & singer (ZERO occlusion!)
  // - Singer at (+0.32, +0.16) facing 3/4 toward crowd & camera while glancing toward screen
  // - Maribel MC on the right (+1.32, -0.22) cheering & clapping
  // - 4 adult bar patrons arrayed around the patio reacting live to combos & misses
  const boothPos = localToWorld(g, origin, yaw, -0.88, 0, -0.58, true);
  const boothYaw = yaw + 0.36;
  const hostPos = localToWorld(g, origin, yaw, 1.32, 0, -0.22, true);
  const maribel = takeHost(s, V.host.id, hostPos, yawTo(hostPos, me.pos));
  maribel.a.name = V.host.name;

  const booth = thing(g, karaokeBoothModel(g), boothPos, quat.euler([0, 0, 0, 1], boothYaw, 0, 0), 1);
  let monitor = makeKaraokeScreen(g, boothPos, boothYaw);
  const micH = handheldMicModel(g);
  let micAtt: any = null;

  s.f.defer(() => {
    booth.remove();
    monitor.remove();
    micAtt?.remove?.();
  });
  // Warm fiesta lights illuminating screen, singer, Maribel, and bar crowd cleanly at night
  addNightLight(s, localToWorld(g, origin, yaw, -0.2, 2.5, 0.8), 14, [72, 42, 24]);
  addNightLight(s, localToWorld(g, origin, yaw, 0.8, 2.2, 1.8), 10, [48, 36, 56]);

  const diff = await pickDifficulty(s, V);
  if (diff === -1) return;
  const bet = await pickStake(s, V);

  const sim = new KaraokeGame(diff);
  // Refresh monitor texture to show the exact selected song title & artist!
  monitor.remove();
  monitor = makeKaraokeScreen(g, boothPos, boothYaw, sim.song);

  let settled = false;
  s.f.defer(() => {
    if (!settled && bet > 0 && sim.judged === 0) {
      g.economy.add(bet, T('Apuesta devuelta', 'Bet returned'));
    }
  });

  (c.combat as any)?.holster?.(me, true);
  if (micH) {
    micAtt = (me as unknown as Human).attach?.(micH, 'grip_r', [0, 0, 0], quat.euler([0, 0, 0, 1], 0, 0.25, 0) as any);
  }
  s.f.defer(g.hush(origin, 12));
  P.lock?.('karaoke');
  P.puppet?.(true);
  maribel.puppet = true;
  const track = new KaraokeTrackPlayer(g, sim.song, boothPos);

  s.f.defer(() => {
    track.stop();
    const hm = me as unknown as Human;
    hm.ikR = hm.ikL = null;
    (hm as any).ikRq = (hm as any).ikLq = null;
    if (hm.grasp) { hm.grasp[0] = null; hm.grasp[1] = null; }
    me.gait.crouch = 0;
    me.speaking = 0;
    me.expression = undefined;
    me.lookAt = null;
    P.puppet?.(false);
    P.unlock?.('karaoke');
    maribel.puppet = false;
    me.stop?.(undefined, 0.18);
    maribel.a.stop?.(undefined, 0.18);
    I.clear?.(k => k === 'fwd' || k === 'back' || k === 'left' || k === 'right');
    I.suppressPadUntilUp?.();
  });

  const singerPos = localToWorld(g, origin, yaw, 0.34, 0, 0.18, true);
  // Singer faces 3/4 toward the plaza crowd & camera (clearly showing face, handheld mic, and NEVER hiding the screen on the left!)
  const singerBaseYaw = yaw + 0.42;
  putActor(g, me, singerPos, singerBaseYaw);
  putActor(g, maribel.a, hostPos, yawTo(hostPos, singerPos));
  maribel.a.play({ clip: 'clap', loop: true, fade: 0.25 });

  // Four adult Miraflores bar patrons watching & reacting live around the plaza
  const fanSpecs: [string, string, number, number][] = [
    ['kr_fan1', 'listener', -1.85, 0.78],
    ['kr_fan2', 'photographer', 1.80, 0.86],
    ['kr_fan3', 'crowd', -1.42, 1.72],
    ['kr_fan4', 'paloma', 1.48, 1.68],
  ];
  const fans = fanSpecs.map(([id, look, lx, lz]) => {
    const fp = localToWorld(g, origin, yaw, lx, 0, lz, true);
    const b = s.npc(id, look, fp, yawTo(fp, singerPos), { tough: true, gaze: true });
    b.put(fp, yawTo(fp, singerPos));
    b.a.play({ clip: 'listen', loop: true, fade: 0.2 });
    return b;
  });
  const crowdTarget = localToWorld(g, origin, yaw, -0.2, 1.45, 2.2);

  // Clean wide 3/4 stage camera: monitor on left, animated singer with handheld mic in center, Maribel on right, patrons framing both sides
  s.f.defer(s.cine.take());
  s.cine.shot({
    from: () => localToWorld(g, origin, yaw, 0.08, 1.62, 3.05),
    look: () => localToWorld(g, origin, yaw, -0.08, 1.24, -0.22),
    fov: 48,
    clear: false,
    hand: 0.12,
  });

  // Build rhythm highway + karaoke lyrics HUD
  injectVicioCss();
  const lanes = sim.song.lanes;
  const laneKeys = lanes === 4 ? LANE_KEYS_4 : LANE_KEYS_3;
  const queuedHits: number[] = [];
  let uiQuit = false;
  let headTitle!: HTMLElement, headMsg!: HTMLElement, headScore!: HTMLElement;
  let lyricBig!: HTMLElement, lyricSmall!: HTMLElement;
  let laneEls: HTMLElement[] = [], padEls: HTMLButtonElement[] = [], noteEls: HTMLElement[] = [];
  let root: HTMLElement | null = null;

  if (hasDom()) {
    headTitle = el('b', '', sim.song.title);
    headMsg = el('em', '', g.hud.t(T('¡Agarra el ritmo!', 'Catch the groove!')));
    headScore = el('strong', '', '0%');
    lyricBig = el('big', '', '♪ ' + sim.song.title);
    lyricSmall = el('small', '', sim.song.artist);

    const grid = el('div', 'gv-lanes');
    grid.style.gridTemplateColumns = `repeat(${lanes}, 1fr)`;
    const labels = lanes === 4 ? ['A', 'S', 'D', 'W'] : ['A', 'S', 'D'];
    for (let l = 0; l < lanes; l++) {
      const tr = el('div', 'gv-track');
      tr.style.setProperty('--lane', LANE_COLORS[l]);
      const pad = el('button', 'gv-pad', labels[l]) as HTMLButtonElement;
      pad.type = 'button';
      pad.onpointerdown = e => { e.preventDefault(); queuedHits.push(l); pad.classList.add('on'); };
      const up = () => pad.classList.remove('on');
      pad.onpointerup = up; pad.onpointercancel = up; pad.onpointerleave = up;
      tr.append(el('div', 'gv-hitline'), pad);
      laneEls.push(tr);
      padEls.push(pad);
      grid.append(tr);
    }

    noteEls = sim.notes.map(n => {
      const e = el('div', 'gv-note');
      e.style.setProperty('--lane', LANE_COLORS[n.lane]);
      e.hidden = true;
      laneEls[n.lane].append(e);
      return e;
    });

    const quitBtn = el('button', 'gv-btn quit', g.hud.t(T('Salir', 'Leave'))) as HTMLButtonElement;
    quitBtn.type = 'button';
    quitBtn.onclick = () => { uiQuit = true; };
    const keys = el(
      'div', 'gv-keys',
      ...laneKeys.map((a, i) => el('span', '', key(g, a), String(i + 1))),
      el('span', '', g.hud.t(T('o toca las pistas', 'or tap the pads'))),
      quitBtn,
    );
    root = el(
      'div', 'gv-box',
      el('div', 'gv-head', headTitle, headMsg, headScore),
      el('div', 'gv-lyric', lyricBig, lyricSmall),
      grid,
      keys,
    );
    g.hud.mini('karaoke', root);
    s.f.defer(() => g.hud.mini(null, root!));
  }

  track.start();
  let quipN = 0;
  let crowdMood: 'idle' | 'groove' | 'hype' | 'cold' = 'idle';
  const padFlash = new Float32Array(lanes);
  const mouthOut = [0, 0, 0];

  const setCrowdMood = (next: 'idle' | 'groove' | 'hype' | 'cold') => {
    if (next === crowdMood) return;
    crowdMood = next;
    if (next === 'hype') {
      maribel.a.play({ clip: 'cheer', loop: true, fade: 0.2 });
      fans.forEach((f, idx) => f.a.play({ clip: idx % 2 === 0 ? 'cheer' : 'dance', loop: true, fade: 0.25 }));
    } else if (next === 'groove') {
      maribel.a.play({ clip: 'clap', loop: true, fade: 0.2 });
      fans.forEach((f, idx) => f.a.play({ clip: idx % 2 === 0 ? 'clap' : 'nod', loop: true, fade: 0.25 }));
    } else if (next === 'cold') {
      maribel.a.play({ clip: 'listen', loop: true, fade: 0.25 });
      fans.forEach(f => f.a.play({ clip: 'listen', loop: true, fade: 0.25 }));
    } else {
      fans.forEach(f => f.a.play({ clip: 'listen', loop: true, fade: 0.25 }));
    }
  };

  await s.f.step('karaoke', s.f.poll(dt => {
    if (dt <= 0) return;
    if (g.hud.busy) {
      track.tick(0, true);
      return;
    }
    if (uiQuit || I.pressed('enter')) throw new Cancelled('left karaoke');
    if (g.downReason || me.ragdoll || me !== P.ent) throw new Cancelled('interrupted');

    const t = track.tick(dt, false);
    const missed = sim.advance(t);
    if (missed) {
      if (sim.combo === 0) setCrowdMood('cold');
      if (sim.miss % 5 === 0) speak(s, V.host.name, pickQuip(V.host.quips.bad, quipN++), 1.8);
    }

    for (let l = 0; l < lanes; l++) {
      if (I.pressed(laneKeys[l]) || I.pressed(LANE_PAD_4[l])) queuedHits.push(l);
      padFlash[l] = Math.max(0, padFlash[l] - dt);
    }

    while (queuedHits.length) {
      const l = queuedHits.shift()!;
      const grade = sim.hit(l);
      padFlash[l] = 0.18;
      if (grade === 'perfect' || grade === 'good') {
        s.sfx('ui_confirm', singerPos, { bus: 'ui', gain: grade === 'perfect' ? 0.34 : 0.24, pitch: 0.92 + l * 0.14 });
        if (sim.combo >= 8) setCrowdMood('hype');
        else if (sim.combo >= 2) setCrowdMood('groove');
        if (sim.combo > 0 && sim.combo % 10 === 0) {
          s.sfx('cheer_small', origin, { gain: 0.52 });
          speak(s, V.host.name, pickQuip(V.host.quips.good, quipN++), 2.0);
        }
      } else {
        s.sfx('ui_error', singerPos, { bus: 'ui', gain: 0.22 });
        setCrowdMood('cold');
      }
      if (padEls[l]) {
        padEls[l].classList.toggle('hit', grade === 'perfect' || grade === 'good');
        padEls[l].classList.toggle('miss', grade === 'miss' || grade === 'extra');
      }
    }

    // ---- Expressive live singer movement synced to the song BPM (rock/movement.ts style IK!)
    const beat = ((t - sim.song.startAt) * sim.song.bpm) / 60;
    const sway = Math.sin(beat * Math.PI * 0.5);
    const pulse = 0.5 + 0.5 * Math.cos(beat * Math.PI * 2);
    const singing = !!sim.currentLyric || sim.combo > 0;
    const hm = me as unknown as Human;
    const sc = hm.scale ?? 1;

    // Gentle body sway facing between the crowd and the angled monitor
    putActor(g, me, singerPos, singerBaseYaw + sway * 0.22);
    me.gait.crouch = 0.055 * pulse;
    me.speaking = singing ? 0.72 : 0;
    me.expression = sim.combo >= 6 ? 'laugh' : singing ? 'happy' : undefined;
    me.lookAt = Math.sin(beat * 0.35) > -0.25 ? crowdTarget : localToWorld(g, boothPos, boothYaw, 0, 1.38, 0.05);

    // Right hand holds the attached handheld mic right near the singer's mouth (with subtle vocal bounce)
    const lips = (me as any).bonePos?.('mouth', mouthOut) ?? null;
    const micPos = lips && Number.isFinite(lips[1])
      ? ahead(lips, me.yaw, 0.135, 0.055, -0.115) as [number, number, number]
      : ahead(me.pos, me.yaw, 0.25 * sc, 0.09 * sc, (singing ? 1.38 : 1.18) * sc) as [number, number, number];
    hm.ikR = micPos;
    (hm as any).ikRq = quat.euler([0, 0, 0, 1], me.yaw - 0.18, 0.38, -0.82);

    // Left hand gestures expressively on the beat to hype the bar crowd!
    const lift = singing ? 0.45 + 0.45 * Math.sin(beat * Math.PI * 0.5 + 0.6) : 0.15;
    hm.ikL = ahead(
      me.pos,
      me.yaw,
      (0.22 + 0.16 * lift) * sc,
      -(0.28 + 0.12 * sway) * sc,
      (0.96 + 0.52 * lift) * sc,
    ) as any;
    (hm as any).ikLq = quat.euler([0, 0, 0, 1], me.yaw + 0.45, 0.4 - lift * 1.6, 0.75);
    if (hm.grasp) { hm.grasp[0] = 'open'; hm.grasp[1] = 'handle'; }

    if (root) {
      headScore.textContent = `${sim.percent}% · ${sim.score}`;
      const fb = sim.feedback;
      const recent = fb && t - fb.at < 0.55;
      if (recent) {
        const txt = fb.grade === 'perfect'
          ? T('¡Afinado!', 'Spot on!')
          : fb.grade === 'good'
            ? T('¡Bien!', 'Good!')
            : T('¡A tiempo!', 'Watch the beat!');
        headMsg.textContent = g.hud.t(txt) + (sim.combo > 1 ? ` ×${sim.combo}` : '');
        headMsg.dataset.mood = fb.grade === 'perfect' || fb.grade === 'good' ? 'good' : 'bad';
      } else {
        headMsg.textContent = sim.combo > 2
          ? `${g.hud.t(T('Racha', 'Streak'))} ×${sim.combo}`
          : g.hud.t(T(`Meta ${sim.song.targetPct}%`, `Target ${sim.song.targetPct}%`));
        headMsg.dataset.mood = '';
      }

      const lyr = sim.currentLyric;
      const nxt = sim.nextLyric;
      if (lyr) {
        lyricBig.textContent = g.hud.t(T(lyr.es, lyr.en));
        lyricSmall.textContent = g.hud.t(T(lyr.en, lyr.es));
      } else if (nxt) {
        lyricBig.textContent = '♪  ' + g.hud.t(T('Prepárate…', 'Get ready…'));
        lyricSmall.textContent = g.hud.t(T(nxt.es, nxt.en));
      }

      const lookahead = 2.0;
      for (let i = 0; i < sim.notes.length; i++) {
        const n = sim.notes[i], ne = noteEls[i];
        const off = n.at - t;
        if (off < -0.25 || off > lookahead) {
          if (!ne.hidden) ne.hidden = true;
          continue;
        }
        if (ne.hidden) ne.hidden = false;
        const pct = (1 - off / lookahead) * 82;
        ne.style.top = pct.toFixed(1) + '%';
        ne.className = 'gv-note' + (n.grade === 'perfect' || n.grade === 'good' ? ' ok' : n.grade === 'miss' ? ' bad' : '');
      }
      for (let l = 0; l < lanes; l++) {
        if (padFlash[l] <= 0 && padEls[l]) {
          padEls[l].classList.remove('hit', 'miss');
        }
      }
    }

    return sim.over;
  }, 'karaoke'), {
    do: 'script',
    tick: dt => {
      const n = sim.nextNote;
      if (n && Math.abs(n.at - sim.time) <= Math.max(0.06, dt * 1.1)) {
        queuedHits.push(n.lane);
      }
    },
  });

  track.stop();
  settled = true;
  await settleMatch(s, V, {
    diff,
    bet,
    won: sim.won,
    medal: sim.medal,
    score: sim.percent,
    cardTitle: T(`${sim.percent}% · ${sim.song.title}`, `${sim.percent}% · ${sim.song.title}`),
    cardSub: T(`Racha máx. ×${sim.maxCombo} · ${sim.score} pts`, `Max streak ×${sim.maxCombo} · ${sim.score} pts`),
  });
}

export const karaokeAct = (_g: Game): ActDef => ({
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
  spots: g => [{ id: 'san_ramon', pos: [V.pos[0], floorAt(g.ctx, V.pos[0], V.pos[2], 60), V.pos[2]], yaw: V.yaw, mark: true }],
  done: g => medalOf(g, V.id),
  best: g => {
    const b = g.acts.best[V.id];
    const m = medalOf(g, V.id);
    if (b === undefined) return undefined;
    return m ? T(`${MEDAL[m].es} · ${b}%`, `${MEDAL[m].en} · ${b}%`) : T(`${b}%`, `${b}%`);
  },
  run: runKaraoke,
});
