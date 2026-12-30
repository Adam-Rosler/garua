// Camera and lens: depth of field, motion blur, reflections in the lens, water, blows and speed on the picture, looks for photographs.
// One render feature that works on the finished picture (HDR, output size) after temporal upscaling. API: ctx.fx.dof, ctx.fx.lens, ctx.fx.photo
import { BU, buffer, ComputePass, device, mipView, ScreenPass, tex2D } from '../gfx/gpu';
import type { Feature, Renderer } from '../gfx/renderer';
import type { Ctx, V3Like } from '../core/types';
import { HDR } from '../gfx/formats';
import { FO } from '../gfx/frame';
import { clamp, damp, sat, type V3 } from '../core/math';

/** a look is worked into the light of the scene, before the film curve */
export interface Look { es: string; en: string; bw?: number; /** weight of red, green, blue in black and white (a red filter darkens the sky) */ mix?: V3; sat?: number; contrast?: number; lift?: number; /** tint of the lights and of the shadows */ hi?: V3; lo?: V3; /** red glow around bright lamps, as on film without a protective layer */ glow?: number }
export const LOOKS: Record<string, Look> = {
  none: { es: 'Natural', en: 'Natural' },
  garua: { es: 'Garúa', en: 'Garúa', sat: .5, contrast: .92, lift: .012, hi: [.97, 1, 1.04], lo: [.92, 1, 1.12] },
  dorada: { es: 'Seis de la tarde', en: 'Six in the evening', sat: 1.12, contrast: 1.04, hi: [1.16, 1, .76], lo: [1.04, .97, .98] },
  plata: { es: 'Plata', en: 'Silver', bw: 1, mix: [.32, .52, .16], contrast: 1.12, lift: .006 },
  carbon: { es: 'Carbón', en: 'Charcoal', bw: 1, mix: [.74, .30, -.04], contrast: 1.42 },
  album: { es: 'Álbum del 78', en: 'Album from ’78', sat: .84, contrast: .93, lift: .016, hi: [1.12, 1.02, .78], lo: [1.18, .92, .86] },
  combi: { es: 'Combi', en: 'Combi', sat: 1.42, contrast: 1.12 },
  fluor: { es: 'Fluorescente', en: 'Fluorescent', sat: .86, contrast: 1.1, hi: [.92, 1.06, .97], lo: [.86, 1.05, 1.04] },
  tungsteno: { es: 'Tungsteno 800', en: 'Tungsten 800', sat: 1.04, contrast: 1.08, hi: [1.02, 1, .96], lo: [.82, 1, 1.22], glow: .55 },
  sepia: { es: 'Sepia', en: 'Sepia', bw: 1, mix: [.3, .55, .15], contrast: 1.04, lift: .01, hi: [1.1, 1, .8], lo: [1.24, .95, .7] },
  azul: { es: 'Hora azul', en: 'Blue hour', sat: .9, contrast: 1.05, hi: [.9, .98, 1.12], lo: [.74, .94, 1.34] }
};

/** wishes for the sharpness of the picture; `on` beats everything except photo mode */
export interface Dof { on: boolean; /** metres; 0 = automatic, middle of the picture */ focus: number; /** f-number: 1.4 dreamy, 2.8 film, 8 almost everything sharp */ aperture: number; /** read: what the lens is focused on now (m) */ distance: number }

const N_UNIFORM = 48, MAX_BLUR = .034, TILES = 44;

/** photo mode as the UI and the player see it (state lives in ctx.camera.photo) */
export class PhotoCtl {
  looks = LOOKS; private own = 'none';
  constructor(private ctx: Ctx, private dof: Dof) { }
  private get p(): any { return (this.ctx.camera as any)?.photo; }
  get active(): boolean { return !!this.p?.active; }
  get focus(): number { return this.p?.focus ?? 0; } set focus(v: number) { if (this.p) this.p.focus = v; }
  get aperture(): number { return this.p?.aperture ?? 2.8; } set aperture(v: number) { if (this.p) this.p.aperture = clamp(v, .95, 32); }
  /** id from `looks`; also works outside photo mode (dreams, flashbacks): it stays until it is set back to 'none' */
  get filter(): string { const f = this.p?.active ? this.p.filter : null; return f && f !== 'none' ? f : this.own; }
  set filter(id: string) { this.own = LOOKS[id] ? id : 'none'; if (this.p) this.p.filter = this.own; }
  /** distance the lens is focused on right now, also with automatic focus */
  get distance() { return this.dof.distance; }
}

export class Lens implements Feature {
  name = 'fx-lens';
  dof: Dof = { on: false, focus: 0, aperture: 2.8, distance: 5 };
  photo: PhotoCtl;
  /** strength of the parts, 1 = as designed */ flare = 1; blur = 1;
  /** speed added by scripts 0..1 (the paraglider and fast cars add their own) */ speed = 0;
  /** water on the glass 0..1, dries by itself */ wet = 0;
  /** ringing head after a blast 0..1, wears off by itself */ stunned = 0;
  private hurt = 0; private hurtDir = [0, 0]; private low = 0; private under = 0; private wasUnder = false; private rush = 0; private beat = 0; private t = 0;
  private U = new Float32Array(N_UNIFORM); private ub: GPUBuffer; private probe: GPUBuffer; private rd: GPUBuffer; private reading = false; private readT = 0;
  private amount = 0; private inv = .2; private N = 2.8; private nearOnly = false; private auto = false; private probed = -9; private dt = 1 / 60; private snap = true;
  private full: (GPUTexture | null)[] = [null, null]; private tiles: GPUTexture[] = []; private half: GPUTexture | null = null; private near: GPUTexture[] = []; private lay: GPUTexture[] = []; private size = '';
  private cProbe: ComputePass; private cTile: ComputePass; private cGrow: ComputePass; private pMotion: ScreenPass; private pHalf: ScreenPass; private pMip: ScreenPass; private cNear: ComputePass; private cSpread: ComputePass; private pGather: ScreenPass[]; private pFill: ScreenPass[]; private pPut: ScreenPass; private pLens: ScreenPass;
  /** what ran in the last frame (tests, profiler) */ active = { dof: false, motion: false, lens: false };

  constructor(private r: Renderer, private ctx: Ctx) {
    this.photo = new PhotoCtl(ctx, this.dof);
    const fr = { frame: r.frameLayout }, D = 'fxq_dof.wgsl';
    this.ub = buffer(N_UNIFORM * 4, BU.U, 'lensU'); this.probe = buffer(16, BU.S | BU.SRC, 'lensProbe', new Float32Array([0, 0, 0, 0])); this.rd = device.createBuffer({ size: 16, usage: 0x1 | 0x8, label: 'lensRead' });
    this.cProbe = new ComputePass('lens-probe', 'fxq_probe.wgsl', ['u', 's', 'td', 't'], fr);
    const tk = ['u', 'tu', 'td', 'tu', 'w:rgba16float'];
    this.cTile = new ComputePass('mb-tile', 'fxq_tile.wgsl', tk, { ...fr, entry: 'tile' }); this.cGrow = new ComputePass('mb-grow', 'fxq_tile.wgsl', tk, { ...fr, entry: 'grow' });
    this.pMotion = new ScreenPass('motion', 'fxq_motion.wgsl', ['u', 't', 'tu', 'tu', 'td'], [HDR], { ...fr, defs: { TAPS: r.q.tier === 'ultra' ? 15 : r.q.tier === 'high' ? 11 : 8 } });
    const off = { HALF: false, MIP: false, NEART: false, GATHER: false, FILL: false, PUT: false };
    this.pHalf = new ScreenPass('dof-half', D, ['u', 't', 'r', 'td'], [HDR], { ...fr, defs: { ...off, HALF: true } });
    this.pMip = new ScreenPass('dof-mip', D, ['u', 't'], [HDR], { ...fr, defs: { ...off, MIP: true } });
    const nk = ['u', 't', 'w:rgba16float'], nd = { ...fr, defs: { ...off, NEART: true } };
    this.cNear = new ComputePass('dof-near', D, nk, { ...nd, entry: 'tile' }); this.cSpread = new ComputePass('dof-spread', D, nk, { ...nd, entry: 'grow' });
    this.pGather = [4, 7].map(n => new ScreenPass('dof-gather' + n, D, ['u', 't', 't'], [HDR, HDR], { ...fr, defs: { ...off, GATHER: true, RINGS: n } }));
    this.pFill = [.11, .066].map(n => new ScreenPass('dof-fill', D, ['u', 't', 't'], [HDR, HDR], { ...fr, defs: { ...off, FILL: true, SPREAD: n } }));
    this.pPut = new ScreenPass('dof-put', D, ['u', 't', 'r', 'td', 't', 't'], [HDR], { ...fr, defs: { ...off, PUT: true } });
    this.pLens = new ScreenPass('lens', 'fxq_lens.wgsl', ['u', 't', 'r', 't', 't'], [HDR], fr);
    const E = ctx.events;
    E?.on?.('hurt', (e: any) => { const p: any = ctx.player; if (e?.victim && e.victim === p?.ent && e.damage) this.hit((e.damage.amount ?? 10) / 45, e.damage.dir); });
    E?.on?.('explosion', (e: any) => { if (!e?.pos) return; const c = ctx.view.pos, d = Math.hypot(e.pos[0] - c[0], e.pos[1] - c[1], e.pos[2] - c[2]), k = 1 - d / (9 * Math.cbrt(e.power ?? 1)); if (k > 0) this.stun(k * .9); });
    E?.on?.('teleport', () => { this.snap = true; this.wet = this.stunned = this.hurt = 0; });
  }

  // ------------------------------------------------------------------ calls
  /** a blow to the lead: k 0..1, dir = direction it travelled in (world) */
  hit(k: number, dir?: V3Like) {
    this.hurt = Math.max(this.hurt, .25 + .75 * sat(k)); this.hurtDir = [0, 0];
    if (dir) { const F = this.r.F, a = FO.camR, b = FO.camF, x = -(dir[0] * F[a] + dir[1] * F[a + 1] + dir[2] * F[a + 2]), y = -(dir[0] * F[b] + dir[1] * F[b + 1] + dir[2] * F[b + 2]), l = Math.hypot(x, y); if (l > .1) this.hurtDir = [x / l, -y / l]; }
  }
  /** blast next to the head */
  stun(k: number) { this.stunned = Math.max(this.stunned, sat(k)); }
  /** water in the face: coming up from the sea, a big wave, a broken hydrant */
  splash(k: number) { this.wet = Math.max(this.wet, sat(k)); }

  // ------------------------------------------------------------------ state, once per frame
  update(dt: number) {
    const c = this.ctx, v = c.view, P: any = c.player, raw = Math.min(.1, c.time.raw || dt || 1 / 60), calm = (c.settings.user as any).motion === false;
    this.dt = dt; this.t = (this.t + dt) % 3600;
    const free = this.photo.active || c.freeCam, hp = P?.ent?.hp ?? 100, dead = P?.mode === 'dead';
    this.low = free ? 0 : damp(this.low, dead ? 1 : hp > 0 ? sat((30 - hp) / 30) : 0, 2.2, dt); this.hurt = Math.max(0, this.hurt - dt * (.8 + 1.6 * this.hurt)); this.stunned = Math.max(0, this.stunned - dt * .42);
    this.beat = (this.beat + dt * (1.15 + .75 * this.low)) % 1;
    const air = P?.mode === 'glide' ? sat(((P.glider?.airspeed ?? 0) - 12.5) / 13) * .75 : 0, car = P?.mode === 'vehicle' ? sat((Math.abs(P.vehicle?.speed ?? 0) - 33) / 38) * .55 : 0;
    this.rush = damp(this.rush, calm || free ? 0 : Math.min(1, air + car + this.speed), 2.5, raw);
    const y = (c.env as any).waterY?.(v.pos[0], v.pos[2]) ?? c.world?.waterY?.(v.pos[0], v.pos[2]) ?? -1e9, u = v.pos[1] < y; this.under = damp(this.under, u ? 1 : 0, 9, raw); if (this.wasUnder && !u) this.splash(1); this.wasUnder = u; if (u) this.wet = 0; else this.wet = Math.max(0, this.wet - dt * (this.wet > .6 ? .5 : .085));
    this.focus(raw);
  }
  private focus(raw: number) {
    const c = this.ctx, cam: any = c.camera, ph = cam?.photo, d = this.dof, hud: any = (c.combat as any)?.hud, on = c.settings.q.dof;
    let w: { D: number; N: number; near?: boolean; k?: number } | null = null;
    if (ph?.active) w = { D: ph.focus, N: ph.aperture }; else if (on && d.on) w = { D: d.focus, N: d.aperture }; else if (on && cam?.focus) w = { D: cam.focus.dist, N: cam.focus.aperture };
    else if (on && hud?.aim > .05 && cam?.mode !== 'first') w = { D: Math.max(5, cam?.aimDist ?? 20), N: 6.3, near: true, k: hud.aim }; // over the shoulder: only what is close to the lens goes soft
    const cut = this.r.sinceCut < 2 || this.snap; this.snap = false;
    if (!w) { this.amount = cut ? 0 : Math.max(0, this.amount - raw * 4); return; }
    const fresh = this.amount < .02; this.amount = cut || ph?.active ? w.k ?? 1 : damp(this.amount, w.k ?? 1, 9, raw); this.nearOnly = !!w.near; this.auto = !(w.D > 0);
    if (w.D > 0) { const i = 1 / Math.max(.1, w.D); this.inv = cut || fresh ? i : damp(this.inv, i, 6.5, raw); d.distance = 1 / this.inv; } this.N = cut || fresh ? w.N : damp(this.N, w.N, 8, raw);
  }

  // ------------------------------------------------------------------ textures
  resize() { /* everything here depends on the output size only and is made when it is first used */ }
  private alloc(what: 'motion' | 'dof' | 'full1') {
    const { ow, oh } = this.r.t, key = ow + 'x' + oh, TB = GPUTextureUsage.TEXTURE_BINDING, RT = GPUTextureUsage.RENDER_ATTACHMENT, ST = GPUTextureUsage.STORAGE_BINDING;
    if (key !== this.size) { const old = [...this.full, ...this.tiles, this.half, ...this.near, ...this.lay]; setTimeout(() => old.forEach(t => t?.destroy()), 400); this.full = [null, null]; this.tiles = []; this.half = null; this.near = []; this.lay = []; this.size = key; }
    if (what === 'motion' && !this.tiles.length) this.tiles = [0, 1].map(i => tex2D(Math.ceil(TILES * ow / oh), TILES, 'rgba16float', TB | ST, { label: 'mbTile' + i }));
    if (what === 'dof' && !this.half) { const w = Math.ceil(ow / 2), h = Math.ceil(oh / 2); this.half = tex2D(w, h, HDR, TB | RT, { mips: 3, label: 'dofHalf' }); this.near = [0, 1].map(i => tex2D(Math.ceil(w / 16), Math.ceil(h / 16), 'rgba16float', TB | ST, { label: 'dofNear' + i })); this.lay = [0, 1, 2, 3].map(i => tex2D(w, h, HDR, TB | RT, { label: 'dofLay' + i })); }
  }
  private out(i: number) { return this.full[i] ??= tex2D(this.r.t.ow, this.r.t.oh, HDR, GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT, { label: 'lensOut' + i }); }

  // ------------------------------------------------------------------ frame
  post(r: Renderer, enc: GPUCommandEncoder, src: GPUTexture): GPUTexture | void {
    const T = r.t, c = this.ctx, F = r.F, U = this.U, FG = { frame: r.frameGroup }, fr = FO, calm = (c.settings.user as any).motion === false, dt = F[fr.camDelta + 3], ty = F[fr.camU + 3], H = T.oh;
    this.alloc('full1');
    // --- lens equation
    const f = .012 / ty, k = f * f / Math.max(.7, this.N) / .048 * H, big = this.amount > .01 ? k * (this.nearOnly ? 1.5 : 1 / Math.max(.3, this.auto ? 1 : 1 / this.inv)) : 0, dof = big > .8;
    const round = sat((this.N - 1.6) / 4); U.set([k, this.auto ? 0 : 1 / this.inv, f, MAX_BLUR * H, this.amount, round * .85, sat((3.4 - this.N) / 2.2) * .5, this.nearOnly ? 1 : 0], 0);
    // --- shutter
    const share = (calm || dt <= 0 || r.sinceCut < 2 || this.photo.active ? 0 : c.settings.q.motionBlur * this.blur) * Math.min(1, .025 / Math.max(dt, .001)), motion = share > .02; const tx = Math.ceil(TILES * T.ow / T.oh); U.set([share, H / TILES, tx, TILES], 8);
    // --- sun on the picture
    const S = [F[fr.sunDir], F[fr.sunDir + 1], F[fr.sunDir + 2]], dot = (o: number) => S[0] * F[o] + S[1] * F[o + 1] + S[2] * F[o + 2], z = dot(fr.camF); let sx = 9, sy = 9; if (z > .05 && F[fr.sunDir + 3] < .5 && F[fr.sunLux + 1] > 50) { sx = .5 + .5 * dot(fr.camR) / (z * F[fr.camR + 3]); sy = .5 - .5 * dot(fr.camU) / (z * ty); }
    const inside = sat(Math.min(sx, 1 - sx, sy, 1 - sy) * 40), L = [F[fr.sunLux], F[fr.sunLux + 1], F[fr.sunLux + 2]], m = Math.max(...L, 1), sunOn = inside > 0 && this.flare > 0; U.set([sx, sy, inside, .00465 / (2 * ty), L[0] / m * this.flare, L[1] / m * this.flare, L[2] / m * this.flare, this.photo.active ? sat((this.N - 5) / 9) : 0], 12);
    // --- body and water
    const night = F[fr.misc + 2], lamps = this.flare * night * (r.q.tier === 'low' ? 0 : 1), b = this.beat, pulse = Math.exp(-((b - .12) ** 2) * 160) + .6 * Math.exp(-((b - .34) ** 2) * 160), shaky = calm ? 0 : 1;
    U.set([this.rush, this.hurt, this.low, calm ? .5 : pulse, this.under > .02 ? this.under * shaky : 0, this.wet > .02 ? this.wet : 0, this.stunned > .02 ? this.stunned * (calm ? .3 : 1) : 0, this.t, this.hurtDir[0], this.hurtDir[1], 1 - Math.exp(-(c.time.raw || .016) * 5), this.probed < r.frame - 20 || r.sinceCut < 2 ? 1 : 0], 20);
    // --- look
    const id = this.photo.filter, K = LOOKS[id] ?? LOOKS.none, look = id !== 'none' && !!LOOKS[id], w3 = K.mix ?? [.2126, .7152, .0722], hi = K.hi ?? [1, 1, 1], lo = K.lo ?? [1, 1, 1];
    U.set([K.bw ?? 0, K.sat ?? 1, K.contrast ?? 1, K.lift ?? 0, w3[0], w3[1], w3[2], K.glow ?? 0, hi[0], hi[1], hi[2], lamps, lo[0], lo[1], lo[2], look ? 1 : 0], 32);
    device.queue.writeBuffer(this.ub, 0, U as any);
    const need = dof && this.auto || sunOn; if (need) { this.cProbe.run(enc, [this.ub, this.probe, T.depth, src], 1, 1, 1, { ...FG, ts: r.ts('fx-lens') }); this.probed = r.frame; }
    let cur = src; const next = () => this.out(cur === this.full[0] ? 1 : 0);
    if (dof) {
      this.alloc('dof'); const A = this.half!, N = this.near, L = this.lay, w = A.width, h = A.height, fine = this.photo.active ? 1 : 0, to = next();
      this.pHalf.run(enc, [mipView(A, 0)], [this.ub, cur, this.probe, T.depth], { ...FG, ts: r.ts('fx-dof') }); for (let i = 1; i < 3; i++) this.pMip.run(enc, [mipView(A, i)], [this.ub, mipView(A, i - 1)], FG);
      const p = enc.beginComputePass({ label: 'dof-tiles', timestampWrites: r.ts('fx-dof') }); this.cNear.run(p, [this.ub, mipView(A, 0), N[0]], Math.ceil(N[0].width / 8), Math.ceil(N[0].height / 8), 1, FG); this.cSpread.run(p, [this.ub, N[0], N[1]], Math.ceil(N[0].width / 8), Math.ceil(N[0].height / 8), 1, FG); p.end();
      this.pGather[fine].run(enc, [L[0], L[1]], [this.ub, A, N[1]], { ...FG, ts: r.ts('fx-dof') }); this.pFill[fine].run(enc, [L[2], L[3]], [this.ub, L[0], L[1]], { ...FG, ts: r.ts('fx-dof') }); void w; void h;
      this.pPut.run(enc, [to], [this.ub, cur, this.probe, T.depth, L[2], L[3]], { ...FG, ts: r.ts('fx-dof') }); cur = to;
    }
    if (motion) {
      this.alloc('motion'); const t = this.tiles, x = Math.ceil(tx / 8), y = Math.ceil(TILES / 8), to = next(), p = enc.beginComputePass({ label: 'mb-tiles', timestampWrites: r.ts('fx-motion') });
      this.cTile.run(p, [this.ub, T.v, T.depth, t[1], t[0]], x, y, 1, FG); this.cGrow.run(p, [this.ub, T.v, T.depth, t[0], t[1]], x, y, 1, FG); p.end();
      this.pMotion.run(enc, [to], [this.ub, cur, t[1], T.v, T.depth], { ...FG, ts: r.ts('fx-motion') }); cur = to;
    }
    const lens = sunOn || look || lamps > .2 || this.rush > .01 || this.hurt > .01 || this.low > .01 || this.under > .02 || this.wet > .02 || this.stunned > .02;
    if (lens) { if (!need) { /* no sun in this frame */ enc.clearBuffer(this.probe, 4, 4); } const to = next(); this.pLens.run(enc, [to], [this.ub, cur, this.probe, T.bloom[1], T.bloom[3]], { ...FG, ts: r.ts('fx-lens') }); cur = to; }
    this.active = { dof, motion, lens };
    if (dof && this.auto && !this.reading && (this.readT += 1) > 12) { this.readT = 0; this.reading = true; enc.copyBufferToBuffer(this.probe, 0, this.rd, 0, 16); r.after(() => this.rd.mapAsync(1).then(() => { this.dof.distance = new Float32Array(this.rd.getMappedRange())[0] || this.dof.distance; this.rd.unmap(); }).catch(() => { }).finally(() => { this.reading = false; })); }
    return cur === src ? undefined : cur;
  }
}
let inst: Lens | null = null;
/** one per renderer; made by whoever comes first, the feature list or ctx.fx */
export const lens = (r?: Renderer, ctx?: Ctx): Lens | null => inst ?? (r && ctx ? inst = new Lens(r, ctx) : null);
