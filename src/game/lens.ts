// A reflex camera in the hand of the lead: zoom, focus frame, shutter. Used for evidence, press jobs and from the paraglider. Pictures end up in the phone gallery.
import type { Entity, V3Like } from '../core/types';
import { LAYER } from '../core/types';
import type { Game } from './game';
import type { L } from './types';
import { clamp, damp, wrapAngle } from '../core/math';
import { Cine } from './cine';
import {
  buildFramingGuidance,
  computeDirectionCue,
  pickFocusTarget,
  targetPos,
  type LensFeedback,
  type LensGuideSpec,
} from './lensGuide';

export interface PhotoTarget {
  id: string;
  pos: V3Like | (() => V3Like);
  /** metres that should fit in the frame */
  size: number;
  name: L;
  /** smallest share of the picture height (default .1) */
  min?: number;
  ent?: Entity;
  /** ignore obstacles closer than this to the target */
  slack?: number;
}
export interface Framed {
  t: PhotoTarget;
  /** share of picture height */
  k: number;
  /** 0 centre … 1 edge */
  off: number;
  clear: boolean;
  ok: boolean;
  dist: number;
}
export interface LensOpt {
  from?: () => V3Like;
  yaw?: number;
  pitch?: number;
  /** vertical degrees [longest, widest] */
  zoom?: [number, number];
  /** starting vertical degrees (defaults to widest zoom) */
  fov?: number;
  targets?: () => PhotoTarget[];
  onShot(hit: Framed[], all: Framed[]): void;
  onClose?(): void;
  canClose?: boolean;
  hint?: L;
  /** moving pictures: no shutter, a red dot and a clock */
  rec?: boolean;
  /** optional viewfinder checklist, timing meter, live framing cues and recenter/assist */
  guide?: LensGuideSpec;
}

/** how a target sits in a picture taken from p along yaw/pitch with vertical field fov (radians) */
export function frame(
  g: Game,
  t: PhotoTarget,
  p: ArrayLike<number>,
  f: ArrayLike<number>,
  fov: number,
  aspect = 1.6,
  tol?: { edge?: number; minScale?: number },
): Framed {
  const q = targetPos(t);
  const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2];
  const d = Math.hypot(dx, dy, dz) || 1;
  const fl = Math.hypot(f[0], f[2]) || 1e-6;
  const rx = -f[2] / fl, rz = f[0] / fl;
  const z = dx * f[0] + dy * f[1] + dz * f[2];
  const x = dx * rx + dz * rz;
  const ux = -(f[1] * f[0]) / fl, uy = fl, uz = -(f[1] * f[2]) / fl;
  const y = dx * ux + dy * uy + dz * uz;
  const T = Math.tan(fov / 2);
  const sx = z > .1 ? x / (z * T * aspect) : 9;
  const sy = z > .1 ? y / (z * T) : 9;
  const off = Math.max(Math.abs(sx), Math.abs(sy));
  const k = t.size / (2 * d * T);
  let clear = true;
  if (off < 1) {
    const ph = g.ctx.physics;
    if (ph) {
      const h = ph.raycast(p as any, [dx / d, dy / d, dz / d], d, LAYER.sight, g.ctx.player?.ent?.body ?? 0);
      clear = !h || h.dist > d - (t.slack ?? Math.max(1.5, t.size * .7)) || (!!t.ent && h.entity === t.ent);
    }
  }
  const edge = tol?.edge ?? .92;
  const minScale = tol?.minScale ?? 1;
  return { t, k, off, clear, dist: d, ok: off < edge && clear && k > (t.min ?? .1) * minScale };
}

export class Lens {
  on = false;
  yaw = 0;
  pitch = 0;
  fov = 40;
  private o!: LensOpt;
  private give: (() => void) | null = null;
  private el: HTMLElement | null = null;
  private box: HTMLElement[] = [];
  private flash = 0;
  private cool = 0;
  shots = 0;
  last: Framed[] = [];
  private wide = 40;
  private long = 9;
  private t = 0;
  private ease: { yaw: number; pitch: number; fov: number; left: number; dur: number } | null = null;
  private msg: LensFeedback | null = null;

  constructor(private g: Game) { }

  open(o: LensOpt) {
    if (this.on) this.close();
    this.o = o;
    this.on = true;
    this.t = 0;
    this.ease = null;
    this.msg = null;
    const c = this.g.ctx, v = c.view;
    [this.long, this.wide] = o.zoom ?? [7, 42];
    this.fov = clamp(o.fov ?? this.wide, this.long, this.wide);
    this.yaw = o.yaw ?? Math.atan2(v.fwd[0], v.fwd[2]);
    this.pitch = o.pitch ?? 0;
    (c.player as any)?.lock?.('lens');
    this.give = this.g.cine.take();
    const eye = o.from ?? (() => { const q = Cine.eye(c.player!.ent); return q; });
    this.g.cine.shot({
      from: eye,
      look: () => {
        const p = eye(), cp = Math.cos(this.pitch);
        return [p[0] + Math.sin(this.yaw) * cp * 50, p[1] + Math.sin(this.pitch) * 50, p[2] + Math.cos(this.yaw) * cp * 50];
      },
      fov: this.fov,
      fovTo: this.fov,
      clear: false,
      hand: 0,
    });
    c.ui?.hud(false);
    c.player?.ent?.setVisible?.(false);
    this.dom();
  }

  close() {
    if (!this.on) return;
    this.on = false;
    this.ease = null;
    this.msg = null;
    this.give?.();
    this.give = null;
    const c = this.g.ctx;
    (c.player as any)?.unlock?.('lens');
    c.ui?.hud(true);
    c.player?.ent?.setVisible?.(true);
    this.el?.remove();
    this.el = null;
    this.box = [];
    this.o.onClose?.();
  }

  /** Display transient bilingual feedback directly inside the viewfinder (visible while HUD is hidden). */
  feedback(text: L, kind: LensFeedback['kind'] = 'info', ttl = 2.6) {
    this.msg = { text, kind, ttl };
  }

  aimAt(p: V3Like) {
    this.ease = null;
    const q = this.g.ctx.view.pos;
    const d = [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
    this.yaw = Math.atan2(d[0], d[2]);
    this.pitch = clamp(Math.atan2(d[1], Math.hypot(d[0], d[2])), -1.35, 1.2);
  }

  /** Smoothly recenter the viewfinder on a world point (and optional FOV). Manual input cancels smoothly. */
  easeTo(p: V3Like, fov?: number, dur = .36) {
    const q = this.o?.from ? this.o.from() : this.g.ctx.view.pos;
    const dx = p[0] - q[0], dy = p[1] - q[1], dz = p[2] - q[2];
    this.ease = {
      yaw: Math.atan2(dx, dz),
      pitch: clamp(Math.atan2(dy, Math.hypot(dx, dz)), -1.35, 1.2),
      fov: fov !== undefined ? clamp(fov, this.long, this.wide) : this.fov,
      left: Math.max(.08, dur),
      dur: Math.max(.08, dur),
    };
  }

  private look() {
    const cp = Math.cos(this.pitch);
    return [Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp];
  }

  survey(): Framed[] {
    if (!this.on || !this.o) return [];
    const v = this.g.ctx.view;
    const L = this.o.targets?.() ?? [];
    const tol = this.o.guide?.tolerances?.();
    const aspect = (this.g.ctx.canvas?.width ?? 16) / (this.g.ctx.canvas?.height ?? 10);
    return L.map(t => frame(this.g, t, v.pos, this.look(), this.fov / 57.2958, aspect, tol));
  }

  shoot() {
    if (!this.on || this.cool > 0) return;
    this.cool = .42;
    this.flash = 1;
    this.shots++;
    const c = this.g.ctx, all = this.survey();
    c.audio?.play('camera_shutter', { bus: 'sfx' });
    const hit = all.filter(f => f.ok);
    c.events.emit('photo', {
      pos: c.view.pos.slice(),
      fwd: this.look(),
      fov: this.fov / 57.2958,
      subjects: hit.map(h => h.t.ent).filter(Boolean),
      id: null,
      lens: true,
      targets: hit.map(h => h.t.id),
    });
    this.keep(hit);
    this.o.onShot(hit, all);
  }

  /** the real picture goes to the gallery */
  private keep(hit: Framed[]) {
    const c: any = this.g.ctx, add = c.ui?.phone?.photos?.add;
    if (!add || !c.gfx?.capture) return;
    Promise.resolve(c.gfx.capture('image/jpeg'))
      .then((b: Blob) => add.call(c.ui.phone.photos, b, {
        subjects: hit.map(h => this.g.hud.t(h.t.name)),
        place: c.world?.streets?.nameAt(c.view.pos[0], c.view.pos[2]) ?? '',
        who: c.player?.who,
      }))
      .catch(() => { });
  }

  update(dt: number) {
    if (!this.on) return;
    this.t += dt;
    this.cool -= dt;
    if (this.msg && (this.msg.ttl -= dt) <= 0) this.msg = null;

    const I = this.g.ctx.input;
    const k = this.fov / 40;
    const s = (this.g.ctx.settings.user.mouse ?? 1) * k;
    const lx = I.lookX ?? 0;
    const ly = I.lookY ?? 0;
    const st = I.axis('left', 'right');
    let z = 0;
    if (I.pressed('nextWeapon')) z = 1.2;
    if (I.pressed('prevWeapon')) z = 1 / 1.2;
    const ud = I.axis('fwd', 'back');

    // Manual aim/zoom immediately supersedes any active recenter ease.
    const manual = Math.abs(lx) > 1e-4 || Math.abs(ly) > 1e-4 || Math.abs(st) > 1e-4 || z !== 0 || Math.abs(ud) > 1e-4;
    if (manual) this.ease = null;

    // Recenter / rescue shortcut (R = reload action).
    if (this.t > .25 && I.pressed('reload') && this.o.guide?.onRecenter) {
      const rec = this.o.guide.onRecenter();
      if (rec) {
        this.easeTo(rec.pos, rec.fov, .35);
        if (rec.label) {
          this.feedback({
            es: `Centrando: ${rec.label.es}`,
            en: `Centering: ${rec.label.en}`,
          }, 'info', 1.6);
        }
      }
    }

    if (this.ease) {
      this.ease.left -= dt;
      const rate = 12;
      this.yaw += wrapAngle(this.ease.yaw - this.yaw) * Math.min(1, dt * rate);
      this.pitch = damp(this.pitch, this.ease.pitch, rate, dt);
      this.fov = damp(this.fov, this.ease.fov, rate, dt);
      if (this.ease.left <= 0) {
        this.yaw = this.ease.yaw;
        this.pitch = this.ease.pitch;
        this.fov = this.ease.fov;
        this.ease = null;
      }
    } else {
      this.yaw -= lx * s;
      this.pitch = clamp(this.pitch - ly * s * (this.g.ctx.settings.user.invertY ? -1 : 1), -1.35, 1.2);
      if (st) this.yaw -= st * dt * .7 * k;
      if (z) this.fov *= z;
      if (ud) this.fov *= Math.exp(ud * dt * 1.65);

      // Gentle magnetic tracking only when adaptive assist is active and player is already aiming near a target.
      const magnet = this.o.guide?.magnet?.() ?? 0;
      if (magnet > 0 && !manual && this.last.length) {
        const focus = pickFocusTarget(this.last);
        if (focus && focus.clear && focus.off < .75) {
          const q = targetPos(focus.t), p = this.g.ctx.view.pos;
          const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2];
          const ty = Math.atan2(dx, dz);
          const tp = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -1.35, 1.2);
          const pull = Math.min(1, dt * magnet);
          this.yaw += wrapAngle(ty - this.yaw) * pull;
          this.pitch += (tp - this.pitch) * pull;
        }
      }
    }

    this.fov = clamp(this.fov, this.long, this.wide);
    const sh = this.g.cine.shotNow;
    if (sh) sh.fov = sh.fovTo = this.fov;

    if (!this.o.rec && this.t > .3 && (I.pressed('fire') || I.pressed('use'))) this.shoot();
    if (this.t > .3 && this.o.canClose !== false && (I.pressed('enter') || I.pressed('aim') || I.pressed('crouch'))) {
      this.close();
      return;
    }
    this.draw(dt);
  }

  private dom() {
    if (typeof document === 'undefined' || !this.g.ctx.uiRoot?.appendChild) return;
    const e = document.createElement('div');
    e.className = 'g-lens';
    e.innerHTML = `<style>
.g-lens{position:fixed;inset:0;pointer-events:none;font:500 13px/1.3 var(--text,"Garua Text",system-ui);color:#efe6d3;z-index:12;letter-spacing:.05em}
.g-lens .v{position:absolute;inset:0;background:radial-gradient(ellipse at center,transparent 56%,#04090bcc 100%)}
.g-lens .m{position:absolute;inset:6.5vh 7.5vw;transition:border-color .18s}
.g-lens .m i{position:absolute;width:34px;height:34px;border:1.5px solid #efe6d3cc;transition:border-color .18s,box-shadow .18s}
.g-lens.lit .m i{border-color:#f2a900;box-shadow:0 0 14px #f2a90066}
.g-lens .m i:nth-child(1){left:0;top:0;border-right:0;border-bottom:0}
.g-lens .m i:nth-child(2){right:0;top:0;border-left:0;border-bottom:0}
.g-lens .m i:nth-child(3){left:0;bottom:0;border-right:0;border-top:0}
.g-lens .m i:nth-child(4){right:0;bottom:0;border-left:0;border-top:0}
.g-lens .xh{position:absolute;left:50%;top:50%;width:22px;height:22px;transform:translate(-50%,-50%);opacity:.42}
.g-lens .xh::before,.g-lens .xh::after{content:'';position:absolute;background:#efe6d3}
.g-lens .xh::before{left:50%;top:0;width:1px;height:100%;transform:translateX(-50%)}
.g-lens .xh::after{top:50%;left:0;height:1px;width:100%;transform:translateY(-50%)}
.g-lens .top{position:absolute;top:calc(6.5vh + 10px);left:50%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:8px;max-width:56vw}
.g-lens .h{text-align:center;font-size:14.5px;color:#efe6d3f0;padding:4px 12px;background:rgba(6,14,17,.62);border-radius:4px;text-shadow:0 1px 4px #000}
.g-lens .beam{display:none;min-width:290px;padding:8px 14px 10px;background:rgba(6,14,17,.82);border:1px solid rgba(239,230,211,.22);border-radius:4px;backdrop-filter:blur(4px);box-shadow:0 4px 18px rgba(0,0,0,.45)}
.g-lens .beam.on{display:block}
.g-lens .beam.lit{border-color:#f2a900cc;background:rgba(28,22,8,.88);box-shadow:0 0 20px rgba(242,169,0,.28)}
.g-lens .beam.soon{border-color:#f2a90088}
.g-lens .beam-head{display:flex;justify-content:space-between;align-items:center;gap:14px;font-size:13px;font-weight:700;letter-spacing:.08em;text-transform:uppercase}
.g-lens .beam-dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#6d8b96;margin-right:8px;vertical-align:middle}
.g-lens .beam.lit .beam-dot{background:#f2a900;box-shadow:0 0 10px #f2a900}
.g-lens .beam.soon .beam-dot{background:#f2a900}
.g-lens .beam-sec{font-variant-numeric:tabular-nums;color:#efe6d3cc}
.g-lens .beam.lit .beam-sec{color:#f2a900}
.g-lens .beam-bar{height:5px;margin-top:7px;background:rgba(239,230,211,.16);border-radius:2px;overflow:hidden}
.g-lens .beam-bar u{display:block;height:100%;width:100%;background:#6d8b96;transform-origin:0 0;transition:background-color .15s}
.g-lens .beam.soon .beam-bar u{background:#e4b94a}
.g-lens .beam.lit .beam-bar u{background:#f2a900}
.g-lens .cue{display:none;padding:5px 13px;background:rgba(6,14,17,.78);border-left:3px solid #efe6d399;font-size:14px;font-weight:600;color:#efe6d3;text-shadow:0 1px 4px #000}
.g-lens .cue.on{display:block}
.g-lens .cue.ready{border-left-color:#57c48f;color:#b8f3d4;background:rgba(10,28,20,.85)}
.g-lens .cue.wait{border-left-color:#7cb0c4}
.g-lens .cue.warn{border-left-color:#f2a900;color:#ffe29a}
.g-lens .list{display:none;position:absolute;left:calc(7.5vw + 16px);top:calc(6.5vh + 16px);min-width:225px;max-width:280px;padding:11px 14px;background:rgba(6,14,17,.8);border:1px solid rgba(239,230,211,.2);border-radius:4px;backdrop-filter:blur(4px);box-shadow:0 6px 20px rgba(0,0,0,.4)}
.g-lens .list.on{display:block}
.g-lens .list-hd{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px;padding-bottom:6px;border-bottom:1px solid rgba(239,230,211,.16);font-size:12px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#efe6d3bb}
.g-lens .list-hd b{color:#f2a900;font-size:14px;font-variant-numeric:tabular-nums}
.g-lens .list-ul{display:flex;flex-direction:column;gap:6px}
.g-lens .li{display:flex;align-items:flex-start;gap:9px;font-size:14px;line-height:1.25;color:#efe6d3}
.g-lens .li i{font-style:normal;flex:none;width:16px;text-align:center;font-weight:700;color:#efe6d388}
.g-lens .li small{display:block;font-size:11.5px;color:#efe6d399;letter-spacing:.03em;margin-top:1px}
.g-lens .li.done{color:#9fd8bc}
.g-lens .li.done i{color:#57c48f}
.g-lens .li.done span{text-decoration:line-through;opacity:.85}
.g-lens .li.ready{color:#ffe29a}
.g-lens .li.ready i{color:#f2a900}
.g-lens .li.act:not(.done):not(.ready) i{color:#efe6d3}
.g-lens .assist{display:none;margin-top:9px;padding-top:7px;border-top:1px solid rgba(242,169,0,.28);font-size:12px;font-weight:600;color:#f2a900;letter-spacing:.04em}
.g-lens .assist.on{display:block}
.g-lens .msg{display:none;position:absolute;left:50%;bottom:calc(6.5vh + 64px);transform:translateX(-50%);padding:7px 16px;background:rgba(6,14,17,.88);border:1px solid rgba(239,230,211,.25);border-radius:4px;font-size:14.5px;font-weight:650;white-space:nowrap;text-shadow:0 1px 4px #000}
.g-lens .msg.on{display:block}
.g-lens .msg.good{border-color:#57c48fcc;color:#b8f3d4;background:rgba(10,28,20,.9)}
.g-lens .msg.bad{border-color:#ea5a43cc;color:#ffc4ba;background:rgba(36,12,10,.9)}
.g-lens .msg.warn{border-color:#f2a900cc;color:#ffe29a;background:rgba(32,24,8,.9)}
.g-lens .r{position:absolute;left:50%;bottom:1.5vh;transform:translateX(-50%);display:flex;gap:20px;justify-content:center;align-items:center;padding:5px 16px;background:rgba(6,14,17,.74);border:1px solid rgba(239,230,211,.14);border-radius:4px;font-size:14px;white-space:nowrap;text-shadow:0 1px 4px #000}
.g-lens .r b{color:#f2a900;font-weight:600}
.g-lens .b{position:absolute;border:1.5px solid #f2a900;transform:translate(-50%,-50%);min-width:34px;min-height:34px;opacity:0;transition:opacity .12s,border-color .12s;box-shadow:0 0 12px rgba(242,169,0,.22)}
.g-lens .b span{position:absolute;top:100%;left:50%;transform:translate(-50%,6px);white-space:nowrap;color:#f2a900;font-size:13.5px;font-weight:650;text-shadow:0 1px 4px #000,0 0 8px #000}
.g-lens .b em{position:absolute;bottom:100%;left:50%;transform:translate(-50%,-5px);font-style:normal;white-space:nowrap;font-size:11px;font-weight:700;letter-spacing:.09em;padding:1px 6px;border-radius:2px;background:rgba(6,14,17,.8);color:#f2a900;text-transform:uppercase}
.g-lens .b.no{border-style:dashed;border-color:#efe6d399;box-shadow:none}
.g-lens .b.no span{color:#efe6d3cc}
.g-lens .b.no em{color:#efe6d3cc}
.g-lens .arrow{display:none;position:absolute;transform:translate(-50%,-50%);align-items:center;gap:6px;padding:4px 9px;background:rgba(6,14,17,.84);border:1px solid #f2a900bb;border-radius:14px;color:#ffe29a;font-size:12.5px;font-weight:700;white-space:nowrap;box-shadow:0 2px 12px rgba(0,0,0,.5)}
.g-lens .arrow.on{display:flex}
.g-lens .arrow i{display:inline-block;font-style:normal;color:#f2a900;font-size:15px;line-height:1}
.g-lens .f{position:absolute;inset:0;background:#000;opacity:0}
</style>
<div class="v"></div>
<div class="m"><i></i><i></i><i></i><i></i></div>
<div class="xh"></div>
<div class="list"><div class="list-hd"><span class="lt"></span><b class="lc"></b></div><div class="list-ul"></div><div class="assist"></div></div>
<div class="top"><div class="h"></div><div class="beam"><div class="beam-head"><span><i class="beam-dot"></i><span class="beam-lbl"></span></span><span class="beam-sec"></span></div><div class="beam-bar"><u></u></div></div><div class="cue"></div></div>
<div class="arrow"><i>▸</i><span></span></div>
<div class="msg"></div>
<div class="r"><span class="z"></span><span class="n"></span><span class="k"></span></div>
<div class="f"></div>`;
    this.g.ctx.uiRoot.appendChild(e);
    this.el = e;
    if (this.o.hint) (e.querySelector('.h') as HTMLElement).textContent = this.g.hud.t(this.o.hint);
  }

  private draw(dt: number) {
    this.last = this.survey();
    const e = this.el;
    if (!e) return;
    const W = innerWidth, H = innerHeight, c = this.g.ctx, night = (c.env.state as any).night ?? 0;
    const guide = this.o.guide;
    const timing = guide?.timing?.() ?? null;
    const assistTier = guide?.assistTier?.() ?? 0;
    const tol = guide?.tolerances?.();

    e.classList.toggle('lit', !!timing?.ready);

    // Bottom readout
    (e.querySelector('.z') as HTMLElement).innerHTML = `<b>${Math.round(24 / Math.tan(this.fov / 57.2958 / 2) / 2)}</b> mm`;
    (e.querySelector('.n') as HTMLElement).textContent = `ISO ${night > .5 ? 6400 : 200}   1/${night > .5 ? 60 : 500}`;
    const baseKeys = this.o.rec
      ? { es: 'Rueda / W-S: zoom', en: 'Wheel / W-S: zoom' }
      : guide?.onRecenter
        ? (guide.recenterHint ?? { es: 'Clic: disparar  ·  Rueda / W-S: zoom  ·  R: centrar objetivo', en: 'Click: shoot  ·  Wheel / W-S: zoom  ·  R: center target' })
        : { es: 'Clic: disparar   Rueda: zoom', en: 'Click: shoot   Wheel: zoom' };
    (e.querySelector('.k') as HTMLElement).textContent = this.g.hud.t(baseKeys);
    if (this.o.rec) {
      const n = Math.floor(this.t);
      (e.querySelector('.n') as HTMLElement).innerHTML = `<span style="color:#ea5a43;opacity:${this.t % 1 < .55 ? 1 : .25}">REC</span>   00:${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
    }

    // Beam timing meter
    const beamEl = e.querySelector('.beam') as HTMLElement;
    beamEl.classList.toggle('on', !!timing);
    if (timing) {
      beamEl.classList.toggle('lit', timing.ready);
      beamEl.classList.toggle('soon', !timing.ready && !!timing.soon);
      (beamEl.querySelector('.beam-lbl') as HTMLElement).textContent = this.g.hud.t(timing.label);
      (beamEl.querySelector('.beam-sec') as HTMLElement).textContent = `${Math.max(0, timing.left).toFixed(1)} s`;
      (beamEl.querySelector('.beam-bar u') as HTMLElement).style.transform = `scaleX(${clamp(timing.progress, 0, 1).toFixed(3)})`;
    }

    // Bilingual target checklist
    const listEl = e.querySelector('.list') as HTMLElement;
    const items = guide?.checklist?.() ?? [];
    listEl.classList.toggle('on', items.length > 0);
    if (items.length > 0) {
      const done = items.filter(x => x.done).length;
      (listEl.querySelector('.lt') as HTMLElement).textContent = this.g.hud.t({ es: 'Objetivos', en: 'Targets' });
      (listEl.querySelector('.lc') as HTMLElement).textContent = `${done} / ${items.length}`;
      const ul = listEl.querySelector('.list-ul') as HTMLElement;
      while (ul.children.length < items.length) {
        const row = document.createElement('div');
        row.className = 'li';
        row.innerHTML = '<i></i><div><span></span><small></small></div>';
        ul.appendChild(row);
      }
      while (ul.children.length > items.length) ul.lastElementChild?.remove();
      items.forEach((it, idx) => {
        const row = ul.children[idx] as HTMLElement;
        row.className = `li${it.done ? ' done' : ''}${!it.done && it.ready ? ' ready' : ''}${!it.done && it.active ? ' act' : ''}`;
        row.children[0].textContent = it.done ? '✓' : it.ready ? '◎' : '○';
        const box = row.children[1] as HTMLElement;
        box.children[0].textContent = this.g.hud.t(it.name);
        box.children[1].textContent = it.detail ? this.g.hud.t(it.detail) : '';
      });
      const assistEl = listEl.querySelector('.assist') as HTMLElement;
      assistEl.classList.toggle('on', assistTier > 0);
      if (assistTier > 0) {
        assistEl.textContent = this.g.hud.t(assistTier >= 2
          ? { es: 'Asistencia alta · Presiona R para encuadrar', en: 'Full assist · Press R to frame target' }
          : { es: 'Asistencia activa · Presiona R para centrar', en: 'Assist active · Press R to center' });
      }
    }

    // Live framing guidance
    const focus = pickFocusTarget(this.last);
    const cueEl = e.querySelector('.cue') as HTMLElement;
    const status = guide?.status
      ? guide.status(this.last, timing)
      : guide
        ? buildFramingGuidance(focus, timing, assistTier, !!guide.onRecenter, tol)
        : null;
    cueEl.className = `cue${status ? ' on ' + status.tone : ''}`;
    if (status) cueEl.textContent = this.g.hud.t(status.text);

    // Transient shutter / recenter feedback banner
    const msgEl = e.querySelector('.msg') as HTMLElement;
    msgEl.className = `msg${this.msg ? ' on ' + this.msg.kind : ''}`;
    if (this.msg) msgEl.textContent = this.g.hud.t(this.msg.text);

    // Shutter flash
    this.flash = damp(this.flash, 0, 14, dt);
    (e.querySelector('.f') as HTMLElement).style.opacity = String(this.flash * .85);

    // Target framing boxes
    while (this.box.length < this.last.length) {
      const b = document.createElement('div');
      b.className = 'b';
      b.appendChild(document.createElement('span'));
      b.appendChild(document.createElement('em'));
      e.appendChild(b);
      this.box.push(b);
    }
    const f = this.look(), v = c.view, fl = Math.hypot(f[0], f[2]) || 1, fovRad = this.fov / 57.2958, T = Math.tan(fovRad / 2);
    const minVisibleK = guide ? .004 : null;
    this.box.forEach((b, i) => {
      const q = this.last[i];
      const floorK = minVisibleK ?? (q ? (q.t.min ?? .1) * .4 : 1);
      if (!q || q.off > .98 || !q.clear || q.k < floorK) {
        b.style.opacity = '0';
        return;
      }
      const p = targetPos(q.t), dx = p[0] - v.pos[0], dy = p[1] - v.pos[1], dz = p[2] - v.pos[2];
      const z = dx * f[0] + dy * f[1] + dz * f[2];
      if (z <= .1) { b.style.opacity = '0'; return; }
      const x = -(dx * f[2] - dz * f[0]) / fl;
      const y = (-(f[1] * f[0]) * dx + fl * fl * dy - f[1] * f[2] * dz) / fl;
      b.style.opacity = '1';
      b.style.left = `${W / 2 + x / (z * T) * H / 2}px`;
      b.style.top = `${H / 2 - y / (z * T) * H / 2}px`;
      const s = clamp(q.k * H, 34, H * .8);
      b.style.width = b.style.height = `${s}px`;
      b.classList.toggle('no', !q.ok);
      b.children[0].textContent = this.g.hud.t(q.t.name);
      const badge = b.children[1] as HTMLElement;
      const isFocus = focus?.t.id === q.t.id;
      if (guide && isFocus) {
        badge.textContent = q.ok
          ? this.g.hud.t(timing && !timing.ready ? { es: 'ESPERA HAZ', en: 'WAIT BEAM' } : { es: 'DISPARA', en: 'SHOOT' })
          : this.g.hud.t({ es: 'ZOOM +', en: 'ZOOM +' });
        badge.style.display = '';
      } else {
        badge.style.display = 'none';
      }
    });

    // Off-screen directional arrow toward the focus target
    const arrowEl = e.querySelector('.arrow') as HTMLElement;
    if (guide && focus) {
      const cue = computeDirectionCue(focus.t, v.pos, f, fovRad, W / Math.max(1, H));
      if (!cue.onScreen) {
        const padX = W * .12, padY = H * .14;
        const maxX = W / 2 - padX, maxY = H / 2 - padY;
        const ux = Math.cos(cue.angle), uy = Math.sin(cue.angle);
        const scale = Math.min(Math.abs(ux) > 1e-4 ? maxX / Math.abs(ux) : 1e9, Math.abs(uy) > 1e-4 ? maxY / Math.abs(uy) : 1e9);
        arrowEl.classList.add('on');
        arrowEl.style.left = `${W / 2 + ux * scale}px`;
        arrowEl.style.top = `${H / 2 + uy * scale}px`;
        (arrowEl.children[0] as HTMLElement).style.transform = `rotate(${cue.angle}rad)`;
        (arrowEl.children[1] as HTMLElement).textContent = this.g.hud.t(focus.t.name);
      } else {
        arrowEl.classList.remove('on');
      }
    } else {
      arrowEl.classList.remove('on');
    }
  }
}
