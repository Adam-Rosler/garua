// Runs the real physics service in Node: bundles src/phys with esbuild, replaces the renderer, clock and worker pool by minimal stand-ins.
//   const { P, ctx, run, LAYER, PS } = await world();   P = ctx.physics, run(seconds, eachTick?)
import esbuild from 'esbuild'; import path from 'node:path'; import fs from 'node:fs'; import { pathToFileURL } from 'node:url';
export const root = path.resolve(import.meta.dirname, '../..');
const wasmDir = process.env.PHYS_WASM ? path.resolve(process.env.PHYS_WASM) : null;
const plug = { name: 'wasm-url', setup(b) {
  if (wasmDir) b.onResolve({ filter: /^\.\/wasm\/(jolt|cook)\.js$/ }, a => ({ path: path.join(wasmDir, path.basename(a.path)) }));
  b.onResolve({ filter: /\.wasm\?url$/ }, a => { const f = a.path.replace('?url', ''); return { path: wasmDir ? path.join(wasmDir, path.basename(f)) : path.resolve(path.dirname(a.importer), f), namespace: 'wasmurl' }; });
  b.onLoad({ filter: /.*/, namespace: 'wasmurl' }, a => ({ contents: 'export default ' + JSON.stringify(a.path), loader: 'js' })); } };
export async function bundle(entry, name) {
  const dir = path.join(root, 'node_modules/.cache/garua-phys'); fs.mkdirSync(dir, { recursive: true }); const out = path.join(dir, `${name}-${process.pid}.mjs`);
  await esbuild.build({ stdin: { contents: entry, resolveDir: path.join(root, 'src'), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', target: 'node20', outfile: out, plugins: [plug], logLevel: 'error', external: ['module', 'node:*'] });
  try { return await import(pathToFileURL(out).href); } finally { fs.rmSync(out, { force: true }); }
}
const ENTRY = `export { default as factory, Phys } from './phys/index'; export * as cook from './phys/cook'; export { jobs } from './phys/cook.jobs'; export { Entities } from './core/ents'; export { Events } from './core/events'; export { LAYER, PS } from './core/types'; export * as shapes from './phys/shapes'; export * as ragdoll from './phys/ragdoll'; export * as skel from './actors/skel';`;
let mod = null;
export async function world(o = {}) {
  mod ??= await bundle(fs.existsSync(path.join(root, 'src/phys/ragdoll.ts')) ? ENTRY : ENTRY.replace(/export \* as ragdoll[^;]*;/, ''), 'phys');
  const M = mod, inst = []; const ctx = { params: new URLSearchParams(''), time: { now: 0, dt: 1 / 60, alpha: 1, frame: 0, scale: 1, raw: 0 }, ents: new M.Entities(), events: new M.Events(), view: { pos: [0, 2, 0], fwd: [0, 0, 1] }, engine: {},
    jobs: { run: async (n, a) => { await null; return (await M.jobs[n](a)).result; } }, env: o.env ?? {}, gfx: { scene: { setTransform: (i, p, q, s) => { inst[i] = [...p, ...q, ...(s ?? [1, 1, 1])]; }, addInstance: () => inst.push(null) - 1, removeInstance: () => { }, registerModel: n => ({ n }) }, mats: { world: {}, define: () => 0 } } };
  const sys = M.factory(ctx); await sys.init(); const P = ctx.physics; const dt = 1 / 60;
  const run = async (sec, f) => { const n = Math.round(sec * 60); for (let i = 0; i < n; i++) { f?.(i * dt, i); sys.fixedUpdate(dt); ctx.time.now += dt; if (o.present) sys.update(dt); if ((i & 63) === 63) await null; } };
  const floor = (y = 0, s = 200, surface = M.PS.concrete) => P.add({ shape: { type: 'box', half: [s, .5, s] }, pos: [0, y - .5, 0], motion: 'static', surface });
  return { M, ctx, P, sys, run, floor, inst, LAYER: M.LAYER, PS: M.PS, dt };
}
let one = null;
/** one world for all tests (the native half exists once per process); the floor is a 400 m slab with its top at y = 0 */
export const shared = async () => { if (!one) { one = await world(); one.fl = one.floor(); } return one; };
export const pos = (P, id) => { const p = [0, 0, 0], q = [0, 0, 0, 1]; P.poseNow(id, p, q); return { p, q }; };
export const speed = (P, id) => Math.hypot(...P.vel(id, [0, 0, 0]));
// ---- tiny runner
const tests = []; export const test = (name, f) => tests.push({ name, f });
export class Fail extends Error { }
export const ok = (c, m) => { if (!c) throw new Fail(m ?? 'assertion failed'); }; export const near = (a, b, e, m) => ok(Math.abs(a - b) <= e, `${m ?? 'value'}: ${a} is not ${b} ± ${e}`);
/** runs all registered tests; every test must leave the shared world as it found it. Long ones (skip) only when the filter names them */
export async function runAll(filter, skip) {
  let bad = 0, n = 0; const re = filter ? new RegExp(filter, 'i') : null, sk = skip ? new RegExp(skip, 'i') : null, W = await shared(), P = W.P, T0 = performance.now(); const fmt = a => a.map(x => typeof x === 'number' ? +x.toFixed(4) : typeof x === 'object' ? JSON.stringify(x, (k, v) => typeof v === 'number' ? +v.toFixed(3) : v) : x).join(' ');
  for (const t of tests) {
    if (re && !re.test(t.name) || sk?.test(t.name) && !sk.test(filter ?? '')) continue; n++; const t0 = performance.now(), notes = [], b0 = P.stats(); let err = null; try { await t.f((...a) => notes.push(fmt(a))); } catch (e) { err = e; }
    await W.run(.05); const b1 = P.stats(); if (!err) for (const k of ['bodies', 'tracked', 'joints', 'chars', 'ropes', 'ragdolls', 'cooking']) if (b1[k] !== b0[k]) { err = new Fail(`left something behind: ${k} ${b0[k]} → ${b1[k]}`); break; }
    if (err) { for (const c of [...P.chars, ...P.ropes, ...P.rags]) c.remove(); for (let i = 0; i < P.id.length; i++) if (P.id[i] && P.id[i] !== W.fl) P.remove(P.id[i]); P.breaker(null); } // a failed test must not spoil the next one
    if (err) { bad++; console.log(`FAIL  ${t.name}: ${err instanceof Fail ? err.message : err?.stack ?? err}`); } else console.log(`ok    ${t.name} (${((performance.now() - t0) / 1000).toFixed(2)} s)`); for (const x of notes) console.log('        ' + x);
  }
  console.log(`${n} tests, ${bad ? bad + ' FAILED' : 'all passed'}, ${((performance.now() - T0) / 1000).toFixed(1)} s`); return bad;
}
