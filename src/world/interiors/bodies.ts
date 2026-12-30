// Collision and loose things around the player: shells and doors of near storeys, furniture of near rooms, small things that sleep until somebody touches them.
import type { Ctx } from '../../core/types'; import type { LevelRT, RoomRT } from './runtime'; import type { IntStream } from './stream'; import type { Thing } from './things';
export class Bodies { private t = 0; private todo: { L: LevelRT; r: RoomRT; i: number }[] = []; private near: RoomRT[] = []; private loose: Thing[] = []; private k = 0; count = 0; private awake = new Set<Thing>();
  constructor(private ctx: Ctx, private S: IntStream) { }
  private dist(r: RoomRT, p: ArrayLike<number>) { const dx = Math.max(r.mn[0] - p[0], 0, p[0] - r.mx[0]), dz = Math.max(r.mn[2] - p[2], 0, p[2] - r.mx[2]), dy = Math.max(r.mn[1] - p[1], 0, p[1] - r.mx[1]); return Math.hypot(dx, dz) + dy * 1.6; }
  update(dt: number) { const P = this.ctx.physics as any; if (!P?.add) return; if ((this.t -= dt) <= 0) { this.t = .15; this.plan(); }
    let n = 5; while (n > 0 && this.todo.length) { const { L, r, i } = this.todo.shift()!; if (L.dead || !r.mounted || !r.bodied) continue; const t = L.thing(r, i); if (!t || t.body || t.state === 'gone') continue; this.mount(t); n--; }
    const m = this.loose.length; for (let q = Math.min(m, Math.max(24, m >> 2)); q-- > 0;) { this.k = (this.k + 1) % this.loose.length; const t = this.loose[this.k]; if (!t.body || t.state === 'gone') { this.loose[this.k] = this.loose[this.loose.length - 1]; this.loose.pop(); if (!this.loose.length) break; continue; } if (!this.awake.has(t) && P.awake(t.body)) { t.wake(); this.awake.add(t); } }
    for (const t of this.awake) { if (!t.body || t.state === 'gone') { this.awake.delete(t); continue; } P.pose(t.body, t.pos, t.quat); if (!P.awake(t.body)) { t.settle(); this.awake.delete(t); } else { const x = t as any; if ((x.lt = (x.lt ?? 0) - dt) <= 0) { x.lt = .2; const o: [number, number] = [0, 0]; t.L.light(t.r, t.pos, o); if (t.inst >= 0) this.ctx.gfx.scene.setLight(t.inst, o[0], o[1], 1, 0); this.ctx.ents.moved(t as any); } } } }
  // A prefetched floor can already be furnished and visible while its collision
  // is still asleep. Teleport can complete between two 150 ms proximity checks.
  prepareLanding(p: ArrayLike<number>) {
    if (!this.ctx.physics?.add) return;
    this.plan(p);
    // Include loose chairs and other objects within a step of the landing.
    // Otherwise an actor can settle inside one before the normal five-per-tick
    // budget catches up, and get pushed sideways mid-line.
    for (const { L, r, i } of this.todo) {
      if (this.dist(r, p) > 2.5) continue;
      const t = L.thing(r, i);
      if (!t || t.body || t.state === 'gone') continue;
      const [x, y, z] = t.pos;
      if (Math.hypot(x - p[0], z - p[2]) <= t.radius + 1.25 &&
          y <= p[1] + 2 && y + t.height >= p[1] - .25) this.mount(t);
    }
  }
  private mount(t: Thing) {
    t.embody();
    if (t.body && t.loose && !this.loose.includes(t)) this.loose.push(t);
    this.count++;
  }
  private plan(F: ArrayLike<number> = this.ctx.player?.pos ?? this.ctx.view.pos) { const Q: { L: LevelRT; r: RoomRT; d: number }[] = []; for (const L of this.S.levels.values()) { const dx = Math.max(L.mn[0] - F[0], 0, F[0] - L.mx[0]), dz = Math.max(L.mn[2] - F[2], 0, F[2] - L.mx[2]), dh = Math.hypot(dx, dz), dy = Math.max(L.mn[1] - F[1], 0, F[1] - L.mx[1]); const want = dh < 26 && dy < 7; if (want && !L.phys && (L.taken || dh < .5)) L.physics(true); else if (L.phys && (dh > 40 || dy > 12)) L.physics(false); if (!L.phys) continue; for (const r of L.rooms) { const d = this.dist(r, F); if (d < 13 && !r.bodied && r.mounted) L.bodies(r, true); else if (d > 21 && r.bodied) { L.bodies(r, false); continue; } if (r.bodied && d < 10) Q.push({ L, r, d }); } }
    Q.sort((a, b) => a.d - b.d); this.todo.length = 0; for (const { L, r, d } of Q) r.o.items.forEach((it, i) => { if (r.inst[i] === undefined || r.inst[i] < 0 || r.things[i]?.body) return; if (it.off === 2) { this.todo.unshift({ L, r, i }); return; } if (it.k === 'f' || it.k === 'c' || it.m.startsWith('own:')) return; if (it.k === 'w' && (it.h ?? 0) < .3) return; if (it.k === 's' && d > 7 || it.k === 'g' && d > 9) return; this.todo.push({ L, r, i }); }); void this.near; }
}
