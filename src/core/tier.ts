/** Picks a quality tier: a ~0.3 s benchmark on the real GPU. The best of the first three starts counts (the GPU may be busy with something else once), afterwards it is remembered per adapter.
 *  Real play corrects it: see `learnTier`. The dynamic resolution does the fine tuning. */
import { MODES, isMode, type Mode } from './settings';
const CODE = `@group(0) @binding(0) var<storage, read_write> o: array<vec4f>; @group(0) @binding(1) var<uniform> u: vec4f;
@compute @workgroup_size(64) fn cs(@builtin(global_invocation_id) g: vec3u) { var a = vec4f(f32(g.x) * .001, 1.1, .7, .3) + u; var b = a.wzyx * .37; for (var i = 0u; i < 256u; i++) { a = fma(a, b, vec4f(.31, .17, .23, .11)); b = fma(b, a, vec4f(-.21, .13, -.19, .07)); a = fma(a, vec4f(.49), b * .13); b = fma(b, vec4f(.47), a * .11); } o[g.x & 65535u] = a + b; }`;
export interface TierInfo { tier: Mode; tflops: number; adapter: string; shift?: number }
/** First guess from the benchmark. Real play corrects it within seconds (frameBudget.ts), so it only has to be close. */
export const modeFor = (tflops: number): Mode => tflops > 18 ? 'ultra' : tflops > 6.5 ? 'high' : tflops > 2.2 ? 'medium' : tflops > .75 ? 'low' : 'rescue';
/** Remember sustained budget misses in Auto only. Manual choices and texture settings are independent. */
export function learnTier(to: Mode) {
  try {
    const s = JSON.parse(localStorage.getItem('garua.tier') ?? 'null');
    if (!isMode(s?.tier) || s.tier === to) return;
    s.shift = Math.max(-4, Math.min(4, (s.shift ?? 0) + MODES.indexOf(to) - MODES.indexOf(s.tier)));
    s.tier = to;
    s.runs = Math.max(3, s.runs);
    localStorage.setItem('garua.tier', JSON.stringify(s));
    console.info('[gpu] learned quality', to);
  } catch { }
}
export async function detectTier(retest = false): Promise<TierInfo> {
  const KEY = 'garua.tier';
  const ad = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' });
  if (!ad) return { tier: 'medium', tflops: 0, adapter: 'none' };
  const name = `${ad.info?.vendor} ${ad.info?.architecture}`;
  let old: any = null;
  if (!retest) try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (s?.adapter === name && s.v === 2 && isMode(s.tier) && Number.isFinite(s.tflops) && Number.isInteger(s.runs) && Number.isInteger(s.shift ?? 0)) old = s;
    if (old && old.runs >= 3) return old;
  } catch { }
  let tflops = 0;
  let benchmark: GPUDevice | undefined;
  try {
    const d = benchmark = await ad.requestDevice(); const buf = d.createBuffer({ size: 65536 * 16, usage: GPUBufferUsage.STORAGE }), u = d.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }); const pipe = await d.createComputePipelineAsync({ layout: 'auto', compute: { module: d.createShaderModule({ code: CODE }), entryPoint: 'cs' } }); const bg = d.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: buf } }, { binding: 1, resource: { buffer: u } }] });
    const W = 16384, run = async (k: number) => { const e = d.createCommandEncoder(), p = e.beginComputePass(); p.setPipeline(pipe); p.setBindGroup(0, bg); for (let i = 0; i < k; i++) p.dispatchWorkgroups(W); p.end(); const t = performance.now(); d.queue.submit([e.finish()]); await d.queue.onSubmittedWorkDone(); return performance.now() - t; };
    // warm up (idle clocks), grow the job until it takes ≥ 16 ms, then keep the best of six so that a background hiccup does not lower the tier
    let k = 1, t = 0; for (let i = 0; i < 14; i++) { t = await run(k); if (t > 16) break; k = Math.min(4096, Math.ceil(k * Math.min(4, Math.max(1.5, 20 / Math.max(t, .5))))); } let best = t; for (let i = 0; i < 6; i++) best = Math.min(best, await run(k)); tflops = k * W * 64 * 256 * 4 * 4 * 2 / Math.max(1, best - .4) / 1e9;
  } catch { } finally { benchmark?.destroy(); }
  tflops = Math.max(tflops, old?.tflops ?? 0); const m = (navigator as any).deviceMemory ?? 8; let tier = modeFor(tflops); if (!tflops) tier = 'medium'; if (m < 8 && tier !== 'low' && tier !== 'rescue') tier = tier === 'medium' ? 'low' : 'medium'; const shift = old?.shift ?? 0; tier = MODES[Math.min(MODES.length - 1, Math.max(0, MODES.indexOf(tier) + shift))]; const r = { tier, tflops: +tflops.toFixed(1), adapter: name, v: 2, runs: (old?.runs ?? 0) + 1, shift }; try { localStorage.setItem(KEY, JSON.stringify(r)); } catch { } return r;
}
