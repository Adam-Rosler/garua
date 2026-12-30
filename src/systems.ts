import { onPages } from './core/distribution';
import { warmCity } from './world/buildings/cityfile';
import type { Engine } from './engine'; import type { System, SystemFactory } from './core/types'; import { shareMats } from './world/mats';
/** Every area ships its factory as the default export of <dir>/index.ts. A missing, crashing or hanging system never stops the game: it is reported and left out (or joins late). */
const MODS = import.meta.glob(['./phys/index.ts', './world/*/index.ts', './actors/index.ts', './vehicles/index.ts', './player/index.ts', './destruct/index.ts', './combat/index.ts', './ai/*/index.ts', './audio/index.ts', './ui/index.ts', './fx/index.ts', './game/index.ts']); const FEATS = import.meta.glob('./gfx/features/*.ts');
/** Order = order of construction, init() and fixedUpdate/update. Services are published at construction, so everything may be called as soon as its owner stands before the caller in this list.
 *  Physics is created first but steps last; fx, audio and ui read what everybody else did in the frame. */
export const ORDER: [string, string][] = [['phys', './phys/index.ts'], ['ui', './ui/index.ts'], ['fx', './fx/index.ts'], ['audio', './audio/index.ts'], ['world', './world/stream/index.ts'], ['buildings', './world/buildings/index.ts'], ['interiors', './world/interiors/index.ts'], ['nav', './ai/nav/index.ts'], ['actors', './actors/index.ts'], ['vehicles', './vehicles/index.ts'], ['destruct', './destruct/index.ts'], ['traffic', './ai/traffic/index.ts'], ['peds', './ai/peds/index.ts'], ['animals', './ai/animals/index.ts'], ['player', './player/index.ts'], ['combat', './combat/index.ts'], ['game', './game/index.ts']];
const LAST = ['phys', 'fx', 'audio', 'ui'];
/** these only fetch their own data in init(), nobody waits for the result: they start together with the next ones */
const SIDE = new Set(['ui', 'fx', 'audio', 'nav']);
/** these only need the physics: they start beside the city instead of after it. Whoever comes behind them in the list still waits for them */
const EARLY = ['nav', 'actors'];
/** these stand on what is before them and do not need each other; the player waits for all of them */
const MID = new Set(['interiors', 'destruct', 'traffic', 'peds']);
/** seconds after which the start goes on without a system (?patience=600 for slow test machines) */
const PATIENCE = 45;
export type StepState = 'load' | 'init' | 'done' | 'late' | 'failed';
export interface LoadOpt { only?: string[]; skip?: string[]; /** called whenever a system changes its state; i of n are finished */ onStep?: (name: string, i: number, n: number, state: StepState) => void; /** work that comes after the interface and before everything else. The interface is built first then: the menu lies over a still and needs neither sky, sea, physics nor city */ behind?: () => Promise<void> }

export async function loadFeatures(e: Engine, skip = new Set<string>()) {
  const c = e.ctx; const mods = await Promise.all(Object.keys(FEATS).sort().map(async k => { const name = k.split('/').pop()!.replace('.ts', ''); if (name === 'index' || skip.has(name)) return null; try { const m: any = await FEATS[k](); return typeof m.default === 'function' ? { name, order: m.order ?? 100, f: m.default } : null; } catch (err) { e.fail('feature ' + name, err); return null; } }));
  const list = mods.filter(Boolean).sort((a, b) => a!.order - b!.order); for (const x of list) { try { const r = await x!.f(c.gfx, c); for (const f of Array.isArray(r) ? r : r ? [r] : []) if (!c.gfx.features.includes(f)) c.gfx.addFeature(f); } catch (err) { e.fail('feature ' + x!.name, err); } }
}

/** milliseconds every system needed: module, init (for the start-up report) */
export const startTimes: Record<string, [number, number]> = {};
export async function loadSystems(e: Engine, opt: LoadOpt = {}) {
  const skip = new Set(opt.skip ?? []), override = +(e.ctx.params?.get('patience') ?? 0); const pick = ORDER.filter(([n, p]) => MODS[p] && !skip.has(n) && (!opt.only?.length || opt.only.includes(n))); const N = pick.length; let ready = 0; const say = (n: string, s: StepState) => { if (s === 'done' || s === 'failed') ready++; try { opt.onStep?.(n, ready, N, s); } catch { } };
  const rank = (n: string) => { const l = LAST.indexOf(n), i = ORDER.findIndex(o => o[0] === n); return l >= 0 ? 1000 + l : i; }; const ranks = new WeakMap<System, number>(); const put = (s: System, n: string) => { ranks.set(s, rank(n)); const L = e.systems.filter(x => x !== s); L.push(s); e.systems = L.map((x, k) => ({ x, k, r: ranks.get(x) ?? 500 })).sort((a, b) => a.r - b.r || a.k - b.k).map(q => q.x); };
  // all modules travel at the same time, construction keeps the order
  const T0 = performance.now(), mods: Promise<any>[] = [], fetchMod = (i: number) => mods[i] ??= (([n, p]) => { say(n, 'load'); return MODS[p]().then((m: any) => { startTimes[n] = [performance.now() - T0, 0]; return m; }, err => { e.fail(n, err); return null; }); })(pick[i]);
  const side: Promise<void>[] = [], mid: Promise<void>[] = [], begun = new Map<string, Promise<void> | null>();
  /** builds a system; the promise ends when its init is over (or took too long), null = nothing to wait for */
  const begin = async (i: number): Promise<{ over: Promise<void> | null }> => {
    const n = pick[i][0], m: any = await mods[i], none = { over: null }; if (typeof m?.default !== 'function') { if (m) e.fail(n, new Error('no default factory')); say(n, 'failed'); return none; }
    let s: System; try { s = (m.default as SystemFactory)(e.ctx); } catch (err) { e.fail(n, err); say(n, 'failed'); return none; }
    if (!s.init) { put(s, n); say(n, 'done'); return none; }
    say(n, 'init'); const t = performance.now(); let settled = false, late = false;
    const run = (async () => { try { await s.init!(); settled = true; put(s, n); if (startTimes[n]) startTimes[n][1] = performance.now() - t; if (late) console.warn(`[systems] ${n} arrived late, after ${((performance.now() - t) / 1000).toFixed(0)} s`); else say(n, 'done'); } catch (err) { settled = true; e.fail(n, err); if (!late) say(n, 'failed'); } })();
    // The skyline is a complete city download. At a few Mbit/s, foreground
    // bytes can still be arriving well after an optional system's deadline.
    // A cold public start can take minutes on a long-distance connection.
    // Don't abandon navigation, physics or the cast while assets are arriving.
    const wait = override || (onPages ? 360 : n === 'buildings' ? 180 : n === 'world' ? 120 : PATIENCE);
    const guarded = Promise.race([run, new Promise<void>(r => setTimeout(() => { if (!settled) { late = true; e.fail(n, new Error(`init takes longer than ${wait} s, starting without it`)); say(n, 'late'); } r(); }, wait * 1000))]);
    return { over: guarded };
  };
  const face = opt.behind ? pick.findIndex(([n]) => n === 'ui') : -1; if (face >= 0) { void fetchMod(face); begun.set('ui', (await begin(face)).over); }
  pick.forEach((_, i) => void fetchMod(i));
  if (pick.some(([n]) => n === 'buildings')) warmCity(e.ctx);
  await opt.behind?.();
  await shareMats(e.ctx).catch(err => e.fail('mats', err));
  for (let i = 0; i < pick.length; i++) {
    const n = pick[i][0]; if (n === 'player') await Promise.all(mid);
    const over = begun.has(n) ? begun.get(n)! : (await begin(i)).over;
    if (over) { if (MID.has(n)) mid.push(over); else if (SIDE.has(n)) side.push(over); else await over; }
    if (n === 'phys') for (const k of EARLY) { const j = pick.findIndex(q => q[0] === k); if (j >= 0) begun.set(k, (await begin(j)).over); }
  }
  await Promise.all([...mid, ...side]);
}
