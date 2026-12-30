import { onPages } from './core/distribution';
import { FrameBudget, outputLimit } from './core/frameBudget';
import type { Ctx, System, SystemFactory } from './core/types'; import { MODES, Settings, modeOf, type Mode } from './core/settings'; import { detectTier, learnTier } from './core/tier'; import { Events } from './core/events'; import { lateBusy } from './gfx/gpu'; import { Input } from './core/input'; import { JobPool } from './core/jobs'; import { Renderer } from './gfx/renderer'; import { Env } from './world/env'; import { Entities } from './core/ents'; import { SignAtlas } from './gfx/signs'; import { TexStream } from './gfx/texstream';
export const FIXED = 1 / 60;
/* The built-in Math.hypot takes any number of arguments, guards against overflow and leaves garbage behind; it is asked for thousands of distances
 * per frame. For two and three numbers of the size of a city the plain root gives the same to the last or last but one digit and can be inlined. */
const hypot = Math.hypot;
Math.hypot = function (a: number, b: number, c: number) {
  const n = arguments.length;
  return n === 2 ? Math.sqrt(a * a + b * b) : n === 3 ? Math.sqrt(a * a + b * b + c * c) : hypot.apply(Math, arguments as any);
};
/** ms between two looks at which textures are needed. A look walks through everything in the city; the weaker modes have the smallest set of sharp textures and the least time */
const PACE: Record<Mode, number> = { rescue: 250, low: 250, medium: 150, high: 60, ultra: 60 };
export class Engine { ctx!: Ctx; systems: System[] = []; private acc = 0; private last = 0; running = false; private msAvg = 16; readonly frameBudget = new FrameBudget(); cpu: Record<string, number> = {}; errors: string[] = []; stream!: TexStream; private errN = new Map<string, number>(); hold = false; /** the tier was picked by the benchmark */ autoTier = false; 
  static async create(canvas: HTMLCanvasElement, ui: HTMLElement, onQuality?: () => void, wait = true): Promise<Engine> { const e = new Engine(), params = new URLSearchParams(location.search); const settings = new Settings((params.get('q') as Mode) ?? undefined); if (!settings.stored) { const d = await detectTier(); settings.auto(d.tier, true); e.autoTier = true; console.info(`[gpu] ${d.adapter}, about ${d.tflops} TFLOPS, quality ${d.tier}`); } if (params.has('scale') && Number.isFinite(+params.get('scale')!)) { settings.q.renderScale = Math.min(1, Math.max(.4, +params.get('scale')!)); settings.q.dynamicRes = false; } if (params.has('fixed')) settings.q.dynamicRes = false; onQuality?.(); const gfx = await Renderer.create(canvas, settings.q, wait); const env = new Env(); gfx.env = env.state; e.ctx = { canvas, uiRoot: ui, settings, events: new Events(), input: new Input(canvas), jobs: new JobPool(), gfx, env, params, ents: new Entities(), signs: new SignAtlas(gfx.scene, gfx.mats), time: { now: 0, dt: 0, raw: 0, frame: 0, scale: 1, alpha: 0 }, view: { pos: [0, 40, 0], fwd: [0, 0, 1], fov: settings.user.fov * Math.PI / 180 / 1.45 }, engine: e };
    e.ctx.events.on('settings', ({ key }) => {
      if (key !== 'quality') return;
      e.title?.manual();
      e.autoTier = !settings.stored;
      e.frameBudget.reset();
      e.fit();
    });
    e.stream = new TexStream(gfx.scene, gfx.mats, gfx.tex, settings.q.texBias); e.fit(); addEventListener('resize', () => e.fit()); await gfx.mats.loadWorld(); return e; }
  title?: { step: number; idle(): boolean; sample(ms: number): void; manual(): void };
  /** Size of the canvas for this window and mode. The interface is HTML and stays at the resolution of the screen. */
  fit() {
    const { gfx, settings, params } = this.ctx, dpr = Math.min(devicePixelRatio, +(params.get('dpr') ?? 1.5));
    const k = dpr * Math.min(1, Math.min(outputLimit(settings.q), this.title?.step === 1 ? 900 : (this.title?.step ?? 0) > 1 ? 720 : Infinity) / Math.max(1, innerHeight * dpr));
    gfx.resize(Math.round(innerWidth * k), Math.round(innerHeight * k));
  }
  async add(...fs: SystemFactory[]) { for (const f of fs) { let s: System | null = null; try { s = f(this.ctx); await s.init?.(); this.systems.push(s); } catch (err) { this.fail(s?.name ?? f.name, err); } } }
  fail(name: string, err: any) { const k = `${name}: ${err?.message ?? err}`, n = (this.errN.get(k) ?? 0) + 1; this.errN.set(k, n); if (n <= 3) { console.error(`[system ${name}]`, err?.stack ?? err); this.errors.push(k); } }
  private call(s: System, m: 'fixedUpdate' | 'update' | 'lateUpdate', dt: number) { if (!s[m]) return; const t = performance.now(); try { s[m]!(dt); } catch (e) { this.fail(s.name + '.' + m, e); } this.cpu[s.name] = (this.cpu[s.name] ?? 0) + performance.now() - t; }
  /** advance the simulation and draw one frame; dt in real seconds */
  tick(raw: number, draw = true) { raw = Math.max(0, raw); const c = this.ctx, T = c.time; T.raw = raw; const dt = Math.min(raw, .1) * T.scale; T.dt = dt; T.now += dt; T.frame++; c.gfx.scene.beginFrame(); c.input.begin(); for (const k in this.cpu) this.cpu[k] = 0; this.acc = Math.min(this.acc + dt, FIXED * 5); while (this.acc >= FIXED) { this.acc -= FIXED; for (const s of this.systems) this.call(s, 'fixedUpdate', FIXED); } T.alpha = this.acc / FIXED; c.env.update(dt); for (const s of this.systems) this.call(s, 'update', dt); for (const s of this.systems) this.call(s, 'lateUpdate', dt); c.signs.update(c.view.pos); c.gfx.scene.stepFades(raw); this.stream.pace = PACE[modeOf(c.settings.q)]; this.stream.tick(c.view, c.gfx.t.oh); if (draw) c.gfx.render(c.view, dt); }
  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    let lastGpu = -1;
    const loop = (now: number) => {
      if (!this.running) return;
      requestAnimationFrame(loop);
      const ms = Math.max(0, now - this.last);
      // An even 30 looks smoother than a rate that jumps between 25 and 50.
      if (this.ctx.settings.q.rescue && ms < 1000 / this.ctx.settings.q.targetFps - 4) return;
      this.last = now;
      if (this.hold) { this.frameBudget.reset(); return; }
      if (this.title?.idle()) {
        // The title already has a still. Keep the same input and UI clock
        // used before the world arrived. No simulation or graphics submission.
        const c = this.ctx;
        c.time.raw = Math.min(.1, ms / 1000);
        c.input.begin();
        (c.ui as any).update(c.time.raw);
        return;
      }
      const t = performance.now();
      this.tick(Math.min(ms / 1000, .25));
      this.title?.sample(ms);
      const work = performance.now() - t, c = this.ctx, g = c.gfx, S = c.settings;
      this.msAvg += (Math.max(g.stats.gpuMs ?? 0, work) - this.msAvg) * .07;
      if (!c.time.scale || g.hold || g.sinceCut < 4 || document.hidden || (c.ui && 'started' in c.ui && c.ui.started === false)) {
        this.frameBudget.reset();
        return;
      }
      const gpu = g.stats.gpuFrame !== lastGpu ? g.stats.gpuRaw : undefined;
      lastGpu = g.stats.gpuFrame;
      const change = this.frameBudget.sample(S.q, this.autoTier && !S.stored, g.scale, g.t.oh, ms, work, gpu, lateBusy());
      if (this.frameBudget.crawlMs > 6000) this.advise();
      if (!change) return;
      if (!change.tier) { g.setScale(change.scale); return; }
      const mode = change.tier, slower = MODES.indexOf(mode) < MODES.indexOf(modeOf(S.q));
      S.auto(mode);
      void g.applyQuality(S.q).then(() => {
        if (!S.stored && modeOf(S.q) === mode) learnTier(mode);
      }, e => this.fail('quality', e));
      c.events.emit('settings', { key: 'quality', value: S.q.tier });
      if (slower) this.explain();
    };
    requestAnimationFrame(loop);
  }
  private told = false;
  /** Auto gave up a mode because the game was slow: say it once, the reason for a plainer picture should not be a riddle. */
  private explain() {
    if (this.told) return;
    this.told = true;
    this.ctx.ui?.toast('El juego iba lento y bajamos los gráficos. Puedes cambiarlos en Ajustes.', 'The game was running slowly, so graphics were lowered. You can change them in Settings.', { icon: 'screen' });
  }
  private advised = false;
  /** Still slow with nothing left to lower, or in a mode the player chose. */
  private advise() {
    if (this.advised) return;
    this.advised = true;
    if (onPages && this.ctx.settings.q.rescue) this.ctx.ui?.toast('Tu equipo va muy justo. En Ajustes › Gráficos puedes abrir la versión ligera.', 'This computer is struggling. You can open the light version in Settings › Graphics.', { icon: 'screen', dur: 9 });
    else if (this.ctx.settings.stored && !this.ctx.settings.q.rescue) this.ctx.ui?.toast('¿Va lento? Prueba el modo Auto o Mínimo en Ajustes › Gráficos.', 'Running slowly? Try Auto or Minimum in Settings › Graphics.', { icon: 'screen', dur: 7 });
  }
  stats() { const g = this.ctx.gfx; return { fps: +this.frameBudget.fps.toFixed(1), cpuMs: +this.frameBudget.cpuMs.toFixed(2), frameMs: +this.msAvg.toFixed(2), mode: modeOf(this.ctx.settings.q), gpuMs: +(g.stats.gpuMs ?? 0).toFixed(2), gpu: Object.fromEntries(Object.entries(g.stats.gpu).map(([k, v]: any) => [k, +v.toFixed(2)])), cpuRender: +g.stats.cpu.toFixed(2), cpu: Object.fromEntries(Object.entries(this.cpu).map(([k, v]) => [k, +v.toFixed(2)])), draws: g.stats.draws, chunks: g.stats.chunks, inst: g.scene.activeInstances, buckets: g.scene.buckets.length, lights: g.stats.lights, geo: g.scene.geo.stats(), tex: { ...g.tex.stats(), scanMs: +this.stream.ms.toFixed(2) }, jobs: this.ctx.jobs.pending, res: [g.t.w, g.t.h, g.t.ow, g.t.oh], heap: Math.round(((performance as any).memory?.usedJSHeapSize ?? 0) / 1e6), errors: this.errors.length }; } }
