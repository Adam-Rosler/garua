// Ambulances on their way to somebody: every few minutes one comes through the streets around the viewer with its siren on. The others make way for it (behave.ts), it threads its way through the queue
// at the lights and is gone again. Accidents that really happened are served by ctx.emergency, not from here.
import type { Traffic } from './index'; import { Agent, Mode } from './agent'; import { LF, RC, LanePoint } from '../nav/graph'; import { ROUTE_WILD, type LaneRoute } from '../nav/route'; import { kindOf } from './kinds'; import { Rng } from '../../core/rng'; import type { V3Like } from '../../core/types';
export interface Run { a: Agent; /** through street at the waypoint */ road: number; /** when it set out */ t0: number; /** nearest it has been to the viewer, m */ near: number; /** on its way away again */ past: boolean }
const PT = new LanePoint(), BAD = LF.private | LF.bus | LF.aisle | LF.shared | LF.edge | LF.tunnel | LF.bridge | LF.ramp;
export class Rescue {
  readonly list: Run[] = []; stat = { runs: 0, passed: 0, closest: 1e9, failed: 0 }; private rng = new Rng(0x5a17); private wait = 170 + this.rng.next() * 260;
  constructor(readonly T: Traffic) { }
  update(dt: number) {
    const T = this.T, t = T.sim.time; for (let i = this.list.length - 1; i >= 0; i--) { const r = this.list[i], a = r.a; if (a.mode === Mode.dead || a.mode === Mode.parked || !a.siren) { this.list.splice(i, 1); if (a.mode !== Mode.dead && !a.line) a.keep = false; continue; } if (a.dist < r.near) { r.near = a.dist; if (r.near < this.stat.closest) this.stat.closest = r.near; } if (!r.past && r.near < 230 && a.dist > r.near + 50) { r.past = true; this.stat.passed++; }
      const done = r.past && a.dist > 330 || a.dist > 900 || t - r.t0 > 260 && !(a.inView && a.dist < 200);
      // Release the last prescribed turn before a lane change can rewind
      // the route. Ordinary lane choice also works without destinations.
      if (a.route && !a.task && (done || T.sim.g.road[a.lane] === r.road)) {
        a.route = null;
        if (a.mode === Mode.drive) T.sim.extend(a);
      }
      if (done) { a.siren = false; a.keep = false; this.list.splice(i, 1); }
    }
    if (T.density < .15 || (this.wait -= dt * Math.min(1.4, .4 + T.density * .6)) > 0) return; const h = T.pop.hour; this.wait = (h > 23 || h < 6 ? 1.7 : 1) * this.rng.range(330, 820); if (!this.start()) { this.stat.failed++; this.wait = 45; } }
  /** sends one past p (the viewer when missing); null = no way found */
  start(p?: V3Like): Agent | null {
    const T = this.T, S = T.sim, g = S.g, e = T.bridge.eye, x = p?.[0] ?? e.x, z = p?.[2] ?? e.z, rng = this.rng, V: any = T.ctx.vehicles, id = T.pop.idFor('ambulance'); if (V && V.exists && !V.exists(id) || T.pop.quiet.some(q => Math.hypot(q.x - x, q.z - z) < q.r + 60)) return null; void V?.preload?.([id]); const kind = kindOf(id, 'ambulance', V?.specs?.get?.(id));
    // a street near the viewer where one comes through, the bigger the better
    const goal: { l: number; w: number }[] = []; for (const l of g.around(x, z, 190)) { if (g.kind[l] || g.flags[l] & BAD || g.cls[l] < RC.residential || g.cls[l] > RC.primary || g.len[l] < 25 || S.narrow[l] || S.closed.has(l)) continue; const d = g.project(l, x, z).d; if (d < 170) goal.push({ l, w: d * .5 - g.cls[l] * 38 + rng.next() * 60 }); } goal.sort((a, b) => a.w - b.w); if (!goal.length) return null;
    const all = g.around(x, z, 640).filter(l => !g.kind[l] && !(g.flags[l] & BAD) && g.cls[l] >= RC.tertiary && g.cls[l] <= RC.primary && g.len[l] > 30 && !S.closed.has(l));
    // A short straight-line distance can hide a long one-way detour. Choose
    // a nearby approach by driving time, counting vehicles already queued.
    const choices: { l: number; s: number; d: number; to: number; r: LaneRoute; eta: number }[] = [];
    for (let t = 0; t < 44 && all.length && choices.length < 4; t++) {
      const l = all[rng.int(0, all.length - 1)], s = rng.range(12, g.len[l] - 8), q = g.point(l, s, PT);
      const d = Math.hypot(q.x - e.x, q.z - e.z);
      if (d < 260 || d > 800 || T.pop.visible(e, q.x, q.y, q.z) || !S.fits(l, s, kind.l, 6, 9)) continue;
      const to = goal[Math.min(goal.length - 1, t % 4)].l;
      const r = T.nav.router.find(l, s, [{ l: to, s: g.len[to] * .6 }], { mode: ROUTE_WILD, max: 180 });
      if (!r || r.length < 260 || r.length > 1500) continue;
      let eta = r.time;
      for (const m of r.lanes) for (const car of S.occ[m] ?? []) {
        if (car.a.lane === m && car.a.v < 1.5) eta += 3;
      }
      choices.push({ l, s, d, to, r, eta });
      if (eta < 55) break;
    }
    choices.sort((a, b) => a.eta - b.eta);
    for (const { l, s, d, to, r } of choices) {
      // Continue on a through route past the call.
      // Prefer a main road ahead, beyond the local traffic around the call.
      const p = g.point(to, r.s1, PT), tx = p.tx, tz = p.tz;
      const exits: { l: number; s: number }[] = [];
      for (const m of all) {
        const s = g.len[m] * .5, q = g.point(m, s, PT);
        const dx = q.x - x, dz = q.z - z, dist = Math.hypot(dx, dz);
        if (dist < 390 || dist > 550 || dx * tx + dz * tz < dist * .5 || q.tx * dx + q.tz * dz < dist * .3 || S.narrow[m]) continue;
        exits.push({ l: m, s });
      }
      const out = exits.length ? T.nav.router.find(to, r.s1, exits, { mode: ROUTE_WILD, max: 150 }) : null;
      const end = out?.goal ?? to;
      const route = r.lanes.concat(out?.lanes ?? []).filter(c => g.kind[c] === 1);
      const a = S.add(kind, l, s, { v: 9, near: false, dest: T.pop.destFor(end, rng), route, gap: 6 });
      if (!a) continue;
      T.born(a);
      a.variant = rng.next() < .55 ? 'municipal' : 'clinica';
      a.siren = a.keep = true;
      a.dist = d;
      this.list.push({ a, road: g.road[end], t0: S.time, near: d, past: false });
      this.stat.runs++;
      return a;
    }
    return null;
  }
}
