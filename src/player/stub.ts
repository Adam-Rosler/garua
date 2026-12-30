// Bodiless stand-in used only when the actors service is absent or still loading: keeps every field the player code writes valid.
import type { Actor, Ctx, V3Like } from '../core/types';
export function stubActor(ctx: Ctx, o: { pos: V3Like; yaw?: number; sex?: 'm' | 'f' }): Actor {
  const a: any = ctx.ents.add({ kind: 'player', pos: [o.pos[0], o.pos[1], o.pos[2]], vel: [0, 0, 0], yaw: o.yaw ?? 0, radius: .3, height: 1.74, faction: 'player' } as any);
  Object.assign(a, { stub: true, model: '', sex: o.sex ?? 'f', age: 'adult', quat: [0, 0, 0, 1], gait: { speed: 0, strafe: 0, turn: 0, crouch: 0 }, playing: null, lookAt: null, aimAt: null, ikL: null, ikR: null, ragdoll: false, visible: true, hp: 100, armor: 0, seat: null, speaking: 0,
    play(p: any) { a.playing = typeof p === 'string' ? p : p.clip; }, stop() { a.playing = null; }, setRagdoll(on: boolean) { a.ragdoll = on; }, attach: () => ({ remove() { }, inst: -1 }), setVisible(v: boolean) { a.visible = v; },
    bonePos(n: string, out: number[], q?: number[]) { const c = a.gait.crouch * .5, h = n === 'head' ? 1.6 - c : n === 'pelvis' ? .95 - c : n.startsWith('hand') ? 1.05 - c : n.startsWith('foot') ? .08 : 1.25 - c, s = n.endsWith('_l') ? 1 : n.endsWith('_r') ? -1 : 0; out[0] = a.pos[0] + Math.cos(a.yaw) * .2 * s; out[1] = a.pos[1] + h; out[2] = a.pos[2] - Math.sin(a.yaw) * .2 * s; if (q) { q[0] = a.quat[0]; q[1] = a.quat[1]; q[2] = a.quat[2]; q[3] = a.quat[3]; } return out; } });
  return a as Actor;
}
