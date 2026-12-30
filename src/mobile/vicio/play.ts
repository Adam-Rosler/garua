// Lazy-loaded interactive mobile stage for all 4 Lima minigames (Sapo, Karaoke, Fulbito, Paleta Frontón).
// Runs the exact same pure simulation cores as desktop with touch, keyboard, and gamepad input,
// responsive portrait & landscape rendering, synthesized WebAudio SFX, and real GARÚA karaoke tracks.
import './vicio.css';
import { assetURL } from '../../core/gbin';
import { clamp } from '../../core/math';
import type { Phone } from '../entry';
import { VICIO_VENUES, type Difficulty, type VicioGameId } from '../../game/vicio/venues';
import { SAPO_HOLES, SAPO_TABLE, SapoGame } from '../../game/vicio/sapo.core';
import { KaraokeGame } from '../../game/vicio/karaoke.core';
import { FULBITO_GOAL, FulbitoGame } from '../../game/vicio/fulbito.core';
import { FRONTON_COURT, FrontonGame, type FrontonShot } from '../../game/vicio/fronton.core';
import { formatVicioBest, updateVicioRecord } from './records';

export interface MobileVicioHost {
  ui: Phone;
  save(): void;
  exit(): void;
  night(): boolean;
}

const MEDAL_ES = ['Sin medalla', 'Bronce', 'Plata', 'Oro'];
const MEDAL_EN = ['No medal', 'Bronze', 'Silver', 'Gold'];
const LANE_HEX = ['#f2a900', '#7dd8d1', '#ff7b54', '#c59bff'];

/** Tiny zero-asset WebAudio SFX & GARÚA karaoke MP3 player using the phone's already-unlocked AudioContext. */
class StageAudio {
  private ctx?: AudioContext;
  private bus?: GainNode;
  private trackSrc?: AudioBufferSourceNode;
  private trackStartCtx = 0;
  private trackStartOff = 0;
  private req?: AbortController;

  connect(ctx?: AudioContext) {
    this.stopTrack();
    this.ctx = ctx;
    if (!ctx) return;
    if (ctx.state !== 'running') void ctx.resume().catch(() => {});
    this.bus = ctx.createGain();
    this.bus.gain.value = 0.72;
    this.bus.connect(ctx.destination);
  }

  tone(hz: number, dur = 0.09, type: OscillatorType = 'triangle', gain = 0.22, slideTo?: number) {
    const ctx = this.ctx;
    if (!ctx || !this.bus || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(hz, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(g);
    g.connect(this.bus);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  sfx(kind: 'wood' | 'brass' | 'frog' | 'kick' | 'goal' | 'post' | 'save' | 'hit' | 'miss' | 'win') {
    if (kind === 'wood') this.tone(240, 0.07, 'triangle', 0.22, 130);
    else if (kind === 'brass') { this.tone(880, 0.14, 'sine', 0.22, 1120); this.tone(1320, 0.11, 'triangle', 0.14); }
    else if (kind === 'frog') { this.tone(740, 0.16, 'sine', 0.28, 1480); this.tone(1110, 0.24, 'triangle', 0.2, 1660); }
    else if (kind === 'kick') this.tone(150, 0.09, 'sine', 0.34, 52);
    else if (kind === 'goal') { this.tone(523, 0.14, 'triangle', 0.24); setTimeout(() => this.tone(659, 0.18, 'triangle', 0.24), 70); }
    else if (kind === 'post') this.tone(620, 0.22, 'square', 0.18, 410);
    else if (kind === 'save') this.tone(200, 0.1, 'sawtooth', 0.2, 95);
    else if (kind === 'hit') this.tone(580, 0.07, 'triangle', 0.2, 720);
    else if (kind === 'miss') this.tone(190, 0.12, 'sawtooth', 0.14, 120);
    else if (kind === 'win') {
      this.tone(523, 0.14, 'triangle', 0.24);
      setTimeout(() => this.tone(659, 0.14, 'triangle', 0.24), 90);
      setTimeout(() => this.tone(784, 0.24, 'triangle', 0.26), 180);
    }
  }

  async playTrack(file: string, startAt: number, dur: number): Promise<boolean> {
    this.stopTrack();
    const ctx = this.ctx;
    if (!ctx || !this.bus) return false;
    const req = this.req = new AbortController();
    try {
      const res = await fetch(assetURL(file), { signal: req.signal });
      if (!res.ok) return false;
      const buf = await ctx.decodeAudioData(await res.arrayBuffer());
      if (this.req !== req || req.signal.aborted) return false;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.bus);
      const off = clamp(startAt, 0, Math.max(0, buf.duration - 1));
      src.start(ctx.currentTime, off, Math.min(dur + 1, buf.duration - off));
      this.trackSrc = src;
      this.trackStartCtx = ctx.currentTime;
      this.trackStartOff = off;
      return true;
    } catch {
      return false;
    }
  }

  trackTime(): number | null {
    if (!this.trackSrc || !this.ctx || this.ctx.state !== 'running') return null;
    return this.trackStartOff + (this.ctx.currentTime - this.trackStartCtx);
  }

  stopTrack() {
    this.req?.abort();
    this.req = undefined;
    if (this.trackSrc) {
      try { this.trackSrc.stop(); } catch {}
      try { this.trackSrc.disconnect(); } catch {}
      this.trackSrc = undefined;
    }
  }

  dispose() {
    this.stopTrack();
    this.bus?.disconnect();
    this.bus = undefined;
    this.ctx = undefined;
  }
}

export class MobileVicioSession {
  readonly id: VicioGameId;
  private root = document.createElement('section');
  private canvas = document.createElement('canvas');
  private ctx2!: CanvasRenderingContext2D;
  private titleEl = document.createElement('strong');
  private subEl = document.createElement('span');
  private scoreEl = document.createElement('div');
  private bannerEl = document.createElement('div');
  private controlsEl = document.createElement('div');
  private cardEl: HTMLElement | null = null;

  private audio = new StageAudio();
  private events = new AbortController();
  private keys = new Set<string>();
  private prevPadButtons = new Set<number>();
  private raf = 0;
  private lastNow = 0;
  private paused = false;
  private disposed = false;

  private diff: Difficulty = 0;
  private bet = 0;
  private committed = false;
  private settled = false;
  private phase: 'setup' | 'play' | 'result' = 'setup';

  // Active simulation instance (one of the 4 shared pure cores)
  private sapo?: SapoGame;
  private karaoke?: KaraokeGame;
  private fulbito?: FulbitoGame;
  private fronton?: FrontonGame;

  // Live touch/pointer controls state
  private holdPrimary = false;
  private dragX?: number;
  private dragY?: number;
  private queuedDive: { side: -1 | 0 | 1; high: 0 | 1 } | null = null;
  private queuedShot: FrontonShot | null = null;
  private queuedLanes: number[] = [];
  private laneButtons: HTMLButtonElement[] = [];

  constructor(id: VicioGameId, private host: MobileVicioHost) {
    this.id = id;
    const v = VICIO_VENUES[id];
    const es = host.ui.es;
    this.root.className = 'mv-stage';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', es ? v.title.es : v.title.en);

    this.titleEl.textContent = es ? v.title.es : v.title.en;
    this.subEl.textContent = es ? v.place.es : v.place.en;
    this.scoreEl.className = 'mv-score';
    const exitBtn = document.createElement('button');
    exitBtn.type = 'button';
    exitBtn.className = 'mv-exit';
    exitBtn.textContent = es ? 'Salir' : 'Leave';
    exitBtn.onclick = () => this.leave();

    const titleWrap = document.createElement('div');
    titleWrap.className = 'mv-title';
    titleWrap.append(this.titleEl, this.subEl);

    const top = document.createElement('header');
    top.className = 'mv-top';
    top.append(titleWrap, this.scoreEl, exitBtn);

    const main = document.createElement('div');
    main.className = 'mv-main';
    this.canvas.className = 'mv-canvas';
    this.bannerEl.className = 'mv-banner';
    main.append(this.canvas, this.bannerEl);

    this.controlsEl.className = 'mv-controls';
    this.root.append(top, main, this.controlsEl);
    host.ui.view.append(this.root);

    this.ctx2 = this.canvas.getContext('2d')!;
    const audioCtx = host.ui.audio.concert(true);
    this.audio.connect(audioCtx);

    this.bindInputs();
    this.resize();
    this.showSetup();
  }

  private get es(): boolean { return this.host.ui.es; }
  private t(es: string, en: string): string { return this.es ? es : en; }

  private bindInputs() {
    const { signal } = this.events;
    window.addEventListener('resize', () => this.resize(), { signal });
    window.addEventListener('keydown', e => {
      if (this.disposed || this.paused) return;
      if (e.code === 'Escape') { e.preventDefault(); this.leave(); return; }
      if (this.phase !== 'play') return;
      if (!e.repeat) this.onKeyEdge(e.code);
      this.keys.add(e.code);
      if (/^(Arrow|Space|Key[WASDEQ])$/.test(e.code)) e.preventDefault();
    }, { signal });
    window.addEventListener('keyup', e => {
      this.keys.delete(e.code);
    }, { signal });

    // Direct touch/pointer interaction on the game canvas
    const toNorm = (e: PointerEvent) => {
      const r = this.canvas.getBoundingClientRect();
      return {
        nx: clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1),
        ny: clamp((e.clientY - r.top) / Math.max(1, r.height), 0, 1),
      };
    };
    this.canvas.addEventListener('pointerdown', e => {
      if (this.phase !== 'play') return;
      e.preventDefault();
      this.canvas.setPointerCapture?.(e.pointerId);
      const { nx, ny } = toNorm(e);
      this.onCanvasPointer(nx, ny, true);
    }, { signal });
    this.canvas.addEventListener('pointermove', e => {
      if (this.phase !== 'play' || !e.buttons) return;
      const { nx, ny } = toNorm(e);
      this.onCanvasPointer(nx, ny, false);
    }, { signal });
    const endPtr = () => {
      if (this.id === 'sapo' || this.id === 'fulbito') {
        this.dragX = undefined;
        this.dragY = undefined;
      }
    };
    this.canvas.addEventListener('pointerup', endPtr, { signal });
    this.canvas.addEventListener('pointercancel', endPtr, { signal });
  }

  private onKeyEdge(code: string) {
    if (this.id === 'karaoke' && this.karaoke) {
      const lanes = this.karaoke.song.lanes;
      if (code === 'KeyA' || code === 'ArrowLeft') this.queuedLanes.push(0);
      else if (code === 'KeyS' || code === 'ArrowDown') this.queuedLanes.push(1);
      else if (code === 'KeyD' || code === 'ArrowRight') this.queuedLanes.push(2);
      else if ((code === 'KeyW' || code === 'ArrowUp' || code === 'Space') && lanes === 4) this.queuedLanes.push(3);
    } else if (this.id === 'fulbito' && this.fulbito && this.fulbito.turn === 1) {
      const high: 0 | 1 = this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0;
      if (code === 'KeyA' || code === 'ArrowLeft') this.queuedDive = { side: -1, high };
      else if (code === 'KeyD' || code === 'ArrowRight') this.queuedDive = { side: 1, high };
      else if (code === 'Space' || code === 'KeyS' || code === 'ArrowDown') this.queuedDive = { side: 0, high: 1 };
    } else if (this.id === 'fronton') {
      if (code === 'KeyQ' || code === 'ShiftLeft' || code === 'ShiftRight') this.queuedShot = 'smash';
      else if (code === 'KeyE') this.queuedShot = 'drop';
      else if (code === 'Space' || code === 'KeyJ') this.queuedShot = 'drive';
    }
  }

  private onCanvasPointer(nx: number, ny: number, down: boolean) {
    if (this.id === 'sapo') {
      // Map top table region to local [-hw, hw] × [-hd, hd]
      this.dragX = (nx - 0.5) * 2 * SAPO_TABLE.hw * 1.15;
      this.dragY = (ny - 0.45) * 2 * SAPO_TABLE.hd * 1.15;
    } else if (this.id === 'fulbito' && this.fulbito) {
      if (this.fulbito.turn === 0) {
        this.dragX = (nx - 0.5) * 2 * (FULBITO_GOAL.hw + 0.15) * 1.15;
        this.dragY = clamp((0.76 - ny) / 0.54 * FULBITO_GOAL.hh, 0.15, FULBITO_GOAL.hh + 0.1);
      } else if (down && (this.fulbito.phase === 'keep_tell' || this.fulbito.phase === 'keep_fly')) {
        // Mobile canvas shows the goal front-on: x = -hw is screen-left, x = +hw is screen-right
        const side: -1 | 0 | 1 = nx < 0.36 ? -1 : nx > 0.64 ? 1 : 0;
        const high: 0 | 1 = ny < 0.46 ? 1 : 0;
        this.queuedDive = { side, high };
      }
    } else if (this.id === 'fronton') {
      this.dragX = (nx - 0.5) * 2 * FRONTON_COURT.hw;
      this.dragY = clamp(1.3 + ((ny - 0.32) / 0.62) * (FRONTON_COURT.depth - 1.5), 1.4, FRONTON_COURT.depth - 0.4);
    } else if (this.id === 'karaoke' && down && this.karaoke) {
      const lane = Math.min(this.karaoke.song.lanes - 1, Math.floor(nx * this.karaoke.song.lanes));
      this.queuedLanes.push(lane);
    }
  }

  private pollGamepad() {
    let pad: Gamepad | null = null;
    for (const p of navigator.getGamepads?.() ?? []) {
      if (p?.connected && p.mapping === 'standard') { pad = p; break; }
    }
    const dz = (v = 0) => Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82;
    if (!pad) {
      this.prevPadButtons.clear();
      return { ax: 0, ay: 0, hold: false };
    }
    const pressed = (idx: number) => {
      const on = (pad!.buttons[idx]?.value ?? 0) > 0.5;
      const was = this.prevPadButtons.has(idx);
      if (on) this.prevPadButtons.add(idx); else this.prevPadButtons.delete(idx);
      return on && !was;
    };
    const held = (idx: number) => (pad!.buttons[idx]?.value ?? 0) > 0.5;
    if (pressed(9)) { this.leave(); return { ax: 0, ay: 0, hold: false }; }

    const ax = dz(pad.axes[0]);
    const ay = -dz(pad.axes[1]);
    if (this.id === 'karaoke' && this.karaoke) {
      if (pressed(2) || pressed(14)) this.queuedLanes.push(0);
      if (pressed(0) || pressed(13)) this.queuedLanes.push(1);
      if (pressed(1) || pressed(15)) this.queuedLanes.push(2);
      if ((pressed(3) || pressed(12)) && this.karaoke.song.lanes === 4) this.queuedLanes.push(3);
    } else if (this.id === 'fulbito' && this.fulbito?.turn === 1) {
      const high: 0 | 1 = ay > 0.4 || held(12) ? 1 : 0;
      if (pressed(14) || ax < -0.6) this.queuedDive = { side: -1, high };
      else if (pressed(15) || ax > 0.6) this.queuedDive = { side: 1, high };
      else if (pressed(0) || pressed(2)) this.queuedDive = { side: 0, high: 1 };
    } else if (this.id === 'fronton') {
      if (pressed(1) || pressed(5)) this.queuedShot = 'smash';
      else if (pressed(2) || pressed(4)) this.queuedShot = 'drop';
      else if (pressed(0) || pressed(7)) this.queuedShot = 'drive';
    }
    return { ax, ay, hold: held(0) || held(7) || held(2) };
  }

  private resize() {
    const r = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(240, Math.round(r.width * dpr));
    const h = Math.max(180, Math.round(r.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  private showSetup() {
    this.phase = 'setup';
    this.cardEl?.remove();
    const v = VICIO_VENUES[this.id];
    const prof = this.host.ui.profile;
    const best = formatVicioBest(this.id, prof.vicio, this.es);

    const card = document.createElement('div');
    card.className = 'mv-card';
    const sheet = document.createElement('div');
    sheet.className = 'mv-sheet';

    const place = document.createElement('div');
    place.className = 'mv-place';
    place.textContent = `${this.t(v.place.es, v.place.en)}${best ? ' · ' + best : ''}`;

    const h2 = document.createElement('h2');
    h2.textContent = this.t(v.title.es, v.title.en);

    const quote = document.createElement('p');
    quote.className = 'mv-quote';
    quote.textContent = `${v.host.name}: ${this.t(v.host.greet.es, v.host.greet.en)}`;

    const diffLabel = document.createElement('div');
    diffLabel.className = 'mv-group-label';
    diffLabel.textContent = this.t('Dificultad', 'Difficulty');
    const diffRow = document.createElement('div');
    diffRow.className = 'mv-row';
    const diffBtns: HTMLButtonElement[] = [];
    v.diffs.forEach((d, idx) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'mv-chip' + (idx === this.diff ? ' sel' : '');
      b.innerHTML = `<strong>${this.t(d.name.es, d.name.en)}</strong><small>${this.t(d.sub.es, d.sub.en)}</small>`;
      b.onclick = () => {
        this.diff = idx as Difficulty;
        diffBtns.forEach((x, j) => x.classList.toggle('sel', j === idx));
      };
      diffBtns.push(b);
      diffRow.append(b);
    });

    const betLabel = document.createElement('div');
    betLabel.className = 'mv-group-label';
    betLabel.textContent = this.t(`Apuesta (Tienes S/ ${prof.money})`, `Stake (You have S/ ${prof.money})`);
    const betRow = document.createElement('div');
    betRow.className = 'mv-row';
    const stakes = [0, ...v.stakes];
    const betBtns: HTMLButtonElement[] = [];
    if (this.bet > prof.money) this.bet = 0;
    stakes.forEach(amt => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'mv-chip' + (amt === this.bet ? ' sel' : '');
      b.disabled = amt > prof.money;
      b.innerHTML = amt === 0
        ? `<strong>S/ 0</strong><small>${this.t('Por la gloria', 'For glory')}</small>`
        : `<strong>S/ ${amt}</strong><small>${this.t(`Ganas S/ ${amt * 2}`, `Win S/ ${amt * 2}`)}</small>`;
      b.onclick = () => {
        if (amt > prof.money) return;
        this.bet = amt;
        betBtns.forEach((x, j) => x.classList.toggle('sel', stakes[j] === amt));
      };
      betBtns.push(b);
      betRow.append(b);
    });

    const actions = document.createElement('div');
    actions.className = 'mv-actions';
    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'mv-back';
    back.textContent = this.t('Volver', 'Back');
    back.onclick = () => this.leave();
    const go = document.createElement('button');
    go.type = 'button';
    go.className = 'mv-go';
    go.textContent = this.t('¡Jugar!', 'Play!');
    go.onclick = () => this.startMatch();
    actions.append(back, go);

    sheet.append(place, h2, quote, diffLabel, diffRow, betLabel, betRow, actions);
    card.append(sheet);
    this.root.append(card);
    this.cardEl = card;
  }

  private startMatch() {
    this.cardEl?.remove();
    this.cardEl = null;
    const prof = this.host.ui.profile;
    if (this.bet > prof.money) this.bet = 0;
    if (this.bet > 0) prof.money -= this.bet;
    this.committed = false;
    this.settled = false;
    this.holdPrimary = false;
    this.queuedDive = null;
    this.queuedShot = null;
    this.queuedLanes = [];
    this.phase = 'play';

    const seed = Math.floor(performance.now()) & 0xffff;
    this.sapo = this.karaoke = this.fulbito = this.fronton = undefined;
    if (this.id === 'sapo') this.sapo = new SapoGame(this.diff, seed);
    else if (this.id === 'karaoke') {
      this.karaoke = new KaraokeGame(this.diff);
      void this.audio.playTrack(this.karaoke.song.file, this.karaoke.song.startAt, this.karaoke.duration);
    } else if (this.id === 'fulbito') this.fulbito = new FulbitoGame(this.diff, seed);
    else if (this.id === 'fronton') this.fronton = new FrontonGame(this.diff, seed);

    this.buildControls();
    this.resize();
    this.lastNow = performance.now();
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(this.loop);
  }

  private buildControls() {
    this.controlsEl.replaceChildren();
    this.laneButtons = [];

    const mkPad = (label: string, sub: string, cls: string, onDown: () => void, onUp?: () => void) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'mv-pad ' + cls;
      b.innerHTML = `${label}${sub ? `<small>${sub}</small>` : ''}`;
      b.addEventListener('pointerdown', e => {
        e.preventDefault();
        b.setPointerCapture?.(e.pointerId);
        b.classList.add('on');
        onDown();
      });
      const up = () => { b.classList.remove('on'); onUp?.(); };
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('lostpointercapture', up);
      return b;
    };

    if (this.id === 'sapo') {
      this.controlsEl.append(
        mkPad(
          this.t('MANTÉN Y SUELTA FICHA', 'HOLD & RELEASE COIN'),
          this.t('Arrastra arriba para apuntar', 'Drag above to aim'),
          'hot',
          () => { this.holdPrimary = true; },
          () => { this.holdPrimary = false; },
        ),
      );
    } else if (this.id === 'karaoke' && this.karaoke) {
      const n = this.karaoke.song.lanes;
      const keys = n === 4 ? ['A', 'S', 'D', 'W'] : ['A', 'S', 'D'];
      const names = this.es ? ['Grave', 'Centro', 'Agudo', 'Coro'] : ['Low', 'Mid', 'High', 'Chorus'];
      for (let i = 0; i < n; i++) {
        const b = mkPad(names[i], keys[i], 'lane' + i, () => { this.queuedLanes.push(i); });
        this.laneButtons.push(b);
        this.controlsEl.append(b);
      }
    } else if (this.id === 'fulbito') {
      this.controlsEl.append(
        mkPad(this.t('IZQ', 'LEFT'), this.t('Atajar / Apuntar', 'Dive / Aim'), '', () => {
          if (this.fulbito?.turn === 1) this.queuedDive = { side: -1, high: 0 };
          else if (this.fulbito) this.fulbito.aimX = clamp(this.fulbito.aimX - 0.55, -FULBITO_GOAL.hw, FULBITO_GOAL.hw);
        }),
        mkPad(this.t('PATEAR / CENTRO', 'KICK / CENTER'), this.t('Mantener potencia', 'Hold power'), 'hot', () => {
          if (this.fulbito?.turn === 1) this.queuedDive = { side: 0, high: 1 };
          else this.holdPrimary = true;
        }, () => { this.holdPrimary = false; }),
        mkPad(this.t('DER', 'RIGHT'), this.t('Atajar / Apuntar', 'Dive / Aim'), '', () => {
          if (this.fulbito?.turn === 1) this.queuedDive = { side: 1, high: 0 };
          else if (this.fulbito) this.fulbito.aimX = clamp(this.fulbito.aimX + 0.55, -FULBITO_GOAL.hw, FULBITO_GOAL.hw);
        }),
      );
    } else if (this.id === 'fronton') {
      this.controlsEl.append(
        mkPad(this.t('DRIVE', 'DRIVE'), this.t('Espacio', 'Space'), 'hot', () => { this.queuedShot = 'drive'; }),
        mkPad(this.t('DEJADITA', 'DROP'), 'E', '', () => { this.queuedShot = 'drop'; }),
        mkPad(this.t('MATE', 'SMASH'), 'Q', '', () => { this.queuedShot = 'smash'; }),
      );
    }
  }

  private loop = (now: number) => {
    if (this.disposed || this.paused || this.phase !== 'play') return;
    const dt = clamp((now - this.lastNow) * 0.001, 0.001, 0.05);
    this.lastNow = now;
    this.step(dt);
    this.draw();
    if (this.phase === 'play') {
      this.raf = requestAnimationFrame(this.loop);
    }
  };

  private axis(negA: string, negB: string, posA: string, posB: string): number {
    return (this.keys.has(posA) || this.keys.has(posB) ? 1 : 0) - (this.keys.has(negA) || this.keys.has(negB) ? 1 : 0);
  }

  private step(dt: number) {
    const pad = this.pollGamepad();
    const kx = clamp(this.axis('KeyA', 'ArrowLeft', 'KeyD', 'ArrowRight') + pad.ax, -1, 1);
    const ky = clamp(this.axis('KeyS', 'ArrowDown', 'KeyW', 'ArrowUp') + pad.ay, -1, 1);
    const hold = this.holdPrimary || this.keys.has('Space') || pad.hold;

    if (this.sapo) {
      const evs = this.sapo.step(dt, {
        aimX: kx, aimZ: ky,
        directX: this.dragX, directZ: this.dragY,
        hold,
      });
      if (this.sapo.thrown > 0) this.committed = true;
      for (const e of evs) {
        if (e.kind === 'frog') this.audio.sfx('frog');
        else if (e.kind === 'brass' || e.kind === 'score') this.audio.sfx('brass');
        else if (e.kind === 'wood') this.audio.sfx('wood');
        else if (e.kind === 'miss') this.audio.sfx('miss');
      }
      this.scoreEl.textContent = `${this.sapo.score} / ${this.sapo.target}`;
      const lbl = this.sapo.lastLabel;
      this.bannerEl.textContent = lbl
        ? this.t(lbl.es, lbl.en)
        : this.t(
            this.sapo.phase === 'charge' ? '¡Suelta en la zona dorada!' : `Fichas: ${this.sapo.left} · Arrastra para apuntar`,
            this.sapo.phase === 'charge' ? 'Release in the gold zone!' : `Coins: ${this.sapo.left} · Drag to aim`,
          );
      this.bannerEl.dataset.mood = lbl ? (this.sapo.lastPts > 0 ? 'good' : 'bad') : '';
      if (this.sapo.over) this.finish(this.sapo.won, false, this.sapo.medal, this.sapo.score, `${this.sapo.score} pts`);
    } else if (this.karaoke) {
      const audioT = this.audio.trackTime();
      const nextT = audioT !== null ? Math.max(this.karaoke.time, audioT) : this.karaoke.time + dt;
      this.karaoke.advance(nextT);
      while (this.queuedLanes.length) {
        const l = this.queuedLanes.shift()!;
        this.committed = true;
        const g = this.karaoke.hit(l);
        this.audio.sfx(g === 'perfect' || g === 'good' ? 'hit' : 'miss');
      }
      this.scoreEl.textContent = `${this.karaoke.percent}% · ×${this.karaoke.combo}`;
      const fb = this.karaoke.feedback;
      const recent = fb && this.karaoke.time - fb.at < 0.5;
      this.bannerEl.textContent = recent
        ? (fb.grade === 'perfect' ? this.t('¡Afinado!', 'Spot on!') : fb.grade === 'good' ? this.t('¡Bien!', 'Good!') : this.t('¡A tiempo!', 'Watch the beat!'))
        : `${this.karaoke.song.title} · ${this.t('Meta', 'Target')} ${this.karaoke.song.targetPct}%`;
      this.bannerEl.dataset.mood = recent ? (fb.grade === 'perfect' || fb.grade === 'good' ? 'good' : 'bad') : '';
      if (this.karaoke.over) {
        this.audio.stopTrack();
        this.finish(this.karaoke.won, false, this.karaoke.medal, this.karaoke.percent, `${this.karaoke.percent}%`);
      }
    } else if (this.fulbito) {
      const dive = this.queuedDive;
      this.queuedDive = null;
      const evs = this.fulbito.step(dt, {
        ax: kx, ay: ky,
        directX: this.fulbito.turn === 0 ? this.dragX : undefined,
        directY: this.fulbito.turn === 0 ? this.dragY : undefined,
        shootHold: this.fulbito.turn === 0 && hold,
        dive,
      });
      if (this.fulbito.me.length > 0 || this.fulbito.rival.length > 0 || this.fulbito.phase === 'fly') this.committed = true;
      for (const e of evs) {
        if (e.kind === 'kick') this.audio.sfx('kick');
        else if (e.kind === 'goal') this.audio.sfx('goal');
        else if (e.kind === 'post') this.audio.sfx('post');
        else if (e.kind === 'save') this.audio.sfx('save');
        else if (e.kind === 'miss') this.audio.sfx('miss');
      }
      this.scoreEl.textContent = `${this.fulbito.myGoals} – ${this.fulbito.rivalGoals}`;
      if (this.fulbito.lastRes) {
        const map = {
          goal: this.t('¡GOOOL!', 'GOAL!'),
          save: this.t('¡ATAJADA!', 'SAVED!'),
          post: this.t('¡PALO!', 'POST!'),
          wide: this.t('¡AFUERA!', 'WIDE!'),
          over: this.t('¡ARRIBA!', 'OVER!'),
        };
        this.bannerEl.textContent = map[this.fulbito.lastRes];
        const good = (this.fulbito.turn === 0 && this.fulbito.lastRes === 'goal') || (this.fulbito.turn === 1 && this.fulbito.lastRes !== 'goal');
        this.bannerEl.dataset.mood = good ? 'good' : 'bad';
      } else if (this.fulbito.turn === 0) {
        this.bannerEl.textContent = this.t('Toca el arco para apuntar · Mantén PATEAR', 'Tap the goal to aim · Hold KICK');
        this.bannerEl.dataset.mood = this.fulbito.sweetSpot && this.fulbito.phase === 'charge' ? 'good' : '';
      } else {
        this.bannerEl.textContent = this.fulbito.tell.show
          ? this.t('¡Toca un lado del arco para volar!', 'Tap a side of the goal to dive!')
          : this.t('Mira a Braulio antes de volar…', 'Watch Braulio before diving…');
        this.bannerEl.dataset.mood = '';
      }
      if (this.fulbito.over) {
        const sc = this.fulbito.won ? this.fulbito.myGoals * 10 + (this.fulbito.myGoals - this.fulbito.rivalGoals) : this.fulbito.myGoals;
        this.finish(this.fulbito.won, this.fulbito.draw, this.fulbito.medal, sc, `${this.fulbito.myGoals} – ${this.fulbito.rivalGoals}`);
      }
    } else if (this.fronton) {
      const shot = this.queuedShot;
      this.queuedShot = null;
      const evs = this.fronton.step(dt, {
        mx: kx, mz: ky,
        directX: this.dragX, directZ: this.dragY,
        shot,
      });
      if (this.fronton.rally > 0) this.committed = true;
      for (const e of evs) {
        if (e.kind === 'hit_me' || e.kind === 'hit_rival') this.audio.sfx('wood');
        else if (e.kind === 'wall') this.audio.sfx('kick');
        else if (e.kind === 'chapa') this.audio.sfx('post');
        else if (e.kind === 'point_me') this.audio.sfx('goal');
        else if (e.kind === 'point_rival') this.audio.sfx('miss');
      }
      this.scoreEl.textContent = `${this.fronton.meScore} – ${this.fronton.rivalScore}`;
      if (this.fronton.phase === 'pause' && this.fronton.lastCall) {
        this.bannerEl.textContent = this.t(this.fronton.lastCall.es, this.fronton.lastCall.en);
        this.bannerEl.dataset.mood = evs.some(e => e.kind === 'point_me') ? 'good' : 'bad';
      } else if (this.fronton.phase === 'serve') {
        this.bannerEl.textContent = this.fronton.server === 0
          ? this.t('Tu saque · Toca DRIVE', 'Your serve · Tap DRIVE')
          : this.t('Saca don Lucho…', 'Don Lucho serving…');
        this.bannerEl.dataset.mood = '';
      } else {
        this.bannerEl.textContent = this.fronton.canStrike
          ? this.t('¡PEGA AHORA!', 'STRIKE NOW!')
          : this.t('Arrastra para correr al aro dorado', 'Drag to move to the gold ring');
        this.bannerEl.dataset.mood = this.fronton.canStrike ? 'good' : '';
      }
      if (this.fronton.over) {
        const sc = this.fronton.won ? this.fronton.meScore * 10 + (this.fronton.meScore - this.fronton.rivalScore) : this.fronton.meScore;
        this.finish(this.fronton.won, false, this.fronton.medal, sc, `${this.fronton.meScore} – ${this.fronton.rivalScore}`);
      }
    }
  }

  private draw() {
    const c = this.ctx2, W = this.canvas.width, H = this.canvas.height;
    c.save();
    c.clearRect(0, 0, W, H);
    if (this.sapo) this.drawSapo(c, W, H);
    else if (this.karaoke) this.drawKaraoke(c, W, H);
    else if (this.fulbito) this.drawFulbito(c, W, H);
    else if (this.fronton) this.drawFronton(c, W, H);
    c.restore();
  }

  private drawSapo(c: CanvasRenderingContext2D, W: number, H: number) {
    const s = this.sapo!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const safeTop = 44 * dpr;
    const barBand = 48 * dpr;
    const night = this.host.night();
    const bg = c.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, night ? '#1b1410' : '#2a2218');
    bg.addColorStop(1, '#0d1416');
    c.fillStyle = bg;
    c.fillRect(0, 0, W, H);

    // Top-down angled carved wooden Sapo cabinet deck cleanly between banner and power bar
    const availH = Math.max(120, H - safeTop - barBand);
    const sz = Math.min(W * 0.78, availH * 0.88);
    const cx = W * 0.5, cy = safeTop + availH * 0.5;
    const toPx = (lx: number, lz: number) => [cx + (lx / SAPO_TABLE.hw) * (sz * 0.45), cy + (lz / SAPO_TABLE.hd) * (sz * 0.45)];
    c.lineCap = 'round';
    c.lineJoin = 'round';

    // Outer mahogany cabinet shadow + carved dark wood surround + front drawer fascia lip
    c.fillStyle = 'rgba(0,0,0,0.42)';
    c.fillRect(cx - sz * 0.52, cy - sz * 0.50, sz * 1.04, sz * 1.07);
    c.fillStyle = '#331709';
    c.fillRect(cx - sz * 0.52, cy - sz * 0.53, sz * 1.04, sz * 1.07);
    // Compartmented drawer lip hint along bottom edge of cabinet
    c.fillStyle = '#241005';
    c.fillRect(cx - sz * 0.48, cy + sz * 0.48, sz * 0.96, sz * 0.055);
    c.strokeStyle = '#d4a33b';
    c.lineWidth = Math.max(1.2, sz * 0.004);
    for (let i = 1; i < 5; i++) {
      const dx = cx - sz * 0.48 + (sz * 0.96 * i) / 5;
      c.beginPath(); c.moveTo(dx, cy + sz * 0.485); c.lineTo(dx, cy + sz * 0.53); c.stroke();
    }

    // Rich cedar tabletop planks with grain lines
    const deckX = cx - sz * 0.48, deckY = cy - sz * 0.48, deckW = sz * 0.96;
    const woodG = c.createLinearGradient(deckX, deckY, deckX + deckW, deckY + deckW);
    woodG.addColorStop(0, '#723c1a');
    woodG.addColorStop(0.5, '#5f3014');
    woodG.addColorStop(1, '#4c240d');
    c.fillStyle = woodG;
    c.fillRect(deckX, deckY, deckW, deckW);
    c.strokeStyle = 'rgba(26, 10, 3, 0.34)';
    c.lineWidth = Math.max(1, sz * 0.004);
    for (let p = 1; p < 6; p++) {
      const px = deckX + (deckW * p) / 6;
      c.beginPath(); c.moveTo(px, deckY); c.lineTo(px, deckY + deckW); c.stroke();
    }
    // Brass inlaid frame + 4 corner brass brackets
    c.strokeStyle = '#d4a33b';
    c.lineWidth = Math.max(2, sz * 0.01);
    c.strokeRect(deckX, deckY, deckW, deckW);
    c.fillStyle = '#f0c44d';
    const bSz = sz * 0.045;
    for (const bx of [deckX, deckX + deckW - bSz]) {
      for (const by of [deckY, deckY + deckW - bSz]) {
        c.fillRect(bx, by, bSz, bSz);
      }
    }

    // Helper: sculpted overhead brass frog in GARÚA phone-icon style (crouched legs, bulging eyes, wide open mouth)
    const drawBrassFrog = (px: number, py: number, r: number, big: boolean) => {
      c.save();
      c.translate(px, py);
      // Soft drop shadow on wood
      c.fillStyle = 'rgba(0,0,0,0.34)';
      c.beginPath(); c.ellipse(0, r * 0.14, r * 1.42, r * 1.18, 0, 0, Math.PI * 2); c.fill();

      // Crouched hind thighs & splayed webbed hind feet
      c.strokeStyle = '#6b4509';
      c.fillStyle = '#c8931e';
      c.lineWidth = Math.max(1.5, r * 0.12);
      for (const sx of [-1, 1]) {
        // Muscular bent hind thigh
        c.beginPath();
        c.ellipse(sx * r * 0.96, -r * 0.18, r * 0.42, r * 0.62, sx * -0.45, 0, Math.PI * 2);
        c.fill(); c.stroke();
        // Splayed webbed hind toes
        c.strokeStyle = '#e8b93c';
        c.lineWidth = Math.max(1.5, r * 0.14);
        c.beginPath();
        c.moveTo(sx * r * 1.15, -r * 0.62); c.lineTo(sx * r * 1.50, -r * 0.35);
        c.moveTo(sx * r * 1.15, -r * 0.62); c.lineTo(sx * r * 1.56, -r * 0.62);
        c.moveTo(sx * r * 1.15, -r * 0.62); c.lineTo(sx * r * 1.40, -r * 0.88);
        c.stroke();
        // Front forelegs propping up the chest
        c.strokeStyle = '#d9a42a';
        c.lineWidth = Math.max(1.8, r * 0.22);
        c.beginPath();
        c.moveTo(sx * r * 0.68, r * 0.35); c.lineTo(sx * r * 1.12, r * 0.80);
        c.stroke();
        c.strokeStyle = '#6b4509';
      }

      // Plump golden-brass torso & broad head
      const bodyG = c.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.12, 0, 0, r * 1.15);
      bodyG.addColorStop(0, '#ffe37a');
      bodyG.addColorStop(0.55, '#d6a026');
      bodyG.addColorStop(1, '#8c5d0c');
      c.fillStyle = bodyG;
      c.lineWidth = Math.max(1.6, r * 0.11);
      c.beginPath();
      c.ellipse(0, -r * 0.08, r * 0.95, r * 1.06, 0, 0, Math.PI * 2);
      c.fill(); c.stroke();

      // Wide-open gaping dark frog mouth cavity facing the player (+y) with bright brass lower jaw lip
      c.fillStyle = '#090808';
      c.beginPath();
      c.ellipse(0, r * 0.38, r * 0.72, r * 0.44, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#ffd65c';
      c.lineWidth = Math.max(1.6, r * 0.13);
      c.beginPath();
      c.arc(0, r * 0.34, r * 0.72, 0.15 * Math.PI, 0.85 * Math.PI);
      c.stroke();

      // Twin bulging golden brass eyes perched above snout with dark glossy pupils
      for (const sx of [-1, 1]) {
        c.fillStyle = '#f8d05a';
        c.strokeStyle = '#6b4509';
        c.lineWidth = Math.max(1.2, r * 0.09);
        c.beginPath(); c.arc(sx * r * 0.48, -r * 0.26, r * (big ? 0.28 : 0.25), 0, Math.PI * 2); c.fill(); c.stroke();
        c.fillStyle = '#12100d';
        c.beginPath(); c.arc(sx * r * 0.48, -r * 0.22, r * (big ? 0.13 : 0.12), 0, Math.PI * 2); c.fill();
        c.fillStyle = '#fff6df';
        c.beginPath(); c.arc(sx * r * 0.44, -r * 0.27, r * 0.05, 0, Math.PI * 2); c.fill();
      }
      c.restore();
    };

    // Draw all authentic Sapo holes, arched brass bridges, 4-blade spinning molino & sculpted brass frogs
    for (const h of SAPO_HOLES) {
      const [px, py] = toPx(h.x, h.z);
      const r = (h.r / SAPO_TABLE.hw) * (sz * 0.45);
      if (h.kind === 'frog') {
        drawBrassFrog(px, py, r * 1.18, true);
      } else if (h.kind === 'ranita') {
        drawBrassFrog(px, py, r * 0.92, false);
      } else {
        // Dark recessed hole with beveled brass ring
        c.beginPath(); c.arc(px, py, r, 0, Math.PI * 2);
        c.fillStyle = '#090808'; c.fill();
        c.lineWidth = Math.max(1.8, sz * 0.008);
        c.strokeStyle = h.kind === 'puente' || h.kind === 'molino' ? '#f5cb52' : '#9c6e24';
        c.stroke();
        if (h.kind === 'puente') {
          // Curved arched brass bridge spanning across the hole
          c.strokeStyle = '#ffd966';
          c.lineWidth = Math.max(2.6, sz * 0.014);
          c.beginPath(); c.arc(px, py + r * 0.12, r * 1.05, Math.PI * 1.08, Math.PI * 1.92); c.stroke();
          c.strokeStyle = '#7a4f0a';
          c.lineWidth = Math.max(1, sz * 0.004);
          c.beginPath(); c.arc(px, py + r * 0.12, r * 1.05, Math.PI * 1.08, Math.PI * 1.92); c.stroke();
        } else if (h.kind === 'molino') {
          // 4-blade brass pinwheel spinner
          const ang = performance.now() * 0.0018;
          c.save();
          c.translate(px, py);
          c.rotate(ang);
          c.fillStyle = '#f5cb52';
          c.strokeStyle = '#6b4509';
          c.lineWidth = Math.max(1, dpr);
          for (let b = 0; b < 4; b++) {
            c.rotate(Math.PI / 2);
            c.fillRect(-r * 0.18, -r * 0.96, r * 0.36, r * 0.85);
            c.strokeRect(-r * 0.18, -r * 0.96, r * 0.36, r * 0.85);
          }
          c.beginPath(); c.arc(0, 0, r * 0.24, 0, Math.PI * 2); c.fillStyle = '#ffe58a'; c.fill(); c.stroke();
          c.restore();
        }
      }
      // Crisp point badge beneath/above each hole
      const labelY = h.kind === 'frog' ? py - r * 1.48 : py - r - 4 * dpr;
      const fs = Math.max(10, Math.round(sz * 0.036));
      c.font = `800 ${fs}px system-ui`;
      c.textAlign = 'center';
      const txt = String(h.pts);
      const tw = c.measureText(txt).width + 8 * dpr;
      c.fillStyle = 'rgba(12, 20, 22, 0.78)';
      c.fillRect(px - tw / 2, labelY - fs * 0.84, tw, fs * 1.06);
      c.fillStyle = h.kind === 'frog' ? '#ffd75e' : '#fff3cf';
      c.fillText(txt, px, labelY);
    }

    // Settled missed brass coins with rim sheen
    for (const st of s.settled) {
      if (st.hit) continue;
      const [px, py] = toPx(st.x, st.z);
      c.beginPath(); c.arc(px, py, sz * 0.031, 0, Math.PI * 2);
      c.fillStyle = '#e0b13b'; c.fill();
      c.strokeStyle = '#734a08'; c.lineWidth = Math.max(1.2, dpr); c.stroke();
    }

    // Live aiming crosshair
    if (s.phase === 'aim' || s.phase === 'charge') {
      const a = s.liveAim;
      const [ax, ay] = toPx(a.x, a.z);
      c.beginPath();
      c.arc(ax, ay, sz * 0.062, 0, Math.PI * 2);
      c.strokeStyle = s.releaseQuality > 0.72 && s.phase === 'charge' ? '#95eac7' : '#f2a900';
      c.lineWidth = Math.max(2.5, sz * 0.012);
      c.stroke();
    }

    // Flying brass ficha with height scale & shadow
    if (s.coin && s.coin.alive) {
      const [fx, fy] = toPx(s.coin.x, clamp(s.coin.z, -0.35, 1.4));
      const hOff = Math.max(0, s.coin.y - SAPO_TABLE.topY);
      const scale = 1 + hOff * 0.85;
      c.beginPath();
      c.ellipse(fx, fy + hOff * 18, sz * 0.035, sz * 0.025, 0, 0, Math.PI * 2);
      c.fillStyle = 'rgba(0,0,0,0.35)';
      c.fill();
      c.beginPath();
      c.ellipse(fx, fy - hOff * 28, sz * 0.042 * scale, sz * 0.03 * scale, s.coin.angle, 0, Math.PI * 2);
      c.fillStyle = '#f8cf52';
      c.fill();
      c.strokeStyle = '#8b5e10';
      c.lineWidth = 2;
      c.stroke();
    }

    // Wrist release power bar at bottom of canvas
    const bw = Math.min(W * 0.82, 420 * dpr), bh = Math.max(14 * dpr, H * 0.036);
    const bx = (W - bw) / 2, by = H - bh - 12 * dpr;
    c.fillStyle = 'rgba(8,21,23,0.88)';
    c.fillRect(bx, by, bw, bh);
    c.fillStyle = 'rgba(242,169,0,0.35)';
    c.fillRect(bx + bw * 0.56, by, bw * 0.30, bh);
    c.fillStyle = s.releaseQuality > 0.72 && s.phase === 'charge' ? '#95eac7' : s.charge > 0.92 ? '#ea5a43' : '#f2a900';
    c.fillRect(bx, by, bw * (s.phase === 'charge' ? s.charge : 0), bh);
    c.strokeStyle = '#ece2cc';
    c.lineWidth = Math.max(1.5, dpr);
    c.strokeRect(bx, by, bw, bh);

    if (Math.abs(s.windX) >= 0.08) {
      c.fillStyle = '#9fd8d1';
      c.font = `700 ${Math.round(12 * dpr)}px system-ui`;
      c.textAlign = 'center';
      c.fillText(`${this.t('Brisa', 'Wind')}: ${s.windX > 0 ? '→→' : '←←'}`, W / 2, by - 7 * dpr);
    }
  }

  private drawKaraoke(c: CanvasRenderingContext2D, W: number, H: number) {
    const k = this.karaoke!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const safeTop = 44 * dpr;
    const bg = c.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#1e1228');
    bg.addColorStop(0.5, '#111d24');
    bg.addColorStop(1, '#081517');
    c.fillStyle = bg;
    c.fillRect(0, 0, W, H);
    c.lineCap = 'round';
    c.lineJoin = 'round';

    const beat = ((k.time - k.song.startAt) * k.song.bpm) / 60;
    const sway = Math.sin(beat * Math.PI * 0.5);
    const bounce = Math.abs(Math.sin(beat * Math.PI));

    // Warm patio spotlight cones sweeping behind the stage
    const spotA = c.createLinearGradient(0, 0, W * 0.45, H * 0.55);
    spotA.addColorStop(0, 'rgba(242,169,0,0.22)');
    spotA.addColorStop(1, 'rgba(242,169,0,0)');
    c.fillStyle = spotA;
    c.beginPath(); c.moveTo(W * 0.14, 0); c.lineTo(W * 0.56 + sway * 18 * dpr, H * 0.52); c.lineTo(W * 0.24 + sway * 18 * dpr, H * 0.52); c.closePath(); c.fill();
    const spotB = c.createLinearGradient(W, 0, W * 0.55, H * 0.55);
    spotB.addColorStop(0, 'rgba(125,216,209,0.18)');
    spotB.addColorStop(1, 'rgba(125,216,209,0)');
    c.fillStyle = spotB;
    c.beginPath(); c.moveTo(W * 0.86, 0); c.lineTo(W * 0.76 - sway * 18 * dpr, H * 0.52); c.lineTo(W * 0.44 - sway * 18 * dpr, H * 0.52); c.closePath(); c.fill();

    // Lyric stage panel cleanly below floating banner, flanked by drawn singer (with mic!) & cheering Maribel
    const lyrH = clamp(H * 0.22, 58 * dpr, 82 * dpr);
    const mX = 12 * dpr;
    c.fillStyle = 'rgba(8, 21, 23, 0.86)';
    c.fillRect(mX, safeTop, W - mX * 2, lyrH);
    c.strokeStyle = 'rgba(242, 169, 0, 0.52)';
    c.lineWidth = Math.max(1.5, dpr);
    c.strokeRect(mX, safeTop, W - mX * 2, lyrH);

    // Illustrated singer holding handheld mic on left of lyric panel (phone-icon style)
    const figSc = clamp(lyrH / 64, 0.72, 1.25);
    const drawMiniSinger = (x: number, y: number, isSinger: boolean) => {
      c.save();
      c.translate(x, y - bounce * 3 * figSc);
      c.strokeStyle = isSinger ? '#f2a900' : '#ff8c6b';
      c.fillStyle = isSinger ? '#f2a900' : '#ff8c6b';
      c.lineWidth = 2.4 * figSc;
      // Head
      c.beginPath(); c.arc(0, -14 * figSc, 5.5 * figSc, 0, Math.PI * 2); c.fill();
      // Shoulders & torso
      c.beginPath();
      c.moveTo(-7.5 * figSc, 5 * figSc);
      c.quadraticCurveTo(0, -9 * figSc, 7.5 * figSc, 5 * figSc);
      c.closePath(); c.fill();
      if (isSinger) {
        // Right arm holding mic up to mouth
        c.beginPath(); c.moveTo(5 * figSc, -3 * figSc); c.lineTo(10 * figSc, -8 * figSc); c.lineTo(6.5 * figSc, -13 * figSc); c.stroke();
        // Handheld mic capsule
        c.fillStyle = '#ece2cc';
        c.beginPath(); c.arc(5.5 * figSc, -14.5 * figSc, 2.6 * figSc, 0, Math.PI * 2); c.fill();
        // Free left arm waving on the beat
        c.beginPath(); c.moveTo(-5.5 * figSc, -3 * figSc); c.lineTo(-11 * figSc, (-9 - bounce * 5) * figSc); c.stroke();
      } else {
        // Maribel clapping/cheering arms raised with combo hype
        const hype = k.combo >= 4 ? 1 : 0.3;
        c.beginPath();
        c.moveTo(-6 * figSc, -3 * figSc); c.lineTo(-10 * figSc, (-9 - hype * bounce * 6) * figSc);
        c.moveTo(6 * figSc, -3 * figSc); c.lineTo(10 * figSc, (-9 - hype * bounce * 6) * figSc);
        c.stroke();
      }
      c.restore();
    };
    if (W > 260 * dpr) {
      drawMiniSinger(mX + 26 * figSc, safeTop + lyrH - 12 * figSc, true);
      drawMiniSinger(W - mX - 26 * figSc, safeTop + lyrH - 12 * figSc, false);
    }

    const lyr = k.currentLyric;
    const nxt = k.nextLyric;
    const textPad = W > 260 * dpr ? 52 * figSc : mX * 1.5;
    c.textAlign = 'center';
    c.fillStyle = '#fff6df';
    c.font = `800 ${Math.round(clamp(Math.min(W * 0.035, lyrH * 0.33), 12.5 * dpr, 19 * dpr))}px system-ui`;
    c.fillText(lyr ? this.t(lyr.es, lyr.en) : `♪  ${k.song.title}`, W / 2, safeTop + lyrH * 0.43, W - mX * 2 - textPad * 2);
    c.fillStyle = '#a8c6c2';
    c.font = `600 ${Math.round(clamp(Math.min(W * 0.025, lyrH * 0.23), 10 * dpr, 14.5 * dpr))}px system-ui`;
    c.fillText(lyr ? this.t(lyr.en, lyr.es) : nxt ? this.t(nxt.es, nxt.en) : k.song.artist, W / 2, safeTop + lyrH * 0.77, W - mX * 2 - textPad * 2);

    // Rhythm highway
    const topY = safeTop + lyrH + 10 * dpr;
    const hitY = H - 22 * dpr;
    const hSpan = Math.max(60, hitY - topY);
    const lanes = k.song.lanes;
    const padX = Math.max(14 * dpr, W * 0.08);
    const laneW = (W - padX * 2) / lanes;

    for (let l = 0; l < lanes; l++) {
      const x = padX + l * laneW;
      c.fillStyle = 'rgba(8, 21, 23, 0.78)';
      c.fillRect(x + 3 * dpr, topY, laneW - 6 * dpr, hSpan + 10 * dpr);
      c.strokeStyle = LANE_HEX[l] + '55';
      c.lineWidth = Math.max(1.5, dpr);
      c.strokeRect(x + 3 * dpr, topY, laneW - 6 * dpr, hSpan + 10 * dpr);
    }

    // Animated reacting bar crowd silhouettes flanking the lower highway edges
    const crowdHype = clamp(k.combo / 8, 0, 1);
    c.fillStyle = 'rgba(236, 226, 204, 0.16)';
    c.strokeStyle = 'rgba(242, 169, 0, 0.28)';
    c.lineWidth = 2 * dpr;
    for (let i = 0; i < 6; i++) {
      const cxp = padX + ((i + 0.5) / 6) * (W - padX * 2);
      const lift = crowdHype * Math.abs(Math.sin(beat * Math.PI + i * 0.9)) * 7 * dpr;
      const baseY = hitY - 4 * dpr;
      c.beginPath(); c.arc(cxp, baseY - 12 * dpr - lift * 0.3, 4 * dpr, 0, Math.PI * 2); c.fill();
      if (k.combo >= 3) {
        c.beginPath();
        c.moveTo(cxp - 5 * dpr, baseY - 5 * dpr); c.lineTo(cxp - 8 * dpr, baseY - 14 * dpr - lift);
        c.moveTo(cxp + 5 * dpr, baseY - 5 * dpr); c.lineTo(cxp + 8 * dpr, baseY - 14 * dpr - lift);
        c.stroke();
      }
    }

    // Golden hit target bar
    c.fillStyle = '#f2a900';
    c.fillRect(padX, hitY - 3 * dpr, W - padX * 2, 6 * dpr);

    // Falling notes
    const lookahead = 2.0;
    for (const n of k.notes) {
      const off = n.at - k.time;
      if (off < -0.22 || off > lookahead) continue;
      const u = 1 - off / lookahead;
      const ny = topY + u * hSpan;
      const nx = padX + n.lane * laneW + 8 * dpr;
      const nw = laneW - 16 * dpr;
      const nh = Math.max(12 * dpr, H * 0.036);
      c.fillStyle = n.grade === 'perfect' || n.grade === 'good' ? '#95eac7' : n.grade === 'miss' ? '#ea5a43' : LANE_HEX[n.lane];
      c.globalAlpha = n.grade ? 0.35 : 1;
      c.fillRect(nx, ny - nh / 2, nw, nh);
      c.globalAlpha = 1;
    }

    // Progress ribbon at bottom
    c.fillStyle = 'rgba(242,169,0,0.85)';
    c.fillRect(0, H - 4 * dpr, W * k.progress, 4 * dpr);
  }

  private drawFulbito(c: CanvasRenderingContext2D, W: number, H: number) {
    const f = this.fulbito!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const night = this.host.night();
    c.lineCap = 'round';
    c.lineJoin = 'round';

    const sky = c.createLinearGradient(0, 0, 0, H * 0.48);
    sky.addColorStop(0, night ? '#0b1622' : '#4a7f9c');
    sky.addColorStop(1, night ? '#192a34' : '#9bbbc6');
    c.fillStyle = sky;
    c.fillRect(0, 0, W, H * 0.48);

    // Miraflores palms & stadium floodlight silhouettes behind the pitch
    c.fillStyle = night ? '#0e1d20' : '#2d4b44';
    for (const px of [W * 0.12, W * 0.88]) {
      c.fillRect(px - 2.5 * dpr, H * 0.16, 5 * dpr, H * 0.32);
      for (let a = -2; a <= 2; a++) {
        c.beginPath();
        c.ellipse(px + a * 9 * dpr, H * 0.16 + Math.abs(a) * 2.5 * dpr, 13 * dpr, 4 * dpr, a * 0.35, 0, Math.PI * 2);
        c.fill();
      }
    }
    if (night) {
      const glow = c.createRadialGradient(W * 0.5, H * 0.14, 4, W * 0.5, H * 0.46, W * 0.48);
      glow.addColorStop(0, 'rgba(255, 240, 195, 0.22)');
      glow.addColorStop(1, 'rgba(255, 240, 195, 0)');
      c.fillStyle = glow;
      c.fillRect(0, 0, W, H * 0.65);
    }

    // Striped municipal futsal turf + white penalty box lines
    c.fillStyle = night ? '#1b3129' : '#2b5d44';
    c.fillRect(0, H * 0.48, W, H * 0.52);
    c.fillStyle = night ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.06)';
    for (let s = 0; s < 5; s += 2) {
      c.fillRect(0, H * (0.48 + s * 0.105), W, H * 0.105);
    }

    // Futsal goal frame (projected)
    const gw = Math.min(W * 0.78, H * 0.95);
    const gh = gw * (FULBITO_GOAL.hh / (FULBITO_GOAL.hw * 2));
    const gx = (W - gw) / 2, gy = H * 0.74 - gh;

    // White penalty box floor lines
    c.strokeStyle = 'rgba(255,255,255,0.45)';
    c.lineWidth = Math.max(2, 1.8 * dpr);
    c.beginPath();
    c.moveTo(gx - gw * 0.12, gy + gh);
    c.lineTo(gx - gw * 0.28, H * 0.96);
    c.moveTo(gx + gw * 1.12, gy + gh);
    c.lineTo(gx + gw * 1.28, H * 0.96);
    c.moveTo(gx - gw * 0.12, gy + gh);
    c.lineTo(gx + gw * 1.12, gy + gh);
    c.stroke();

    // Net grid
    c.fillStyle = 'rgba(255,255,255,0.08)';
    c.fillRect(gx, gy, gw, gh);
    c.strokeStyle = 'rgba(255,255,255,0.24)';
    c.lineWidth = 1;
    for (let i = 1; i < 9; i++) {
      c.beginPath(); c.moveTo(gx + (gw * i) / 9, gy); c.lineTo(gx + (gw * i) / 9, gy + gh); c.stroke();
    }
    for (let j = 1; j < 6; j++) {
      c.beginPath(); c.moveTo(gx, gy + (gh * j) / 6); c.lineTo(gx + gw, gy + (gh * j) / 6); c.stroke();
    }
    // White steel posts & crossbar
    c.strokeStyle = '#f5f5f0';
    c.lineWidth = Math.max(5, gw * 0.022);
    c.beginPath();
    c.moveTo(gx, gy + gh); c.lineTo(gx, gy); c.lineTo(gx + gw, gy); c.lineTo(gx + gw, gy + gh);
    c.stroke();

    const goalToPx = (x: number, y: number) => [
      gx + ((x + FULBITO_GOAL.hw) / (FULBITO_GOAL.hw * 2)) * gw,
      gy + (1 - y / FULBITO_GOAL.hh) * gh,
    ];

    // Drawn athletic goalkeeper (Braulio / Player) in GARÚA phone-icon illustration style!
    const [kx, ky] = goalToPx(f.keeper.x, f.keeper.y);
    const u = gw * 0.01;
    const jersey = f.turn === 0 ? '#1f57b8' : '#f2a900';
    const trim = f.turn === 0 ? '#ece2cc' : '#081517';
    const shorts = '#121922';
    const skin = '#deb38d';
    const glove = f.turn === 0 ? '#f2a900' : '#7dd8d1';

    // Ground shadow under keeper
    c.fillStyle = 'rgba(0,0,0,0.34)';
    c.beginPath();
    c.ellipse(kx, gy + gh + 2 * dpr, (f.keeper.dived && f.keeper.side !== 0 ? 11 : 6.5) * u, 2.2 * u, 0, 0, Math.PI * 2);
    c.fill();

    c.save();
    c.translate(kx, ky);
    const divingSide = f.keeper.dived && f.keeper.side !== 0;
    if (divingSide) c.rotate(f.keeper.side * (f.keeper.high ? 1.15 : 1.38));

    // Legs (bent athletic ready crouch vs trailing full-stretch flying dive!)
    c.strokeStyle = '#0d1417';
    c.lineWidth = Math.max(2, 0.9 * u);
    const drawLeg = (sx: number) => {
      const kneeX = divingSide ? sx * 2.2 * u : sx * 3.6 * u;
      const kneeY = divingSide ? 11 * u : 9.5 * u;
      const footX = divingSide ? sx * 3.2 * u : sx * 4.4 * u;
      const footY = divingSide ? 19 * u : 17.5 * u;
      // Thigh + calf
      c.strokeStyle = skin;
      c.lineWidth = 2.6 * u;
      c.beginPath(); c.moveTo(sx * 2.1 * u, 4 * u); c.lineTo(kneeX, kneeY); c.lineTo(footX, footY); c.stroke();
      // Athletic sock & cleat
      c.strokeStyle = trim;
      c.lineWidth = 2.5 * u;
      c.beginPath(); c.moveTo(kneeX * 0.55 + footX * 0.45, kneeY * 0.55 + footY * 0.45); c.lineTo(footX, footY); c.stroke();
      c.fillStyle = '#14181d';
      c.beginPath(); c.ellipse(footX + sx * 0.8 * u, footY + 0.8 * u, 2.4 * u, 1.3 * u, 0, 0, Math.PI * 2); c.fill();
    };
    drawLeg(-1);
    drawLeg(1);

    // Athletic shorts
    c.fillStyle = shorts;
    c.beginPath();
    c.moveTo(-4.4 * u, 1.8 * u); c.lineTo(4.4 * u, 1.8 * u);
    c.lineTo(5.2 * u, 7.6 * u); c.lineTo(0.8 * u, 7.6 * u); c.lineTo(0, 5.4 * u);
    c.lineTo(-0.8 * u, 7.6 * u); c.lineTo(-5.2 * u, 7.6 * u);
    c.closePath(); c.fill();

    // Goalkeeper jersey torso with collar & vertical stripe
    c.fillStyle = jersey;
    c.strokeStyle = '#081517';
    c.lineWidth = Math.max(1.4, 0.7 * u);
    c.beginPath();
    c.moveTo(-5.2 * u, -9.2 * u); c.lineTo(5.2 * u, -9.2 * u);
    c.lineTo(4.3 * u, 2.2 * u); c.lineTo(-4.3 * u, 2.2 * u);
    c.closePath(); c.fill(); c.stroke();
    c.fillStyle = trim;
    c.fillRect(-1.3 * u, -9.0 * u, 2.6 * u, 10.8 * u);

    // Articulated arms & oversized padded keeper gloves (poised wide when waiting, outstretched overhead when diving!)
    for (const sx of [-1, 1]) {
      const shX = sx * 4.9 * u, shY = -7.8 * u;
      const elX = divingSide ? sx * 3.8 * u : sx * 8.6 * u;
      const elY = divingSide ? -14.5 * u : -2.5 * u;
      const haX = divingSide ? sx * 2.8 * u : sx * 10.8 * u;
      const haY = divingSide ? -21.5 * u : -6.2 * u;
      c.strokeStyle = jersey;
      c.lineWidth = 2.7 * u;
      c.beginPath(); c.moveTo(shX, shY); c.lineTo(elX, elY); c.stroke();
      c.strokeStyle = skin;
      c.lineWidth = 2.2 * u;
      c.beginPath(); c.moveTo(elX, elY); c.lineTo(haX, haY); c.stroke();
      // Oversized padded keeper glove
      c.fillStyle = glove;
      c.strokeStyle = '#081517';
      c.lineWidth = Math.max(1.3, 0.65 * u);
      c.beginPath(); c.arc(haX, haY, 2.6 * u, 0, Math.PI * 2); c.fill(); c.stroke();
    }

    // Head + dark hair cap + crisp face outline
    c.fillStyle = skin;
    c.strokeStyle = '#081517';
    c.lineWidth = Math.max(1.4, 0.65 * u);
    c.beginPath(); c.arc(0, -13.2 * u, 3.8 * u, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = '#1b1512';
    c.beginPath(); c.arc(0, -14.2 * u, 3.85 * u, Math.PI * 1.05, Math.PI * 1.95); c.closePath(); c.fill();
    c.restore();

    // When player shoots: aiming reticle + power curve bar
    if (f.turn === 0 && (f.phase === 'aim' || f.phase === 'charge')) {
      const [rx, ry] = goalToPx(f.aimX, f.aimY);
      c.beginPath();
      c.arc(rx, ry, Math.max(14, gw * 0.045), 0, Math.PI * 2);
      c.strokeStyle = f.sweetSpot && f.phase === 'charge' ? '#95eac7' : '#f2a900';
      c.lineWidth = 3;
      c.stroke();

      const bw = Math.min(W * 0.78, 420 * dpr), bh = Math.max(14 * dpr, 16), bx = (W - bw) / 2, by = H - bh - 12 * dpr;
      c.fillStyle = 'rgba(8,21,23,0.85)';
      c.fillRect(bx, by, bw, bh);
      c.fillStyle = 'rgba(242,169,0,0.35)';
      c.fillRect(bx + bw * 0.48, by, bw * 0.30, bh);
      c.fillStyle = f.sweetSpot && f.phase === 'charge' ? '#95eac7' : f.power > 0.92 ? '#ea5a43' : '#f2a900';
      c.fillRect(bx, by, bw * clamp(f.phase === 'charge' ? f.power / 1.15 : 0, 0, 1), bh);
      c.strokeStyle = '#ece2cc'; c.lineWidth = Math.max(1.5, dpr); c.strokeRect(bx, by, bw, bh);
    }

    // When Braulio shoots: show subtle body-lean tell marker
    if (f.turn === 1 && f.tell.show && f.phase === 'keep_tell') {
      const [tx, ty] = goalToPx(f.tell.side * 0.95, f.tell.high ? 1.45 : 0.42);
      c.beginPath();
      c.arc(tx, ty, Math.max(12, gw * 0.04), 0, Math.PI * 2);
      c.strokeStyle = 'rgba(242,169,0,0.75)';
      c.setLineDash([6, 4]);
      c.lineWidth = 3;
      c.stroke();
      c.setLineDash([]);
    }

    // Paneled futsal ball with perspective depth interpolation + ground shadow
    const zNorm = clamp(f.ball.z / FULBITO_GOAL.spotZ, 0, 1);
    const [bx0, by0] = goalToPx(f.ball.x, f.ball.y);
    const bx = bx0 + (W * 0.5 - bx0) * zNorm * 0.45;
    const by = by0 + (H * 0.88 - by0) * zNorm;
    const groundY = gy + gh + (H * 0.88 - (gy + gh)) * zNorm;
    const br = Math.max(8, gw * (0.025 + zNorm * 0.032));
    c.fillStyle = 'rgba(0,0,0,0.35)';
    c.beginPath(); c.ellipse(bx, Math.max(by + br * 0.8, groundY), br * 0.95, br * 0.38, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(bx, by, br, 0, Math.PI * 2);
    c.fillStyle = '#fffdf7'; c.fill();
    c.strokeStyle = '#182428'; c.lineWidth = Math.max(1.8, dpr); c.stroke();
    // Classic central pentagon + seam spokes
    c.fillStyle = '#182428';
    c.beginPath();
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2 - Math.PI / 2;
      const px = bx + Math.cos(a) * br * 0.42, py = by + Math.sin(a) * br * 0.42;
      if (p === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.closePath(); c.fill();
    c.strokeStyle = '#182428'; c.lineWidth = Math.max(1, 0.8 * dpr);
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2 - Math.PI / 2;
      c.beginPath();
      c.moveTo(bx + Math.cos(a) * br * 0.42, by + Math.sin(a) * br * 0.42);
      c.lineTo(bx + Math.cos(a) * br * 0.96, by + Math.sin(a) * br * 0.96);
      c.stroke();
    }

    // Kick score dots top-center cleanly below floating banner
    const drawDots = (arr: boolean[], y: number, label: string) => {
      c.fillStyle = '#ece2cc';
      c.font = `700 ${Math.round(11 * dpr)}px system-ui`;
      c.textAlign = 'right';
      c.fillText(label, W * 0.44, y + 4 * dpr);
      for (let i = 0; i < Math.max(5, arr.length); i++) {
        c.beginPath();
        c.arc(W * 0.48 + i * 16 * dpr, y, 4.8 * dpr, 0, Math.PI * 2);
        c.fillStyle = i < arr.length ? (arr[i] ? '#f2a900' : '#ea5a43') : 'rgba(255,255,255,0.22)';
        c.fill();
      }
    };
    drawDots(f.me, 54 * dpr, this.t('Tú', 'You'));
    drawDots(f.rival, 72 * dpr, 'Braulio');
  }

  private drawFronton(c: CanvasRenderingContext2D, W: number, H: number) {
    const f = this.fronton!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const night = this.host.night();
    c.lineCap = 'round';
    c.lineJoin = 'round';

    // Sky & wall backdrop cleanly below floating banner
    const wallTop = Math.max(H * 0.14, 46 * dpr);
    const wallH = clamp(H * 0.25, 62 * dpr, 140 * dpr);
    c.fillStyle = night ? '#101d28' : '#6c98ad';
    c.fillRect(0, 0, W, wallTop + wallH + 6 * dpr);

    // Clearly mobile wheeled modular training wall (steel frame + side stabilizer struts + caster wheels!)
    const padX = W * 0.10, wallW = W - padX * 2;
    const floorTop = wallTop + wallH + 5 * dpr, floorBot = H - 10 * dpr;

    // Court concrete floor trapezoid
    c.fillStyle = night ? '#273a3b' : '#4a6b68';
    c.beginPath();
    c.moveTo(padX - 10 * dpr, floorTop);
    c.lineTo(W - padX + 10 * dpr, floorTop);
    c.lineTo(W - 8 * dpr, floorBot);
    c.lineTo(8 * dpr, floorBot);
    c.closePath();
    c.fill();

    // Side outrigger steel A-frame stabilizer legs & locking rubber casters!
    c.strokeStyle = '#334248';
    c.lineWidth = Math.max(2.2, 2.2 * dpr);
    c.beginPath();
    c.moveTo(padX, wallTop + wallH * 0.65); c.lineTo(padX - 11 * dpr, floorTop - 2 * dpr); c.lineTo(padX + 4 * dpr, floorTop - 2 * dpr);
    c.moveTo(W - padX, wallTop + wallH * 0.65); c.lineTo(W - padX + 11 * dpr, floorTop - 2 * dpr); c.lineTo(W - padX - 4 * dpr, floorTop - 2 * dpr);
    c.stroke();
    c.fillStyle = '#111518';
    for (let i = 0; i <= 4; i++) {
      const wx = padX + (wallW * i) / 4;
      c.beginPath(); c.arc(wx, floorTop - 1.5 * dpr, 3.2 * dpr, 0, Math.PI * 2); c.fill();
    }

    // 4 bolted modular wooden/composite rebound panels inside dark steel frame
    c.fillStyle = night ? '#969386' : '#d5cfc0';
    c.fillRect(padX, wallTop, wallW, wallH);
    c.strokeStyle = '#39464b';
    c.lineWidth = Math.max(1.5, 1.4 * dpr);
    for (let i = 1; i < 4; i++) {
      const sx = padX + (wallW * i) / 4;
      c.beginPath(); c.moveTo(sx, wallTop); c.lineTo(sx, wallTop + wallH); c.stroke();
    }
    // Riveted red metallic chapa strip along bottom 0.60 m
    const chapaH = wallH * (FRONTON_COURT.chapaH / FRONTON_COURT.wallH);
    c.fillStyle = '#c22922';
    c.fillRect(padX, wallTop + wallH - chapaH, wallW, chapaH);
    c.fillStyle = '#e5e7eb';
    for (let i = 0; i <= 4; i++) {
      c.beginPath(); c.arc(padX + (wallW * i) / 4, wallTop + wallH - chapaH * 0.5, 1.8 * dpr, 0, Math.PI * 2); c.fill();
    }
    c.strokeStyle = '#223136';
    c.lineWidth = Math.max(2.2, 2 * dpr);
    c.strokeRect(padX, wallTop, wallW, wallH);

    // Map court (x, z) onto perspective floor trapezoid
    const courtToPx = (x: number, z: number) => {
      const v = clamp(z / FRONTON_COURT.depth, 0, 1);
      const y = floorTop + v * (floorBot - floorTop);
      const halfW = (wallW * 0.5) + v * ((W - 16 * dpr) * 0.5 - wallW * 0.5);
      return [W * 0.5 + (x / FRONTON_COURT.hw) * halfW, y];
    };

    // White court lines
    c.strokeStyle = 'rgba(255,255,255,0.72)';
    c.lineWidth = Math.max(1.5, dpr);
    const [slx, sly] = courtToPx(-FRONTON_COURT.hw, FRONTON_COURT.serveZ);
    const [srx, sry] = courtToPx(FRONTON_COURT.hw, FRONTON_COURT.serveZ);
    c.beginPath(); c.moveTo(slx, sly); c.lineTo(srx, sry); c.stroke();
    const [smx, smy] = courtToPx(0, FRONTON_COURT.serveZ);
    const [bmx, bmy] = courtToPx(0, FRONTON_COURT.depth);
    c.beginPath(); c.moveTo(smx, smy); c.lineTo(bmx, bmy); c.stroke();

    // Golden landing ring when player must return
    if (f.phase === 'rally' && f.hitter === 0 && f.landing) {
      const [lx, ly] = courtToPx(f.landing.x, f.landing.z);
      c.beginPath();
      c.ellipse(lx, ly, 18 * dpr, 9 * dpr, 0, 0, Math.PI * 2);
      c.strokeStyle = f.canStrike ? '#95eac7' : '#f2a900';
      c.lineWidth = Math.max(2, 1.8 * dpr);
      c.stroke();
    }

    // Drawn full-body Frontón athletes in GARÚA phone-icon style (athletic stance + real teardrop wooden paleta!)
    const drawAthlete = (
      x: number, z: number, jersey: string, shorts: string, hair: string, stripe: string,
      handSide: 1 | -1, label: string, swing: number,
    ) => {
      const [px, py] = courtToPx(x, z);
      const sc = (0.76 + (z / FRONTON_COURT.depth) * 0.52) * dpr;
      c.save();
      c.translate(px, py);

      // Ground contact shadow
      c.fillStyle = 'rgba(0,0,0,0.34)';
      c.beginPath(); c.ellipse(0, 0, 12 * sc, 4.5 * sc, 0, 0, Math.PI * 2); c.fill();

      // Athletic split-stance legs & sneakers
      c.strokeStyle = '#dfb58f';
      c.lineWidth = 3.2 * sc;
      c.beginPath();
      c.moveTo(-3.5 * sc, -11 * sc); c.lineTo(-6.5 * sc, -5 * sc); c.lineTo(-5.5 * sc, -0.5 * sc);
      c.moveTo(3.5 * sc, -11 * sc); c.lineTo(6.5 * sc, -5 * sc); c.lineTo(5.5 * sc, -0.5 * sc);
      c.stroke();
      c.fillStyle = '#ece2cc';
      c.beginPath(); c.ellipse(-6 * sc, -0.5 * sc, 3.2 * sc, 1.6 * sc, 0, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(6 * sc, -0.5 * sc, 3.2 * sc, 1.6 * sc, 0, 0, Math.PI * 2); c.fill();

      // Shorts
      c.fillStyle = shorts;
      c.fillRect(-6.5 * sc, -16 * sc, 13 * sc, 6.2 * sc);

      // Sport jersey torso with collar & vertical stripe
      c.fillStyle = jersey;
      c.strokeStyle = '#081517';
      c.lineWidth = Math.max(1.2, 1.1 * sc);
      c.beginPath();
      c.moveTo(-7.2 * sc, -28 * sc); c.lineTo(7.2 * sc, -28 * sc);
      c.lineTo(6.2 * sc, -15 * sc); c.lineTo(-6.2 * sc, -15 * sc);
      c.closePath(); c.fill(); c.stroke();
      c.fillStyle = stripe;
      c.fillRect(-1.8 * sc, -27.5 * sc, 3.6 * sc, 12 * sc);

      // Balance off-arm
      c.strokeStyle = '#dfb58f';
      c.lineWidth = 2.8 * sc;
      c.beginPath();
      c.moveTo(-handSide * 6.8 * sc, -26 * sc);
      c.lineTo(-handSide * 11 * sc, -20 * sc);
      c.lineTo(-handSide * 9 * sc, -15.5 * sc);
      c.stroke();

      // Swinging paddle arm + real sculpted teardrop wooden paleta!
      const swU = swing > 0 ? Math.sin((1 - swing / 0.32) * Math.PI) : 0;
      const shX = handSide * 6.8 * sc, shY = -26 * sc;
      const haX = handSide * (11.5 - swU * 4.5) * sc, haY = (-20 - swU * 9) * sc;
      c.strokeStyle = '#dfb58f';
      c.lineWidth = 3 * sc;
      c.beginPath(); c.moveTo(shX, shY); c.lineTo(haX, haY); c.stroke();

      // Teardrop wooden paleta held firmly in hand
      c.save();
      c.translate(haX, haY);
      c.rotate(handSide * (0.35 - swU * 1.45));
      // Wrapped black grip handle
      c.strokeStyle = '#121518';
      c.lineWidth = 2.6 * sc;
      c.beginPath(); c.moveTo(0, 2.5 * sc); c.lineTo(0, -5.5 * sc); c.stroke();
      // Contoured cedar teardrop wooden blade + stripe
      c.fillStyle = '#c88334';
      c.strokeStyle = '#4a260a';
      c.lineWidth = Math.max(1.1, 1.0 * sc);
      c.beginPath();
      c.ellipse(0, -12.5 * sc, 5.2 * sc, 8.2 * sc, 0, 0, Math.PI * 2);
      c.fill(); c.stroke();
      c.fillStyle = stripe;
      c.fillRect(-4.4 * sc, -14 * sc, 8.8 * sc, 2.2 * sc);
      c.restore();

      // Head + distinct hair (silver-grey for Don Lucho, dark for Player)
      c.fillStyle = '#dfb58f';
      c.strokeStyle = '#081517';
      c.lineWidth = Math.max(1.2, 1.0 * sc);
      c.beginPath(); c.arc(0, -33.5 * sc, 5.2 * sc, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = hair;
      c.beginPath(); c.arc(0, -34.6 * sc, 5.3 * sc, Math.PI * 1.02, Math.PI * 1.98); c.closePath(); c.fill();

      // Crisp name tag below feet
      c.fillStyle = '#fff6df';
      c.font = `700 ${Math.max(10, Math.round(10 * sc))}px system-ui`;
      c.textAlign = 'center';
      c.fillText(label, 0, 12 * dpr);
      c.restore();
    };
    drawAthlete(f.rival.x, f.rival.z, '#ece2cc', '#1c2b42', '#d8dde2', '#1d4d8f', -1, 'Don Lucho', f.rival.swingT);
    drawAthlete(f.me.x, f.me.z, '#f2a900', '#12242a', '#211812', '#c22922', 1, this.t('Tú', 'You'), f.me.swingT);

    // High-contrast rubber ball with dark contact ground shadow & height projection
    const [gx, gy] = courtToPx(f.ball.x, f.ball.z);
    const yPx = f.ball.z < 0.35
      ? wallTop + wallH * (1 - clamp(f.ball.y / FRONTON_COURT.wallH, 0, 1))
      : gy - f.ball.y * (H * 0.052);
    const shScale = clamp(1.1 - f.ball.y * 0.14, 0.45, 1.1);
    c.beginPath();
    c.ellipse(gx, gy, 6.2 * dpr * shScale, 3.0 * dpr * shScale, 0, 0, Math.PI * 2);
    c.fillStyle = 'rgba(0,0,0,0.42)';
    c.fill();
    c.beginPath();
    c.arc(gx, yPx, 6 * dpr, 0, Math.PI * 2);
    c.fillStyle = '#121417';
    c.fill();
    c.strokeStyle = '#f2a900';
    c.lineWidth = Math.max(1.5, 1.2 * dpr);
    c.stroke();
  }

  private finish(won: boolean, draw: boolean, medal: number, score: number, headline: string) {
    if (this.settled) return;
    this.settled = true;
    this.phase = 'result';
    cancelAnimationFrame(this.raf);
    this.audio.stopTrack();

    const v = VICIO_VENUES[this.id];
    const prof = this.host.ui.profile;
    prof.vicio ??= {};
    const prevMedal = prof.vicio[this.id]?.medal ?? 0;
    updateVicioRecord(prof.vicio, this.id, score, medal, won);

    let prize = 0;
    if (won) {
      if (this.bet > 0) prof.money += this.bet * 2;
      if (medal > prevMedal) {
        const prizes: number[] = v.diffs.map(d => d.prize);
        for (let i = prevMedal; i < Math.min(medal, prizes.length); i++) prize += prizes[i];
        prof.money += prize;
      }
      this.audio.sfx('win');
    } else if (draw && this.bet > 0) {
      prof.money += this.bet;
    }
    this.host.save();

    const card = document.createElement('div');
    card.className = 'mv-card';
    const sheet = document.createElement('div');
    sheet.className = 'mv-sheet';

    const place = document.createElement('div');
    place.className = 'mv-place';
    place.textContent = `${this.t(v.title.es, v.title.en)} · ${this.t(MEDAL_ES[medal], MEDAL_EN[medal])}`;

    const h2 = document.createElement('h2');
    h2.textContent = headline;

    const quote = document.createElement('p');
    quote.className = 'mv-quote';
    const qLine = won ? v.host.win : draw ? (v.host.draw ?? v.host.lose) : v.host.lose;
    quote.textContent = `${v.host.name}: ${this.t(qLine.es, qLine.en)}`;

    const summary = document.createElement('div');
    summary.className = 'mv-group-label';
    const parts: string[] = [];
    if (this.bet > 0) {
      parts.push(won ? `+ S/ ${this.bet}` : draw ? this.t('Apuesta devuelta', 'Stake returned') : `− S/ ${this.bet}`);
    }
    if (prize > 0) parts.push(this.t(`Premio medalla + S/ ${prize}`, `Medal prize + S/ ${prize}`));
    parts.push(this.t(`Saldo: S/ ${prof.money}`, `Balance: S/ ${prof.money}`));
    summary.textContent = parts.join('  ·  ');

    const actions = document.createElement('div');
    actions.className = 'mv-actions';
    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'mv-back';
    back.textContent = this.t('Salir', 'Leave');
    back.onclick = () => this.leave();
    const again = document.createElement('button');
    again.type = 'button';
    again.className = 'mv-go';
    again.textContent = this.t('Jugar otra vez', 'Play again');
    again.onclick = () => this.showSetup();
    actions.append(back, again);

    sheet.append(place, h2, quote, summary, actions);
    card.append(sheet);
    this.root.append(card);
    this.cardEl = card;
  }

  freeze() {
    this.paused = true;
    cancelAnimationFrame(this.raf);
    this.audio.stopTrack();
  }

  resume() {
    if (this.disposed) return;
    this.paused = false;
    if (this.phase === 'play') {
      if (this.karaoke && !this.karaoke.over) {
        void this.audio.playTrack(this.karaoke.song.file, this.karaoke.time, this.karaoke.song.endAt - this.karaoke.time);
      }
      this.lastNow = performance.now();
      this.raf = requestAnimationFrame(this.loop);
    }
  }

  private leave() {
    if (!this.settled && this.bet > 0 && !this.committed) {
      this.host.ui.profile.money += this.bet;
      this.host.save();
    }
    this.dispose();
    this.host.exit();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.events.abort();
    this.audio.dispose();
    this.host.ui.audio.concert(false);
    this.root.remove();
  }
}
