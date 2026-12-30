import assert from 'node:assert/strict';
import { TexStream } from '../../src/gfx/texstream';
import { Settings, TIERS, ORDER, MODES, RESCUE, modeOf, preset, type Mode, type Quality } from '../../src/core/settings';
import { FrameBudget, outputLimit, scaleRange } from '../../src/core/frameBudget';
import { learnTier, modeFor } from '../../src/core/tier';

const store = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => store.set(k, v)
} });
const settings = (s: unknown) => { store.set('garua.settings', JSON.stringify(s)); return new Settings(); };
{
  const cfg = settings({ tier: 'medium', over: { dynamicRes: false, renderScale: .8, targetFps: 45, dof: false, carMax: 25 }, user: { lang: 'en', hud: false } });
  assert.ok(cfg.stored);
  assert.equal(cfg.q.dynamicRes, false);
  assert.equal(cfg.q.renderScale, .8);
  assert.equal(cfg.q.targetFps, 45);
  assert.equal(cfg.q.carMax, 25);
  assert.equal(cfg.user.lang, 'en');
  const live = cfg.q;
  const { texLayers, texBias, aniso } = live;
  for (const tier of ORDER) {
    cfg.setTier(tier);
    assert.equal(cfg.q, live, 'render passes keep their reference');
    assert.equal(cfg.q.tier, tier);
    assert.deepEqual(cfg.q.texLayers, texLayers);
    assert.equal(cfg.q.texBias, texBias);
    assert.equal(cfg.q.aniso, aniso);
    const next = new Settings();
    assert.equal(next.q.tier, tier);
    assert.equal(next.user.hud, false);
    assert.equal(next.q.dynamicRes, true);
  }
  cfg.auto('low');
  cfg.save();
  assert.equal(new Settings().stored, false);
}
{
  const cfg = settings({ tier: 'high', over: { tier: 'ultra', renderScale: -3, targetFps: 0, carMax: 1e5, dof: 'yes', texLayers: [0] }, user: { textures: 'bad' } });
  assert.equal(cfg.q.tier, 'high');
  assert.equal(cfg.q.renderScale, .4);
  assert.equal(cfg.q.targetFps, 60);
  assert.equal(cfg.q.carMax, 100);
  assert.equal(cfg.q.dof, true);
  assert.equal(cfg.q.texLayers.length, 5);
  assert.equal(settings({ tier: 'broken', over: { renderScale: .4 } }).stored, false);
  const legacy = settings({ tier: 'ultra' });
  assert.deepEqual(legacy.q.texLayers, TIERS.ultra.texLayers);
  const compact = settings({ tier: 'low', user: { textures: 'compact', showFps: true } });
  assert.equal(compact.q.texLayers[0], 0);
  compact.user.textures = 'high';
  compact.setTier('medium');
  assert.equal(compact.q.texLayers[0], 0, 'allocation stays fixed until restart');
  assert.equal(new Settings().q.texLayers[0], 8);
  assert.equal(new Settings().user.showFps, true);
}

const drive = (q: Quality, sequence: [number, number, number, number?][], auto = false) => {
  const budget = new FrameBudget();
  let scale = q.renderScale;
  const decisions = [];
  for (const [frames, interval, cpu, gpu] of sequence) for (let i = 0; i < frames; i++) {
    const d = budget.sample(q, auto, scale, 1080, interval, cpu, gpu);
    if (d) { decisions.push(d); scale = d.scale; }
  }
  return { budget, decisions, scale };
};
{
  const q = TIERS.high;
  assert.equal(drive(q, [[400, 31, 29, 8]]).scale, q.renderScale, 'a CPU bottleneck cannot blur the image');
  const cpu = drive(q, [[300, 32, 30, 7]], true);
  assert.equal(cpu.decisions[0].tier, 'medium');
  assert.equal(cpu.scale, q.renderScale);
  assert.equal(cpu.budget.fps, 31.25);
  assert.equal(drive(TIERS.medium, [[3900, 16.67, 6, 6]], true).decisions.at(-1)?.tier, 'high', 'recover during sustained headroom');
  assert.equal(drive(TIERS.medium, [[1000, 16.67, 6, 6]], true).decisions.some(s => s.tier), false, 'avoid early upgrades');
  assert.deepEqual(drive(q, [[200, 16, 10, 15], [1, 380, 350, 320], [200, 16, 10, 15]], true).decisions, [], 'single hitch');
  assert.deepEqual(drive(q, [[220, 16.67, 10, 16.9]]).decisions, [], 'small variation around target');
  assert.equal(drive(q, [[300, 36, 7, 33]]).scale, scaleRange(q, 1080).min);
  assert.equal(drive(q, [[900, 16.67, 7, 8]]).scale, scaleRange(q, 1080).max);
  assert.equal(drive(q, [[400, 33.3, 7]]).scale, q.renderScale, 'undo a probe when display refresh is capped');
  assert.equal(drive(q, [[300, 33.3, 30]]).decisions.length, 0, 'CPU contention without timing extensions');
  assert.equal(drive({ ...q, dynamicRes: false }, [[500, 60, 47, 49]], true).decisions.length, 0);
  assert.ok(scaleRange(q, 720).min * 720 >= 480);
  assert.ok(scaleRange(TIERS.low, 2160).max * 2160 <= 1200);
  for (const tier of ORDER) for (const h of [480, 720, 1080, 1440, 2160, 4320]) {
    const { min, max } = scaleRange(TIERS[tier], h);
    assert.ok(min >= .5 && min <= max && max <= 1);
  }
}
{
  const data = new Float32Array(32);
  data[0] = data[5] = data[10] = 1;
  const texture = { state: 'ready', want: 0 };
  const scene = {
    models: { cap: 1 }, handles: [],
    inst: { f32: data, u32: new Uint32Array(data.buffer), count: 1 },
    chunks: new Set([1, 2, 3, 4].map(z => ({
      min: [0, 0, z], max: [1, 1, z + 1], base: [0, 0, z], maxDist: 1000, slot: 0,
      cells: [{ mat: 0, cell: 1, c: new Uint16Array([0, 0, 0]), mpr: 1 }]
    })))
  };
  const mats = { rec: { count: 1, cap: 1 }, defs: [], sets: [texture] };
  const pool = { sets: new Map([['road', texture]]), frame: 0, pending: 0, plans: 0, plan() { this.plans++; } };
  const stream = new TexStream(scene as any, mats as any, pool as any, 1);
  const tick = (z: number, h = 1000) => stream.tick({ pos: [0, 0, z], fov: Math.PI / 2 }, h);
  tick(0); assert.equal(texture.want, 500);
  tick(-.25); tick(-.25); assert.equal(texture.want, 500, 'publish only complete scans');
  tick(-.25); assert.equal(texture.want, 400);
  tick(-.25, 2000); assert.equal(texture.want, 800, 'zoom updates immediately');
  tick(-.55, 2000);
  tick(-49, 2000); assert.equal(texture.want, 20, 'camera cut discards an incomplete scan');
  const n = pool.plans; pool.pending = 2; tick(-49, 2000);
  assert.equal(pool.plans, n + 1, 'pending work continues between scans');
}
// ---- the mode for weak computers
{
  const cfg = settings({ tier: 'high' }), { texLayers, texBias, aniso, texDrop } = cfg.q;
  cfg.setTier('rescue');
  assert.deepEqual([cfg.q.tier, cfg.q.rescue, modeOf(cfg.q)], ['low', true, 'rescue']);
  assert.deepEqual([cfg.q.texLayers, cfg.q.texBias, cfg.q.aniso, cfg.q.texDrop], [texLayers, texBias, aniso, texDrop], 'textures stay sharp');
  assert.equal(modeOf(new Settings().q), 'rescue', 'the choice survives a reload');
  cfg.setTier('low');
  assert.equal(modeOf(new Settings().q), 'low', 'and leaves nothing behind');
  assert.deepEqual(cfg.q, { ...TIERS.low, texLayers: cfg.q.texLayers });
  for (const h of [600, 720, 900]) { const { min, max } = scaleRange(RESCUE, h); assert.ok(min <= max && min * h >= 360 && max * h <= 720); }
  assert.ok(outputLimit(RESCUE) <= 1080 && ORDER.every(t => outputLimit(TIERS[t]) === Infinity), 'only the rescue mode limits the canvas');
  assert.equal(modeFor(.2), 'rescue'); assert.equal(modeFor(12), 'high');
}
/** Auto on a machine whose frame costs are known for every mode; returns [seconds, mode] for every change */
const machine = (cost: (m: Mode, second: number) => [cpu: number, gpu: number], start: Mode, seconds: number, stamps = true) => {
  const budget = new FrameBudget(), changes: [number, Mode][] = [];
  let mode = start, q = preset(mode), scale = q.renderScale, t = 0;
  while (t < seconds * 1000) {
    const [cpu, full] = cost(mode, t / 1000), gpu = full * (.35 + .65 * (scale / q.renderScale) ** 2);
    const wait = q.rescue ? 1000 / q.targetFps : 1000 / 60, ms = Math.max(wait, Math.ceil(Math.max(cpu, gpu) / (1000 / 60) - 1e-6) * 1000 / 60);
    t += ms;
    const d = budget.sample(q, true, scale, 900, ms, cpu, stamps ? gpu : undefined);
    if (!d) continue;
    scale = d.scale;
    if (d.tier) { mode = d.tier; q = preset(mode); scale = q.renderScale; changes.push([t / 1000, mode]); }
  }
  return changes;
};
const by = (o: Partial<Record<Mode, [number, number]>>) => (m: Mode) => o[m] ?? [6, 6] as [number, number];
{
  // 8 FPS in Quality because of the graphics chip, then with a slow processor, then without timestamps
  const weak = by({ rescue: [10, 26], low: [14, 62], medium: [18, 95], high: [20, 125], ultra: [24, 200] });
  for (const stamps of [true, false]) {
    const c = machine(weak, 'high', 60, stamps);
    assert.deepEqual(c.map(x => x[1]), ['rescue'], 'straight to the mode that helps, and it stays there');
    assert.ok(c[0][0] < 6, 'within seconds, even during the first ones');
  }
  assert.deepEqual(machine(by({ rescue: [28, 6], low: [70, 8], medium: [90, 9], high: [125, 10] }), 'high', 60).map(x => x[1]), ['rescue'], 'the same for a slow processor');
  const hopeless = machine(() => [700, 20], 'medium', 60);
  assert.deepEqual(hopeless.map(x => x[1]), ['rescue'], 'frames of more than half a second count too');
  assert.ok(hopeless[0][0] < 8);
  // between the two: 16 FPS in Quality needs two steps, not all of them
  assert.equal(machine(by({ low: [8, 14], medium: [9, 34], high: [10, 50] }), 'high', 20)[0][1], 'low');
}
{
  // hitches are not a slow machine
  assert.deepEqual(machine((m, s) => s < 2.6 ? [90, 9] : [8, 9], 'high', 30), [], 'nor is a visit that begins with two seconds of loading');
  const later = machine((m, s) => s < 30 ? [8, 9] : m === 'rescue' ? [9, 9] : [130, 9], 'high', 60);
  assert.ok(later[0][1] === 'rescue' && later[0][0] - 30 < 3.5, 'during play it takes about three seconds');
  let i = 0;
  assert.deepEqual(machine(() => ++i % 12 ? [8, 9] : [160, 9], 'high', 120), [], 'single hitches do not change the mode');
  assert.deepEqual(machine((m, s) => s > 5 && s < 6.2 ? [200, 9] : [8, 9], 'high', 30), [], 'nor does one second of loading');
  assert.deepEqual(machine(() => [12, 33], 'low', 60), [], '30 FPS in Performance is not an emergency');
}
{
  // The machine is fast in the rescue mode and hopeless above it: a naive controller would swing for ever.
  const trap = machine(by({ rescue: [5, 5], low: [60, 9], medium: [90, 12] }), 'low', 3600);
  assert.ok(trap.length <= 7, `${trap.length} changes in an hour`);
  assert.equal(trap.at(-1)![1], 'rescue');
  const gap = trap.map((x, k) => k ? x[0] - trap[k - 1][0] : 0).filter((_, k) => trap[k][1] !== 'rescue');
  assert.ok(gap.every((g, k) => g > 40 && (!k || g > gap[k - 1] * 2)), 'every new attempt waits much longer');
  // something else kept the computer busy for a minute: the picture comes back by itself
  const busy = machine((m, s) => s < 60 ? [90, 9] : m === 'rescue' ? [5, 4] : m === 'high' ? [8, 9] : [6, 6], 'high', 600);
  assert.equal(busy[0][1], 'rescue');
  assert.equal(busy.at(-1)![1], 'high', 'back to the first mode');
}
{
  store.set('garua.tier', JSON.stringify({ tier: 'high', shift: 0, runs: 1, tflops: 8, v: 2, adapter: 'x' }));
  learnTier('rescue');
  assert.deepEqual((({ tier, shift, runs }) => ({ tier, shift, runs }))(JSON.parse(store.get('garua.tier')!)), { tier: 'rescue', shift: MODES.indexOf('rescue') - MODES.indexOf('high'), runs: 3 }, 'the next visit starts where this one ended');
}
{
  // A fast camera at a low frame rate: the texture scan is spread over frames instead of done whole in each of them.
  const n = 90, data = new Float32Array(16 * 64), texture = { state: 'ready', want: 0 };
  let visits = 0;
  const chunk = (z: number) => ({ get min() { visits++; return [0, 0, z]; }, max: [1, 1, z + 1], base: [0, 0, z], maxDist: 1000, slot: 0, cells: [{ mat: 0, cell: 1, c: new Uint16Array(), mpr: 1 }] });
  const scene = { models: { cap: 1 }, handles: [], inst: { f32: data, u32: new Uint32Array(data.buffer), count: 0 }, chunks: new Set(Array.from({ length: n }, (_, i) => chunk(i * 10))) };
  const pool = { sets: new Map([['road', texture]]), frame: 0, pending: 0, plan() { } };
  const s = new TexStream(scene as any, { rec: { count: 1, cap: 1 }, defs: [], sets: [texture] } as any, pool as any, 1);
  const at = (z: number) => { visits = 0; s.tick({ pos: [0, 0, z], fov: Math.PI / 2 }, 1000); return visits; };
  const whole = at(0), cycles = s.cycles;
  const frames = Array.from({ length: 12 }, (_, i) => at((i + 1) * 3));
  assert.ok(Math.max(...frames) <= whole * .6, `at most about half a scan in one frame (${frames} of ${whole})`);
  assert.ok(s.cycles - cycles >= 3, 'and the scans still finish');
}
console.info('Graphics settings migration, texture independence, frame timing and automatic quality checks passed.');
