// Brings the city up: features, systems, the ground under the player. Used by the game itself (boot.ts) and by the test scenes.
import type { Engine } from '../engine'; import { loadFeatures, loadSystems, startTimes, type StepState } from '../systems';
export interface BringOpt { spawn: ArrayLike<number>; yaw?: number; only?: string[]; skip?: string[]; nofeat?: string[]; onStep?: (name: string, k: number, state: StepState) => void; /** seconds to wait for the surroundings */ settle?: number; /** resolves when the player has decided to begin somewhere else: nobody waits for these surroundings then */ cut?: Promise<unknown> }
/** The place where the game will begin, changed while it is still coming up */
export function aim(e: Engine, p: ArrayLike<number>, yaw: number) { const c = e.ctx; c.spawn = [p[0], p[1], p[2]]; if (!e.running) { c.view.pos = [p[0], p[1] + 2, p[2]]; c.view.fwd = [Math.sin(yaw), 0, Math.cos(yaw)]; (c.player as any)?.warp?.(p, yaw); } }
export async function bringUp(e: Engine, o: BringOpt): Promise<void> {
  const c = e.ctx, [x, y, z] = [o.spawn[0], o.spawn[1], o.spawn[2]]; c.spawn = [x, Number.isFinite(y) ? y : 90, z]; if (o.yaw !== undefined && !c.params.has('yaw')) c.params.set('yaw', String(o.yaw * 180 / Math.PI)); c.view.pos = [x, (Number.isFinite(y) ? y : 90) + 2, z]; c.view.fwd = [Math.sin(o.yaw ?? 0), 0, Math.cos(o.yaw ?? 0)];
  let near: Promise<unknown> | null = null, moved = false; const spot = [x, Number.isFinite(y) ? y : 90, z]; void o.cut?.then(() => { moved = true; });
  await loadSystems(e, { only: o.only?.length ? o.only : undefined, skip: o.skip, behind: () => loadFeatures(e, new Set(o.nofeat ?? [])), onStep: (n, i, N, s) => { if (n === 'buildings' && s === 'done' && !moved) { const go = () => { if (moved) return; near = c.world?.whenReady?.(spot, 60) ?? null; near?.catch(() => { }); }, w = (c as any).undecided; if (w) void w.then(go); else go(); } o.onStep?.(n, N ? i / N : 1, s); } });
  const w = c.world; await null; if (w?.whenReady && !moved) await Promise.race([near ?? w.whenReady(spot, 60), new Promise(r => setTimeout(r, (o.settle ?? 25) * 1000)), ...(o.cut ? [o.cut] : [])]); const g = w?.groundY?.(x, z); const P: any = c.player;
  if (P?.ent && Number.isFinite(g) && !Number.isFinite(y)) P.warp?.([x, g, z], o.yaw);
}
/** what each system needed, longest first */ export const startReport = () => Object.entries(startTimes).map(([n, [l, i]]) => ({ n, load: Math.round(l), init: Math.round(i) })).sort((a, b) => b.init - a.init);
